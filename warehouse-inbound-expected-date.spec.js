const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

const server = fs.readFileSync(require.resolve("./server"), "utf8");
const start = server.indexOf("async function saveWarehousePortalInbound(");
const end = server.indexOf("async function saveWarehouseReceivingDraft(", start);
assert.ok(start >= 0 && end > start);

function fixture({ scoped = true } = {}) {
    const calls = [];
    const save = vm.runInNewContext(server.slice(start,end) + "\nsaveWarehousePortalInbound", {
        upsertOwnerMaster: async () => {},
        resolvePortalFulfillmentLocation: async () => ({ fulfillmentLocationId: 7 }),
        assertAppUserFulfillmentLocationAccess: async (_client, _actor, warehouseId) => {
            assert.equal(warehouseId, 7);
            if (!scoped) throw Object.assign(new Error("Wrong warehouse"), {statusCode:403});
        },
        normalizePortalInboundStatus: (value) => value || "",
        normalizeDateInput: (value) => value || "",
        getTimeZoneDateKey: (_now, zone) => {
            assert.equal(zone, "America/New_York");
            return "2026-12-07";
        },
        PORTAL_INBOUND_FOLLOWUP_TIME_ZONE: "America/New_York",
        httpError: (statusCode, message) => Object.assign(new Error(message), { statusCode }),
        savePortalInboundForAccount: async (_client, _account, raw, options) => {
            calls.push({ raw, status:options.status, creatorEmail:options.creatorEmail });
            return { status:options.status };
        }
    });
    return { calls, run: input => save({}, "CODEX PORTAL SYSTEM TEST", input, { email:"test@example.invalid" }) };
}

test("past and same-day dates cannot create a submitted warehouse PO", async () => {
    for (const expectedDate of ["2026-12-06", "2026-12-07"]) {
        const f = fixture();
        await assert.rejects(f.run({ expectedDate }), {
            statusCode:400, message:"Choose tomorrow or a future arrival date before submitting."
        });
        assert.deepEqual(f.calls, []);
    }
});

test("missing or impossible dates are rejected before saving", async () => {
    for (const expectedDate of ["", "2027-02-30", "2027-13-01"]) {
        const f = fixture();
        await assert.rejects(f.run({ expectedDate }), {
            statusCode:400, message:"Enter a valid expected arrival date before submitting."
        });
        assert.deepEqual(f.calls, []);
    }
});

test("a future date submits with either explicit or default status without changing the creator", async () => {
    for (const input of [{ expectedDate:"2026-12-08" }, { expectedDate:"2026-12-09", status:"SUBMITTED" }]) {
        const f = fixture();
        assert.equal((await f.run(input)).status, "SUBMITTED");
        assert.deepEqual(f.calls, [{ raw:input, status:"SUBMITTED", creatorEmail:"test@example.invalid" }]);
    }
});

test("past dates remain editable as drafts without bypassing warehouse scope", async () => {
    const input = { status:"DRAFT", expectedDate:"2026-12-06" };
    const f = fixture();
    assert.equal((await f.run(input)).status, "DRAFT");
    assert.equal(f.calls.length, 1);
    const denied = fixture({ scoped:false });
    await assert.rejects(denied.run(input), { statusCode:403 });
    await assert.rejects(denied.run({ expectedDate:"2026-12-08" }), { statusCode:403 });
    assert.deepEqual(denied.calls, []);
});
