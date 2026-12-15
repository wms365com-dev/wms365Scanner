const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");

function contrastRatio(foreground, background) {
    const luminance = (hex) => {
        const channels = hex.match(/[a-f\d]{2}/gi).map((value) => parseInt(value, 16) / 255);
        const linear = channels.map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
        return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
    };
    const lighter = Math.max(luminance(foreground), luminance(background));
    const darker = Math.min(luminance(foreground), luminance(background));
    return (lighter + 0.05) / (darker + 0.05);
}

test("inventory search modes expose selected tab semantics", () => {
    assert.match(source, /id="searchBySkuBtn"[^>]*role="tab"[^>]*aria-selected="true"/);
    assert.match(source, /id="searchByLocationBtn"[^>]*role="tab"[^>]*aria-selected="false"/);
    assert.match(source, /searchBySkuBtn\.setAttribute\("aria-selected", String\(mode === "sku"\)\)/);
    assert.match(source, /searchByLocationBtn\.setAttribute\("aria-selected", String\(mode === "location"\)\)/);
});

test("inactive and selected search modes meet normal-text contrast", () => {
    assert.ok(contrastRatio("3f5f76", "ffffff") >= 4.5, "inactive mode must meet WCAG AA contrast");
    assert.ok(contrastRatio("ffffff", "3f5f76") >= 4.5, "selected mode must meet WCAG AA contrast");
    assert.match(source, /\.segmented button \{[\s\S]*?background: #ffffff;[\s\S]*?color: var\(--brand-2\);/);
    assert.match(source, /\.segmented button\.active \{[\s\S]*?background: var\(--brand-2\);[\s\S]*?color: #ffffff;/);
    assert.match(source, /\.segmented button:disabled \{[\s\S]*?cursor: not-allowed;/);
    assert.match(source, /\.segmented button:focus-visible \{[\s\S]*?outline:/);
});

test("location mode remains company scoped and searches location only", () => {
    assert.match(source, /searchByLocationBtn\.addEventListener\("click", \(\) => setSearchMode\("location"\)\)/);
    assert.match(source, /const ownerFilter = getScopedCompanyValue\(ui\.searchAccount\.value\);/);
    assert.match(source, /const mode = searchMode;[\s\S]*?const matches = getScopedInventory\(ownerFilter\)\.filter\(\(line\) => mode === "sku"[\s\S]*?: line\.location\.includes\(query\)/);
    assert.match(source, /function getScopedInventory\(ownerFilter = ""\) \{\s*return filterInventoryByOwner\(getScopedCompanyValue\(ownerFilter\)\);\s*\}/);
});

test("inventory suggestions use exact company scope, not the shared catalog or a similar company name", () => {
    const { runInNewContext } = require("node:vm");
    const take = (start, end) => {
        const a = source.indexOf(start);
        const b = source.indexOf(end, a + start.length);
        assert.ok(a >= 0 && b > a);
        return source.slice(a, b);
    };
    const make = (accountName, sku, upc = "") => ({ accountName, sku, upc, description: "Six pack" });
    const shared = '<option value="ALL-AUTHORIZED"></option>';
    const ui = {
        skuList: { innerHTML: shared },
        inventorySearchSkuList: { innerHTML: "" },
        searchAccount: { value: "TEST OTHER" }
    };
    let active = "TEST";
    const fixture = runInNewContext([
        take("function getItemSuggestions(", "function looksNumeric("),
        take("function getInventorySearchSuggestionCompany(", "function getCompanySwitcherOptions("),
        "({ renderInventorySearchSkuList, getInventorySearchSuggestionCompany, getItemSuggestions })"
    ].join("\n"), {
        ui, getActiveCompany: () => active, getScopedCompanyValue: value => value || "",
        norm: value => String(value || "").trim().toUpperCase(), attr: String, esc: String,
        state: {
            masters: { items: [make("TEST", "6-PACK", "123456"), make("TEST OTHER", "FOREIGN-SKU"), make("TEST-FRONT", "SIMILAR-SKU"), make("UNASSIGNED", "FORBIDDEN")] },
            inventory: [make("TEST", "STOCK-ONLY"), make("TEST OTHER", "FOREIGN-STOCK")],
            batch: [make("TEST OTHER", "FOREIGN-BATCH")]
        }
    });
    fixture.renderInventorySearchSkuList();
    assert.match(ui.inventorySearchSkuList.innerHTML, /6-PACK/);
    assert.match(ui.inventorySearchSkuList.innerHTML, /123456/);
    assert.match(ui.inventorySearchSkuList.innerHTML, /STOCK-ONLY/);
    assert.doesNotMatch(ui.inventorySearchSkuList.innerHTML, /FOREIGN|SIMILAR|FORBIDDEN|ALL-AUTHORIZED/);
    const mobile = fixture.getItemSuggestions("six pack", fixture.getInventorySearchSuggestionCompany());
    assert.ok(mobile.length > 0 && mobile.every(item => item.accountName === "TEST"));
    active = "TEST OTHER";
    fixture.renderInventorySearchSkuList();
    assert.match(ui.inventorySearchSkuList.innerHTML, /FOREIGN-SKU/);
    assert.doesNotMatch(ui.inventorySearchSkuList.innerHTML, /6-PACK|STOCK-ONLY|SIMILAR|FORBIDDEN/);
    active = "NO ITEMS";
    fixture.renderInventorySearchSkuList();
    assert.equal(ui.inventorySearchSkuList.innerHTML, "");
    active = "";
    ui.searchAccount.value = "";
    fixture.renderInventorySearchSkuList();
    assert.equal(ui.inventorySearchSkuList.innerHTML, shared);
    assert.equal(ui.skuList.innerHTML, shared);
    assert.match(source, /id="singleSearchInput" list="inventorySearchSkuList"/);
    assert.match(source, /mode === "sku" \? "inventorySearchSkuList" : "locationList"/);
    assert.match(source, /getItemSuggestions\(query, getInventorySearchSuggestionCompany\(\)/);
    assert.match(source, /if \(owner && option\.accountName && norm\(option\.accountName\) !== owner\) return false/);
});
