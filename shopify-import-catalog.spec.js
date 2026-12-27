const test = require("node:test");
const assert = require("node:assert/strict");
const { buildShopifyImportPayload, importStoreOrdersForIntegration } = require("./server");

const integration = {
    id: 42,
    provider: "SHOPIFY",
    account_name: "TEST SHOPIFY COMPANY",
    store_identifier: "test-import.myshopify.com",
    import_status: "RELEASED",
    settings: {}
};

function shopifyOrder(lines) {
    return {
        id: 100,
        name: "TEST-ORDER-100",
        created_at: "2026-12-01T12:00:00Z",
        line_items: lines,
        shipping_address: {
            name: "Test Recipient",
            phone: "555-0100",
            address1: "1 Test Street",
            city: "Toronto",
            province_code: "ON",
            zip: "M1M1M1",
            country_code: "CA"
        }
    };
}

test("Shopify mapped conversions, kit components, and direct catalogue SKUs use one scoped lookup", async () => {
    const mappings = new Map([
        ["STORE-CASE", { localSku: "LOCAL-EACH", localQuantityMultiplier: 6 }],
        ["STORE-KIT", { localSku: "LOCAL-KIT", localQuantityMultiplier: 2 }]
    ]);
    const kits = new Map([["LOCAL-KIT", [{ componentSku: "LOCAL-PART", quantityPerParent: 3 }]]]);
    let calls = 0;
    const client = { async query(sql, params) {
        calls++;
        assert.match(sql, /from item_catalog where account_name = \$1 and sku = any\(\$2::text\[\]\)/);
        assert.deepEqual(params, [integration.account_name, ["LOCAL-EACH", "LOCAL-PART", "LOCAL-DIRECT"]]);
        return { rows: params[1].map((sku) => ({ sku })) };
    } };
    const payload = await buildShopifyImportPayload(client, integration, shopifyOrder([
        { sku: "store-case", fulfillable_quantity: 2, quantity: 4 },
        { sku: "store-kit", quantity: 2 },
        { sku: "local-direct", quantity: 3 },
        { sku: "unknown-cancelled", fulfillable_quantity: 0, quantity: 1 },
        { sku: "", requires_shipping: false, quantity: 1 },
        { sku: "store-case", quantity: 1 }
    ]), mappings, kits);
    assert.equal(calls, 1);
    assert.deepEqual(payload.lines.map(({ sku, quantity }) => [sku, quantity]), [
        ["LOCAL-EACH", 12], ["LOCAL-PART", 12], ["LOCAL-DIRECT", 3], ["LOCAL-EACH", 6]
    ]);
});

test("a mixed order never silently drops a positive shippable line with no SKU or variant mapping", async () => {
    const client = { async query() { assert.fail("The incomplete order should not reach the database."); } };
    const order = shopifyOrder([{ sku: "LOCAL-DIRECT", quantity: 1 }, { sku: "", variant_id: 999, quantity: 1 }]);
    await assert.rejects(buildShopifyImportPayload(client, integration, order, new Map(), new Map()), /has no SKU or configured variant mapping/);
});

test("a Shopify mapping to a retired or foreign catalogue SKU cannot use the mapping as proof", async () => {
    const client = { async query(_sql, [account, skus]) {
        assert.equal(account, integration.account_name);
        assert.deepEqual(skus, ["FOREIGN"]);
        return { rows: [] };
    } };
    const order = shopifyOrder([{ sku: "EXT", quantity: 1 }]);
    await assert.rejects(buildShopifyImportPayload(client, integration, order,
        new Map([["EXT", { localSku: "FOREIGN" }]]), new Map()),
    /Shopify SKU EXT \(mapped to FOREIGN\) does not resolve to a catalogue item/);
});

test("a mixed order with an unknown SKU rolls back and reports the import error, without a draft or link", async () => {
    const statements = [];
    let syncMessage = "";
    const client = { async query(sql, params) {
        sql = sql.trim().replace(/\s+/g, " ");
        statements.push(sql);
        if (sql.startsWith("select sku from item_catalog")) {
            assert.deepEqual(params, [integration.account_name, ["LOCAL-EACH", "UNKNOWN"]]);
            return { rows: [{ sku: "LOCAL-EACH" }] };
        }
        if (sql.includes("from store_sku_mappings")) {
            assert.deepEqual(params, [integration.id]);
            return { rows: [{ external_sku: "STORE-CASE", local_sku: "LOCAL-EACH", local_quantity_multiplier: 6 }] };
        }
        if (sql.startsWith("update store_integrations")) {
            assert.equal(params[1], "ERROR");
            syncMessage = params[2];
            return { rows: [integration] };
        }
        return { rows: [], rowCount: 0 };
    } };
    const result = await importStoreOrdersForIntegration(client, integration, [shopifyOrder([
        { sku: "STORE-CASE", quantity: 1 }, { sku: "UNKNOWN", quantity: 1 }
    ])]);
    assert.equal(result.failedCount, 1);
    assert.equal(result.importedCount + result.draftCount + result.releasedCount, 0);
    assert.match(syncMessage, /TEST-ORDER-100: Shopify SKU UNKNOWN does not resolve to a catalogue item/);
    assert.ok(statements.includes("rollback to savepoint store_order_import_item"));
    assert.equal(statements.some((sql) => /\b(?:portal_orders|portal_order_lines|insert into store_order_imports|shopify_tracking_order_contacts)\b/.test(sql)), false);
});
