"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const warehouse = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const server = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");

function functionSource(name, nextName) {
    const start = warehouse.indexOf(`function ${name}(`);
    const end = warehouse.indexOf(`function ${nextName}(`, start + 1);
    assert.ok(start >= 0 && end > start, `${name} source was not found`);
    return warehouse.slice(start, end);
}

test("draft sales-order lines share one scan and type-ahead catalog", () => {
    assert.match(warehouse, /<datalist id="warehouseSalesOrderSkuChoices"><\/datalist>/);
    assert.match(warehouse, /<input data-warehouse-line-sku list="warehouseSalesOrderSkuChoices"[^>]+placeholder="Scan or search SKU, UPC, or description"/);
    assert.doesNotMatch(warehouse, /<select data-warehouse-line-sku>/);
    assert.match(warehouse, /function renderWarehouseSalesOrderSkuChoices\(items = getWarehouseSalesOrderSelectableItems\(\)\)[\s\S]*ui\.warehouseSalesOrderSkuChoices\.innerHTML = items/);
});

test("type-ahead remains company scoped and resolves exact SKU UPC or description", () => {
    assert.match(warehouse, /getWarehouseSalesOrderInventoryChoices\(getWarehouseSalesOrderCompany\(\), editingWarehouseOrderId\)/);
    assert.match(warehouse, /items\.find\(\(item\) => item\.sku === candidate\)/);
    assert.match(warehouse, /item\.upc === candidate \|\| norm\(item\.description\) === candidate/);
    assert.match(warehouse, /return matches\.length === 1 \? matches\[0\] : null/);
    assert.match(warehouse, /if \(item\) event\.target\.value = item\.sku/);
});

