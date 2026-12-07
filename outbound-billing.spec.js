const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { createPortalOrderBillingEvents, createInvoiceFromBillingEvents, nextBillingFinanceDocumentNumber } = require("./server");

function createClient(enabledFees) {
    const events = [];
    return {
        events,
        async query(sql, params = []) {
            if (String(sql).includes("from billing_fee_catalog")) {
                const code = params[1];
                if (!Object.prototype.hasOwnProperty.call(enabledFees, code)) return { rowCount: 0, rows: [] };
                return { rowCount: 1, rows: [{
                    code, category: "Test", name: code, unit_label: "unit",
                    default_rate: 0, is_active: true, owner_rate: enabledFees[code],
                    owner_enabled: true, owner_unit_label: "unit", owner_note: ""
                }] };
            }
            if (String(sql).includes("select * from billing_events where event_key")) {
                const found = events.find((event) => event.event_key === params[0]);
                return found ? { rowCount: 1, rows: [found] } : { rowCount: 0, rows: [] };
            }
            if (String(sql).includes("insert into billing_events")) {
                const existing = events.find((event) => event.event_key === params[0]);
                if (existing) return { rowCount: 0, rows: [] };
                const row = {
                    id: events.length + 1, event_key: params[0], account_name: params[1], fee_code: params[2],
                    fee_category: params[3], fee_name: params[4], unit_label: params[5], quantity: params[6],
                    rate: params[7], amount: params[8], currency_code: params[9], service_date: params[10],
                    source_type: params[11], source_ref: params[12], reference: params[13], note: params[14],
                    metadata: JSON.parse(params[15] || "{}"), status: "OPEN", created_at: new Date(), updated_at: new Date()
                };
                events.push(row);
                return { rowCount: 1, rows: [row] };
            }
            throw new Error(`Unexpected query: ${sql}`);
        }
    };
}

test("shipment completion emits configured operational billing events from actual facts", async () => {
    const enabled = Object.fromEntries([
        "SHIPPING_ADMINISTRATION_FEE", "CARTON_PICK_FEE", "ADDITIONAL_CARTON_PICK_FEE",
        "SHIPPING_LABEL_PRINTING", "BILL_OF_LADING_PREPARATION", "RUSH_ORDER_FEE",
        "CARRIER_BOOKING_COORDINATION", "FREIGHT_CHARGE", "SPECIAL_LABOUR"
    ].map((code) => [code, 1]));
    const client = createClient(enabled);
    const events = await createPortalOrderBillingEvents(client, {
        id: 77,
        orderCode: "ORD-000077",
        accountName: "TEST COMPANY",
        shipmentMethod: "LTL_FREIGHT",
        rushApproved: true,
        outboundFreightCost: 400,
        outboundLabourHours: 2.5,
        lines: [{ id: "1", sku: "SKU-1", quantity: 3, trackingLevel: "CASE" }],
        documents: [
            { documentCategory: "SHIPPING_LABEL" },
            { documentCategory: "SHIPMENT_BOL" }
        ]
    });
    const byCode = Object.fromEntries(events.map((event) => [event.feeCode, event]));
    for (const code of Object.keys(enabled)) assert.ok(byCode[code], `${code} was not created`);
    assert.equal(byCode.FREIGHT_CHARGE.quantity, 400);
    assert.equal(byCode.SPECIAL_LABOUR.quantity, 2.5);
});

test("disabled optional fees do not create billing events", async () => {
    const client = createClient({ SHIPPING_ADMINISTRATION_FEE: 7 });
    const events = await createPortalOrderBillingEvents(client, {
        id: 78, orderCode: "ORD-000078", accountName: "TEST COMPANY",
        shipmentMethod: "PARCEL", rushApproved: true, outboundFreightCost: 50,
        outboundLabourHours: 1, lines: [], documents: []
    });
    assert.deepEqual(events.map((event) => event.feeCode), ["SHIPPING_ADMINISTRATION_FEE"]);
});

