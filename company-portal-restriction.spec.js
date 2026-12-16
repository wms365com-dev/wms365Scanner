"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const crypto = require("node:crypto");

const read = (file) => fs.readFileSync(path.join(__dirname, file), "utf8");
const server = read("server.js");
const portal = read("portal.html");
const desktop = read("index.html");
const between = (source, start, end) => source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start) + 1));
const status = (code, message) => Object.assign(new Error(message), { statusCode: code });
const trim = (value) => String(value || "").trim();
const normalize = (value) => trim(value).toUpperCase();

function fixture() {
    const owner = { id: 1510, portal_access_restriction: null };
    const logs = [], writes = [];
    const db = { async query(sql, args) {
        if (sql.startsWith("select")) {
            assert.match(sql, /name = \$1 and is_active for update/);
            return { rows: args[0] === "TEST COMPANY" ? [owner] : [] };
        }
        assert.match(sql, /^update owner_accounts set portal_access_restriction = \$2::jsonb, updated_at = now\(\) where id = \$1$/);
        assert.equal(args[0], 1510);
        writes.push(args[1]);
        owner.portal_access_restriction = args[1] ? JSON.parse(args[1]) : null;
    } };
    const build = new Function("httpError", "normalizeFreeText", "normalizeEmail", "isValidEmailAddress", "crypto", "insertActivity", "normalizeText", "normalizeCompanyWmsPricingPlanKey",
        between(server, "async function saveCompanyPortalRestriction(", "async function getCompanyPaywallStatus(") +
        between(server, "function buildCompanyBillingHoldPayload(", "function createCompanyBillingHoldError(") +
        "\nreturn { saveCompanyPortalRestriction, getCompanyPortalRestrictionStatus, buildCompanyBillingHoldPayload };");
    const api = build(status, trim, x => trim(x).toLowerCase(), x => /^\w+@[\w.]+\.\w+$/.test(x), crypto,
        async (client, ...log) => { assert.equal(client, db); logs.push(log); }, normalize, trim);
    return { ...api, logs, writes, owner, save: (body, company = "TEST COMPANY") => api.saveCompanyPortalRestriction(db, company, body, { email: "ops@example.invalid" }) };
}

test("company restriction blocks and restores without rewriting account or user data", async () => {
    const f = fixture();
    const data = { blocked: true, expectedRevision: "", message: "Contact your accounting team.", contactEmail: "ap@example.invalid" };
    const held = await f.save(data);
    assert.ok(held.revision);
    const result = f.buildCompanyBillingHoldPayload(f.getCompanyPortalRestrictionStatus("TEST COMPANY", held));
    assert.equal(result.title, "Account access is restricted");
    assert.equal(result.message, data.message);
    assert.equal(result.contactEmail, data.contactEmail);
    assert.equal(result.actionsDisabled, true);
    assert.equal(f.getCompanyPortalRestrictionStatus("OTHER COMPANY", null), null);
    assert.equal((await f.save({ ...data, expectedRevision: held.revision })).revision, held.revision);
    const edited = await f.save({ ...data, expectedRevision: held.revision, message: "Contact Accounts to restore access." });
    assert.notEqual(edited.revision, held.revision);
    await assert.rejects(f.save({ blocked: false, expectedRevision: held.revision }), { statusCode: 409 });
    assert.equal(await f.save({ blocked: false, expectedRevision: edited.revision }), null);
    assert.equal(f.writes.length, 3);
    assert.equal(f.logs.length, 3);
    assert.match(f.logs[0][1], /Blocked customer portal access/);
    assert.match(f.logs[1][1], /Updated portal access restriction/);
    assert.match(f.logs[2][1], /Restored customer portal access/);
    assert.match(f.logs[2][2], /ops@example\.invalid/);
});

test("restriction rejects bad input, missing company and stale writes", async () => {
    const f = fixture();
    const data = { blocked: true, expectedRevision: "", message: "Contact accounting.", contactEmail: "" };
    for (const invalid of [
        { message: "" }, { message: "x".repeat(501) }, { contactEmail: "bad?subject=inject" }, { blocked: "true" }, { expectedRevision: null }
    ]) await assert.rejects(f.save({ ...data, ...invalid }), { statusCode: 400 });
    await assert.rejects(f.save(data, "OTHER COMPANY"), { statusCode: 404 });
    assert.deepEqual(f.writes, []);
    assert.deepEqual(f.logs, []);
});

test("the admin control and portal checks cover sign-in, active sessions and recovery", () => {
    assert.match(server, /app\.put\("\/api\/admin\/company-portal-restriction", requireSuperAdmin\(\)/);
    assert.match(server, /add column if not exists portal_access_restriction jsonb/);
    const login = between(server, 'app.post("/api/portal/login"', 'app.post("/api/portal/logout"');
    assert.match(login, /verifyPortalPassword[\s\S]+getCompanyPortalRestrictionStatus[\s\S]+throw createCompanyBillingHoldError[\s\S]+createPortalSession/);
    const middleware = between(server, "function portalAccountScopeMiddleware()", "\nfunction ");
    assert.match(middleware, /pathOnly !== "\/logout"[\s\S]+session\.accessRow\.portal_access_restriction[\s\S]+throw createCompanyBillingHoldError/);
    assert.match(server, /getCompanyPortalRestrictionStatus\(normalizedAccount, owner\?\.portal_access_restriction\)/);
    assert.match(portal, /billingHoldMessage\.textContent = hold\.message/);
    assert.match(portal, /billingHoldSalesLink\?\.classList\.toggle\("hidden", restricted\)/);
    assert.match(portal, /billingHoldBillingLink\?\.classList\.toggle\("hidden", restricted\)/);
    assert.match(portal, /showContact = restricted && Boolean\(hold\.contactEmail\)/);
    assert.match(portal, /contact\.textContent = showContact \? hold\.contactEmail : ""/);
    assert.match(portal, /else contact\.removeAttribute\("href"\)/);
    assert.match(desktop, /expectedRevision: form\.dataset\.revision/);
    assert.match(desktop, /id="restoreCompanyPortalAccessBtn"/);
});
