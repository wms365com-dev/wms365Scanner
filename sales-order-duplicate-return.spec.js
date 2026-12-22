const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const server = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");
const desktop = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");

function duplicateFixture({ method = "LTL_FREIGHT", locations = [1], split = false, existingId = null, draftLocations = locations } = {}) {
    const source = {
        status: "STAGED", fulfillmentLocationId: "1", orderCode: "TEST-SOURCE", accountName: "TEST",
        shipmentMethod: method, lines: [{ sku: "TEST-SKU", quantity: 7, pickLocations: ["TEST-BIN"] }],
        outboundPallets: { totalPalletsOut: 5, newPalletsUsed: 2 },
        routingTotalWeight: 125.5, routingWeightUom: "KG", routedAt: "TEST", shippedTrackingReference: "TEST"
    };
    const saved = [];
    const start = server.indexOf("async function duplicateWarehousePortalOrder");
    const end = server.indexOf("async function createReturnInboundFromShippedOrder", start);
    const httpError = (status, message) => Object.assign(new Error(message), { status });
    const duplicate = vm.runInNewContext(`(${server.slice(start, end).trim()})`, {
        toPositiveInt: Number,
        assertAppUserCustomerWarehouseAccess: async (_client, _user, { orderId }) => ({
            fulfillmentLocationIds: orderId === 2 ? draftLocations : locations
        }),
        getPortalOrderById: async (_client, id) => ({ ...source, fulfillmentLocationId: id === 2 ? "2" : "1" }),
        scopePortalOrderToFulfillmentLocationIds: (order) => ({ ...order, warehouseAccessScoped: split }),
        shipmentMethodUsesPalletTracking: (value) => value !== "PARCEL",
        appendReturnReference: (value) => `${value}-R`,
        savePortalOrderDraftForAccount: async (_client, _account, payload) => {
            saved.push(payload);
            return { id: 2, orderCode: "TEST-SOURCE-R", status: "DRAFT" };
        },
        insertActivity: async () => {},
        httpError
    });
    const client = { query: async (sql) => {
        if (sql.startsWith("select id, account_name")) return { rowCount: 1, rows: [{ account_name: "TEST" }] };
        if (sql.startsWith("select id from portal_orders")) return existingId ? { rowCount: 1, rows: [{ id: existingId }] } : { rowCount: 0 };
        return { rowCount: 1 };
    } };
    return { saved, run: () => duplicate(client, 1) };
}

test("freight duplicate seeds pallet total and weight but never copies shipment or allocation details", async () => {
    const fixture = duplicateFixture();
    const result = await fixture.run();
    assert.equal(result.order.status, "DRAFT");
    const [payload] = fixture.saved;
    assert.equal(payload.outboundPallets.totalPalletsOut, 5);
    assert.deepEqual(Object.keys(payload.outboundPallets), ["totalPalletsOut"]);
    assert.equal(payload.routingTotalWeight, 125.5);
    assert.equal(payload.routingWeightUom, "KG");
    assert.equal(payload.lines[0].pickLocations, undefined);
    assert.equal(payload.routedAt, undefined);
    assert.equal(payload.shippedTrackingReference, undefined);
});

test("parcel duplicate does not adopt freight metrics", async () => {
    const fixture = duplicateFixture({ method: "PARCEL" });
    await fixture.run();
    assert.equal(fixture.saved[0].outboundPallets, undefined);
    assert.equal(fixture.saved[0].routingTotalWeight, undefined);
});

test("duplicate denies partial warehouse access and refuses to replay an out-of-scope copy", async () => {
    for (const options of [{ locations: [2] }, { split: true }, { existingId: 2 }]) {
        const fixture = duplicateFixture(options);
        await assert.rejects(fixture.run(), { status: 403 });
        assert.equal(fixture.saved.length, 0);
    }
    const replay = duplicateFixture({ existingId: 2, draftLocations: [2] });
    assert.equal((await replay.run()).alreadyExists, true);
    assert.equal(replay.saved.length, 0);
});