test("large catalogs are mounted once instead of once per order line", () => {
    const datalistCount = (warehouse.match(/id="warehouseSalesOrderSkuChoices"/g) || []).length;
    assert.equal(datalistCount, 1);
    assert.doesNotMatch(functionSource("addWarehouseOrderLine", "renderWarehouseSalesOrderContext"), /<option value=/);
    assert.match(functionSource("addWarehouseOrderLine", "renderWarehouseSalesOrderContext"), /if \(refreshChoices\) \{[\s\S]*renderWarehouseSalesOrderSkuChoices\(items\)/);
    assert.match(warehouse, /lines\.forEach\(\(line\) => addWarehouseOrderLine\(line, \{ refreshChoices: false \}\)\);\s*renderWarehouseSalesOrderSkuChoices\(\)/);
});

test("draft picker resolves catalog items with no local stock without exposing another company or warehouse", () => {
    const accountName = "TEST COMPANY";
    const state = {
        masters: { items: [
            { accountName, sku: "ZERO", upc: "0001", description: "Zero item", trackingLevel: "CASE" },
            { accountName, sku: "REMOTE", upc: "0002", description: "Remote item", trackingLevel: "CASE" },
            { accountName: "OTHER COMPANY", sku: "HIDDEN", description: "Hidden item" }
        ] },
        inventory: [
            { accountName, sku: "REMOTE", location: "WH-B-01", quantity: 9, availableQuantity: 9 },
            { accountName, sku: "LEGACY", location: "WH-A-01", quantity: 2, availableQuantity: 2 },
            { accountName: "OTHER COMPANY", sku: "HIDDEN", location: "WH-A-01", quantity: 3, availableQuantity: 3 }
        ]
    };
    const names = ["norm", "normalizeTrackingLevel", "getWarehouseSalesOrderCompany", "getActiveWarehouseAssignment",
        "getCompanyFulfillmentAssignments", "state", "portalOrderRecords", "editingWarehouseOrderId", "getLineDescription"];
    const result = new Function(...names, functionSource("getWarehouseSalesOrderInventoryChoices", "refreshWarehouseSalesOrderLineMeta")
        + "\nreturn { select: getWarehouseSalesOrderSelectableItems, resolve: resolveWarehouseSalesOrderItem };")(
        value => String(value || "").toUpperCase(), value => value || "UNIT", () => accountName,
        () => ({ fulfillmentLocationId: 1 }), () => [{ fulfillmentLocationId: 1, locationCode: "WH-A" }],
        state, [], "", () => ""
    );
    assert.deepEqual(result.select().map(item => [item.sku, item.availableQuantity, item.locations]),
        [["LEGACY", 2, ["WH-A-01"]], ["REMOTE", 0, []], ["ZERO", 0, []]]);
    for (const term of ["ZERO", "0001", "Zero item"]) assert.equal(result.resolve(term)?.sku, "ZERO");
    assert.equal(result.resolve("HIDDEN"), null);
    assert.doesNotMatch(functionSource("selectWarehouseSalesOrderItem", "renderWarehouseSalesOrderContext"), /getWarehouseSalesOrderSelectableItems\(\)/);
});

test("draft quantity remains editable and shows a shortage across repeated lines", () => {
    const cards = ["2", "3"].map(value => {
        const meta = {};
        return { meta, querySelector: key => key.includes("sku") ? { value: "TEST" } : key.includes("qty") ? { value } : meta };
    });
    const update = new Function("ui", "norm", "formatTrackedQuantity",
        functionSource("refreshWarehouseSalesOrderLineMeta", "addWarehouseOrderLine") + "\nreturn refreshWarehouseSalesOrderLineMeta;")(
        { warehouseOrderLines: { querySelectorAll: () => cards } }, value => value, value => String(value));
    update([{ sku: "TEST", onHandQuantity: 4, reservedQuantity: 1, availableQuantity: 3, locations: [] }]);
    for (const card of cards) assert.match(card.meta.textContent, /Available to allocate 3 \| Short 2; can save as a draft/);
    assert.doesNotMatch(warehouse, /qtyInput\.max = String\(item\.availableQuantity\)/);
    assert.match(warehouse, /function onWarehouseOrderLinesInput[\s\S]*?data-warehouse-line-qty[\s\S]*?refreshWarehouseSalesOrderLineMeta\(\)/);
});

test("warehouse drafts check known SKU identity in one scoped read, not availability", async () => {
    const start = server.indexOf("async function assertWarehouseDraftSkusKnown(");
    const end = server.indexOf("async function assertPortalOrderSkuAllowed(", start);
    assert.ok(start >= 0 && end > start);
    const validate = new Function("httpError", server.slice(start, end) + "\nreturn assertWarehouseDraftSkusKnown;")(
        (statusCode, message) => Object.assign(new Error(message), { statusCode }));
    let calls = 0;
    const client = { query: async (sql, [tenant, skus]) => {
        calls++;
        assert.equal(tenant, "TEST COMPANY");
        assert.match(sql, /item_catalog c where c.account_name = \$1 and c.sku = requested.sku/);
        assert.match(sql, /inventory_lines i where i.account_name = \$1 and i.sku = requested.sku/);
        assert.doesNotMatch(sql, /quantity|available|reserved/);
        assert.equal(skus.length, new Set(skus).size);
        return { rows: skus.filter(sku => sku !== "FOREIGN").map(sku => ({ sku })) };
    } };
    await validate(client, "TEST COMPANY", [{ sku: "ZERO", quantity: 6 }, { sku: "ZERO", quantity: 1 }, { sku: "LEGACY", quantity: 20 }]);
    await assert.rejects(validate(client, "TEST COMPANY", [{ sku: "FOREIGN", quantity: 1 }]), { statusCode: 400 });
    assert.equal(calls, 2);
    assert.match(server, /function saveWarehousePortalOrderDraft[\s\S]*?requireKnownDraftSkus: true/);
    assert.match(server, /if \(requireKnownDraftSkus\) \{[\s\S]*?assertWarehouseDraftSkusKnown[\s\S]*?else if \(enforceInventoryAvailability\)/);
    assert.match(server, /assertPortalOrderSkuAllowed\(client, normalizedAccount, line.sku\);\s*\}\s*await allocatePortalOrderInventory/);
});

test("released orders hide draft line controls and server writes remain draft only", () => {
    assert.match(warehouse, /<div class="erp-lines-part" id="warehouseOrderLinesPart">[\s\S]*?id="warehouseSalesOrderSkuChoices"[\s\S]*?id="warehouseOrderLines"/);
    assert.doesNotMatch(warehouse, /<div class="erp-lines-part" id="warehouseOrderLinesPart">[\s\S]*?id="warehouseInboundLines"/);
    assert.match(warehouse, /ui\.warehouseOrderLinesPart\?\.classList\.toggle\("hidden", lockedOrder\)/);
    assert.match(warehouse, /const lockedOrder = !!currentOrder\?\.id && orderStatus !== "DRAFT"/);
    assert.match(warehouse, /const lineRows = order\.lines\.map\(\(line\) => \{[\s\S]*?<td>\$\{esc\(line\.sku\)\}<\/td>[\s\S]*?<td>\$\{esc\(line\.description \|\| ""\)\}<\/td>/);
    assert.match(server, /if \(existing\.status !== "DRAFT"\) \{\s*throw httpError\(400, "Released orders can no longer be edited\."\)/);
});
