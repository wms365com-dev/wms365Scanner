"use strict";

const assert = require("node:assert/strict");
const { createHash, randomBytes } = require("node:crypto");
const { Client } = require("pg");
const { requireDesignatedTestCompany } = require("./designated-test-company");

const env = process.env;
const urls = [env.DATABASE_PRIVATE_URL, env.DATABASE_URL].filter(Boolean);
if (env.RAILWAY_ENVIRONMENT_ID !== "ba0e38d2-cf0c-440b-aace-f8eb0f03b5a6"
    || env.RAILWAY_SERVICE_ID !== "98c3a0c6-d0bb-4a7b-b392-d0baf509ad8b"
    || env.WMS365_SANDBOX_EXTERNAL_SIDE_EFFECTS_DISABLED !== "true"
    || !urls.length || urls.some((value) => new URL(value).hostname !== "postgres-xihr.railway.internal")) {
    throw new Error("This verifier requires wms365-sandbox, Postgres-XihR, and disabled external effects.");
}

async function main() {
    const db = new Client({ connectionString: urls[0], ssl: false });
    await db.connect();
    const port = Number(env.PORT || 3000);
    assert.ok(Number.isSafeInteger(port) && port > 0 && port <= 65535);
    const origin = `http://127.0.0.1:${port}`;
    const prefix = `TEST-ATTACH-${randomBytes(5).toString("hex").toUpperCase()}`;
    const users = [];
    const orders = [];
    const locations = [];
    const completed = [];
    const pdf = (n) => Buffer.from(`%PDF-1.4\n% TEST DOCUMENT ${n}\n%%EOF\n`);
    const file = (name, data) => ({
        fileName: `TEST-${name}.pdf`, fileType: "application/pdf",
        dataUrl: `data:application/pdf;base64,${data.toString("base64")}`
    });
    const changed = (order, doc) => `/api/portal/orders/${order}/documents/${doc}`;
    const cover = async (label, expected, route, token, method = "GET", body) => {
        const headers = token ? { cookie: `wms365_portal_session=${token}` } : {};
        if (body) headers["content-type"] = "application/json";
        const response = await fetch(origin + route, {
            method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000)
        });
        assert.equal(response.status, expected, label);
        completed.push(label);
        return response.json();
    };
    try {
        const { name } = await requireDesignatedTestCompany(db);
        const health = await cover("sandbox schema healthy", 200, "/api/health");
        assert.equal(health.databaseSchemaInitialized, true);
        const site = await db.query(
            `select f.id from company_fulfillment_locations c join fulfillment_locations f on f.id = c.fulfillment_location_id
             where c.account_name = $1 and c.allow_outbound and c.customer_portal_visible and f.is_active
             order by c.is_primary desc, f.id limit 1`, [name]);
        assert.equal(site.rowCount, 1, "test company has a portal-visible outbound warehouse");
        async function session(label, documentAccess = true) {
            const email = `${prefix.toLowerCase()}-${label}@example.invalid`;
            const { rows: [row] } = await db.query(
                "insert into portal_vendor_access (account_name,email,password_hash,portal_permissions) values ($1,$2,'fixture',$3) returning id",
                [name, email, { "order-entry": true, "document-access": documentAccess }]);
            users.push(row.id);
            const token = randomBytes(32).toString("hex");
            await db.query("insert into portal_sessions (portal_access_id,token_hash,expires_at) values ($1,$2,now()+interval '30 minutes')",
                [row.id, createHash("sha256").update(token).digest("hex")]);
            return { id: row.id, email, token };
        }
        const owner = await session("owner");
        const peer = await session("peer");
        const restricted = await session("no-docs", false);
        const { rows: [hiddenSite] } = await db.query(
            "insert into fulfillment_locations (code,name) values ($1,$1) returning id", [prefix]);
        locations.push(hiddenSite.id);
        await db.query(
            "insert into company_fulfillment_locations (account_name,fulfillment_location_id,customer_portal_visible) values ($1,$2,false)",
            [name, hiddenSite.id]);
        async function fixture(label, warehouseId, status = "DRAFT", legacy = false, category = "GENERAL") {
            const { rows: [order] } = await db.query(
                "insert into portal_orders (account_name,portal_access_id,order_code,fulfillment_location_id,status) values ($1,$2,$3,$4,$5) returning id",
                [name, owner.id, `${prefix}-${label}`, warehouseId, status]);
            orders.push(order.id);
            const data = pdf(label);
            const { rows: [doc] } = await db.query(
                `insert into portal_order_documents (order_id,file_name,file_type,file_size,file_data,document_category,
                   uploaded_by,uploaded_by_portal_access_id,created_at)
                 select id,$2,'application/pdf',$3,$4,$5,$6,$7,created_at from portal_orders where id=$1 returning id`,
                [order.id, `TEST-${label}.pdf`, data.length, data, category, owner.email, legacy ? null : owner.id]);
            return { order: order.id, doc: doc.id, data };
        }
        const draft = await fixture("DRAFT", site.rows[0].id, "DRAFT", true);
        const released = await fixture("RELEASED", site.rows[0].id, "RELEASED");
        const hidden = await fixture("HIDDEN", hiddenSite.id);
        const protectedFile = await fixture("PROTECTED", site.rows[0].id, "DRAFT", false, "RELEASE_COPY");
        const ours = changed(draft.order, draft.doc);
        const ownList = await cover("upload-owner list grants legacy controls", 200, "/api/portal/orders", owner.token);
        assert.equal(ownList.orders.find((o) => o.id === draft.order).documents.find((d) => d.id === draft.doc).canEditDraftAttachment, true);
        const peerList = await cover("other uploader cannot see edit controls", 200, "/api/portal/orders", peer.token);
        assert.notEqual(peerList.orders.find((o) => o.id === draft.order).documents.find((d) => d.id === draft.doc).canEditDraftAttachment, true);
        await cover("signed out denied", 401, ours, null, "DELETE");
        await cover("different uploader denied", 404, ours, peer.token, "PATCH", { document: file("not-owned", pdf("peer")) });
        await cover("missing document permission denied", 403, ours, restricted.token, "DELETE");
        await cover("cross-account scope denied", 403, ours + "?accountName=TEST-OTHER-COMPANY", owner.token, "DELETE");
        await cover("hidden warehouse denied", 404, changed(hidden.order, hidden.doc), owner.token, "DELETE");
        await cover("released attachment denied", 409, changed(released.order, released.doc), owner.token, "DELETE");
        await cover("protected release copy denied", 404, changed(protectedFile.order, protectedFile.doc), owner.token, "DELETE");
        await cover("wrong order document denied", 404, changed(draft.order, hidden.doc), owner.token, "DELETE");
        await cover("invalid replacement rejected", 400, ours, owner.token, "PATCH", { document: { fileName: "TEST-invalid.pdf" } });
        const bytes = async () => (await db.query("select file_data from portal_order_documents where id=$1", [draft.doc])).rows[0]?.file_data;
        assert.deepEqual(await bytes(), draft.data);
        const replacement = pdf("updated");
        const result = await cover("owner replaces own draft file", 200, ours, owner.token, "PATCH", { document: file("updated", replacement) });
        assert.equal(result.order.documents.find((d) => d.id === draft.doc).fileName, "TEST-updated.pdf");
        assert.deepEqual(await bytes(), replacement);
        const removed = await cover("owner removes own draft file", 200, ours, owner.token, "DELETE");
        assert.equal(removed.order.documents.some((d) => d.id === draft.doc), false);
        assert.equal(await bytes(), undefined);
        await cover("repeat removal denied", 404, ours, owner.token, "DELETE");
        const appended = await cover("ordinary portal upload still works", 200,
            `/api/portal/orders/${draft.order}/documents`, owner.token, "POST", { documents: [file("new", pdf("new"))] });
        const newId = appended.order.documents.find((d) => d.fileName === "TEST-new.pdf").id;
        const tagged = await db.query("select uploaded_by_portal_access_id from portal_order_documents where id=$1", [newId]);
        assert.equal(tagged.rows[0].uploaded_by_portal_access_id, owner.id);
        const audit = await db.query(
            "select count(*)::int n from activity_log where title like $1 and (title like 'Removed a customer attachment%' or title like 'Replaced a customer attachment%')",
            [`%${prefix}%`]);
        assert.equal(audit.rows[0].n, 2);
    } finally {
        try {
            await db.query("delete from activity_log where position($1 in title)>0 or position($2 in details)>0", [prefix, prefix.toLowerCase()]);
            await db.query("delete from portal_orders where id=any($1::bigint[]) and order_code like $2", [orders, `${prefix}%`]);
            await db.query("delete from portal_vendor_access where id=any($1::bigint[]) and email like $2", [users, `${prefix.toLowerCase()}%@example.invalid`]);
            await db.query("delete from fulfillment_locations where id=any($1::bigint[]) and code=$2", [locations, prefix]);
        } finally {
            await db.end();
        }
    }
    console.log(JSON.stringify({ sandbox: true, fixtureCleanup: true, passed: completed }));
}

main().catch((error) => {
    console.error(error.code || error.message);
    process.exitCode = 1;
});
