"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const portal = readFileSync(join(__dirname, "portal.html"), "utf8");
const server = readFileSync(join(__dirname, "server.js"), "utf8");
const saveSource = portal.slice(portal.indexOf("async function collectInboundReceivingDocuments("), portal.indexOf("async function submitInbound("));

function draftFixture({ id = "", category = "SHIPMENT_PACKING_SLIP", files = ["TEST-packing-slip.pdf"], reject = false } = {}) {
    const calls = [];
    const inbound = { id: id || "42", inboundCode: "TEST-INB", status: "DRAFT" };
    const portalState = { editingInboundId: id || null, activeFulfillmentLocationId: "1", inboundDraftDocumentFiles: files, inbounds: [] };
    const ui = { inboundDocumentType: { value: category } };
    const cx = {
        portalState, ui, resolveActionButton: () => null,
        runActionWithFeedback: (_options, handler) => handler(),
        collectInboundForm: () => ({ referenceNumber: "TEST-PO", lines: [{sku:"TEST-SKU",quantity:2}] }),
        readOrderDocumentFiles: async list => list.map(fileName => ({fileName,fileType:"application/pdf",dataUrl:"data:application/pdf;base64,TEST"})),
        requestJson: async (route, options) => {
            calls.push({ route, method: options.method, body: JSON.parse(options.body) });
            if (reject) throw Error("Could not save");
            return { inbound };
        },
        sanitizeInbound: x => x, renderInbounds: () => {},
        resetInboundForm: () => { portalState.inboundDraftDocumentFiles = []; },
        setView: () => {}, fail: (_message, text) => calls.push({ failure: text }),
        setMessage: (text, tone) => calls.push({ text, tone })
    };
    const save = new Function(...Object.keys(cx), `${saveSource}; return saveInboundDraft;`)(...Object.values(cx));
    return { save, calls, portalState };
}

test("Save Draft and Save Changes include categorized packing slips in the same inbound request", async () => {
    for (const id of ["", "42"]) {
        const f = draftFixture({ id });
        await f.save();
        const requests=f.calls.filter(x => x.route);
        assert.equal(requests.length,1);
        assert.equal(requests[0].route,"/api/portal/inbounds"+(id ? "/"+id : ""));
        assert.equal(requests[0].method,id ? "PUT" : "POST");
        assert.equal(requests[0].body.status,"DRAFT");
        assert.equal(requests[0].body.documents[0].documentCategory,"SHIPMENT_PACKING_SLIP");
        assert.equal(requests[0].body.documents[0].fileName,"TEST-packing-slip.pdf");
        assert.equal(f.portalState.inboundDraftDocumentFiles.length,0);
    }
});

test("an uncategorized attachment or failed draft write leaves the pending files available for retry", async () => {
    const missing = draftFixture({ category: "" });
    await missing.save();
    assert.equal(missing.calls.filter(x => x.route).length,0);
    assert.match(missing.calls[0].failure,/BOL or packing slip/);
    assert.equal(missing.portalState.inboundDraftDocumentFiles.length,1);
    const failed = draftFixture({ id:"42", reject:true });
    await failed.save();
    assert.equal(failed.calls.at(-1).tone,"error");
    assert.equal(failed.portalState.inboundDraftDocumentFiles.length,1);
});

test("draft metadata can still be saved without any attachment or selected category", async () => {
    const empty = draftFixture({ category:"", files:[] });
    await empty.save();
    assert.deepEqual(empty.calls[0].body.documents,[]);
    assert.equal(empty.calls.at(-1).tone,"success");
});

test("portal-only draft updates validate before writing and insert attachments inside the existing transaction", () => {
    const route = server.slice(server.indexOf('app.put("/api/portal/inbounds/:id"'), server.indexOf('app.post("/api/portal/inbounds/:id/status"'));
    const update = server.slice(server.indexOf("async function updatePortalInboundDraftForAccount"), server.indexOf("async function transitionPortalInboundCorrectionStatus"));
    assert.match(route,/withTransaction\(\(client\) => updatePortalInboundDraftForAccount[\s\S]*session\.access\.accountName[\s\S]*acceptReceivingDocuments: true/);
    assert.match(update,/acceptReceivingDocuments = false/);
    assert.match(update,/normalizeText\(current\.accountName\) !== normalizedAccount[\s\S]*readPortalInboundReceivingDocuments\(rawInbound\)[\s\S]*update portal_inbounds/);
    assert.match(update,/where id=\$1 and account_name=\$9 and status='DRAFT'/);
    assert.match(update,/insertPortalInboundDocuments\(client, inboundId, documents, activityActor\)[\s\S]*getPortalInboundById/);
    assert.match(server,/getPortalInboundById\(client, inboundId,\s*portalAccessId \? "\/api\/portal\/inbound-documents" : undefined\)/);
});
