"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const desktop = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const server = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");

function extract(name, next) {
    const start = desktop.indexOf("function " + name + "(");
    const stop = desktop.indexOf("function " + next + "(", start + 1);
    assert.ok(start >= 0 && stop > start);
    return desktop.slice(start, stop);
}

function select(initial) {
    return {
        value: initial,
        options: [],
        set innerHTML(html) {
            this.options = [...html.matchAll(/<option value="([^"]*)">/g)].map(match => ({ value: match[1] }));
            this.value = this.options[0]?.value || "";
        }
    };
}

function fixture() {
    const elements = {
        financeExpenseCategory: select("Freight"),
        financeExpensePaymentMethod: select("EFT"),
        financePaymentMethod: select("EFT"),
        financeExpensesBody: {},
        financeExpenseCustomer: select("")
    };
    const context = vm.createContext({
        financeState: { catalog: { expenseCategories: ["Rent", "Freight"], paymentMethods: ["EFT", "Cheque"] } },
        financeEl: id => elements[id],
        filteredFinanceRows: rows => rows,
        attr: x => String(x).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;"),
        esc: x => String(x).replace(/&/g, "&amp;").replace(/</g, "&lt;"),
        formatDate: x => x,
        money: x => String(x)
    });
    vm.runInContext([
        extract("renderFinanceSelectors", "renderFinanceBars"),
        extract("renderFinanceExpenses", "renderFinanceVendors")
    ].join("\n"), context);
    return { elements, context };
}

test("finance refresh retains eligible expense category and method selections", () => {
    const { elements, context } = fixture();
    context.renderFinanceSelectors();
    assert.equal(elements.financeExpenseCategory.value, "Freight");
    assert.equal(elements.financeExpensePaymentMethod.value, "EFT");
    assert.equal(elements.financePaymentMethod.value, "", "record payment behavior is unchanged");
});

test("expense selectors default to the selected company without assigning global overhead", () => {
    const { elements, context } = fixture();
    context.financeState.meta = { accountName: "TEST NORTH" };
    context.renderFinanceSelectors();
    assert.equal(elements.financeExpenseCustomer.value, "TEST NORTH");
    context.financeState.meta = {};
    context.renderFinanceSelectors();
    assert.equal(elements.financeExpenseCustomer.value, "");
});

function saveFixture() {
    const queries = [];
    const access = [];
    const norm = (value) => String(value ?? "").trim().toUpperCase();
    const context = vm.createContext({
        normalizeText: norm, normalizeFreeText: (value) => String(value ?? "").trim(),
        normalizeDateOnly: () => "2026-12-17", normalizePaymentMethod: String,
        toPositiveInt: Number, roundMoney: Number, mapExpenseRow: (row) => row,
        getDefaultMasterCustomer: async () => ({ id: 1, name: "TEST FINANCE" }),
        saveBillingFinanceVendor: async () => ({ id: 2 }),
        httpError: (statusCode, message) => Object.assign(new Error(message), { statusCode }),
        assertBillingFinanceCustomerAccess: async (_client, user, account) => {
            access.push(account);
            if (!user.allowed.includes(account)) throw Object.assign(new Error("Denied"), { statusCode: 403 });
        }
    });
    const start = server.indexOf("async function saveBillingFinanceExpense(");
    const stop = server.indexOf("async function saveBillingFinanceBankAccount(", start);
    vm.runInContext(server.slice(start, stop), context);
    const client = { async query(sql, args) {
        queries.push({ sql, args });
        if (sql.includes("from owner_accounts")) return { rowCount: args[0] === "TEST NORTH" ? 1 : 0 };
        return { rows: [{ customer_reference: args[14], payment_method: args[11] }] };
    } };
    const save = (body, allowed = ["TEST NORTH", "TEST SOUTH"]) =>
        context.saveBillingFinanceExpense(client, { vendor: "Fixture", amountBeforeTax: 1, ...body }, { allowed });
    return { queries, access, save };
}

