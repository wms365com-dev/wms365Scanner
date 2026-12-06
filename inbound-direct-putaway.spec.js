const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const {
    databaseSchemaContractIsCurrent, applyPendingAdditiveMigrations, getCompanyReceivingStageLocationCode,
    assertCompanyReceivingStageLocation, sanitizePortalInboundReceivingInput
} = require("./server");

const ui = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const server = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");

test("receiving defaults and pickable options use the exact company and warehouse", () => {
    const start = ui.indexOf("function getInboundReceivingStageLocation(");
    const end = ui.indexOf("function normalizeInboundPalletSizeType(", start);
    assert.ok(start >= 0 && end > start);
    const norm = (value) => String(value ?? "").trim().toUpperCase();
    const assignment = { accountName: "TEST", fulfillmentLocationId: "1", defaultReceivingBin: "DOCK", defaultPickableBin: "Z-BULK" };
    const bin = { accountName: "TEST", fulfillmentLocationId: "1", locationType: "STORAGE", isPickable: true };
    const state = { masters: { companyFulfillmentLocations: [assignment], locations: [
        { ...bin, code: "A-BULK" }, { ...bin, code: "Z-BULK" },
        { ...bin, code: "FOREIGN", accountName: "OTHER" },
        { ...bin, code: "OTHER-WAREHOUSE", fulfillmentLocationId: "2" },
        { ...bin, code: "HOLD", isPickable: false }
    ] } };
    const helpers = vm.runInNewContext(ui.slice(start, end) + "({getInboundReceivingStageLocation,getInboundDirectPutawayBins})", { state, norm });
    assert.equal(helpers.getInboundReceivingStageLocation(assignment), "DOCK");
    assert.equal(helpers.getInboundDirectPutawayBins(assignment).join(","), "Z-BULK,A-BULK");
    assert.equal(helpers.getInboundReceivingStageLocation({ ...assignment, fulfillmentLocationId: "2", fulfillmentLocationCode: "WH2" }), "WH2-REC");
    assert.equal(helpers.getInboundReceivingStageLocation({ fulfillmentLocationId: "2", companyReceivingStageLocation: "WH2-OWN1510-REC" }), "WH2-OWN1510-REC");
    assert.equal(helpers.getInboundReceivingStageLocation({ fulfillmentLocationId: "2", assignedReceivingStageLocation: "WH2-DOCK", companyReceivingStageLocation: "WH2-OWN1510-REC" }), "WH2-DOCK");
});

test("receiving default is company and warehouse specific without overriding a typed bin", () => {
    const inbound = {
        receiving_owner_id: "1510", fulfillment_location_code: "TEST-WH",
        lines: [{ id: 14, sku: "TEST-SKU", quantity: 5 }]
    };
    inbound.companyReceivingStageLocation = getCompanyReceivingStageLocationCode(inbound);
    assert.equal(inbound.companyReceivingStageLocation, "TEST-WH-OWN1510-REC");
    assert.notEqual(getCompanyReceivingStageLocationCode({ ...inbound, receiving_owner_id: "1511" }), inbound.companyReceivingStageLocation);
    assert.equal(getCompanyReceivingStageLocationCode({ ...inbound, receiving_owner_id: "" }), "");
    assert.equal(sanitizePortalInboundReceivingInput({}, inbound)[0].receivedLocation, inbound.companyReceivingStageLocation);
    inbound.assignedReceivingStageLocation = "TEST-WH-ASSIGNED";
    assert.equal(sanitizePortalInboundReceivingInput({}, inbound)[0].receivedLocation, "TEST-WH-ASSIGNED");
    const actual = sanitizePortalInboundReceivingInput({
        receivingLocation: "TEST-WH-ASSIGNED", receivingLines: [{ id: 14, receivedQuantity: 3, receivedLocation: "TEST-WH-A01" }]
    }, inbound)[0];
    assert.equal(actual.receivedLocation, "TEST-WH-A01");
    assert.equal(actual.receivedQuantity, 3);
    assert.doesNotThrow(() => assertCompanyReceivingStageLocation(inbound, inbound.companyReceivingStageLocation));
    assert.throws(() => assertCompanyReceivingStageLocation(inbound, "TEST-WH-OWN1511-REC"), { statusCode: 409 });
    assert.throws(() => assertCompanyReceivingStageLocation(inbound, "OTHER-WH-OWN1510-REC"), { statusCode: 409 });
});

