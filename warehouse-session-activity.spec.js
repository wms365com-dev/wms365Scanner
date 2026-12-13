"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");

const source = readFileSync(join(__dirname, "server.js"), "utf8");
const sessionSource = source.slice(source.indexOf("async function requireAppSession("), source.indexOf("function requiresAppAuth("));
const requireAppSession = vm.runInNewContext(`${sessionSource}; requireAppSession`, {
    getAppSessionToken: req => req.token,
    httpError: (statusCode, message) => Object.assign(new Error(message), { statusCode }),
    hashPortalSessionToken: token => "hash:" + token,
    attachAppUserCompanyAssignments: async (_client, row) => row
});

async function authorize(row, token = "test-session") {
    const queries = [];
    const client = { query: async (sql, params) => {
        queries.push({ sql, params });
        if (queries.length === 1) return { rowCount: row ? 1 : 0, rows: row ? [row] : [] };
        return { rowCount: 0, rows: [] };
    } };
    try {
        return { session: await requireAppSession({ token }, client), queries };
    } catch (error) {
        return { error, queries };
    }
}
test("recently seen warehouse sessions authenticate with no activity write", async () => {
    const row = { session_id: "10", is_active: true, session_touch_due: false };
    const { session, queries } = await authorize(row);
    assert.equal(session.user, row);
    assert.equal(queries.length, 1);
    assert.match(queries[0].sql, /last_seen_at <= now\(\) - interval '1 minute' as session_touch_due/);
});
test("a locked activity row is optional, and the touch never extends expiry", async () => {
    const row = { session_id: "11", is_active: true, session_touch_due: true };
    const { session, queries } = await authorize(row);
    assert.equal(session.user, row);
    assert.equal(queries.length, 2);
    assert.equal(queries[1].params[0], "11");
    assert.match(queries[1].sql, /id = \$1\s+and expires_at > now\(\)\s+and last_seen_at <= now\(\) - interval '1 minute'\s+for update skip locked/);
    assert.match(queries[1].sql, /set last_seen_at = now\(\)/);
    assert.doesNotMatch(queries[1].sql, /set\s+expires_at/);
});
test("missing, expired/revoked, and disabled sessions are denied without a touch", async () => {
    const cases = [[null, "", 0], [null, "expired-or-revoked", 1], [{ session_id: "11", is_active: false, session_touch_due: true }, "disabled", 1]];
    for (const [row, token, count] of cases) {
        const { error, queries } = await authorize(row, token);
        assert.equal(error.statusCode, 401);
        assert.equal(queries.length, count);
        if (count) assert.match(queries[0].sql, /s.token_hash = \$1\s+and s.expires_at > now\(\)/);
    }
});
