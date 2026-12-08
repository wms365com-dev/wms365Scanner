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

function fixture({ selected = true, reject = false, openId = "17", switchDuringRead = false } = {}) {
    const request = [];
    const messages = [];
    const input = { files: selected ? [{ name: "TEST-Paperwork.pdf" }] : [], value: "selected" };
    const list = { innerHTML: "previous" };
    const picker = {
        isConnected: true,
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

test("saved warehouse drafts expose categorized paperwork without removing Submit PO", () => {
    const workflow = section(desktop, "function renderWarehouseInboundWorkflow", "function collectWarehouseInboundReceivingPayload");
    assert.match(workflow, /inbound\.status === "DRAFT" \? \x60\s*<div[^>]*data-warehouse-inbound-paperwork/);
    assert.match(workflow, /value="SHIPMENT_PACKING_SLIP"/);
    assert.match(workflow, /value="SHIPMENT_BOL"/);
    assert.match(workflow, /data-next-status="SUBMITTED">Submit PO/);
    assert.match(desktop, /warehouseInboundWorkflowPanel\?\.addEventListener\("click", onPortalInboundsListClick\)/);
});

test("paperwork posts only the open draft and refreshes documents without replacing the unsaved form", async () => {
    const f = fixture();
    await f.invoke();
    assert.deepEqual(f.request.map(({ url, method }) => [url, method]), [["/api/admin/portal-inbounds/17/documents", "POST"]]);
    const [sent] = f.request;
    assert.equal(sent.payload.draftPaperworkOnly, true);
    assert.equal(sent.payload.documents[0].documentCategory, "SHIPMENT_PACKING_SLIP");
    assert.equal(f.list.innerHTML, "TEST-Paperwork.pdf");
    assert.equal(f.input.value, "");
    assert.equal(f.context.portalInboundRecords[0].notes, "Keep this");
    assert.equal(f.context.portalInboundRecords[1].documents.length, 0);
});

test("no selection, another draft, and navigation during file reading do not upload", async () => {
    for (const settings of [{ selected: false }, { openId: "18" }, { switchDuringRead: true }]) {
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

test("desktop paperwork locks the scoped draft and checks types before insertion; mobile path and submit gate stay intact", () => {
    const upload = section(server, "async function savePortalInboundDocumentsForAccount", "async function savePortalInboundDocuments(");
    assert.match(upload, /draftPaperworkOnly = false/);
    assert.match(upload, /if \(draftPaperworkOnly\)[\s\S]+id = \$1 and account_name = \$2 for update[\s\S]+locked\.status !== "DRAFT"[\s\S]+httpError\(409/);
    assert.match(upload, /draftPaperworkOnly\s*\?\s*readPortalInboundReceivingDocuments\(rawPayload\)\s*:\s*sanitizePortalOrderDocumentsInput[\s\S]+insertPortalInboundDocuments/);
    assert.match(server, /if \(!current\.documents\?\.some\([\s\S]{1,400}Attach at least one BOL or packing slip before submitting this inbound/);
    assert.match(desktop, /async function uploadMobileInboundDocuments[\s\S]{1,500}JSON\.stringify\(\{ documents \}\)/);
});
