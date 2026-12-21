"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

const server = fs.readFileSync(__dirname + "/server.js", "utf8");
const desktop = fs.readFileSync(__dirname + "/index.html", "utf8");
function section(source, from, to) {
    const start = source.indexOf(from);
    const end = source.indexOf(to, start + 1);
    assert.ok(start >= 0 && end > start);
    return source.slice(start, end);
}

const enabledAt = "2026-12-21T14:00:00.000Z";
const legacy = { billingRecipientEmail: "legacy@example.invalid", includeSystemDocuments: false };
function mailFixture(settings) {
    const sent = [];
    const attachmentPolicies = [];
    const settingLookups = [];
    const normalize = (value) => String(value || "").trim().toUpperCase();
    const context = vm.createContext({
        pool: {},
        COMPANY_SHIPMENT_BILLING_BCC: "billing@example.invalid",
        DEFAULT_WAREHOUSE_BILLING_CONTACT_EMAIL: "fallback@example.invalid",
        DEFAULT_WAREHOUSE_BILLING_CONTACT_NAME: "Billing",
        WMS365_SYSTEM_EMAIL_ADDRESS: "system@example.invalid",
        normalizeText: normalize, normalizeEmail: (v) => v, normalizeFreeText: (v) => v,
        getCompanyShipmentBillingEmailOverride: async (_db, name) => { settingLookups.push(name); return settings[name]; },
        getCompanyBillingAutomationPolicy: async () => legacy,
        shouldSendWarehouseBillingActivityEmail: () => true,
        getWarehouseBillingLocationForActivity: async () => ({}),
        getWarehouseBillingActivityServiceDate: () => "2026-12-21",
        getWarehouseBillingActivityBackupAttachments: async (_db, _activity, policy) => {
            attachmentPolicies.push(policy);
            return [{ filename: "TEST-BOL.pdf" }, { filename: "TEST-summary.csv" }];
        },
        buildWarehouseBillingActivityEmailText: () => "", buildWarehouseBillingActivityEmailHtml: () => "",
        sendSystemEmail: async (mail) => { sent.push(mail); return { provider: "test" }; }
    });
    vm.runInContext(section(server, "function canSendCompanyShipmentBillingEmail(", "function mapCompanyBillingAutomationPolicyRow(")
        + section(server, "async function sendWarehouseBillingActivityEmail(", "function queueWarehouseBillingActivityEmail("), context);
    return { send: context.sendWarehouseBillingActivityEmail, sent, attachmentPolicies, settingLookups };
}
function shipped(accountName, shippedAt = enabledAt, extra = {}) {
    return {
        activityType: "ORDER_SHIPPED", accountName, sourceRef: "ORD-TEST",
        document: { accountName, status: "SHIPPED", shippedAt, ...extra }, billingEvents: []
    };
}

test("an opted-in company's new shipment sends the internal proof email even without posted rates", async () => {
    const f = mailFixture({ "TEST ONE": { enabled: true, enabled_at: enabledAt } });
    assert.equal((await f.send(shipped("TEST ONE"))).emailed, true);
    assert.equal(f.sent.length, 1);
    assert.equal(f.sent[0].to, "system@example.invalid");
    assert.equal(f.sent[0].bcc, "billing@example.invalid");
    assert.equal(f.sent[0].cc, undefined);
    assert.equal(f.sent[0].attachments.length, 2);
    assert.equal(f.attachmentPolicies[0], null);
    assert.equal(f.sent[0].deliveryKey, "WAREHOUSE_BILLING:ORDER_SHIPPED:TEST ONE:ORD-TEST:2026-12-21");
    assert.match(f.sent[0].subject, /Billing rate setup required/);
});

test("disabled, incomplete, pre-activation, and mismatched tenant orders never send under the opt-in", async () => {
    const f = mailFixture({
        "TEST ONE": { enabled: true, enabled_at: enabledAt },
        "TEST TWO": { enabled: false }
    });
    for (const activity of [
        shipped("TEST ONE", "2026-12-21T13:59:59.999Z"),
        shipped("TEST ONE", ""), shipped("TEST ONE", enabledAt, { status: "STAGED" }),
        shipped("TEST ONE", enabledAt, { accountName: "TEST TWO" }),
        shipped("TEST TWO")
    ]) assert.equal((await f.send(activity)).emailed, false);
    assert.equal(f.sent.length, 0);
    assert.equal(f.attachmentPolicies.length, 0);
});

test("receiving and companies without the new setting retain their existing billing destination and document rules", async () => {
    const f = mailFixture({ "TEST ONE": { enabled: false } });
    await f.send(shipped("TEST TWO"));
    await f.send({ ...shipped("TEST ONE"), activityType: "INBOUND_RECEIVED", sourceRef: "INB-TEST" });
    assert.deepEqual(f.settingLookups, ["TEST TWO"]);
    assert.deepEqual(f.sent.map(m => m.bcc), ["legacy@example.invalid", "legacy@example.invalid"]);
    assert.deepEqual(f.attachmentPolicies, [legacy, legacy]);
});

