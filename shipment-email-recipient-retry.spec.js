const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync(require.resolve("./server"), "utf8");
const review = "Shipment confirmation recipients need review before retrying.";
const rejection = "Invalid `bcc` field. Rejected recipient: synthetic@example.invalid";

function load(from, to, globals) {
    const start = source.indexOf(`async function ${from}(`);
    const end = source.indexOf(`function ${to}(`, start + 1);
    assert.ok(start >= 0 && end > start);
    const constants = source.split(/\r?\n/).filter(line =>
        /^const (?:SHIPMENT_EMAIL_RECIPIENT_REVIEW_\w+|RESEND_RECIPIENT_FIELD_REJECTION) = /.test(line)).join("\n");
    return vm.runInNewContext(`${constants}\n${source.slice(start, end).trimEnd().replace(/\s+async$/, "")}\n${from}`, globals);
}

function resend(status, message) {
    return load("sendEmailViaResend", "sendEmailViaSendGrid", {
        RESEND_API_KEY: "test-provider-token", RESEND_API_URL: "https://email.invalid", SMTP_FROM: "sender@example.invalid",
        normalizeEmailAttachments: () => [], asEmailRecipientArray: value => value ? [value] : [],
        getEmailDeliveryKey: () => "", getEmailLogContext: options => options.emailContext,
        fetch: async () => ({ ok: false, status }), parseEmailApiResponse: async () => ({ message }), AbortSignal,
        httpError: (statusCode, text) => Object.assign(new Error(text), { statusCode })
    });
}

test("Resend recipient validation failures on shipment confirmations are redacted and require manual review", async () => {
    for (const status of [400, 422]) {
        await assert.rejects(resend(status, rejection)({ emailContext: { sourceType: "SHIPMENT_CONFIRMATION" } }), error => {
            assert.equal(error.code, "SHIPMENT_EMAIL_RECIPIENT_REVIEW");
            assert.equal(error.message, review);
            return true;
        });
    }
});

test("unrelated fields, temporary provider failures, and other email types keep their existing behavior", async () => {
    for (const [status, message, sourceType] of [
        [429, "Too many requests", "SHIPMENT_CONFIRMATION"],
        [503, rejection, "SHIPMENT_CONFIRMATION"],
        [400, "Invalid `attachments` field.", "SHIPMENT_CONFIRMATION"],
        [422, rejection, "WAREHOUSE_BILLING_ACTIVITY"]
    ]) {
        await assert.rejects(resend(status, message)({ emailContext: { sourceType } }), error => {
            assert.equal(error.code, undefined);
            assert.equal(error.message, `Resend email failed: ${message}`);
            return true;
        });
    }
});

function confirmationWorker(error) {
    const queries = [];
    const timers = [];
    const activity = [];
    const pool = { async query(sql, params) {
        queries.push({ sql, params });
        return queries.length === 1 ? { rowCount: 1, rows: [{ id: 8, shipment_email_attempts: 1 }] } : { rowCount: 1 };
    } };
    const run = load("processScheduledPortalShipmentConfirmationEmail", "queuePortalShipmentConfirmationEmail", {
        pool, toPositiveInt: Number, console: { error() {} }, portalOrderShipmentEmailLocks: new Set(),
        PORTAL_ORDER_SHIPMENT_EMAIL_MAX_ATTEMPTS: 8, PORTAL_ORDER_SHIPMENT_EMAIL_RETRY_DELAY_MS: 60000,
        isSandboxExternalSideEffectsDisabled: () => false, getPortalOrderById: async () => ({ status: "SHIPPED" }),
        getPortalShipmentEmailConfirmationFromOrder: () => ({}), sendPortalShipmentConfirmationEmail: async () => { throw error; },
        truncateStoreSyncMessage: String, withTransaction: async action => action(pool),
        insertActivity: async (...args) => activity.push(args), armPortalShipmentEmailTimer: (...args) => timers.push(args)
    });
    return { run, queries, timers, activity };
}

test("a rejected recipient keeps the shipment notification FAILED and disarms automatic retry", async () => {
    const f = confirmationWorker(Object.assign(new Error(review), { code: "SHIPMENT_EMAIL_RECIPIENT_REVIEW" }));
    assert.equal((await f.run(8)).sent, false);
    assert.match(f.queries[1].sql, /shipment_email_status = 'FAILED'/);
    assert.deepEqual([...f.queries[1].params], [8, review, null]);
    assert.equal(f.timers.length, 0);
    assert.match(f.activity[0][3], /pending recipient review/);
    assert.match(f.queries[0].sql, /shipment_email_last_error, ''\) <> \$3[\s\S]*?!~\* \$4/);
    assert.equal(f.queries[0].params[2], review);
    assert.match(`Resend email failed: ${rejection}`, new RegExp(f.queries[0].params[3], "i"));
    const poll = source.slice(source.indexOf("async function runDuePortalShipmentConfirmationEmails("),
        source.indexOf("async function runDuePortalShipmentConfirmationEmails(") + 2300);
    assert.match(poll, /shipment_email_last_error, ''\) <> \$2[\s\S]*?!~\* \$3/);
});

test("temporary shipment email errors still persist a due time and arm the bounded retry", async () => {
    const f = confirmationWorker(new Error("Temporary transport failure"));
    assert.equal((await f.run(8)).sent, false);
    assert.match(f.queries[1].params[2], /^\d{4}-\d{2}-\d{2}T/);
    assert.equal(f.timers.length, 1);
    assert.equal(f.timers[0][0], 8);
});
