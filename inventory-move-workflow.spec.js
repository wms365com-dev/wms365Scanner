const fs = require("node:fs");
const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");

const server = fs.readFileSync("server.js", "utf8");
const desktop = fs.readFileSync("index.html", "utf8");

test("item move accepts an exact lot or expiry inventory line", () => {
    assert.match(server, /inventoryLineId = toPositiveInt/);
    assert.match(server, /select \* from inventory_lines where id = \$1 for update/);
    assert.match(desktop, /Lot \/ Expiry Stock Line/);
    assert.match(desktop, /Choose the exact lot \/ expiry stock line to move/);
    assert.match(desktop, /inventoryLineMatches\.find\(\(line\) => Number\(line\.id\) === inventoryLineId\)/);
});

test("bin moves cannot silently become cross-warehouse transfers", () => {
    assert.match(server, /assertInventoryMoveWithinWarehouse/);
    assert.match(server, /A bin move cannot move stock between warehouses/);
    assert.match(server, /Create a stock transfer/);
});

test("warehouse workers receive move-only access with warehouse isolation", () => {
    assert.match(server, /INVENTORY_MOVE: "inventory_move"/);
    assert.match(server, /app\.post\("\/api\/transfer", requireInventoryMovePermission\(\)/);
    assert.match(server, /assertAppUserInventoryMoveAccess/);
    assert.match(server, /Stock can only be moved between locations in the same warehouse/);
    assert.match(server, /filterInventoryRowsForFulfillmentLocationIds/);
    assert.match(server, /filterLocationMasterRowsForAppUser/);
});

test("moves are idempotent and store QC or damage evidence", () => {
    assert.match(server, /inventory_movements where movement_key = \$1/);
    assert.match(server, /createInventoryMovementRecord/);
    assert.match(server, /inventory_movement_attachments/);
    assert.match(server, /Upload up to \$\{MAX_INVENTORY_MOVE_IMAGES\} QC or damage images/);
    assert.match(server, /JPEG, PNG, or WebP image/);
});

test("occupied-bin moves reject a conflicting stock unit atomically at the upsert", async () => {
    const route = server.slice(server.indexOf('app.post("/api/transfer"'), server.indexOf('app.post("/api/put-away"'));
    assert.match(route, /safeTransferInventoryQuantity\([\s\S]*requireMatchingTrackingLevel: true/);
    assert.equal((server.match(/requireMatchingTrackingLevel: true/g) || []).length, 1);

    const start = server.indexOf("async function upsertInventoryLine(");
    const end = server.indexOf("async function removeInventoryContribution(", start);
    assert.ok(start >= 0 && end > start);
    const ledger = [];
    const upsert = vm.runInNewContext(`(${server.slice(start, end).trim()})`, {
        sanitizeInventoryLineInput: (item) => item,
        assertCompanyLocationScopedForMultiWarehouse: async () => ({ id: 1 }),
        upsertLocationMaster: async () => {},
        recordInventoryTransaction: async (_, input) => ledger.push(input),
        httpError: (status, message) => Object.assign(new Error(message), { status })
    });
    const item = {
        accountName: "TEST COMPANY", location: "TEST-BULK", sku: "TEST-SKU",
        lotNumber: "TEST-LOT", expirationDate: "2028-01-31", trackingLevel: "PALLET", quantity: 1
    };
    const updated = { id: 3, quantity: 3, tracking_level: "PALLET" };
    function client({ guarded, existingLevel }) {
        return { query: async (sql, args) => {
            assert.match(sql, /on conflict \(account_name, location, sku, lot_number, expiration_date\)/);
            assert.equal(/where inventory_lines\.tracking_level = excluded\.tracking_level/.test(sql), guarded);
            assert.equal(args[6], "PALLET");
            return { rows: guarded && existingLevel !== "PALLET" ? [] : [updated] };
        } };
    }
    await assert.rejects(upsert(client({ guarded: true, existingLevel: "CASE" }), item, {
        requireMatchingTrackingLevel: true
    }), { status: 409, message: /different stock unit/ });
    assert.equal(ledger.length, 0);
    assert.equal(await upsert(client({ guarded: true, existingLevel: "PALLET" }), item, {
        requireMatchingTrackingLevel: true
    }), updated);
    assert.equal(ledger.length, 1);
    assert.equal(ledger[0].quantityBefore, 2);
    assert.equal(ledger[0].quantityAfter, 3);
    assert.equal(await upsert(client({ guarded: false, existingLevel: "CASE" }), item, {
        recordLedger: false
    }), updated);
    assert.equal(ledger.length, 1, "other upsert flows retain their existing policy");
});
