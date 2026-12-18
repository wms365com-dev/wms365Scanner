const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");
const extract = (start, end) => {
    const from = source.indexOf(start);
    const to = source.indexOf(end, from);
    assert.ok(from >= 0 && to > from);
    return source.slice(from, to);
};

function setup({ stock = 8, committedElsewhere = 6, holdError } = {}) {
    const events = [];
    const order = {
        id: 1, status: "STAGED", accountName: "TEST", orderCode: "TEST-SHORT",
        confirmedShipDate: "2026-12-18", lines: [{ id: 2, quantity: 2 }],
        outboundPallets: {}
    };
    const allocation = {
        inventory_line_id: 3, order_line_id: 2, allocated_quantity: 2,
        location: "TEST-BIN", sku: "TEST-SKU", tracking_level: "CASE"
    };
    const confirmation = {
        shipmentMethod: "PARCEL", moveShortageToInvestigation: true,
        shippedLines: [{ orderLineId: 2, shippedQuantity: 1 }], documents: [],
        actualShipmentWeight: null
    };
    const noOp = () => {};
    const identity = value => value;
    const ctx = {
        sanitizePortalShippingConfirmationInput: identity,
        resolveShipmentCloseoutWeight: () => null,
        sanitizePortalOutboundPalletInput: () => ({}),
        validatePortalShipmentLineConfirmations: (_order, lines) => lines,
        buildPortalShipmentQuantityWarnings: () => [{ shippedQuantity: 1, orderedQuantity: 2 }],
        assertShipmentMethodMatchesTrackingReference: noOp,
        assertPortalShipmentCloseoutReviewConfirmed: noOp,
        assertPortalShipmentProofRequirements: noOp,
        assertPortalOutboundPalletCounts: noOp,
        assertIntegratedStoreShipmentRequirements: noOp,
        assertPortalShipmentEmailReady: noOp,
        isSandboxExternalSideEffectsDisabled: () => true,
        consumePortalOrderInventory: (_client, current, { shipmentLines }) => {
            assert.equal(current.status, "STAGED");
            events.push("consume");
            stock -= shipmentLines[0].shippedQuantity;
        },
        savePortalShipmentLineConfirmations: noOp,
        getPortalOrderById: () => ({ ...order }),
        createPortalOrderBillingEvents: () => { events.push("bill"); return []; },
        insertActivity: noOp,
        syncWarehouseTasksForOrder: noOp,
        shipmentMethodLabel: identity,
        shipmentMethodUsesPalletTracking: () => false,
        toPositiveInt: value => Number(value) > 0 ? Number(value) : 0,
        normalizeText: identity,
        normalizeDateOnly: identity,
        normalizeTrackingLevel: identity,
        resolveFulfillmentLocationForWarehouseRule: () => null,
        ensureInvestigationHoldLocation: () => "TEST-HOLD",
        getInventoryLineCommitment: () => {
            assert.equal(order.status, "SHIPPED", "the closing order must no longer reserve stock");
            return { activeQuantity: committedElsewhere };
        },
        safeTransferInventoryQuantity: (_client, current, destination, count, options) => {
            assert.equal(order.status, "SHIPPED");
            assert.equal(current.quantity, stock);
            assert.ok(stock - count >= committedElsewhere);
            assert.equal(destination.location, "TEST-HOLD");
            assert.equal(options.requireMatchingTrackingLevel, true);
            if (holdError) throw holdError;
            stock -= count;
            events.push("hold " + count);
        },
        formatTrackedQuantity: identity
    };
    const client = {
        query: async (sql, args) => {
            if (/update portal_orders/.test(sql)) {
                order.status = args[1];
                events.push("close");
                return { rowCount: 1 };
            }
            if (/select \*\s+from portal_order_allocations/.test(sql)) {
                return { rows: [allocation] };
            }
            if (/select \* from inventory_lines/.test(sql)) {
                return { rowCount: 1, rows: [{ ...allocation, id: 3, quantity: stock }] };
            }
            assert.fail("Unexpected query in shipment hold test");
        }
    };
    const run = vm.runInNewContext([
        extract("async function savePortalShippingConfirmation(", "function normalizePortalShipmentMethod("),
        extract("function buildPortalShipmentQuantityByLineId(", "async function movePortalShortPickShortagesToInvestigationHold("),
        "savePortalShippingConfirmation"
    ].join("\n"), ctx);
    return {
        events, stock: () => stock,
        close: (patch = {}) => run(client, order, { ...confirmation, ...patch }, null, { transitionToShipped: true })
    };
}

test("short shipment deducts shipped cases, closes the order, then quarantines the remainder before billing", async () => {
    const fixture = setup();
    const saved = await fixture.close();
    assert.deepEqual(fixture.events, ["consume", "close", "hold 1", "bill"]);
    assert.equal(saved.shortageInvestigationMoves[0].quantity, 1);
    assert.equal(fixture.stock(), 6);
});

test("short-shipment hold never moves stock committed to other sales orders or kitting", async () => {
    const fixture = setup({ committedElsewhere: 7 });
    const saved = await fixture.close();
    assert.deepEqual(fixture.events, ["consume", "close", "bill"]);
    assert.equal(saved.shortageInvestigationMoves.length, 0);
    assert.equal(saved.shortageInvestigationSkipped[0].quantity, 1);
    assert.equal(fixture.stock(), 7);
});

test("leaving short stock available still ships, and a requested hold failure prevents billing", async () => {
    const available = setup();
    await available.close({ moveShortageToInvestigation: false });
    assert.deepEqual(available.events, ["consume", "close", "bill"]);
    assert.equal(available.stock(), 7);
    const error = new Error("Incompatible hold tracking level");
    const rejected = setup({ holdError: error });
    await assert.rejects(rejected.close(), error);
    assert.deepEqual(rejected.events, ["consume", "close"]);
});
