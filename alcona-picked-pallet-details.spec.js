const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = __dirname;
const serverSource = fs.readFileSync(path.join(root, "server.js"), "utf8");
const desktopSource = fs.readFileSync(path.join(root, "index.html"), "utf8");
const mobileSource = fs.readFileSync(path.join(root, "mobile-pick.html"), "utf8");

function loadPalletPick(assertLocation = async (_, { location }) => assert.equal(location, "BULK")) {
    const start = serverSource.indexOf("async function reallocatePortalOrderToActualPalletLocations(");
    const end = serverSource.indexOf("async function allowSandboxDesignatedPalletPick(", start);
    const normalizeText = (value) => String(value ?? "").trim().toUpperCase();
    return vm.runInNewContext(`(${serverSource.slice(start, end).trim()})`, {
        normalizeText, toPositiveInt: Number, httpError: (_, message) => Error(message),
        resolveFulfillmentLocationForWarehouseRule: async () => ({ id: 1 }),
        assertWarehouseLocationIsolation: assertLocation,
        ACTIVE_PORTAL_ORDER_STATUSES: ["RELEASED"],
        NON_PICKABLE_LOCATION_TYPES: new Set(["RECEIVING"]),
        normalizeDateOnly: (value) => String(value ?? ""),
        sortInventoryRowsForAllocation: (rows) => rows
    });
}

test("grouped pallet allocations only accept matching, pickable, uncommitted stock", async () => {
    const pick = loadPalletPick();
    const order = { id: 1, accountName: "TEST COMPANY", fulfillmentLocationId: 1 };
    const pallets = Array.from({ length: 4 }, () => ({ location: "BULK" }));
    const client = ({ pickable = true, committed = 0, inventoryId = 42 } = {}) => ({
        async query(sql) {
            if (sql.includes("for update of a")) return { rows: [{
                sku: "SKU", location: "BULK", inventory_line_id: 42,
                allocated_quantity: 4, inventory_tracking_level: "PALLET"
            }] };
            if (sql.includes("for update of i")) return { rows: [{
                id: inventoryId, location: "BULK", quantity: 4, bin_is_pickable: pickable,
                bin_account_name: "TEST COMPANY", bin_fulfillment_location_id: 1
            }] };
            if (sql.includes("group by a.inventory_line_id")) return { rows: [
                { inventory_line_id: 42, allocated_quantity: committed }
            ] };
            assert.fail("A matching bulk pick must not rewrite allocations or stock");
        }
    });
    assert.equal((await pick(client(), order, pallets)).length, 0);
    await assert.rejects(pick(client(), order, pallets.slice(1)), /pallet count/);
    await assert.rejects(pick(client(), order, [...pallets.slice(1), { location: "OTHER" }]), /pallet count/);
    await assert.rejects(pick(client({ pickable: false }), order, pallets), /not pickable/);
    await assert.rejects(pick(client({ committed: 1 }), order, pallets), /uncommitted pallet/);
    await assert.rejects(pick(client({ inventoryId: 43 }), order, pallets), /uncommitted pallet/);
});

test("a multi-SKU weighted pick validates the exact reserved pallet stock without reallocating", async () => {
    const pick = loadPalletPick(async (_, { location }) => assert.match(location, /^(BULK|SECOND)$/));
    const order = { id: 9, accountName: "TEST COMPANY", fulfillmentLocationId: 1 };
    const allocations = [
        { sku: "SKU-A", location: "BULK", inventory_line_id: 42, allocated_quantity: 2, inventory_tracking_level: "PALLET", lot_number: "LOT-A", expiration_date: "2027-01-02" },
        { sku: "SKU-B", location: "BULK", inventory_line_id: 43, allocated_quantity: 1, inventory_tracking_level: "PALLET", lot_number: "LOT-B", expiration_date: "2027-02-03" },
        { sku: "SKU-A", location: "SECOND", inventory_line_id: 44, allocated_quantity: 1, inventory_tracking_level: "PALLET", lot_number: "LOT-C", expiration_date: "2027-03-04" }
    ];
    const pallets = ["SECOND", "BULK", "BULK", "BULK"].map(location => ({ location }));
    const client = ({ edit = {}, reserved = allocations, committed = 0, noStockQuery = false } = {}) => ({
        async query(sql, params) {
            if (sql.includes("for update of a")) return { rows: reserved };
            assert.equal(noStockQuery, false, "a mismatched request must stop before locking stock");
            if (sql.includes("for update of i")) {
                assert.deepEqual(JSON.parse(JSON.stringify(params)), ["TEST COMPANY", ["SKU-A", "SKU-B"], ["SECOND", "BULK", "BULK", "BULK"], [42, 43, 44]]);
                return { rows: reserved.map(a => ({
                    id: a.inventory_line_id, sku: a.sku, location: a.location, lot_number: a.lot_number,
                    expiration_date: a.expiration_date, quantity: a.allocated_quantity, bin_is_pickable: true,
                    bin_account_name: "TEST COMPANY", bin_fulfillment_location_id: 1,
                    ...(a.inventory_line_id === 42 ? edit : {})
                })) };
            }
            if (sql.includes("group by a.inventory_line_id")) {
                return { rows: [{ inventory_line_id: 42, allocated_quantity: committed }] };
            }
            assert.fail("Multi-SKU confirmation must not write stock or allocations");
        }
    });
    assert.equal((await pick(client(), order, pallets)).length, 0);
    await assert.rejects(pick(client({ noStockQuery: true }), order, pallets.slice(1)), /pallet count/i);
    await assert.rejects(pick(client({ noStockQuery: true }), order, pallets.map(() => ({ location: "BULK" }))), /saved pallet bins/i);
    const nonPallet = [{ ...allocations[0], inventory_tracking_level: "CASE" }, ...allocations.slice(1)];
    await assert.rejects(pick(client({ reserved: nonPallet, noStockQuery: true }), order, pallets), /saved multi-SKU reservations/);
    for (const edit of [
        { id: 99 }, { sku: "OTHER-SKU" }, { lot_number: "OTHER-LOT" }, { expiration_date: "2027-05-06" },
        { bin_account_name: "OTHER COMPANY" }, { bin_fulfillment_location_id: 2 }, { bin_is_pickable: false }
    ]) {
        await assert.rejects(pick(client({ edit }), order, pallets), /not pickable|uncommitted pallet/);
    }
    await assert.rejects(pick(client({ committed: 1 }), order, pallets), /uncommitted pallet/);
});

