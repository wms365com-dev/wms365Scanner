const fs = require("node:fs");
const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");

const desktop = fs.readFileSync("index.html", "utf8");

test("inventory moves has a focused top-level screen", () => {
    assert.match(desktop, /data-section="moves"/);
    assert.match(desktop, /syncInventoryActionScreen/);
    assert.match(desktop, /transferInventoryCard.*investigationHoldCard.*putAwayInventoryCard.*moveInventoryCard/s);
    assert.match(desktop, /customerKittingRequestsCard.*adjustInventoryCard.*convertInventoryCard.*inventoryActionsRecentActivityCard/s);
});

test("move location fields support typing and scanning", () => {
    assert.match(desktop, /Type or scan source location/);
    assert.match(desktop, /Type or scan destination location/);
    assert.match(desktop, /Type or scan source BIN/);
    assert.match(desktop, /list="transferFromList"/);
    assert.match(desktop, /list="moveToList"/);
});

test("move fields explicitly open the existing scoped picker, including on desktop", () => {
    for (const field of ["transferFrom", "transferTo", "moveFrom", "moveTo"]) {
        assert.match(desktop, new RegExp(`data-move-bin-picker="${field}"[^>]*aria-controls="mobileAutocomplete"`));
        assert.match(desktop, new RegExp(`registerMobileAutocomplete\\(ui\\.${field}, \\{\\s*desktopMovePicker: true,\\s*allowCustom: false`));
    }
    assert.match(desktop, /button\.dataset\.moveBinPicker[\s\S]{0,180}openMobileAutocomplete\(input/);
    assert.match(desktop, /!isMobileView\(\) && !mobileAutocompleteConfigs\.get\(input\?\.id\)\?\.desktopMovePicker/);
});

test("partial move bin input survives while typing without enabling destination or keeping unoffered values", () => {
    const start = desktop.indexOf("            const hasLocation =");
    const end = desktop.indexOf("            const syncField =", start);
    assert.ok(start >= 0 && end > start);
    const bin = (value = "") => {
        const picker = {};
        return { value, picker, parentElement: { querySelector: () => picker } };
    };
    const from = bin("TEST-A");
    const to = bin();
    const doc = { activeElement: from };
    const sources = [{ value: "TEST-A01" }];
    const destinations = [{ value: "TEST-B01" }];
    const sync = vm.runInNewContext(desktop.slice(start, end) + "\nsyncLocationField", {
        ui: { moveFrom: from, moveTo: to }, moveAccountName: "TEST",
        moveFromLocations: sources, document: doc,
        norm: (value) => String(value || "").trim().toUpperCase()
    });
    sync(from, sources, "Waiting", "Ready");
    sync(to, destinations, "Waiting", "Ready");
    assert.equal(from.value, "TEST-A");
    assert.equal(from.picker.disabled, false);
    assert.equal(to.disabled, true);
    assert.equal(to.picker.disabled, true);
    from.value = "TEST-A01";
    sync(to, destinations, "Waiting", "Ready");
    assert.equal(to.disabled, false);
    to.value = "UNAVAILABLE-BIN";
    doc.activeElement = null;
    sync(to, destinations, "Waiting", "Ready");
    assert.equal(to.value, "");
    sync(to, [], "Waiting", "Ready");
    assert.equal(to.picker.disabled, true);
});

test("inventory moves supports warehouse-scoped locations and up to five evidence images", () => {
    assert.match(desktop, /id="inventoryLocationCard"/);
    assert.match(desktop, /id="inventoryLocationWarehouse"/);
    assert.match(desktop, /Storage - pickable/);
    assert.match(desktop, /Damaged - not pickable/);
    assert.match(desktop, /id="transferImages"[^>]*multiple/);
    assert.match(desktop, /id="investigationImages"[^>]*multiple/);
    assert.match(desktop, /Choose no more than 5 images/);
    assert.match(desktop, /image\\\/jpeg\|image\\\/png\|image\\\/webp/);
    assert.match(desktop, /Each image must be under 4 MB/);
});
