"use strict";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const { newDb } = require("pg-mem");

const server = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");
const hash = (token) => crypto.createHash("sha256").update(token).digest("hex");
const keepSeconds = 14 * 24 * 60 * 60;

async function withSessions(run) {
    const { Client } = newDb().adapters.createPg();
    const db = new Client();
    await db.connect();
    try {
        await db.query("create table portal_sessions (portal_access_id int not null, token_hash text primary key, expires_at timestamptz not null)");
        const start = server.indexOf("async function createPortalSession(");
        const end = server.indexOf("async function requirePortalSession(", start);
        assert.ok(start >= 0 && end > start);
        const api = vm.runInNewContext(
            server.slice(start, end) + "\n({ createPortalSession, deletePortalSessionByToken })",
            { crypto, hashPortalSessionToken: hash, PORTAL_SESSION_MAX_AGE: keepSeconds }
        );
        const live = async (token) => (await db.query(
            "select * from portal_sessions where token_hash = $1 and expires_at > now()", [hash(token)]
        )).rows[0];
        await run({ db, live, ...api });
    } finally {
        await db.end();
    }
}

test("a second browser sign-in keeps the first customer session and its original expiry", () => withSessions(async ({
    db, live, createPortalSession
}) => {
    const first = await createPortalSession(db, 7);
    const before = await live(first);
    const second = await createPortalSession(db, 7);
    assert.notEqual(first, second);
    assert.equal((await live(first)).expires_at.getTime(), before.expires_at.getTime());
    assert.equal((await live(second)).portal_access_id, 7);
    assert.ok(Math.abs((await live(second)).expires_at.getTime() - Date.now() - keepSeconds * 1000) < 5000);
}));

test("same-browser sign-in and sign-out affect only that browser's token", () => withSessions(async ({
    db, live, createPortalSession, deletePortalSessionByToken
}) => {
    const browserA = await createPortalSession(db, 7);
    const browserB = await createPortalSession(db, 7);
    const rotated = await createPortalSession(db, 7, browserA);
    assert.equal(await live(browserA), undefined);
    assert.ok(await live(browserB));
    assert.ok(await live(rotated));
    await deletePortalSessionByToken(rotated, db);
    assert.equal(await live(rotated), undefined);
    assert.ok(await live(browserB));
}));

test("supplied cookie cannot delete a session owned by a different customer", () => withSessions(async ({
    db, live, createPortalSession
}) => {
    const anotherCustomer = await createPortalSession(db, 9);
    await db.query("insert into portal_sessions values ($1, $2, $3)", [7, hash("expired"), new Date(0)]);
    const ours = await createPortalSession(db, 7, anotherCustomer);
    assert.equal((await live(anotherCustomer)).portal_access_id, 9);
    assert.equal((await live(ours)).portal_access_id, 7);
    assert.equal((await db.query("select token_hash from portal_sessions where token_hash = $1", [hash("expired")])).rowCount, 0);
}));

test("login rechecks current credentials before issuing a session and credential changes still revoke all sessions", () => {
    const login = server.slice(server.indexOf('app.post("/api/portal/login"'), server.indexOf('app.post("/api/portal/logout"'));
    assert.match(login, /verifyPortalPassword[\s\S]*where id = \$1 and email = \$2 and password_hash = \$3 and is_active[\s\S]*if \(signedIn\.rowCount !== 1\)[\s\S]*createPortalSession\(client, vendorAccess\.id, getPortalSessionToken\(req\)\)/);
    assert.match(server, /if \(passwordText \|\| row\.is_active === false \|\| normalizeEmail\(existing\.email\) !== normalizedEmail\) \{\s*await client\.query\("delete from portal_sessions where portal_access_id = \$1", \[row\.id\]\)/);
    assert.match(server, /await client\.query\("delete from portal_sessions where portal_access_id = \$1", \[reset\.portal_access_id\]\)/);
});
