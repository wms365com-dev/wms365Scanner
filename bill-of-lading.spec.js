const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const {
    getPortalOrderBolShipmentEntries,
    getPortalOrderBillOfLadingReadiness,
    buildPortalOrderBillOfLadingPdfAttachment,
    preparePortalOrderBillOfLading
} = require("./server.js");

function stagedFreightOrder(overrides = {}) {
    return {
        id: "9001",
        orderCode: "ORD-TEST-BOL-001",
        accountName: "WMS365 TEST COMPANY",
        status: "STAGED",
        poNumber: "PO-TEST-001",
        shippingReference: "TEST-BOL",
        requestedShipDate: "2026-09-03",
        shipmentMethod: "LTL_FREIGHT",
        shippedCarrierName: "Day & Ross",
        shippedTrackingReference: "PRO-TEST-100",
        shipToName: "Test Receiving",
        shipToAddress1: "100 Test Avenue",
        shipToCity: "Toronto",
        shipToState: "ON",
        shipToPostalCode: "M1M 1M1",
        shipToCountry: "Canada",
        fulfillmentLocationId: "101",
        fulfillmentLocationCode: "TEST-WH",
        fulfillmentLocationName: "WMS365 Test Warehouse",
        fulfillmentPartnerName: "WMS365 Test Warehouse",
        fulfillmentAddress1: "200 Warehouse Road",
        fulfillmentCity: "Mississauga",
        fulfillmentState: "ON",
        fulfillmentPostalCode: "L5T 1A1",
        fulfillmentCountry: "Canada",
        outboundPallets: { totalPalletsOut: 2 },
        routingTotalWeight: 1200,
        routingWeightUom: "LB",
        routingRequestedDeliveryDate: "2026-09-03",
        lines: [{
            id: "1",
            lineNumber: 1,
            sku: "TEST-SKU",
            description: "Test Product",
            quantity: 20,
            trackingLevel: "CASE",
            pickLocations: []
        }],
        warehouseShipments: [{
            id: "501",
            externalId: "SHP-ORD-TEST-BOL-001-101",
            status: "STAGED",
            warehouse: { id: "101", code: "TEST-WH", name: "WMS365 Test Warehouse" },
            shipmentMethod: "LTL_FREIGHT",
            carrier: "Day & Ross",
            trackingReference: "PRO-TEST-100",
            bolReference: "BOL-ORD-TEST-BOL-001",
            pallets: { total: 2 },
            totalWeight: 1200,
            weightUom: "LB",
            deliveryDate: "2026-09-03"
        }],
        ...overrides
    };
}

test("BOL readiness requires a staged order", () => {
    const readiness = getPortalOrderBillOfLadingReadiness(stagedFreightOrder({ status: "PICKED" }));
    assert.equal(readiness.ready, false);
    assert.match(readiness.missingFields.join(" | "), /status must be STAGED/i);
});

test("BOL readiness identifies missing carrier, pallet count, weight, and delivery date", () => {
    const order = stagedFreightOrder();
    order.warehouseShipments[0] = {
        ...order.warehouseShipments[0],
        carrier: "",
        pallets: { total: 0 },
        totalWeight: null,
        deliveryDate: ""
    };
    order.shippedCarrierName = "";
    order.outboundPallets = { totalPalletsOut: 0 };
    order.routingTotalWeight = null;
    order.routingRequestedDeliveryDate = "";
    order.requestedShipDate = "";
    const missing = getPortalOrderBillOfLadingReadiness(order).missingFields.join(" | ");
    assert.match(missing, /Carrier/);
    assert.match(missing, /Total pallets/);
    assert.match(missing, /Total shipment weight/);
    assert.match(missing, /Delivery or requested ship date/);
});

test("parcel shipments cannot generate a BOL", () => {
    const order = stagedFreightOrder({ shipmentMethod: "PARCEL" });
    order.warehouseShipments[0].shipmentMethod = "PARCEL";
    const readiness = getPortalOrderBillOfLadingReadiness(order);
    assert.equal(readiness.ready, false);
    assert.match(readiness.missingFields.join(" | "), /parcel shipments do not use a BOL/i);
});

