"use strict";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { DESIGNATED_TEST_COMPANY, requireDesignatedTestCompany } = require("./designated-test-company");
const { requireSandboxConfiguration } = require("./verify-test-company-authenticated-task-scope");

async function createWarehouseSession(client, label, warehouseId, accountName) {
    const userResult = await client.query(`
        insert into app_users (email, password_hash, full_name, role)
        values ($1, 'TEST-NO-PASSWORD-LOGIN', $2, 'warehouse_admin') returning id
    `, [`test-shopify-${label}@invalid.example`, `TEST Shopify ${label}`]);
    const userId = userResult.rows[0].id;
    if (accountName) await client.query("insert into app_user_company_access (app_user_id, account_name) values ($1, $2)", [userId, accountName]);
    if (warehouseId) await client.query(`
        insert into app_user_fulfillment_location_access (app_user_id, fulfillment_location_id) values ($1, $2)
    `, [userId, warehouseId]);
    const token = crypto.randomBytes(32).toString("hex");
    await client.query(`
        insert into app_sessions (app_user_id, token_hash, expires_at) values ($1, $2, now() + interval '10 minutes')
    `, [userId, crypto.createHash("sha256").update(token).digest("hex")]);
    return `wms365_app_session=${token}`;
}

async function verifyShopifyImportWorkflow(client, schema, port) {
    requireSandboxConfiguration();
    if (!/^wms365_boot_[a-f0-9]{12}$/.test(schema)
        || (await client.query("select current_schema() as schema")).rows[0]?.schema !== schema) {
        throw new Error("Shopify import verification requires the disposable sandbox boot schema.");
    }
    const { importStoreOrdersForIntegration, upsertInventoryLine } = require("../server");
    const { id, name: accountName } = DESIGNATED_TEST_COMPANY;
    await client.query("insert into owner_accounts (id, name, is_active) values ($1, $2, true)", [id, accountName]);
    await requireDesignatedTestCompany(client);
    const { rows: warehouses } = await client.query(`
        insert into fulfillment_locations (code, name, partner_name, location_type, address1, city, state, postal_code, country)
        values ('TSIMP', 'TEST Shopify', 'WMS365 Test', 'OWN_WAREHOUSE', '1 Test Drive', 'Toronto', 'ON', 'M1M 1M1', 'CA'),
               ('TSOUT', 'TEST Other Warehouse', 'WMS365 Test', 'OWN_WAREHOUSE', '2 Test Drive', 'Toronto', 'ON', 'M1M 1M1', 'CA')
        returning id, code
    `);
    const warehouse = warehouses.find(({ code }) => code === "TSIMP");
    const unrelated = warehouses.find(({ code }) => code === "TSOUT");
    await client.query(`
        insert into company_fulfillment_locations
            (account_name, fulfillment_location_id, is_primary, allow_inbound, allow_outbound, allow_storage)
        values ($1, $2, true, true, true, true)
    `, [accountName, warehouse.id]);
    const bin = "TSIMP-A01";
    await client.query(`
        insert into bin_locations (code, account_name, fulfillment_location_id, note, location_type, is_pickable)
        values ($1, $2, $3, 'TEST Shopify catalogue import', 'STORAGE', true)
    `, [bin, accountName, warehouse.id]);
    const localSku = "TEST-SHOPIFY-LOCAL-EACH";
    const externalSku = "TEST-SHOPIFY-EXT-CASE";
    const foreignSku = "TEST-SHOPIFY-UNMAPPED";
    await client.query(`
        insert into item_catalog (account_name, sku, description, tracking_level, unit_uom)
        values ($1, $2, 'TEST Shopify mapped item', 'UNIT', 'EA')
    `, [accountName, localSku]);
    await upsertInventoryLine(client, { accountName, location: bin, sku: localSku, quantity: 20, trackingLevel: "UNIT" }, {
        transactionType: "RECEIVING", sourceType: "SHOPIFY_IMPORT_VERIFY", sourceId: "TEST-SHOPIFY-IMPORT",
        idempotencyKey: "TEST-SHOPIFY-IMPORT-STOCK"
    });
    const { rows: [integration, otherStore] } = await client.query(`
        insert into store_integrations (account_name, provider, integration_name, store_identifier, import_status, is_active)
        values ($1, 'SHOPIFY', 'TEST Shopify Mapping', 'test-fixture-import.myshopify.com', 'DRAFT', false),
               ($1, 'SHOPIFY', 'TEST Other Store', 'test-fixture-other.myshopify.com', 'DRAFT', false)
        returning *
    `, [accountName]);
    await client.query(`
        insert into store_sku_mappings (account_name, integration_id, local_sku, external_sku, local_quantity_multiplier)
        values ($1, $2, $3, $4, 6)
    `, [accountName, integration.id, localSku, externalSku]);
    const order = (id, line_items) => ({
        id, name: `TEST-SHOPIFY-IMPORT-${id}`, created_at: new Date(Date.now() + 7 * 86400000).toISOString(),
        shipping_address: { name: "TEST Recipient", address1: "1 Test Drive", city: "Toronto", province_code: "ON", zip: "M1M 1M1", country_code: "CA", phone: "416-555-0100" },
        line_items
    });
    const mapped = order(101, [{ sku: externalSku.toLowerCase(), quantity: 2 }]);
    const unmapped = order(102, [{ sku: externalSku, quantity: 1 }, { sku: foreignSku, quantity: 1 }]);
    const another = order(103, mapped.line_items);
    const runImport = async (store, orders) => {
        await client.query("begin");
        try {
            const result = await importStoreOrdersForIntegration(client, store, orders);
            await client.query("commit");
            return result;
        } catch (error) {
            await client.query("rollback");
            throw error;
        }
    };
    const imported = await runImport(integration, [mapped, unmapped]);
    assert.equal(imported.importedCount, 1, imported.message);
    assert.equal(imported.failedCount, 1, imported.message);
    assert.match(imported.message, /TEST-SHOPIFY-UNMAPPED.*Check the store SKU mapping/);
    assert.equal((await runImport(integration, [mapped])).skippedCount, 1);
    assert.equal((await runImport(otherStore, [another])).failedCount, 1);
    const { rows: links } = await client.query("select integration_id, external_order_id, portal_order_id from store_order_imports");
    assert.deepEqual(links.map((row) => [row.integration_id, row.external_order_id]), [[integration.id, "101"]]);
    const { rows: saved } = await client.query("select id, status, account_name, fulfillment_location_id from portal_orders");
    assert.deepEqual(saved, [{ id: links[0].portal_order_id, status: "DRAFT", account_name: accountName, fulfillment_location_id: warehouse.id }]);

    const url = `http://127.0.0.1:${port}/api/admin/portal-orders/${saved[0].id}`;
    const allowed = await createWarehouseSession(client, "allowed", warehouse.id, accountName);
    const wrongWarehouse = await createWarehouseSession(client, "wrong-warehouse", unrelated.id, accountName);
    const noCompany = await createWarehouseSession(client, "no-company", null, null);
    const fetchOrder = (cookie, release = false) => fetch(url + (release ? "/release" : ""), {
        method: release ? "POST" : "GET", redirect: "manual",
        headers: cookie ? { cookie, accept: "application/json" } : { accept: "application/json" }
    });
    assert.equal((await fetchOrder(null)).status, 401);
    for (const denied of [wrongWarehouse, noCompany]) {
        assert.equal((await fetchOrder(denied)).status, 403);
        assert.equal((await fetchOrder(denied, true)).status, 403);
    }
    const savedResult = await fetchOrder(allowed);
    assert.equal(savedResult.status, 200);
    const savedOrder = (await savedResult.json()).order;
    assert.deepEqual(savedOrder.lines.map((line) => [line.sku, line.requestedQuantity]), [[localSku, 12]]);
    const release = await fetchOrder(allowed, true);
    const releaseBody = await release.json();
    assert.equal(release.status, 200, releaseBody.error || releaseBody.message);
    assert.equal(releaseBody.order.status, "RELEASED");
    const { rows: allocations } = await client.query(`
        select i.location, a.allocated_quantity::int from portal_order_allocations a
        join inventory_lines i on i.id = a.inventory_line_id where a.order_id = $1
    `, [saved[0].id]);
    assert.deepEqual(allocations, [{ location: bin, allocated_quantity: 12 }]);
    console.log(JSON.stringify({ shopifyImportWorkflow: true, mappedQuantity: 12, released: true,
        unmappedDrafts: 0, retryDuplicateOrders: 0, otherStoreDenied: true, warehouseAndTenantDenied: true, effectsDisabled: true }));
}

module.exports = { verifyShopifyImportWorkflow };
