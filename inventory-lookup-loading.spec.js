const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { createContext, runInContext } = require("node:vm");

const source = readFileSync(require.resolve("./index.html"), "utf8");
const start = source.indexOf("async function performSingleSearch(");
const end = source.indexOf("function renderAll(", start);
assert.ok(start >= 0 && end > start);

function fixture() {
    const pending = [];
    const view = { text: "OLD STOCK", banner: "Found 1 matching line." };
    let inventory = [{ sku: "OLD", account: "TEST", warehouse: "AUTHORIZED" }];
    const context = createContext({
        inventorySearchRequest: 0,
        searchMode: "sku",
        currentSearchView: { kind: "single", query: "OLD" },
        lastSingleSearch: { matches: inventory },
        lastMultiSearch: { groups: [{ term: "OLD" }] },
        ui: { searchAccount: { value: "TEST" }, searchMessage: {} },
        norm: (value) => String(value || "").trim().toUpperCase(),
        getScopedCompanyValue: String,
        esc: String,
        num: String,
        syncServerState: (_, { shouldApply = () => true } = {}) => new Promise((resolve, reject) => {
            pending.push({
                accept(rows) { if (shouldApply()) inventory = rows; resolve(); },
                reject
            });
        }),
        getScopedInventory: (account) => inventory.filter((line) => line.account === account && line.warehouse === "AUTHORIZED"),
        setSearchResultsMarkup: (markup) => { view.text = markup; },
        showMessage: (_, text) => { view.banner = text; },
        renderSingleSearch: (_, _mode, matches) => { view.text = matches.map((line) => line.sku).join(" "); },
        renderMultiSearch: (groups) => { view.text = groups.flatMap((group) => group.matches.map((line) => line.sku)).join(" "); },
        summarizeTrackedTotals: () => ({}),
        lineAvailableQuantity: () => 0
    });
    runInContext(source.slice(start, end), context);
    return { pending, view, context, lookup: context.performSingleSearch, multi: context.performMultiSearch, getInventory: () => inventory };
}

const item = (sku, account = "TEST", warehouse = "AUTHORIZED") => ({ sku, account, warehouse });

test("starting a search immediately clears the previous banner, rows and printable results", async () => {
    const f = fixture();
    const work = f.lookup("NEW");
    assert.match(f.view.text, /Searching inventory/);
    assert.equal(f.view.banner, "Searching inventory...");
    assert.equal(f.context.currentSearchView, null);
    assert.equal(f.context.lastSingleSearch, null);
    assert.equal(f.context.lastMultiSearch, null);
    f.pending[0].accept([item("NEW"), item("NEW-FORBIDDEN-TENANT", "OTHER"), item("NEW-FORBIDDEN-WAREHOUSE", "TEST", "OTHER")]);
    await work;
    assert.equal(f.view.text, "NEW");
    assert.equal(f.view.banner, "Found 1 matching line.");
    assert.equal(f.context.currentSearchView.query, "NEW");
});

test("multi-search supersedes a single search without allowing its old snapshot or count through", async () => {
    const f = fixture();
    const old = f.lookup("FIRST");
    const latest = f.multi("LATEST,SECOND");
    assert.match(f.view.text, /Searching inventory/);
    f.pending[1].accept([item("LATEST"), item("SECOND", "OTHER")]);
    await latest;
    f.pending[0].accept([item("FIRST")]);
    await old;
    assert.equal(f.view.text, "LATEST");
    assert.equal(f.view.banner, "Found results for 1 of 2 requested items.");
    assert.deepEqual(f.getInventory(), [item("LATEST"), item("SECOND", "OTHER")]);
});

test("a current failure clears loading without reviving old rows or counts", async () => {
    const f = fixture();
    const work = f.multi("NEW");
    assert.match(f.view.text, /Searching inventory/);
    f.pending[0].reject(new Error("TEST inventory request failed."));
    await work;
    assert.doesNotMatch(f.view.text, /OLD STOCK|Searching inventory/);
    assert.equal(f.view.banner, "TEST inventory request failed.");
    assert.equal(f.context.lastSingleSearch, null);
    assert.equal(f.context.lastMultiSearch, null);
});

test("invalid input does not call the server or leave the cancelled search loading", async () => {
    const f = fixture();
    const old = f.lookup("FIRST");
    await f.multi("  ");
    assert.equal(f.pending.length, 1);
    assert.doesNotMatch(f.view.text, /OLD STOCK|Searching inventory/);
    f.pending[0].accept([item("FIRST")]);
    await old;
    assert.match(f.view.banner, /Enter at least one SKU/);
    assert.deepEqual(f.getInventory(), [item("OLD")]);
});

test("the inventory request predicate prevents stale server state without changing ordinary sync", async () => {
    const first = source.indexOf("async function syncServerState(");
    const last = source.indexOf("function isRecentTimestamp(", first);
    assert.ok(first >= 0 && last > first);
    const deferred = [];
    const applied = [];
    const runtime = createContext({
        requestJson: () => new Promise((resolve) => deferred.push(resolve)),
        applyServerState: (value) => applied.push(value),
        refreshShipmentEmailAlerts: async () => {}
    });
    runInContext(source.slice(first, last), runtime);
    let current = true;
    const previous = runtime.syncServerState(true, { shouldApply: () => current });
    current = false;
    const regular = runtime.syncServerState(true);
    deferred[1]("latest");
    deferred[0]("stale");
    await Promise.all([previous, regular]);
    assert.deepEqual(applied, ["latest"]);
});
