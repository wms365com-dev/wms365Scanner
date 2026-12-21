"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

const desktop = fs.readFileSync(__dirname + "/index.html", "utf8");
const server = fs.readFileSync(__dirname + "/server.js", "utf8");

function section(source, from, to) {
    const start = source.indexOf(from);
    const end = source.indexOf(to, start + from.length);
    assert.ok(start >= 0 && end > start);
    return source.slice(start, end);
}

function fixture({ selected = true, reject = false, openId = "17", switchDuringRead = false, status = "DRAFT" } = {}) {
    const request = [];
    const messages = [];
    const input = { files: selected ? [{ name: "TEST-Paperwork.pdf" }] : [], value: "selected" };
    const list = { innerHTML: "previous" };
    const picker = {
        isConnected: true,
        dataset: { paperworkStatus: status },
        querySelector: (selector) => selector.endsWith("input]") ? input : { value: "SHIPMENT_PACKING_SLIP" }
    };
    const button = {
        dataset: { uploadWarehouseInboundPaperwork: "17" },
        closest: () => picker
    };
    const context = vm.createContext({
        portalInboundRecords: [{ id: 17, status: "DRAFT", notes: "Keep this", documents: [] }, { id: 18, documents: [] }],
        ui: {
            warehouseInboundWorkflowPanel: { dataset: { receivingInboundId: "17" }, querySelector: () => list },
            warehouseInboundMessage: {},
        },
        editingWarehouseInboundId: openId,
        showMessage: (_el, message, tone) => messages.push([message, tone]),
        readPortalShippingDocuments: async () => {
            if (switchDuringRead) picker.isConnected = false;
            return [{ fileName: input.files[0].name, fileType: "application/pdf", dataUrl: "data:application/pdf;base64,VFNFVA==" }];
        },
        renderWarehouseDocumentActions: (docs) => docs[0]?.fileName || "",
        sanitizePortalInboundRecord: (value) => value,
        runActionWithFeedback: async (_settings, action) => action(),
        requestJson: async (url, data) => {
            request.push({ url, method: data.method, payload: JSON.parse(data.body) });
            if (reject) throw new Error("Rejected");
            return { inbound: { id: 17, documents: [{ id: 1, fileName: "TEST-Paperwork.pdf" }] } };
        }
    });
    vm.runInContext(section(desktop, "async function uploadWarehouseInboundPaperwork", "async function createMobileQuickInbound"), context);
    return { invoke: () => context.uploadWarehouseInboundPaperwork(button), request, messages, input, list, context };
}

test("active warehouse POs expose categorized paperwork without removing Submit PO", () => {
    const workflow = section(desktop, "function renderWarehouseInboundWorkflow", "function collectWarehouseInboundReceivingPayload");
    const panel = { dataset: {}, classList: { add() {}, remove() {} }, innerHTML: "" };
    const identity = (value) => value;
    const context = vm.createContext({
        ui: { warehouseInboundWorkflowPanel: panel },
        inboundStatusPillClass: identity, getInboundReceivingStageLocation: () => "",
        getInboundDirectPutawayBins: () => [], renderWarehouseDocumentActions: () => "",
        inboundStatusDisplayLabel: identity, attr: identity, esc: identity
    });
    vm.runInContext(workflow, context);
    for (const status of ["DRAFT", "SUBMITTED", "ARRIVED", "RECEIVED", "RECEIVED_PENDING_PUTAWAY", "PARTIALLY_PUTAWAY", "PUTAWAY_COMPLETE"]) {
        context.renderWarehouseInboundWorkflow({ id: 17, status, lines: [] });
        assert.ok(panel.innerHTML.includes(`data-paperwork-status="${status}"`), status);
    }
    for (const status of ["CANCELLED", "UNKNOWN"]) {
        context.renderWarehouseInboundWorkflow({ id: 17, status, lines: [] });
        assert.ok(!panel.innerHTML.includes("data-warehouse-inbound-paperwork"), status);
    }
    assert.match(workflow, /value="SHIPMENT_PACKING_SLIP"/);
    assert.match(workflow, /value="SHIPMENT_BOL"/);
    assert.match(workflow, /data-next-status="SUBMITTED">Submit PO/);
    assert.match(desktop, /warehouseInboundWorkflowPanel\?\.addEventListener\("click", onPortalInboundsListClick\)/);
});

test("paperwork pins the open PO's status and refreshes documents without replacing the unsaved form", async () => {
    const f = fixture({ status: "RECEIVED" });
    await f.invoke();
    assert.deepEqual(f.request.map(({ url, method }) => [url, method]), [["/api/admin/portal-inbounds/17/documents", "POST"]]);
    const [sent] = f.request;
    assert.equal(sent.payload.paperworkExpectedStatus, "RECEIVED");
    assert.equal(sent.payload.documents[0].documentCategory, "SHIPMENT_PACKING_SLIP");
    assert.equal(f.list.innerHTML, "TEST-Paperwork.pdf");
    assert.equal(f.input.value, "");
    assert.equal(f.context.portalInboundRecords[0].notes, "Keep this");
    assert.equal(f.context.portalInboundRecords[1].documents.length, 0);
});