test("the company-filtered inbound list carries the same receiving defaults as detail, but portal responses do not expose them", () => {
    for (const name of ["getPortalInboundById", "getAdminPortalInbounds", "getPortalInboundsForAccount"]) {
        const start = server.indexOf(`async function ${name}(`);
        const end = server.indexOf("\n    );", start);
        assert.ok(start >= 0 && end > start);
        const query = server.slice(start, end);
        assert.match(query, /oa\.id as receiving_owner_id,\s*cfl\.default_receiving_bin/);
        assert.match(query, /cfl\.account_name = i\.account_name and cfl\.fulfillment_location_id = i\.fulfillment_location_id/);
    }
    assert.match(server, /downloadPathPrefix === "\/api\/admin\/portal-inbound-documents"[\s\S]*?assignedReceivingStageLocation: row\.default_receiving_bin/);
});

test("posting direct putaway requires explicit confirmation and a locked compatible storage bin", () => {
    assert.match(ui, /receivingLocation: directBin, confirmDirectPutaway: true/);
    assert.match(server, /details\?\.confirmDirectPutaway === true/);
    assert.match(server, /confirmDirectPutaway \? "PUTAWAY_COMPLETE" : "RECEIVED_PENDING_PUTAWAY"/);
    assert.match(server, /where code = \$1 and account_name = \$2 and fulfillment_location_id = \$3\s+and is_pickable = true and location_type = 'STORAGE'\s+for update/);
});

test("receiving checks the actual allocation bins, not an unused shared fallback", async () => {
    const start = server.indexOf('    if (nextStatus === "RECEIVED") {', server.indexOf('let storedStatus = nextStatus;'));
    const prepare = 'await ensureReceivingDestinationLocation(client, line.receivedLocation);';
    const end = server.indexOf(prepare, start) + prepare.length;
    assert.ok(start >= 0 && end > start);
    const checked = [];
    const prepared = [];
    const receive = vm.runInNewContext(`(async () => {
        const nextStatus = "RECEIVED", details = { receivingLocation: "SHARED-REC" };
        const currentInbound = { accountName: "TEST" }, inboundId = 1;
        let storedStatus;
        ${server.slice(start, end)}
        }
        }
    })`, {
        client: { query: async () => {} },
        assertCompanyReceivingStageLocation,
        sanitizePortalInboundReceivingInput: () => [{ receivedLocation: destination }],
        assertWarehouseLocationIsolation: async (_client, { location }) => {
            checked.push(location);
            if (location === "SHARED-REC") throw new Error("Bin belongs to another company");
        },
        ensureReceivingDestinationLocation: async (_client, location) => prepared.push(location)
    });
    let destination = "TEST-BULK";
    await receive();
    assert.deepEqual(checked, ["TEST-BULK"]);
    assert.deepEqual(prepared, ["TEST-BULK"]);
    destination = "SHARED-REC";
    await assert.rejects(receive(), /another company/);
    assert.deepEqual(prepared, ["TEST-BULK"]);
});

test("warehouse receiving draft persists the selected bin without posting inventory", async () => {
    const start = server.indexOf("async function saveWarehouseReceivingDraft(");
    const end = server.indexOf("async function updateWarehousePortalInbound(", start);
    const save = vm.runInNewContext(server.slice(start, end) + "saveWarehouseReceivingDraft", {
        normalizeText: String,
        toPositiveInt: Number,
        assertCompanyReceivingStageLocation,
        assertAppUserFulfillmentLocationAccess: async () => {},
        assertWarehouseLocationIsolation: async () => {},
        sanitizePortalInboundReceivingInput: (draft) => draft.receivingLines,
        getPortalInboundById: async () => ({ status: "ARRIVED" }),
        httpError: (_status, message) => new Error(message)
    });
    const writes = [];
    let conflict = false;
    const client = { query: async (sql, params) => {
        if (sql.includes("union all")) return { rowCount: conflict ? 1 : 0 };
        if (sql.startsWith("update")) writes.push([sql, JSON.parse(params[1])]);
        return { rowCount: 1 };
    } };
    const inbound = { accountName: "TEST", fulfillmentLocationId: 1 };
    const draft = { directBin: "TEST-BULK", receivingLines: [{ id: 1, receivedLocation: "TEST-BULK", receivedQuantity: 3 }] };
    assert.equal((await save(client, 1, "TEST", inbound, draft)).status, "ARRIVED");
    assert.match(writes[0][0], /^update portal_inbounds set receiving_draft/);
    assert.deepEqual(writes[0][1], draft);
    conflict = true;
    await assert.rejects(save(client, 1, "TEST", inbound, draft), /another company/);
    assert.equal(writes.length, 1);
    assert.match(ui, /bin === inbound\.receivingDraft\?\.directBin \? "selected"/);
});