test("finance authorization, active tenant scope and optimistic concurrency guard the setup endpoint", () => {
    const routes = section(server, 'app.get("/api/billing/shipment-email-settings"', 'app.post("/api/billing/rates"');
    assert.equal((routes.match(/assertBillingFinanceAccess\(req\.appUser\)/g) || []).length, 2);
    assert.match(routes, /Cache-Control", "no-store"/);
    assert.match(routes, /Object\.hasOwn\(req\.body, "recipient"\)/);
    assert.match(routes, /withTransaction\(async \(client\)[\s\S]+requireCompanyShipmentBillingEmailScope\(client, req\.appUser, accountName, true\)/);
    const scope = section(server, "async function requireCompanyShipmentBillingEmailScope", "async function getCompanyShipmentBillingEmailOverride");
    assert.match(scope, /assertAppUserCompanyAccess[\s\S]+COMPANY_FEATURE_KEYS\.BILLING[\s\S]+and is_active[\s\S]+for update/);
    const setter = section(server, "async function saveCompanyShipmentBillingEmailSettings", "function canSendCompanyShipmentBillingEmail");
    assert.match(setter, /previous\.version !== version[\s\S]+409/);
    assert.match(setter, /previous\.enabled === enabled\) return previous/);
    assert.match(setter, /case when \$2 then clock_timestamp\(\) else null end/);
});

test("sandbox disables billing reconciliation before it can query or send", () => {
    const reconciliation = section(server, "async function runCompanyBillingAutomationReconciliation", "function ensureCompanyBillingReconciliationSchedulerStarted");
    assert.match(reconciliation, /if \(isSandboxExternalSideEffectsDisabled\(\) \|\|/);
    assert.ok(reconciliation.indexOf("isSandboxExternalSideEffectsDisabled()") < reconciliation.indexOf("getCompanyBillingReconciliationCandidates("));
});

test("migration and scheduler share the activation cutoff without changing the receipt reconciliation rule", () => {
    const scheduler = section(server, "async function getCompanyBillingReconciliationCandidates", "async function runCompanyBillingAutomationReconciliation");
    assert.match(scheduler, /s\.enabled = true and o\.shipped_at >= s\.enabled_at/);
    assert.match(scheduler, /s\.account_id is null and p\.is_enabled = true and p\.notify_on_order_shipped = true/);
    assert.match(scheduler, /p\.notify_on_inbound_received = true/);
    assert.match(scheduler, /canSendCompanyShipmentBillingEmail\(override, document\)/);
    assert.match(server, /!existing\.has\("company_shipment_billing_email_settings"\)\) await ensureCompanyShipmentBillingEmailSettings/);
    assert.match(server, /account_id bigint primary key references owner_accounts\(id\)/);
});

test("company switching invalidates pending desktop reads before rendering values or enabling Save", async () => {
    let owner = "TEST ONE";
    const requests = [];
    const ui = {
        billingOwner: { value: owner },
        shipmentBillingEmailDetails: { open: true, classList: { toggle() {} } },
        shipmentBillingEmailEnabled: {}, shipmentBillingEmailSave: {},
        shipmentBillingEmailRecipient: {}, shipmentBillingEmailMessage: {}
    };
    const context = vm.createContext({
        ui, norm: v => v, getScopedCompanyValue: () => owner, getCurrentAppUser: () => ({role:"ACCOUNTING"}),
        companyHasFeature: () => true, COMPANY_FEATURE_KEYS: { BILLING: "BILLING" },
        showMessage: () => {}, shipmentBillingEmailState: null,
        requestJson: (url) => new Promise(resolve => requests.push({url, resolve}))
    });
    vm.runInContext(section(desktop, "function getShipmentBillingEmailOwner(", "function getSelectedBillingFee("), context);
    const first = context.refreshCompanyShipmentBillingEmail();
    owner = "TEST TWO";
    const second = context.refreshCompanyShipmentBillingEmail();
    requests[0].resolve({accountName:"TEST ONE", enabled:true, recipient:"one@example.invalid", version:1});
    await first;
    assert.equal(ui.shipmentBillingEmailEnabled.disabled, true);
    requests[1].resolve({accountName:"TEST TWO", enabled:false, recipient:"two@example.invalid", version:0});
    await second;
    assert.equal(ui.shipmentBillingEmailEnabled.checked, false);
    assert.equal(ui.shipmentBillingEmailRecipient.textContent, "BCC: two@example.invalid");
});
