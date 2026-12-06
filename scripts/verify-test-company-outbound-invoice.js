"use strict";

const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const crypto = require("node:crypto");
const { setTimeout: delay } = require("node:timers/promises");
const { Client } = require("pg");
const { hashToken, requireSandboxConfiguration } = require("./verify-test-company-authenticated-task-scope");
const { requireDesignatedTestCompany } = require("./designated-test-company");

async function main() {
    const [expectedDeployment, expectedServerBlob] = process.argv.slice(2);
    const config = requireSandboxConfiguration();
    assert.match(expectedDeployment || "", /^[a-f0-9-]{36}$/);
    assert.equal(process.env.RAILWAY_DEPLOYMENT_ID, expectedDeployment);
    const bytes = require("node:fs").readFileSync(require.resolve("../server"));
    assert.equal(crypto.createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex"), expectedServerBlob);

    const admin = new Client({ connectionString: config.connectionString });
    const suffix = crypto.randomBytes(6).toString("hex");
    const schema = `wms365_test_outbound_invoice_${suffix}`;
    const reference = `TEST-OUTBOUND-INVOICE-${suffix.toUpperCase()}`;
    const databaseUrl = new URL(config.connectionString);
    databaseUrl.searchParams.set("options", `-c search_path=${schema}`);
    const port = 18997;
    const origin = `http://127.0.0.1:${port}`;
    let fixtureDb;
    let child;
    let createdSchema = false;
    let stage = "sandbox identity";
    try {
        await admin.connect();
        const company = await requireDesignatedTestCompany(admin);
        await admin.query(`create schema ${schema}`);
        createdSchema = true;
        const isolatedEnv = { ...process.env, DATABASE_URL: databaseUrl.href, DATABASE_PRIVATE_URL: "", PORT: String(port) };
        child = spawn(process.execPath, [require.resolve("../server")], { env: isolatedEnv, stdio: "ignore" });
        stage = "disposable schema startup";
        let ready = false;
        for (let attempt = 0; attempt < 60 && child.exitCode === null; attempt++) {
            try {
                const r = await fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(1500) });
                const health = await r.json();
                if (r.ok && health.databaseSchemaInitialized && health.entryRoutesReady) { ready = true; break; }
            } catch { /* Wait for the isolated server to bind. */ }
            await delay(500);
        }
        assert.ok(ready);
        fixtureDb = new Client({ connectionString: databaseUrl.href });
        await fixtureDb.connect();
        assert.equal((await fixtureDb.query("select current_schema() as name")).rows[0].name, schema);
        await fixtureDb.query("insert into owner_accounts (id,name,is_active) values ($1,$2,true)", [company.id, company.name]);
        await requireDesignatedTestCompany(fixtureDb);

        process.env.DATABASE_URL = isolatedEnv.DATABASE_URL;
        process.env.DATABASE_PRIVATE_URL = "";
        const { upsertInventoryLine, findInventoryLine, savePortalOrderDraftForAccount, releasePortalOrderForAccount,
            updateAdminPortalOrderStatus } = require("../server");
        const { id: warehouseId } = (await fixtureDb.query(
            `insert into fulfillment_locations (code,name,location_type,address1,city,state,postal_code,country)
             values ($1,$1,'OWN_WAREHOUSE','100 Test Street','Mississauga','ON','L5T 1V6','Canada') returning id`,
            [`TEST-${suffix.toUpperCase()}`])).rows[0];
        await fixtureDb.query(
            "insert into company_fulfillment_locations (account_name,fulfillment_location_id,is_primary,allow_outbound) values ($1,$2,true,true)",
            [company.name, warehouseId]
        );
        const sku = reference;
        const bin = `TEST-${suffix.toUpperCase()}-PICK`;
        await fixtureDb.query("insert into bin_locations (code,location_type,is_pickable) values ($1,'STORAGE',true)", [bin]);
        await fixtureDb.query("insert into item_catalog (account_name,sku,description,tracking_level) values ($1,$2,'Sandbox case','CASE')",
            [company.name, sku]);
        await upsertInventoryLine(fixtureDb, { accountName: company.name, location: bin, sku, quantity: 12, trackingLevel: "CASE" },
            { transactionType: "RECEIVING", sourceType: "SANDBOX_VERIFICATION", sourceId: reference, idempotencyKey: `${reference}-stock` });

        async function createSession(role, allowed, assignedWarehouseId = warehouseId) {
            const email = `test-${suffix}-${role}-${allowed ? assignedWarehouseId : "denied"}@example.invalid`;
            const { id } = (await fixtureDb.query(
                "insert into app_users (email,password_hash,full_name,role,is_active) values ($1,'TEST-NO-LOGIN',$1,$2,true) returning id",
                [email, role])).rows[0];
            if (allowed) {
                await fixtureDb.query("insert into app_user_company_access (app_user_id,account_name) values ($1,$2)", [id, company.name]);
                if (role === "warehouse_admin") {
                    await fixtureDb.query("insert into app_user_fulfillment_location_access (app_user_id,fulfillment_location_id) values ($1,$2)", [id, assignedWarehouseId]);
                }
            }
            const token = crypto.randomBytes(32).toString("hex");
            await fixtureDb.query("insert into app_sessions (app_user_id,token_hash,expires_at) values ($1,$2,now()+interval '15 minutes')", [id, hashToken(token)]);
            return { token, actor: { id, role, email } };
        }
        async function request(session, path, input) {
            const start = performance.now();
            const response = await fetch(origin + path, {
                method: input === undefined ? "GET" : "POST",
                headers: { cookie: `wms365_app_session=${session.token}`, "content-type": "application/json" },
                body: input === undefined ? undefined : JSON.stringify(input),
                signal: AbortSignal.timeout(15000), redirect: "error"
            });
            return { status: response.status, data: await response.json(), elapsedMs: Math.round(performance.now() - start) };
        }

        const warehouse = await createSession("warehouse_admin", true);
        const { id: otherWarehouseId } = (await fixtureDb.query(
            "insert into fulfillment_locations (code,name,location_type) values ($1,$1,'OWN_WAREHOUSE') returning id",
            [`TEST-OTHER-${suffix}`])).rows[0];
        const otherWarehouse = await createSession("warehouse_admin", true, otherWarehouseId);
        const finance = await createSession("accounting", true);
        const unassignedFinance = await createSession("accounting", false);
        const due = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

        async function stagedOrder(tag) {
            const ref = `${reference}-${tag}`;
            await fixtureDb.query("begin");
            let order;
            try {
                order = await savePortalOrderDraftForAccount(fixtureDb, company.name, {
                poNumber: ref, shippingReference: ref, contactName: "Sandbox Receiver", contactPhone: "905-555-0100", requestedShipDate: due,
                orderType: "RETAIL_WHOLESALE", shipmentMethod: "PARCEL", fulfillmentLocationId: warehouseId,
                shipToName: "Sandbox Receiver", shipToAddress1: "100 Test Street", shipToCity: "Mississauga",
                shipToState: "ON", shipToPostalCode: "L5T 1V6", shipToCountry: "Canada", lines: [{ sku, quantity: 3 }]
                }, null, { portalAccessId: null, enforceInventoryAvailability: true, activityActor: warehouse.actor.email });
                await releasePortalOrderForAccount(fixtureDb, company.name, order.id, { activityActor: warehouse.actor.email });
                for (const status of ["PICKING", "PICKED", "STAGED"]) {
                    order = await updateAdminPortalOrderStatus(fixtureDb, order.id, status, { idempotencyKey: `${ref}-${status}` }, warehouse.actor);
                }
                await fixtureDb.query("commit");
            } catch (error) {
                await fixtureDb.query("rollback");
                throw error;
            }
            return {
                order, path: `/api/admin/portal-orders/${order.id}/status`,
                confirmation: { idempotencyKey: `${ref}-ship`, status: "SHIPPED", shipmentMethod: "PARCEL", carrierName: "UPS",
                    trackingReference: `1Z999999999999999${tag === "RATED" ? "1" : "2"}`, packingSlipQuantityConfirmed: true,
                    shippedLines: order.lines.map((line) => ({ orderLineId: line.id, shippedQuantity: line.quantity })) }
            };
        }
        async function eventsFor(order) {
            return (await fixtureDb.query(
                "select id::text,fee_code,amount,quantity,rate,status,invoice_id::text from billing_events where account_name=$1 and source_type='OUTBOUND_ORDER' and source_ref=$2 order by amount desc",
                [company.name, order.orderCode])).rows;
        }

        stage = "unrated shipment";
        const unrated = await stagedOrder("UNRATED");
        assert.equal((await eventsFor(unrated.order)).length, 0);
        const unratedClose = await request(warehouse, unrated.path, unrated.confirmation);
        assert.equal(unratedClose.status, 200);
        assert.equal(unratedClose.data.order.status, "SHIPPED");
        assert.equal(unratedClose.data.billingExceptions?.[0]?.code, "MISSING_BILLING_RATE");
        assert.equal((await eventsFor(unrated.order)).length, 0);

        stage = "rated shipment and replay";
        await fixtureDb.query(
            `insert into owner_billing_rates (account_name,fee_code,rate,is_enabled)
             values ($1,'CARTON_PICK_FEE',5,true),($1,'ADDITIONAL_CARTON_PICK_FEE',2,true),
                    ($1,'SHIPPING_ADMINISTRATION_FEE',80,false)`, [company.name]);
        const rated = await stagedOrder("RATED");
        assert.equal((await eventsFor(rated.order)).length, 0);
        assert.equal((await request(otherWarehouse, rated.path, rated.confirmation)).status, 403);
        const shipped = await request(warehouse, rated.path, rated.confirmation);
        assert.equal(shipped.status, 200);
        assert.equal(shipped.data.order.status, "SHIPPED");
        assert.deepEqual(shipped.data.billingExceptions, []);
        assert.equal(shipped.data.shipmentEmailQueued, false);
        assert.equal(shipped.data.storeShipmentConfirmationQueued, false);
        const events = await eventsFor(rated.order);
        assert.deepEqual(events.map((e) => [e.fee_code, +e.quantity, +e.rate, +e.amount, e.status]),
            [["CARTON_PICK_FEE", 1, 5, 5, "OPEN"], ["ADDITIONAL_CARTON_PICK_FEE", 2, 2, 4, "OPEN"]]);
        assert.equal((await request(warehouse, rated.path, rated.confirmation)).status, 200);
        assert.deepEqual(await eventsFor(rated.order), events);
        assert.equal(Number((await findInventoryLine(fixtureDb, company.name, bin, sku)).quantity), 6);

        stage = "scoped approval and invoice";
        const path = "/api/billing-finance/invoices/from-events";
        const approvalPath = (id) => `/api/billing-finance/billing-events/${id}/status`;
        const ids = events.map((event) => event.id);
        assert.equal((await request(warehouse, path, { billingEventIds: ids })).status, 403);
        assert.equal((await request(unassignedFinance, approvalPath(ids[0]), { status: "approved" })).status, 403);
        assert.equal((await request(unassignedFinance, path, { billingEventIds: ids })).status, 403);
        assert.equal((await request(finance, path, { billingEventIds: [ids[0], "999999999"] })).status, 409);
        assert.deepEqual(await eventsFor(rated.order), events);
        for (const id of ids) {
            const approved = await request(finance, approvalPath(id), { status: "approved" });
            assert.equal(approved.status, 200);
            assert.equal(approved.data.event.status, "approved");
        }
        const requests = [request(finance, path, { billingEventIds: ids }), request(finance, path, { billingEventIds: ids })];
        const first = await requests[0];
        const second = await requests[1];
        assert.deepEqual([first.status, second.status].sort(), [201, 409]);
        const invoice = (first.status === 201 ? first : second).data.invoice;
        assert.equal(invoice.status, "draft");
        assert.equal(invoice.subtotal, 9);
        assert.deepEqual(invoice.lines.map((line) => line.billingEventId).sort(), ids.slice().sort());
        assert.ok((await eventsFor(rated.order)).every((event) => event.status === "invoiced" && event.invoice_id === invoice.id));
        assert.equal((await request(finance, approvalPath(ids[0]), { status: "approved" })).status, 409);
        const invoiceCount = (await fixtureDb.query("select count(*)::int as count from invoices where customer_id=$1", [company.name])).rows[0].count;
        assert.equal(invoiceCount, 1);
        console.log(JSON.stringify({ shipment: "SHIPPED", ratedLines: events.length, draftInvoices: 1, unratedWarning: true,
            duplicateShipmentSafe: true, duplicateInvoiceDenied: true, financeAndCompanyScope: true, inventoryDeductedOncePerOrder: true,
            noEmailQueued: true, shipMs: shipped.elapsedMs, invoiceMs: (first.status === 201 ? first : second).elapsedMs }));
    } catch (error) {
        throw new Error(`Sandbox outbound invoice verification failed at ${stage}: ${error.code || error.name}`);
    } finally {
        if (fixtureDb) await fixtureDb.end();
        if (child?.exitCode === null && child.signalCode === null) {
            const exited = once(child, "exit");
            child.kill("SIGTERM");
            await exited;
        }
        if (createdSchema) await admin.query(`drop schema ${schema} cascade`);
        await admin.end();
        if (createdSchema) console.log(JSON.stringify({ disposableSchemaRemoved: true }));
    }
}

main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
});
