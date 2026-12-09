"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const desktop = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");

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
        financeExpensesBody: {}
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
