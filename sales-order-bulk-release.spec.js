const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const server = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");
const desktop = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const start = server.indexOf("function normalizeBulkSalesOrderRelease(");
const end = server.indexOf("async function releasePortalOrder(client", start);
const httpError = (statusCode, message) => Object.assign(new Error(message), { statusCode });
const fixture = (overrides = {}, invalidAllocations = []) => {
    const state = { commits: [], rollbacks: [], locks: [], beforeWriteChecks: 0 };
    const defaultRows = [
        { id: 1, order_code: "TEST-S1" },
        { id: 2, order_code: "TEST-S2" },
        { id: 3, order_code: "TEST-S3" },
        { id: 4, order_code: "TEST-S4" }
    ];
    const context = {
        pool: { query: async (_sql, values) => {
            const [ids, owner, warehouse] = values;
            assert.equal(owner, "TEST OWNER");
            assert.equal(warehouse, 7);
            const rows = defaultRows.filter((row) => ids.includes(row.id));
            return { rows, rowCount: rows.length };
        } },
        httpError,
        normalizeText: (value) => String(value).trim().toUpperCase(),
        makePortalOrderCode: (id) => "TEST-" + id,
        toPositiveInt: Number,
        COMPANY_FEATURE_KEYS: { ORDER_ENTRY: "ORDER_ENTRY" },
        assertAppUserCustomerWarehouseAccess: async (_client, _user, scope) => {
            assert.equal(scope.accountName, "TEST OWNER");
            state.beforeWriteChecks += 1;
        },
        assertCompanyFeatureEnabled: async () => {},
        getPortalOrderById: async () => ({ lines: [{ quantity: 2 }] }),
        assertPortalShipToAddressCanRelease: () => {},
        withTransaction: async (work) => {
            let current;
            const client = {
                query: async (sql, params) => {
                    if (/for update/i.test(sql)) {
                        [current] = params;
                        state.locks.push(current);
                        return { rows: [{ status: current === 3 ? "RELEASED" : "DRAFT" }] };
                    }
                    if (/sum\(a.allocated_quantity\)/.test(sql)) {
                        assert.match(sql, /warehouse_shipments[\s\S]*fulfillment_location_id is distinct from/);
                        return { rowCount: invalidAllocations.includes(current) ? 1 : 0 };
                    }
                    assert.fail("Unexpected database query");
                }
            };
            try {
                await work(client);
                state.commits.push(current);
            } catch (error) {
                state.rollbacks.push(current);
                throw error;
            }
        },
        releasePortalOrderForAccount: async (_client, account, id, options) => {
            assert.equal(account, "TEST OWNER");
            assert.equal(options.physicalWarehouseId, 7);
            assert.equal(options.rushExempt, true);
            assert.equal(options.rushApproved, undefined);
            if (id === 2) throw httpError(409, "Only one case available in pickable stock.");
            return { status: "RELEASED", fulfillmentLocationId: "7" };
        },
        ...overrides
    };
    return { state, ...vm.runInNewContext(server.slice(start, end) + "\n({normalizeBulkSalesOrderRelease, releaseSelectedDraftSalesOrders})", context) };
};

test("bulk release bounds and deduplicates exact order IDs", () => {
    const { normalizeBulkSalesOrderRelease: normalize } = fixture();
    const scope = { accountName: "TEST OWNER", warehouseId: 7 };
    assert.deepEqual([...normalize({ ...scope, orderIds: [1, "1", 2] }).orderIds], [1, 2]);
    for (const ids of [[], [null], [true], ["1junk"], [0], [1.5], Array(101).fill(1)]) {
        assert.throws(() => normalize({ ...scope, orderIds: ids }), { statusCode: 400 });
    }
    assert.throws(() => normalize({ ...scope, warehouseId: "", orderIds: [1] }), { statusCode: 400 });
});

test("bulk release commits complete drafts and reports each stock or status skip", async () => {
    const { state, releaseSelectedDraftSalesOrders: release } = fixture();
    const result = await release({}, { accountName: "TEST OWNER", warehouseId: 7, orderIds: [1, 2, 3, 4] });
    assert.deepEqual(state.commits, [1, 4]);
    assert.deepEqual(state.rollbacks, [2, 3]);
    assert.equal(state.beforeWriteChecks, 3);
    assert.deepEqual(Array.from(result.released, (row) => row.orderCode), ["TEST-S1", "TEST-S4"]);
    assert.match(result.skipped[0].reason, /case available/);
    assert.match(result.skipped[1].reason, /no longer a draft/);
});

test("mixed company or warehouse selections fail before the first write", async () => {
    const { state, releaseSelectedDraftSalesOrders: release } = fixture();
    await assert.rejects(release({}, { accountName: "TEST OWNER", warehouseId: 7, orderIds: [1, 100] }), { statusCode: 403 });
    assert.deepEqual(state.locks, []);
});

test("a failed allocation or shipment-scope postcheck rolls back only that draft", async () => {
    const { state, releaseSelectedDraftSalesOrders: release } = fixture({}, [1]);
    const result = await release({}, { accountName: "TEST OWNER", warehouseId: 7, orderIds: [1, 4] });
    assert.deepEqual(state.commits, [4]);
    assert.deepEqual(state.rollbacks, [1]);
    assert.match(result.skipped[0].reason, /full physical allocation/);
});

test("an unexpected release error stops the batch without exposing its internal message", async () => {
    const { state, releaseSelectedDraftSalesOrders: release } = fixture({
        releasePortalOrderForAccount: async (_client, _account, id) => {
            if (id === 2) throw new Error("Internal database detail");
            return { status: "RELEASED", fulfillmentLocationId: "7" };
        }
    });
    const result = await release({}, { accountName: "TEST OWNER", warehouseId: 7, orderIds: [1, 2, 4] });
    assert.deepEqual(state.commits, [1]);
    assert.deepEqual(state.rollbacks, [2]);
    assert.match(result.skipped[0].reason, /could not be confirmed/);
    assert.match(result.skipped[1].reason, /Not attempted/);
    assert.doesNotMatch(JSON.stringify(result), /Internal database detail/);
});

test("the Sales Orders list keeps Bulk Release distinct from Batch Print and renders scoped, escaped results", () => {
    assert.match(desktop, /canSelectDraft[\s\S]*?data-bulk-release-draft-order[\s\S]*?data-batch-pick-ticket-order/);
    assert.match(desktop, /getBulkSalesOrderReleaseScope\(\)\?\.key !== scope\.key/);
    assert.match(desktop, /requestJson\("\/api\/admin\/portal-orders\/bulk-release"[\s\S]*?JSON.stringify\(\{ accountName: scope.accountName, warehouseId: scope.warehouseId, orderIds \}\)/);
    assert.match(desktop, /esc\(orderCode\).*esc\(reason\)/);
    assert.match(server, /physicalWarehouseId \? new Map\(\) : await getActiveTemporarySkuOversellPolicies/);
});