test("valid staged freight order is ready and produces a branded PDF", () => {
    const order = stagedFreightOrder();
    const readiness = getPortalOrderBillOfLadingReadiness(order);
    assert.equal(readiness.ready, true);
    const attachment = buildPortalOrderBillOfLadingPdfAttachment(order);
    assert.equal(attachment.contentType, "application/pdf");
    assert.match(attachment.filename, /bill-of-lading\.pdf$/);
    assert.equal(attachment.content.subarray(0, 4).toString(), "%PDF");
    const pdfText = attachment.content.toString("utf8");
    assert.match(pdfText, /STRAIGHT BILL OF LADING/);
    assert.match(pdfText, /WMS365 \| wms365\.co/);
    assert.match(pdfText, /Day & Ross/);
    assert.match(pdfText, /ORD-TEST-BOL-001/);
});

test("only Alcona BOLs omit the instructions section without changing order notes", () => {
    const orderNotes = "TEST INTERNAL ORDER NOTES";
    for (const [accountName, omit] of [["ALCONA TRADING LTD", true], ["ALCONA TRADING LTD EAST", false]]) {
        const order = stagedFreightOrder({ accountName, orderNotes });
        const pdf = buildPortalOrderBillOfLadingPdfAttachment(order).content.toString("utf8");
        assert.equal(pdf.includes("SPECIAL INSTRUCTIONS"), !omit);
        assert.equal(pdf.includes(orderNotes), !omit);
        assert.match(pdf, /PICKUP CERTIFICATION AND DELIVERY RECEIPT/);
        assert.equal(order.orderNotes, orderNotes);
    }
});

test("split orders preserve separate warehouse shipment weights and BOL pages", () => {
    const order = stagedFreightOrder();
    order.lines = [
        {
            id: "1", lineNumber: 1, sku: "TEST-A", description: "Test A", quantity: 8, trackingLevel: "CASE",
            pickLocations: [{
                location: "A01", quantity: 8, fulfillmentLocationId: "101", fulfillmentLocationCode: "TEST-A",
                fulfillmentLocationName: "Test Warehouse A", fulfillmentAddress1: "1 Alpha Road",
                fulfillmentCity: "Toronto", fulfillmentState: "ON", fulfillmentPostalCode: "M1A 1A1", fulfillmentCountry: "Canada"
            }]
        },
        {
            id: "2", lineNumber: 2, sku: "TEST-B", description: "Test B", quantity: 12, trackingLevel: "CASE",
            pickLocations: [{
                location: "B01", quantity: 12, fulfillmentLocationId: "102", fulfillmentLocationCode: "TEST-B",
                fulfillmentLocationName: "Test Warehouse B", fulfillmentAddress1: "2 Beta Road",
                fulfillmentCity: "Mississauga", fulfillmentState: "ON", fulfillmentPostalCode: "L5B 2B2", fulfillmentCountry: "Canada"
            }]
        }
    ];
    order.warehouseShipments = [
        { ...order.warehouseShipments[0], id: "501", warehouse: { id: "101", code: "TEST-A", name: "Test Warehouse A" }, pallets: { total: 1 }, totalWeight: 500, bolReference: "BOL-A" },
        { ...order.warehouseShipments[0], id: "502", externalId: "SHP-B", warehouse: { id: "102", code: "TEST-B", name: "Test Warehouse B" }, pallets: { total: 2 }, totalWeight: 900, bolReference: "BOL-B" }
    ];
    const shipments = getPortalOrderBolShipmentEntries(order);
    assert.deepEqual(shipments.map((shipment) => shipment.totalWeight), [500, 900]);
    assert.deepEqual(shipments.map((shipment) => shipment.totalPallets), [1, 2]);
    const attachment = buildPortalOrderBillOfLadingPdfAttachment(order);
    assert.equal((attachment.content.toString("utf8").match(/STRAIGHT BILL OF LADING/g) || []).length, 2);
});

test("Alcona BOLs always render shipment weights in kilograms", () => {
    const order = stagedFreightOrder({
        accountName: "ALCONA TRADING LTD",
        routingTotalWeight: 9290,
        routingWeightUom: "LB",
        pickedPalletDetails: [
            { palletNumber: 1, location: "TEST-A", weight: 2324, weightUom: "LB" },
            { palletNumber: 2, location: "TEST-B", weight: 2325, weightUom: "LB" },
            { palletNumber: 3, location: "TEST-C", weight: 2321, weightUom: "LB" },
            { palletNumber: 4, location: "TEST-D", weight: 2320, weightUom: "LB" }
        ]
    });
    order.warehouseShipments[0] = {
        ...order.warehouseShipments[0],
        pallets: { total: 4 },
        totalWeight: 9290,
        weightUom: "LB"
    };
    const [shipment] = getPortalOrderBolShipmentEntries(order);
    assert.equal(shipment.weightUom, "KG");
    assert.equal(shipment.totalWeight, 4213.873);
    const pdfText = buildPortalOrderBillOfLadingPdfAttachment(order).content.toString("utf8");
    assert.match(pdfText, /4,213\.9 KG/);
    assert.doesNotMatch(pdfText, /9,290\.0 LB/);
});

