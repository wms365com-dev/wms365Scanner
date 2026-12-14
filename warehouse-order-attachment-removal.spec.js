"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const server = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");
const desktop = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const source = server.slice(server.indexOf("const REMOVABLE_DRAFT_ATTACHMENT_CATEGORIES"), server.indexOf("function assertPortalOrderCanReceiveDocuments("));
const failure = (status, message) => Object.assign(new Error(message), { status });

function fixture({ creator = "6", status = "DRAFT", archived = false, scoped = false, denied = false, featureOff = false, removed = true } = {}) {
    const calls = [];
    const audit = [];
    const order = { id: "7", orderCode: "TEST-ORDER", status, documents: [{ id: "11" }, { id: "12" }] };
    const client = { query: async (sql, values) => {
        calls.push({ sql, values });
        if (sql.includes("for update")) return { rows: [{ account_name: "TEST", created_by_app_user_id: creator, status, archived_at: archived ? "now" : null }] };
        if (sql.startsWith("delete")) return { rowCount: removed ? 1 : 0 };
        return { rows: [{ id: "12" }] };
    } };
    const read = new Function(
        "PORTAL_ORDER_DOCUMENT_CATEGORIES", "toPositiveInt", "httpError",
        "assertAppUserCustomerWarehouseAccess", "assertCompanyFeatureEnabled", "COMPANY_FEATURE_KEYS",
        "getPortalOrderById", "scopePortalOrderToFulfillmentLocationIds", "insertActivity",
        source + "\nreturn { addWarehouseDraftAttachmentControls, removeWarehouseDraftAttachment };"
    );
    const controls = read(
        Object.fromEntries(["GENERAL", "SHIPMENT_BOL", "SHIPMENT_PACKING_SLIP", "SHIPMENT_LOAD_PHOTO"].map((key) => [key, key])),
        Number, failure,
        async (_client, _user, scope) => {
            assert.deepEqual(scope, { accountName: "TEST", orderId: 7 });
            if (denied) throw failure(403, "wrong scope");
            return { fulfillmentLocationIds: [1] };
        },
        async () => { if (featureOff) throw failure(403, "feature off"); }, { ORDER_ENTRY: "ORDER_ENTRY" },
        async () => order, (current) => ({ ...current, warehouseAccessScoped: scoped }),
        async (...values) => audit.push(values)
    );
    return { ...controls, client, calls, audit, order, remove: (user = { id: 6 }) => controls.removeWarehouseDraftAttachment(client, 7, 11, user) };
}

test("creator can remove one eligible attachment without a write to the order", async () => {
    const f = fixture();
    const result = await f.remove();
    assert.deepEqual(result.documents, [{ id: "12", canRemoveFromDraft: true }]);
    assert.equal(result.status, "DRAFT");
    assert.match(f.calls[0].sql, /for update/);
    const deletion = f.calls.find(({ sql }) => sql.startsWith("delete"));
    assert.match(deletion.sql, /where order_id=\$1 and id=\$2 and warehouse_shipment_id is null/);
    assert.deepEqual(deletion.values, [7, 11, ["GENERAL", "SHIPMENT_BOL", "SHIPMENT_PACKING_SLIP", "SHIPMENT_LOAD_PHOTO"]]);
    assert.equal(f.calls.some(({ sql }) => /^update /i.test(sql)), false);
    assert.equal(f.audit.length, 1);
});

test("unverified creator, another user, and inaccessible company or warehouse cannot delete", async () => {
    for (const [options, user] of [
        [{ creator: null }, { id: 6 }], [{}, { id: 99 }], [{}, {}], [{ denied: true }],
        [{ scoped: true }], [{ featureOff: true }]
    ]) {
        const f = fixture(options);
        await assert.rejects(f.remove(user), { status: 403 });
        assert.equal(f.calls.some(({ sql }) => sql.startsWith("delete")), false);
        assert.equal(f.audit.length, 0);
    }
});

test("released, shipped or archived orders, and protected or foreign attachments, remain untouched", async () => {
    for (const options of [{ status: "RELEASED" }, { status: "SHIPPED" }, { archived: true }]) {
        const f = fixture(options);
        await assert.rejects(f.remove(), { status: 409 });
        assert.equal(f.calls.some(({ sql }) => sql.startsWith("delete")), false);
    }
    const f = fixture({ removed: false });
    await assert.rejects(f.remove(), { status: 404 });
    assert.equal(f.audit.length, 0);
});

test("controls are server-scoped and do not disclose a creator ID", async () => {
    const f = fixture();
    const result = await f.addWarehouseDraftAttachmentControls(f.client, f.order, { id: 6 });
    assert.deepEqual(result.documents.map((d) => d.canRemoveFromDraft), [false, true]);
    assert.equal("creatorAppUserId" in result, false);
    assert.match(f.calls[0].sql, /o\.created_by_app_user_id=\$2/);
    assert.match(f.calls[0].sql, /d\.warehouse_shipment_id is null and d\.document_category=any/);
    f.calls.length = 0;
    for (const order of [{ ...f.order, status: "SHIPPED" }, { ...f.order, warehouseAccessScoped: true }]) {
        assert.equal(await f.addWarehouseDraftAttachmentControls(f.client, order, { id: 6 }), order);
    }
    assert.equal(f.calls.length, 0);
});

test("creator is set on new warehouse orders only; legacy schema receives a nullable column", () => {
    const save = server.slice(server.indexOf("async function savePortalOrderDraftForAccount("), server.indexOf("async function savePortalOrderDraft(", server.indexOf("async function savePortalOrderDraftForAccount(")));
    assert.match(save, /creatorAppUserId = null/);
    assert.equal((save.match(/created_by_app_user_id/g) || []).length, 1);
    assert.match(save, /savedOrderId = insertResult\.rows\[0\]\.id;[\s\S]*created_by_app_user_id = \$3/);
    assert.match(server, /creatorAppUserId: appUser\?\.id/);
    assert.match(server, /\["portal_orders", "created_by_app_user_id", "bigint"\]/);
    assert.match(server, /add column if not exists created_by_app_user_id bigint/);
    assert.match(server, /app\.delete\("\/api\/admin\/portal-orders\/:id\/documents\/:documentId"/);
    assert.doesNotMatch(server, /app\.delete\("\/api\/portal\/orders/);
});

test("delete is a confirmed document action; it does not reset unsaved edits or remove the order", () => {
    const start = desktop.indexOf('const removeAttachmentButton =');
    const handler = desktop.slice(start, desktop.indexOf("const orderDocumentsButton", start));
    assert.match(desktop, /draftOrderId && document\.canRemoveFromDraft === true/);
    assert.match(handler, /window\.confirm/);
    assert.match(handler, /\/documents\/\$\{encodeURIComponent\(attachmentId\)\}/);
    assert.match(handler, /method: "DELETE"/);
    assert.match(handler, /mergePortalOrderRecord/);
    assert.doesNotMatch(handler, /resetWarehouseSalesOrderForm|applyPortalOrderUpdate/);
});
