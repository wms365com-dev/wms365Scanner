"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const server = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");
const desktop = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const methodSource = server.slice(server.indexOf("async function saveStagedPortalOrderShipmentMethod("), server.indexOf("async function preparePortalOrderBillOfLading("));
const input = { shipmentMethod: "PARCEL", expectedShipmentMethod: "LTL_FREIGHT" };
const actor = { id: 42, full_name: "Warehouse Admin" };

function fixture({ order = {}, shipment = {}, evidence = {}, denyWarehouse = false, split = false } = {}) {
    const updates = [];
    const audits = [];
    const reads = [];
    const parent = {
        status: "STAGED", fulfillment_location_id: 4, shipment_method: "LTL_FREIGHT",
        ship_to_address1: "1 Test Street", ship_to_city: "Toronto", ship_to_state: "ON",
        ship_to_postal_code: "M1M 1M1", ship_to_country: "Canada", ...order
    };
    const child = { id: 2, account_name: "TEST COMPANY", status: "STAGED", fulfillment_location_id: 4, shipment_method: "LTL_FREIGHT", ...shipment };
    const db = {
        async query(sql, parameters) {
            if (sql.startsWith("update")) {
                updates.push({ sql, parameters });
                return { rows: [], rowCount: 1 };
            }
            reads.push(sql);
            if (sql.includes("from portal_orders")) return { rows: [parent] };
            if (sql.includes("from warehouse_shipments")) return { rows: split ? [child, { ...child, id: 3 }] : [child] };
            if (sql.includes("from order_routing_requests")) return { rows: [evidence] };
            assert.fail("Unexpected query " + sql);
        }
    };
    const httpError = (status, message) => Object.assign(new Error(message), { status });
    const make = new Function("PORTAL_ORDER_SHIPMENT_METHODS", "PORTAL_ORDER_DOCUMENT_CATEGORIES", "REQUIRED_SHIPMENT_DOCUMENT_CATEGORIES", "httpError",
        "assertAppUserFulfillmentLocationAccess", "normalizeFreeText", "insertActivity", methodSource + "\nreturn saveStagedPortalOrderShipmentMethod;");
    const save = make({ PARCEL: "PARCEL", LTL_FREIGHT: "LTL_FREIGHT", CUSTOMER_PICKUP: "CUSTOMER_PICKUP", FTL_FREIGHT: "FTL_FREIGHT" },
        { SHIPPING_LABEL: "SHIPPING_LABEL" }, ["SHIPMENT_BOL", "SHIPMENT_PACKING_SLIP", "SHIPMENT_LOAD_PHOTO"], httpError,
        async (_db, user, location) => {
            assert.equal(user, actor);
            assert.equal(location, 4);
            if (denyWarehouse) throw httpError(403, "Access denied");
        }, (value) => String(value || "").trim(), (...record) => audits.push(record));
    return { run: (body = input) => save(db, 9, "TEST COMPANY", body, actor), updates, reads, audits };
}

test("only the two staged shipment methods and an audit event are written", async () => {
    const { run, updates, reads, audits } = fixture();
    await run();
    assert.deepEqual(updates.map(({ parameters }) => parameters), [[9, "TEST COMPANY", "PARCEL"], [2, 9, "PARCEL"]]);
    assert.match(updates[0].sql, /^update portal_orders set shipment_method=/);
    assert.match(updates[1].sql, /^update warehouse_shipments set shipment_method=/);
    assert.ok(reads.slice(0, 2).every(sql => sql.includes("for update")));
    assert.equal(audits.length, 1);
});

test("invalid, stale, split and out-of-scope method changes do not write", async () => {
    for (const [options, body, status] of [
        [{}, { ...input, shipmentMethod: "misspelled" }, 400],
        [{}, { ...input, expectedShipmentMethod: "FTL_FREIGHT" }, 409],
        [{ order: { status: "SHIPPED" } }, input, 409],
        [{ shipment: { status: "PICKED" } }, input, 409],
        [{ shipment: { account_name: "WRONG COMPANY" } }, input, 409],
        [{ shipment: { shipment_method: "FTL_FREIGHT" } }, input, 409],
        [{ shipment: { fulfillment_location_id: 5 } }, input, 409],
        [{ split: true }, input, 409],
        [{ denyWarehouse: true }, input, 403],
        [{ order: { ship_to_postal_code: "" } }, input, 400]
    ]) {
        const { run, updates, audits } = fixture(options);
        await assert.rejects(run(body), { status });
        assert.deepEqual(updates, []);
        assert.deepEqual(audits, []);
    }
});

test("routing, tracking, BOL, package verification, or saved proof prevent a method change", async () => {
    for (const options of [
        { order: { routed_at: "today" } },
        { order: { shipped_tracking_reference: "TRACK" } },
        { shipment: { bol_reference: "BOL" } },
        { shipment: { package_count_reference_hash: "package" } },
        { shipment: { tracking_reference: "TRACK" } },
        { evidence: { routed: true } },
        { evidence: { proof: true } }
    ]) {
        const { run, updates, audits } = fixture(options);
        await assert.rejects(run(), { status: 409 });
        assert.deepEqual(updates, []);
        assert.deepEqual(audits, []);
    }
});

test("retrying an already saved method is a scoped no-op", async () => {
    const { run, updates, audits } = fixture({ order: { shipment_method: "PARCEL" }, shipment: { shipment_method: "PARCEL" } });
    await run();
    assert.deepEqual(updates, []);
    assert.deepEqual(audits, []);
});

test("staged method save uses a distinct warehouse-admin route, not the shipping action", () => {
    const route = server.slice(server.indexOf('app.put("/api/admin/portal-orders/:id/staged-shipment-method"'), server.indexOf('app.post("/api/admin/portal-orders/:id/bill-of-lading/prepare"'));
    assert.match(route, /requireWarehouseAdmin\(\)/);
    assert.match(route, /assertAppUserCustomerWarehouseAccess/);
    assert.match(route, /withTransaction/);
    assert.doesNotMatch(route, /updateAdminPortalOrderStatus|queue.*Email|reserve|deduct/i);
    const click = desktop.indexOf('const methodSave = event.target.closest("[data-save-staged-shipment-method]")');
    const handler = desktop.slice(click, desktop.indexOf('const shipButton = event.target.closest("[data-portal-ship-confirmation]")', click));
    assert.match(handler, /staged-shipment-method/);
    assert.match(handler, /method: "PUT"/);
    assert.match(handler, /expectedShipmentMethod/);
    assert.doesNotMatch(handler, /\/status|queue.*Email|SHIPPED/);
    assert.match(desktop, /canSaveStagedShipmentMethod\(order\) \? [^\n]*Save Shipment Type/);
});