test("a shipment without enabled positive rates posts no invoiceable charges and reports the reason", async () => {
    const order = { id: 99, orderCode: "TEST-NO-RATES", accountName: "TEST COMPANY", shipmentMethod: "PARCEL" };
    for (const configured of [{}, { SHIPPING_ADMINISTRATION_FEE: 0 }]) {
        const client = createClient(configured);
        const billingExceptions = [];
        assert.deepEqual(await createPortalOrderBillingEvents(client, order, { billingExceptions }), []);
        assert.equal(client.events.length, 0);
        assert.equal(billingExceptions.length, 1);
        assert.equal(billingExceptions[0].code, "MISSING_BILLING_RATE");
    }
});

test("warehouse billing uses confirmed shipped quantities and stable line identities", async () => {
    const client = createClient({ CARTON_PICK_FEE: 5, ADDITIONAL_CARTON_PICK_FEE: 2 });
    const order = {
        id: 100, orderCode: "TEST-CONFIRMED-QUANTITY", accountName: "TEST COMPANY",
        confirmedShipDate: "2026-11-03", shipmentMethod: "PARCEL",
        lines: [{ id: "1", trackingLevel: "CASE", quantity: 7 }],
        shipmentLines: [{ orderLineId: "1", shippedQuantity: 3 }]
    };
    const charges = await createPortalOrderBillingEvents(client, order, { billingExceptions: [] });
    assert.deepEqual(charges.map(({ quantity, amount, serviceDate }) => [quantity, amount, serviceDate]),
        [[1, 5, "2026-11-03"], [2, 4, "2026-11-03"]]);
    assert.deepEqual(await createPortalOrderBillingEvents(client, order), charges);
    assert.equal(client.events.length, 2);
});

test("invoice generation rejects an incomplete selection before writing anything", async () => {
    let queries = 0;
    const client = { async query(sql, params) {
        queries++;
        assert.match(sql, /invoice_id is null[\s\S]*order by id for update/);
        assert.deepEqual(params, [[11, 12]]);
        return { rowCount: 1, rows: [{ id: 11, account_name: "TEST COMPANY" }] };
    } };
    await assert.rejects(createInvoiceFromBillingEvents(client, { billingEventIds: [11, 12] }), { statusCode: 409 });
    assert.equal(queries, 1);
});

test("invoice numbering takes the ordinary exact lookup and only reconciles a prefix on a collision", async () => {
    for (const collision of [false, true]) {
        let scanCount = 0;
        const client = { async query(sql, params) {
            if (sql.includes("for update")) {
                return { rows: [{ prefix: "INV", next_number: 1, number_padding: 6 }] };
            }
            if (sql.includes("select 1 from invoices")) {
                assert.deepEqual(params, ["INV-000001"]);
                return { rowCount: collision ? 1 : 0 };
            }
            if (sql.includes("max(substring(invoice_number")) {
                scanCount++;
                assert.match(sql, /starts_with\(invoice_number, \$1\)/);
                assert.match(sql, /substring\(invoice_number from \$2::integer\)/);
                assert.deepEqual(params, ["INV-", 5]);
                return { rows: [{ last_number: "1000000" }] };
            }
            assert.match(sql, /update billing_finance_document_sequences/);
            assert.deepEqual(params, ["invoice", collision ? 1000002 : 2]);
        } };
        assert.equal(await nextBillingFinanceDocumentNumber(client, "invoice", "INV"), collision ? "INV-1000001" : "INV-000001");
        assert.equal(scanCount, collision ? 1 : 0);
    }
});

test("finance review offers approval for pending charges and invoice selection only for approved charges", () => {
    const source = fs.readFileSync(require.resolve("./index.html"), "utf8");
    const render = source.match(/        function renderFinanceEvents\(\) \{[\s\S]*?\r?\n        \}/)[0];
    const body = {};
    vm.runInNewContext(`${render}\nrenderFinanceEvents();`, {
        financeEl: (id) => id === "financeEventsBody" ? body : null,
        filteredFinanceRows: (rows) => rows,
        financeState: { billingEvents: [
            { id: "1", status: "pending" }, { id: "2", status: "approved" }, { id: "3", status: "approved", invoiceId: "9" }
        ] },
        attr: String, esc: String, formatDate: String, money: String, formatDecimal: String
    });
    assert.match(body.innerHTML, /value="1" disabled[\s\S]*data-finance-event-approve="1"/);
    assert.match(body.innerHTML, /value="2" ><\/td>/);
    assert.match(body.innerHTML, /value="3" disabled/);
    assert.doesNotMatch(body.innerHTML, /data-finance-event-approve="[23]"/);
});
