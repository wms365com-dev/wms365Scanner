const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("fresh database creates warehouse users before access restriction audit references them", () => {
    const source = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");
    const appUsersCreate = source.indexOf("create table if not exists app_users");
    const accessRestrictionCreate = source.indexOf("create table if not exists access_restriction_log");
    assert.ok(appUsersCreate >= 0, "app_users boot schema is missing");
    assert.ok(accessRestrictionCreate >= 0, "access_restriction_log boot schema is missing");
    assert.ok(appUsersCreate < accessRestrictionCreate, "app_users must exist before its audit-log foreign key is created");
});

test("health stays unavailable until the complete database schema is initialized", () => {
    const source = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");
    assert.match(source, /let databaseSchemaInitialized = false/);
    assert.match(source, /const healthy = databaseSchemaInitialized && databaseReady && probe\.ok && entryRoutesReady/);
    assert.match(source, /await applyPendingAdditiveMigrations\(initializationLockClient\);[\s\S]*?await initializeDatabase\(\);\s*await ensureShopifyTrackingSchema\(initializationLockClient\);\s*await ensureShopifyDeliveryNotificationSchema\(initializationLockClient\);\s*if \(!\(await databaseSchemaContractIsCurrent\(initializationLockClient\)\)\) \{\s*throw new Error/);
    assert.match(source, /function markDatabaseInitializationComplete[\s\S]*databaseSchemaInitialized = true;\s*databaseReady = true;/);
});

test("rolling schema initialization is serialized and retries bounded lock waits", () => {
    const source = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");
    assert.match(source, /const DATABASE_SESSION_LOCK_TIMEOUT_MS = Math\.max\(500,/);
    assert.match(source, /options: `-c lock_timeout=\$\{DATABASE_SESSION_LOCK_TIMEOUT_MS\}`/);
    assert.match(source, /pg_try_advisory_lock\(hashtextextended\(\$1, 0\)\)/);
    assert.match(source, /WMS365_SCHEMA_INITIALIZATION_BUSY/);
    assert.match(source, /pg_advisory_unlock\(hashtextextended\(\$1, 0\)\)/);
    assert.match(source, /initializationLockClient\.release\(\)/);
    assert.match(source, /Database initialization failed\. Retrying in 5 seconds\./);
});

test("tracking migration runs only after the parent schema exists and skips complete schemas", async () => {
    const { ensureShopifyTrackingSchema } = require("./server");
    const migration = fs.readFileSync(path.join(__dirname, "migrations", "20260917_shopify_tracking_sync.sql"), "utf8");
    const check = (ready) => ({ rows: [{ tables_ready: ready, columns_ready: ready }] });
    const fixture = (results) => {
        const queries = [];
        return {
            queries,
            async query(sql, args) {
                queries.push({ sql, args });
                assert.ok(results.length, "unexpected database call");
                return results.shift();
            }
        };
    };
    const empty = fixture([check(false)]);
    assert.equal(await ensureShopifyTrackingSchema(empty), false);
    assert.equal(empty.queries.length, 1);
    const missing = fixture([check(true), check(false), {}]);
    assert.equal(await ensureShopifyTrackingSchema(missing), true);
    assert.equal(missing.queries[2].sql, migration);
    assert.ok(missing.queries[1].args[0].includes("shopify_tracking_packages"));
    assert.match(missing.queries[1].args[1], /manual_closed_at/);
    const existing = fixture([check(true), check(true)]);
    assert.equal(await ensureShopifyTrackingSchema(existing), false);
    assert.equal(existing.queries.length, 2);
    for (const call of existing.queries) assert.match(call.sql, /current_schema\(\)/);
});

test("a legacy readiness marker cannot hide missing tracking relations", async () => {
    const { DATABASE_SCHEMA_VERSION, databaseSchemaContractIsCurrent } = require("./server");
    const queries = [];
    const client = {
        async query(sql, args) {
            queries.push({ sql, args });
            if (queries.length === 1) return { rows: [{ ready: true }] };
            if (queries.length === 2) return { rows: [{ current: args[0] === "2026-11-26-inbound-receiving-draft-v1" }] };
            return { rows: [{ tables_ready: false, columns_ready: false }] };
        }
    };
    assert.equal(await databaseSchemaContractIsCurrent(client), false);
    assert.equal(queries[1].args[0], DATABASE_SCHEMA_VERSION);
    assert.ok(queries[2].args[0].includes("shopify_tracking_packages"));
});

const inboundConstraint = "portal_inbounds_status_check";
const pendingInboundConstraint = "portal_inbounds_status_draft_v1_check";
const inboundStatuses = ["DRAFT", "SUBMITTED", "ARRIVED", "RECEIVED", "RECEIVED_PENDING_PUTAWAY",
    "PARTIALLY_PUTAWAY", "PUTAWAY_COMPLETE", "CANCELLED"];
const inboundExpression = (statuses) => `(status = ANY (ARRAY[${statuses.map((status) => `'${status}'::text`).join(", ")}]))`;
const inboundRule = (conname, statuses = inboundStatuses, convalidated = true) => ({
    conname, convalidated, definition: inboundExpression(statuses)
});

test("inbound readiness requires the validated status rule even with a current marker", async () => {
    const { databaseSchemaContractIsCurrent } = require("./server");
    const verify = (rule, marker) => databaseSchemaContractIsCurrent({
        async query(sql) {
            if (sql.includes("from pg_constraint")) return { rows: rule ? [rule] : [] };
            if (sql.includes("where version")) return { rows: [{ current: marker }] };
            if (sql.includes("required_tables")) return { rows: [{ tables_ready: true, columns_ready: true }] };
            assert.match(sql, /to_regclass\('wms365_schema_versions'\)/);
            return { rows: [{ ready: true }] };
        }
    });
    assert.equal(await verify(inboundRule(inboundConstraint, inboundStatuses.slice(1)), true), false);
    assert.equal(await verify(inboundRule(inboundConstraint, inboundStatuses, false), true), false);
    assert.equal(await verify(inboundRule(inboundConstraint, [...inboundStatuses, "INVALID"]), true), false);
    assert.equal(await verify(null, false), false);
    assert.equal(await verify(inboundRule(inboundConstraint), true), true);
    assert.equal(await verify(inboundRule(inboundConstraint), false), true);
});

test("the inbound upgrade validates separately and replaces the legacy rule atomically", async () => {
    const { ensurePortalInboundStatusConstraint } = require("./server");
    const calls = [];
    const db = {
        async query(sql) {
            calls.push(sql);
            return { rows: [inboundRule(inboundConstraint, inboundStatuses.slice(1))] };
        }
    };
    assert.equal(await ensurePortalInboundStatusConstraint(db), true);
    assert.equal(calls.length, 4);
    assert.match(calls[1], /add constraint portal_inbounds_status_draft_v1_check check \(status = ANY .*\) not valid/);
    assert.match(calls[2], /validate constraint portal_inbounds_status_draft_v1_check/);
    assert.match(calls[3], /drop constraint if exists portal_inbounds_status_check;\s*alter table portal_inbounds rename constraint portal_inbounds_status_draft_v1_check to portal_inbounds_status_check/);
});

test("the inbound upgrade resumes an interrupted swap without redoing validation", async () => {
    const { ensurePortalInboundStatusConstraint } = require("./server");
    const calls = [];
    const db = {
        async query(sql) {
            calls.push(sql);
            return { rows: [inboundRule(inboundConstraint, inboundStatuses.slice(1)), inboundRule(pendingInboundConstraint)] };
        }
    };
    assert.equal(await ensurePortalInboundStatusConstraint(db), true);
    assert.equal(calls.length, 2);
    assert.match(calls[1], /rename constraint/);
});

test("the inbound upgrade is a no-op when current and refuses an unexpected pending rule", async () => {
    const { ensurePortalInboundStatusConstraint } = require("./server");
    const verify = (rule) => ensurePortalInboundStatusConstraint({
        async query(sql) {
            assert.match(sql, /from pg_constraint/);
            return { rows: [rule] };
        }
    });
    assert.equal(await verify(inboundRule(inboundConstraint)), false);
    await assert.rejects(verify(inboundRule(pendingInboundConstraint, ["DRAFT"])), /Unexpected pending inbound status/);
});