test("scoped expense save inherits the selected company and keeps an explicit matching reference", async () => {
    const fixture = saveFixture();
    const fallback = await fixture.save({ accountName: " test north ", paymentMethod: "EFT" });
    assert.equal(fallback.customer_reference, "TEST NORTH");
    assert.equal(fallback.payment_method, "EFT");
    assert.equal((await fixture.save({ accountName: "TEST NORTH", customerReference: "test north" })).customer_reference, "TEST NORTH");
    assert.equal((await fixture.save({ customerReference: "" })).customer_reference, "");
    assert.equal((await fixture.save({ customerReference: "TEST SOUTH" })).customer_reference, "TEST SOUTH");
    assert.deepEqual(fixture.access, ["TEST NORTH", "TEST NORTH", "TEST SOUTH"]);
});

test("scope mismatch, denied scope and unknown owners cannot write an expense", async () => {
    const fixture = saveFixture();
    await assert.rejects(fixture.save({ accountName: "TEST NORTH", customerReference: "TEST SOUTH" }), { statusCode: 400 });
    await assert.rejects(fixture.save({ accountName: "TEST SOUTH" }, ["TEST NORTH"]), { statusCode: 403 });
    await assert.rejects(fixture.save({ accountName: "TEST SOUTH" }), { statusCode: 404 });
    assert.equal(fixture.queries.some(({ sql }) => /insert into expenses/i.test(sql)), false);
});

test("expense save sends the company at submit time and does not refresh a different company", async () => {
    let company = "TEST NORTH";
    let reply;
    const requests = [];
    const messages = [];
    const fields = { financeExpenseDescription: "TEST expense", financeExpensePaymentMethod: "EFT" };
    const context = vm.createContext({
        getActiveCompany: () => company,
        financeEl: (id) => ({ value: fields[id] || "" }),
        requestJson: (url, req) => {
            requests.push({ url, body: JSON.parse(req.body) });
            return new Promise((resolve) => { reply = resolve; });
        },
        refreshBillingFinance: () => { throw new Error("Refreshing another company would be incorrect"); },
        showMessage: (_field, message) => messages.push(message)
    });
    vm.runInContext(desktop.slice(desktop.indexOf("async function saveFinanceExpense("),
        desktop.indexOf("async function saveFinanceVendor(")), context);
    const promise = context.saveFinanceExpense({ preventDefault: () => {} });
    assert.equal(requests[0].body.accountName, "TEST NORTH");
    assert.equal(requests[0].body.customerReference, "");
    company = "TEST SOUTH";
    reply({});
    await promise;
    assert.deepEqual(messages, []);
});

test("finance refresh does not reinsert a category or method removed from its catalog", () => {
    const { elements, context } = fixture();
    context.financeState.catalog.expenseCategories = ["Rent"];
    context.financeState.catalog.paymentMethods = ["Cheque"];
    context.renderFinanceSelectors();
    assert.equal(elements.financeExpenseCategory.value, "Rent");
    assert.equal(elements.financeExpensePaymentMethod.value, "");
    assert.equal(elements.financeExpenseCategory.options.some(o => o.value === "Freight"), false);
    assert.equal(elements.financeExpensePaymentMethod.options.some(o => o.value === "EFT"), false);
});

test("the expense table shows the stored method and preserves escaping and column alignment", () => {
    const { elements, context } = fixture();
    context.financeState.expenses = [{ expenseCategory: "Freight", paymentMethod: "EFT", vendor: "<test>" }];
    context.renderFinanceExpenses();
    assert.match(elements.financeExpensesBody.innerHTML, /<td>Freight<\/td>/);
    assert.match(elements.financeExpensesBody.innerHTML, /<td>EFT<\/td>/);
    assert.match(elements.financeExpensesBody.innerHTML, /&lt;test>/);
    assert.equal((elements.financeExpensesBody.innerHTML.match(/<td>/g) || []).length, 10);
    const table = /<table[^>]*><thead><tr>((?:(?!<\/tr>).)*)<\/tr><\/thead><tbody id="financeExpensesBody">/.exec(desktop);
    assert.ok(table);
    assert.match(table[1], /<th>Method<\/th>/);
    assert.equal((table[1].match(/<th>/g) || []).length, 10);
    context.financeState.expenses = [];
    context.renderFinanceExpenses();
    assert.match(elements.financeExpensesBody.innerHTML, /colspan="10"/);
});
