const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const serverSource = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");
const portalSource = fs.readFileSync(path.join(__dirname, "portal.html"), "utf8");
const warehouseSource = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const { normalizePortalInboundDeliveryPlan } = require("./server");
const vm = require("node:vm");

test("inbound schema and status normalization include draft", () => {
    assert.match(serverSource, /constraint \$\{PORTAL_INBOUND_STATUS_CHECK\} check \(\$\{PORTAL_INBOUND_STATUS_EXPRESSION\}\)/);
    assert.match(serverSource, /\["DRAFT", "SUBMITTED", "ARRIVED", "RECEIVED"/);
    assert.match(serverSource, /alter table company_fulfillment_locations add column if not exists customer_portal_visible boolean not null default true/);
});
test("customer inbound changes are account scoped", () => {
    const start = serverSource.indexOf('app.put("/api/portal/inbounds/:id"');
    const end = serverSource.indexOf('app.post("/api/portal/inbounds/:id/status"', start);
    assert.ok(start >= 0 && end > start);
    assert.match(serverSource.slice(start, end), /session\.access\.accountName/);
    assert.match(serverSource, /normalizeText\(current\.accountName\) !== normalizedAccount/);
});
test("unsafe inbound reopening is blocked", () => {
    assert.match(serverSource, /Only draft purchase orders can be edited/);
    assert.match(serverSource, /portal_inbound_receipt_allocations where inbound_id=\$1/);
    assert.match(serverSource, /pallet_status <> 'PLANNED'/);
    assert.match(serverSource, /Cancel the active delivery appointment before returning/);
});
test("submission requires date and receiving document", () => {
    assert.match(serverSource, /Choose tomorrow or a future arrival date before submitting/);
    assert.match(serverSource, /Attach at least one BOL or packing slip before submitting this inbound/);
});
test("both user surfaces expose correction actions", () => {
    assert.match(portalSource, /id="saveInboundDraftBtn"/);
    assert.match(portalSource, /data-return-inbound-draft/);
    assert.match(warehouseSource, /data-next-status="DRAFT"/);
    assert.match(warehouseSource, /inboundStatus !== "DRAFT"/);
});

test("customer delivery plans allow an incomplete draft and count standard and oversize pallets separately", () => {
    assert.equal(normalizePortalInboundDeliveryPlan(undefined), null);
    assert.equal(normalizePortalInboundDeliveryPlan({ windowStart: "09:00" }).windowEnd, "");
    assert.deepEqual(normalizePortalInboundDeliveryPlan({
        windowStart: "09:00", windowEnd: "11:00", standardPallets: "3", oversizePallets: "2"
    }, { required: true }), { windowStart: "09:00", windowEnd: "11:00", standardPallets: 3, oversizePallets: 2, totalPallets: 5 });
    assert.equal(normalizePortalInboundDeliveryPlan({
        windowStart: "14:00", windowEnd: "15:00", oversizePallets: 2
    }, { required: true }).totalPallets, 2);
});

test("customer PO submission rejects missing or invalid requested times and pallet counts", () => {
    const base = { windowStart: "09:00", windowEnd: "10:00", standardPallets: 1, oversizePallets: 0 };
    for (const invalid of [
        { windowStart: "" }, { windowEnd: "" }, { windowStart: "09:60" }, { windowStart: "10:00" },
        { windowEnd: "15:01" }, { standardPallets: 0 }, { standardPallets: -1 }, { standardPallets: 1.5 },
        { oversizePallets: 10000 }, { oversizePallets: true }
    ]) {
        assert.throws(() => normalizePortalInboundDeliveryPlan({ ...base, ...invalid }, { required: true }), { statusCode: 400 });
    }
    assert.match(serverSource, /if \(!saveAsDraft\) normalizePortalInboundDeliveryPlan\(rawInbound\?\.deliveryPlan, \{ required: true \}\)/);
    assert.match(serverSource, /normalizePortalInboundDeliveryPlan\(current\.deliveryPlan, \{ required: true \}\)/);
    assert.match(portalSource, /Standard: 40 x 48 x 55 inches\. Any pallet outside those dimensions is Oversize\./);
});

test("loading and saving an existing portal user keeps purchase and sales permissions independent", () => {
    const extract = (name) => {
        const start = warehouseSource.indexOf(`        function ${name}(`);
        return warehouseSource.slice(start, warehouseSource.indexOf("\n        }", start) + 10);
    };
    const saved = { id: "7", accountName: "TEST", email: "test@example.invalid", featureFlags: { CUSTOMER_PORTAL: true },
        portalPermissions: { "order-entry": false, "inbound-entry": true } };
    const ui = { portalPermOrders: {}, portalPermInbounds: {} };
    const context = vm.createContext({
        saved, ui, norm: (value) => value, PORTAL_PERMISSION_KEYS: { ORDER_ENTRY: "order-entry", INBOUND_ENTRY: "inbound-entry" }
    });
    const actual = vm.runInContext([
        extract("sanitizePortalAccessRecord"),
        extract("setPortalAccessPermissionInputs"),
        extract("readPortalAccessPermissions"),
        "const record = sanitizePortalAccessRecord(saved); setPortalAccessPermissionInputs(record.portalPermissions);",
        "JSON.stringify({ orders: readPortalAccessPermissions()['order-entry'], inbounds: readPortalAccessPermissions()['inbound-entry'], feature: record.featureFlags.CUSTOMER_PORTAL });"
    ].join("\n"), context);
    assert.deepEqual(JSON.parse(actual), { orders: false, inbounds: true, feature: true });
});
