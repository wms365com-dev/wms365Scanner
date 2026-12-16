const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const source = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");
const start = source.indexOf("async function getPortalInventorySummary");
const end = source.indexOf("async function getPortalItemsForAccount", start);
const implementation = source.slice(start, end);
const allocatorStart = source.indexOf("async function allocatePortalOrderInventory");
const allocatorEnd = source.indexOf("async function releasePortalOrderForAccount", allocatorStart);
const allocator = source.slice(allocatorStart, allocatorEnd);

test("portal inventory maps unprefixed legacy bins only for a sole assigned warehouse", () => {
    assert.ok(start >= 0 && end > start);
    assert.match(implementation, /with assigned_scope as \(/);
    assert.match(implementation, /count\(\*\)::integer as assigned_warehouse_count/);
    assert.match(implementation, /scope\.assigned_warehouse_count = 1/);
    assert.match(implementation, /scope\.sole_fulfillment_location_id = cfl\.fulfillment_location_id/);
});

test("legacy fallback cannot claim a bin already named for another active warehouse", () => {
    assert.match(implementation, /not exists \([\s\S]*?from fulfillment_locations named_warehouse/);
    assert.match(implementation, /upper\(i\.location\) = upper\(named_warehouse\.code\)/);
    assert.match(implementation, /upper\(i\.location\) like upper\(named_warehouse\.code\) \|\| '-%'/);
});

test("multi-warehouse portal inventory keeps explicit warehouse prefix matching", () => {
    assert.match(implementation, /upper\(i\.location\) = upper\(fl\.code\)/);
    assert.match(implementation, /upper\(i\.location\) like upper\(fl\.code\) \|\| '-%'/);
    assert.match(implementation, /String\(entry\.fulfillmentLocationId\) === String\(selectedWarehouse\.fulfillmentLocationId\)/);
});

test("single-warehouse allocation keeps bins assigned to that warehouse and genuinely unassigned legacy bins", () => {
    assert.ok(allocatorStart >= 0 && allocatorEnd > allocatorStart);
    assert.match(allocator, /: fulfillmentLocationId\s+\? `and \(/);
    assert.match(allocator, /bl\.fulfillment_location_id = \$\$\{inventoryParams\.length \+ 1\}::bigint/);
    assert.match(allocator, /else if \(!allowSplitFulfillment && fulfillmentLocationId\) \{\s*inventoryParams\.push\(fulfillmentLocationId\);/);
});

test("single-warehouse allocation excludes foreign bin assignments and also foreign prefixes on unassigned bins", () => {
    assert.match(allocator, /or \(\s+bl\.fulfillment_location_id is null\s+and not exists \(/);
    assert.match(allocator, /from fulfillment_locations other_fl\s+where other_fl\.id <> \$\$\{inventoryParams\.length \+ 1\}::bigint\s+and other_fl\.is_active = true/);
    assert.match(allocator, /upper\(i\.location\) = upper\(other_fl\.code\)\s+or upper\(i\.location\) like upper\(other_fl\.code\) \|\| '-%'/);
});
