const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

const desktop = fs.readFileSync("index.html", "utf8");
const server = fs.readFileSync("server.js", "utf8");
function between(source, from, to) {
    const start = source.indexOf(from), end = source.indexOf(to, start + from.length);
    assert.ok(start >= 0 && end > start);
    return source.slice(start, end);
}
function lookup({ role = "warehouse_worker", mobile = false, available = 3 } = {}) {
    const calls = [];
    const bin = { value:"OLD-BIN", closest: () => ({ scrollIntoView: () => {} }) };
    const ui = {
        searchMessage: {}, transferAccount: {}, transferFrom: {}, transferSku: {}, transferTo:bin,
        transferInventoryLineId: { value:"101" }, transferQty: { value:"" }
    };
    const lines = [
        { id:101, accountName:"TEST", location:"TEST-A", sku:"TEST-SKU", lotNumber:"LOT-A", available:2 },
        { id:102, accountName:"TEST", location:"TEST-A", sku:"TEST-SKU", lotNumber:"LOT-B", available }
    ];
    const context = vm.createContext({
        state:{ inventory:lines }, ui, activeSection:"moves", attr:String,
        norm:(s)=>String(s).toUpperCase(), toPositiveInt:(s)=>Number(s)>0,
        lineAvailableQuantity:(l)=>l.available, getCurrentAppUser:()=>({role}),
        getActiveCompany:()=>"TEST", setActiveCompany:(...args)=>calls.push(["company",args[0]]),
        setSection:(section)=>calls.push(["section",section]), isMobileView:()=>mobile,
        setMobileSubview:(...args)=>calls.push(args), markWorkspaceAnchor:()=>{},
        syncActionItemSelectors:()=>calls.push(["sync"]), focusActionField:(id)=>calls.push(["focus",id]),
        autofillActionMoveQuantity:()=>{ ui.transferQty.value = String(lines.find(l=>String(l.id)===ui.transferInventoryLineId.value)?.available ?? 0); },
        showMessage:(_el,_text,tone)=>calls.push([tone])
    });
    vm.runInContext(between(desktop,"function canOpenMoveStock(","function getInvestigationInventoryLineMatches("),context);
    return { ...context, calls, ui, lines };
}

test("Move Stock hands the selected lot and available quantity to the existing move form", () => {
    const f=lookup({ mobile:true });
    assert.match(f.moveStockButtonHtml(f.lines[1]), /data-open-move-stock="102"/);
    f.openMoveStock("102");
    assert.equal(f.ui.transferInventoryLineId.value,"102");
    assert.equal(f.ui.transferFrom.value,"TEST-A");
    assert.equal(f.ui.transferSku.value,"TEST-SKU");
    assert.equal(f.ui.transferTo.value,"");
    assert.equal(f.ui.transferQty.value,"3");
    assert.deepEqual(f.calls,[["section","moves"],["actions","transfer"],["sync"],["focus","transferTo"]]);
});

test("stock without availability and roles without move access cannot start a lookup move", () => {
    const unavailable=lookup({available:0});
    assert.equal(unavailable.moveStockButtonHtml(unavailable.lines[1]),"");
    unavailable.openMoveStock("102");
    assert.deepEqual(unavailable.calls,[["error"]]);
    const restricted=lookup({role:"warehouse_customer_service"});
    assert.equal(restricted.moveStockButtonHtml(restricted.lines[1]),"");
    restricted.openMoveStock("102");
    assert.deepEqual(restricted.calls,[]);
});

test("Adjust & Move and both lookup layouts open the existing atomic transfer", () => {
    assert.match(between(desktop,'id="adjustForm"','id="transferInventoryCard"'),/data-open-move-stock>Move Stock/);
    assert.match(between(desktop,"function inventoryTableHtml(","function inventoryMobileResultsHtml("),/moveStockButtonHtml/);
    assert.match(between(desktop,"function inventoryMobileResultsHtml(","function printTableHtml("),/moveStockButtonHtml/);
    assert.match(between(desktop,"async function transferQuantity(","async function moveToInvestigationHold("),/lockKey: "move-stock"[\s\S]*?requestJson\("\/api\/transfer"/);
});

test("occupied-bin merge preserves identity and refuses a stock-unit mismatch", async () => {
    const writes = [];
    const context=vm.createContext({
        sanitizeInventoryLineInput:(value)=>value,
        assertCompanyLocationScopedForMultiWarehouse:async()=>null,
        upsertLocationMaster:async()=>{},
        httpError:(statusCode,message)=>Object.assign(new Error(message),{statusCode})
    });
    const save=vm.runInContext(between(server,"async function upsertInventoryLine(","async function removeInventoryContribution(")+"\nupsertInventoryLine",context);
    const item={accountName:"TEST",location:"TEST-DEST",sku:"TEST-ITEM",lotNumber:"LOT-2",expirationDate:"2027-04-13",trackingLevel:"CASE",quantity:5};
    const client={query:async(sql,params)=>{writes.push({sql,params:Array.from(params)});return {rows:[]};}};
    await assert.rejects(save(client,item,{recordLedger:false,requireMatchingTrackingLevel:true}),{statusCode:409});
    assert.match(writes[0].sql,/on conflict \(account_name, location, sku, lot_number, expiration_date\)/);
    assert.match(writes[0].sql,/quantity = inventory_lines.quantity \+ excluded.quantity/);
    assert.match(writes[0].sql,/where inventory_lines.tracking_level = excluded.tracking_level/);
    assert.deepEqual(writes[0].params,["TEST","TEST-DEST","TEST-ITEM","","LOT-2","2027-04-13","CASE",5]);
    await save(client,item,{recordLedger:false});
    assert.doesNotMatch(writes[1].sql,/where inventory_lines.tracking_level/);
});
