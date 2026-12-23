"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const server = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");

function loadFunction(name, nextName, dependencies) {
    const start = server.indexOf(`async function ${name}(`);
    const end = server.indexOf(`async function ${nextName}(`, start + 1);
    assert.ok(start >= 0 && end > start);
    return new Function(...Object.keys(dependencies),
        `${server.slice(start, end)}; return ${name};`)(...Object.values(dependencies));
}

const order = { account_name: "TEST COMPANY", fulfillment_location_id: "4", fulfillment_location_code: "TEST-A" };

function warehousePolicy({ prefix = "TEST-A-", sources = [] } = {}) {
    const client = {};
    const calls = [];
    return {
        client,
        calls,
        resolve: loadFunction("getPortalOrderAvailabilityWarehouseCodes", "buildPortalOrderLocationSummaries", {
            toPositiveInt: Number,
            getFulfillmentLocationCodeForWarehouseRule: (row) => row.fulfillment_location_code || row.code || "",
            getPortalInventoryPoolSources: async (...args) => {
                calls.push(args);
                return sources;
            },
            getWarehouseLocationFilterPrefix: async (...args) => {
                calls.push(args);
                return prefix;
            }
        })
    };
}

test("order detail follows the selected outbound warehouse scope", async () => {
    const { client, calls, resolve } = warehousePolicy();
    assert.deepEqual(await resolve(client, order), ["TEST-A"]);
    assert.deepEqual(calls, [[client, order.account_name, order, { direction: "OUTBOUND" }]]);
});

test("only the configured storage pool widens the availability scope", async () => {
    const { client, calls, resolve } = warehousePolicy({ sources: [
        { code: "TEST-A" },
        { code: "TEST-POOL", requires_internal_transfer: true },
        { code: "TEST-POOL", requires_internal_transfer: true }
    ] });
    assert.deepEqual(await resolve(client, { ...order, portal_inventory_pool_enabled: true }), ["TEST-A", "TEST-POOL"]);
    assert.deepEqual(calls, [[client, order.account_name, 4]]);
});

test("single-warehouse, legacy and approved split orders retain their existing behavior", async () => {
    const { client, calls, resolve } = warehousePolicy({ prefix: "" });
    assert.deepEqual(await resolve(client, { ...order, split_fulfillment_approved: true }), []);
    assert.deepEqual(await resolve(client, { ...order, fulfillment_location_id: null }), []);
    assert.deepEqual(calls, []);
    assert.deepEqual(await resolve(client, order), []);
    assert.equal(calls.length, 1);
});

test("order-detail stock query binds the scoped codes and does not match a lookalike prefix", async () => {
    const build = loadFunction("buildPortalOrderLocationSummaries", "buildPortalOrderAllocationSummaries", {
        normalizeText: (value) => String(value).trim().toUpperCase(),
        ACTIVE_PORTAL_ORDER_STATUSES: ["RELEASED"],
        NON_PICKABLE_LOCATION_TYPES: new Set(["RECEIVING_STAGE"])
    });
    const client = {
        async query(sql, params) {
            assert.match(sql, /r\.account_name = i\.account_name/);
            assert.match(sql, /upper\(i\.location\) = warehouse\.code/);
            assert.match(sql, /starts_with\(upper\(i\.location\), warehouse\.code \|\| '-'\)/);
            assert.deepEqual(params, [["TEST COMPANY"], ["TEST-SKU"], ["RELEASED"], ["RECEIVING_STAGE"], ["TEST-A"]]);
            return { rows: [] };
        }
    };
    assert.deepEqual(await build(client, [{ account_name: order.account_name, sku: "TEST-SKU" }], ["TEST-A"]), new Map());
});
