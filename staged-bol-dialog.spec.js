const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const assert = require("node:assert/strict");

const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");

function getFunction(name, next) {
    const start = html.indexOf(`function ${name}(`);
    const end = html.indexOf(`\n        ${next}`, start);
    assert.ok(start >= 0 && end > start, name);
    return html.slice(start, end);
}

function makeElement() {
    const classes = new Set();
    const attributes = new Map();
    return {
        classList: {
            add: (value) => classes.add(value),
            remove: (value) => classes.delete(value),
            toggle: (value, on) => on ? classes.add(value) : classes.delete(value)
        },
        setAttribute: (name, value) => attributes.set(name, value),
        getAttribute: (name) => attributes.get(name),
        removeAttribute: (name) => attributes.delete(name),
        querySelector: () => null
    };
}

function makeDialog() {
    const ui = Object.fromEntries([
        "orderBolTitle", "orderBolMeta", "orderBolRequirements", "orderBolShipmentFields",
        "saveAndGenerateOrderBolBtn", "orderBolModal", "orderBolMessage"
    ].map((name) => [name, makeElement()]));
    let finishRead;
    const details = new Promise((resolve) => { finishRead = resolve; });
    const context = vm.createContext({
        ui,
        resolveActionButton: () => null,
        requestPortalOrderDetail: () => details,
        isParcelOrderForBol: ({ shipmentMethod }) => shipmentMethod === "PARCEL",
        getOrderBolCommonMissing: () => [],
        renderOrderBolShipmentFields: () => { ui.orderBolShipmentFields.innerHTML = "Freight fields"; },
        currentOrderBolOrderId: "",
        currentOrderBolDetail: null
    });
    vm.runInContext([
        getFunction("showMessage", "function clearMessageIfCurrent"),
        getFunction("clearMessageIfCurrent", "function fail"),
        `async ${getFunction("runActionWithFeedback", "function toPositiveInt")}`,
        `async ${getFunction("openWarehouseOrderBolModal", "function collectOrderBolPayload")}`
    ].join("\n"), context);
    return { ui, finishRead, open: () => context.openWarehouseOrderBolModal("123") };
}

const stagedOrder = { id: 123, orderCode: "TEST-BOL-123", status: "STAGED", warehouseShipments: [{ id: 42 }] };

test("staged parcel shows shipping-label guidance and removes stale loading feedback", async () => {
    const { ui, finishRead, open } = makeDialog();
    const pending = open();
    assert.match(ui.orderBolMessage.textContent, /Checking the staged shipment/);
    assert.equal(ui.orderBolMessage.getAttribute("aria-live"), "polite");
    finishRead({ ...stagedOrder, shipmentMethod: "PARCEL" });
    assert.equal(await pending, null);
    assert.match(ui.orderBolRequirements.textContent, /Use the shipping label and tracking/);
    assert.equal(ui.orderBolMessage.textContent, "");
    assert.equal(ui.orderBolMessage.getAttribute("aria-live"), undefined);
    assert.equal(ui.orderBolShipmentFields.innerHTML, "");
    assert.equal(ui.saveAndGenerateOrderBolBtn.disabled, true);
});

test("staged freight still opens the editable freight form", async () => {
    const { ui, finishRead, open } = makeDialog();
    const pending = open();
    const order = { ...stagedOrder, shipmentMethod: "LTL_FREIGHT" };
    finishRead(order);
    assert.equal(await pending, order);
    assert.match(ui.orderBolRequirements.textContent, /Required: freight shipment type/);
    assert.equal(ui.orderBolShipmentFields.innerHTML, "Freight fields");
    assert.equal(ui.saveAndGenerateOrderBolBtn.disabled, false);
});

test("a picked order still shows the stage error and cannot generate a BOL", async () => {
    const { ui, finishRead, open } = makeDialog();
    const pending = open();
    finishRead({ ...stagedOrder, status: "PICKED", shipmentMethod: "LTL_FREIGHT" });
    assert.equal(await pending, null);
    assert.match(ui.orderBolMessage.textContent, /available after the order is staged/);
    assert.equal(ui.orderBolMessage.getAttribute("role"), "alert");
    assert.equal(ui.saveAndGenerateOrderBolBtn.disabled, true);
});
