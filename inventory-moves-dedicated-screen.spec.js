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
    for (const field of ["transferFrom", "transferTo", "moveFrom", "moveTo", "convertFrom", "convertTo"]) {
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

test("conversion bins keep partial input and clear it when the company changes", () => {
    const start = desktop.indexOf("        function renderActionSkuDatalists()");
    const end = desktop.indexOf("        function syncActionItemSelectors()", start);
    assert.ok(start >= 0 && end > start);
    const bin = (value) => {
        const picker = {};
        const scan = {};
        return { value, dataset: {}, picker, scan, parentElement: {
            querySelector: (selector) => selector === "[data-move-bin-picker]" ? picker : scan
        } };
    };
    const from = bin("TEST-A");
    const to = bin("TEST-X");
    const account = { value: "TEST" };
    const document = { activeElement: from };
    const render = vm.runInNewContext(desktop.slice(start, end) + "\nrenderActionSkuDatalists", {
        ui: { convertFrom: from, convertTo: to, convertAccount: account },
        document,
        norm: (value) => String(value || "").trim().toUpperCase(),
        getScopedCompanyValue: (value) => value,
        getOwnerScopedLocationOptions: (owner) => owner === "TEST" ? [{ value: "TEST-A01" }] : [],
        getLocationInventoryItems: () => [],
        getConvertibleSourceItems: () => [],
        getConvertibleTargetItems: () => [],
        updateConversionPreview: () => {}
    });
    render();
    assert.equal(from.value, "TEST-A");
    assert.equal(from.picker.disabled, false);
    document.activeElement = null;
    render();
    assert.equal(to.value, "TEST-X", "an invalid destination remains visible for correction");
    to.value = "";
    from.value = "TEST-A01";
    render();
    assert.equal(to.value, "", "blank destination should follow the current source");
    to.value = "TEST-A01";
    account.value = "OTHER";
    render();
    assert.deepEqual([from.value, to.value], ["", ""]);
    assert.equal(to.picker.disabled, true);
    account.value = "";
    render();
    assert.equal(to.disabled, true);
    assert.equal(to.scan.disabled, true);
});

test("conversion refuses unoffered bins but supports an explicit bin or the current source", () => {
    const start = desktop.indexOf("        function buildClientConversionPlan(");
    const end = desktop.indexOf("        function updateConversionPreview()", start);
    assert.ok(start >= 0 && end > start);
    const parse = vm.runInNewContext(desktop.slice(start, end) + "\nbuildClientConversionPlan", {
        norm: (value) => String(value || "").trim().toUpperCase(),
        toPositiveInt: Number,
        getOwnerScopedLocationOptions: (owner, { mode }) => {
            assert.equal(owner, "TEST");
            return (mode === "source" ? ["TEST-A01", "TEST-A02"] : ["TEST-A01", "TEST-A02", "TEST-B01"]).map(value => ({ value }));
        },
        findClientInventoryLine: () => ({ sku: "TEST-CASE" }),
        findMasterItemByCode: () => ({ trackingLevel: "CASE", unitsPerCase: 12 }),
        getClientConversionTargetMaster: () => ({ item: { sku: "TEST-EACH", trackingLevel: "UNIT" } }),
        normalizeTrackingLevel: (value) => value,
        lineAvailableQuantity: () => 3,
        convertTrackedQuantityToEachUnits: (quantity, _level, pack) => quantity * pack,
        convertEachUnitsToTrackedQuantity: (quantity) => quantity
    });
    const base = { accountName: "TEST", fromLocation: "TEST-A01", sourceSkuOrUpc: "TEST-CASE", targetSkuOrUpc: "TEST-EACH", sourceQuantity: 2 };
    assert.equal(parse(base).toLocation, "TEST-A01");
    assert.equal(parse({ ...base, fromLocation: "TEST-A02" }).toLocation, "TEST-A02");
    assert.equal(parse({ ...base, toLocation: "test-b01" }).toLocation, "TEST-B01");
    assert.equal(parse({ ...base, toLocation: "TEST-B01" }).targetQuantity, 24);
    assert.throws(() => parse({ ...base, toLocation: "TEST-B" }), /available destination/);
    assert.throws(() => parse({ ...base, toLocation: "OTHER-A01" }), /available destination/);
    assert.throws(() => parse({ ...base, fromLocation: "OTHER-A01" }), /source location/);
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
