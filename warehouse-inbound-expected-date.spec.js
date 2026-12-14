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
        sanitizePortalOrderDocumentsInput: (documents) => documents,
        normalizeDateInput: (value) => value || "",
        getTimeZoneDateKey: (_now, zone) => {
            assert.equal(zone, "America/New_York");
            return "2026-12-07";
        },
        PORTAL_INBOUND_FOLLOWUP_TIME_ZONE: "America/New_York",
        httpError: (statusCode, message) => Object.assign(new Error(message), { statusCode }),
        savePortalInboundForAccount: async (_client, _account, raw, options) => {
            calls.push({ raw, status:options.status, creatorEmail:options.creatorEmail, ...(options.requiredDocuments.length ? { documents:options.requiredDocuments } : {}) });
            return { status:options.status };
        }
    });
    return { calls, run: (input, options) => save({}, "CODEX PORTAL SYSTEM TEST", input, { email:"test@example.invalid" }, options) };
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

test("only the server-selected dock path uses today's business date and persists paperwork", async () => {
    const documents = [{ fileName:"TEST.pdf" }];
    const f = fixture();
    const payload = { expectedDate:"2026-11-01", documents, dockIntake:true };
    await assert.rejects(f.run(payload), { statusCode:400, message:"Choose tomorrow or a future arrival date before submitting." });
    assert.deepEqual(f.calls, []);
    await assert.rejects(f.run({ ...payload, documents:[] }, { dockIntake:true }), { statusCode:400 });
    assert.deepEqual(f.calls, []);
    const denied = fixture({ scoped:false });
    await assert.rejects(denied.run(payload, { dockIntake:true }), { statusCode:403 });
    assert.deepEqual(denied.calls, []);
    assert.equal((await f.run({ ...payload, status:"DRAFT" }, { dockIntake:true })).status, "SUBMITTED");
    assert.equal(f.calls[0].raw.expectedDate, "2026-12-07");
    assert.deepEqual(f.calls[0].documents, documents);
});

test("quick dock is scoped, atomic, and uses the standard ARRIVED task and email workflow", () => {
    const routeStart = server.indexOf('app.post("/api/admin/portal-inbounds/quick-dock"');
    const routeEnd = server.indexOf('app.put("/api/admin/portal-inbounds/:id"',routeStart);
    assert.ok(routeStart >= 0 && routeEnd > routeStart);
    const route = server.slice(routeStart,routeEnd);
    assert.match(route,/requireMobileWorkerAction\(\)/);
    const stages = [
        route.indexOf("await withTransaction"),
        route.indexOf("await assertAppUserCompanyAccess"),
        route.indexOf("await assertCompanyFeatureEnabled"),
        route.indexOf("await saveWarehousePortalInbound"),
        route.indexOf("await assertAssignedMobileTaskForWorker"),
        route.indexOf("return updateAdminPortalInboundStatus"),
        route.indexOf("res.status(201)"),
        route.indexOf("queuePortalInboundArrivalEmail")
    ];
    assert(stages[0] >= 0 && stages.every((value,index) => index === 0 || value > stages[index - 1]));
    assert.match(route,/return updateAdminPortalInboundStatus\(client, created\.id, "ARRIVED"/);
    const page = fs.readFileSync(require.resolve("./index.html"), "utf8");
    const mobile = page.slice(page.indexOf("async function createMobileQuickInbound("),page.indexOf("async function receiveMobileInboundFromCard("));
    assert.match(mobile,/requestJson\("\/api\/admin\/portal-inbounds\/quick-dock"/);
    assert.match(mobile,/fulfillmentLocationId:\s*getActiveWarehouseAssignment/);
    assert.match(mobile,/documents,/);
    assert.doesNotMatch(mobile,/expectedDate:|uploadMobileInboundDocuments|\/status/);
    const { isPortalDocumentJsonRequest } = require("./portal-document-upload-limits");
    assert.equal(isPortalDocumentJsonRequest("POST","/api/admin/portal-inbounds/quick-dock"),true);
    assert.equal(isPortalDocumentJsonRequest("PUT","/api/admin/portal-inbounds/quick-dock"),false);
});
