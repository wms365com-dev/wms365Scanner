const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");

const source = readFileSync(require.resolve("./index.html"), "utf8");
const start = source.indexOf("function getFilteredBillingEvents(");
const end = source.indexOf("function renderBillingFeeOptions(", start);
assert.ok(start >= 0 && end > start);

function fixture() {
    const events = [
        { id: 7, accountName: "TEST-ALPHA", status: "OPEN", amount: 50, serviceDate: "2026-12-01", reference: "TEST-ALPHA-NEW" },
        { id: 8, accountName: "TEST-ALPHA", status: "INVOICED", amount: 40, serviceDate: "2026-12-02", reference: "TEST-ALPHA-OLD" },
        { id: 9, accountName: "TEST-DISABLED", status: "OPEN", amount: 25, serviceDate: "2026-12-02", reference: "TEST-DISABLED-HISTORY" },
        { id: 10, accountName: "TEST-BETA", status: "OPEN", amount: 12, serviceDate: "2026-12-03", reference: "TEST-BETA-NEW" }
    ];
    const field = (value = "", classes = []) => {
        const classNames = new Set(classes);
        return { value, textContent: "", innerHTML: "", classList: {
            add: (key) => classNames.add(key), remove: (key) => classNames.delete(key), contains: (key) => classNames.has(key)
        } };
    };
    const ui = {
        billingOwner: field("TEST-ALPHA"), billingFeeFilter: field(), billingStatusFilter: field("OPEN"),
        billingEventFilter: field(), billingFromDate: field(), billingToDate: field(),
        billingActiveFeeCount: field(), billingOpenLineCount: field(), billingOpenAmount: field(),
        billingFilteredAmount: field(), billingRatesMeta: field(), billingRatesEmpty: field(),
        billingRatesWrap: field(), billingRatesBody: field(), billingEventsMeta: field(),
        billingManualFeeMeta: field(), billingEventsBody: field(),
        billingEventsEmpty: field("", ["hidden"]), billingEventsWrap: field()
    };
    const script = source.slice(start, end);
    const api = runInNewContext(script + "\n({renderBilling, getFilteredBillingEvents})", {
        ui, state: { billing: { events } }, getScopedCompanyValue: (value) => value,
        companyHasFeature: (company, key) => key === "BILLING" && company !== "TEST-DISABLED",
        COMPANY_FEATURE_KEYS: { BILLING: "BILLING" },
        companyFeatureDisabledMessage: (_, company) => "Billing is off for " + company + ".",
        norm: (value) => String(value || "").trim().toUpperCase(),
        getEffectiveBillingRows: () => [], renderBillingFeeOptions: () => {}, syncManualBillingFeeDefaults: () => {},
        num: String, money: (value) => "$" + value, toNumber: Number, esc: String,
        attr: String, formatDate: String, formatDecimal: String
    });
    const select = (owner) => { ui.billingOwner.value = owner; api.renderBilling(); };
    const ids = () => Array.from(api.getFilteredBillingEvents(), (event) => event.id);
    return { ui, select, ids };
}

test("switching to a company with Billing off clears the previous company's ledger immediately", () => {
    const { ui, select, ids } = fixture();
    select("TEST-ALPHA");
    assert.match(ui.billingEventsBody.innerHTML, /TEST-ALPHA-NEW/);
    assert.equal(ui.billingOpenAmount.textContent, "$50");
    select("TEST-DISABLED");
    assert.equal(ui.billingEventsBody.innerHTML, "");
    assert.equal(ui.billingEventsWrap.classList.contains("hidden"), true);
    assert.equal(ui.billingEventsEmpty.classList.contains("hidden"), false);
    assert.equal(ui.billingEventsEmpty.textContent, "Billing is off for TEST-DISABLED.");
    assert.equal(ui.billingEventsMeta.textContent, "0 lines");
    assert.equal(ui.billingOpenAmount.textContent, "$0");
    assert.equal(ui.billingFilteredAmount.textContent, "$0");
    assert.deepEqual(ids(), []);

    select("TEST-BETA");
    assert.match(ui.billingEventsBody.innerHTML, /TEST-BETA-NEW/);
    assert.doesNotMatch(ui.billingEventsBody.innerHTML, /TEST-ALPHA|TEST-DISABLED/);
    assert.equal(ui.billingEventsWrap.classList.contains("hidden"), false);
    assert.equal(ui.billingEventsEmpty.classList.contains("hidden"), true);
    assert.equal(ui.billingOpenAmount.textContent, "$12");
});

test("disabled company history is not selected for an invoice or export in that company scope", () => {
    const { ui, select, ids } = fixture();
    ui.billingStatusFilter.value = "ALL";
    select("TEST-DISABLED");
    assert.deepEqual(ids(), []);
    select("TEST-ALPHA");
    assert.deepEqual(ids(), [8, 7]);
    assert.equal(ui.billingEventsMeta.textContent, "2 lines");
    select("TEST-NO-EVENTS");
    assert.equal(ui.billingEventsBody.innerHTML, "");
    assert.equal(ui.billingEventsEmpty.textContent, "No billing lines match the current filter yet.");
});

test("enabled company filters and the existing explicit aggregate view keep their behavior", () => {
    const { ui, select, ids } = fixture();
    ui.billingStatusFilter.value = "INVOICED";
    select("TEST-ALPHA");
    assert.deepEqual(ids(), [8]);
    assert.equal(ui.billingFilteredAmount.textContent, "$40");
    ui.billingStatusFilter.value = "OPEN";
    ui.billingFromDate.value = "2026-12-03";
    select("");
    assert.deepEqual(ids(), [10]);
    ui.billingFromDate.value = "";
    select("");
    assert.deepEqual(ids(), [10, 9, 7]);
});