test("designated pallet staging is enabled only in the isolated sandbox", async () => {
    const start = serverSource.indexOf("async function allowSandboxDesignatedPalletPick(");
    const end = serverSource.indexOf("async function updateAdminPortalOrderStatus(", start);
    let verified = 0;
    const allow = vm.runInNewContext(`(${serverSource.slice(start, end).trim()})`, {
        URL,
        require: () => ({ requireDesignatedTestCompany: async () => { verified++; } })
    });
    const company = "CODEX PORTAL SYSTEM TEST";
    const env = {
        RAILWAY_ENVIRONMENT_ID: "ba0e38d2-cf0c-440b-aace-f8eb0f03b5a6",
        RAILWAY_SERVICE_ID: "98c3a0c6-d0bb-4a7b-b392-d0baf509ad8b",
        WMS365_SANDBOX_EXTERNAL_SIDE_EFFECTS_DISABLED: "true",
        DATABASE_URL: "postgres://postgres-xihr.railway.internal/test"
    };
    assert.equal(await allow({}, company, env), true);
    assert.equal(await allow({}, "OTHER COMPANY", env), false);
    assert.equal(await allow({}, company, { ...env, RAILWAY_ENVIRONMENT_ID: "production" }), false);
    assert.equal(await allow({}, company, { ...env, RAILWAY_SERVICE_ID: "other-service" }), false);
    assert.equal(await allow({}, company, { ...env, WMS365_SANDBOX_EXTERNAL_SIDE_EFFECTS_DISABLED: "false" }), false);
    assert.equal(await allow({}, company, { ...env, DATABASE_PRIVATE_URL: "postgres://production.invalid/test" }), false);
    assert.equal(verified, 1);
});

test("Alcona picked status requires pallet-level location and weight", () => {
    assert.match(serverSource, /Enter every picked pallet's actual bin and weight/);
    assert.match(serverSource, /reallocatePortalOrderToActualPalletLocations/);
    assert.match(serverSource, /PORTAL_ORDER_PALLET_REALLOCATION/);
    assert.match(serverSource, /does not have one uncommitted pallet/);
    assert.match(serverSource, /Actual pick bin/);
    assert.match(serverSource, /picked_pallet_details = \$3::jsonb/);
    assert.match(serverSource, /outbound_total_pallets = case[\s\S]*jsonb_array_length\(\$3::jsonb\)/);
});

test("actual pallet-bin substitutions preserve customer, warehouse, and pickable-stock boundaries", () => {
    assert.match(serverSource, /where i\.account_name = \$1[\s\S]*and i\.sku = any\(\$2::text\[\]\)[\s\S]*upper\(i\.location\) = any\(\$3::text\[\]\)/);
    assert.match(serverSource, /assertWarehouseLocationIsolation\(client, \{[\s\S]*purpose: "Actual pick bin"/);
    assert.match(serverSource, /row\.bin_is_pickable !== true/);
    assert.match(serverSource, /row\.bin_account_name/);
    assert.match(serverSource, /row\.bin_fulfillment_location_id/);
    assert.match(serverSource, /a\.order_id <> \$2/);
});

test("desktop and mobile picking collect pallet-level evidence", () => {
    assert.match(desktopSource, /data-picked-pallet-location/);
    assert.match(desktopSource, /data-picked-pallet-weight/);
    assert.match(mobileSource, /data-mobile-pallet-location/);
    assert.match(mobileSource, /data-mobile-pallet-weight/);
});