test("non-Alcona BOLs preserve their configured pound unit", () => {
    const [shipment] = getPortalOrderBolShipmentEntries(stagedFreightOrder());
    assert.equal(shipment.weightUom, "LB");
    assert.equal(shipment.totalWeight, 1200);
});

test("a routed order's BOL uses the shipment weight instead of the booked weight", () => {
    const order = stagedFreightOrder({
        routedAt: "2026-09-01T14:00:00Z",
        routingWeightUom: "KG",
        routingTotalWeight: 500
    });
    order.warehouseShipments[0].totalWeight = 1250;
    const [shipment] = getPortalOrderBolShipmentEntries(order);
    assert.equal(shipment.weightUom, "KG");
    assert.equal(shipment.totalWeight, 566.99);
    const pdf = buildPortalOrderBillOfLadingPdfAttachment(order).content.toString("utf8");
    assert.match(pdf, /567\.0 KG/);
    assert.doesNotMatch(pdf, /500\.0 KG/);
    assert.equal(order.routingTotalWeight, 500);
});

test("BOL preparation writes actual shipment values but only updates the routing fallback before routing", async () => {
    const order = stagedFreightOrder({ routedAt: "2026-09-01T14:00:00Z" });
    const shipment = {
        id: 501, order_id: 9001, account_name: order.accountName,
        status: "STAGED", shipment_method: "LTL_FREIGHT", carrier_name: "Day & Ross",
        total_pallets: 2, total_weight: 1200, weight_uom: "LB", delivery_date: "2026-09-03"
    };
    let orderUpdate;
    const client = {
        async query(sql, args) {
            if (sql.includes("update warehouse_shipments")) {
                assert.match(sql, /where id=\$1 and order_id=\$2 and account_name=\$3 and status='STAGED' and shipment_method=\$11/);
                assert.doesNotMatch(sql.split("where")[0], /shipment_method\s*=|\bstatus\s*=/i);
                [shipment.total_weight, shipment.weight_uom, shipment.delivery_date] = args.slice(7, 10);
                return { rows: [{ shipment_code: "SHP-TEST-001" }], rowCount: 1 };
            } else if (sql.includes("select * from warehouse_shipments where order_id")) {
                return { rows: [shipment] };
            } else if (sql.includes("update portal_orders")) {
                orderUpdate = { sql, args };
            } else {
                assert.match(sql, /insert into activity_log/);
            }
            return { rows: [] };
        }
    };
    await preparePortalOrderBillOfLading(client, order, order, {
        shipments: [{ shipmentId: "501", totalPallets: 2, totalWeight: 570, weightUom: "KG", deliveryDate: "2026-09-04" }]
    });
    assert.deepEqual([shipment.total_weight, shipment.weight_uom, shipment.delivery_date], [570, "KG", "2026-09-04"]);
    assert.deepEqual(orderUpdate.args.slice(4), [570, "KG", "2026-09-04"]);
    assert.doesNotMatch(orderUpdate.sql, /shipment_method\s*=/i);
    for (const [column, parameter] of [["routing_total_weight", 5], ["routing_weight_uom", 6], ["routing_requested_delivery_date", 7]]) {
        assert.ok(orderUpdate.sql.includes(`${column}=case when routed_at is null then $${parameter} else ${column} end`));
    }
});

test("BOL cannot convert a parcel or change the classification of staged freight", async () => {
    const client = { async query() { assert.fail("A shipment method conflict must fail before changing any record"); } };
    const freight = stagedFreightOrder();
    await assert.rejects(preparePortalOrderBillOfLading(client, freight, freight, {
        shipments: [{ shipmentId: "501", shipmentMethod: "FTL_FREIGHT" }]
    }), { statusCode: 409 });
    const parcel = stagedFreightOrder({ shipmentMethod: "PARCEL" });
    assert.equal(getPortalOrderBillOfLadingReadiness(parcel).ready, false);
    await assert.rejects(preparePortalOrderBillOfLading(client, parcel, parcel, {
        shipments: [{ shipmentId: "501", shipmentMethod: "LTL_FREIGHT" }]
    }), { statusCode: 400 });
    const parcelShipment = stagedFreightOrder();
    parcelShipment.warehouseShipments[0].shipmentMethod = "PARCEL";
    await assert.rejects(preparePortalOrderBillOfLading(client, parcelShipment, parcelShipment, {
        shipments: [{ shipmentId: "501", shipment_method: "LTL_FREIGHT" }]
    }), { statusCode: 400 });
});

