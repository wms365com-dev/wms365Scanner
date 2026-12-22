const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync(require.resolve("./server"), "utf8");

function load(from, to, globals) {
    const start = source.indexOf(`async function ${from}(`);
    const end = source.indexOf(to, start + 1);
    assert.ok(start >= 0 && end > start);
    return vm.runInNewContext(`${source.slice(start, end)}\n${from}`, globals);
}

function fixture({ query, sandbox = false, providerFailure = null } = {}) {
    const queries = [], updates = [], sent = [], logged = [];
    const httpError = (statusCode, message) => Object.assign(new Error(message), { statusCode });
    const context = input => input.emailContext;
    const claim = load("insertEmailDeliveryLog", "async function updateEmailDeliveryLog", {
        pool: { query(sql, values) {
            queries.push({ sql, values });
            return query(sql, values);
        } },
        DATABASE_URL: "synthetic", databaseReady: true, SMTP_FROM: "wms@example.invalid",
        getEmailDeliveryKey: input => input.deliveryKey, getEmailLogContext: context,
        normalizeText: String, normalizeFreeText: String,
        normalizeEmailDeliveryStatus: value => ["PENDING", "SENT", "FAILED"].includes(value) ? value : "",
        getEmailLogRecipients: (input, field) => input[field] || [],
        httpError, console: { error: (...args) => logged.push(args) }
    });
    const send = load("sendSystemEmail", "function buildPortalLoginUrl", {
        isSandboxExternalSideEffectsDisabled: () => sandbox,
        normalizeSystemEmailMailOptions: input => input, assertOutboundEmailSenderAllowed() {},
        getConfiguredEmailProvider: () => "RESEND", insertEmailDeliveryLog: claim,
        getEmailLogContext: context, hasSystemEmailConfig: () => true, httpError,
        sendEmailViaResend: async input => {
            sent.push(input);
            if (providerFailure) throw providerFailure;
            return { messageId: "synthetic-delivery", provider: "RESEND" };
        },
        updateEmailDeliveryLog: async (...args) => updates.push(args)
    });
    return { claim, send, queries, updates, sent, logged };
}

const keyed = {
    to: ["wms@example.invalid"], deliveryKey: "TEST-routing-readiness:1:2:2026-12-31",
    emailContext: { accountName: "CODEX PORTAL SYSTEM TEST", sourceType: "ORDER_ROUTING_READINESS" }
};
const rows = (...records) => ({ rowCount: records.length, rows: records });

test("an atomic new delivery-key claim still allows exactly one provider attempt", async () => {
    const claims = new Map();
    const f = fixture({ query(sql, values) {
        if (sql.includes("insert into")) {
            assert.match(sql, /on conflict \(delivery_key\) do nothing\s+returning id, status/i);
            const key = values[10];
            if (claims.has(key)) return rows();
            const record = { id: 7, status: "PENDING" };
            claims.set(key, record);
            return rows(record);
        }
        assert.match(sql, /where delivery_key=\$1/);
        return rows(claims.get(values[0]));
    } });
    const outcomes = await Promise.allSettled([f.send(keyed), f.send(keyed)]);
    assert.deepEqual(outcomes.map(x => x.status).sort(), ["fulfilled", "rejected"]);
    assert.equal(outcomes.find(x => x.status === "rejected").reason.statusCode, 409);
    assert.equal(claims.size, 1);
    assert.equal(f.sent.length, 1);
    assert.equal(f.updates[0][1].status, "SENT");
    assert.equal(f.logged.length, 0);
});

test("existing pending, sent and failed claims remain read-only duplicates", async () => {
    for (const status of ["PENDING", "SENT", "FAILED", null]) {
        const f = fixture({ query: sql => /insert into/.test(sql) ? rows() : status ? rows({ id: 8, status }) : rows() });
        await assert.rejects(f.send(keyed), error => error.statusCode === 409
            && error.message.includes(`a ${(status || "PENDING").toLowerCase()} delivery record`));
        assert.equal(f.queries.length, 2);
        assert.equal(f.sent.length, 0);
        assert.equal(f.updates.length, 0);
        assert.equal(f.logged.length, 0);
    }
});

test("a different uniqueness failure is not treated as a safe duplicate", async () => {
    const f = fixture({ query() { throw Object.assign(new Error("synthetic"), { code: "23505" }); } });
    await assert.rejects(f.send(keyed), error => error.statusCode === 503);
    assert.equal(f.queries.length, 1);
    assert.equal(f.sent.length, 0);
});

test("unkeyed mail still reserves independent rows and records provider failure", async () => {
    let id = 0;
    const failure = new Error("synthetic provider failure");
    const f = fixture({ providerFailure: failure, query(_sql, values) {
        assert.equal(values[10], null);
        return rows({ id: ++id, status: "PENDING" });
    } });
    const unkeyed = { ...keyed, deliveryKey: "" };
    await assert.rejects(f.send(unkeyed), failure);
    await assert.rejects(f.send(unkeyed), failure);
    assert.deepEqual(f.updates.map(([logId, update]) => [logId, update.status]), [[1, "FAILED"], [2, "FAILED"]]);
});

test("sandbox still rejects attempts before reserving or entering any provider path", async () => {
    const f = fixture({ sandbox: true });
    await assert.rejects(f.send(keyed), error => error.statusCode === 503);
    assert.equal(f.queries.length, 0);
    assert.equal(f.sent.length, 0);
});
