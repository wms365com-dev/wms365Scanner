const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const server = fs.readFileSync(require.resolve("./server"), "utf8");
const desktop = fs.readFileSync(require.resolve("./index.html"), "utf8");

function slice(source, from, to) {
    const start = source.indexOf(from);
    const end = source.indexOf(to, start + from.length);
    assert.ok(start >= 0 && end > start);
    return source.slice(start, end);
}

const address = {
    shipToName: "Receiving Desk", shipToAddress1: "88 Commerce Lane", shipToAddress2: "Suite B",
    shipToCity: "Mississauga", shipToState: "ON", shipToPostalCode: "L5T 1V6", shipToCountry: "CA"
};
const updatedAt = "2026-12-05T15:00:00.000Z";
const correctionInput = { ...address, confirmed: true, expectedUpdatedAt: updatedAt };

function correctionFixture(order = {}, options = {}) {
    const writes = [];
    const source = { ...address, shipToAddress2: "Suite 8", orderCode: "TEST-CORRECTION", status: "RELEASED", ...order };
    const correction = vm.runInNewContext(slice(server, "function assertWarehouseOrderShipToCorrectionAllowed(", "function appendReturnReference(")
        + "\ncorrectOpenWarehouseOrderShipTo", {
        userHasPermission: () => options.permitted !== false,
        RBAC_PERMISSIONS: { WAREHOUSE_ADMIN: "warehouse_admin" },
        PORTAL_ORDER_DOCUMENT_CATEGORIES: { SHIPPING_LABEL: "SHIPPING_LABEL", SHIPMENT_BOL: "SHIPMENT_BOL" },
        httpError: (statusCode, message) => Object.assign(new Error(message), { statusCode }),
        assertAppUserCustomerWarehouseAccess: async (_, _user, scope) => {
            assert.equal(scope.accountName, "CODEX PORTAL SYSTEM TEST");
            assert.equal(scope.orderId, 33);
            if (options.denied) throw Object.assign(new Error("Wrong warehouse"), { statusCode: 403 });
            return { fulfillmentLocationIds: [1] };
        },
        getPortalOrderById: async () => writes.length ? { ...source, ...address } : source,
        scopePortalOrderToFulfillmentLocationIds: (value) => value,
        sanitizeShipToAddressValidationInput: (value) => value,
        validateManualShipToAddressShape: () => [],
        buildAddressFingerprint: () => "corrected",
        insertActivity: async () => {}
    });
    const client = {
        async query(sql, params) {
            if (/^select .*for update/.test(sql)) {
                assert.deepEqual(Array.from(params), [33, "CODEX PORTAL SYSTEM TEST"]);
                return { rowCount: options.wrongCompany ? 0 : 1, rows: [{ updated_at: updatedAt }] };
            }
            writes.push({ sql, params: Array.from(params) });
            return { rowCount: 1 };
        }
    };
    return { writes, save: (body = correctionInput) => correction(client, 33, "CODEX PORTAL SYSTEM TEST", body, {}) };
}

test("a confirmed destination correction changes only the order address and verification metadata", async () => {
    for (const status of ["RELEASED", "STAGED"]) {
        const f = correctionFixture({ status });
        assert.equal((await f.save()).shipToAddress2, "Suite B");
        assert.equal(f.writes.length, 1);
        assert.match(f.writes[0].sql, /set ship_to_name=\$3, ship_to_address1=\$4, ship_to_address2=\$5/);
        assert.doesNotMatch(f.writes[0].sql, /portal_order_allocations|warehouse_shipments|inventory_lines|\bstatus\s*=/);
        assert.deepEqual(f.writes[0].params.slice(0, 6), [33, "CODEX PORTAL SYSTEM TEST", "Receiving Desk", "88 Commerce Lane", "Suite B", "Mississauga"]);
    }
});

test("a prepared staged BOL stays attached when the order address is corrected", async () => {
    const shipment = { status: "STAGED", bolReference: "TEST-BOL" };
    const document = { documentCategory: "SHIPMENT_BOL" };
    const f = correctionFixture({ status: "STAGED", warehouseShipments: [shipment], documents: [document] });
    const order = await f.save();
    assert.equal(order.shipToAddress2, "Suite B");
    assert.equal(order.warehouseShipments[0], shipment);
    assert.equal(order.documents[0], document);
    assert.equal(f.writes.length, 1);
    assert.doesNotMatch(f.writes[0].sql, /warehouse_shipments|portal_order_documents/);
});

test("unconfirmed, stale, unauthorized, booked, labelled and shipped records never write a new address", async () => {
    for (const [order, options, input, statusCode] of [
        [{}, {}, { ...correctionInput, confirmed: false }, 400],
        [{}, {}, { ...correctionInput, expectedUpdatedAt: "2026-12-05T14:00:00Z" }, 409],
        [{}, { permitted: false }, correctionInput, 403],
        [{}, { wrongCompany: true }, correctionInput, 404],
        [{}, { denied: true }, correctionInput, 403],
        [{ warehouseAccessScoped: true }, {}, correctionInput, 403],
        [{ status: "SHIPPED" }, {}, correctionInput, 409],
        [{ routedAt: updatedAt }, {}, correctionInput, 409],
        [{ documents: [{ documentCategory: "SHIPPING_LABEL" }] }, {}, correctionInput, 409]
    ]) {
        const f = correctionFixture(order, options);
        await assert.rejects(f.save(input), { statusCode });
        assert.deepEqual(f.writes, []);
    }
});

