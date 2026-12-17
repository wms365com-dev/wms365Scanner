"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const desktop = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const server = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");
const slice = (source, first, next) => {
    const from = source.indexOf(first);
    const to = source.indexOf(next, from + 1);
    assert.ok(from >= 0 && to > from);
    return source.slice(from, to);
};
const norm = (value) => String(value ?? "").trim().toUpperCase();
const accountA = "TEST NORTH";
const accountB = "TEST SOUTH";
const date = new Date().toISOString().slice(0, 10);
const invoice = (id, company, total) => ({
    id, customer_id: company, customerId: company, invoiceDate: date, dueDate: "2020-01-01",
    invoiceNumber: "TEST-" + id, subtotal: total, total, balanceDue: total, status: "approved"
});

function financeDb() {
    const profiles = [accountA, accountB].map(account_name => ({ account_name, accountName: account_name, customerName: account_name }));
    const events = [accountA, accountB].map((account_name, i) => ({ account_name, customer_id: "", amount: i ? 80 : 7, status: "approved" }));
    const invoices = [invoice("A", accountA, 11), invoice("B", accountB, 100)];
    const expenses = [
        { customer_reference: accountA, expenseDate: date, totalAmount: 3, paymentStatus: "paid" },
        { customer_reference: "", expenseDate: date, totalAmount: 99, paymentStatus: "unpaid" }
    ];
    const calls = [];
    const data = { customer_billing_profiles: profiles, billing_events: events, invoices, expenses, vendor_bills: [{ amount: 40, paid_amount: 0 }] };
    const identity = row => row.customer_id || row.account_name || row.customer_reference;
    const db = { async query(sql, values) {
        calls.push({ sql, values });
        const rows = data[sql.match(/from (\w+)/)?.[1]] || [];
        return { rows: values ? rows.filter(row => values[0].includes(norm(identity(row)))) : rows };
    } };
    const context = vm.createContext({
        normalizeText: norm, getBillingFinanceAllowedCompanies: async (_db, user) => user.allowed,
        httpError: (statusCode, message) => Object.assign(new Error(message), { statusCode }),
        roundMoney: (n) => Math.round(n * 100) / 100,
        normalizeDateOnly: (v) => v || "",
        mapCustomerBillingProfileRow: (row) => row, mapBillingFinanceEventRow: (row) => row,
        mapInvoiceRow: (row, lines) => ({ ...row, lines }), mapExpenseRow: (row) => row,
        mapVendorRow: (row) => row, mapBankAccountRow: (row) => row,
        mapBankTransactionRow: (row) => row, mapTaxCodeRow: (row) => row,
        BILLING_FINANCE_CHARGE_TYPES: [], BILLING_FINANCE_UNITS: [],
        BILLING_FINANCE_ACTIVITY_TYPES: [], BILLING_FINANCE_EXPENSE_CATEGORIES: [],
        BILLING_FINANCE_PAYMENT_METHODS: []
    });
    vm.runInContext([
        slice(server, "function filterBillingFinanceRows(", "async function assertBillingFinanceCustomerAccess("),
        slice(server, "async function getBillingFinanceState(", "function groupPortalOrderLines(")
    ].join("\n"), context);
    return { db, context, calls };
}

test("finance applies the selected company before row limits and computes only that company's dashboard", async () => {
    const { db, context, calls } = financeDb();
    const result = await context.getBillingFinanceState(db, { allowed: null }, { accountName: " test north " });
    assert.equal(result.meta.accountName, accountA);
    assert.deepEqual(Array.from(result.profiles, row => row.accountName), [accountA]);
    assert.deepEqual(Array.from(result.invoices, row => row.customerId), [accountA]);
    assert.equal(result.dashboard.outstandingReceivables, 11);
    assert.equal(result.dashboard.outstandingPayables, 0);
    assert.equal(result.dashboard.unbilledWarehouseActivity, 7);
    assert.equal(result.dashboard.expensesThisMonth, 3);
    assert.deepEqual(Array.from(result.dashboard.topCustomers, row => row.customerId), [accountA]);
    assert.deepEqual(Array.from(result.dashboard.overdueInvoices, row => row.invoiceNumber), ["TEST-A"]);
    for (const table of ["billing_events", "invoices", "payments", "expenses"]) {
        const query = calls.find(({ sql }) => sql.includes("from " + table + " where"));
        assert.match(query.sql, /where .* = any\(\$1::text\[\]\) order by .* limit /);
        assert.equal(query.values[0][0], accountA);
    }
});

test("finance rejects unassigned scope, leaves empty scope empty, and preserves authorized aggregate and global views", async () => {
    const { db, context, calls } = financeDb();
    await assert.rejects(context.getBillingFinanceState(db, { allowed: [accountA] }, { accountName: accountB }), { statusCode: 403 });
    assert.equal(calls.length, 0);
    const empty = await context.getBillingFinanceState(db, { allowed: [] }, {});
    assert.equal(empty.invoices.length, 0);
    assert.equal(empty.dashboard.unbilledWarehouseActivity, 0);
    const noData = await context.getBillingFinanceState(db, { allowed: null }, { accountName: "TEST EMPTY" });
    assert.equal(noData.invoices.length, 0);
    assert.equal(noData.dashboard.outstandingReceivables, 0);
    const all = await context.getBillingFinanceState(db, { allowed: null }, {});
    assert.equal(all.invoices.length, 2);
    assert.equal(all.dashboard.outstandingReceivables, 111);
    assert.equal(all.dashboard.outstandingPayables, 139);
    await assert.rejects(context.buildBillingFinanceReport(db, "balance_sheet", { accountName: accountA }, { allowed: null }), { statusCode: 400 });
    assert.equal((await context.buildBillingFinanceReport(db, "balance_sheet", {}, { allowed: null })).title, "Balance Sheet");
    const scopedExport = await context.buildBillingFinanceExport(db, { entity: "invoices", accountName: accountA }, { allowed: [accountA, accountB] });
    assert.match(scopedExport.content, /TEST-A/);
    assert.doesNotMatch(scopedExport.content, /TEST-B/);
});

