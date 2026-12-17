"use strict";

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const test = require("node:test");
const { DataType, newDb } = require("pg-mem");
const {
    changePortalDraftAttachment,
    getPortalDraftEditableAttachmentIds,
    getPortalRouteRule,
    PORTAL_PERMISSION_KEYS,
    readPortalAttachmentId
} = require("./server");

const source = readFileSync(require.resolve("./server"), "utf8");
const portal = readFileSync(require.resolve("./portal.html"), "utf8");
const session = (accountName, id) => ({
    access: { accountName, email: "test-owner@example.invalid" },
    accessRow: { id }
});

async function fixture() {
    const memory = newDb();
    memory.public.registerFunction({ name: "btrim", args: [DataType.text], returns: DataType.text,
        implementation: (value) => value.trim() });
    memory.public.none(`
        create table portal_orders (
            id bigint, account_name text, order_code text, status text, created_at timestamptz,
            archived_at timestamptz, portal_access_id bigint, fulfillment_location_id bigint,
            shipped_tracking_reference text
        );
        create table portal_order_documents (
            id bigint, order_id bigint, warehouse_shipment_id bigint, document_category text,
            uploaded_by_portal_access_id bigint, created_at timestamptz, uploaded_by text
        );
        create table company_fulfillment_locations (
            account_name text, fulfillment_location_id bigint, allow_outbound boolean, customer_portal_visible boolean
        );
        create table fulfillment_locations (id bigint, is_active boolean);
        insert into fulfillment_locations values (10,true),(11,true),(12,false);
        insert into company_fulfillment_locations values
            ('TEST COMPANY',10,true,true),('TEST COMPANY',11,true,false),('TEST COMPANY',12,true,true),
            ('OTHER COMPANY',10,true,true);
        insert into portal_orders values
            (1,'TEST COMPANY','TEST-1','DRAFT','2026-12-16',null,70,10,''),
            (2,'TEST COMPANY','TEST-2','RELEASED','2026-12-16',null,70,10,''),
            (3,'TEST COMPANY','TEST-3','DRAFT','2026-12-16',null,70,11,''),
            (4,'OTHER COMPANY','TEST-4','DRAFT','2026-12-16',null,70,10,''),
            (5,'TEST COMPANY','TEST-5','DRAFT','2026-12-16','2026-12-17',70,10,''),
            (6,'TEST COMPANY','TEST-6','DRAFT','2026-12-16',null,70,10,'HAS-TRACKING'),
            (7,'TEST COMPANY','TEST-7','DRAFT','2026-12-16',null,70,12,'');
        insert into portal_order_documents values
            (100,1,null,'GENERAL',70,'2026-12-17','test-owner@example.invalid'),
            (101,1,null,'SHIPMENT_BOL',null,'2026-12-16','test-owner@example.invalid'),
            (102,1,null,'GENERAL',71,'2026-12-17','test-other@example.invalid'),
            (103,1,null,'GENERAL',null,'2026-12-17','test-owner@example.invalid'),
            (104,1,900,'GENERAL',70,'2026-12-16','test-owner@example.invalid'),
            (105,1,null,'RELEASE_COPY',70,'2026-12-16','test-owner@example.invalid'),
            (106,2,null,'GENERAL',70,'2026-12-16','test-owner@example.invalid'),
            (107,3,null,'GENERAL',70,'2026-12-16','test-owner@example.invalid'),
            (108,4,null,'GENERAL',70,'2026-12-16','test-owner@example.invalid'),
            (109,5,null,'GENERAL',70,'2026-12-16','test-owner@example.invalid'),
            (110,6,null,'SHIPPING_LABEL',70,'2026-12-16','test-owner@example.invalid'),
            (111,7,null,'GENERAL',70,'2026-12-16','test-owner@example.invalid'),
            (112,1,null,'SHIPPING_LABEL',70,'2026-12-16','test-owner@example.invalid');
    `);
    const { Client } = memory.adapters.createPg();
    const db = new Client();
    await db.connect();
    return db;
}

test("editable Draft attachments require the active tenant, visible warehouse, uploader and non-operational document", async (t) => {
    const db = await fixture();
    t.after(() => db.end());
    const orderIds = [1, 2, 3, 4, 5, 6, 7];
    const mine = await getPortalDraftEditableAttachmentIds(db, session("TEST COMPANY", 70), orderIds);
    assert.deepEqual([...mine].sort(), ["100", "101", "112"]);
    assert.deepEqual([...await getPortalDraftEditableAttachmentIds(db, session("TEST COMPANY", 71), orderIds)], ["102"]);
    assert.deepEqual([...await getPortalDraftEditableAttachmentIds(db, session("OTHER COMPANY", 70), orderIds)], ["108"]);
});

test("the write operation rejects guessed IDs, another uploader, hidden warehouse, released and archived orders", async (t) => {
    const db = await fixture();
    t.after(() => db.end());
    const actor = session("TEST COMPANY", 70);
    for (const [order, document, status] of [
        [4, 108, 404], [1, 102, 404], [1, 103, 404], [1, 104, 404], [1, 105, 404],
        [3, 107, 404], [6, 110, 404], [7, 111, 404], [1, 108, 404], [2, 106, 409], [5, 109, 409]
    ]) {
        await assert.rejects(changePortalDraftAttachment(db, actor, order, document),
            (error) => error.statusCode === status);
    }
    assert.equal((await db.query("select count(*)::int n from portal_order_documents")).rows[0].n, 13);
});

test("portal mutation uses both permissions, validates IDs and writes the replacement in-place", () => {
    assert.equal(readPortalAttachmentId("42"), 42);
    for (const invalid of ["0", "0x20", "1e3", "1/2", "1.25", "9007199254740992"]) {
        assert.throws(() => readPortalAttachmentId(invalid), (error) => error.statusCode === 400);
    }
    const path = "/orders/1/documents/2";
    for (const method of ["PATCH", "DELETE"]) {
        assert.equal(getPortalRouteRule(method, path).permission, PORTAL_PERMISSION_KEYS.ORDER_ENTRY);
    }
    const route = source.slice(source.indexOf("async function handlePortalDraftAttachmentChange"),
        source.indexOf('app.post("/api/portal/orders/:id/release"'));
    assert.match(route, /requirePortalSession[\s\S]*PORTAL_PERMISSION_KEYS\.ORDER_ENTRY[\s\S]*PORTAL_PERMISSION_KEYS\.DOCUMENT_ACCESS/);
    assert.match(route, /sanitizePortalOrderDocumentInput[\s\S]*withTransaction/);
    const write = source.slice(source.indexOf("async function changePortalDraftAttachment"),
        source.indexOf("function assertPortalOrderCanReceiveDocuments"));
    assert.match(write, /for update[\s\S]*getPortalDraftEditableAttachmentIds[\s\S]*update portal_order_documents[\s\S]*file_data = \$6/);
    assert.match(write, /where id = \$1 and order_id = \$2 and warehouse_shipment_id is null/);
    assert.match(write, /await insertActivity/);
    assert.doesNotMatch(write, /autofill|sendEmail|warehouse_shipments/);
});

test("draft-only controls appear in the order list and edit form and are opt-in from the API", () => {
    assert.match(portal, /draftOrder\?\.status === "DRAFT" && document\.canEditDraftAttachment === true/);
    assert.match(portal, /canEditDraftAttachment: document\.canEditDraftAttachment === true/);
    assert.match(portal, /renderDocumentActions\(document, order\)/);
    assert.match(portal, /method: "PATCH"[\s\S]*method: "DELETE"/);
    assert.match(portal, /order\.documents = updated\.documents/);
});