test("sales orders expose duplicate and shipped-order return actions", () => {
    assert.match(server, /app\.post\("\/api\/admin\/portal-orders\/:id\/duplicate"/);
    assert.match(server, /app\.post\("\/api\/admin\/portal-orders\/:id\/return-inbound"/);
    assert.match(desktop, /id="salesOrderCommandDuplicateBtn"/);
    assert.match(desktop, /id="salesOrderCommandReturnBtn"/);
    assert.match(desktop, /id="duplicateWarehouseOrderBtn"/);
    assert.match(desktop, /id="createWarehouseReturnBtn"/);
    assert.match(desktop, /async function duplicateWarehouseSalesOrder/);
    assert.match(desktop, /async function createWarehouseSalesOrderReturnInbound/);
});

test("duplicate and return actions remain visible in the mobile order action row", () => {
    assert.match(desktop, /\[ui\.salesOrderCommandDuplicateBtn, ui\.duplicateWarehouseOrderBtn\][\s\S]*?button\.hidden = !canDuplicateOrder/);
    assert.match(desktop, /\[ui\.salesOrderCommandReturnBtn, ui\.createWarehouseReturnBtn\][\s\S]*?button\.hidden = !canCreateReturn/);
    const resetStart = desktop.indexOf("function resetWarehouseSalesOrderForm");
    const saveStart = desktop.indexOf("async function saveWarehouseSalesOrderDraft", resetStart);
    const resetBody = desktop.slice(resetStart, saveStart);
    assert.match(resetBody, /const canDuplicateOrder/);
    assert.match(resetBody, /const canCreateReturn/);
});

test("duplicate order is a reviewable draft with an original-order R reference", () => {
    assert.match(server, /function appendReturnReference\(value\)[\s\S]*?return `\$\{base \|\| "ORDER"\}-R`/);
    assert.match(server, /async function duplicateWarehousePortalOrder[\s\S]*?orderCodeOverride: duplicateCode/);
    assert.match(server, /Duplicated warehouse draft requires review before release/);
    assert.match(server, /duplicated_from_order_id/);
    assert.match(server, /idx_portal_orders_duplicate_source/);
});

test("return inbound requires shipment completion and uses actual shipped quantities", () => {
    assert.match(server, /source\.status !== "SHIPPED"/);
    assert.match(server, /source\.shipmentLines\?\.length \? \(shippedByLineId\.get\(String\(line\.id\)\) \|\| 0\)/);
    assert.match(server, /inboundCodeOverride: returnCode/);
    assert.match(server, /Receive and inspect before putting stock into a pickable location/);
    assert.match(server, /return_from_order_id/);
    assert.match(server, /idx_portal_inbounds_return_source/);
});

test("return and duplicate actions are retry safe", () => {
    assert.match(server, /where duplicated_from_order_id = \$1 limit 1/);
    assert.match(server, /where return_from_order_id = \$1 limit 1/);
    assert.match(server, /alreadyExists: true/g);
});

test("duplicate uses the stable opened id without depending on compact list cache", () => {
    const start = desktop.indexOf("async function duplicateWarehouseSalesOrder");
    const end = desktop.indexOf("async function createWarehouseSalesOrderReturnInbound", start);
    const body = desktop.slice(start, end);
    assert.match(body, /const sourceOrderId = String\(editingWarehouseOrderId\)/);
    assert.match(body, /const currentOrder = getPortalOrderById\(sourceOrderId\)/);
    assert.doesNotMatch(body, /if \(!currentOrder\?\.id\)/);
    assert.match(body, /\/api\/admin\/portal-orders\/\$\{sourceOrderId\}\/duplicate/);
});

test("duplicate opens the server result before a background list refresh", () => {
    const start = desktop.indexOf("async function duplicateWarehouseSalesOrder");
    const end = desktop.indexOf("async function createWarehouseSalesOrderReturnInbound", start);
    const body = desktop.slice(start, end);
    const applyIndex = body.indexOf("applyPortalOrderUpdate(duplicatedOrder)");
    const openIndex = body.indexOf("showSalesOrderDocument(duplicatedOrder");
    const refreshIndex = body.indexOf("queuePortalOrderRefresh()");
    assert.ok(applyIndex >= 0 && openIndex > applyIndex && refreshIndex > openIndex);
    assert.doesNotMatch(body, /await refreshPortalOrdersList/);
    assert.match(body, /saved draft could not be opened/);
});
