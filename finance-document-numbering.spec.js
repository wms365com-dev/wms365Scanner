const assert = require("node:assert/strict");
const test = require("node:test");
const { nextBillingFinanceDocumentNumber } = require("./server");

function allocator(prefix, { collision = false, highWater = null } = {}) {
    const calls = [];
    const client = {
        async query(sql, params) {
            calls.push({ sql, params });
            if (sql.includes("for update")) {
                return { rows: [{ prefix, next_number: 4, number_padding: 6 }] };
            }
            if (sql.startsWith("select 1 from")) return { rowCount: collision ? 1 : 0 };
            if (sql.includes("select max(")) return { rows: [{ last_number: highWater }] };
            if (sql.startsWith("update billing_finance_document_sequences")) return { rowCount: 1 };
            throw new Error("Unexpected numbering query: " + sql);
        }
    };
    return { client, calls };
}

test("a journal counter collision advances beyond existing numbers using the same lock", async () => {
    const { client, calls } = allocator("JE", { collision: true, highWater: 19 });
    assert.equal(await nextBillingFinanceDocumentNumber(client, "journal_entry", "JE"), "JE-000020");
    assert.match(calls[0].sql, /document_type = \$1 for update/);
    assert.deepEqual(calls[0].params, ["journal_entry"]);
    assert.match(calls[1].sql, /from journal_entries where entry_number=\$1/);
    assert.deepEqual(calls[1].params, ["JE-000004"]);
    assert.equal((calls[2].sql.match(/substring\(entry_number from \$2::integer\)/g) || []).length, 2);
    assert.match(calls[2].sql, /where starts_with\(entry_number, \$1\)/);
    assert.doesNotMatch(calls[2].sql, /entry_number\s*[<>]/);
    assert.deepEqual(calls[2].params, ["JE-", 4]);
    assert.deepEqual(calls[3].params, ["journal_entry", 21]);
});

test("a journal number without a collision avoids scanning the ledger", async () => {
    const { client, calls } = allocator("JE");
    assert.equal(await nextBillingFinanceDocumentNumber(client, "journal_entry", "JE"), "JE-000004");
    assert.equal(calls.length, 3);
    assert.match(calls[1].sql, /from journal_entries/);
    assert.deepEqual(calls[2].params, ["journal_entry", 5]);
});

test("an exhausted journal counter returns a conflict before updating", async () => {
    const { client, calls } = allocator("JE", { collision: true, highWater: 2147483646 });
    await assert.rejects(nextBillingFinanceDocumentNumber(client, "journal_entry", "JE"), {
        statusCode: 409,
        message: "The journal entry numbering sequence needs review."
    });
    assert.equal(calls.some(({ sql }) => sql.startsWith("update ")), false);
});

test("the invoice namespace keeps its existing collision repair", async () => {
    const { client, calls } = allocator("INV", { collision: true, highWater: 19 });
    assert.equal(await nextBillingFinanceDocumentNumber(client, "invoice", "INV"), "INV-000020");
    assert.match(calls[1].sql, /from invoices where invoice_number=\$1/);
    assert.deepEqual(calls[3].params, ["invoice", 21]);
});

test("unrelated document numbering does not inspect either ledger", async () => {
    const { client, calls } = allocator("PAY");
    assert.equal(await nextBillingFinanceDocumentNumber(client, "payment", "PAY"), "PAY-000004");
    assert.equal(calls.length, 2);
    assert.deepEqual(calls[1].params, ["payment", 5]);
});
