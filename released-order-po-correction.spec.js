const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const server = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");
const desktop = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const updatedAt = "2026-12-22T12:00:00.000Z";
const correction = { poNumber: " TEST-NEW ", expectedUpdatedAt: updatedAt };

function fixture(orderFields = {}, { locations = [1], split = false } = {}) {
    const order = {
        id: 7, orderCode: "TEST-ORDER", poNumber: "TEST-OLD", status: "RELEASED",
        fulfillmentLocationId: "1", warehouseShipments: [{ status: "RELEASED" }], ...orderFields
    };
    const writes = [];
    const history = [];
    const client = { query: async (sql, params) => {
        if (sql.startsWith("select")) return { rowCount: 1, rows: [{ updated_at: updatedAt }] };
        writes.push({ sql, params });
        order.poNumber = params[2];
        return { rowCount: 1 };
    } };
    const start = server.indexOf("async function correctReleasedWarehouseOrderPoNumber(");
    const end = server.indexOf("function appendReturnReference", start);
    const correct = vm.runInNewContext(`(${server.slice(start, end).trim()})`, {
        httpError: (status, message) => Object.assign(new Error(message), { status }),
        RBAC_PERMISSIONS: { WAREHOUSE_ADMIN: "admin" },
        PORTAL_ORDER_DOCUMENT_CATEGORIES: {
            SHIPPING_LABEL: "SHIPPING_LABEL", SHIPMENT_BOL: "SHIPMENT_BOL", SHIPMENT_PACKING_SLIP: "SHIPMENT_PACKING_SLIP"
        },
        userHasPermission: (actor, permission) => actor.role === permission,
        assertAppUserCustomerWarehouseAccess: async () => ({ fulfillmentLocationIds: locations }),
        toPositiveInt: Number,
        scopePortalOrderToFulfillmentLocationIds: () => ({ warehouseAccessScoped: split }),
        getPortalOrderById: async () => ({ ...order }),
        insertActivity: async (...args) => history.push(args)
    });
    return { order, writes, history, run: (body = correction, role = "admin") => correct(client, 7, "TEST", body, { role }) };
}

test("released PO correction writes only the PO number and audit event", async () => {
    const f = fixture();
    const order = await f.run();
    assert.equal(order.poNumber, "TEST-NEW");
    assert.equal(order.status, "RELEASED");
    assert.equal(f.writes.length, 1);
    assert.match(f.writes[0].sql, /^update portal_orders set po_number=\$3, updated_at=now\(\) where id=\$1 and account_name=\$2$/);
    assert.equal(f.history.length, 1);
    assert.match(f.history[0][3], /TEST-OLD -> TEST-NEW/);
    await f.run();
    assert.equal(f.writes.length, 1);
    assert.equal(f.history.length, 1);
});

test("invalid, stale, non-admin and warehouse-split corrections write nothing", async () => {
    for (const [body, role, status] of [
        [{ ...correction, poNumber: " " }, "admin", 400],
        [{ ...correction, poNumber: "x".repeat(201) }, "admin", 400],
        [{ ...correction, poNumber: "BAD\nPO" }, "admin", 400],
        [{ ...correction, expectedUpdatedAt: "2026-12-22T11:59:59.000Z" }, "admin", 409],
        [correction, "worker", 403]
    ]) {
        const f = fixture();
        await assert.rejects(f.run(body, role), { status });
        assert.equal(f.writes.length, 0);
        assert.equal(f.history.length, 0);
    }
    for (const scope of [{ locations: [2] }, { split: true }]) {
        const f = fixture({}, scope);
        await assert.rejects(f.run(), { status: 403 });
        assert.equal(f.writes.length, 0);
    }
});

test("PO correction stops once picking, routing, or shipping paperwork exists", async () => {
    for (const fields of [
        ...["DRAFT", "PICKING", "PICKED", "STAGED", "SHIPPED", "CANCELLED"].map(status => ({ status })),
        { routedAt: updatedAt },
        { routingAppointment: { status: "REQUESTED" } },
        { shippedTrackingReference: "TRACK" },
        { warehouseShipments: [{ status: "PICKED" }] },
        { warehouseShipments: [{ status: "RELEASED", bolReference: "TEST-BOL" }] },
        ...["SHIPPING_LABEL", "SHIPMENT_BOL", "SHIPMENT_PACKING_SLIP"].map(documentCategory => ({ documents: [{ documentCategory }] }))
    ]) {
        const f = fixture(fields);
        await assert.rejects(f.run(), { status: 409 });
        assert.equal(f.writes.length, 0);
    }
});

test("PO-only UI save refreshes the list without replacing another pending form edit", async () => {
    const start = desktop.indexOf("function canCorrectWarehouseOrderPoNumber(");
    const end = desktop.indexOf("function canCorrectWarehouseOrderShipTo(", start);
    const order = { id: "7", orderCode: "TEST-ORDER", status: "RELEASED", updatedAt };
    const requests = [];
    const state = {
        norm: value => String(value || "").toUpperCase(),
        getCurrentAppUser: () => ({ role: "warehouse_admin" }),
        getPortalOrderById: () => order,
        editingWarehouseOrderId: "7",
        warehouseOrderHeaderVersion: { id: "7", accountName: "TEST", updatedAt },
        warehouseSalesOrderFormBaseline: JSON.stringify({ poNumber: "TEST-OLD", shipToName: "Unchanged baseline" }),
        runActionWithFeedback: async (_opts, action) => action(),
        resolveActionButton: () => ({}),
        ui: { warehouseOrderPoNumber: { value: " TEST-NEW " }, warehouseOrderShipToName: { value: "Pending edit" } },
        showMessage: (_el, message, kind) => assert.equal(kind, "success", message),
        requestJson: async (url, req) => {
            requests.push({ url, method: req.method, body: JSON.parse(req.body) });
            return { order: { ...order, poNumber: "TEST-NEW", updatedAt: "2026-12-22T12:01:00.000Z" } };
        },
        mergePortalOrderRecord: saved => { state.saved = saved; },
        renderPortalOrdersList: () => { state.listRefreshed = true; }
    };
    vm.runInNewContext(desktop.slice(start, end), state);
    assert.equal(state.canCorrectWarehouseOrderPoNumber(order), true);
    assert.equal(state.canCorrectWarehouseOrderPoNumber({ ...order, warehouseAccessScoped: true }), false);
    await state.saveWarehouseOrderPoNumberCorrection();
    assert.deepEqual(requests, [{ url: "/api/admin/portal-orders/7", method: "PUT", body: {
        accountName: "TEST", poNumberCorrection: { poNumber: "TEST-NEW", expectedUpdatedAt: updatedAt }
    } }]);
    assert.equal(state.saved.poNumber, "TEST-NEW");
    assert.equal(state.listRefreshed, true);
    assert.equal(state.ui.warehouseOrderShipToName.value, "Pending edit");
    assert.deepEqual(JSON.parse(state.warehouseSalesOrderFormBaseline), { poNumber: "TEST-NEW", shipToName: "Unchanged baseline" });
    assert.match(desktop, /id="warehouseOrderSavePoNumberBtn" type="button" hidden/);
    assert.match(desktop, /warehouseOrderSavePoNumberBtn\?\.addEventListener\("click", saveWarehouseOrderPoNumberCorrection/);
});
