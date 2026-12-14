"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(__dirname + "/index.html", "utf8");

function extract(name) {
    const match = new RegExp("^ {8}(?:async )?function " + name + "\\(", "m").exec(source);
    assert.ok(match, name);
    const end = source.indexOf("\n        }", match.index);
    assert.ok(end > match.index, name);
    return source.slice(match.index, end + 10);
}

function fixture() {
    const accountName = "CODEX PORTAL SYSTEM TEST";
    const ui = {
        companyFulfillmentAccount: { value: accountName },
        companyFulfillmentLocation: { value: "TEST-A" },
        companyFulfillmentNote: { value: "Saved at A" }
    };
    const fields = {
        companyDefaultReceivingBin: { value: "TEST-A-DOCK" },
        companyDefaultPickableBin: { value: "TEST-A-PICK" }
    };
    const assignments = [
        { accountName, locationCode: "TEST-A", defaultReceivingBin: "TEST-A-DOCK", defaultPickableBin: "TEST-A-PICK", note: "Saved at A" },
        { accountName, locationCode: "TEST-B", defaultReceivingBin: "TEST-B-DOCK", defaultPickableBin: "TEST-B-PICK", note: "Saved at B" },
        { accountName: "TEST-OTHER-COMPANY", locationCode: "TEST-B", defaultReceivingBin: "OTHER", note: "Not this company" },
        { accountName: "TEST-OTHER-COMPANY", locationCode: "TEST-C", defaultReceivingBin: "OTHER", note: "Not this company" }
    ];
    const context = vm.createContext({
        ui, state: { masters: { companyFulfillmentLocations: assignments } },
        document: { getElementById: (id) => fields[id] },
        norm: (value) => String(value ?? "").trim().toUpperCase(),
        getActiveCompany: () => accountName,
        renderCompanyFulfillmentAssignments() {},
        showMessage() {}
    });
    vm.runInContext(["loadCompanyFulfillmentAssignmentFields", "onFulfillmentLocationListClick"].map(extract).join("\n"), context);
    const useWarehouse = (code) => context.onFulfillmentLocationListClick({
        target: { closest: (selector) => selector === "[data-use-fulfillment-location]" ? { dataset: { useFulfillmentLocation: code } } : null }
    });
    const values = () => [fields.companyDefaultReceivingBin.value, fields.companyDefaultPickableBin.value, ui.companyFulfillmentNote.value];
    return { context, ui, assignments, useWarehouse, values };
}

test("Use For Company loads the destination warehouse defaults before saving", () => {
    const { ui, assignments, useWarehouse, values } = fixture();
    useWarehouse("TEST-B");
    assert.equal(ui.companyFulfillmentLocation.value, "TEST-B");
    assert.deepEqual(values(), ["TEST-B-DOCK", "TEST-B-PICK", "Saved at B"]);
    assert.equal(assignments[0].defaultReceivingBin, "TEST-A-DOCK");
});

test("an unassigned warehouse does not reuse another company's fields or the previous warehouse's", () => {
    const { useWarehouse, values } = fixture();
    useWarehouse("TEST-C");
    assert.deepEqual(values(), ["", "", ""]);
});

test("manual selection, new warehouse setup, and refresh all use the scoped field loader", () => {
    const { context, ui, values } = fixture();
    ui.companyFulfillmentLocation.value = "TEST-B";
    context.loadCompanyFulfillmentAssignmentFields();
    assert.deepEqual(values(), ["TEST-B-DOCK", "TEST-B-PICK", "Saved at B"]);
    assert.match(source, /companyFulfillmentAccount\?\.addEventListener\("change", loadCompanyFulfillmentAssignmentFields\)/);
    assert.match(source, /companyFulfillmentLocation\?\.addEventListener\("change", loadCompanyFulfillmentAssignmentFields\)/);
    assert.match(extract("saveFulfillmentLocation"), /companyFulfillmentLocation\.value = entry\.code;\s*}\s*loadCompanyFulfillmentAssignmentFields\(\)/);
    assert.match(extract("loadCompanyFulfillmentAssignment"), /loadCompanyFulfillmentAssignmentFields\(\)/);
});
