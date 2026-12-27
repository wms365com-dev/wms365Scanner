const { Client } = require("pg");
const { spawn } = require("node:child_process");
const crypto = require("node:crypto");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function stopChild(child) {
    if (child.exitCode != null) return;
    child.kill("SIGTERM");
    await Promise.race([
        new Promise((resolve) => child.once("exit", resolve)),
        sleep(5000)
    ]);
    if (child.exitCode == null) {
        child.kill("SIGKILL");
        await Promise.race([
            new Promise((resolve) => child.once("exit", resolve)),
            sleep(5000)
        ]);
    }
}

async function main() {
    const connectionString = process.env.DATABASE_URL || process.env.DATABASE_PRIVATE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is required.");
    const verifyReceivingUpgrade = process.argv.includes("--verify-receiving-upgrade");
    const verifyShopifyImport = process.argv.includes("--verify-shopify-import");
    if (verifyReceivingUpgrade && (process.env.RAILWAY_ENVIRONMENT_NAME !== "customer-sandbox"
        || process.env.RAILWAY_SERVICE_NAME !== "wms365-sandbox"
        || new URL(connectionString).hostname !== "postgres-xihr.railway.internal"
        || process.env.WMS365_SANDBOX_EXTERNAL_SIDE_EFFECTS_DISABLED !== "true")) {
        throw new Error("Receiving upgrade verification requires the isolated sandbox with notifications disabled.");
    }
    if (verifyShopifyImport) {
        const { requireSandboxConfiguration } = require("./scripts/verify-test-company-authenticated-task-scope");
        const sandbox = requireSandboxConfiguration();
        if (new URL(connectionString).href !== new URL(sandbox.connectionString).href) {
            throw new Error("Shopify import verification requires the pinned private sandbox database connection.");
        }
    }
    const schema = `wms365_boot_${crypto.randomBytes(6).toString("hex")}`;
    const admin = new Client({ connectionString, ssl: { rejectUnauthorized: false } });
    await admin.connect();
    if (verifyShopifyImport) {
        const { requireDesignatedTestCompany } = require("./scripts/designated-test-company");
        try {
            await requireDesignatedTestCompany(admin);
        } catch (error) {
            await admin.end();
            throw error;
        }
    }
    const lockResult = await admin.query(
        "select pg_try_advisory_lock(hashtext('wms365_fresh_database_boot')) as acquired"
    );
    if (!lockResult.rows[0]?.acquired) {
        await admin.end();
        throw new Error("Another fresh-database boot verification is already running.");
    }
    const staleSchemas = await admin.query(
        "select nspname from pg_namespace where nspname like 'wms365_boot_%'"
    );
    for (const row of staleSchemas.rows) {
        if (!/^wms365_boot_[a-f0-9]+$/.test(row.nspname)) continue;
        await admin.query(`drop schema if exists ${row.nspname} cascade`);
    }
    await admin.query(`create schema ${schema}`);

    const isolatedUrl = new URL(connectionString);
    isolatedUrl.searchParams.set("options", `-c search_path=${schema}`);
    const port = 18000 + crypto.randomInt(1000);
    const child = spawn(process.execPath, ["server.js"], {
        cwd: process.cwd(),
        env: {
            ...process.env,
            DATABASE_URL: isolatedUrl.toString(),
            DATABASE_PRIVATE_URL: "",
            PORT: String(port),
            WAREHOUSE_BILLING_EMAIL_ENABLED: "false"
        },
        stdio: ["ignore", "pipe", "pipe"]
    });
    let output = "";
    child.stdout.on("data", (chunk) => { output += chunk.toString(); });
    child.stderr.on("data", (chunk) => { output += chunk.toString(); });

    try {
        let healthy = false;
        for (let attempt = 0; attempt < 240; attempt += 1) {
            if (child.exitCode != null) break;
            try {
                const response = await fetch(`http://127.0.0.1:${port}/api/health`);
                const payload = await response.json();
                if (response.ok && payload?.ok === true && payload?.databaseSchemaInitialized === true) {
                    healthy = true;
                    break;
                }
            } catch (_error) {
                // Startup is still applying the isolated boot schema.
            }
            await sleep(1000);
        }
        if (!healthy) throw new Error(`Fresh database boot did not become healthy.\n${output.slice(-4000)}`);
        const checks = await admin.query(
            `select
                to_regclass($1) is not null as inventory,
                to_regclass($2) is not null as shipments,
                to_regclass($3) is not null as jobs,
                to_regclass($4) is not null as approvals,
                to_regclass($5) is not null as billing_snapshots,
                to_regclass($6) is not null as ship_to_addresses,
                to_regclass($10) is not null as shipment_billing_email_settings,
                not exists (
                    select 1 from unnest($8::text[]) as tracking(name)
                    where to_regclass(format('%I.%I', $7::text, tracking.name)) is null
                ) as shopify_tracking,
                not exists (
                    select 1 from unnest($9::text[]) as notification(name)
                    where to_regclass(format('%I.%I', $7::text, notification.name)) is null
                ) as shopify_delivery_notifications,
                exists (
                    select 1 from information_schema.columns
                    where table_schema = $7 and table_name = 'portal_orders' and column_name = 'ship_to_address_status'
                ) as address_status`,
            [
                `${schema}.inventory_transactions`,
                `${schema}.warehouse_shipments`,
                `${schema}.async_jobs`,
                `${schema}.partner_api_approvals`,
                `${schema}.storage_billing_snapshots`,
                `${schema}.portal_ship_to_addresses`,
                schema,
                ["shopify_tracking_fulfillments", "shopify_tracking_packages", "shopify_tracking_outbox",
                    "shopify_tracking_corrections", "shopify_tracking_order_contacts"],
                ["shopify_delivery_notification_settings", "shopify_delivery_notification_native_reviews",
                    "shopify_delivery_notification_review_audit", "shopify_delivery_notification_outbox",
                    "shopify_delivery_outbox_pending", "shopify_delivery_outbox_lease", "shopify_delivery_outbox_scope"],
                `${schema}.company_shipment_billing_email_settings`
            ]
        );
        const failed = Object.entries(checks.rows[0]).filter(([, value]) => value !== true);
        if (failed.length) throw new Error(`Fresh boot missing: ${failed.map(([name]) => name).join(", ")}`);
        if (verifyShopifyImport) {
            const { verifyShopifyImportWorkflow } = require("./scripts/verify-test-company-shopify-import");
            const isolated = new Client({ connectionString: isolatedUrl.toString(), ssl: { rejectUnauthorized: false } });
            await isolated.connect();
            try {
                await verifyShopifyImportWorkflow(isolated, schema, port);
            } finally {
                await isolated.end();
            }
        }
        if (verifyReceivingUpgrade) {
            await stopChild(child);
            const {
                DATABASE_SCHEMA_VERSION, databaseSchemaContractIsCurrent, applyPendingAdditiveMigrations
            } = require("./server");
            const isolated = new Client({ connectionString: isolatedUrl.toString(), ssl: { rejectUnauthorized: false } });
            await isolated.connect();
            try {
                if ((await isolated.query("select current_schema() as name")).rows[0]?.name !== schema) {
                    throw new Error("Temporary schema identity mismatch.");
                }
                await isolated.query("alter table company_fulfillment_locations drop column default_receiving_bin, drop column default_pickable_bin");
                await isolated.query("delete from wms365_schema_versions where version = $1", [DATABASE_SCHEMA_VERSION]);
                if (await databaseSchemaContractIsCurrent(isolated)) throw new Error("Legacy schema incorrectly marked ready.");
                if (!await applyPendingAdditiveMigrations(isolated)) throw new Error("Receiving upgrade migration did not run.");
                if (!await databaseSchemaContractIsCurrent(isolated)) throw new Error("Upgraded schema is not ready.");
                console.log(JSON.stringify({ receivingUpgrade: true, legacyRejected: true, upgradedReady: true }));
            } finally {
                await isolated.end();
            }
        }
        console.log(JSON.stringify({ freshBoot: true, schemaControls: checks.rows[0] }));
    } finally {
        await stopChild(child);
        await admin.query(`drop schema if exists ${schema} cascade`);
        await admin.query("select pg_advisory_unlock(hashtext('wms365_fresh_database_boot'))");
        await admin.end();
    }
}

main().catch((error) => {
    console.error(error.message || error);
    process.exitCode = 1;
});