test("BOL Save consumes the same full order that populated the modal, not the summary list", () => {
    const open = slice(desktop, "async function openWarehouseOrderBolModal(", "function collectOrderBolPayload(");
    const submit = slice(desktop, "async function saveAndGenerateWarehouseOrderBol(", "async function deleteWarehouseSalesOrder(");
    assert.match(open, /currentOrderBolDetail = order/);
    assert.match(submit, /const order = currentOrderBolDetail/);
    assert.doesNotMatch(submit, /getPortalOrderById\(/);
    assert.match(submit, /encodeURIComponent\(orderId\)/);
});

test("a successful release shows the released record instead of resetting to a blank order", () => {
    const release = slice(desktop, "async function releaseWarehouseSalesOrder(", "function canCorrectWarehouseOrderShipTo(");
    assert.match(release, /showSalesOrderDocument\(releasedOrder/);
    assert.doesNotMatch(release, /resetWarehouseSalesOrderForm\(\)/);
});

function warehouseOrderReleaseFixture({ draft = false, rejectRelease = false } = {}) {
    const calls = [];
    const shown = [];
    const messages = [];
    const draftOrder = { id: "41", orderCode: "TEST-ORDER-41", accountName: "TEST COMPANY", status: "DRAFT" };
    const released = { ...draftOrder, status: "RELEASED" };
    let finishRefresh;
    const refresh = new Promise((resolve, reject) => { finishRefresh = { resolve, reject }; });
    const context = {
        editingWarehouseOrderId: draft ? "" : "41",
        ui: { warehouseOrderMessage: "form", portalOrdersMessage: "queue" },
        HTMLElement: class {}, COMPANY_FEATURE_KEYS: { ORDER_ENTRY: "ORDER_ENTRY" },
        getWarehouseSalesOrderCompany: () => "TEST COMPANY", companyHasFeature: () => true,
        resolveActionButton: () => null, runActionWithFeedback: async (_, action) => action(),
        collectWarehouseSalesOrderPayload: () => ({ accountName: "TEST COMPANY", fulfillmentLocationId: 1 }),
        getCompanyOutboundFulfillmentAssignments: () => [{ fulfillmentLocationId: 1 }],
        getPortalOrderById: () => null,
        sanitizePortalOrderRecord: value => value,
        mergePortalOrderRecord: value => value,
        resetWarehouseSalesOrderForm: value => { context.editingWarehouseOrderId = value.id; },
        showSalesOrderDocument: value => shown.push(value),
        showMessage: (where, message, tone) => messages.push({ where, message, tone }),
        refreshPortalOrdersList: () => { calls.push("refresh"); return refresh; },
        requestJson: async url => {
            calls.push(url);
            if (url === "/api/admin/portal-orders") return { order: draftOrder };
            if (rejectRelease) throw new Error("Release was rejected");
            return { order: released };
        }
    };
    const run = vm.runInNewContext(slice(desktop, "async function saveWarehouseSalesOrderDraft(", "function canCorrectWarehouseOrderShipTo(")
        + "\nreleaseWarehouseSalesOrder", context);
    return { run, calls, shown, messages, finishRefresh };
}

test("release from a new order keeps the confirmed order visible even if queue refresh fails", async () => {
    const fixture = warehouseOrderReleaseFixture({ draft: true });
    const pending = fixture.run();
    await new Promise(resolve => setImmediate(resolve));
    const alreadyShown = fixture.shown[0]?.orderCode;
    // Complete the failed refresh even on a regression so the action cannot hang the test.
    fixture.finishRefresh.reject(new Error("List refresh timed out"));
    const response = await pending;
    assert.equal(response?.order?.status, "RELEASED");
    assert.equal(alreadyShown, "TEST-ORDER-41");
    assert.deepEqual(fixture.calls, ["/api/admin/portal-orders", "/api/admin/portal-orders/41/release", "refresh"]);
    assert.equal(fixture.shown[0]?.orderCode, "TEST-ORDER-41");
    assert.ok(fixture.messages.some(x => x.where === "form" && x.tone === "success" && x.message.includes("TEST-ORDER-41")));
    assert.ok(fixture.messages.some(x => x.where === "queue" && x.message.includes("refresh")));
    assert.equal(fixture.messages.some(x => x.where === "form" && x.tone === "error"), false);
});

test("a rejected release never shows a released order or refreshes the queue", async () => {
    const fixture = warehouseOrderReleaseFixture({ rejectRelease: true });
    assert.equal(await fixture.run(), null);
    assert.deepEqual(fixture.calls, ["/api/admin/portal-orders/41/release"]);
    assert.deepEqual(fixture.shown, []);
    assert.deepEqual(fixture.messages, [{ where: "form", message: "Release was rejected", tone: "error" }]);
});

test("inventory lookup ignores an older request that finishes after the current search", async () => {
    const pending = [];
    const counts = [];
    const lookup = vm.runInNewContext(slice(desktop, "async function performSingleSearch(", "async function performMultiSearch(")
        + "\nperformSingleSearch", {
        inventorySearchRequest: 0, searchMode: "sku", lastSingleSearch: null, lastMultiSearch: null, currentSearchView: null,
        ui: { searchAccount: { value: "COMPANY" } }, norm: String, getScopedCompanyValue: String,
        syncServerState: () => new Promise((resolve) => pending.push(resolve)),
        getScopedInventory: () => [{ sku: "EARLIER" }, { sku: "CURRENT" }, { sku: "CURRENT" }],
        renderSingleSearch: () => {},
        setSearchResultsMarkup: () => {},
        num: String, esc: String,
        showMessage: (_, text) => counts.push(text)
    });
    const old = lookup("EARLIER");
    const current = lookup("CURRENT");
    assert.deepEqual(counts, ["Searching inventory...", "Searching inventory..."]);
    pending[1]();
    await current;
    pending[0]();
    await old;
    assert.deepEqual(counts, ["Searching inventory...", "Searching inventory...", "Found 2 matching lines."]);
});

function inboundFixture(status, options = {}) {
    const writes = [];
    const input = {
        referenceNumber: "TEST-PO", carrierName: "", expectedDate: "2026-12-07", contactName: "Receiving",
        contactPhone: "", notes: "Use second dock", expectedUpdatedAt: updatedAt
    };
    const correct = vm.runInNewContext(slice(server, "async function correctOpenWarehouseInboundHeader(", "async function updateWarehousePortalInbound(")
        + "\ncorrectOpenWarehouseInboundHeader", {
        userHasPermission: () => options.allowed !== false,
        RBAC_PERMISSIONS: { WAREHOUSE_ADMIN: "warehouse_admin" },
        httpError: (statusCode, message) => Object.assign(new Error(message), { statusCode }),
        assertAppUserFulfillmentLocationAccess: async () => {
            if (options.wrongWarehouse) throw Object.assign(new Error("Wrong warehouse"), { statusCode: 403 });
        },
        normalizeFreeText: String, normalizeDateInput: String, insertActivity: async () => {},
        getPortalInboundById: async () => ({ status, inboundCode: "TEST-PO", notes: input.notes })
    });
    const client = { async query(sql, params) {
        if (sql.startsWith("select status")) {
            assert.deepEqual(Array.from(params), [16, "CODEX PORTAL SYSTEM TEST"]);
            assert.match(sql, /for update/);
            return { rowCount: options.wrongCompany ? 0 : 1, rows: [{ status, fulfillment_location_id: 1, updated_at: updatedAt,
                expected_date: options.oldDate || input.expectedDate, received_at: options.receivedAt }] };
        }
        if (sql.startsWith("select 1")) return { rowCount: options.appointment ? 1 : 0 };
        writes.push({ sql, params: Array.from(params) });
        return { rowCount: 1 };
    } };
    return { writes, save: (changes = {}) => correct(client, 16, "CODEX PORTAL SYSTEM TEST", { ...input, ...changes }, {}) };
}

test("a submitted or arrived purchase order saves details without changing quantities, status or stock", async () => {
    for (const status of ["SUBMITTED", "ARRIVED"]) {
        const f = inboundFixture(status);
        assert.equal((await f.save()).notes, "Use second dock");
        assert.equal(f.writes.length, 1);
        assert.match(f.writes[0].sql, /^update portal_inbounds set reference_number=/);
        assert.doesNotMatch(f.writes[0].sql, /inventory|receiving_draft|receipt_allocations|portal_inbound_lines|\bstatus\s*=/);
    }
    assert.match(desktop, /id="saveWarehouseInboundHeaderBtn"[^>]*>Save Purchase Order Details/);
    assert.match(desktop, /receive|receiving/i);
    assert.match(desktop, /lockedInbound && !receiving/);
});

test("purchase corrections reject received, stale, invalid, booked and out-of-scope changes", async () => {
    for (const [status, options, input, statusCode] of [
        ["RECEIVED", {}, {}, 409],
        ["ARRIVED", { receivedAt: updatedAt }, {}, 409],
        ["ARRIVED", { oldDate: "2026-12-08" }, {}, 409],
        ["SUBMITTED", { oldDate: "2026-12-08", appointment: true }, {}, 409],
        ["SUBMITTED", { wrongWarehouse: true }, {}, 403],
        ["SUBMITTED", { allowed: false }, {}, 403],
        ["SUBMITTED", { wrongCompany: true }, {}, 404],
        ["SUBMITTED", {}, { expectedUpdatedAt: "2026-12-05T10:00:00Z" }, 409],
        ["SUBMITTED", {}, { expectedDate: "2027-02-30" }, 400]
    ]) {
        const f = inboundFixture(status, options);
        await assert.rejects(f.save(input), { statusCode });
        assert.deepEqual(f.writes, []);
    }
});