test("no selection, another draft, and navigation during file reading do not upload", async () => {
    for (const settings of [{ selected: false }, { openId: "18" }, { switchDuringRead: true }, { status: "" }]) {
        const f = fixture(settings);
        await f.invoke();
        assert.equal(f.request.length, 0);
        assert.equal(f.list.innerHTML, "previous");
    }
});

test("a failed upload leaves the picker's selection and visible document list intact", async () => {
    const f = fixture({ reject: true });
    await assert.rejects(f.invoke(), /Rejected/);
    assert.equal(f.input.value, "selected");
    assert.equal(f.list.innerHTML, "previous");
    assert.equal(f.context.portalInboundRecords[0].documents.length, 0);
    assert.match(desktop, /if \(paperworkButton\.isConnected\) showMessage\(ui\.warehouseInboundMessage, error\.message, "error"\)/);
});

test("warehouse upload and download retain server tenant, role and warehouse scope", () => {
    const upload = section(server, 'app.post("/api/admin/portal-inbounds/:id/documents"', 'app.post("/api/admin/portal-orders/:id/reopen"');
    const download = section(server, 'app.get("/api/admin/portal-inbound-documents/:id"', 'app.get("/api/portal/inbound-documents/:id"');
    assert.match(upload, /requireMobileWorkerAction\(\)/);
    assert.match(upload, /assertAppUserCompanyAccess[\s\S]+assertAppUserFulfillmentLocationAccess[\s\S]+assertCompanyFeatureEnabled[\s\S]+savePortalInboundDocumentsForAccount/);
    assert.match(download, /assertAppUserCompanyAccess[\s\S]+assertAppUserFulfillmentLocationAccess[\s\S]+sendSafeUploadedDocument/);
});

test("desktop paperwork locks the scoped PO and checks types before insertion; mobile path and submit gate stay intact", () => {
    const upload = section(server, "async function savePortalInboundDocumentsForAccount", "async function savePortalInboundDocuments(");
    assert.match(upload, /draftPaperworkOnly = false/);
    assert.match(upload, /if \(warehousePaperwork\)[\s\S]+id = \$1 and account_name = \$2 for update[\s\S]+draftPaperworkOnly && locked\.status !== "DRAFT"[\s\S]+locked\.status !== paperworkExpectedStatus/);
    assert.match(upload, /warehousePaperwork\s*\?\s*readPortalInboundReceivingDocuments\(rawPayload\)\s*:\s*sanitizePortalOrderDocumentsInput[\s\S]+insertPortalInboundDocuments/);
    assert.match(server, /if \(!current\.documents\?\.some\([\s\S]{1,400}Attach at least one BOL or packing slip before submitting this inbound/);
    assert.match(desktop, /async function uploadMobileInboundDocuments[\s\S]{1,500}JSON\.stringify\(\{ documents \}\)/);
});

test("warehouse paperwork rejects cancelled, stale and invalid categories without inserting anything", async () => {
    const upload = section(server, "async function savePortalInboundDocumentsForAccount", "async function savePortalInboundDocuments(");
    const readDocuments = section(server, "function readPortalInboundReceivingDocuments", "async function savePortalInbound(");
    const inbound = { id: 17, accountName: "TEST-ACCOUNT", status: "SUBMITTED", inboundCode: "TEST-PO" };
    const inserts = [];
    const context = vm.createContext({
        PORTAL_INBOUND_STATUS_VALUES: ["DRAFT", "SUBMITTED", "RECEIVED", "CANCELLED"],
        PORTAL_ORDER_DOCUMENT_CATEGORIES: { SHIPMENT_BOL: "SHIPMENT_BOL", SHIPMENT_PACKING_SLIP: "SHIPMENT_PACKING_SLIP" },
        normalizeText: (value) => value,
        httpError: (statusCode, message) => Object.assign(new Error(message), { statusCode }),
        getPortalInboundById: async () => inbound,
        sanitizePortalOrderDocumentsInput: (value) => value,
        formatCount: String,
        insertPortalInboundDocuments: async (_client, _id, documents) => inserts.push(...documents),
        insertActivity: async () => {}
    });
    vm.runInContext(readDocuments + "\n" + upload, context);
    const client = { query: async () => ({ rows: [{ status: inbound.status }] }) };
    const save = (status, documentCategory) => context.savePortalInboundDocumentsForAccount(
        client, inbound.accountName, inbound.id, { documents: [{ documentCategory }] }, { paperworkExpectedStatus: status }
    );
    await assert.rejects(save("CANCELLED", "SHIPMENT_BOL"), { statusCode: 400 });
    await assert.rejects(save("DRAFT", "SHIPMENT_BOL"), { statusCode: 409 });
    await assert.rejects(save("SUBMITTED", "GENERAL"), { statusCode: 400 });
    assert.deepEqual(inserts, []);
    await save("SUBMITTED", "SHIPMENT_BOL");
    inbound.status = "RECEIVED";
    await save("RECEIVED", "SHIPMENT_PACKING_SLIP");
    assert.deepEqual(inserts.map((document) => document.documentCategory), ["SHIPMENT_BOL", "SHIPMENT_PACKING_SLIP"]);
});
