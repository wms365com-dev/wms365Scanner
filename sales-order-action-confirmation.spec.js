const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const desktop = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");

function functionBody(name, nextName) {
    const start = desktop.indexOf(`function ${name}`);
    const asyncStart = desktop.indexOf(`async function ${name}`);
    const actualStart = asyncStart >= 0 && (start < 0 || asyncStart < start) ? asyncStart : start;
    const end = desktop.indexOf(`function ${nextName}`, actualStart + 1);
    assert.notEqual(actualStart, -1, `${name} must exist`);
    assert.notEqual(end, -1, `${nextName} boundary must exist`);
    return desktop.slice(actualStart, end);
}

test("warehouse confirmation uses an accessible in-app modal with confirm, cancel, and Escape paths", () => {
    const confirmAction = functionBody("confirmWarehouseAction", "saveWarehouseSalesOrderDraft");
    assert.match(confirmAction, /role=\"dialog\" aria-modal=\"true\"/);
    assert.match(confirmAction, /data-action-confirm-accept/);
    assert.match(confirmAction, /data-action-confirm-cancel/);
    assert.match(confirmAction, /event\.key === "Escape"/);
    assert.match(confirmAction, /resolve\(confirmed\)/);
});

test("duplicate, cancel, and archive await the in-app confirmation before changing an order", () => {
    const duplicate = functionBody("duplicateWarehouseSalesOrder", "createWarehouseSalesOrderReturnInbound");
    const cancel = functionBody("deleteWarehouseSalesOrder", "archiveWarehouseSalesOrderDraft");
    const archive = functionBody("archiveWarehouseSalesOrderDraft", "getWarehouseInboundCompany");
    for (const action of [duplicate, cancel, archive]) {
        assert.match(action, /await confirmWarehouseAction/);
        assert.doesNotMatch(action, /window\.confirm/);
    }
    assert.match(duplicate, /confirmLabel: "Create Draft"/);
    assert.match(cancel, /confirmLabel: "Cancel Order"/);
    assert.match(archive, /confirmLabel: "Archive Draft"/);
});

test("shipment closeout awaits the visible quantity confirmation before submitting SHIPPED", () => {
    const review = functionBody("confirmPortalShipmentCloseoutReview", "updatePortalShipmentMethodPanel");
    assert.match(review, /confirmWarehouseAction/);
    assert.match(review, /Confirm and Mark Shipped/);
    assert.doesNotMatch(review, /window\.confirm/);
    assert.match(desktop, /packingSlipQuantityConfirmed = await confirmPortalShipmentCloseoutReview/);
});

function loadAction(name, nextName, context) {
    const start = desktop.indexOf(`async function ${name}`);
    const end = desktop.indexOf(`\n        ${nextName}`, start);
    assert.ok(start >= 0 && end > start);
    return vm.runInNewContext(`(${desktop.slice(start, end).trim()})`, context);
}

test("Reopen to Draft asks for confirmation, does not write on dismissal, and pins the confirmed order", async () => {
    const posts = [];
    const context = {
        editingWarehouseOrderId: "15",
        ui: {},
        getPortalOrderById: (id) => ({ id, status: "RELEASED" }),
        resolveActionButton: () => null,
        showMessage() {},
        refreshPortalOrdersList: async () => {},
        sanitizePortalOrderRecord: (order) => order,
        runActionWithFeedback: async (_, action) => action(),
        requestJson: async (url) => { posts.push(url); return { order: { id: "15", status: "DRAFT" } }; }
    };
    const reopen = loadAction("reopenWarehouseSalesOrder", "async function duplicateWarehouseSalesOrder", context);
    context.confirmWarehouseAction = async ({ confirmLabel }) => {
        assert.equal(confirmLabel, "Reopen to Draft");
        return false;
    };
    assert.equal(await reopen(), null);
    assert.deepEqual(posts, []);
    context.confirmWarehouseAction = async () => {
        context.editingWarehouseOrderId = "99";
        return true;
    };
    assert.equal((await reopen()).order.status, "DRAFT");
    assert.deepEqual(posts, ["/api/admin/portal-orders/15/reopen"]);
});

test("Cancel PO confirms submitted and checked-in purchases, but does not write on dismissal or after receiving", async () => {
    const calls = [];
    let status = "SUBMITTED";
    let accept = false;
    const context = {
        editingWarehouseInboundId: "42",
        ui: {},
        getPortalInboundRecordById: (id) => ({ id, status, inboundCode: "TEST-PO" }),
        inboundStatusDisplayLabel: (value) => value,
        resolveActionButton: () => null,
        showPurchaseOrderList() {},
        showMessage() {},
        confirmWarehouseInboundCancellation: async (label) => {
            assert.equal(label, "TEST-PO");
            return accept;
        },
        updatePortalInboundStatus: async (id, next) => { calls.push([id, next]); return {}; }
    };
    const cancel = loadAction("cancelCurrentWarehouseInbound", "function confirmWarehouseInboundCancellation", context);
    assert.equal(await cancel(), null);
    assert.deepEqual(calls, []);
    accept = true;
    await cancel();
    status = "ARRIVED";
    await cancel();
    status = "RECEIVED_PENDING_PUTAWAY";
    await cancel();
    assert.deepEqual(calls, [["42", "CANCELLED"], ["42", "CANCELLED"]]);
});
