# Alcona / EMO billing handoff intake

Status: implementation spec ingested; not activated.

Source: user-supplied `alcona_emo_wms_billing_setup_2026-11-26.json`, schema 1.1,
SHA-256 `872F6D09BFD6DD3F1B342B076C8F7957D05A06AB532C98BB9F4CE2E24DB40154`.
The original handoff remains the source for provider IDs, historical evidence,
and observed recipients. Ingestion is not approval to bill, draft, or send.

## Implementation order

1. Verify and pin the Alcona operational customer ID and EMO bill-to mapping.
   Keep historical reconciliation separate. Seed the existing Zoho invoice
   index and set an activation watermark before accepting unattended events.
2. Implement durable event intake and acknowledgement after local persistence.
   Record immutable event ID, monotonic version, actual UTC service timestamp,
   both customer IDs, warehouse, source and original-source IDs, final status,
   measured service components, and evidence. Handle correction and
   cancellation as versions of the same event, not new charges.
3. Build the review-only rating and exception workflow. Use actual finalized
   quantities and approved effective rates or overrides, not ordered units,
   notes, or carrier cost. Hold missing shipment proof, missing billable tote
   identity, unsupported lanes, duplicates, and unmatched components. Keep
   manual one-off work out of defaults. Do not bill BOL document fees.
4. Reconcile daily: one invoice line or visible exception per billable
   component; no cross-component or tote/month duplicates; tote opening and
   closing balances reconcile; sent invoices have exactly one verified send
   and matching PDF; voids, credits, corrections, and failures stay visible.
5. Only after distinct activation approval, implement Zoho draft read-back and
   PDF verification and decide the approved sending path. On uncertain create,
   look up by the stable external reference before retry. On uncertain send,
   inspect provider evidence and Zoho state; do not resend automatically.
   Enforce Ontario business-day scheduling without moving invoice or due dates.

Charge identity is bill-to ID + immutable WMS event ID + component ID. Storage
identity is bill-to ID + physical tote ID + calendar month. A corrected sent
invoice goes to amendment or credit review. Use actual departure date for
outbound; group one invoice per shipped order and group inbound charges by
inbound and actual service date. Revisions and partials must reconcile to
their completed source events. Draft, released, staged, cancelled, and
nonbillable internal-transfer records are not chargeable.

## Historical safeguards

- November 1 baseline: **80 billable totes at CAD 14**, already invoiced on
  `INV-000535`. Do not rebill, use the reference text of 92 as quantity, or
  automatically revise that invoice.
- `ORD-002289` is already tied to sent `INV-000555` in the handoff. The
  missing warehouse shipment record in the November workbook is a reconciliation
  exception, not a new charge. The handoff cites manually reviewed POD evidence.
- A blank WMS billing ledger does not prove that a historical event is unbilled
  in Zoho. Check the historical index and source evidence first.

## Acceptance checklist

Run as sandbox fixtures with no live Zoho draft or email side effects.

1. Replay `INB-000248`: reconcile the CAD 8 pallet-in component to
   `INV-000558`; create no invoice.
2. Four heaters received, three installed: reconcile one CAD 135 installation
   line, not four charges.
3. November 14 and 15 maintenance reconcile to `INV-000559` and `INV-000560`
   without repeating receiving or freight.
4. Four standard Nutem outbound pallets produce CAD 32 pallet-out, CAD 12
   weight/photos only when evidenced, and CAD 700 freight, before tax.
5. Staged orders and unshipped `-R` drafts cannot create invoices.
6. The November storage seed uses 80 at CAD 14 and never recreates
   `INV-000535`.
7. Date and quantity corrections preserve charge identity and cannot create a
   duplicate invoice.
8. Simulated uncertain Zoho creation and Graph send reconcile by read-back
   before any retry.
9. Missing actual date, proof, approved rate or recipient, a duplicate, or
   failed outbound verification remains visible in exceptions and blocks send.

## Go-live hold

Confirm the event feed, historical index and watermark, effective rate dates,
physical tote IDs and billable flags, and permanent recipients. Automatic
drafting and sending are both off. The Zoho direct-email safeguard stays in
place: do not call its raw endpoint. A future Zoho-native path needs equivalent
approved snapshot and post-send evidence; using the Graph PDF workflow
automatically requires explicit approval. Prior recipients are evidence only.