test("inbound status checks assigned company and warehouse on the locked PO before any transition", async () => {
    const start = server.indexOf('app.post("/api/admin/portal-inbounds/:id/status"');
    const end = server.indexOf("\n});", start);
    assert.ok(start >= 0 && end > start);
    const actor = { id: 8 };
    const error = (statusCode, message) => Object.assign(new Error(message), { statusCode });
    const trace = [];
    let warehouseId = 3;
    let company = "TEST";
    let handler;
    const client = { query: async (sql, params) => {
        assert.match(sql, /select status, account_name, fulfillment_location_id from portal_inbounds.*for update/i);
        assert.equal(params[0], 4);
        trace.push("locked");
        return { rows: [{ status: "ARRIVED", account_name: company, fulfillment_location_id: warehouseId }] };
    } };
    vm.runInNewContext(server.slice(start, end + "\n});".length), {
        app: { post: (_path, _permission, route) => { handler = route; } },
        requireMobileWorkerAction: () => {},
        toPositiveInt: Number,
        normalizePortalInboundStatus: String,
        withTransaction: (fn) => fn(client),
        httpError: error,
        assertAppUserCompanyAccess: async (tx, user, account) => {
            assert.equal(tx, client);
            assert.equal(user, actor);
            trace.push("company");
            if (account !== "TEST") throw error(403, "Wrong company");
        },
        assertAppUserFulfillmentLocationAccess: async (tx, user, id) => {
            assert.equal(tx, client);
            assert.equal(user, actor);
            trace.push("warehouse");
            if (id !== 3) throw error(403, "Wrong warehouse");
        },
        assertAssignedMobileTaskForWorker: async () => trace.push("task"),
        taskTypesForPortalInboundStatus: () => [],
        RBAC_PERMISSIONS: { INBOUND_STATUS_UPDATE: "inbound_status_update" },
        updateAdminPortalInboundStatus: async () => {
            trace.push("transition");
            return { status: "CANCELLED" };
        }
    });
    const request = { params: { id: "4" }, body: { status: "CANCELLED" }, appUser: actor };
    const call = () => new Promise((resolve, reject) => handler(request, { json: resolve }, reject));
    assert.equal((await call()).inbound.status, "CANCELLED");
    assert.deepEqual(trace.splice(0), ["locked", "company", "warehouse", "task", "transition"]);
    warehouseId = 9;
    await assert.rejects(call(), { statusCode: 403, message: "Wrong warehouse" });
    assert.deepEqual(trace.splice(0), ["locked", "company", "warehouse"]);
    company = "TEST-UNASSIGNED";
    await assert.rejects(call(), { statusCode: 403, message: "Wrong company" });
    assert.deepEqual(trace, ["locked", "company"]);
});

test("rolling upgrade adds receiving defaults before an existing schema is ready", async () => {
    const binFields = new Set(["default_receiving_bin", "default_pickable_bin"]);
    const installed = new Set();
    const statuses = ["DRAFT", "SUBMITTED", "ARRIVED", "RECEIVED", "RECEIVED_PENDING_PUTAWAY",
        "PARTIALLY_PUTAWAY", "PUTAWAY_COMPLETE", "CANCELLED"];
    const db = {
        async query(sql, params) {
            if (sql.startsWith("select to_regclass")) return { rows: [{ ready: true }] };
            if (sql.includes("join pg_attribute")) return { rows: [{ name: "company_fulfillment_locations", column_name: "id" }] };
            if (sql.includes("from wms365_schema_versions")) return { rows: [{ current: false }] };
            if (sql.includes("from pg_constraint")) {
                return { rows: [{
                    conname: "portal_inbounds_status_check",
                    convalidated: true,
                    definition: `(status = ANY (ARRAY[${statuses.map((status) => `'${status}'::text`).join(", ")}]))`
                }] };
            }
            if (sql.startsWith("with required_tables")) {
                if (!params[0].includes("company_fulfillment_locations")) {
                    return { rows: [{ tables_ready: true, columns_ready: true }] };
                }
                const required = JSON.parse(params[1]).filter(([table, column]) =>
                    table === "company_fulfillment_locations" && binFields.has(column)
                );
                assert.equal(required.length, 2);
                return { rows: [{ tables_ready: true, columns_ready: required.every(([, column]) => installed.has(column)) }] };
            }
            if (sql.startsWith("alter table company_fulfillment_locations")) {
                for (const field of binFields) if (sql.includes("add column if not exists " + field)) installed.add(field);
            }
            return { rows: [] };
        }
    };
    assert.equal(await databaseSchemaContractIsCurrent(db), false);
    assert.equal(await applyPendingAdditiveMigrations(db), true);
    assert.equal(await databaseSchemaContractIsCurrent(db), true);
});