test("finance clears an old company's state immediately and ignores an out-of-order read", async () => {
    let company = "";
    const calls = [];
    const elements = { financeReportBody: { textContent: "old report" }, financeCustomerFilter: { value: "old" } };
    const context = vm.createContext({
        URLSearchParams,
        getActiveCompany: () => company,
        financeState: { invoices: [{ id: "old" }], catalog: {}, taxCodes: [] },
        financeCompanyScope: "",
        financeRefreshRequest: 0,
        financeReportRequest: 0,
        selectedFinanceInvoiceId: "old",
        createEmptyFinanceState: () => ({ invoices: [], profiles: [] }),
        financeEl: (id) => elements[id],
        currentUserCanBillingFinance: () => true,
        applyBillingFinanceAccessUi: () => {},
        renderBillingFinance: () => {},
        showMessage: () => {},
        requestJson: (url) => new Promise(resolve => calls.push({ url, resolve }))
    });
    vm.runInContext(slice(desktop, "function financeReadUrl(", "function filteredFinanceRows("), context);
    company = accountA;
    const first = context.refreshBillingFinance();
    assert.equal(calls[0].url, "/api/billing-finance?accountName=TEST+NORTH");
    assert.equal(context.financeState.invoices.length, 0);
    assert.equal(context.selectedFinanceInvoiceId, "");
    assert.equal(elements.financeReportBody.textContent, "");
    company = accountB;
    const second = context.refreshBillingFinance();
    calls[1].resolve({ invoices: [], meta: { accountName: accountB } });
    await second;
    calls[0].resolve({ invoices: [{ id: "stale" }], meta: { accountName: accountA } });
    await first;
    assert.equal(context.financeState.meta.accountName, accountB);
    assert.equal(context.financeState.invoices.length, 0);
    assert.equal(context.financeReadUrl("/api/billing-finance/export", new URLSearchParams({ entity: "invoices" })),
        "/api/billing-finance/export?entity=invoices&accountName=TEST+SOUTH");
    company = "";
    assert.equal(context.financeReadUrl("/api/billing-finance"), "/api/billing-finance");
});

test("the workspace dropdown refreshes finance and readiness even when its DOM value already changed", () => {
    const ui = { activeCompany: { value: accountB } };
    const loads = [];
    const context = vm.createContext({
        ui, state: { preferences: { activeCompany: accountA } },
        window: { WMS365Mobile: { setCompanyContext() {} } },
        activeSection: "billing-finance",
        financeCompanyScope: accountA,
        shipmentDataQualityScope: accountA,
        normalizeCompanyContextValue: norm,
        getActiveCompany: () => ui.activeCompany.value,
        syncActiveCompanyFields() {}, updateActiveCompanyUi() {},
        refreshCompanyScopedUi() {}, saveState() {},
        refreshPortalOrdersList: async () => {}, refreshPortalInboundsList: async () => {},
        refreshKittingRequestsAdmin: async () => {}, refreshSkuMappingsList: async () => {}
    });
    context.refreshBillingFinance = async () => {
        context.financeCompanyScope = ui.activeCompany.value;
        loads.push(["finance", ui.activeCompany.value]);
    };
    context.refreshShipmentDataQuality = async () => {
        context.shipmentDataQualityScope = ui.activeCompany.value;
        loads.push(["readiness", ui.activeCompany.value]);
    };
    vm.runInContext(slice(desktop, "function setActiveCompany(", "function clearActiveCompany("), context);
    context.setActiveCompany(accountB);
    context.setActiveCompany(accountB);
    assert.deepEqual(loads, [["finance", accountB]]);
    context.activeSection = "backup";
    context.setActiveCompany(accountB);
    assert.deepEqual(loads, [["finance", accountB], ["readiness", accountB]]);
});

test("readiness queries keep the superuser gate and filter exact company before the limit", async () => {
    const route = slice(server, 'app.get("/api/admin/shipment-data-quality/findings"', 'app.post("/api/admin/shipment-data-quality/run"');
    const queries = [];
    let handler;
    vm.runInNewContext(route, {
        app: { get: (_url, value) => { handler = value; } },
        assertSuperAdminAccess: (user) => { if (!user?.super) throw new Error("Denied"); },
        assertDatabaseAvailable: () => {},
        normalizeText: norm,
        normalizeShipmentDataQualityFinding: (row) => row,
        pool: { query: async (sql, params) => { queries.push({ sql, params }); return { rows: [] }; } }
    });
    let denied;
    await handler({ query: {} }, {}, (error) => { denied = error; });
    assert.equal(denied?.message, "Denied");
    assert.equal(queries.length, 0);
    await handler({ appUser: { super: true }, query: { status: "OPEN", limit: 1, accountName: accountA } }, { json: () => {} }, assert.fail);
    assert.match(queries[0].sql, /where f\.account_name=\$1 and f\.status=\$2[\s\S]*limit \$3/);
    assert.deepEqual(Array.from(queries[0].params), [accountA, "OPEN", 1]);
    await handler({ appUser: { super: true }, query: { status: "ALL" } }, { json: () => {} }, assert.fail);
    assert.doesNotMatch(queries[1].sql, /f\.account_name=/);
});
