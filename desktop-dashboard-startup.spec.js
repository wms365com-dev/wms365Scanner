"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const source = readFileSync(join(__dirname, "index.html"), "utf8");
const startup = source.slice(source.indexOf("function loadDesktopWarehouseWorkload("), source.indexOf("function renderWarehouseDashboard("));

function defer() {
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    return { promise, resolve };
}

function fixture({ state, orders, inbounds }) {
    const dashboard = { dataset: {} };
    const retry = {};
    const lead = {};
    const ref = { company: "TEST", warehouse: "1", renders: 0 };
    const document = { getElementById: id => id === "warehouseDashboard" ? dashboard : retry };
    const load = new Function("document", "ui", "ref", "state", "orders", "inbounds", `
        let desktopWorkloadStartup = null, appSessionStateLoaded = false;
        const activeSection = "home";
        const getActiveCompany = () => ref.company;
        const getActiveWarehouseAssignment = () => ({ fulfillmentLocationId: ref.warehouse });
        const getPortalOrdersRequestStatus = () => "ALL";
        const syncServerState = async () => { await state(); appSessionStateLoaded = true; };
        const refreshPortalOrdersList = () => orders(ref.warehouse);
        const refreshPortalInboundsList = () => inbounds(ref.warehouse);
        const renderWarehouseDashboard = () => { ref.renders++; };
        ${startup}
        return loadDesktopWarehouseWorkload;
    `)(document, { warehouseDashboardLead: lead }, ref, state, orders, inbounds);
    return { dashboard, retry, lead, ref, load };
}

test("dashboard hides provisional counts and reads queues after the scoped state", async () => {
    const state = defer(), queues = defer(), calls = [];
    const f = fixture({
        state: async () => { await state.promise; f.ref.warehouse = "2"; },
        orders: wh => { calls.push(["orders", wh]); return queues.promise; },
        inbounds: wh => { calls.push(["inbounds", wh]); return queues.promise; }
    });
    const load = f.load();
    assert.equal(f.load(), load);
    assert.equal(f.dashboard.dataset.workloadStatus, "loading");
    assert.deepEqual(calls, []);
    state.resolve();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(calls, [["orders", "2"], ["inbounds", "2"]]);
    assert.equal(f.dashboard.dataset.workloadStatus, "loading");
    queues.resolve();
    await load;
    assert.equal(f.dashboard.dataset.workloadStatus, "ready");
    assert.equal(f.ref.renders, 1);
    assert.match(source, /class="warehouse-dashboard" id="warehouseDashboard" data-workload-status="loading"/);
    assert.match(source, /:not\(\[data-workload-status="ready"\]\) > :not\(\.dashboard-titlebar\) \{\s+visibility: hidden/);
});

test("scope changes replace initial queue reads before reporting ready", async () => {
    const queued = [defer(), defer()], calls = [];
    const work = wh => { calls.push(wh); return queued[Number(wh)-1].promise; };
    const f = fixture({ state: async () => {}, orders: work, inbounds: work });
    const load = f.load();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(calls, ["1", "1"]);
    f.ref.warehouse = "2";
    queued[0].resolve();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(calls, ["1", "1", "2", "2"]);
    assert.equal(f.dashboard.dataset.workloadStatus, "loading");
    queued[1].resolve();
    await load;
    assert.equal(f.dashboard.dataset.workloadStatus, "ready");
});

test("startup failures show an error, and retry can reveal a real empty workload", async () => {
    let fail = true;
    const f = fixture({
        state: async () => {},
        orders: async () => { if (fail) throw Error("unavailable"); return []; },
        inbounds: async () => []
    });
    await f.load();
    assert.equal(f.dashboard.dataset.workloadStatus, "error");
    assert.equal(f.retry.hidden, false);
    assert.match(f.lead.textContent, /could not load/);
    assert.equal(f.ref.renders, 0);
    fail = false;
    await f.load();
    assert.equal(f.dashboard.dataset.workloadStatus, "ready");
    assert.equal(f.retry.hidden, true);
    assert.equal(f.ref.renders, 1);
});
