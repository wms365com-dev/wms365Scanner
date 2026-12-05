const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { buildPortalOrderPackingSlipPdfAttachment } = require("./server");

const order = {
    orderCode: "TEST-PACKING-SLIP",
    accountName: "CODEX PORTAL SYSTEM TEST",
    status: "SHIPPED",
    fulfillmentLocationId: "1",
    fulfillmentLocationCode: "TEST-WH",
    lines: [{ id: "21", sku: "TEST-SHORT", quantity: 3, trackingLevel: "UNIT" }],
    shipmentLines: [{ orderLineId: "21", orderedQuantity: 3, shippedQuantity: 2 }]
};
const render = (overrides = {}, options) => buildPortalOrderPackingSlipPdfAttachment({ ...order, ...overrides }, options).content.toString("latin1");

test("short shipment prints requested, confirmed shipped and back ordered", () => {
    const pdf = render();
    assert.match(pdf, /REQUESTED\s+PICKED\/SHIPPED\s+BACK ORDERED/);
    assert.match(pdf, /TEST-SHORT\s+3(?:\s+units?)?\s+2(?:\s+units?)?\s+1(?:\s+units?)?\s/i);
    assert.match(pdf, /SHORT SHIPMENT - TEST-SHORT: shipped 2 of 3; 1 back ordered/);
});

test("zero is confirmed, but missing confirmation is not treated as full or short", () => {
    assert.match(render({ shipmentLines: [{ orderLineId: "21", shippedQuantity: 0 }] }), /shipped 0 of 3; 3 back ordered/);
    const missing = render({ shipmentLines: [{ orderLineId: "22", shippedQuantity: 2 }] });
    assert.match(missing, /TEST-SHORT\s+3(?:\s+units?)?\s+Unverified\s+Unverified/i);
    assert.doesNotMatch(missing, /SHORT SHIPMENT -/);
});

test("full and pre-shipment slips do not assert a shortage", () => {
    const full = render({ shipmentLines: [{ orderLineId: "21", shippedQuantity: 3 }] });
    assert.match(full, /TEST-SHORT\s+3(?:\s+units?)?\s+3(?:\s+units?)?\s+0(?:\s+units?)?\s/i);
    assert.doesNotMatch(full, /SHORT SHIPMENT -/);
    const pre = render({ status: "STAGED" });
    assert.match(pre, /TEST-SHORT\s+3(?:\s+units?)?\s+-\s+-\)/i);
    assert.doesNotMatch(pre, /SHORT SHIPMENT -/);
});

test("a split slip uses only the finalized confirmations of that warehouse", () => {
    const fulfillmentGroup = { location: { id: "7", code: "TEST-WH-7" }, lines: [{ ...order.lines[0], quantity: 2 }] };
    const warehouseShipments = [
        { status: "SHIPPED", warehouse: { id: "7" }, lines: [{ orderLineId: "21", orderedQuantity: 2, shippedQuantity: 1 }] },
        { status: "SHIPPED", warehouse: { id: "8" }, lines: [{ orderLineId: "21", orderedQuantity: 1, shippedQuantity: 1 }] }
    ];
    const options = { fulfillmentGroup, groupCount: 2 };
    const pdf = render({ warehouseShipments }, options);
    assert.match(pdf, /shipped 1 of 2; 1 back ordered/);
    assert.doesNotMatch(pdf, /shipped 2 of 3/);
    assert.match(render({ warehouseShipments: warehouseShipments.slice(1) }, options), /SHIPPED QUANTITY UNVERIFIED/);
});

function renderDesktop(overrides = {}) {
    const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
    const start = html.indexOf("function buildPackingSlipHtml(");
    const end = html.indexOf("function getShortPickBlockedTaskForOrder(", start);
    assert.ok(start >= 0 && end > start);
    const renderHtml = vm.runInNewContext(`${html.slice(start, end)}\nbuildPackingSlipHtml`, {
        buildCode39Svg: () => "",
        formatPortalOrderShipFrom: () => "",
        formatPortalOrderShipTo: () => "",
        formatTrackedQuantity: String,
        esc: String
    });
    return renderHtml({ ...order, ...overrides });
}

test("desktop print uses the confirmed short quantity and identifies the SKU", () => {
    assert.match(renderDesktop(), /TEST-SHORT[\s\S]*?<td>3<\/td>\s*<td>2<\/td><td>1<br><strong>SHORT SHIPMENT - shipped 2 of 3; 1 short/);
    assert.match(renderDesktop({ shipmentLines: [{ orderLineId: "21", shippedQuantity: 0 }] }), /shipped 0 of 3; 3 short/);
    assert.match(renderDesktop({ shipmentLines: [{ orderLineId: "21", shippedQuantity: null }] }), /<td>Unverified<\/td><td>Unverified<\/td>/);
    assert.doesNotMatch(renderDesktop({ status: "STAGED" }), /<th>Shipped<\/th>|SHORT SHIPMENT/);
});

test("warehouse-scoped desktop print never substitutes total order quantities for missing local confirmations", () => {
    const scoped = { warehouseAccessScoped: true, lines: [{ ...order.lines[0], quantity: 2 }] };
    assert.match(renderDesktop(scoped), /<td>Unverified<\/td><td>Unverified<\/td>/);
    assert.match(renderDesktop({
        ...scoped,
        warehouseShipments: [{ status: "SHIPPED", lines: [{ orderLineId: "21", orderedQuantity: 2, shippedQuantity: 1 }] }]
    }), /shipped 1 of 2; 1 short/);
});