test("a concurrently modified shipment stops BOL preparation before the order is written", async () => {
    const order = stagedFreightOrder();
    let calls = 0;
    const client = {
        async query(sql) {
            calls++;
            assert.match(sql, /update warehouse_shipments/);
            return { rowCount: 0, rows: [] };
        }
    };
    await assert.rejects(preparePortalOrderBillOfLading(client, order, order, {
        shipments: [{ shipmentId: "501", totalPallets: 2, totalWeight: 570, weightUom: "KG", deliveryDate: "2026-09-04" }]
    }), { statusCode: 409 });
    assert.equal(calls, 1);
});

test("the BOL form renders the saved freight type without an editable shipment method", () => {
    const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
    const source = html.match(/        function renderOrderBolShipmentFields\(order\) \{[\s\S]*?\r?\n        \}/)?.[0];
    assert.ok(source, "Expected the BOL field renderer");
    const context = {
        ui: { orderBolShipmentFields: {} },
        normalizeShipmentMethod: (value) => value,
        esc: String,
        attr: String,
        TRACKABLE_CARRIER_OPTIONS: ["Day & Ross"],
        order: stagedFreightOrder()
    };
    vm.runInNewContext(`${source}\nrenderOrderBolShipmentFields(order);`, context);
    const fields = context.ui.orderBolShipmentFields.innerHTML;
    assert.match(fields, /<strong>LTL freight<\/strong>/);
    assert.match(fields, /data-bol-carrier[^>]*value="Day & Ross"/);
    assert.doesNotMatch(fields, /data-bol-shipment-method/);
});

test("BOL preparation rejects a shipment outside warehouse scope before querying", async () => {
    const order = stagedFreightOrder();
    const client = { async query() { assert.fail("No database write may follow an out-of-scope shipment"); } };
    await assert.rejects(preparePortalOrderBillOfLading(client, order, order, {
        shipments: [{ shipmentId: "999" }]
    }), /outside your assigned warehouse/);
});

test("BOL routes and UI preserve warehouse access controls and staged-only visibility", () => {
    const server = fs.readFileSync(path.join(__dirname, "server.js"), "utf8");
    const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
    assert.match(server, /portal-orders\/:id\/bill-of-lading\/prepare[\s\S]*?assertAppUserCustomerWarehouseAccess/);
    assert.match(server, /portal-orders\/:id\/bill-of-lading\.pdf[\s\S]*?assertAppUserCustomerWarehouseAccess/);
    assert.match(server, /scopePortalOrderToFulfillmentLocationIds[\s\S]*?buildPortalOrderBillOfLadingPdfAttachment/);
    assert.match(
        server,
        /portal_order_print_events_document_type_check check \(document_type in \('PICK_TICKET', 'PACKING_SLIP', 'UCC128_LABELS', 'BILL_OF_LADING'\)\)/,
        "the production print-event constraint must accept BOL audit records"
    );
    assert.match(html, /id="salesOrderCommandBolBtn"[^>]*hidden/);
    assert.match(html, /order\.status === "STAGED"[^\n]*data-generate-bol/);
    assert.match(html, /id="orderBolModal"/);
    assert.match(html, /bill-of-lading\/prepare/);
    assert.doesNotMatch(html, /data-bol-shipment-method/);
    assert.match(html, /if \(isParcelOrderForBol\(order\)\)/);
    assert.match(html, /openWarehouseOrderBolModal[\s\S]*?orderBolModal\.classList\.remove\("hidden"\)[\s\S]*?requestPortalOrderDetail\(orderId\)/);
    assert.match(html, /saveAndGenerateWarehouseOrderBol[\s\S]*?openWarehouseDocumentPreview\(\{[\s\S]*?bill-of-lading\.pdf/);
    assert.doesNotMatch(html, /saveAndGenerateWarehouseOrderBol[\s\S]*?window\.open\("about:blank"/);
    assert.match(
        html,
        /#orderRoutingDraftModal,\s*#orderBolModal\s*\{\s*z-index:\s*4100;/,
        "BOL and routing dialogs must render above the desktop sales-order window"
    );
});
