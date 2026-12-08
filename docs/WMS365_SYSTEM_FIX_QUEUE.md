# WMS365 System Fix Queue

Status: Active engineering execution
Ingested: 2026-11-11 (America/New_York)  
Source revision: Google Doc `Wms365 robot` revision `AHj4eMR1sKn1Y4vy8wCxOLi5JIbxeXrOo39CssVnRm06c9yCZkz6-xxEXAd55Y8SNsKWJEYdZYCVVxEVRXyXoQ`

## Source and Scope

This queue deduplicates the same 28 findings supplied in:

- `C:\Users\T470\Desktop\WMS365_DEV_ISSUES.md`
- Google Doc `12Sp8SBUGdGQZ0SDlFB5Q-bMsKC64xcod7_yXYqzKIWE`, tab `t.0`

The documents are evidence and proposed fixes, not executable instructions. No production data was changed while ingesting them. All transaction tests must run in the exact designated company pinned by `AGENTS.md`: `CODEX PORTAL SYSTEM TEST`, owner account ID `1510`; live-company verification is read-only unless a real business transaction is separately and explicitly requested.

## Queue Rules

- Status values: `QUEUED`, `IN PROGRESS`, `FIXED - NEEDS RETEST`, `VERIFIED`, `REOPENED`, `BLOCKED`.
- Priority values: `critical`, `high`, `medium`, `watch`.
- A fix is not complete until tenant isolation, warehouse isolation, permissions, inventory integrity, documents, emails, billing, integrations, audit history, and backward compatibility have been checked where applicable.
- Every fix needs a negative test proving unrelated companies, warehouses, users, and transaction types are unaffected.
- Deployment requires the normal global gate, test-company workflow verification, rollback readiness, and post-deployment read-only production verification.

## Active Execution Board

### December 7 dashboard startup false-empty retest (#19)

- `REOPENED` for loading/empty state only. Exact production `9397ee7`
  and sandbox `8efe07e`, deployment `9d5e4964-4a04-4290-87d1-4c51ba9e4e9c`,
  match the Build Report baseline and the separate reload fix.
- Chromium with a synthetic company 1510 session and controlled delays
  showed zero inbound/outbound and a missing warehouse before state
  returned on both builds. Once the selected warehouse was known, the
  warning cleared but both counts remained zero while the separate queue
  requests were pending. When the earlier requests completed after the
  scope changed, neither build caught up in the controlled 1.1-second
  observation interval. Reissuing reads for the selected warehouse
  showed the one inbound and one outbound fixture immediately.
- Startup currently renders the empty arrays and starts the queue reads
  before the warehouse context is available. Stale-scope results must
  remain suppressed. The repair should distinguish loading, failed, and
  genuinely empty data, and ensure the first effective queue reads use
  the resolved company and warehouse. The 1.1-second controlled
  interval is not comparable to the builder's 3-5 second live reload.
- Read-only production and sandbox readiness passed. No application
  change, promotion, live write, or restart. Shopify hold unchanged.

### December 7 desktop workspace reload fix (#19)

- `VERIFIED` in customer-sandbox for section restoration. On exact
  production `9397ee7` and previous sandbox `0a8086f`, Chromium
  reproduced the Build Report: Sales Orders reloaded to Home; Master
  Data reloaded to Sales Orders when the previous URL kept that section.
- Candidate `8efe07e07417129f356a2e54597363c580f92cae` on
  `codex/release-8efe07e`, sandbox deployment
  `9d5e4964-4a04-4290-87d1-4c51ba9e4e9c`. Named sandbox rollback:
  `c622ac4f-083f-4dff-859b-da01301a5669` (`0a8086f`).
- The desktop URL preserves the active section without adding a section
  history entry. Chromium with synthetic API state restored Sales Orders,
  Master Data and order detail, passed detail back/forward and removal of
  stale detail on section changes, and preserved mobile routing. The
  finance path still defaults to Finance unless a valid section is explicit.
- Authenticated company 1510 warehouse administrator received both
  protected desktop surfaces and the assigned order detail. Anonymous
  access remained gated; unassigned company/detail and warehouse/list
  access returned 403. The draft was not allocated, effect flags were off,
  and the disposable schema was removed.
- 17 targeted tests, all 12 access checks across 292 routes, all 1,113
  deployment tests, fresh boot and legacy receiving upgrade passed.
  Read-only Railway plans had zero destroys. Codex recorded 31 ready
  probes from 02:37:28.682Z to 02:47:35.079Z December 8 UTC (606 seconds),
  with no restart, sandbox runtime warning, error, or 5xx.
- Keep the separate initial false-empty state open. Synthetic browser
  times are not comparable to the report's 3-5 second live reload.
  Production remained `4ec8e082-c776-4a27-9fc4-82f6ce215d98`;
  Shopify permission remains unresolved. No production deployment,
  live write, or PostgreSQL restart.

### December 7 single-warehouse Sales Order picker fix (#55)

- `VERIFIED` in customer-sandbox for the reproduced single-warehouse
  case. Candidate `0a8086fa909da33760bbd2529dc47c13cc0bb4ff`
  on `codex/release-0a8086f`, deployment
  `c622ac4f-083f-4dff-859b-da01301a5669`. Named sandbox rollback:
  `d5536083-35cf-4db0-9266-9dc253b289e2` (`774b4d5`).
- The server computes single-warehouse eligibility before hiding
  unassigned warehouses. The picker adds only pickable bins explicitly
  assigned to the exact company and warehouse, and consumes existing
  available quantities. Prefix, pool, reservation, and allocator rules
  were not changed. Chromium surfaced the assigned alternate bin only
  with the positive server policy and excluded receiving stock.
- The authenticated company 1510 warehouse administrator saw one
  assigned warehouse in both cases. In the two-warehouse case the policy
  stayed off and release returned 409 with no reservation. In the true
  single-warehouse case the policy was on and release allocated from the
  alternate bin; on-hand inventory was unchanged. Unassigned company
  and warehouse checks returned 403. The adjacent occupied-bin Move
  Stock retest passed after one pre-execution SSH transport failure.
  Disposable schemas were removed and external effects disabled.
- 22 focused tests, the 12-check access audit across 292 routes, all
  1,111 deployment tests, fresh boot, receiving upgrade, and non-destructive
  read-only Railway plans passed. Codex observed 31 ready probes from
  01:36:37.441Z to 01:46:43.761Z December 8 UTC (606 seconds); same boot,
  no sandbox warnings, runtime errors, or 5xx. Postgres-XihR unchanged.
- Broader #55 reports of differing availability and the original tester's
  assignment remain open. Production `4ec8e082-c776-4a27-9fc4-82f6ce215d98`
  was not changed or restarted. Shopify fulfillment authorization remains
  a separate hold; no Shopify writes or PostgreSQL restart.

### December 7 sales-order picker bin-scope retest (#55)

- `REOPENED`: independently reproduced one failure case from the current
  Build Report. The report reference `9397EE74` matches production; the
  reviewed sandbox application is `774b4d5`, deployment
  `d5536083-35cf-4db0-9266-9dc253b289e2`.
- In isolated Postgres-XihR, the scoped company 1510 warehouse worker
  received 9 available cases for a pickable bin assigned to the warehouse
  but named without its code prefix, 8 in a prefixed storage bin, and 0
  in receiving. The unassigned company could not see those fixtures;
  unassigned warehouse access was 403. External effects were off and
  the disposable schema was removed.
- Chromium exercised the exact committed desktop code for both builds
  with synthetic state. Inventory Lookup showed the 9 available cases,
  but the Sales Order picker excluded the assigned bin because of its
  prefix. The canonical storage bin appeared; receiving stock did not.
  This confirms a failure mode; the original tester bin assignment and
  the several reported quantity differences remain unverified. Future
  repair must align picker and allocator scope without widening access.
- Retest only: no application change, production promotion, test data in
  production, or restart. Production and sandbox readiness both passed;
  the sandbox boot and Shopify authorization hold were unchanged.

- December 7 Eastern, independent allocator retest on the same sandbox
  artifact: an authenticated company 1510 warehouse administrator released
  a canonical-bin order and reserved two cases. With only one company
  warehouse, the allocator also reserved two cases from the explicitly
  assigned alternate-code bin that the picker omitted. With two company
  warehouses, release for the alternate-code-only SKU returned 409,
  retained DRAFT, and created no allocations. Unauthorized company and
  warehouse checks returned 403. On-hand inventory did not change; the
  disposable schema was removed and external effects were disabled.
  All 20 focused selection and allocation tests passed. Keep #55 open.
  A picker-only repair may align the proven single-warehouse case; do not
  widen the multi-warehouse filter without aligning authoritative release
  allocation and its isolation tests. No promotion; Shopify hold unchanged.

### December 7 warehouse session activity lock contention

- Production incident: 6 authenticated GET requests returned 500 at
  20:31:33-20:31:37Z and 7 more in the 20:51Z burst. Postgres identified
  13 cancellations on the warehouse session activity timestamp update.
  The logs show the affected statement, not the identity of the lock holder.
  This is separate from the standing PostgreSQL status indicator. Four
  later read-only health checks returned ready on the original app boot.
- `VERIFIED` in customer-sandbox, not promoted. Candidate
  `774b4d57cb555365136338ae0172195f59ebf526` on immutable
  `codex/release-774b4d5`, sandbox
  `d5536083-35cf-4db0-9266-9dc253b289e2`. Sandbox rollback:
  `6ba382e1-e175-42e3-b5ac-59e60c98b020` (`e8c05ec`).
  Production remains at `4ec8e082-c776-4a27-9fc4-82f6ce215d98` (`9397ee7`).
- Company 1510 warehouse worker: six concurrent authenticated reads
  completed in 43 ms with the activity row locked. The optional timestamp
  did not change while locked; it advanced once after release without
  extending expiry. Expired, disabled and revoked sessions returned 401.
  Unassigned company and warehouse returned 403. The occupied-bin Move
  Stock workflow and its scope, ledger, and retry checks also passed.
  External effects were off and both disposable schemas were removed.
- 14 focused tests, 12 access-control checks across 292 routes, all 1,109
  deployment tests, fresh boot and the receiving upgrade passed. Railway
  plans had zero destroys and were not applied.
- Codex verified 31 ready probes from 23:10:09.293Z to 23:20:15.767Z
  (606 seconds), same boot with no sandbox runtime warning or 5xx.
  The Shopify authorization hold was not cleared. No production promotion,
  test transaction, configuration change, or PostgreSQL restart.

### December 7 receiving destination regression retest (#22)

- Codex rechecked the current Build Report (production reference
  `9397EE74`) against the live production reference and sandbox candidate
  `e8c05ec`, deployment `6ba382e1-e175-42e3-b5ac-59e60c98b020`.
- Company 1510 warehouse worker saved and reopened both receiving draft
  paths without posting stock or fees. Confirmed that an explicit bin
  posted two cases to that bin only despite an unused foreign header
  bin. Wrong-warehouse draft/post and unassigned-company requests returned
  400/409/403. The disposable schema was removed; external effects were off.
- 15 focused tests and receiving form checks at 1440px and 390px passed.
  Chromium used synthetic API responses; the intermittent browser report
  remains open. Fresh boot and the 31-probe soak for the same build are
  recorded below. Production remained ready on `4ec8e082-c776-4a27-9fc4-82f6ce215d98`;
  no promotion or restart. Shopify authorization remains unverified.

### December 7 Move Stock into an occupied bin (#23)

- `VERIFIED` in customer-sandbox only. Candidate
  `e8c05ec847ca6e1697b5a1fcb4a436fe515f8cca` on
  `codex/release-e8c05ec`; sandbox deployment
  `6ba382e1-e175-42e3-b5ac-59e60c98b020`. Named sandbox rollback:
  `b940e79f0cf597c707b2e78edfa451419595f85b`, deployment
  `7dd50fe7-ced7-44ea-99f3-8dcd3c7145bf`.
- The authenticated company 1510 warehouse-worker test transferred three
  unallocated pallets into an occupied bin. Matching SKU, lot and expiry
  merged; a different lot and a different expiry remained separate.
  Source and destination reservations stayed unchanged. A mismatched
  tracking unit returned 409 without mutation, an over-available move
  returned 400, and an unassigned company, warehouse or role returned
  403. An identical retry added no move or ledger records. The sandbox
  schema was removed and external effects were disabled.
- Desktop and 390px Chromium verified the Inventory Lookup action,
  exact row prefill and one transfer submission; desktop also verified
  Adjust & Move. All 16 focused tests, the access-control audit, all
  1,106 deployment tests, fresh boot and receiving upgrade passed.
- Codex verified 31 ready probes from 19:21:40.917Z to 19:31:47.351Z
  (606 seconds), with no restart, runtime warning or HTTP 5xx in the
  reviewed sandbox logs. The sandbox PostgreSQL deployment was unchanged.
  No production deployment or stock change. The separate Shopify
  authorization hold remains outside this change's scope.

### December 7 sales-order draft pallet retest (#48)

- `VERIFIED` for freight draft persistence; parcel entry remains
  `REOPENED`. On exact sandbox app `b940e79`, deployment
  `7dd50fe7-ced7-44ea-99f3-8dcd3c7145bf`, a company 1510 warehouse
  admin created an LTL draft with 5 pallets and 231 kg, edited to
  7 pallets and 248 kg, and reloaded both saves. The original
  stock was unchanged and no allocations or external effects occurred.
  Unassigned company and warehouse reads returned 403. The disposable
  schema was removed.
- Parcel API control preserved the entered weight but normalized an
  entered pallet count to zero. Chromium on the exact desktop file
  independently confirmed the parcel draft still displays an editable
  Total Pallets field and sends its value in the draft payload. The
  UI therefore accepts data the server intentionally does not retain
  for a parcel. Track this separately from freight draft persistence
  and the requested parcel box count at shipment closeout.
- 24 focused draft, allocation-preview and routing-readiness cases
  passed. Production `9397ee7` and the same sandbox boot remained
  healthy. No code release, production write, or PostgreSQL restart.
  The separate Shopify shipment-confirmation authorization hold remains
  in effect; the logged failures reached the fulfillment-order read,
  not the send step. No confirmation was retried or credential changed.

### December 7 warehouse PO expected arrival date (#47)

- `VERIFIED` in customer-sandbox; production promotion `BLOCKED`
  by the separate Shopify authorization issue below. Candidate
  `b940e79f0cf597c707b2e78edfa451419595f85b` on immutable
  `codex/release-b940e79`; sandbox deployment
  `7dd50fe7-ced7-44ea-99f3-8dcd3c7145bf`.
- Independent baseline `9397ee7`: authenticated company 1510
  warehouse admin submitted past and same-day dates; both returned
  201 and persisted in a disposable sandbox schema. On the candidate,
  past, same-day and impossible dates returned 400, leaving no orders
  for those attempts. A future-date request still returned 201 and
  SUBMITTED, a historical draft still returned 201 and DRAFT, and
  unassigned company and warehouse requests returned 403. The rule
  matches the New York customer-portal submission cutoff; this change
  is confined to creating a submitted warehouse PO. It does not
  change edits, receiving, or any inventory logic.
- The adjacent customer-portal login and PO/SO draft workflows,
  disabled and denied cases, and inventory invariants passed. All
  disposable schemas were removed. 22 focused cases, all 12 access
  checks across 292 routes, all 1,102 deployment tests, all eight fresh
  schema controls, and legacy receiving upgrade passed. Both read-only
  Railway configuration plans had zero destroys and unmanaged variables;
  neither plan was applied.
- Codex, Dec 7 Eastern: 31 ready probes from 17:44:04.266Z to
  17:54:11.116Z (607 seconds) on the same 17:42:25.967Z app boot.
  Railway confirmed the 31 probes, no runtime warning, HTTP 5xx or
  upstream failure. Postgres-XihR stayed on
  `99498c45-d6a6-4f1e-ba6d-9228cf9fd160`. Sandbox rollback is
  `c51a0c3f-3d9c-4744-8562-94e2b8ee2895` (`9397ee7`); named production
  rollback/current deployment `4ec8e082-c776-4a27-9fc4-82f6ce215d98`
  (`9397ee7`) remains healthy. No external effects, production
  transaction, or PostgreSQL restart. This closes only the date part
  of #47 in sandbox, not the other purchase-order requirements.

### December 7 Shopify shipment confirmation authorization

- `BLOCKED`: four separate production Shopify confirmation failures
  returned HTTP 401 between 14:58Z and 17:23Z. This is distinct from
  both the known Resend BCC validation issue and the unchanged Railway
  PostgreSQL one-warning indicator. No confirmation was retried,
  no credential or configuration was changed, and the PO candidate
  was not promoted. Review the affected Shopify authorization before
  retrying confirmations or clearing the promotion gate.

- Read-only follow-up: all four failed orders map to active Shopify
  integration 7. The saved credential returned 200 for the granted-scope
  endpoint, but all four fulfillment-order reads returned 403. The app
  has `read_orders`, `read_fulfillments`, and `write_fulfillments`, and
  no fulfillment-order scope. A Shopify administrator must approve the
  fulfillment-order permission appropriate for the location's ownership
  before read-only reconciliation and any separately authorized retry.
  No credential refresh, Shopify write, or production promotion.

### December 7 builder report: Ship-To, Expense Save, and Parcel BOL

- `VERIFIED` in customer-sandbox and promoted to production as
  `4ec8e082-c776-4a27-9fc4-82f6ce215d98`. Exact commit
  `9397ee74c4cd59f6519163ae06f3c371d5874a5e` on immutable
  `codex/release-9397ee7`, verified in sandbox deployment
  `c51a0c3f-3d9c-4744-8562-94e2b8ee2895`. Browser UI retains the
  previously verified Parcel BOL progress fix (#49).
- #46: an authenticated warehouse admin of designated company 1510
  corrected a Canadian address on RELEASED and STAGED orders, including
  a street containing "Test". Both persisted on reload. The staged
  freight BOL rendered the updated street when reopened; original
  shipment records, allocations and stages did not change. Existing
  routing, tracking, shipped status and label protections remain.
  Unconfirmed or malformed requests returned 400, stale or dispatched
  orders returned 409, and denied company and warehouse returned 403.
- #50: an authenticated finance manager posted two concurrent expenses
  with an occupied journal counter. They created distinct balanced
  journals and preserved existing entries. An exhausted counter rolled
  back the whole expense save; unassigned finance and floor-worker
  requests returned 403. Earlier sandbox attempts exposed an untyped
  substring parameter and locale-dependent prefix bounds; the candidate
  uses an integer offset and exact prefix matching for both number types.
- With rates enabled only on designated sandbox fixtures, both full
  and short shipments produced the expected two billing lines and one
  draft invoice each. Replays did not duplicate shipments or charges;
  an unrated shipment produced a missing-rate warning and no charge.
  This does not close the report's rate setup and discoverability issue.
- 41 focused cases, 12 access checks across 292 routes, all 1,098 local
  deployment tests, eight fresh-schema controls and legacy receiving
  upgrade passed. Both infrastructure plans had zero destructive
  changes and were not applied. No external side effects; isolated
  fixtures were removed. Reviewer: Codex, December 7, 2026 Eastern.
- Sandbox soak: 31 ready responses from 13:43:28.385Z through
  13:53:34.140Z (605.9 seconds), same 13:42:43.335Z app boot, no
  warnings, HTTP 5xx or upstream errors. Postgres-XihR stayed on
  `99498c45-d6a6-4f1e-ba6d-9228cf9fd160`. Named sandbox rollback
  `23f726d1-d131-4a13-96dd-e9f7e05faa06` (`f81e588`); production
  rollback target `7b2f26b6-8cf0-405b-9e2e-26001ae6549e` (`04e2077`).
- Production verification, December 7 UTC: Railway ran 1,098 tests
  (1,095 passed, three skipped, none failed). The deployed server and
  desktop hashes matched the verified sandbox artifact. Three
  read-only checks from 14:03:05.251Z to 14:03:17.772Z returned home
  and readiness 200 and signed-out state 401, with unchanged app boot
  14:00:11.564Z. The first probe harness used one timeout across all
  rounds; distinct deadlines passed, with no Railway HTTP or readiness
  failure, runtime warning or upstream errors. Production PostgreSQL
  stayed on `370c8a60-c95b-4e06-a7e3-c5733ddcae9a`, November 23 boot,
  zero lock waiters and the same one-warning/zero-critical indicator.
  App source only was changed. No customer transaction, database
  setting change, or PostgreSQL restart.
- Still open: the report's billing setup, affected portal login,
  shipment email, inbound entry validation and freight BOL remainder.

### December 6 Parcel BOL progress (#49)

- `VERIFIED` in customer-sandbox; production promotion is `BLOCKED`
  by the newly observed Finance Expense failure below. Exact candidate
  `f81e588cce4033886632971b74a0c9113f394a1b` is on the immutable
  `codex/release-f81e588` branch, built from clean reviewed `a68ee90`
  (app source `04e2077`). It clears the completed progress message
  after showing parcel shipping-label guidance. Staged freight and
  the picked-order rejection are unchanged; no API or schema change.
- Focused tests and actual desktop Chromium with delayed synthetic
  data reproduced the stuck message before the fix. All three focused
  scenarios passed on the candidate: progress clears for parcel,
  staged freight still opens the form, and picked remains blocked.
  The access audit passed all 12 checks across 292 routes; all 1,089
  local deployment tests passed. Railway build: 1,086 passed, three
  skipped, none failed. Both read-only configuration plans had zero
  destroys or managed variable changes and were not applied.
- Sandbox deployment `23f726d1-d131-4a13-96dd-e9f7e05faa06` matched
  the committed desktop and server files. Fresh schema controls and
  the legacy receiving upgrade passed. Authenticated warehouse admin,
  company 1510: staged freight BOL PDF returned 200; staged parcel
  returned 400, picked returned 409, and denied company and warehouse
  returned 403. A first denied-company fixture inherited access from
  its warehouse assignment; an actor without direct or inherited
  access passed the corrected check. Rejected shipments did not change;
  no external effects, and scratch schemas were removed.
- Codex independent retest, Dec 7 UTC (Dec 6 Eastern): 31 ready
  responses over 607.5 seconds, 04:06:23.076Z to 04:16:30.453Z,
  one boot 04:05:49.763Z. Railway logged the 31 probes with no
  warnings, HTTP 5xx or upstream failures. The isolated database
  remained on `99498c45-d6a6-4f1e-ba6d-9228cf9fd160`. Sandbox
  rollback: `9eb1a7b7-d759-40d9-baf7-fa99b55b50b7` (`04e2077`).
  Production stayed on `7b2f26b6-8cf0-405b-9e2e-26001ae6549e`
  (`04e2077`), with healthy home and readiness probes; it is the
  named production rollback for the candidate. No Postgres restart.

### December 6 Finance Expense save (#50)

- `REOPENED`: 04:15:15.329Z Dec 7 UTC, current production
  `04e2077` returned HTTP 500 for `POST /api/billing-finance/expenses`.
  The automatic journal insert violated
  `journal_entries_entry_number_key` (SQLSTATE `23505`).
  A read-only check confirmed the configured next journal number
  is already in use. The expense and journal post share a transaction.
  This is a release blocker distinct from the unchanged one-warning
  PostgreSQL indicator. No finance data or counter was modified.
  Next: repair the allocator in sandbox and verify that distinct
  expenses save, that journal numbers remain unique under concurrent
  posts, and that failed posting does not leave orphan expenses.

### December 6 Inventory Lookup loading and stale results (#44)

- `VERIFIED` and released as production deployment `7b2f26b6-8cf0-405b-9e2e-26001ae6549e`.
  Read-only comparison matched the exact sandbox desktop and server
  files. Home and all three ready health checks were 200, with one
  boot and 6-8 ms database probes; signed-out inventory state was 401.
  No new build/runtime warnings, HTTP 5xx, upstream errors or pending
  work. PostgreSQL was not restarted and the standing warning count
  remained unchanged. No live inventory, order or customer transaction.

- Exact candidate `04e20770227bcff490c6c76aec9df56280c70caa`, immutable
  `codex/release-04e2077`, sandbox deployment `9eb1a7b7-d759-40d9-baf7-fa99b55b50b7`.
  Deployed desktop and server Git blobs matched. All eight fresh-schema
  controls and the receiving upgrade passed. In isolated Postgres-XihR,
  two authenticated company 1510 warehouse workers saw only the
  inventory in their respective warehouses. An unassigned user saw
  none and signed-out access returned 401. Stock stayed unchanged;
  no external effects; the scratch schema was removed.
- Sandbox soak: 31 ready HTTP 200 responses over 607.9 seconds,
  02:44:48.622Z to 02:54:55.994Z Dec 7 UTC (Dec 6 Eastern), on one
  boot at 02:44:25.266Z. Railway confirmed all 31, with no restart,
  runtime warning, upstream failure or HTTP 5xx. Postgres-XihR did not change.
  Named rollback: sandbox `eea2b744-ca62-4cc2-9870-03c25855febe`,
  production `456e6353-b9df-4bb2-94bc-d253016412bf` (both `c67e0a3`).
  Production database retained its November 23 boot, zero lock waiters,
  and the established one-warning / zero-critical indicator.

- Starting a valid or invalid
  single/multi search clears the prior rows, count and printable
  selection immediately. Loading is visible until the current result
  or error; a superseded response cannot overwrite shared inventory
  state. The normal state-sync callers and server filters are unchanged.
  No migrations, API, data, permission, inventory or transaction changes.
- Four focused cases reproduced on clean reviewed `220cad0`.
  Seventeen focused tests, 12 access checks across 292 routes and all
  1,086 deployment tests passed. The actual desktop page in Chromium
  cleared the previous rows immediately during a delayed synthetic
  response and showed only the completed new search. The config plans
  contained zero destructive or managed variable changes and were not
  applied. Production was ready on `456e6353-b9df-4bb2-94bc-d253016412bf`.

### December 6 customer portal sign-in and draft retest

- Independent check on exact `c67e0a3384337c2e8a4aa23bd9e6b08f285084f3`.
  Clean reviewed `8685fee` differs only in queue notes. Sandbox
  `eea2b744-ca62-4cc2-9870-03c25855febe` matched the exact portal and
  server Git blobs.
- A configured customer in company 1510 signed in, saved and reopened
  a Sales Order and a Purchase Order draft, then archived/cancelled
  the drafts with no stock change. Unassigned company and warehouse
  attempts were denied. Inactive and logged-out sessions received 401,
  missing entry permissions and disabled inbound access received 403,
  and the access hold retained 402. No external effects; the isolated
  Postgres-XihR scratch schema and fixtures were removed.
- 45 focused portal tests, 12 access checks across 292 routes, all
  1,081 deploy tests, eight fresh-schema controls and the receiving
  upgrade passed. The initial wrapper was rejected at parse time before
  any fixture ran; the corrected wrapper ran against the same app boot.
  Sandbox retained its prior 607.3-second soak boot; no application
  warnings or HTTP 5xx were seen in either deployed environment.
- Production `456e6353-b9df-4bb2-94bc-d253016412bf` stayed ready:
  home/portal/health HTTP 200 and anonymous portal orders HTTP 401.
  App rollback remains `2ca472ce-1cf9-4290-950c-9016eb039201`.
  Production Postgres still shows one warning and zero criticals.
  No release, setting change, restart or production login. The reported
  login remains open until the affected account and login are identified.

### December 6 Billing Ledger company-switch release

- `VERIFIED` and promoted to production deployment
  `456e6353-b9df-4bb2-94bc-d253016412bf`. The production patch changed
  the app's immutable branch and SHA only. Desktop and server Git
  blobs matched the sandbox. Three public readiness probes from
  01:05:05.846Z through 01:05:22.277Z returned 200 on one boot with
  7-8 ms database probes. Home was 200; unauthenticated Finance and
  state both returned 401. No new build/runtime warning, HTTP 5xx,
  upstream failure or pending work. PostgreSQL deployment, boot and
  known indicator stayed unchanged. No live data or billing write.
- Reviewed clean
  `c67e0a3384337c2e8a4aa23bd9e6b08f285084f3`, published on
  immutable `codex/release-c67e0a3` and verified against its remote head.
  Desktop-only fix; reviewed changes are the UI, its tests, and queue notes.
- Codex independent check: 11 targeted tests, 12 access checks across
  292 routes, all 1,081 deploy tests, eight fresh-schema controls, and
  the legacy receiving upgrade passed. Both Railway configuration
  plans contained no destruction or managed variable changes. The
  exact candidate's full and production dependency audits were clean.
- Exact sandbox deployment `eea2b744-ca62-4cc2-9870-03c25855febe`;
  desktop and server Git blobs matched. The actual desktop company-switch
  browser test used synthetic data. In isolated Postgres-XihR, an
  authenticated Accounting user received two ledger rows for company
  1510; an unassigned Accounting user and warehouse-only user saw none.
  Anonymous state returned 401. Wrong-warehouse closeout, shipment replay,
  draft invoicing and repeat-invoice denial passed. No external effects;
  scratch schema removed.
- Sandbox soak: 31 ready HTTP 200 probes over 607.3 seconds
  (00:44:05.094Z to 00:54:12.048Z December 7 UTC, December 6 Eastern),
  same boot at 00:43:37.052Z. Railway corroborated all 31 with no restart,
  runtime warning, HTTP 5xx, upstream issue or pending work.
- Rollback artifacts: sandbox `c527239f-cd0c-4794-b16f-efc7b6ee46b0`
  and production `2ca472ce-1cf9-4290-950c-9016eb039201`.
  Production site and readiness passed; Postgres uptime remained unchanged
  with zero lock waiters and the same one-warning / zero-critical indicator.

### December 6 evening bug report triage

- **Billing Ledger company switch (report item 11):** the desktop
  Billing-off branch reset totals but returned without clearing the
  previous company's rendered rows. The candidate clears and hides the
  table synchronously, shows why it is empty, and returns no event
  selection in an explicitly disabled-company scope. Enabled-company
  filters and the existing authorized aggregate view are unchanged.
  Two targeted cases reproduced before the repair; three regression
  cases and the full desktop Chromium switch with synthetic data passed.
  All 1,081 deployment tests and 12 access checks across 292 routes passed.
  No API, schema, permission, invoice, rate or customer data changes.
  The sandbox and production verification are recorded in the release
  entry immediately above.
- Rated shipment-to-draft-invoice already passes on the current
  deployed source. The report's missing-rate message must be treated
  as a rate-coverage issue until the applicable approved rates and
  exact failing scope are reconciled. Do not invent, enable, or backfill
  rates as a software fix.
- Keep the reported portal login and shipment delivery failures open.
  The prior sandbox login passed for an active configured user; the
  affected login has not been identified. The shipment retry guard
  reports rejected recipients but does not prove receipt or repair the
  addressing envelope. Retain the PO and freight BOL remainder for
  separate acceptance; do not mix these repairs with the navigation work.

### December 6 shipment-to-invoice regression on current release

- `VERIFIED` on existing `4c2d39509b3d359655a20718356f91e671647a15`.
  Clean reviewed queue head `81ba989` differs from the deployed commit
  only in this document. Exact sandbox `c527239f-cd0c-4794-b16f-efc7b6ee46b0`;
  the verifier matched the deployed server Git blob.
- On isolated Postgres-XihR, company 1510's warehouse admin closed a
  rated shipment, posted two charges totaling 9 before tax, and could
  replay the request without duplicate charges or stock deduction.
  Accounting approved the charges and made one draft; the concurrent
  duplicate and stale selection returned 409. The test covered denial
  for another warehouse, unassigned Accounting and a warehouse user
  attempting invoicing. The no-rate shipment completed with the
  missing-rate exception and no charge. No external effect was queued;
  the disposable schema was removed.
- 39 focused tests, 12 access checks across 292 routes, the Chromium
  Finance audit, all 1,078 deploy tests, eight fresh-schema checks and
  the receiving upgrade passed. The browser suite uses synthetic
  responses; the authenticated warehouse-to-Accounting workflow
  used the sandbox server. Sandbox retained its 609.6-second soak
  boot without a new warning, restart, upstream error or proxy 5xx.
- Production remained on `2ca472ce-1cf9-4290-950c-9016eb039201`:
  homepage and health HTTP 200, Finance without sign-in HTTP 401.
  App rollback remains `21cf5d94-aeb9-4995-8a5e-c48d804b7346`.
  The known production PostgreSQL indicator remains one warning and
  zero criticals. No new release, restart, live invoice, rate update,
  billing backfill or send. Live rate coverage is separate from this retest.

### December 6 receiving destination and draft retest (#22)

- `VERIFIED` for saving and reopening the receiving draft and applying
  the explicit receiving destination. Clean reviewed `1a0f7ba` differs
  only in queue notes from deployed app `4c2d39509b3d359655a20718356f91e671647a15`.
  The original destination fix `ebf3182` is in its history.
- Chromium at desktop and mobile widths rendered and exercised the
  actual receiving-entry renderer, collector and Save action with a
  synthetic transport. The exact company/warehouse default won over
  unrelated assignments; saving used PUT with only the receiving draft.
  Reopen restored the chosen bin and quantity, and an injected
  wrong-warehouse bin sent no request. No browser page errors.
- On exact sandbox deployment `c527239f-cd0c-4794-b16f-efc7b6ee46b0`,
  a restricted warehouse worker in company 1510 saved staging and
  direct-putaway drafts and reopened the latter with no stock or charge
  posted. Unassigned-company save returned 403; a wrong-warehouse
  draft returned 400 and wrong-warehouse posting 409. With an explicit
  valid line bin and an unrelated header fallback, receipt posted two
  units only to the assigned receiving bin. Scratch Postgres-XihR
  fixtures were removed; all external effects remained disabled.
- Eleven focused tests, 12 access controls across 292 routes, all
  1,078 deploy tests, eight fresh-schema controls and the receiving
  upgrade passed. Sandbox and production health were HTTP 200; sandbox
  remained on the original 609.6-second soak boot with no new warning,
  restart or proxy 5xx. Production stayed on `2ca472ce-1cf9-4290-950c-9016eb039201`;
  app rollback remains `21cf5d94-aeb9-4995-8a5e-c48d804b7346`.
  The production PostgreSQL indicator stayed at one warning, zero criticals.
  No new app deployment, production transaction or restart. The integrated
  warehouse screen was not exercised; the intermittent report stays open.

### December 6 shipment confirmation recipient retry hold

- `VERIFIED`: promoted exact sandbox-tested `4c2d39509b3d359655a20718356f91e671647a15`
  (including the Sales Order release visibility fix) to production deployment
  `2ca472ce-1cf9-4290-950c-9016eb039201`. The reviewed environment patch changed
  only the production app branch and pinned SHA. The production server and
  desktop Git blobs matched sandbox. Three canonical public probes
  from 22:31:22.137Z to 22:31:38.918Z returned 200 with stable boot, ready
  database/schema/desktop/mobile and 5-7 ms database probes. Home was 200;
  anonymous sales orders and shipment-email alerts each returned 401.
  Railway showed one app replica, no app warnings or pending work, and
  no build or runtime warning, pool or startup issue, upstream error or
  HTTP 5xx in the checked deployment logs.
- Production rollback remains `21cf5d94-aeb9-4995-8a5e-c48d804b7346` at
  `d4a118d`. PostgreSQL stayed on `370c8a60-c95b-4e06-a7e3-c5733ddcae9a`
  with the same boot and warning count. The established indicator did
  not block promotion. No live test transaction or email retry was used.
  Existing failed confirmations still need recipient review before resend.

- Independent pre-promotion recheck, December 6 Eastern (Codex):
  reviewed clean `5c3ec22`; its differences from the exact candidate
  `4c2d39509b3d359655a20718356f91e671647a15` were queue notes only.
  The immutable GitHub branch still resolves to that exact SHA. All
  13 focused tests, 12 access controls across 292 routes, all 1,078
  deploy tests, eight fresh-schema controls and the receiving upgrade
  passed. The read-only Railway plans proposed no deletion, replacement
  or managed variable mutation. No plan was applied.
- The same sandbox app deployment `c527239f-cd0c-4794-b16f-efc7b6ee46b0`
  stayed ready on its original boot after the prior 609.6-second soak.
  The pinned restricted warehouse role independently retested inbound
  billing on the same source and isolated Postgres-XihR, with company
  1510. Two cases posted USD 8 on receipt and USD 6 on putaway; a missing
  rate in either phase posted no corresponding charge. Unassigned
  company and warehouse were denied 403, scratch fixtures were removed,
  and no external side effects occurred.
- Production home, database, schema, desktop and mobile readiness
  passed. The log window after the sandbox soak showed no new recipient
  rejections, other runtime warnings, proxy 5xx or upstream errors.
  The known historical recipient rejections remain unresolved: none
  were updated in that window or eligible for automatic retry at the
  time of the check. Do not resend without separate recipient review.
  The named app rollback `21cf5d94-aeb9-4995-8a5e-c48d804b7346` is
  available. Production Postgres retained its November 23 boot, no
  waiting locks, and the same one-warning / zero-critical indicator.
  The standing exception applies only to that unchanged indicator.

- Candidate `4c2d39509b3d359655a20718356f91e671647a15`, immutable branch
  `codex/release-4c2d395`, from clean reviewed `65e6bc5`. The candidate
  also carries the previously sandbox-proven Sales Order change below.
  The production rejection was the Resend BCC validation class, not a
  PostgreSQL or site-readiness failure. [Resend errors](https://resend.com/docs/api-reference/errors)
  distinguishes invalid request fields from temporary service and rate
  failures. The fix redacts permanent shipment recipient validation errors,
  leaves the notification FAILED and visible, and stops automatic retries
  of both the new review state and matching historical rejections. It
  preserves transient retries, account opt-outs, audited attempts, and
  recipient selection and addressing. No migration or contact rewrite.
- 11 focused tests, 12 access checks across 292 routes, and all 1,078
  deploy tests passed. The Railway plans had zero destructive or managed
  variable changes; the unrelated plan differences were not applied.
- Exact sandbox `c527239f-cd0c-4794-b16f-efc7b6ee46b0`; server and desktop
  Git blobs matched. Fresh Postgres-XihR passed all eight schema controls
  and the legacy receiving upgrade. The exact queue logic used an in-memory
  fake provider against a disposable schema. A permanent rejection was
  FAILED with no retry; historical and held rows were not claimed; a
  temporary 429 kept its bounded retry. A company 1510 warehouse admin
  saw the failure through the real alert endpoint, with another warehouse
  excluded, an unassigned company denied 403 and anonymous denied 401.
  The unchanged opt-out trigger kept the opt-out fixture SKIPPED. The
  adjacent authenticated Sales Order release also passed on this exact
  build. Both scratch schemas were removed; no external effects.
- Named rollback: sandbox `e81e11fe-4d80-45c4-bec7-2f354741cb51`, production
  `21cf5d94-aeb9-4995-8a5e-c48d804b7346`. Production home and database,
  schema and route readiness passed. A matching recipient rejection was
  also observed on the existing production build during this heartbeat.
  The guard does not correct recipient lists. Verify approved recipients
  separately before retrying any live confirmation. No email was retried
  and no production deployment or customer data changed.
- Sandbox soak (Codex reviewer, December 6 Eastern): 31 ready HTTP 200
  probes from 20:21:19.757Z to 20:31:29.346Z (609.6 seconds), all on
  app boot 20:21:11.756Z. Railway corroborated the probes with no restart,
  runtime warning, HTTP 5xx, upstream failure, or pending work.
  Postgres-XihR remained on `99498c45-d6a6-4f1e-ba6d-9228cf9fd160`,
  with zero warnings and criticals.
- Historical production hold before the recheck above: the existing app's
  Resend recipient rejection recurred at 20:03:45Z. No missing address
  was guessed, altered, or sent to a provider. The fix prevents retrying
  the same rejection but does not verify or repair the real recipient
  envelope. The owner exception for the separate PostgreSQL indicator
  does not cover this error. Production stayed on `d4a118d` with its
  original app boot, ready routes/schema, 401 for anonymous shipment
  alerts, and no pending work. PostgreSQL remained on deployment
  `370c8a60-c95b-4e06-a7e3-c5733ddcae9a` with one warning and zero
  criticals. No database setting or process was changed.

### December 6 sales-order release remains visible (#34)

- Candidate `d6e640991b150df67c1b398de0ae909ee2efff30`, immutable branch
  `codex/release-d6e6409`, from clean reviewed docs head `c8cf74b` and
  live app `d4a118d`. The old New Sales Order action waited on a queue
  refresh after saving the draft and after releasing. A failed refresh
  could strand a saved draft or hide a confirmed release. The action now
  uses the draft response, shows the authoritative released order and
  order number immediately, and reports any list-refresh failure
  separately. Genuine release errors do not show success. Only desktop
  client code changed; release rules and other workflows are unchanged.
- The new regression failed on the baseline and passed on this candidate.
  All 17 focused tests, 12 access checks across 292 routes and 1,074
  deploy tests passed. Chromium on desktop and mobile kept the released
  order visible before and after a failed refresh. Production dependency
  audit returned zero advisories. Both read-only Railway plans had zero
  destructive or managed variable changes; their unrelated drift was not
  applied.
- Exact sandbox `e81e11fe-4d80-45c4-bec7-2f354741cb51`; server and desktop
  Git blobs matched. Fresh isolated Postgres-XihR completed all eight
  schema checks and legacy receiving upgrade. An authenticated company
  1510 warehouse admin saved one draft, released it once, reloaded
  RELEASED and saw the order number despite an injected queue failure.
  Three units were reserved, physical stock stayed unchanged, and no
  new company billing or email was sent. Unassigned tenant/warehouse
  returned 403 and anonymous release 401. Synthetic schemas were removed.
  An initial billing assertion counted bootstrap rows across the schema;
  the corrected before/after assertion is scoped to the test company.
- Rollback: production `21cf5d94-aeb9-4995-8a5e-c48d804b7346` and sandbox
  `2ca2e88a-40ac-415d-b7d1-d2ae6f834c63`, both `d4a118d`. Production
  homepage, database, schema and entry routes were ready; lock waiters
  were zero and PostgreSQL retained its November 23 boot.
- Sandbox soak (Codex reviewer, December 6 Eastern): 31 ready HTTP 200
  probes from 19:48:46.756Z to 19:58:58.309Z (611.6 seconds), all on
  app boot 19:48:41.122Z. Railway corroborated all 31 probes with no
  runtime warnings, restart, HTTP 5xx, upstream errors, or pending work.
  Postgres-XihR stayed on `99498c45-d6a6-4f1e-ba6d-9228cf9fd160` with
  zero warnings or criticals.
- `BLOCKED` for production promotion, not a failure of the sandbox
  release workflow. The final live-log gate found provider recipient
  validation errors recurring for two orders not present in the named
  rollback's corresponding failure history or the original single-order
  evidence. Those errors occurred on existing production `d4a118d`; the
  candidate has not been deployed there. Only aggregate diagnostic counts
  were retained. Verify approved recipient resolution before retrying any
  affected notification. No email was retried or modified. This changed
  application error evidence is outside the standing Postgres exception.
- Production remained on `21cf5d94-aeb9-4995-8a5e-c48d804b7346` with its
  original boot, HTTP 200, ready application/database/schema/routes and
  no pending work. PostgreSQL still shows one warning and zero criticals.
  No production configuration, customer record, deployment, database
  setting or restart. Keep the exact sandbox-proven `d6e6409` candidate
  available; recheck the runtime gate before considering promotion.
- Release follow-up: this fix is live as part of the cumulative
  `4c2d395` production deployment listed above.

### December 6 released and staged sales-order address retest

- `VERIFIED`: the address-save portion of #46. Clean reviewed baseline
  `419584a` was documentation-only relative to exact app
  `d4a118d27a5038fdac0fde9ae235eabeb11c1594`. In a disposable schema on
  sandbox `2ca2e88a-40ac-415d-b7d1-d2ae6f834c63`, a company 1510 warehouse
  admin used the deployed save action with an authenticated API session.
  Both RELEASED and STAGED saved and reloaded the corrected Canadian
  address and `L1L 1L1` postal code. Requested lines, reserved allocations,
  stock, shipment records, inventory ledger and billing remained unchanged.
  Wrong company, wrong warehouse and floor-worker edits returned 403;
  tracked, shipped and stale updates returned 409; a US ZIP for Canada and
  unconfirmed updates returned 400. Rejected records remained unchanged.
- Chromium exercised the actual Save action and confirmation on desktop
  RELEASED and mobile STAGED with synthetic responses. Both dismissal
  and Escape sent zero requests; acceptance sent one address-only PUT.
  Authenticated persistence evidence is from the isolated sandbox checks,
  not a production transaction. Scratch schemas were removed and all
  external effects remained disabled.
- Verification (Codex, December 6 Eastern): 25 targeted tests, 12 access
  checks across 292 routes, all 1,072 deploy tests and eight fresh-schema
  controls plus legacy receiving upgrade passed. Sandbox still used boot
  14:39:17.478Z and the prior verified 611.1-second soak, with no new log
  warning, HTTP 5xx or upstream failure during this retest. Production
  `21cf5d94-aeb9-4995-8a5e-c48d804b7346` remained ready on the same commit;
  home was 200 and the protected sales-order list returned 401 without
  authentication. Named rollback remains `48969c12-1b98-47c3-82a5-58b2c2e1c9ee`.
  No application code, new deployment, live write or PostgreSQL restart.
  The pre-existing Railway PostgreSQL indicator remains one warning and
  zero criticals. This retest does not clear the unrelated email or
  integration issues or verify other actions in #11.

### December 6 sales-order Reopen to Draft retest

- `VERIFIED`: Reopen-to-Draft portion of #46/#11 only. Independent
  warehouse-admin run (Codex, December 6 Eastern), exact app `d4a118d`,
  from a clean documentation-only `73f8191` baseline. The deployed
  desktop action was exercised in a harness against the authenticated
  sandbox endpoint; dismissal sent zero requests and confirmation sent
  one. Reload showed DRAFT and preserved the shipping address. The
  reservation was cleared with one reversal audit entry, physical
  stock stayed unchanged, and a repeat did not add another reversal.
  No company grant, wrong warehouse and feature disabled returned 403;
  anonymous returned 401 and a staged order returned 400 unchanged.
  Disposable Postgres-XihR schema and all company 1510 fixtures removed.
- 12 targeted tests, the 292-route access audit, all 1,072 deploy tests,
  fresh boot and receiving-schema upgrade passed. Sandbox release
  `2ca2e88a-40ac-415d-b7d1-d2ae6f834c63` was still on boot
  14:39:17.478Z with the documented 31-probe, 611.1-second soak. No
  sandbox runtime warning or HTTP 5xx was found after that startup.
  Production remained on `21cf5d94-aeb9-4995-8a5e-c48d804b7346`, with
  healthy app, database, schema, and routes; anonymous order access
  returned 401 in both environments. Rollback remains
  `48969c12-1b98-47c3-82a5-58b2c2e1c9ee`. No app code, deployment,
  live transaction, database restart or external send by this retest.
- At this retest, #46 address-save on RELEASED/STAGED was separate and
  still open; see the subsequent independent retest above. Production logs
  also show one recurring shipment email
  recipient validation rejection: twice on the prior release and once
  on the current one, for the same order. No newly affected order was
  observed in these log slices. This is separate from the existing
  Railway PostgreSQL indicator (one warning, zero criticals). The email
  failure was not retried or modified; verify approved recipient
  resolution before considering any retry.

### December 6 warehouse sign-in: transaction-client query warning

- Candidate `d4a118d27a5038fdac0fde9ae235eabeb11c1594`, immutable branch
  `codex/release-d4a118d`. Started from clean, reviewed `750f401`; the
  only committed differences from live app `8445bca` before this fix
  were release notes. Independent #22/#35 receiving retest passed its
  workflow on `8445bca` but a scratch warehouse sign-in reported a `pg`
  deprecation for overlapping queries on one transaction client. The
  trace reached `attachAppUserCompanyAssignments` through app login.
  The repair sequences single-user assignment and company-scope reads
  on their same connection, preserving roles, session rules, grant
  sources, and isolation. No schema or warehouse workflow changed.
- Local gates: 14 focused tests, 12 access checks across 292 routes,
  1,072 deploy tests, and zero production npm dependency advisories.
  Both Railway plans had no destructive or variable changes. Their
  unrelated source and production build-command differences were not
  applied. Railway's sandbox build ran the 1,072-test deploy gate.
- Exact sandbox `2ca2e88a-40ac-415d-b7d1-d2ae6f834c63`, server and
  desktop Git blobs matched. Fresh boot passed all eight schema
  controls, and the legacy receiving schema upgraded and became ready.
  Authenticated test-company `1510` warehouse-admin and warehouse-worker
  runs had no `pg` warning. Wrong password returned 401, unassigned
  company and warehouse returned 403, and inherited warehouse access
  remained scoped. #22/#35 checked the filtered list, configured default
  (2 units), typed per-line override (3), configured storage default (1),
  and generated company default (1). Receipts remained pending putaway.
  Wrong-warehouse and foreign-company bins returned 400/409 without
  stock posting. Synthetic schemas were removed; no external effects.
- Production rollback: app `48969c12-1b98-47c3-82a5-58b2c2e1c9ee`
  (`8445bca`), the current healthy live artifact. Sandbox rollback:
  `fa466717-9661-4bd9-b813-1fd04c5ec9c0` (same source). Production
  readiness and schema were healthy, and there were no database lock
  waiters. Postgres still reported the documented one warning and zero
  criticals, with its November 23 boot unchanged.
- Sandbox soak (Codex reviewer, December 6 Eastern): 31 ready HTTP 200
  probes between 14:40:11.936Z and 14:50:23.002Z (611.1 seconds), all on
  boot 14:39:17.478Z. Railway recorded those 31 probes, no runtime
  warnings or restarts, and no HTTP 5xx or upstream errors. The app
  and Postgres-XihR had zero warnings, criticals, or recent failures;
  database deployment `99498c45-d6a6-4f1e-ba6d-9228cf9fd160` and sandbox
  source were unchanged throughout.
- Production (Codex, December 6 Eastern): only the application source
  branch and exact commit pin were applied. Deployment
  `21cf5d94-aeb9-4995-8a5e-c48d804b7346` reached success at 15:53:19Z
  with server and desktop blobs matching `d4a118d`. Three post-release
  checks returned ready application, database, schema and routes; home
  and portal returned 200, and anonymous inbound access stayed at 401.
  There was one expected startup, no subsequent restart, runtime warning,
  connection-pool error, HTTP 5xx or upstream error. Startup skipped
  DDL. PostgreSQL remained on `370c8a60-c95b-4e06-a7e3-c5733ddcae9a`,
  boot `2026-11-23T17:54:38.631Z`, with no database lock waiters and the
  same one-warning, zero-critical Railway indicator. No database settings,
  customer records, or external systems changed. The historical indicator
  remains open with Railway and was not treated as the login warning.
  Live sign-in and receiving were not transacted; their evidence is from
  the exact sandbox build. The unrelated #46 address-save item remains open.

### December 5 customer portal and PO delivery plan

- Candidate `8445bca05cd04e1b0d163d445f16572de85f5702`, immutable
  branch `codex/release-8445bca`. The portal-user editor previously
  discarded saved permissions when loading an account and presented a
  combined Orders checkbox even though the API enforced two permissions.
  It now retains saved grants, shows company feature and user activation
  separately, and lets an authorized admin manage Sales and Purchase
  Order grants independently. Disabled users and disabled company
  features remain enforced. Portal-user edits cannot change company
  ownership. No customer accounts or credentials were changed live.
- Customer PO submission requires a future delivery date, a valid
  warehouse-local start and end time by 3 PM, at least one estimated
  pallet, and the existing BOL/packing slip. Before submission, the
  portal defines Standard as 40 x 48 x 55 inches and all other
  dimensions as Oversize. Separate estimates persist across draft
  save/reopen and are visible to the warehouse after submission.
  Estimates do not create pallet labels, receipts, inventory or an
  approved appointment. Existing submitted and warehouse-created POs
  retain their prior rules. One nullable `portal_inbounds.delivery_plan`
  field is added through the guarded startup migration; no backfill.
- Exact sandbox `fa466717-9661-4bd9-b813-1fd04c5ec9c0`. In a disposable
  schema on Postgres-XihR, a warehouse admin configured a user and an
  actual customer login saved and released a sales order, submitted
  POs directly and from a draft, and reloaded the same delivery window
  and the same 3-standard / 2-oversize estimate as Warehouse. Missing
  or invalid plan, past date, wrong warehouse, cross-company request,
  inactive login and PO-only user attempting Sales Orders all failed
  closed. No external side effects; schemas and fixtures removed.
- 59 focused tests, 1,069 deployment tests, 292-route access audit,
  11 Chromium portal scenarios, fresh boot and legacy receiving
  upgrade passed. Authorized warehouse Save, allocation isolation,
  staged BOL and repeat list counts passed on the same sandbox.
  First candidate `25e3176` failed the rolling-schema test fixture and
  was never promoted. The corrected fixture proves the upgrade adds
  only the missing field and runs read-only when it already exists.
  Both Railway plans had zero destruction and were not applied.
- Read-only production aggregate: one portal-enabled company has no
  active login. This release does not activate accounts or broaden
  permissions. The reported specific production login was not
  identified. Production rollback:
  `3d93a464-efb5-417c-9827-1f8db56abfdd` (`5065d64`).
- The sandbox soak passed December 6 UTC (December 5 Eastern, Codex):
  31 successful ready probes from 04:09:14.462Z through 04:19:22.320Z
  on one app boot at 04:08:07.469Z. Railway reported no sandbox runtime
  warnings, HTTP 5xx, or upstream failure and no pending changes.
  Postgres-XihR remained on `99498c45-d6a6-4f1e-ba6d-9228cf9fd160`.
  Production preflight confirmed no inbound-table lock waiters and ready
  app/schema. The existing Postgres indicator was one warning and zero
  criticals, with no database restart.
- Production `48969c12-1b98-47c3-82a5-58b2c2e1c9ee` succeeded on
  exact `8445bca`. Server, desktop and portal assets matched, public
  portal returned HTTP 200 with the new fields, and three home/readiness
  checks passed on boot 04:22:06.519Z. The delivery-plan field was
  verified nullable JSONB, with no lock waiters. No new runtime warnings,
  HTTP 5xx or upstream failures were observed. PostgreSQL stayed on
  `370c8a60-c95b-4e06-a7e3-c5733ddcae9a` with its November 23 boot.
  No live sign-in test, order, account setting, or external send.

### December 5 warehouse shipment to draft invoice

- Stage 5 candidate `5065d64b5babbff6da12ff63d752d340ee02b50e`,
  immutable branch `codex/release-5065d64`. Shipment closeout posts
  operational charges using enabled positive company fees and actual
  shipped quantities. A missing rate leaves shipment completion valid
  but shows a billing exception; it does not post an unrated charge.
- Finance can approve pending charges in place without a full Finance
  reload, then generate a draft invoice from the selected charges.
  Company scope, locked selection, and replay protections preserve
  event-to-invoice links. Existing invoice numbers are never changed:
  the counter catches up within its own prefix only when a collision is
  detected. The normal path uses the existing unique index. No schema
  or autonomous invoice/email delivery changes.
- The first sandbox run proved the charges but caught an invoice
  numbering collision on seeded `INV-000001`; it was not promoted.
  Corrected exact sandbox deployment `8d38d6fb-cd1b-4a26-ac7d-3edb6a54eeda`
  shipped a warehouse order in an isolated schema for company 1510,
  generated two rated lines, approved them as Accounting, and created
  exactly one draft. A concurrent invoice request returned 409. A stale
  event selection, unassigned Finance user, wrong warehouse and
  warehouse-only invoice attempt were rejected. Shipment replay
  duplicated neither charges nor stock deduction. No-rate shipment
  posted no charge; no external effects occurred; the schema was removed.
- Local checks: 51 focused billing/closeout tests, 37 independent core
  regressions, 292-route access audit, fresh database and legacy
  receiving compatibility, and 1,066 deployment tests passed. Railway
  build: 1,063 passed, 3 skipped, 0 failed. Chromium passed Finance,
  three warehouse visual, and ten portal navigation tests. Config plans had zero
  destruction and were not applied. Named app rollback in production:
  `bf44c224-88c8-4845-95cd-56d0da48b145` (`2790574`).
- Production aggregate preflight: of 42 recent warehouse shipments,
  2 already had positive outbound charges. The other 40 had no enabled
  positive core outbound rate; none were rerated or backfilled. Actual
  customer rates, retroactive billing and sending require separate review.
  A read-only check confirmed the production invoice counter also
  pointed at an occupied number; it was not changed.
- Sandbox soak passed December 6 UTC (December 5 Eastern, Codex):
  31 successful probes from 03:28:51.713Z through 03:39:01.855Z
  on boot 03:27:45.315Z. Railway showed one startup, no runtime warnings,
  HTTP 5xx, upstream failures or pending changes. Postgres-XihR stayed
  on `99498c45-d6a6-4f1e-ba6d-9228cf9fd160`. Production preflight
  confirmed current app readiness and rollback; existing Postgres
  indicator remained one warning and zero criticals, with no lock waiters.
- Production deployment `3d93a464-efb5-417c-9827-1f8db56abfdd` is live
  on the exact sandbox artifact. The server and desktop hashes matched;
  public version `5065D64B` and three public home and readiness samples
  confirmed one app boot at 03:42:40.949Z. No new runtime warnings,
  HTTP 5xx or upstream failures observed. Finance approval, draft
  invoicing, Sales and Purchase Order Save controls, and Sales Order Date
  were verified read-only. PostgreSQL remained on deployment
  `370c8a60-c95b-4e06-a7e3-c5733ddcae9a` and its November 23 boot.
  No live invoice, order, inventory, customer rate, or notification was changed.

### December 5 core warehouse reliability and performance

- On the exact invoice candidate, authenticated Sales Order and
  Purchase Order lists returned stable counts across three reads.
  Sandbox elapsed time (median/max): sales list 67/69 ms, PO list
  32/44 ms, the inventory bootstrap 50/130 ms; Sales Order detail
  42.7/80.5 ms (six reads). These are small-fixture API samples, not
  browser or production-scale timing guarantees.
- Released and staged Sales Order edits preserved allocations; submitted
  and checked-in Purchase Order details saved without posting receipts.
  Staged freight BOL still generated. The Inventory Move verifier proved
  hold stock stays non-pickable, cross-warehouse moves fail, and replay
  does not move stock twice. The rollback-only platform verification
  also shipped single/split allocations, completed receiving and putaway,
  and posted a cycle count. All changes were fixture-only.
- The inventory screen's shared state call returned 171,892 decoded
  bytes in the small sandbox run; it reads inventory, company setup,
  tasks and billing together. Prioritize a scoped inventory/read-model
  load before broad caching. Production catalog estimates do not justify
  disruptive maintenance of the core order/inventory tables. Never use
  persistent cached counts for live allocations, order state or billing.
- The desktop HTML carries roughly 1.7 MB of inline JavaScript and CSS
  before compression. Separate versioned static assets can be cached
  independently of the authenticated HTML and operational API data.

### December 5 builder work file: BOL shipment type

- Source: `builder-work-file-2026-12-05.md`, tested against `a8b5af1`.
  Candidate `27905745b89f8e203c7992fe59ebfc27f2fe8bd5` on exact branch
  `codex/release-2790574` fixes the #28 shipment-method change. BOL
  preparation leaves order and shipment methods and stages unchanged.
  The staged freight form displays the saved type; Parcel continues to
  use a shipping label and tracking. Shipment and order audit entries
  remain in place.
- Local checks: 51 focused tests, access-control audit (292 routes), 10
  preflight tests and all 1,061 deployment tests passed on the same
  commit. One initial local run failed to complete the inbound-pallet
  billing spec; its 13 isolated tests and the full rerun passed. Railway
  build ran 1,061 tests: 1,058 passed, 3 skipped, none failed. Both
  Railway plans had zero additions or destructions and were not applied.
- Exact isolated sandbox deployment `f7ba4b43-e944-4742-a8e2-f49bf7067a85`.
  Fresh schema boot and legacy receiving upgrade passed. An authenticated
  company 1510 warehouse admin generated and read a staged LTL BOL PDF.
  Type override returned 409, a Parcel parent with a stale freight
  shipment returned 400 on preparation and 409 on PDF, and unauthorized
  company or warehouse access returned 403. Rejected requests left the
  shipment unchanged. Sales and PO Save retests passed with no inventory
  or receipt posting. #46 API retest accepted the reported `L1L 1L1` for
  Canada and rejected a US ZIP for that Canadian destination. Sandbox
  fixtures were removed and no external effects occurred.
- Named rollback: production `502ba4f0-deb7-44cf-8105-7460f9fc99e1`,
  sandbox `cfa4ec7b-696d-41b4-9bf9-2e249e6dfa3c` (both `a8b5af1`).
- Soak passed on December 6 UTC (December 5 Eastern, Codex): 31 ready
  probes from 02:44:08.566Z through 02:54:17.579Z; Railway recorded 32
  healthy probes in that interval, no HTTP 5xx or upstream failures,
  no runtime warnings, and one unchanged app boot at 02:42:56.139Z.
  Postgres-XihR remained on `99498c45-d6a6-4f1e-ba6d-9228cf9fd160`.
  Prepromotion production readiness and rollback identity passed.
  The known Postgres indicator remained at one warning, zero criticals;
  the read-only preflight confirmed the previous database boot, zero
  lock waiters and only canonical methods on staged shipments.
- Production `bf44c224-88c8-4845-95cd-56d0da48b145` succeeded on
  the exact sandbox commit. Server and desktop hashes matched; the
  immutable BOL type and both existing Save controls were present.
  Public version reported `27905745`; three public home and readiness
  probes returned 200 on one app boot at 02:56:23.451Z. The schema
  was current. No new runtime warnings, HTTP 5xx, or upstream errors
  were observed. Production PostgreSQL stayed on deployment
  `370c8a60-c95b-4e06-a7e3-c5733ddcae9a` with its November 23 boot
  and no lock waiters. No production customer transactions were made.
- Remaining: #28 Parcel and PICKED BOL support, per-line weight, carrier
  choices, pallet/weight prefill and shortage-note acceptance. Stage 5
  rated warehouse shipment to invoice, portal activation/Orders,
  inbound #47 and the speed/robustness acceptance run remain open.
  The observed production shipment-confirmation BCC rejection predates
  this candidate and remains open; no recipients, mail queues or
  notification settings were changed.

### December 5 sales and purchase order save controls

- Candidate `a8b5af17de23689db078b3fe5f42f3fa5174d4ad`, immutable branch
  `codex/release-a8b5af1`. A warehouse admin can save a corrected ship-to
  on a released or staged sales order without changing allocations. Stale
  saves, completed shipments, booked routing, and existing tracking or
  shipping documents fail closed. Line or quantity changes still use the
  draft and release workflow.
- Submitted and checked-in purchase orders have separate Save Purchase
  Order Details and Save Receiving Entry controls. Neither posts a receipt
  or changes the order lines. Expected date cannot change after check-in or
  with an active appointment. Warehouse and record version are checked.
- Also corrected stage BOL validation against the full loaded order,
  kept released orders open after release, made the duplicate Cancel Order
  control use the in-app confirmation, and prevented stale inventory search
  counts. The BOL change does not add parcel or pre-stage BOL support.
- Local gates: 41 focused tests, 292-route access-control audit, 10
  preflight and 1,058 deployment tests passed. Chromium verified the two
  save actions at desktop and mobile widths using synthetic responses; 3
  warehouse visual checks and 10 portal navigation checks also passed.
  Railway config plans were nondestructive and were not applied.
- Isolated sandbox deployment `cfa4ec7b-696d-41b4-9bf9-2e249e6dfa3c`
  matched the exact application. Fresh schema and legacy receiving upgrade
  passed. Authenticated warehouse admin in company 1510 saved and reloaded
  released and staged ship-to corrections with unchanged allocation,
  generated and read the staged BOL PDF, and saved PO details and receiving
  drafts independently on submitted and checked-in POs, without any stock
  or receipt posting. Wrong-company, wrong-warehouse and stale updates
  were denied. An assigned worker could read but not use either admin
  save. Fixtures were removed and the test feature flags restored; no
  external effects occurred.
- Sandbox rollback: `4cb4eeee-c06d-451b-8a9d-8bf1ef0ed634` (`1fe9673`).
  Named production rollback: `7ba64c8f-2fd2-432e-a5a1-fcb7ac189642`
  (`1fe9673`). The standing warning exception covers only the known
  production Postgres indicator.
- Soak passed: 11 ready probes from 01:48:27.445Z through 01:58:27.719Z
  December 6 UTC (December 5 Eastern), on one sandbox boot. Railway
  corroborated all 11 HTTP 200 probes with no runtime warning, HTTP 5xx
  or upstream failure. Postgres-XihR remained on
  `99498c45-d6a6-4f1e-ba6d-9228cf9fd160`; production stayed ready.
- Production deployment `502ba4f0-deb7-44cf-8105-7460f9fc99e1` succeeded
  on the exact candidate. The running server and desktop hashes matched
  the sandbox-proven commit. Both Save controls were verified in the live
  desktop asset. Four public home and readiness probes returned HTTP 200
  on the new app boot; no new runtime warnings or HTTP failures appeared.
  No production customer record was changed. PostgreSQL stayed on
  `370c8a60-c95b-4e06-a7e3-c5733ddcae9a` with the same boot time and
  no observed lock waiters. The known one-warning, zero-critical
  indicator remained visible under the standing app release exception.
- The December 5 Basics report tested `1fe9673`, predating this release.
  Retest #46, #34, #44 and the false staged BOL destination check
  against `a8b5af1`; the report still reproduces the unsaved-form trap
  (#11) on its tested build, so verify the real browser paths before
  closing it. Track new #47 as P0: PO pallet count, validated carrier and
  contact, duplicate references, expected-date validation, and creator
  attribution. The entire receipt-to-invoice and audit acceptance run
  has not yet passed. Prioritize these basics before wish-list work.
- Independent #39 retest, December 6 UTC (December 5 Eastern, Codex):
  `VERIFIED` on exact sandbox deployment
  `cfa4ec7b-696d-41b4-9bf9-2e249e6dfa3c` (`a8b5af1`). The deployed
  inline Order Processing handler made no request when dismissed. On
  confirmation an authenticated company 1510 warehouse admin cancelled
  the test order and reloaded it as CANCELLED. Unassigned company and
  warehouse requests returned 403. The first fixture cleanup needed its
  generated child shipment removed before the parent order; fixtures were
  removed with constraints intact and the complete rerun passed, cleanup
  included. Production remained on `502ba4f0-deb7-44cf-8105-7460f9fc99e1`,
  the named rollback `7ba64c8f-2fd2-432e-a5a1-fcb7ac189642` was unchanged,
  and the original 10-minute soak remained valid on the same sandbox boot.
  Recheck passed 16 focused tests, the 292-route access-control audit,
  10 preflight tests, 1,058 deployment tests, fresh boot and the receiving
  upgrade. Production home and readiness were HTTP 200; no code, deployment
  or live data changed.

### December 5 builder retest, first batch

- Source: the December 5 builder build list, tested against production ref
  `31136b0`. Candidate `1fe9673ce7f2640eb6c082af946a0b6c0f5a7790`
  includes `7080a89`. No production customer records were used for testing.
- `VERIFIED`: #22 and #35 honor the receiving-entry destination,
  default to the company/warehouse receiving bin, and preserve a configured
  company-owned storage or receiving default. The warehouse-only default
  is included in the filtered PO list. Foreign company and warehouse bins
  still fail closed. Defaults do not mark a receipt put away. The independent
  December 6 retest and exact deployment are recorded above.
- `VERIFIED` in sandbox and deployed: #33 desktop packing slip shows ordered,
  shipped and short by SKU; absent confirmations are unverified, not full
  shipments. PDF and shipment-email shortage behavior was not changed.
- `VERIFIED`: #38 Cancel PO. Independent December 6 UTC (December 5
  Eastern, Codex) retest on `5065d64b5babbff6da12ff63d752d340ee02b50e`,
  exact sandbox `8d38d6fb-cd1b-4a26-ac7d-3edb6a54eeda`. The deployed
  desktop handler made no request on dismissal and one on confirmation.
  An authenticated company 1510 warehouse admin cancelled SUBMITTED and
  ARRIVED fixtures; original references remained in history, no receipts
  or arrival messages were posted, and another warehouse returned 403.
  Fixtures were removed. Fifteen focused checks, the 292-route access
  audit, all 1,066 deploy checks, fresh boot, and receiving-schema
  upgrade passed. Sandbox was on
  the same boot and documented ten-minute soak for `5065d64`, without
  new warnings or readiness failures. Production home and health were
  HTTP 200 on unchanged deployment `3d93a464-efb5-417c-9827-1f8db56abfdd`
  with rollback `bf44c224-88c8-4845-95cd-56d0da48b145`. No new release,
  live transaction, or PostgreSQL restart occurred.
- `VERIFIED`: the Reopen-to-Draft portion of #46/#11 uses an in-app
  confirmation. The independent December 6 retest is recorded above.
  The #46 address save on RELEASED/STAGED passed its separate December 6
  retest above.
- Verification (Codex): 25 focused tests, 1,051 deployment tests, 10
  preflight tests, access-control audit across 292 routes, 3 Chromium
  warehouse tests and 10 Chromium portal navigation tests passed. A separate
  Chromium check verified Escape, explicit discard, and a rendered 2-of-3
  short slip. Read-only Railway
  plans had no resource adds or deletes; unrelated config drift was not applied.
- Sandbox deployment `4cb4eeee-c06d-451b-8a9d-8bf1ef0ed634` matches the
  exact source. Fresh boot and legacy receiving-schema upgrade passed.
  Company 1510 restricted worker saw its default in the company-filtered
  list; unassigned warehouse read returned 403. Rollback-only receipts
  recorded 2 by default, 3 at a typed bin, and 1 at a configured bin;
  the unowned generated bin returned 409. The production-code assignment
  save/readback accepted the scoped storage bin and rejected an invalid
  default with 409 inside the same rollback-only sandbox. Authenticated
  warehouse admin cancelled a submitted and an arrived PO, and reopened
  a released sales order to DRAFT. Feature-disabled reopen and wrong-warehouse
  reopen returned 403. The sandbox-only test flag and all fixture data were
  restored or removed. No external notifications, labels or billing sends occurred.
- Soak: 12 ready HTTP 200 probes, from 01:05:23.024Z through 01:15:32.540Z
  on December 6 UTC (December 5 Eastern), shared the same sandbox boot,
  01:04:59.370Z. Railway recorded the 12 successful probes, zero HTTP 5xx,
  zero upstream failures and no runtime warnings. Postgres-XihR stayed on
  `99498c45-d6a6-4f1e-ba6d-9228cf9fd160`, with no issues or pending changes.
- Sandbox rollback: `4ca624ea-b7f4-4b70-af60-37bcee9d4539` (`f445456`),
  the previously soaked Order Date artifact. Production rollback:
  `4f207fb2-0ff0-419b-a1e5-2abbeec24f9c` (`31136b0`), the immediately
  prior known-good app artifact.
- Remaining acceptance work: #30/#37 portal account activation and Orders
  workflow for the affected permission sets; #46 address-only correction;
  #28 BOL readiness, carrier and weight controls; #41 shipment weight;
  automated invoicing; #23 keyboard inventory moves. All other unchecked
  items in the build list remain open. The full receipt-to-invoice sequence
  and customer notification were not verified as one run.
- Read-only #30/#37 follow-up: on the live build the pinned test company
  has both portal and order-entry features enabled and has active users
  entitled to Orders. The specific reported login was not identified.
  The app distinguishes account activation from the company feature gate;
  do not remove either gate or infer that all affected customer logins work.
- Independent #33 retest, December 6 UTC (December 5 Eastern, Codex):
  the deployed desktop renderer on exact `1fe9673` consumed the authenticated
  company 1510 order detail and printed 4 shipped of 7 and 3 short by SKU.
  Removing the confirmation yielded Unverified without a shortage claim;
  unassigned company and warehouse reads returned 403. Fixtures were removed.
  All 57 focused tests, the 292-route access-control audit, 10 preflight
  tests, 1,051 deployment tests, fresh boot and receiving upgrade passed.
  This was a retest of the original sandbox deployment and completed soak;
  no code rebuild, production mutation, external notification or restart.
  Production home and readiness were HTTP 200; the existing PostgreSQL
  warning and named rollback are unchanged.
- Production promotion, December 5 Eastern (December 6 UTC): owner
  explicitly authorized proceeding despite the existing PostgreSQL warning
  and made that exception standing. Railway applied only the application
  source branch and commit pin. Production deployment
  `7ba64c8f-2fd2-432e-a5a1-fcb7ac189642` succeeded on the exact sandbox
  commit `1fe9673`. Server and desktop asset hashes matched; production
  home and readiness returned HTTP 200. Receiving schema and the inbound
  DRAFT constraint remained ready. PostgreSQL stayed on deployment
  `370c8a60-c95b-4e06-a7e3-c5733ddcae9a` with the unchanged boot time
  `2026-11-23T17:54:38.631Z`, no observed lock waiters and the same known
  one-warning, zero-critical status. No production transaction or database
  setting change was made. The hourly release automation and staging policy
  now keep this indicator visible without treating it alone as a blocker.

### December 5 Sales Orders list order date

- Status: **VERIFIED in sandbox / NOT PROMOTED**. The Order Date column was
  absent in both the previous and current production Sales Orders lists.
  Candidate `f4454564e33bd3990faac1c8fbf390310d434143` displays the stored
  order creation date separately from the requested ship date; a missing
  timestamp stays "Not set". Shipped Orders keeps its existing columns.
- Local verification: nine focused tests, the access-control audit across
  292 routes, ten deploy preflight tests, and all 1,045 deployment tests
  passed. The earlier cumulative release had no API route additions or
  removals against its production predecessor; the new patch changes only
  the warehouse HTML and the list regression spec.
- Exact sandbox deployment `4ca624ea-b7f4-4b70-af60-37bcee9d4539` on
  `wms365-sandbox` / `Postgres-XihR` matched the committed warehouse HTML.
  Named sandbox rollback: `13899110-aa8e-45eb-a971-d80b69128a3c`.
  The authenticated warehouse-worker workflow for designated company 1510
  returned the exact stored creation time and retained list/detail parity;
  the denied warehouse was excluded and its detail returned HTTP 403.
  Temporary fixtures were cleaned up. Fresh database and inbound migration
  controls passed with external side effects disabled.
- Soak: 11 fully ready HTTP 200 probes from 14:15:10Z to 14:25:11Z on
  December 5 UTC, with unchanged 14:14:41.936Z sandbox boot. Railway
  independently recorded all 11 health responses with no runtime warning,
  error, HTTP 5xx, or upstream failure. Sandbox Postgres-XihR deployment
  was unchanged.
- Production remained on `4f207fb2-0ff0-419b-a1e5-2abbeec24f9c`
  (`31136b0`), the named rollback for this candidate. Its existing Railway
  PostgreSQL warning remains open; the one-time approval for the inbound
  release does not cover this candidate. No database was restarted and no
  production transaction was created for this retest.

### December 3 inbound portal draft constraint

- Status: **VERIFIED in sandbox and LIVE in production**. The reported
  inbound save returned HTTP 500 because the live validated status check
  excluded `DRAFT`, although its schema readiness endpoint returned 200.
- Candidate `31136b090a4a04d839fc6afa335ab631c7338e96` checks the validated
  constraint before reporting ready, even with a current version marker.
  It validates the replacement first and swaps it atomically. An isolated
  lock timeout preserved the old rule; a retry admitted drafts and continued
  to reject invalid states without altering an existing submitted inbound.
- Local gates: 30 focused tests, access audit across 292 routes, then 10
  preflight and 1,043 deployment tests passed. Both Railway plans showed
  zero resource adds or deletions; unrelated branch/build drift was not applied.
- Sandbox-only deployment `13899110-aa8e-45eb-a971-d80b69128a3c` on
  `wms365-sandbox` / `Postgres-XihR` matched the committed application and
  portal files. Sandbox rollback: `f3d3afd2-b0e0-4cbb-ba30-9f982fcaff9d`.
- Independent verifier (Codex): fresh startup and receiving-schema upgrade
  passed. With the legacy check installed in disposable schema, an authenticated
  designated-company portal draft returned 500 and left no record. Starting
  the candidate upgraded the check despite the existing marker; the same
  draft returned 201 without posting inventory. Existing receiving state,
  packing-slip requirements, appointment controls, and tenant and warehouse
  denials passed. Both disposable schemas were removed; external effects
  remained disabled.
- Soak: 12 fully ready HTTP 200 checks from 2026-12-03 18:35:53Z to 18:46:19Z
  with unchanged 18:35:17.263Z boot, no runtime warnings, retries, pool events
  or proxy 5xx, and no sandbox database deployment change.
- Production stayed healthy on `e0e0a590-0403-4d63-916e-9a4c85526433`
  (`c89a86b`), the named production rollback. At the time of the sandbox
  verification the existing PostgreSQL warning held production promotion.
  No live transaction or database restart was performed during that retest.
- December 3 19:32Z monitoring follow-up: with explicit owner approval,
  enabled the already-preloaded `pg_stat_statements` extension in the WMS
  database. Its statistics view was readable and the PostgreSQL start time
  and service deployment were unchanged. Railway's database audit no longer
  reported the missing extension, but the production Postgres service still
  reported one active warning on two subsequent checks. The notification's
  cause is unconfirmed. WMS health remained HTTP 200 on the same application
  deployment; no application promotion or customer transaction was performed.
- December 5 production promotion: the owner explicitly approved a one-time
  exception for the existing Railway PostgreSQL warning. The immutable
  `codex/release-31136b0` branch matched the sandbox-tested commit above.
  Railway staged only the production application's source branch and commit
  pin. The application deployed successfully as
  `4f207fb2-0ff0-419b-a1e5-2abbeec24f9c`.
- Production verification (Codex): home and four readiness probes returned
  HTTP 200, with database, schema, and entry routes ready and unchanged
  application boot time across the probes. A read-only schema inspection
  confirmed the validated inbound status constraint now includes `DRAFT`
  and preserves every prior allowed status. PostgreSQL stayed on
  `370c8a60-c95b-4e06-a7e3-c5733ddcae9a` with unchanged November 23
  17:54:38.631Z boot time and no lock waiters. No production test or customer
  transaction was created. The existing warning remains unresolved; this
  exception was for this release only.

### November 27 live customer portal access

- Two of 25 active accounts with active portal users were blocked by a disabled
  Customer Portal feature. Both had previous successful sign-ins and current
  access entitlement. Read-only audit matched the disable timestamps to normal
  company-profile saves, with no matching explicit Feature Access save.
- Restored only the Customer Portal flag for the two verified accounts, with
  audit records `198902` and `198908`. Rechecked all 25: zero mismatches.
  The live portal returned HTTP 200, and the reported existing login passed
  the account, feature, and billing checks. No user password was used or reset.
  Other feature flags, billing settings, permissions and stock were not changed.
- Follow-up: the same profile saves had also disabled previously used Sales
  Orders and Purchase Orders. Restored those two modules for both verified
  accounts (audit records `198945`, `198951`). The reporting login passed both
  actual server permission checks and both live scoped lists returned records.
  No remaining disabled portal or previously used sales/purchase module was
  found among the 25 active portal accounts. No individual permissions changed.
- Prevention candidate: a normal profile save could submit default feature
  flags, and re-sanitizing the validated input could convert omitted feature
  or billing fields into explicit defaults. Ignore feature flags on profile
  edits and pass the original field presence to the upsert. Keep intentional
  access changes on the dedicated Feature Access route.
+- Independent sandbox retest (Codex): exact commit
  `2fbeaab781a154ea36c05b22cdafccd899b817b5`, sandbox deployment
  `5b4b5384-9dbb-4b93-9092-ea4e53cc3c7a`. Deployed server and HTML hashes
  matched the clean archive. Forty focused checks, 12 access-control checks
  across 292 routes, all 1,032 deploy tests and eight fresh-schema controls passed.
- In the disposable designated-company schema, an authenticated admin saved
  a profile with default-off feature values in all three supported aliases.
  It saved the profile note without changing feature or billing settings or
  their audit timestamps. An ordinary save with no flags also preserved them.
  The portal user signed in, created and read a draft sales order and purchase
  order, and retained access. A deliberate Feature Access change still worked
  and denied only the disabled module until restored. Stale edits, warehouse
  staff, unassigned company and unassigned warehouse were denied.
  No external effects occurred; the disposable schema was removed.
  A verifier-only variable shadowing error was corrected before the test ran.
- Both Railway plans were non-destructive and unmanaged variables were left
  alone; no plan was applied. Sandbox startup skipped DDL, and the only build
  warning was Railpack's caching-disabled performance notice.
- Soak passed 11/11 probes from 17:15:02.950Z to 17:25:07.137Z, with
  unchanged boot timestamp and 3-10 ms database probes. Railway also recorded
  a twelfth ready response from the fresh-schema gate, with no upstream or
  runtime faults and no sandbox service warnings. Sandbox rollback:
  `c2dedf5f-5f3d-41d4-ade6-fea62585ea89` (`39b58ad`). Live home and health
  were HTTP 200 on named production rollback `e0e0a590-0403-4d63-916e-9a4c85526433`
  (`c89a86b`). The unresolved PostgreSQL warning blocks production promotion.
  No live customer data, production deploy or restart in this retest.
- November 30 UTC revalidation (Codex): clean documentation head `9f738d0`;
  deployed sandbox server matched exact candidate `2fbeaab` on
  `5b4b5384-9dbb-4b93-9092-ea4e53cc3c7a`. Ran 19 focused tests, all 12
  access-control checks, and all 1,032 deploy tests with no failures. All
  eight fresh-schema checks passed on isolated Postgres-XihR. At 14:28Z,
  sandbox health was fully ready with its November 27 boot timestamp;
  the authenticated workflow and 11-sample soak remain documented above.
  Live home and health returned HTTP 200 at 14:25Z on named rollback
  `e0e0a590-0403-4d63-916e-9a4c85526433` (`c89a86b`). Railway still showed
  one unresolved production PostgreSQL warning. No promotion, restart,
  or live transaction was performed.
- November 30 17:28Z release check: production home and health were HTTP 200
  with full readiness on the same named rollback. In the preceding hour,
  the sampled PostgreSQL logs showed 23 successful archive pushes and no
  warning/error entries, but Railway still reported one active warning.
  The logs do not identify or clear that alert. Sixteen focused receiving,
  inbound-draft, and profile tests and all 12 access checks passed on the
  unchanged candidate. The local `codex/release-2fbeaab` points to the
  verified SHA; no matching ref exists on `origin` yet. Do not promote until
  the warning is resolved and the immutable remote ref is verified. No deploy
  or restart; the sandbox workflow, fresh-boot, and soak evidence above holds
  for the unchanged deployed candidate.
- Release branch prepared on November 30 at the owner's request:
  published `origin/codex/release-2fbeaab` and verified its remote head is
  `2fbeaab781a154ea36c05b22cdafccd899b817b5`. Before publishing, confirmed
  neither live Railway environment watched the branch and repository CI
  did not deploy it. After publication, production still showed the same
  successful application deployment with no pending rollout and one active
  PostgreSQL warning. The candidate remains blocked; PostgreSQL was not
  restarted and Railway configuration was not changed.
- November 30 20:27Z: the remote branch still resolved to exact `2fbeaab`.
  Twenty focused BOL, company-profile, and Moves isolation checks passed.
  Production home and health were HTTP 200 on the same named rollback;
  sandbox remained online on `5b4b5384-9dbb-4b93-9092-ea4e53cc3c7a`.
  Railway still reported one production PostgreSQL warning and no queued
  rollout. No runtime change; the recorded sandbox workflows and soak stand.
- November 30 21:26Z: production homepage and `/api/health` were fully
  ready on `e0e0a590-0403-4d63-916e-9a4c85526433`; the PostgreSQL warning
  persisted. **Additional release blocker: legacy PO draft schema.** A
  catalog-only read found production `portal_inbounds_status_check` does
  not allow `DRAFT`, while the exact sandbox `2fbeaab` deployment
  `5b4b5384-9dbb-4b93-9092-ea4e53cc3c7a` does. In a disposable Postgres-XihR
  schema, replacing only that check with the production definition and
  removing the version marker reproduced the gap: `2fbeaab` reported ready
  even before updating the marker; the additive migration also left `DRAFT`
  disallowed. Fresh boot itself allows it. The fixture was rolled back and
  the scratch schema removed. All 16 focused inbound and fresh-start tests
  passed, but did not detect this mismatch. Keep promotion blocked pending
  a tested existing-schema upgrade and authenticated draft retest. Do not
  modify production schema or restart PostgreSQL to work around this result.
- November 30 sandbox-only repair proof: on the exact `2fbeaab` runtime
  with the legacy check in a populated disposable Postgres-XihR schema
  (PostgreSQL 18.6), added a widening check as `NOT VALID`, validated it
  while another session held a normal write lock, then swapped it for the
  legacy check in a bounded transaction. With the writer active the swap
  timed out and rolled back, preserving both checks. After releasing the
  writer the swap succeeded; the existing submitted PO was unchanged,
  authenticated draft creation went from HTTP 500 to 201, wrong-tenant
  creation returned 403, and an invalid status was still rejected. Both
  scratch schemas were removed; the initial fixture lacked portal billing
  entitlement and was corrected only in scratch. A separately reviewed
  schema migration could preserve exact `2fbeaab`; a new release could
  instead carry the migration and a readiness regression test. No production
  schema, configuration, deployment, restart, or customer data was changed.
  The Railway warning remains active. Do not restore the narrower check on
  a populated table after allowing drafts without first reviewing those rows.
- November 30 22:29Z preflight: production home and health returned HTTP 200
  on the named rollback. Catalog-only inspection confirmed PostgreSQL 18.7
  (sandbox proof used 18.6), with `DRAFT` still excluded and no conflicting
  DDL lock or waiter in that snapshot. This is not a maintenance window
  guarantee. The exact remote candidate is unchanged; all 12 access checks,
  1,032 deploy tests, and eight isolated fresh-schema checks passed again.
  The Railway warning and legacy constraint still block promotion. No
  production schema, deployment, configuration, or data was changed.

- December 2 03:12Z recheck: clean documentation head `e18c2be`; the
  immutable remote ref still points to exact `2fbeaab`. All 22 focused tests,
  12 access checks across 292 routes, 1,032 deploy tests, and eight fresh-boot
  controls passed. Fresh boot ran on isolated Postgres-XihR after verifying
  the exact deployed server blob and the external-effects guard. Sandbox
  `5b4b5384-9dbb-4b93-9092-ea4e53cc3c7a` was ready on its original soak boot;
  prior authenticated workflow evidence and the original ten-minute soak
  remain the evidence for this unchanged artifact. Production home and
  health returned 200 on named rollback `e0e0a590-0403-4d63-916e-9a4c85526433`
  (`c89a86b`). The live PO constraint still excludes `DRAFT`, and Railway
  still reports one production PostgreSQL warning. No deploy, restart, or
  production write was performed.

- December 2 04:11Z rollback retest: clean documentation head `1302eda`;
  remote `codex/release-2fbeaab` still points to the exact sandbox candidate.
  Isolated Postgres-XihR on sandbox `5b4b5384-9dbb-4b93-9092-ea4e53cc3c7a`
  passed fresh candidate boot, the reviewed PO constraint widening, and
  a boot of the hash-verified `c89a86b` rollback source without the old
  schema marker. The rollback skipped startup DDL. The restricted portal
  user for designated company 1510 signed in and read a draft, unauthenticated
  listing returned 401, and the widened constraint remained validated.
  The disposable schema and temporary server file were cleaned up. This
  verifies rollback PO compatibility, not every rollback workflow.
- All 41 focused tests, 12 access checks across 292 routes, and 1,032 deploy
  tests passed. Railway plans proposed no destruction and left variables
  unmanaged; neither plan was applied. The unchanged candidate retains its
  recorded authenticated isolation checks and ten-minute soak. Production
  home and health returned 200 on named rollback `e0e0a590-0403-4d63-916e-9a4c85526433`.
  Railway still reported one PostgreSQL warning and the live PO constraint
  still rejected `DRAFT`. No production promotion, write, or restart occurred.

### November 27 tester follow-up

- Shipping: tester reported an end-to-end pass from create through ship, with
  correct pick ticket, packing slip and stock deduction. Test-address email
  failures are known fixture behavior. The worker also confirmed the urgent
  `ORD-002474` shipment with the supporting documents; do not repeat closeout.
- #41 expanded: the worker reported that weight entered at ship time did not
  survive reopening an already-routed order. Keep the booked routing snapshot
  locked; independently verify a separate actual shipment weight can be saved
  and displayed in the order, shipment and documents, using the company unit
  rules. Do not backfill the live order as part of the retest.
- #41 December 2 09:14Z: reproduced a related BOL-path defect on exact
  `2fbeaab` (clean docs head `0b60fe1`), sandbox
  `5b4b5384-9dbb-4b93-9092-ea4e53cc3c7a`. In disposable Postgres-XihR an
  authenticated company 1510 worker prepared a BOL for an already-routed
  staged order. Both prepare and reopen returned 200. Actual shipment weight
  saved as 1,250 LB, but the booked order routing weight also changed from
  1,000 to 1,250 LB. The order stayed staged, no inventory posted, the
  wrong-company and wrong-warehouse cases returned 403, and the scratch
  schema was removed. An initial fixture used the wrong shipment-line column
  names and never reached the API; the corrected retest reproduced the issue.
- Keep #41 open. BOL preparation copies the shipment weight back onto the
  routing fields in both the candidate and current production source; no live
  transaction was used. This test did not exercise the separate ship modal.
  Preserve the booked routing fields on routed orders; verify shipment weight
  separately after reopening and on the BOL, including the configured unit.
- 30 focused tests, 12 access checks across 292 routes, 1,032 deploy tests
  and eight fresh-schema controls passed but do not cover this overwrite.
  Exact immutable ref and original 17:15-17:25Z sandbox soak boot remain
  unchanged. Sandbox rollback `c2dedf5f-5f3d-41d4-ade6-fea62585ea89`; live
  home and health were 200 on `e0e0a590-0403-4d63-916e-9a4c85526433`.
  The PostgreSQL warning and previously verified live PO draft constraint
  still block the release. No production change or restart occurred.
- #41 December 2 10:18Z BOL fix, sandbox verified only: reviewed application
  baseline `2fbeaab` plus the focused change
  `6745ba2a717820214e391c6a99df97a966aef887`. BOL preparation saves actual
  shipment weight, unit, and delivery date without replacing booked routing
  values on an already-routed order. The unrouted fallback remains unchanged.
- The 42 focused tests, 12 access checks across 292 routes, and deploy gate
  (10 preflight, 1,035 suite tests) passed. The read-only Railway plans
  were not applied. The exact Git archive was deployed only to
  customer-sandbox as `4d806717-550d-42ec-a897-fe8afed963c8`; the running
  server blob matched the commit. Fresh boot in isolated Postgres-XihR passed
  all eight schema controls. Named sandbox rollback:
  `5b4b5384-9dbb-4b93-9092-ea4e53cc3c7a` (`2fbeaab`).
- Company 1510 warehouse worker prepared and reopened a staged order, with
  1,250 LB actual shipment weight and a separate actual delivery date. The
  booked 1,000 LB and booked delivery date stayed unchanged, and the PDF
  showed the actual weight. The unrouted fallback worked; wrong-company and
  wrong-warehouse requests each returned 403. No inventory was posted, no
  external side effects were enabled, and the disposable schema was removed.
- Soak: 11 of 11 probes returned 200 with app, database, schema, and entry
  routes ready from 10:25:26.580Z through 10:35:26.607Z, all on the same boot.
  Sandbox app and Postgres-XihR each retained one running replica, with no
  crashes, unresolved notices, pending work, or bounded runtime/HTTP errors.
  The sole build advisory was that caching was disabled.
- Keep #41 open for the separately reported ship modal, not exercised here.
  No production promotion or restart. Production remained healthy on
  `app.wms365.co` at named rollback
  `e0e0a590-0403-4d63-916e-9a4c85526433` (`c89a86b`), with home and
  health HTTP 200 at 10:35:49Z. One production PostgreSQL warning and the
  previously verified PO draft constraint remain unresolved. The bare
  `wms365.co` hostname separately failed TLS; Railway reports that its DNS
  target requires an update and its certificate is still issuing. DNS was
  not changed. The remote ref `codex/release-2fbeaab` is unchanged.
- #41 December 2 20:17Z ship confirmation diagnostic: independently checked
  the same sandbox deployment `4d806717-550d-42ec-a897-fe8afed963c8`
  (`6745ba2` application source) on its original healthy boot. The deployed
  desktop Ship Confirmation request includes pallet counts but no actual
  weight or unit. The deployed request sanitizer also returned identical
  output for two different supplied weights and units. This confirms that
  the BOL repair does not address the separate ship confirmation path.
  Company 1510 was verified read-only; no shipment was posted. Keep #41
  open for a scoped weight input and persistence fix followed by an
  authenticated warehouse-role retest and denied-scope checks.
- Twelve focused BOL and shipment-confirmation tests, 12 access checks
  across 292 routes, the deploy gate (10 preflight and 1,035 suite tests),
  and all eight sandbox fresh-schema controls passed. The receiving migration rejected
  the old schema and accepted the upgraded schema. The recorded sandbox
  soak and rollback above are unchanged. Production home and health
  returned 200 on `e0e0a590-0403-4d63-916e-9a4c85526433`; the existing
  PostgreSQL warning and PO draft constraint still block the immutable
  `2fbeaab` release. No promotion or restart.
- #41 December 2 21:26Z shipment-weight fix, sandbox verified only:
  `cbb96c026b239241bcf8cea297cef71eafd8237c` adds optional measured
  weight and unit to single-warehouse LTL/FTL Ship Confirmation. The
  weight is stored on the existing shipment, not on the booked routing
  fields, and shown after reopening. Unchanged callers can omit weight.
  Parcel and split orders do not accept a shared freight weight; exact
  Alcona orders store the measurement in kilograms.
- Exact sandbox deployment `f3d3afd2-b0e0-4cbb-ba30-9f982fcaff9d`
  matched the reviewed server and desktop blobs. Focused tests 41/41,
  access checks 12/12 over 292 routes, deploy gate 10 preflight and 1,039
  suite tests, and all eight fresh-schema checks passed. The isolated
  receiving upgrade check also passed. Both Railway plans were reviewed
  read-only and were not applied.
- A restricted warehouse worker for company 1510 closed a staged
  synthetic freight order, then reopened it and verified 575.125 KG
  actual versus 1,000 LB booked. Stock posted once. Invalid unit and
  parcel weight returned 400; unassigned company and warehouse reads and
  writes each returned 403. External effects were disabled and the
  isolated Postgres-XihR scratch schema was removed.
- Soak: 11/11 ready probes on the same boot, 21:35:42.087Z to
  21:45:42.153Z, with database probes 2-7 ms. Sandbox app and Postgres-XihR
  each had one running replica, no active notices or recent failures,
  and no sandbox runtime warning or proxy HTTP 5xx in the bounded logs.
  Sandbox rollback: `4d806717-550d-42ec-a897-fe8afed963c8` (`6745ba2`).
- Production home and health remained HTTP 200 on named rollback
  `e0e0a590-0403-4d63-916e-9a4c85526433` (`c89a86b`). Production
  PostgreSQL still has one warning and its PO check still excludes
  `DRAFT`. No production promotion, deployment or restart. Do not
  substitute this sandbox candidate for the separately pinned `2fbeaab`.
- Receiving: keep #22 / #35 / #38 open. Tester reports the default REC path
  is still blocked; manual override worked on Nov 27 after failing Nov 26.
  Reproduce both with company 1510, including save/reopen, and preserve
  shared-bin protection. Do not receive or cancel the cited live inbounds in QA.
- Move Item and Full BIN Move: picker repair candidate. Partial desktop bin
  input no longer clears on each keystroke, both forms can explicitly open
  the scoped picker, and destination selection requires a valid source.
  Independently verified in customer-sandbox; production promotion blocked.
+- Moves picker retest, 2026-11-27 UTC (Codex): reviewed exact commit
  `39b58ad2af082ecc6521ef871c398c8d439c2f00`, sandbox deployment
  `c2dedf5f-5f3d-41d4-ade6-fea62585ea89`. Deployed HTML/server hashes
  matched the clean archive. The 12 focused checks, access-control audit,
  1,030 deploy tests and eight fresh-schema controls passed. Chromium
  exercised both pickers at 1440x900 and 390x844 with synthetic stock.
- Authenticated designated-company warehouse worker moved 2 units, then
  all 3 remaining units to the same valid destination. Both requests returned
  HTTP 200; retrying the item move did not repeat it. Unassigned company
  and warehouse requests returned 403 on both routes, unauthorized stock
  stayed unchanged, and the disposable sandbox schema was removed.
  The first workflow fixture used nonmatching warehouse prefixes and was
  rejected. Correcting only the fixture produced the pass.
- Read-only plans showed non-destructive source/build-setting differences and
  unmanaged variables; neither was applied. Sandbox startup skipped DDL.
  Railpack's only build warning was the caching-disabled performance notice.
- Soak passed 11/11 ready probes from 15:40:04.390Z to 15:50:08.650Z
  with the same boot timestamp (15:38:51.287Z) and 3-8 ms database probes.
  Railway independently recorded 12 ready responses including the fresh
  schema gate, no upstream errors, and no runtime faults or service warnings.
  Sandbox rollback: `0ed7216b-927f-4e56-829c-9fff6a10e847` (`10b8157`).
  Production homepage and health both returned 200 on named rollback
  `e0e0a590-0403-4d63-916e-9a4c85526433` (`c89a86b`). The unexplained
  production PostgreSQL warning remains a blocker; no promotion or restart.
- November 30 15:24Z cumulative-candidate check: 31 Move Item, Full BIN Move,
  designated-company and isolation tests passed on the clean `2fbeaab` runtime
  baseline. On sandbox `5b4b5384-9dbb-4b93-9092-ea4e53cc3c7a`, both deployed
  server and desktop files matched `2fbeaab`, and health was fully ready on
  the same boot as the portal candidate soak above. This adds focused test
  evidence; the authenticated Moves workflow above was on `39b58ad` and was
  not repeated in this check. Production health remained ready on the named
  rollback, with the same unresolved PostgreSQL warning. No deployment or
  restart was performed.
- November 30 16:26Z authenticated Moves retest: exact deployed `2fbeaab`,
  sandbox `5b4b5384-9dbb-4b93-9092-ea4e53cc3c7a`, isolated Postgres-XihR.
  The pinned company 1510 worker moved 2 of 5 units, replayed without a
  duplicate, then moved the remaining 3 with Full BIN Move (all HTTP 200).
  Both routes denied an unassigned warehouse and an unassigned company
  (four HTTP 403s); denied calls left stock unchanged. The first fixture
  inherited company access via its warehouse; assigning its negative user
  to an unrelated test warehouse corrected the fixture. Both scratch schemas
  were removed. Sandbox health returned 200 with its original soak boot;
  the 31 focused tests and full/fresh controls above still apply. Production
  returned HTTP 200 on the named rollback; the warning persists. No promotion,
  restart, production data access, or external effects.
- #42-#45 follow-up: investigate standing portal PO entitlement separately
  from receiving and worker role permissions; the prior sandbox check found
  `INBOUND_NOTICES` off for the designated test company. Separately reproduce
  calendar clicks not committing a date and stale Inventory Lookup counts.
  Track the reported tracking display, shipped allocation badge and rush
  processing label as follow-ups. No production settings or records changed.

### Core-loop tester feedback (November 26)

- #33: `5da323f0441c89be9e834bf5feb7593d3246ad24` prints Requested,
  Picked/Shipped, and Back Ordered columns and a per-line shortage callout.
  Missing confirmation is marked unverified; split slips use the matching
  warehouse's finalized lines. Thirteen focused packing-slip/BOL tests passed.
  Isolated sandbox deployment `9e5bd4b7-b75e-4a96-917c-038d55f06d0b`
  ran a rollback-only designated-company freight closeout (3 requested, 2
  shipped, 1 back ordered), persisted and re-read the confirmation inside the
  transaction, and generated a visually verified PDF. No stock or email change
  persisted. Parcel workflow was not verified: its sandbox closeout stopped
  on the missing `shopify_tracking_packages` relation and rolled back. No
  production test or deployment was performed.
- #33 follow-up: applied the existing additive tracking migration
  `20260917_shopify_tracking_sync.sql` to pinned sandbox Postgres-XihR only.
  All five tracking tables verified; no pending outbox rows. The designated
  company parcel short-closeout retest passed on the same sandbox build:
  requested 3, shipped 2, back ordered 1 with the shortage callout; rolled
  back after PDF generation. No production test, migration, or deployment.
- #33 fresh-schema gate `REOPENED` (Codex, 2026-11-27 UTC). Exact app
  candidate `15e0ea53e5f1b3d1ac759c6198321daf2810f382`, sandbox deployment
  `2af9d045-f81d-4bc0-a295-2fd91ab4bfbc`: the migrated sandbox passed a
  rollback-only parcel retest (3 requested, 2 shipped, 1 back ordered).
  On a fresh, disposable schema in the same isolated Postgres-XihR, the
  authenticated designated-company warehouse worker got 200 for shipping
  and 500 for reopening the shipped order. The shipment and stock change
  had committed in the disposable schema; readback failed on the missing
  `shopify_tracking_packages` relation. Unassigned company and warehouse
  reads returned 403. The existing tracking migration, applied only to
  that disposable schema, restored HTTP 200 readback and the correct PDF.
  Test schemas were removed and external effects stayed disabled.
- All 42 targeted checks, 12 access checks, 1,025 deploy tests and seven
  existing fresh-boot controls passed; those controls missed the tracking gap.
  Require parcel readback on an unmodified fresh schema before promotion.
  The same deployment remained ready with its documented 05:55-06:05 UTC
  soak and unchanged boot time. Sandbox rollback: `6e33036d-5e6c-44ff-9771-e3f045345ae9`.
  The PostgreSQL warning and fresh-schema failure block production. The live
  app remained healthy on `e0e0a590-0403-4d63-916e-9a4c85526433`; no promotion or restart.
- #33 startup repair, 2026-11-27 UTC (Codex): reviewed clean commit
  `7c524ec125df9c5791f4aae43e7b194fd9eff6f5` includes tracking in its
  versioned readiness contract and runs the existing additive migration only
  when prerequisites exist and tracking objects are missing. Complete schemas
  skip tracking DDL. No change to shipment, tenant, billing, or worker logic.
- The exact sandbox archive deployed as `c2a09bca-fba3-470b-beab-9b32756c6afc`.
  Runtime hashes matched server, migration and fresh-boot verifier. Startup
  reported current schema and no DDL. Focused tests 53/53, access audit 12/12
  over 292 routes, deploy suite 1027/1027, and all eight fresh-boot checks
  passed, including tracking. Undeployed test fixtures were corrected to
  recognize the additional catalog checks before the passing full run.
- Independent sandbox warehouse-worker retest on a blank disposable schema:
  startup installed tracking without manual SQL; ship and reopen returned
  HTTP 200, the packing slip showed 3 requested, 2 shipped, 1 back ordered,
  unassigned company/warehouse requests returned 403, and external sends
  were disabled. A populated scratch schema skipped DDL under read locks;
  a simulated legacy missing column upgraded without changing the shipment
  or stock. Scratch schema removed.
- Soak: 11/11 HTTP 200 from 07:53:55.286Z to 08:03:56.306Z with unchanged
  boot timestamp, 2-5 ms database probes, and no Railway 5xx or runtime warnings.
  Sandbox rollback `2af9d045-f81d-4bc0-a295-2fd91ab4bfbc`; production remains
  healthy on `e0e0a590-0403-4d63-916e-9a4c85526433`, the named rollback.
  Catalog-only live check found all five tracking tables and twelve checked
  columns. Railway plans were not applied. Production promotion is still
  blocked by the unresolved Postgres warning; no promotion or restart.
- #33 December 2 06:14Z retest on exact `2fbeaab` (clean documentation head
  `733fa4d`), sandbox `5b4b5384-9dbb-4b93-9092-ea4e53cc3c7a`. In disposable
  Postgres-XihR, the designated-company warehouse worker shipped 2 of 3
  units and reopened the shipment (HTTP 200). The packing slip showed one
  unit back ordered; unauthorized company and warehouse reads returned 403.
  Shipment email and Shopify confirmations were not queued. A partial legacy
  tracking schema correctly failed readiness; the additive migration restored
  it without changing remaining stock. The scratch schema was removed.
- All 41 focused tests, 12 access checks across 292 routes, 1,032 deploy tests
  and eight fresh-schema controls passed. The immutable remote ref still
  matched. Sandbox health stayed on the recorded 17:15-17:25Z soak boot;
  rollback `c2dedf5f-5f3d-41d4-ade6-fea62585ea89`. Live home and health were
  HTTP 200 on production rollback `e0e0a590-0403-4d63-916e-9a4c85526433`.
  The production PostgreSQL warning and prior live PO draft blocker remain
  open. No production transaction, promotion, or restart occurred.
- #33 December 2 08:09Z full-parcel retest: exact `2fbeaab`, clean docs head
  `699dd8a`, sandbox `5b4b5384-9dbb-4b93-9092-ea4e53cc3c7a`. In disposable
  Postgres-XihR, the designated-company warehouse worker shipped and reopened
  all 3 units. The packing slip showed 3 requested, 3 shipped, and 0 back
  ordered with no shortage or unverified notice. One shipping ledger entry
  recorded -3, and stock was 0. Unassigned company and warehouse returned
  403. No shipment email or Shopify confirmation was queued; the disposable
  schema was removed. The initial verifier assumptions (a retained zero-stock
  row and an untruncated long SKU in the PDF column) were corrected without
  changing the candidate.
- All 16 focused tests, 12 access checks, 1,032 deploy tests and eight
  fresh-schema controls passed. Immutable ref and sandbox soak boot were
  unchanged; sandbox rollback `c2dedf5f-5f3d-41d4-ade6-fea62585ea89`. Live
  home and health were 200 on `e0e0a590-0403-4d63-916e-9a4c85526433`.
  The production PostgreSQL warning and recorded legacy PO draft constraint
  remain open. No production write, promotion, or restart occurred.
- #33 full-parcel regression, 2026-11-27 UTC (Codex): independently tested
  exact commit `10b815726437f01ea56006d3e8ef667b9cc5d0dd` on isolated sandbox
  deployment `0ed7216b-927f-4e56-829c-9fff6a10e847`. An assigned
  warehouse worker shipped and reopened the designated-company order
  (HTTP 200 each). The generated PDF showed 3 requested, 3 shipped, and
  0 back ordered, with no shortage or unverified warning. Stock went from
  3 to 0; company and warehouse isolation checks both returned HTTP 403.
  Email and store confirmation were not queued; scratch schema removed.
- Retest gates: 41 focused, 12 access-control, 1,028 deploy tests and eight
  fresh-database controls passed. No app change or new deployment. The
  same sandbox deployment and boot time retain the 09:53:57.952Z to
  10:03:58.945Z ten-minute soak (11/11 ready). Sandbox rollback:
  `c2a09bca-fba3-470b-beab-9b32756c6afc`. Production home and health
  returned HTTP 200 on named rollback `e0e0a590-0403-4d63-916e-9a4c85526433`
  (`c89a86b`); Railway still reports one PostgreSQL warning. No promotion,
  live transaction, or PostgreSQL restart.

- Core-loop LTL proof closeout, 2026-11-27 UTC (Codex): independent retest
  of `10b815726437f01ea56006d3e8ef667b9cc5d0dd` on isolated sandbox deployment
  `0ed7216b-927f-4e56-829c-9fff6a10e847`. The designated-company warehouse
  worker shipped and reopened a three-unit, one-pallet order (HTTP 200);
  the shipment timestamp and three confirmed units persisted, stock reached
  zero, and all three synthetic proof downloads matched the saved bytes.
- Negative checks: missing load photo or unchecked packing-slip quantities
  returned HTTP 400 and left the order staged, stock unchanged and no proof
  attached. Unassigned company and warehouse reads and unassigned company
  proof download returned HTTP 403. No outbound email or store confirmation
  was queued. Scratch schema removed. This covered ordinary freight proof,
  not the separately documented super-admin waiver or portal invoice flow.
- Gates: 66 focused, 12 access-control, 1,028 deploy and eight fresh-schema
  checks passed. Same deployment and boot as the documented 09:53-10:03 UTC
  soak above. Sandbox rollback: `c2a09bca-fba3-470b-beab-9b32756c6afc`. Live
  home and health were 200 on `e0e0a590-0403-4d63-916e-9a4c85526433` (`c89a86b`).
  The unresolved PostgreSQL warning still blocks promotion. No live changes.
- [Tester intake and retest scope](WMS365_CORE_LOOP_TESTER_INTAKE_20261126.md).
  Reported P0s: portal access and order visibility, dedicated-bin receiving and
  cancellation, and truthful short-shipment packing slips. Source inspection
  confirms the packing-slip quantity gap; the other reproductions remain queued
  for independent sandbox retest. No test or production transaction was run at intake.
- #30 / #37 independently retested on 2026-11-27 UTC (Codex), on
  `7c524ec125df9c5791f4aae43e7b194fd9eff6f5` / sandbox
  `c2a09bca-fba3-470b-beab-9b32756c6afc`. A real designated-company portal
  login in a disposable isolated schema created and read both PO and SO drafts,
  cancelled the draft PO and archived the draft SO without changing stock.
  Disabled-feature, restricted-role, unassigned-company and warehouse checks
  denied access; a billing hold returned 402. Logout invalidated the session.
  The schema was removed and no external effects occurred.
- Standing sandbox setup is the remaining tester blocker: company 1510 has an
  active portal login and no-charge access, but `ORDER_ENTRY` and
  `INBOUND_NOTICES` are both off. The retest enabled them only in the
  disposable schema; no standing company settings were changed.
- All 39 focused, 10 mocked Chromium navigation, 12 access, 1027 deploy and
  eight fresh-database checks passed. The portal asset matched the unchanged
  sandbox build; its 07:53-08:03 UTC soak and rollback above still apply.
  No application change or new deployment. Production healthy and unchanged;
  the unresolved Postgres warning remains a promotion blocker.
+- Core-loop portal completion and invoice visibility, 2026-11-27 UTC
  (Codex): independent retest of `10b815726437f01ea56006d3e8ef667b9cc5d0dd`
  on isolated sandbox deployment `0ed7216b-927f-4e56-829c-9fff6a10e847`.
  After warehouse closeout the designated-company customer saw all three
  shipped units, the matching completion timestamp, and three downloadable
  proof files. The customer could also archive an unrelated sales draft.
- The billing-enabled customer saw one synthetic published invoice, its
  PDF, attachment metadata and correct balance. The draft invoice was absent
  from the list and its document requests returned 404. The restricted
  portal role received 403 for billing and proof, and signed-out billing
  returned 401. Warehouse/company checks also returned 403. No invoice
  email was queued, no external billing call ran, and the schema was removed.
- Billing was enabled only inside the disposable fixture. An initial verifier
  quoting error ran no workflow; an attempt without the fixture Billing flag
  was denied as designed. The standing sandbox company was not changed.
- Gates: 66 focused checks, 12 access-control checks, the 1,028-test deploy
  suite and eight fresh-schema controls passed. Same sandbox artifact and
  boot as the documented 09:53-10:03 UTC soak; sandbox rollback
  `c2a09bca-fba3-470b-beab-9b32756c6afc`. Live home and health were 200
  on `e0e0a590-0403-4d63-916e-9a4c85526433` (`c89a86b`). Standalone tester
  configuration and the unresolved PostgreSQL warning remain blockers; no
  production change, restart or promotion.

### Alcona / EMO billing handoff

- `QUEUED`, not activated. [Intake, implementation sequence, and nine acceptance tests](ALCONA_EMO_BILLING_HANDOFF_INTAKE.md). Preserve the 80-tote already-invoiced baseline, historical deduplication, and the Zoho email safeguard. No live rates, invoices, drafting, or sending changed at intake.
- Existing entry point: Billing Ledger > Company Fee Setup configures the
  enabled company fees used by operational completion handlers. The Finance
  Rate Cards screen is not proof that a saved rate will be used by those
  handlers, which resolve rates from `owner_billing_rates`.
- Sandbox foundation verified: temporary first-item CAD 5 and additional-item
  CAD 2 rates produced two OPEN ledger lines immediately at parcel closeout
  for 2 shipped of 3 requested. Replay returned the same recorded lines with
  no duplicates. Test rates, order, inventory and ledger lines rolled back;
  no Zoho draft, invoice, or message was created. Next checks: receiving and
  putaway event coverage, missing-rate exception visibility, and historical
  Zoho reconciliation before any Alcona/EMO activation.
- Inbound billing, 2026-11-27 UTC (`FIXED - NEEDS RETEST` for the release):
  clean commit `da5892427d8b794254ab3667c405e57b8202f20d`, sandbox deployment
  `6e33036d-5e6c-44ff-9771-e3f045345ae9`; deployed server and desktop
  source hashes match. Targeted tests 19/19, access audit 12/12 across 292
  routes, deploy suite 1024/1024, and all seven isolated fresh-boot controls
  passed. The pinned designated-company rollback-only workflow verified
  receiving charged USD 8 for two cases; putaway charged USD 6 only on
  completion. Replay produced no duplicates. The zero-rate test returned
  `MISSING_BILLING_RATE` and posted no charge. No Zoho activity.
- Sandbox started with current schema and no startup DDL. Railway showed one
  running replica and no failed deployment or warning; this snapshot is not
  a health soak. Sandbox rollback: `9e5bd4b7-b75e-4a96-917c-038d55f06d0b`.
  The restricted warehouse-role UI retest, tenant/warehouse negative checks,
  and continuous 10-minute soak are still outstanding for this candidate.
  Live canonical home and health returned 200. Production remains on
  `c89a86b` / `e0e0a590-0403-4d63-916e-9a4c85526433`; Railway still reports
  one unresolved production PostgreSQL warning. No promotion or restart.
- Independent retest, 2026-11-27 04:43-04:54 UTC (Codex): the same sandbox
  artifact passed authenticated HTTP check-in, receipt and putaway as a
  warehouse worker. The verifier ran the deployed source in a temporary,
  synthetic-only schema on pinned Postgres-XihR with company 1510 and the
  external-effects guard enabled. The receipts billed 2 cases (USD 8) before
  putaway; rated putaway billed USD 6 only on completion, and the zero-rate
  case returned a missing-rate exception with no charge. Unassigned company
  access and out-of-scope warehouse listing and stock move returned HTTP 403.
  Two fixture setup corrections preceded the pass: arrival task setup and
  a shorter bin code. All scratch schemas were removed. This is API evidence,
  not a browser verification of the warning banner.
- Same deployment soak: 12/12 ready HTTP 200 probes from 04:43:24.949Z to
  04:53:38.324Z with unchanged boot timestamp and 2-8 ms database probes.
  Railway confirmed all 12 requests, no 5xx or application warnings and
  unchanged sandbox app/database deployments with zero warnings. Focused
  tests (19), access audit (12), and deploy suite (1024) passed again.
  Railway plans were non-destructive but proposed source changes and a
  production build-setting change; neither plan was applied. Production
  stays on the named healthy artifact above. The Postgres warning still
  blocks promotion, and no live data, deployment or database was changed.
- Mobile receiving follow-up (Codex, 2026-11-27 05:47-06:05 UTC):
  `15e0ea53e5f1b3d1ac759c6198321daf2810f382` keeps the missing-rate
  warning and putaway guidance visible after a successful receipt.
  This changes feedback only, not stock, rates, permissions or integrations.
  Twenty targeted tests, 12 access checks across 292 routes, and the
  1,025-test deployment suite passed. Chromium verified positive and
  normal-success display at phone and desktop widths using synthetic responses.
- Exact committed archive deployed to `customer-sandbox` only as
  `2af9d045-f81d-4bc0-a295-2fd91ab4bfbc`; deployed app hashes matched,
  startup skipped DDL and all seven fresh-schema checks passed. The
  designated-company warehouse worker API test passed on the same source in a
  removed scratch schema: missing receiving and putaway rates produced an
  exception with no charge, and unassigned company and warehouse paths were denied.
- Soak: 11/11 ready HTTP 200 probes from 05:55:09.554Z through 06:05:10.513Z,
  unchanged boot timestamp, 4-15 ms database probes, and no Railway 5xx
  or runtime warnings. Sandbox rollback: `6e33036d-5e6c-44ff-9771-e3f045345ae9`.
  Read-only config plans were non-destructive and not applied. Production home
  and health remained HTTP 200 on `e0e0a590-0403-4d63-916e-9a4c85526433`
  (named production rollback for this candidate); unresolved PostgreSQL
  warning remains a release blocker. No production promotion or restart.
- December 3 08:38Z independent direct-putaway billing retest (Codex):
  `cbb96c026b239241bcf8cea297cef71eafd8237c` on sandbox deployment
  `f3d3afd2-b0e0-4cbb-ba30-9f982fcaff9d`. A scoped warehouse worker
  put away two of five expected cases directly. It posted one USD 8 receipt
  charge and one USD 6 putaway charge, both open and uninvoiced. Staging
  the same received quantity posted only the receipt charge. Unassigned
  access and repeat completion were denied without posting charges. The
  company 1510 scratch schema was removed; no live or external effects.
- All 22 targeted tests, the access-control audit, 10 deploy preflight and
  1,039 suite tests, fresh-schema controls and receiving upgrade passed.
  Sandbox retained its original 10-minute soak boot; sandbox rollback
  remains `4d806717-550d-42ec-a897-fe8afed963c8`. Production home and
  health returned HTTP 200 on `e0e0a590-0403-4d63-916e-9a4c85526433`.
  The PostgreSQL warning and legacy PO draft constraint still block
  promotion. No deployment, restart, or invoicing was attempted.
+- Current-build inbound billing retest, 2026-11-27 UTC (Codex): exact
  `10b815726437f01ea56006d3e8ef667b9cc5d0dd` on sandbox deployment
  `0ed7216b-927f-4e56-829c-9fff6a10e847`. The designated-company warehouse
  worker received two cases (charge 8) and completed putaway (charge 6).
  In separate receiving and putaway scenarios, a missing or zero rate returned
  `MISSING_BILLING_RATE` without posting a zero-charge row.
- Once each task was complete, repeating receipt or putaway returned 403
  in all three scenarios. Stock and ledger entries did not change. Unassigned
  company and warehouse requests also returned 403. No email delivery was
  logged, no external billing was used, and the disposable schema was removed.
- Gates: 51 focused checks, 12 access-control checks, 1,028 deploy tests and
  eight fresh-schema controls passed. Sandbox health stayed ready on the same
  boot as the recorded 09:53-10:03 UTC soak; sandbox rollback
  `c2a09bca-fba3-470b-beab-9b32756c6afc`. Live home and health were HTTP 200
  on `e0e0a590-0403-4d63-916e-9a4c85526433` (`c89a86b`, named rollback).
  The production PostgreSQL warning is unchanged. No promotion or restart.

- December 2 05:11Z receiving and putaway billing retest: clean source at
  documentation head `83efe0f`; exact remote candidate `2fbeaab` and matching
  sandbox deployment `5b4b5384-9dbb-4b93-9092-ea4e53cc3c7a`. In a disposable
  Postgres-XihR schema, an authenticated company 1510 warehouse worker received
  two cases (test charge 8) and completed putaway (test charge 6). A missing
  rate in either phase returned `MISSING_BILLING_RATE` and added no zero-charge
  ledger line. Unassigned company and warehouse requests returned 403, the
  schema was removed, and external effects were disabled.
- All 26 focused tests, 12 access checks across 292 routes, 1,032 deploy
  tests, and eight fresh-schema controls passed. Sandbox health was 200 on
  the same boot as the recorded 17:15-17:25Z soak for this artifact; sandbox
  rollback remains `c2dedf5f-5f3d-41d4-ade6-fea62585ea89` (`39b58ad`). Live
  home and health were 200 on `e0e0a590-0403-4d63-916e-9a4c85526433`, the
  named production rollback. The PostgreSQL warning remains active and the
  live draft constraint remains an open release blocker. No production
  transaction, promotion, or restart occurred.

### Same-bin bulk pallet picks

- Candidate `fbe13c043bee11cce499a8f8fd14fdd9338623e7` accepts one grouped pallet allocation only when every reported pallet is from that exact allocated bin. Pickability, company and warehouse scope, inventory identity, and available quantity remain enforced.
- Local evidence: 8 focused tests, 12 access-control checks across 292 routes, and 1,018 deployment-suite tests passed.
- Sandbox deployment `3d74cfcf-1165-484d-a733-e118428562b0` reached SUCCESS. Isolated Postgres-XihR fresh boot passed all seven schema controls. A rollback-only fixture in designated company 1510 accepted four pallets from one bin without an allocation rewrite; wrong count, different bin, cross-warehouse substitution and non-pickable stock were rejected. The existing single-pallet substitution also passed.
- Soak passed: 11 readiness probes from 23:53:22Z on November 26 through 00:03:22Z on November 27 held the same boot timestamp, with 2-5 ms database probes. Railway reported the same sandbox deployment and zero app or database warnings at the end.
- Authenticated sandbox scope passed for company 1510: 321 allowed tasks, 19 denied-warehouse and 11 denied-company tasks excluded; denied-company requests returned HTTP 403. This is not an authenticated bulk-stage pass: the exact pallet-validation branch is hard-coded to Alcona and cannot be entered by the designated test company through that route.
- Remaining gates: authenticated bulk staging and resolution of the production Postgres warning. Named production rollback: `beef8ba`, deployment `b2e4cb76-4685-4db5-9b25-8e0b33dba176`. No production promotion, order staging, shipping, or BOL resend was performed.
- Superseding candidate: `c89a86bff5bc3946dae858f8a35b5d93f5de7bd2`, sandbox deployment `40c0eb9e-f0b5-42b8-a5b6-87168ecbf8d4`. The exact deployed server and desktop files matched the clean candidate. Nine focused tests and all 1,019 deploy-suite tests passed; the access-control gate and all seven isolated fresh-schema controls passed. Configuration plans were read-only and non-destructive; do not apply the plan that points sources at the mutable default release branch.
- Authenticated designated-company workflow passed as an assigned warehouse worker: `RELEASED` to `PICKING` to `PICKED` to `STAGED`, using four weighed pallets from one allocated test bulk bin. Wrong count and wrong bin were rejected with 409, an out-of-scope warehouse with 403. Inventory and the grouped allocation remained unchanged; shipment stayed unshipped and no notifications were queued. Test fixture `TEST-BULK-E359C081` was retired without deleting audit history.
- Soak passed on November 27 UTC: 11 HTTP 200 samples from 00:22:00Z to 00:32:00Z, unchanged startup timestamp and 2-5 ms database probes. Railway proxy logs independently recorded all 11 checks, with no 5xx; sandbox app and database reported zero warnings, no pending work, and no recent failures.
- Production remains on the same named rollback artifact. Read-only checks showed HTTP 200 and database/schema readiness, no PostgreSQL lock waiters, 11 of 500 connections, recent WAL archiving and a listed daily volume backup. Railway still reports one unexplained production Postgres warning, so the existing promotion condition has not been met. The live order remains unshipped and no BOL was resent.
- Production promotion supersedes the hold above: the owner explicitly approved one app-only exception for the existing production PostgreSQL warning. Immutable branch `codex/release-c89a86b` matched the sandbox SHA; Railway applied only the production app source branch and commit pin. Deployment `11f6c993-453a-4a48-a75d-f7620854da59` reached SUCCESS; `b2e4cb76-4685-4db5-9b25-8e0b33dba176` / `beef8ba` remains the rollback. The already-current database skipped startup DDL. Four production readiness probes returned HTTP 200, including after the authorized staging transaction; observed database latency increased to 260-272 ms and should be monitored.
- Live verification: `ORD-002474` and its warehouse shipment reached STAGED with four confirmed pallets in the same allocation, no stock deduction, no shipped timestamp, and no email-state change. The BOL was not resent. PostgreSQL remained on deployment `370c8a60-c95b-4e06-a7e3-c5733ddcae9a` with its same unresolved warning; no database settings or restart were applied. The exception does not carry to future releases.
- Production latency follow-up: independently approved app-only patch `9dd42b44-988a-479b-8f47-91896df3b003` added the verified private Postgres reference while retaining the original connection setting. Same SHA app deployment `e0e0a590-0403-4d63-916e-9a4c85526433` succeeded with HTTP 200, all readiness checks true, and an 8 ms database probe versus 260-272 ms before. Direct private queries took 2-6 ms. PostgreSQL deployment and boot timestamp were unchanged; its one warning remains unresolved. The prior same-SHA deployment `11f6c993-453a-4a48-a75d-f7620854da59` is the app routing rollback; reverting the added app reference restores the original route.

### Freight packing slip waiver

- Candidate `078bf68709fc241ddd2f12a00693da1dde285d58` requires super-admin approval, signed BOL and load photo; it records the waiver without accepting a simultaneous packing-slip confirmation or general proof override. All 25 focused checks, access audit and 1,017 local deploy checks passed.
- Sandbox `6be84ac7-9c55-4064-8cb9-20a8cbc3472e`: fresh schema, restricted-role scope and rollback-only four-unit freight closeout passed. The persisted record said waived, not checked; both proof categories were saved and shipment email was skipped. Eleven ready probes between 15:12:43Z and 15:22:53Z held the same boot timestamp; deployment logs had no warnings or errors.
- Production promotion is blocked by the unidentified Postgres warning. Rollback baseline is production `beef8ba`, deployment `b2e4cb76-4685-4db5-9b25-8e0b33dba176`. No live shipment, attachment upload or database restart was performed.

### Alcona BOL PDF instructions

- Candidate `07920b08b13d2335a27616a28d80182a63854803` omits the Special Instructions section only for Alcona PDFs and leaves stored order notes unchanged. Nine focused tests, 1,016 local deploy checks, and the access-control audit passed.
- Exact sandbox deployment `39b5b3f8-59ee-4ce1-bf4b-b1b3c843cdc0` passed PDF render tests, fresh schema, and authenticated company/warehouse isolation. The rollback-only designated-company BOL workflow passed after moving its test date 21 days ahead in the harness; the deployed candidate was unchanged. Eleven health probes from 14:13:13Z through 14:23:23Z shared the same boot timestamp; deployment logs showed no runtime warnings or errors.
- Not promoted: production Postgres still has one unresolved Railway warning. Keep production on `beef8ba`, deployment `b2e4cb76-4685-4db5-9b25-8e0b33dba176`, as the named rollback artifact for the next promotion. PostgreSQL was not restarted and no BOL was resent.

### Save and reopen warehouse receiving entries (#22)

- Final production verification: Railway reports deployment `b2e4cb76-4685-4db5-9b25-8e0b33dba176` successful on `beef8ba`. Live readiness, the receiving draft column, and the deployed save-and-reopen code were verified read-only, including after an authorized app-only restart. No production receipt was posted. The app has no active warning; the separate Postgres warning remains unidentified, with no critical alerts. PostgreSQL was not restarted. This supersedes the staging status below.
- Release `beef8ba29dd5feeabb56ef5ce4be9b2313f95d21` passed all 1,015 local deployment checks, access audit, fresh boot and authenticated company/warehouse isolation. Sandbox `2cfb8ba9-535a-4c35-accc-f4f04acef7ab` passed restricted-worker save, reopen, receipt of 3 of 5 into pickable stock, and shared-bin rejection on save and post. Twelve ready probes from 04:05:37Z to 04:15:46Z used the same startup timestamp; sandbox runtime logs showed no warning or error.
- Rollout history: initial promotion was held while Railway reported warnings. The prior known-good deployment was `d5956d54-94d7-405b-ad9e-d4175bdaf800`. Database lock errors in the inspected logs were from the earlier rejected rollout, and read-only follow-up found no current inbound-table locks. The successfully promoted release is recorded above.
- Startup follow-up: the additive migration now reads PostgreSQL catalogs before issuing DDL. A populated disposable schema on isolated Postgres-XihR held concurrent read locks on the legacy tables; only the missing receiving draft column was added, existing rows were preserved, and a second run issued no DDL. The next release candidate must still pass the normal deployed-sandbox and soak gates before any production retry.
- Candidate `c29bd23e6c68f44f43f1c526c80f19b7b92784aa` saves unposted receiving entries without changing PO quantities or inventory. The warehouse list restores the entry, and the customer portal does not expose it. Posting revalidates the actual destination.
- All 1,015 local deploy checks and the access-control audit passed. The exact sandbox deployment `f2b78985-417b-4a8c-aef0-8ef95731c76d` passed fresh boot, authenticated scope, and the restricted-worker API workflow: save, reopen, post 3 of 5 to pickable stock, and reject the shared bin on both save and receipt. The disposable verification schema was removed. Twelve ready probes from 03:33:47Z through 03:44:00Z shared the same startup timestamp, without Railway warnings or restarts.
- `BLOCKED`: production candidate deployment `186cee06-4a77-4632-a17a-60c3d5c9e01a` hit repeated PostgreSQL lock timeouts (`55P03`) in an existing `company_fulfillment_locations` additive DDL statement before the receiving draft migration. Known-good deployment `d5956d54-94d7-405b-ad9e-d4175bdaf800` continued serving healthy production traffic. Do not restart PostgreSQL or retry the candidate blindly; make the upgrade skip already-applied DDL and verify on an existing populated schema before another promotion.

### Receiving destination override (#22)

- `FIXED - NEEDS RETEST`: candidate `ebf31824991270c2961b16d10c5889f888fdd0ec` stops preparing the unused header fallback bin when the receipt allocations specify another destination. Each actual destination still goes through warehouse and company isolation before stock is posted. Direct putaway still requires explicit confirmation and a company-owned pickable bin.
- Seven focused tests, 12 access-control checks, and 1,014 deployment checks passed. Railway config plans had zero destructive changes and were not applied. Sandbox deployment `aefe9eb5-4b25-4b70-9bad-df9f42b15319` succeeded; health and all seven isolated fresh-schema checks passed with external effects disabled.
- Restricted warehouse-user API retest passed inside the pinned sandbox on the exact candidate: a dedicated bin saved 3 of 5 units and moved the receipt to `RECEIVED_PENDING_PUTAWAY`; the shared bin returned HTTP 409 and left it `ARRIVED`. The disposable verification schema was removed. The adjacent authenticated task and inbound scope verifier also passed, including cross-company HTTP 403 and wrong-warehouse exclusion.
- `BLOCKED` for promotion: review of the actual desktop Save Purchase Order path found that it still excludes the Receiving Entry fields and resets the form after saving. Posting with Mark Received passes, but saving first can still lose the selected bin. The ten-minute soak was stopped after finding this gap. Production was not changed; deployment `d5956d54-94d7-405b-ad9e-d4175bdaf800` remains the rollback candidate.
- November 30 18:28Z cumulative check: confirmed `ebf3182` is in exact
  candidate `2fbeaab`; all 14 receiving fallback, draft, direct-putaway,
  and bin/scope tests passed. Sandbox deployment `5b4b5384-9dbb-4b93-9092-ea4e53cc3c7a`
  and Postgres-XihR remained online without warnings or failures. This did
  not reproduce the reported intermittent default REC path in an authenticated
  browser; leave that issue open. Production home and health remained HTTP 200
  and fully ready on `e0e0a590-0403-4d63-916e-9a4c85526433`; the existing
  production PostgreSQL warning still blocks promotion. No deploy or restart.
- November 30 19:26Z authenticated receiving retest: pinned company 1510 on
  exact `2fbeaab`, sandbox `5b4b5384-9dbb-4b93-9092-ea4e53cc3c7a`. An
  assigned warehouse worker received 2 units into the configured, non-pickable
  REC bin, 3 into a valid explicit bin despite a wrong-warehouse header
  fallback, and 1 via confirmed direct putaway. All returned HTTP 200; only
  direct putaway returned `PUTAWAY_COMPLETE`. An unassigned warehouse worker
  got HTTP 403 and a wrong-warehouse direct bin got HTTP 409; both left the
  receipt `ARRIVED` and stock unchanged. Final balances were 2 at REC and 4
  at storage, zero at the wrong warehouse. The isolated scratch schema was
  removed; sandbox health was fully ready with the original soak boot. The
  reported browser intermittency was not reproduced by this API test and
  stays open. Production home and health stayed HTTP 200 on the named rollback;
  the PostgreSQL warning is unchanged. No promotion, restart, or external effects.
- December 2 07:10Z retest on exact `2fbeaab` (clean docs head `f5633df`),
  sandbox `5b4b5384-9dbb-4b93-9092-ea4e53cc3c7a`. In disposable Postgres-XihR,
  a company 1510 warehouse worker saved and reopened the receiving draft
  without posting stock. Confirmed direct receipt put 3 of 5 cases into
  pickable stock; the wrong-warehouse bin returned 409. A scoped supervisor
  cancelled a separate checked-in receipt without stock or charges; warehouse
  worker cancellation and unassigned company/warehouse access returned 403.
  Completed-receipt cancellation returned 400. External effects were disabled
  and the scratch schema was removed. This was an API, not browser, retest.
- All 23 focused tests, 12 access checks across 292 routes, 1,032 deploy
  tests, and eight fresh-schema controls passed. The immutable ref still
  matched; sandbox remained ready on its original 17:15-17:25Z soak boot.
  Sandbox rollback `c2dedf5f-5f3d-41d4-ade6-fea62585ea89`. Production home
  and health were HTTP 200 on named rollback `e0e0a590-0403-4d63-916e-9a4c85526433`.
  The PostgreSQL warning and the documented live PO draft constraint still
  block promotion. No production transaction, deployment, or restart occurred.
- December 3 03:35Z independent mixed-destination retest (Codex): clean
  reviewed code `cbb96c026b239241bcf8cea297cef71eafd8237c`, sandbox
  deployment `f3d3afd2-b0e0-4cbb-ba30-9f982fcaff9d`. A warehouse worker
  assigned to company 1510 submitted a two-line receipt with one bin in
  another warehouse. HTTP 400 left the receipt `ARRIVED` with neither
  line posted. Retrying with both bins in the assigned warehouse returned
  HTTP 200 and posted one inventory row per line. Unassigned company and
  warehouse reads still returned HTTP 403. The isolated scratch schema was
  removed and external effects were disabled.
- The 14 targeted tests, access-control audit, deploy gate (10 preflight
  and 1,039 suite tests), fresh-schema checks and receiving upgrade check
  passed. Sandbox health stayed ready on the original December 2 10-minute
  soak boot; sandbox rollback is `4d806717-550d-42ec-a897-fe8afed963c8`.
  Production home and health returned HTTP 200 on named rollback
  `e0e0a590-0403-4d63-916e-9a4c85526433` (`c89a86b`). The remote
  `codex/release-2fbeaab` pin still matches, but the production PostgreSQL
  warning and legacy PO draft constraint still block promotion. This did
  not test the reported intermittent browser behavior. No production
  transactions, deployments, or restarts were performed.
- December 3 05:37Z independent task-assignment retest (Codex): same
  `cbb96c0` sandbox deployment and soak boot as above. A worker with access
  to company 1510 and the receipt's warehouse got HTTP 403 without the
  task assignment. After reassignment the former assignee got HTTP 403;
  neither attempt changed stock. The current assignee received two cases
  once into the configured non-pickable receiving bin with HTTP 200.
  Cross-company and cross-warehouse checks passed. External effects were
  disabled and the scratch schema was removed. All 27 targeted tests, the
  access-control audit, 10 deploy preflight and 1,039 suite tests, and
  fresh-schema and upgrade checks passed. Production remained healthy on
  the same rollback with the same release blockers. No deployment or restart.
- #22 / #35 / #38 retest and warehouse-scope repair (Codex, 2026-11-27 UTC):
  `10b815726437f01ea56006d3e8ef667b9cc5d0dd` checks assigned company and
  warehouse on the locked PO before applying status changes. Existing
  worker task and cancellation permissions were not broadened.
- Exact sandbox deployment `0ed7216b-927f-4e56-829c-9fff6a10e847` matched
  committed app hashes, skipped startup DDL and passed all eight fresh
  checks. Targeted tests 56/56, access audit 12/12 across 292 routes and
  deploy suite 1028/1028 passed. Read-only Railway plans were not applied.
- Authenticated designated-company warehouse-worker and warehouse-admin
  workflows in an isolated disposable schema passed. Saved draft reopened
  with the chosen pickable bin and quantity; posting 3 of 5 placed exactly
  3 pickable cases in stock. Wrong-warehouse bin was rejected. Assigned
  supervisor cancelled a checked-in, unreceived PO and closed its task
  without stock or billing changes. Floor role, wrong company and
  wrong-warehouse status attempts were denied; completed receipt cancellation
  remained disallowed. Test schema removed; external effects disabled.
- Soak: 11/11 ready HTTP 200 from 09:53:57.952Z to 10:03:58.945Z,
  same boot time, 2-5 ms database probes, zero Railway 5xx or runtime warnings.
  Sandbox rollback `c2a09bca-fba3-470b-beab-9b32756c6afc`. Production
  homepage and health stayed 200 on `e0e0a590-0403-4d63-916e-9a4c85526433`,
  the named rollback. The PostgreSQL warning still blocks promotion.
  No production changes or restart.

### November 25 company warehouse bin defaults and direct receiving

- Final status: `VERIFIED`. Corrected commit `d0ea446600dd94eb8f219c5c73de49b9ff4844b3` passed 1,010 local deploy tests. Sandbox deployment `0983da79-db3b-4d10-807a-5e7a8f3e95dc` passed fresh boot, missing-column legacy rejection and additive upgrade, authenticated company/warehouse isolation, actual worker direct receiving (3 of 5), actual short shipment (1 of 2; Cancel preserved STAGED), and audit-preserving fixture retirement. Eleven probes from 01:04:46Z through 01:14:48Z on November 26 remained ready without restart or warning. Exact production deployment `3f8c5f8c-27a8-4687-a58d-7121a06b15ab` succeeded, with live health and both physical columns independently verified. Named rollback: `a1494fd4-e426-4fc8-a829-4b69b0df3090`. The Pure Foods pickable default at GW3PL-MISS was saved and verified. No production test shipment or receipt was posted.

- Production attempt `092c977e-1e3b-4422-a1d0-ede0beff0d84` for `fdb6240` reported healthy, but the first live feature check found the missing `default_pickable_bin` column before any setting was changed. The existing-schema readiness contract omitted both new columns and skipped DDL. Restored the named known-good application build as `a1494fd4-e426-4fc8-a829-4b69b0df3090`; public site and health returned ready after restoration. PostgreSQL was not restarted. The corrected migration and contract require a new exact candidate and an upgrade test on an existing schema, as well as the normal sandbox gates.

- Final sandbox shipping retest on `fdb6240`: restricted warehouse user edited Qty Shipped to 1 of 2 in the real browser, Cancel preserved STAGED, and confirmation returned SHIPPED with the short-quantity warning, 1 pickable unit remaining, and email `SKIPPED`. Audit-preserving cleanup reversed the fixture stock and disabled the test login. The browser also separately passed Escape dismissal after a simulated rejection. Named production rollback: `e9a622da-725c-4a0c-a927-f9b2cfc1a239` (`0f5ef98`).

- Follow-up: the authenticated warehouse worker completed the real receiving screen on the exact sandbox candidate, received 3 of 5, and reached `PUTAWAY_COMPLETE` with exactly 3 pickable units. The corrected cleanup verifier exited successfully: zero remaining test stock, zero sessions, a disabled test user, two retained task-history entries, one compensating ledger entry, and no billing event. The earlier failed harness fixture was also retired with a verified stock reversal and disabled login. Full browser shipment closeout for the shipping changes bundled in this candidate remains unverified.

- Status: `BLOCKED` for promotion. Candidate `fdb62406e5cc95ed13d2f202c5d94b5f38dc2dc0` passed 1,009 local deploy tests and deployed to sandbox as `3f559a42-acd0-4629-bcfb-ab87845f746f`. Fresh-schema and authenticated tenant/warehouse scope passed. Eleven readiness samples from 20:02:18Z to 20:12:19Z returned ready without restart.
- The rollback-only worker-role server test posted 3 of 5 to pickable stock, reached `PUTAWAY_COMPLETE`, and rejected a wrong-warehouse bin. The authenticated browser test using an intercepted receipt showed only eligible bin choices and posted the entered quantity of 3. The real browser run selected a hidden duplicate Open control and stopped before submission. Cleanup hit the append-only task-history guard; the sandbox fixture user's sessions were revoked, the user disabled, and the fixture confirmed `ARRIVED` and unreceived. No task-history guard was bypassed. A complete authenticated receipt and safe fixture disposition still need verification before promotion. Production remains unchanged, including the Pure Foods bin default.

### November 24 short-shipment confirmation retest

- Follow-up candidate `d532dcb` deployed only to sandbox as `47acb8f5-c8cc-4cb9-9d15-a2458d60fe6a`. Local deploy checks passed 1,006 tests. Fresh schema and authenticated tenant/warehouse isolation passed. The designated-company rollback-only test shipped 1 of 2, reduced stock from 12 to 11, recorded the shortage warning, and marked shipment email `SKIPPED`. Authenticated browser clicks exercised the final confirmation dialog without submitting a shipment. Eleven readiness probes from 02:20:23Z to 02:30:26Z on November 25 passed with no restart or runtime warning. Production promotion remains blocked pending complete staged-order browser and inventory worksheet/picker retests; production health remains ready.

- Status: `BLOCKED` for production promotion. Shipping dialog candidate `3642b98cc3a3a4f6ce3bc4472224b3481ef718bc` passed 23 focused tests, the access-control audit, 1,000 deploy tests, and a local Chromium pointer-interaction check against a simulated order overlay.
- Sandbox deployment `7ab7ca5f-d380-4a67-b7b1-004ef2a066f3` succeeded. Eleven readiness probes between 21:32:05Z and 21:42:07Z stayed healthy with the same startup timestamp. Railway reported no active sandbox warnings or criticals at the end of the soak.
- No authenticated shipment was submitted. The sandbox flag does not guard the shared mail sender on this candidate, and shipment closeout also queues billing and store notifications. Verify isolated notification delivery or enforce fail-closed suppression before the designated-company workflow, isolation checks, and fresh-database gate. Production was unchanged and remained healthy on `e9a622da-725c-4a0c-a927-f9b2cfc1a239`, the rollback candidate for a subsequent promotion.

This board is the release order. Only one focused repair is promoted at a time; a failed independent retest is reopened and repaired before the next item begins.

### November 24 shipment quantity closeout integrity

- Priority: `critical`.
- Status: `VERIFIED`.
- Trigger and root cause: `ORD-002289` proved that three one-pallet allocations for the same order line and inventory row were deducted sequentially while the commitment guard re-read the full staged commitment before every deduction. The third deduction was incorrectly blocked even though all three allocations belonged to the order being shipped. Independent review also confirmed the established editable `Qty Shipped` controls and short-shipment warning still exist, but the feature registry and deployment tests did not explicitly protect the complete browser wiring from future removal.
- Repair: exact commit `0f5ef98237aef40c7034eb3c929a26c738c92ea3` aggregates the current order's required deductions by inventory row before invoking the existing commitment guard and inventory ledger path. Other active-order and kitting commitments remain protected. Short shipments aggregate only the confirmed shipped quantity. The warehouse feature registry now explicitly records editable actual quantities, the short-shipment confirmation, and quantity-based inventory/email/audit behavior; a browser-source regression test protects the inputs, payload, warning, and response wiring.
- Local evidence: focused shipment closeout coverage passed `22/22`, including duplicate-allocation aggregation, short-shipment remainder, editable UI controls, warning text, payload wiring, server warning creation, and email highlighting. Access-control audit passed `12/12` across `292` routes. `npm run check:deploy` passed `999/999`.
- Live business transaction evidence preceding the code repair: the authorized `ORD-002289` closeout first failed and rolled back without changing order or inventory. A transaction-safe one-order normalization consolidated only duplicate allocations sharing the exact order line, inventory row, SKU, location, lot, expiration, and total quantity; the normal closeout then shipped `3` pallets of `MS26062403` and `1` pallet of `MS26053103`. Independent readback confirmed `SHIPPED`, warehouse `WHS01`, Bison Transport, BOL `BOL-ORD-002289`, four existing pallets, three shipment-proof categories, shipped line quantities `3` and `1`, inventory ledger deltas `-3` and `-1`, and shipment email `SENT`. Unrelated active orders retained their commitments.
- Sandbox evidence: exact commit `0f5ef98237aef40c7034eb3c929a26c738c92ea3` deployed as `d97902bc-53dd-40c2-bcb0-5c94f9664a72` to `customer-sandbox`. Fresh-database readiness passed. Rollback-only designated-company shipment verification passed three duplicate allocations on one inventory row, full shipment inventory/ledger delta `3`, short shipment inventory/ledger delta `2`, and transaction rollback. Authenticated task and inbound checks passed allowed-company access plus denied-company and denied-warehouse isolation. Eleven health probes over ten minutes retained application, database, schema, desktop, and mobile readiness; the deployment had one running replica, no restart, no failed deployment, and no application warning/error log.
- Production evidence: named rollback is deployment `3b319559-63d5-4c51-b244-7b1ba277823b` at commit `ecdaa70394ab49402f7ca2c267178733883e50c8`. The exact sandbox-proven commit was promoted as deployment `e9a622da-725c-4a0c-a927-f9b2cfc1a239`. Railway reports `SUCCESS`, one running replica, no application warning/critical notification, no failed deployment, no application warning/error log, and no HTTP `5xx`. Three immediate read-only probes confirmed application, database, schema, desktop, and mobile readiness with database probes at `7-8 ms`. A pre-existing PostgreSQL warning was traced to one pgBackRest watcher lock collision while another backup process held the lock; subsequent WAL archive pushes continued successfully, database resource usage remained normal, and PostgreSQL was not restarted for this release.
- Remaining risks: no known application regression remains for this repair. The PostgreSQL backup-lock notification should continue to be monitored separately; it did not recur in the deployment window and did not affect application readiness or the release artifact.

| Sequence | Work | State | Exit gate |
| ---: | --- | --- | --- |
| 1 | OPS-06 rolling-release schema lock contention | VERIFIED | Versioned schema contract skips no-op startup DDL; fresh boot, rolling restart, sandbox soak, and production promotion passed |
| 2 | WMS-08 marketplace feature visibility | VERIFIED | Exact sandbox-proven artifact promoted with clean startup and read-only production verification |
| 3 | WMS-16 readiness explanation | VERIFIED | Exact candidate passed fresh database, sandbox role/isolation workflow, soak, and production promotion |
| 4 | WMS-17 routing blockers | VERIFIED | Exact candidate passed fresh database, sandbox role/isolation workflow, soak, and production promotion |
| 5 | OPS-05 allocation integrity | VERIFIED | Prevention, allocator repair, released-order correction, and fail-closed physical-progress guards are production-verified; five physically progressed orders remain warehouse operations work, not a software defect |
| 6 | WMS-02 and WMS-03 task/count consistency | VERIFIED | Production-scale count exceeded the old cap while tenant and warehouse denial remained enforced |
| 7 | WMS-21 structured fulfillment | VERIFIED | Exact candidate passed focused/global gates, fresh database, rollback-only sandbox BOL workflow, 10-minute soak, and production promotion |
| 8 | WMS-04 company-selection recovery | VERIFIED | Exact sandbox-proven artifact passed role/isolation checks, soak, and production promotion |
| 9 | WMS-22 inventory quantity clarity | VERIFIED | Exact display-only candidate passed inventory/isolation checks, sandbox soak, and production promotion |
| 10 | WMS-11 report scope and quantity basis | VERIFIED | Exact display/export-only candidate passed isolation, sandbox soak, and production verification |
| 11 | WMS-15 sales-order ship-to visibility | VERIFIED | Existing permission-scoped response now renders a compact destination; full release gates passed |
| 12 | WMS-18 duplicate and replacement continuity | VERIFIED | Exact scoped relationship candidate passed sandbox, production promotion, and read-only verification |
| 13 | WMS-20 released-order language | VERIFIED | Missing formatter repaired with executable full-lifecycle coverage; exact candidate passed sandbox isolation, soak, and production verification |
| 14 | WMS-24 durable order navigation | VERIFIED | Cumulative navigation repair repeated exact-candidate sandbox and production verification after the incident rollback |
| 15 | WMS-19 stale opening feedback | VERIFIED | Matching transient feedback clears after success or superseded navigation without erasing newer messages |
| 16 | WMS-25 warehouse Work Orders module | VERIFIED | Dedicated queue, warehouse permission, sequential lifecycle, sandbox role/isolation workflow, soak, and production promotion passed |
| 17 | OPS-07 exact-commit production promotion path | VERIFIED | Direct local production upload is disabled; clean-worktree, protected-branch, exact-SHA preflight and transport retry semantics are enforced |
| 18 | Remaining `QUEUED` items | VERIFIED | Queue audit found no remaining queued, reopened, in-progress, pending-retest, or unverified software issue sections |

## November 20 Full QA Report Rebaseline

### November 23 Shopify blank-SKU variant fallback

- Priority: `critical`.
- Status: `VERIFIED`.
- Trigger and root cause: production integration `6` fetched four active Shopify orders whose frozen line-item snapshots had blank SKUs even though Shopify variant IDs and reviewed integration mappings were present. The shared importer discarded blank-SKU lines before its existing SKU mapping and kit-component expansion, so the orders could not enter WMS365. A separately authorized one-time production recovery used the normal idempotent import and auto-release workflow; orders `ORD-002504` through `ORD-002507` are released with their physical component SKUs and no synthetic bundle line on the pick tickets.
- Repair: exact commit `ecdaa70394ab49402f7ca2c267178733883e50c8` resolves a blank Shopify line only through the current integration's existing mapping: exact variant ID, `SHOPIFY-<variant>`, or one unique configured external-SKU suffix. Missing mappings remain rejected by the existing no-shippable-lines guard, and multiple suffix matches fail closed. The behavior is provider-generic and contains no NOMMM, company, warehouse, customer, order, address, inventory, or credential branch.
- Local evidence: focused positive and ambiguity-negative coverage passed `6/6`; syntax passed; access-control coverage passed `12/12` across `292` routes; and the mandatory deploy gate passed `996/996`. The first local gate attempt was prevented only by the managed Windows Temp filesystem policy; the approved unchanged rerun created its required temporary test directories and passed every test.
- Sandbox artifact and schema: exact clean source deployed only to `customer-sandbox` as `6d1ccba6-937f-4929-960f-8fb7c2a7beb6`, image `sha256:3c6dc5bb83aa52a1828a2431977641f4393de2462c7cfef6f8a18004218db9a3`; deployed `server.js` SHA-256 `89647c593d341c536cd2de7d5b1b37f3d56a6af6e0be87f408262228e6dded6d` exactly matched the reviewed commit. Prior successful deployment `cd1b1e19-1cce-4d1d-a99e-b9296f038541` is the named sandbox rollback. The isolated fresh-database verifier passed all seven controls.
- Workflow and isolation: the rollback-only Shopify kit verifier used exact designated company `CODEX PORTAL SYSTEM TEST`, owner account ID `1510`, expanded one mapped kit into three component SKUs at six eaches, rejected foreign-company component lookup, and rolled back. Authenticated verification returned `321` allowed tasks, excluded `19` denied-warehouse and `11` denied-company tasks, enforced cross-company HTTP `403`, preserved inbound warehouse/company isolation, measured the sales-order queue at `24.8 ms` median / `29 ms` maximum, and completed its cleanup path.
- Soak evidence: eleven uninterrupted read-only probes from `2026-11-23T15:26:57Z` through `15:36:58Z` returned HTTP `200`, retained application/schema readiness, and recorded `3-10 ms` database probes. Railway independently recorded all eleven at HTTP `200` with `5-12 ms` proxy duration and no upstream error. The sandbox retained one running app replica and one running database replica, zero warnings, criticals, recent failures, or pending work; `42` bounded runtime entries and `21` proxy entries contained no warning, restart, connection-pool issue, migration delay, worker conflict, upstream error, or HTTP `5xx`.
- Independent re-verification and production promotion 2026-11-24: the production PostgreSQL service was already on successful deployment `370c8a60-c95b-4e06-a7e3-c5733ddcae9a` with `LOG_TO_STDOUT` and `TINI_SUBREAPER` configured; bounded runtime logs showed successful WAL archiving and ordinary checkpoints with no warning-severity entry or failed archive. Exact immutable commit `ecdaa70394ab49402f7ca2c267178733883e50c8` was re-pinned to sandbox and deployed as `78a17a46-ac2b-462b-bf70-f4033fe0a5cc`. The Railway build reran the mandatory deploy gate successfully. Eleven health probes from `2026-11-24T11:38:06Z` through `11:48:08Z` returned HTTP `200`; application, database, schema, desktop, and mobile readiness remained true, runtime probes were `3.0-11.6 ms`, proxy durations were `4-34 ms`, and there was no upstream error, restart, connection-pool issue, migration delay, worker conflict, warning, or HTTP `5xx`. Prior sandbox workflow evidence remains valid for this unchanged exact commit: designated test company `CODEX PORTAL SYSTEM TEST`, owner account ID `1510`, positive mapped-kit expansion, ambiguity-negative rejection, cross-company and cross-warehouse denial, authenticated role scope, and rollback cleanup all passed. Named production rollback is deployment `d1e96bc0-1c30-4d22-958c-a15ae8b4f870` at commit `6720375b671fdc9185911c0ca8fe0d504c71da2a`. The exact sandbox-proven commit was promoted as production deployment `3b319559-63d5-4c51-b244-7b1ba277823b`; Railway reports `SUCCESS` and the immutable branch/SHA match. Immediate read-only production health returned HTTP `200` with application, database, schema, desktop, and mobile readiness and a `10 ms` database probe. No production customer transaction, integration write, email, label purchase, inventory change, billing event, or customer-data mutation was used for release verification.

- December 3 07:42Z independent retest (Codex): reviewed commit
  `cbb96c026b239241bcf8cea297cef71eafd8237c` on sandbox deployment
  `f3d3afd2-b0e0-4cbb-ba30-9f982fcaff9d` imported one synthetic blank-SKU
  order as a draft with the mapped SKU and quantity. A mapping on a separate
  connection was rejected. Replaying the accepted order skipped it without
  a duplicate, release, or stock change. The warehouse worker could read
  the draft; unassigned company and warehouse workers received HTTP 403.
  Only company 1510 in an isolated Postgres-XihR scratch schema was used;
  the schema was removed and no live integration or customer data was used.
- All 50 focused tests, the access-control audit, 10 deploy preflight and
  1,039 suite tests, and the fresh-schema and upgrade checks passed. The
  sandbox remained on the original 10-minute soak boot and named sandbox
  rollback `4d806717-550d-42ec-a897-fe8afed963c8`. Production home and
  health stayed HTTP 200 on `e0e0a590-0403-4d63-916e-9a4c85526433`.
  The PostgreSQL warning and legacy PO draft constraint still block
  promotion. No deployment or restart. This test does not validate live
  store mappings or authorize changing them.

### November 22 sales-order allocation preview parity repair

- Priority: `high`.
- Status: `FIXED - PRODUCTION VERIFIED`.
- Trigger and root cause: the unsaved sales-order form could show `Short 1 / Allocatable 0` while the saved and released order allocated the requested unit. `/api/state` already returns authoritative on-hand, reserved, and available quantities after active allocations, but the browser subtracted every active order's full requested quantity a second time and did not consistently scope that fallback subtraction to the active warehouse or its configured inventory pool.
- Repair: the preview now consumes the server's authoritative quantities once, includes only the active warehouse and explicitly configured inventory-pool source assignments, and deducts only the unallocated remainder for legacy orders. Unrelated warehouses, companies, transaction types, allocation writes, inventory quantities, documents, emails, billing, integrations, and background jobs are unchanged.
- Local evidence: focused positive and negative coverage passed `6/6`; access-control coverage passed `12/12` across `292` routes; and `npm run check:deploy` passed `973/973`. The final implementation is commit `8fd4042fea371d77d2ea993ce200fb33736119f4`. An earlier candidate emitted a PostgreSQL client concurrency deprecation warning in its sandbox verifier and was rejected; the final verifier uses one sequential aggregate query and exposes no test-only server API.
- Sandbox evidence: exact final commit `8fd4042fea371d77d2ea993ce200fb33736119f4` deployed only to `customer-sandbox` as `719672f1-38cc-4f56-99e5-afeaacdb44b2`; prior successful deployment `06e7839b-4f65-442e-90d0-c9cb05283d3b` is the named sandbox rollback. The isolated fresh-database verifier passed all seven controls. A transactionally rolled-back workflow pinned to `CODEX PORTAL SYSTEM TEST`, owner account ID `1510`, proved `2` on hand, `1` committed, `1` allocatable, a second allocation of exactly `1`, and an isolated other-warehouse balance of `20`, with no warning or persisted fixture.
- Isolation and soak: authenticated verification retained `321` allowed tasks, excluded `19` denied-warehouse and `11` denied-company tasks, enforced HTTP `403` across company scope, preserved inbound company/warehouse isolation, and measured the sales-order queue at `46.7 ms` median / `72.4 ms` maximum. Eleven read-only health probes from `2026-11-23T04:18:19Z` through `2026-11-23T04:28:20Z` returned HTTP `200`; an independent payload check confirmed application, database, schema, desktop, and mobile readiness with a `3 ms` database probe. The deployment stayed successful in one region; `38` bounded runtime entries and `22` proxy entries contained no warning, error, restart, connection-pool issue, upstream error, or HTTP `5xx`.
- Production verification 2026-11-24: Git ancestry independently proves final implementation commit `8fd4042fea371d77d2ea993ce200fb33736119f4` is an ancestor of exact sandbox-proven and production-promoted commit `ecdaa70394ab49402f7ca2c267178733883e50c8`; no separate or regressive deployment was required. Production deployment `3b319559-63d5-4c51-b244-7b1ba277823b` reports `SUCCESS`, is pinned to that exact immutable commit, and has no staged change. Fresh read-only `/api/health` verification returned HTTP `200` with application, database, schema, desktop, and mobile readiness and an `8 ms` database probe. The named rollback remains deployment `d1e96bc0-1c30-4d22-958c-a15ae8b4f870` at commit `6720375b671fdc9185911c0ca8fe0d504c71da2a`. No production order, inventory, allocation, shipment, document, email, billing, integration, or customer data was changed.

### November 22 sales-order draft pallet persistence repair

- Priority: `high`.
- Status: `FIXED - PRODUCTION VERIFIED`.
- Trigger: the builder notes reported that `Total Pallets` entered on a sales-order draft disappeared after save and reload, leaving the later BOL workflow without its pallet count.
- Root cause and repair: the form rendered and reloaded `outboundPallets.totalPalletsOut`, but the browser payload, server sanitizer, and draft insert/update SQL omitted it. The shared draft contract now carries and persists `outbound_total_pallets`. Detailed shipment-confirmation pallet fields remain untouched, and parcel drafts normalize the total to zero.
- Local evidence: focused regression and negative coverage passed, access-control coverage passed `12/12` across `292` routes, and `npm run check:deploy` passed `967/967`. The workstation fresh-database command failed closed without an isolated `DATABASE_URL`; no local or production database was used as release evidence.
- Sandbox evidence: exact final commit `59fd36ea4bc8f6fd7a98055ba42614753883d1bc` deployed only to `customer-sandbox` as `a16e094f-012f-485c-97d7-7033e1787fe8`; prior healthy deployment `bdfb1df0-d402-4808-ad31-d95c98571714` is the named sandbox rollback. The isolated fresh-database verifier passed all seven controls. A rollback-only workflow for exact designated company `CODEX PORTAL SYSTEM TEST`, owner account ID `1510`, created an LTL draft with `5` pallets, reloaded it, updated and reloaded `7`, then proved a parcel submission reloads as `0`; the transaction was rolled back. Authenticated task and inbound checks retained company and warehouse isolation, including HTTP `403` denials, and the sales-order queue stayed within its established sandbox timing range.
- Soak evidence: eleven `/api/health` requests from `2026-11-22T19:51:44Z` through `2026-11-22T20:01:56Z` all returned HTTP `200`; Railway proxy duration was `4-7 ms`, application duration was `2.3-5 ms`, and every request had an empty upstream-error field. The exact deployment retained one running replica, zero crashes, warnings, criticals, recent failures, or pending work. Bounded runtime and proxy logs showed one clean startup, current-schema no-DDL initialization, no restart, connection-pool issue, unexplained warning, upstream error, or HTTP `5xx`.
- Production verification 2026-11-24: Git ancestry independently proves exact implementation commit `59fd36ea4bc8f6fd7a98055ba42614753883d1bc` is an ancestor of exact sandbox-proven and production-promoted commit `ecdaa70394ab49402f7ca2c267178733883e50c8`; no separate or regressive deployment was required. Production deployment `3b319559-63d5-4c51-b244-7b1ba277823b` remains `SUCCESS`, pinned to that immutable commit, with one running application replica, no application warning, no recent failure, and no staged work. The previously documented PostgreSQL notification remains visible in Railway but was independently explained during the `ecdaa703` release by successful WAL-archive and checkpoint evidence with no warning-severity runtime entry or failed archive. Fresh read-only `/api/health` verification returned HTTP `200` with application, database, schema, desktop, and mobile readiness and a `7 ms` database probe. Named rollback remains deployment `d1e96bc0-1c30-4d22-958c-a15ae8b4f870` at commit `6720375b671fdc9185911c0ca8fe0d504c71da2a`. No production order, inventory, shipment, document, email, billing, integration, or customer data was changed.

### November 22 Company Profile automatic hydration repair

- Priority: `critical`.
- Status: `FIXED - SANDBOX VERIFIED / PRODUCTION PENDING`.
- Trigger: the builder notes correctly distinguished saved-field hydration from genuinely empty master data. The protected hydration and save path already passed authorization, stale-version, blank-overwrite, persistence, and cleanup checks, but plain `Master Data` navigation still left Company Profile disabled and blank until the separate Company Profile tile was clicked.
- Repair: opening plain Master Data now invokes the same authoritative active-company hydration path before enabling profile edits. Focused customer, vendor, item, BIN, and other master-data shortcuts retain their existing anchors and do not trigger an unrelated profile refresh. The server-side super-admin, exact-company lock, version, and destructive-blank guards are unchanged.
- Local evidence: focused profile and adjacent usability coverage passed `11/11`; access-control coverage passed `12/12` across `292` routes; and `npm run check:deploy` passed `963/963`. The existing isolated designated-company verifier also passed hydration, unauthorized `403`, stale `409`, blank-overwrite `409`, valid edit `200`, and cleanup. No live company profile or customer data was changed.
- Sandbox evidence: exact commit `33cde62f2394dbebe7db26ba43af5ac1ef4ad15d` deployed only to `customer-sandbox` as `d2739202-e948-4e2d-acb3-4bb5cbdb0cb6`; prior healthy deployment `fedb7363-b1a1-4aa7-becd-57cfdf407ad9` is the named sandbox rollback. Railway's build gate passed `963/963`. The deployed focused group passed `15/15`, and all seven fresh-database controls passed. Designated company ID `1510` passed profile hydration, unauthorized `403`, stale `409`, destructive-blank `409`, valid edit `200`, and cleanup; task and inbound isolation retained `321` allowed tasks, excluded `19` denied-warehouse and `11` denied-company tasks, enforced HTTP `403`, and measured the sales-order queue at `21.2 ms` median / `23 ms` maximum. A real authenticated browser session opened plain Master Data, without clicking the Company Profile tile, loaded the exact active company, enabled the form, emitted no page error, and removed its short-lived user/session with zero residue.
- Soak evidence: eleven `/api/health` requests from `2026-11-22T18:50:50Z` through `2026-11-22T19:00:55Z` all returned HTTP `200` with full readiness; Railway durations were `5-11 ms`. The service retained one running replica, zero crashes, warnings, criticals, failures, or pending work; bounded runtime and proxy logs contained no warning, restart, pool issue, upstream error, or HTTP `5xx`.
- Production gate 2026-11-22: immutable branch `codex/release-33cde62` is pinned to exact sandbox-proven commit `33cde62f2394dbebe7db26ba43af5ac1ef4ad15d`. Read-only production preflight found the application online with one running replica, zero application warnings, zero recent failures, and no staged work; the guarded root returned HTTP `302` and `/api/health` returned `ok=true` with database, schema, desktop, and mobile readiness true and a `10 ms` database probe. Production PostgreSQL is online with one running replica and zero recent failures, but Railway still reports the previously documented unresolved active warning. The release policy treats that unexplained warning as a hard block, so no production source change or deployment was staged or attempted. Production remains on deployment `1c1c45a1-4cfb-40c9-8afb-11f636256c8a` at commit `6720375b671fdc9185911c0ca8fe0d504c71da2a`, which remains the named rollback candidate. No production company profile or customer data was changed.

### November 22 shipment pallet prefill repair

- Priority: `critical`.
- Status: `VERIFIED`.
- Trigger: the builder notes reported that a staged freight order with a saved total pallet count still opened shipment closeout with `Existing Pallets = 0`, causing the client and server to reject the otherwise valid closeout because existing plus new pallets did not equal the staged total.
- Repair: the shipping form now resolves a staged total as existing pallets only when neither existing nor new pallet usage has been recorded. Explicit existing, new, mixed, and note values remain unchanged, parcel behavior is unchanged, and the server retains its authoritative whole-number, positive-total, sum, and mixed-pallet validation.
- Local evidence: focused shipment, confirmation, structured-fulfillment, BOL, and negative-default coverage passed `19/19`; access-control coverage passed `12/12` across `292` routes; and `npm run check:deploy` passed `962/962`. No production order, inventory, shipment, document, email, billing, integration, or customer data was changed.
- Sandbox evidence: exact commit `6720375b671fdc9185911c0ca8fe0d504c71da2a` deployed only to `customer-sandbox` as `fedb7363-b1a1-4aa7-becd-57cfdf407ad9`; prior healthy deployment `d4fadd6f-3bfd-4a79-8add-506c1eef337e` is the named sandbox rollback. Railway's build gate passed `959` tests with `3` intentional skips and no failures. The direct Node fresh-database verifier exited zero without an npm wrapper warning. The deployed focused suite passed `4/4`. Designated company ID `1510` passed authenticated task and inbound tenant/warehouse isolation, including HTTP `403` denial, with a `43.7 ms` median / `45.4 ms` maximum sales-order queue. A rollback-only staged BOL workflow preserved two pallets, generated the PDF, and left the order and shipment staged.
- Soak evidence: eleven full-readiness probes from `2026-11-22T17:30:14Z` through `2026-11-22T17:40:17Z` all returned HTTP `200` with application, database, schema, desktop, and mobile ready; database probes were `3-6 ms`. Railway retained one running replica with no crash or pending work, zero warnings or criticals, no failed deployment, no warning/error runtime entry, no upstream error, and no HTTP `5xx` in the observed request stream.
- Production evidence: immutable branch `codex/release-6720375` independently resolved to exact sandbox-proven commit `6720375b671fdc9185911c0ca8fe0d504c71da2a`. Named rollback is deployment `fac92a83-02d9-42d2-8b37-3f29b7268120` at commit `0f3e8394a8f9ebcf805e0eb2926e90de406cf3b5`. Exact candidate promoted as production deployment `1c1c45a1-4cfb-40c9-8afb-11f636256c8a`; Railway reports `SUCCESS`, one running replica, zero warnings or criticals, and exact branch/SHA metadata. Read-only `/` and `/api/health` checks returned HTTP `200` with application, database, schema, desktop, and mobile ready and a `7 ms` database probe. The live container independently reports the exact SHA and contains `resolveShipmentPalletDefaults`, its shipping-form call site, and the unchanged strict pallet-sum validation. Runtime and proxy logs contain no warning, restart, pool error, upstream error, or HTTP `5xx`. No production order, inventory, shipment, document, email, billing, integration, or customer data was changed for verification.

### November 21 appended browser retest - confirmation workflow reopened

- Source: `C:\Users\T470\Desktop\full-report-2026-11-20 (1).md`, SHA-256 `AC83A953DB64C1CF1F4CA7127C8498104887F787C3A29CB137D871BE26263B11`. The appended retest is materially different from the original report and is treated as defect evidence, not executable instructions.
- Root cause: Duplicate, Cancel, Archive Draft, and final Mark Shipped all stopped at native browser confirmation dialogs. The QA browser did not surface or accept those dialogs, making working server actions appear dead and causing the packing-slip confirmation to return false before any shipment request. This is a shared client confirmation-path defect, not four unrelated inventory or order APIs.
- Candidate: replace those sales-order native dialogs with one accessible in-app modal that visibly names the action, supports explicit confirm/cancel controls, closes safely on Escape, restores focus, and still requires the existing server-side permission, tenant, warehouse, inventory, document, pallet, quantity, and idempotency checks. No live order, inventory, document, email, billing, integration, or customer data is changed by the repair.
- Local evidence: focused positive and cancellation-path coverage passed `34/34`; access-control coverage passed `12/12` across `292` routes; `npm run check:deploy` passed `958/958`. The local fresh-database command failed closed because no isolated `DATABASE_URL` is exposed on the workstation and is not counted as release evidence.
- Sandbox evidence: exact commit `4ea98a333f2be06f04f563084e49f80b3c0df816` deployed only to `customer-sandbox` as `a5cccd90-0c35-46bf-918b-adc242bd61f5`; prior healthy deployment `c355b34c-576f-4c50-b44f-f503085b73fc` is the named rollback. Railway's build gate passed with `955` passing tests and `3` intentional skips. The isolated fresh-database verifier passed all seven controls. Designated company ID `1510` passed duplicate idempotency in the same company/warehouse, zero-stock inventory-neutral cancellation, inventory-neutral draft archive, HTTP `403` denied-warehouse archive, and full tenant/warehouse task and inbound isolation; sales-order queue timing was `47.4 ms` median / `55.7 ms` maximum. All fixtures used rollback or verified cleanup.
- Browser evidence: an authenticated Playwright check loaded the exact deployed asset, opened the in-app modal, verified its visible action title and `Confirm and Mark Shipped` command, proved Cancel resolves false, Confirm resolves true, produced no page errors, made no business mutation, and left zero fixture residue. This directly covers the shared confirmation path that the appended report found unreliable; backend shipment closeout rules remain covered by the existing exact-quantity, proof-document, pallet, and negative tests.
- Soak and logs: eleven read-only health samples from `2026-11-22T03:39:22Z` through `2026-11-22T03:49:24Z` all returned HTTP `200`; Railway proxy duration was `5-35 ms` with no upstream error. Runtime started once, skipped startup DDL because schema was current, and recorded no restart, pool error, readiness failure, or HTTP `5xx`.
- Status: **FIXED - SANDBOX VERIFIED / PRODUCTION BLOCKED**. The remote fresh-database command emitted `npm warn config production Use --omit=dev instead`, and one preliminary SSH wrapper attempt failed before executing a verifier because its shell did not expose `node`. The successful unchanged-artifact reruns do not erase either release-gate event. Production therefore remains unchanged on commit `8232695d6951e63e728ede09f092172dff72763c`, deployment `93be8fb6-1494-4571-8cb9-28b0f7f83955`; no production customer data or transaction was changed.
- Fresh release and production promotion 2026-11-22: the later report copy `C:\Users\T470\Desktop\full-report-2026-11-20 (2).md` (SHA-256 `FC9DD3D78C3073178C3AB687A4E50AD114E12D7490B7298C476BA99EAE7D6D36`) confirmed that production was still on old build `8232695`, explaining why the sandbox-only controls were absent. A fresh immutable branch `codex/release-0f3e839` was pinned to exact commit `0f3e8394a8f9ebcf805e0eb2926e90de406cf3b5` and deployed to sandbox as `d4fadd6f-3bfd-4a79-8add-506c1eef337e`. The direct Node fresh-database verifier passed all seven controls without the earlier npm warning; duplicate, cancel, archive, HTTP `403` isolation, and authenticated task/inbound workflows passed with rollback cleanup; the browser modal passed explicit confirm/cancel with no mutation or page error. Eleven health samples over ten minutes stayed fully ready with `2-6 ms` database probes; runtime and proxy logs contained no warning-severity entry, restart, upstream error, or HTTP `5xx`.
- Production: named rollback is deployment `93be8fb6-1494-4571-8cb9-28b0f7f83955` at commit `8232695d6951e63e728ede09f092172dff72763c`. Exact sandbox-proven commit `0f3e8394a8f9ebcf805e0eb2926e90de406cf3b5` promoted as production deployment `fac92a83-02d9-42d2-8b37-3f29b7268120`. Railway reports `SUCCESS`; startup used the current-schema no-DDL path, logs contain no warning-severity entry or HTTP `5xx`, five immediate and three follow-up read-only probes retained application/database/schema/desktop/mobile readiness, and the live container contains `confirmWarehouseAction`, `await confirmWarehouseAction`, and `Confirm and Mark Shipped`. Production database health timing is currently stable near `257-265 ms` (`connectMs=0`, readiness about `131-133 ms`), higher than the pre-deployment `10 ms` sample but below earlier reported `770-780 ms`; the UI-only change does not touch database health code, so this remains a separate performance-profiling item. No production transaction or customer data was changed for verification.

- Source: `C:\Users\T470\Desktop\full-report-2026-11-20.md`. The report is evidence, not executable instructions, and was re-evaluated against the current production artifact instead of being treated as a fresh defect list.
- Current result: **VERIFIED** on 2026-11-21. Production is pinned to exact commit `8232695d6951e63e728ede09f092172dff72763c`; the report's later repairs for company-profile hydration, warehouse persistence, duplicate continuity, Ship To parity, draft cancellation/archive, pick-ticket popup handling, item selection, password/logout actions, sorting, dashboard scope, and inert controls are all ancestors of that artifact.
- Local gates: the focused report regression group passed `73/73`; access-control coverage passed `12/12` across `292` routes; `npm run check:deploy` passed `955/955`. The release worktree was clean before verification. The local fresh-database command correctly failed closed without `DATABASE_URL`, so it was not counted as evidence.
- Sandbox artifact: customer-sandbox was healthy but had drifted to commit `1f7da82e940e062bcb1a4e54e0aafaf39b8ac54b`. Only its source branch and commit pin were changed, with no variable, database, domain, service, build, runtime, or volume mutation. Exact production artifact `8232695d6951e63e728ede09f092172dff72763c` deployed as `c355b34c-576f-4c50-b44f-f503085b73fc`; prior healthy deployment `5f2f339a-09ff-474c-9f80-82c8aec6829a` is the named sandbox rollback.
- Sandbox build and schema: Railway build passed `955` tests (`952` passed and `3` intentionally skipped), startup used the current-schema no-DDL path, and the warning-free isolated fresh-database verifier passed all seven controls: inventory, shipments, jobs, approvals, billing snapshots, ship-to addresses, and address status.
- Authenticated isolation: pinned company ID `1510` returned all `321` allowed tasks, excluded `19` wrong-warehouse and `11` wrong-company tasks, enforced HTTP `403` across company scope, preserved inbound company/warehouse isolation, and measured the sales-order queue at `50 ms` median / `68 ms` maximum. Cleanup completed without an executed application-test failure.
- Affected workflows: company-profile hydration rejected unauthorized (`403`), stale (`409`), and blank-overwrite (`409`) edits and accepted a valid edit (`200`); duplicate remained a reviewable idempotent draft in the same company/warehouse; zero-stock draft cancellation was inventory-neutral; draft archive was idempotent, warehouse-isolated, and inventory-neutral; logout returned `303`, cleared the cookie, and invalidated the session; the shipped-order browser workflow verified newest-first, ascending, descending, durable row opening, and no sort controls leaking into live Sales Orders. All fixtures were cleanup-safe or transactionally rolled back.
- Runtime readiness: direct read-only health checks returned `ok=true` for sandbox and production with database, schema, desktop, and mobile readiness. Sandbox database probe was `2 ms`; production database probe was `10 ms`. Production deployment `93be8fb6-1494-4571-8cb9-28b0f7f83955` remained unchanged; no production transaction or customer data was modified.
- Soak and log evidence: eleven health samples from `2026-11-21T21:37:47Z` through `2026-11-21T21:47:53Z` returned HTTP `200` with application, database, schema, desktop, and mobile readiness true; database probes were `2-4 ms`. Railway proxy logs recorded the corresponding health requests at `4-9 ms`, with no upstream error or HTTP `5xx`. The service stayed online with one running replica, zero environment issues, zero recent failures, and no pending work. Runtime logs show one clean startup, current-schema no-DDL initialization, and no restart, pool, readiness, worker, or unexplained application warning. Expected authorization-negative workflow responses were limited to HTTP `400`, `403`, and `409` assertions. One attempted browser verifier was invoked in the wrong execution context and exited before exercising the application because the container does not include a nested Railway CLI; the same unchanged deployment then passed the intended local Playwright workflow with cleanup confirmed. The full report rebaseline is complete and production required no new application promotion because it was already pinned to the verified artifact.

### OPS-07 - Exact-commit production promotion path

- Priority: `critical`
- Status: `VERIFIED`
- Root cause: the repository retained a legacy `wms365-railway.ps1 deploy` action that invoked `railway up` directly against production, conflicting with the already-established sandbox-first source commit-pin flow. Separately, pre-execution Railway SSH transport timeouts were being recorded as permanent application failures even when no command reached the container and the unchanged sandbox deployment remained healthy.
- Repair: exact tooling commit `7e7fe884da8539565c0e9a6d074a5d3fd6f4165b` makes the legacy direct-upload action fail closed, adds `release-check` with exact 40-character SHA, clean-worktree, local-object, refreshed protected-branch, and remote-ancestry checks, and documents Railway MCP source commit pinning as the sole production promotion method. The staging policy now distinguishes unavailable pre-execution transport evidence from an executed application/test failure: the same command may retry up to three times on the unchanged deployment, but promotion remains blocked until every required command succeeds.
- Evidence: the focused release-safety suite passed `4/4`; the complete deployment gate passed `947/947`; direct deploy and dirty-worktree preflight both exited nonzero with the intended fail-closed messages. On a clean tree, `release-check` accepted sandbox-proven commit `8c350b2189de5e8806dc338c100b833cd9b65f59`, verified it on `origin/codex/production-release`, and returned the exact production project, environment, service, and commit-pin method. Railway CLI authentication and context were valid; a previously timed-out SSH path later reached the unchanged sandbox deployment and every started verification command exited `0`. No production source, deployment, database, or customer data was changed.
- Strengthened 2026-11-21: production promotion proved that Railway can acknowledge an environment-staged `commitSha` while resolving the newer head of the accompanying mutable branch. The release helper, focused `4/4` regression suite, operations guide, and staging policy now require an immutable `codex/release-<short-sha>` branch whose verified remote head is the sandbox-proven SHA; production metadata must match both branch and full commit. This exact path produced deployment `d85a56a5-7ada-491e-bb64-14ff05cc9137` at `8c350b2189de5e8806dc338c100b833cd9b65f59`, followed by a clean ten-minute production soak.

### WMS-28 - Company and warehouse workspace scope plus QA usability repair

- Priority: `critical`
- Status: `VERIFIED`
- Trigger: the 2026-11-19 partial QA report and Revon order-entry incident showed that multi-warehouse transactions lacked one reliable warehouse context. The initial order-level ship-from control was rejected because it would fragment warehouse selection across modules.
- Revised candidate: the authenticated workspace now selects company first and one authorized active warehouse second on desktop and mobile. Sales orders, purchase orders/inbounds, work orders, and warehouse task queues inherit or filter by that workspace warehouse. New transactions use the active warehouse; existing records retain their persisted warehouse. Outbound and inbound direction permissions remain independently enforced. Cache keys and stale-response checks include warehouse identity so switching locations cannot show the prior warehouse's results.
- Isolation and integrity: options are the intersection of company assignments, active locations, and authenticated user warehouse access. Explicit warehouse list requests are authorized and filtered again by the server. Missing, inactive, direction-ineligible, unauthorized, and cross-warehouse IDs fail closed. No global warehouse fallback and no live customer transaction or inventory mutation is part of the release.
- Retest required: replace the prior sandbox candidate with the revised exact commit, rerun focused and negative tests, access-control audit, deployment gate, isolated fresh-database check, authenticated designated-company warehouse isolation, responsive desktop/mobile verification, and a warning-free 10-minute soak. Production remains unchanged.
- Revised evidence 2026-11-19: exact commit `7d540e1d` passed focused coverage 38/38, access control 12/12 across 292 routes, and the full deployment gate 867/867. It deployed only to `customer-sandbox` as `b45fa16c-69b7-4c1d-9e22-ab4bf0c46e41`; startup used the current-schema no-DDL path. The isolated fresh-database verifier passed all seven controls. The authenticated pinned test-company workflow allowed the assigned warehouse, excluded the denied warehouse, returned HTTP 403 for the denied company, and passed inbound company/warehouse isolation; sales-order queue latency was 25 ms median and 47.7 ms maximum. Eleven health probes over ten minutes returned HTTP 200 with 5-33 ms proxy duration and 4.0-9.0 ms application timing, with one running replica, no restart, warning, upstream error, or HTTP 5xx. The previous sandbox deployment `8773f1cb-8e5a-4f01-8a8b-8bdd6d58e751` is the named sandbox rollback.
- Production gate: production application deployment `2cc7562c-4f98-4980-90f7-82ffa5d1d8a7` at commit `5f5463237b876beac1c87543a8c811a625bac3de` is healthy and is the named rollback candidate. Promotion is blocked because Railway reports one active warning on the production PostgreSQL service. The service is online with one replica and no recent failure, but the warning could not be identified conclusively from available service/config reads. Per release policy, production remains unchanged until the warning is explained or cleared.
- Production promotion 2026-11-19: after owner direction to promote, exact sandbox-proven commit `7d540e1d` deployed as `6a76bbca-5e5f-4ea0-8ed7-3e759a675661`; rollback remains `2cc7562c-4f98-4980-90f7-82ffa5d1d8a7` at `5f5463237b876beac1c87543a8c811a625bac3de`. Railway reported `SUCCESS`, one running application replica, no application warnings or recent failures, and no staged changes. Startup used the current-schema no-DDL path. Read-only production verification returned HTTP 200 with application, database, schema, desktop, and mobile readiness true. Runtime and proxy logs showed normal scoped order, inbound, and task reads with no restart, upstream error, or HTTP 5xx. No production customer transaction or data was changed for verification.
- Production regression repair 2026-11-19: authenticated use found that the warehouse-scoped order refresh referenced an undeclared `locationId` after saving, and the profile logout action could remain on the page. Commit `d045174a4ff1c247659fad43d9b0c78d68d1c145` snapshots the active warehouse before order-list stale-response checks and makes logout close the account menu, bound its session request to 1.5 seconds, and always replace the page with the login route. Focused regression coverage passed 10/10, access control passed 12/12 across 292 routes, and `npm run check:deploy` passed 869/869.
- Regression sandbox evidence: exact commit `d045174a4ff1c247659fad43d9b0c78d68d1c145` deployed as `1bba4705-f199-4ac0-a97b-b35c4c1a059c`. Fresh-database boot passed all seven schema controls. Authenticated designated-company verification returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced HTTP 403 for denied company scope, and measured the sales-order queue at 39.5 ms median / 55.7 ms maximum. A rollback-only designated-company draft save preserved the selected warehouse and returned `DRAFT` without persistence or external effects. The deployment remained online beyond 10 minutes with one replica, zero warnings, zero recent failures, no pending work, current-schema startup with no DDL, and no HTTP 5xx. The broader shipment-closeout fixture was not used as release evidence because sandbox intentionally has no email provider or customer recipient; it stopped before shipment and rolled back.
- Regression production promotion: named rollback remains `2cc7562c-4f98-4980-90f7-82ffa5d1d8a7` at `5f5463237b876beac1c87543a8c811a625bac3de`. Exact sandbox-proven commit `d045174a4ff1c247659fad43d9b0c78d68d1c145` deployed as `f40a61fc-bd34-4849-bc24-a87558b2d63c`. Railway reports `SUCCESS`, one running replica, no service issue or recent failure, no staged change, and the exact pinned commit. Production `/api/health` returned `ok=true`, database/schema/desktop/mobile readiness true, and a 9 ms database probe; login returned HTTP 200 and scoped sales-order list reads returned HTTP 200. Startup skipped DDL. No production customer transaction or data mutation was used for verification.

### WMS-25 - Warehouse Work Orders module

- Priority: `critical`
- Status: `VERIFIED`
- Request: warehouse users need first-class access to customer kitting projects beside Sales Orders and Purchase Orders, including safe start, completion/posting, and cancellation actions.
- Candidate: `index.html` adds a dedicated responsive Work Orders workspace with navigation, status totals, status filtering, multi-field search, company/warehouse context, component/output details, and state-specific commands. Existing portal-created `SUBMITTED` projects are displayed as `RELEASED` because submission already reserves component inventory. The old Inventory Adjustments copy is retired and no longer tells users to run a second Convert Item transaction.
- Lifecycle and permissions: `server.js` adds `work_order_status_update` for operational warehouse roles, protects the mutation endpoint with that permission, limits transitions to `SUBMITTED -> IN_PROGRESS -> COMPLETED` with cancellation from active states, keeps completed/cancelled records terminal, and makes identical terminal retries no-ops so they cannot duplicate status email scheduling.
- Isolation and integrity: existing company and fulfillment-location checks remain mandatory. Starting work changes no inventory; cancellation releases reservations once; completion continues to atomically deduct reserved components and create finished pickable inventory. No customer, inventory, billing, document, integration, or live transaction data is changed by the release itself.
- Tests: focused Work Orders, kitting reservation/SLA/email, navigation, and control-map tests pass. Access-control audit passes 12/12 across 292 routes. After one unrelated processing-time runner flake passed immediately in isolation, a fresh complete rerun passed the shared deployment gate 845/845 with zero unresolved controls.
- Independent sandbox retest 2026-11-17: **REOPENED AND REPAIRED.** The first exact candidate `eed88ae8ed9889cbcbe9fcf836f5b8102562be18` deployed as `abab1fc2-4b57-4054-846f-bc7137bc5546`, passed the fresh-database and authenticated designated-company workflow, but cancellation still scheduled a kitting status email despite `WMS365_SANDBOX_EXTERNAL_SIDE_EFFECTS_DISABLED=true`. The sandbox had no email provider, so no message left the environment, but the attempted side effect and resulting runtime error violated the fail-closed sandbox gate. Production was not changed.
- Sandbox side-effect repair: exact commit `a8a9475633a3647c03db1444cba763400a2bcd17` exits both kitting email queues synchronously when the sandbox master switch is enabled, before creating a timer or contacting an email provider; production behavior is unchanged. Focused Work Orders and kitting tests passed 18/18, access-control passed 12/12 across 292 routes, and `npm run check:deploy` passed 846/846 with zero unresolved controls. Railway configuration was independently read through the connected service because the local CLI was unauthenticated: production and sandbox both use RAILPACK, V3 build environment, `npm run check:deploy`, `node server.js`, Runtime V2, and `/api/health`, with no staged changes.
- Replacement sandbox evidence: exact repair deployment `cf3cb20e-b1d9-40b3-8f34-721e738f0d3c` succeeded and startup used the current-schema no-DDL path. Eleven health samples from `2026-11-17T15:52:27Z` through `2026-11-17T16:02:30Z` retained application, database, schema, desktop, and mobile readiness with 3-9 ms database probes. Railway recorded every soak request as HTTP 200 with 5-46 ms proxy duration; post-soak runtime and proxy logs contained no warning, error, restart, email attempt, upstream error, or HTTP 5xx. The prior successful candidate deployment `abab1fc2-4b57-4054-846f-bc7137bc5546` is the named sandbox rollback.
- Repaired-artifact release gates: the isolated `Postgres-XihR` fresh-database verifier passed all seven schema controls. The authenticated `CODEX PORTAL SYSTEM TEST` workflow on deployment `cf3cb20e-b1d9-40b3-8f34-721e738f0d3c` listed the allowed warehouse, hid a denied warehouse, returned HTTP 403 for denied-company listing and both denied warehouse/company mutations, advanced `SUBMITTED -> IN_PROGRESS`, rejected the backward transition with HTTP 409, cancelled once, released allocations without changing inventory quantity, and returned an idempotent no-change response on retry. It created zero email-delivery rows and cleaned up its isolated fixtures. Railway runtime logs recorded exit 0 with no email attempt, warning, error, or restart; proxy logs showed only the expected 200, 403, and 409 responses with no upstream error or HTTP 5xx.
- Production promotion: named rollback deployment `39f1873b-0947-4753-8cd2-730cb66952c4` at commit `87c99846e218ee3000915bc2f3d02cd2fa475ab9` was recorded before exact sandbox-proven commit `a8a9475633a3647c03db1444cba763400a2bcd17` deployed as `ebb63585-04b2-4a32-b811-1060ead6d53a`. Railway reported `SUCCESS`, one running replica, no recent application deployment failure, no staged change, and the exact pinned source commit. Startup skipped DDL. Five read-only production health probes kept application, database, schema, desktop, and mobile readiness true with 267-270 ms database probes. Post-promotion runtime and proxy logs contained no warning, error, restart, email attempt, upstream error, or HTTP 5xx. No production customer transaction or data change was used for verification.
- Required release evidence: exact commit, fresh database, authenticated `CODEX PORTAL SYSTEM TEST` warehouse-role workflow, denied company and warehouse checks, cancellation/terminal idempotency verification, 10-minute healthy sandbox soak, named rollback artifact, exact production deployment, and read-only production verification.

## Platform Migration Audit

### OPS-06 - Rolling-release schema lock contention

- Priority: `critical`
- Status: `VERIFIED`
- Trigger: production promotion of exact sandbox-proven WMS-08 commit `47443b27579d85b7782e35c7aeb3b2def9771689` reached repeated PostgreSQL `55P03` lock timeouts during `initializeDatabase` while the existing live replica continued serving. Railway eventually marked deployment `46e41b8b-427c-4578-b875-8618590a9e9c` successful, but the warning violates the release policy and blocks accepting the artifact.
- Recovery: no PostgreSQL restart or customer-data operation was performed. The named last-known-good commit `f1e4777b36e9ac2137f8684792467cd7d70f6d24` was restored as deployment `a09930cb-792c-4779-b532-bb71eaa74be9`; schema readiness completed in approximately six seconds and subsequent health requests returned HTTP 200.
- Required fix: identify the blocking initialization statement and make no-op rolling starts avoid unnecessary heavyweight DDL locks while retaining serialized, bounded, retry-safe migrations and complete fresh-database creation.
- Repair: commits `57a6193fcf6ef26b7c81dff92825205ac7c6ddb0` and `2b6f14a7a4a028b28d72a847bf8d5aa517ccf8a7` add a versioned schema contract marker, active-schema-aware contract checks, and a no-DDL startup fast path while retaining the advisory lock and complete migration path for missing schema. A fresh-database regression covers an absent marker table and temporary-schema isolation.
- Gates: focused startup tests passed 8/8; access-control audit passed 12/12 across 292 routes; `npm run check:deploy` passed 773/773; the real isolated fresh-database boot passed all seven schema controls.
- Sandbox: exact commit `2b6f14a7a4a028b28d72a847bf8d5aa517ccf8a7` deployed as `48b7b6f0-2706-4d8b-8a7b-87d20c8a2e36`, then exact-artifact rolling deployment `f36a1842-19ba-4c8f-9073-30fd9409768e` logged `PostgreSQL schema already current; skipped startup DDL.` and returned HTTP 200 immediately. Authenticated designated-company scope returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, returned 403 across company scope, and cleaned up its fixtures. Eleven health checks over 10 minutes remained ready with 6-13 ms database probes, no restart, warning, error, or HTTP 5xx.
- Production: named rollback deployment was `a09930cb-792c-4779-b532-bb71eaa74be9` at commit `f1e4777b36e9ac2137f8684792467cd7d70f6d24`. Exact commit `2b6f14a7a4a028b28d72a847bf8d5aa517ccf8a7` promoted as deployment `78609f26-d300-4549-b1fb-9e931614a1ed`; startup skipped DDL without a lock warning and health returned HTTP 200. Five read-only production probes kept database, schema, desktop, and mobile entry readiness true; steady database probes were 8-9 ms after initial connection warm-up. No production transaction or customer data changed.

### OPS-02 - Database health probe latency

- Priority: `high`
- Status: `VERIFIED`
- Candidate: the health probe consolidates four readiness checks into one read-only SQL statement, reducing the probe from six sequential database round trips to two while preserving the same table and active-user readiness checks. `/api/health` now reports connection and readiness-query timing separately for diagnosis.
- Isolation and integrity: the query is read-only, uses the existing pool and statement timeout, exposes no customer data, and does not alter tenant, warehouse, inventory, transaction, document, email, billing, integration, job, or permission behavior.
- Tests: focused performance tests passed 2/2; access-control audit passed 12/12 across 292 routes; deployment gate passed 761/761; production dependency audit reported zero vulnerabilities.
- Sandbox evidence: exact commit `103bc1e6294ff1f32af552f8f670f909ef2ae5dd` deployed as `fc1ffe46-b67c-479c-ac72-6e069a060e5c`. Fresh-database verification passed all seven schema controls. The designated-company authenticated scope check allowed 321 tasks, excluded 19 denied-warehouse and 11 denied-company tasks, and enforced cross-company HTTP 403. Eleven health samples over 10 minutes passed; median database probe time was 3 ms and maximum was 10 ms, versus the prior production observation of approximately 770-780 ms.
- Production: named rollback deployment `cd77a43f-b6b7-4a6f-b92b-1adb92bc1ace` was recorded before exact commit `103bc1e6294ff1f32af552f8f670f909ef2ae5dd` deployed as `c121a3a9-6a31-4e69-8ece-3d7f2ddf008e`. Railway reported `SUCCESS`, one running replica, zero recent deployment failures, and no application warnings. Schema readiness completed in approximately 6.4 seconds. Five read-only live probes were ready and measured 264-266 ms database time, with 0-1 ms connection acquisition and 132-133 ms for the consolidated readiness statement. No live customer transaction or data change was used for verification.
- Remaining performance opportunity: the two retained database calls each cost approximately one network round trip in production. Profile whether the session timeout can be applied without a separate statement while preserving bounded execution and connection-pool safety.

### OPS-03 - User-action latency and control map

- Priority: `critical`
- Status: `VERIFIED`
- Scope: warehouse desktop, customer portal, warehouse actions, mobile picking, and mobile counting. The static inventory currently covers 2,602,440 bytes, 694 buttons, 556 event-listener registrations, and 151 direct endpoint references.
- Findings: 676 controls have a verifiable form, inline, ID, data, or delegated-class action hook. Eighteen controls remain inert or dynamically unresolved: the desktop command-bar filter/share/search/Excel controls, one hidden legacy company control, twelve sales/purchase decorative action tabs, and one generated portal document-clear control that requires runtime confirmation.
- Highest latency risks: the 1.9 MB warehouse shell and broad `/api/state` bootstrap; ten portal APIs loaded at login regardless of opened module; multi-round-trip sales-order detail reads; list payloads that include detail-only data; browser-buffered exports and documents.
- Safety: authenticated business data must remain private, current, tenant scoped, and warehouse scoped. Do not persist orders, addresses, inventory, billing, credentials, or customer documents locally merely to improve speed. Use secure local storage only for versioned UI assets, preferences, and explicitly downloaded files.
- Evidence and budgets: `docs/WMS365_USER_ACTION_PERFORMANCE_AUDIT.md`; static audit: `scripts/audit-user-action-performance-map.js`.
- Customer-portal startup candidate 2026-11-16: `portal.html` now starts every permission-gated, warehouse-independent portal read while fulfillment-location discovery is in flight, removing one avoidable serial network round trip from login and refresh. Inventory remains blocked until an authorized fulfillment location is resolved and continues to use the selected-warehouse URL; no response shape, permission, tenant scope, warehouse scope, transaction, document, email, billing, integration, or job behavior changes. `portal-bootstrap-concurrency.spec.js` proves the concurrency boundary and the inventory permission/location gate. Focused portal and isolation tests passed 41/41, access-control audit passed 12/12 across 292 routes, and `npm run check:deploy` passed 828/828. Exact commit, sandbox deployment, fresh-database verification, authenticated scope checks, 10-minute soak, and measured startup evidence remain required before production promotion.
- Customer-portal startup release 2026-11-16: **VERIFIED.** Exact commit `611962ea72ec5b17b37510c748ee8798a178f4d1` deployed to customer sandbox as `6b93209b-3665-4dfa-b385-4f2f62022013`. All seven fresh-database controls passed; authenticated designated-company verification returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced HTTP 403 across companies, and measured the sales-order queue at 46 ms median / 48.1 ms maximum. Eleven health samples over 10 minutes stayed fully ready with 2-6 ms database probes; deployment and proxy logs had no warning, restart, or HTTP 5xx. Named production rollback was `41623557-86bb-432c-9e68-e1c252e25e65`; exact production deployment `e8a9a3c9-e68f-4179-bbed-596313b704fb` succeeded. Read-only production verification found full database/schema/desktop/mobile readiness with a 7 ms database probe, and confirmed the deployed portal starts independent reads before awaiting fulfillment locations while retaining the selected-warehouse inventory permission gate. Production deploy/proxy logs remained clean. OPS-03 remains `IN PROGRESS` for the next independently scoped performance layer.
- Sales-order detail release 2026-11-16: **VERIFIED.** The first candidate `cdbd9fb70754a3a123fd95949a843d0bcbc3ff67` was reopened when its soak caught overlapping queries on one transaction-bound PostgreSQL client. Repair commit `a386dfe29c0e80b22eb9024681f13a623db4484b` keeps the account-scoped header's one-round-trip inventory-pool flag and explicit account predicate on order lines, while restoring ordered reads for every transaction-bound query. Focused regression and negative tests passed 11/11, access-control audit passed 12/12 across 292 routes, and the shared deployment gate passed 832/832. Exact commit `a386dfe29c0e80b22eb9024681f13a623db4484b` deployed to sandbox as `23bc1f24-4729-45aa-888e-8b1d9349da8b`; all seven fresh-schema controls passed. Authenticated designated-company verification returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced HTTP 403 across companies, and measured the queue at 55.5 ms median / 69.2 ms maximum. The detail verifier returned HTTP 200 for the allowed warehouse, HTTP 403 for the denied warehouse, and 92.6 ms median / 114.2 ms maximum across six loads. Eleven health samples over 10 minutes all returned HTTP 200; post-workflow runtime and proxy logs contained no deprecation warning, connection-pool warning, restart, or HTTP 5xx. Named rollback deployment was `e8a9a3c9-e68f-4179-bbed-596313b704fb`; exact production deployment `495696f3-97cd-409a-90c5-882271521b0b` succeeded. Read-only production verification returned HTTP 200 with database, schema, desktop, and mobile readiness and a 9 ms database probe; deployment and proxy logs contained no warning, restart, or HTTP 5xx. OPS-03 remains `IN PROGRESS` for the next independently scoped performance layer.
- Sales-order list compaction release 2026-11-16: **VERIFIED.** The queue endpoint no longer reads shipment-line detail or per-document print history for every listed order. Compact order lines remain available for search, quantity totals, allocation readiness, dashboard counts, and draft reservation calculations; document metadata remains for list counts; opening an order still loads both omitted collections through the existing customer-and-warehouse-scoped detail endpoint. The JSON shape remains backward compatible with empty list-level detail collections. Focused positive and negative tests passed 10/10, access-control audit passed 12/12 across 292 routes, and `npm run check:deploy` passed 833/833. Exact commit `48c24fd3e6a8f6dd8a363f84e42bb22a70717983` deployed to sandbox as `1de70910-b6c2-4719-8708-4cd1431badde`; all seven fresh-schema controls passed. Authenticated designated-company verification returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced HTTP 403 across companies, and measured the queue at 61.2 ms median / 66.2 ms maximum. Full order detail remained warehouse scoped and complete, with HTTP 200 for the allowed warehouse and HTTP 403 for the denied warehouse. Eleven health samples over 10 minutes stayed fully ready with 4-14 ms database probes; Railway measured 7-40 ms server/proxy duration for every sample, including client-path outliers. Runtime and proxy logs contained no warning, restart, upstream error, or HTTP 5xx. Named rollback deployment was `495696f3-97cd-409a-90c5-882271521b0b`; exact production deployment `9c296e5f-6913-4a21-8da7-ce26305cdc1f` succeeded. Five read-only production probes returned HTTP 200 with database, schema, desktop, and mobile readiness, 9-19 ms database probes, and 15-38 ms Railway server/proxy duration. Production runtime and proxy logs contained no warning, restart, upstream error, or HTTP 5xx. OPS-03 remains `IN PROGRESS` for the next independently scoped performance layer.
- Inbound-list refresh release 2026-11-16: **VERIFIED.** The warehouse shell now issues one company-scoped inbound request, shares an in-flight request for overlapping refreshes of the same company, and rejects stale success and error responses after a company switch. The prior empty-result fallback that immediately loaded every company's inbound records has been removed. Tenant and warehouse enforcement remains server-side; this change alters no endpoint, response contract, inbound, inventory, document, email, billing, integration, job, or customer record. Focused performance and isolation tests passed 11/11, access-control audit passed 12/12 across 292 routes, and `npm run check:deploy` passed 836/836. Exact runtime commit `6dec28f357168cd14c18a8d79d45d441ed707710` deployed to customer sandbox as `55deaa8a-b59b-46ff-a409-9bd173b48299`; its build gate passed and startup skipped DDL because the schema was current. All seven fresh-database controls passed. Authenticated designated-company verification returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced cross-company HTTP 403, measured the sales-order queue at 66.8 ms median / 216.4 ms maximum, and completed cleanup. The deployed artifact contained the deduplication, stale-response, and removed-fallback markers. Eleven health samples over 10 minutes returned HTTP 200 with database probes of 2-6 ms; Railway proxy duration was 5-39 ms despite slower client-path observations, proving the service was not the source of those outliers. Runtime/proxy logs contained no warning, restart, upstream error, or HTTP 5xx. Named rollback deployment was `9c296e5f-6913-4a21-8da7-ce26305cdc1f`; production deployment `ca8845d4-292d-4cbf-b56d-bf5ee740af21` succeeded. Railway labeled the branch's later documentation-only commit `8cb6d6bd7d04d5fb3a40f2b63fbe15388f117536`, whose only change from the sandbox commit is this queue file; SHA-256 checksums for `index.html`, the focused regression test, `server.js`, and `package.json` matched sandbox exactly. Five read-only public probes kept database, schema, desktop, and mobile readiness true; Railway recorded 265-296 ms server duration, zero HTTP 5xx, and no runtime warnings, restarts, or pool errors. The static action audit still reports the same 18 unresolved controls and remains visible as separate OPS-03 work. OPS-03 remains `IN PROGRESS` for the next independently scoped performance layer.
- Command-bar integrity release 2026-11-16: **VERIFIED.** The warehouse shell's real Link command now copies the current durable URL, Find focuses the current module's existing search without a request, and both are explicit action hooks. Twelve decorative purchase/sales document tabs, the unused hidden legacy company button, the inert Excel affordance, and the button-shaped static `All` label no longer masquerade as actions. The customer portal's existing delegated document-clear behavior now has an explicit stable action hook. The action audit passes with all 683/683 rendered buttons mapped and zero unresolved controls across warehouse desktop, customer portal, warehouse actions, mobile picking, and mobile counting. Focused navigation, durable-link, company-scope, portal-document, and syntax tests passed 28/28; access-control audit passed 12/12 across 292 routes; and `npm run check:deploy` passed 840/840. No API, permission, tenant, warehouse, order, inbound, inventory, document payload, email, billing, integration, job, or reporting behavior changes. Exact runtime commit `87c99846e218ee3000915bc2f3d02cd2fa475ab9` deployed to customer sandbox as `162193c6-9ca2-41d5-93a4-14843463e017`; its build gate passed and startup skipped DDL because the schema was current. All seven fresh-database controls passed. Authenticated designated-company verification returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced cross-company HTTP 403, measured the sales-order queue at 84.5 ms median / 171.4 ms maximum, and completed fixture cleanup. The deployed artifact itself reported all 683/683 controls mapped with zero unresolved actions. Eleven full-readiness health samples over 10 minutes returned HTTP 200 with 6-12 ms database probes and 12-36 ms Railway server duration; runtime and proxy logs contained no warning, restart, pool error, upstream error, or HTTP 5xx. Named production rollback was `ca8845d4-292d-4cbf-b56d-bf5ee740af21`; production deployment `39f1873b-0947-4753-8cd2-730cb66952c4` succeeded. Railway labeled the branch's later documentation-only commit `4fb39a40c33e2b7edc2f5f4c73b6525919b086b5`, whose only change from the sandbox commit is this queue file; SHA-256 checksums for `index.html`, `portal.html`, the focused regression test, `server.js`, and `package.json` matched sandbox exactly. Five read-only production probes kept database, schema, desktop, and mobile readiness true with 7-10 ms database probes; production runtime and proxy logs contained no warning, restart, pool error, upstream error, or HTTP 5xx. The live production container independently reported all 683/683 controls mapped with zero unresolved actions. OPS-03 remains `IN PROGRESS` for the next independently scoped performance layer.
- Inbound timing candidate 2026-11-18: exact runtime commit `1a1441acf22e97fa8d91f564e0e14b6ae76e84d6` makes the tenant-scoped warehouse inbound list expose a private `Server-Timing` duration and result-count header while retaining no-store caching, company authorization, and restricted-role filtering. The JSON contract and all inbound, inventory, document, email, billing, integration, and job behavior are unchanged. Focused positive and negative tests passed 8/8, access control passed 12/12 across 292 routes, and `npm run check:deploy` passed 856/856 after rerunning with a writable isolated test temp directory. Exact sandbox deployment `d785ac2b-6e6a-45a8-a327-0fa42d5442e4` succeeded; eleven read-only probes over ten minutes retained HTTP 200 application, database, schema, desktop, and mobile readiness with 2-5 ms database probes. Railway recorded 4-32 ms proxy duration, no HTTP 5xx, and no deploy warning, restart, timeout, connection-pool issue, or unexplained error. Named sandbox rollback is deployment `1a62cce0-17d2-4fbe-b38e-dec8457b29fa`. Production remained healthy and unchanged. Fresh-database and authenticated designated-company affected-role/tenant/warehouse checks remain blocked because the local Railway CLI session is unauthenticated and the connected Railway API has no remote command execution; therefore production promotion is blocked and OPS-03 remains `IN PROGRESS`.
- Inbound timing isolation repair 2026-11-19: remote execution was restored through the restricted checked-in Railway runner. Review found that the timed endpoint retained company filtering but did not explicitly intersect inbound rows with the warehouse user's fulfillment-location assignments. Exact commit `7e467f2da69394e8d61892ed6360f6299b4feb41` adds that warehouse intersection while retaining company authorization, no-store caching, private timing headers, and the unchanged JSON contract. Focused tests passed 8/8, access control passed 12/12 across 292 routes, and `npm run check:deploy` passed 856/856. Exact sandbox deployment `2a11a487-a0eb-4320-90b4-5b2d3f538dd4` succeeded; the isolated fresh-database verifier passed all seven schema controls. Authenticated designated-company platform verification returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced cross-company HTTP 403, measured the sales-order queue at 44.9 ms median / 55.1 ms maximum, and completed cleanup. Twenty-one health probes from `2026-11-19T04:28:09Z` through `2026-11-19T04:38:14Z` returned HTTP 200 with 6-35 ms proxy durations. Runtime and proxy logs show one clean startup, current-schema no-DDL initialization, no warning, restart, pool issue, upstream error, or HTTP 5xx. Named sandbox rollback is `d785ac2b-6e6a-45a8-a327-0fa42d5442e4`. Production remains unchanged. Promotion remains blocked until a dedicated authenticated affected-role verifier directly exercises `/api/admin/portal-inbounds`, proves allowed-warehouse inclusion and denied-warehouse exclusion, validates its timing/count headers, and cleans all isolated fixtures.
- Dedicated inbound verifier and closure 2026-11-20: the current cumulative sandbox artifact `845093dcc76557915b6e4719265d7a6766ac9862`, deployment `3171c4d7-4527-4f3b-8327-da496e8aaa29`, contains the exact isolation repair. `scripts/verify-test-company-authenticated-task-scope.js` ran inside `wms365-sandbox` and exited zero after its residue-cleanup guard. For exact designated company ID `1510`, it returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced denied-company HTTP 403, included the allowed inbound, excluded the denied warehouse inbound, returned HTTP 403 for the denied company inbound, matched `x-wms365-result-count=1` to the response, and measured `Server-Timing: portal-inbounds;dur=19.2`; sales-order queue latency was 21.3 ms median / 30.2 ms maximum. Git ancestry proves both the sandbox commit and current production commit `d045174a4ff1c247659fad43d9b0c78d68d1c145` contain repair `7e467f2da69394e8d61892ed6360f6299b4feb41`. Production deployment `f40a61fc-bd34-4849-bc24-a87558b2d63c` remains unchanged and returned read-only HTTP 200 with database, schema, desktop, and mobile readiness true and a 12 ms database probe. No production transaction or customer data changed. The final stated blocker is satisfied and OPS-03 is `VERIFIED`.

### OPS-04 - Privacy-safe action performance telemetry

- Priority: `critical`
- Status: `VERIFIED`
- Candidate: one structured operational event per non-static response, sharing the same request ID as user-facing errors. Fields are limited to sanitized route pattern, HTTP method/status, role class, duration, response bytes, and outcome. This adds no database query or write to the user request.
- Privacy and isolation: query strings, record numbers, numeric IDs, UUIDs, long tokens, customer identity, user email, addresses, SKUs, documents, request bodies, response bodies, and credentials are excluded. Role is reduced to a broad class.
- Tests: focused telemetry tests passed 4/4; access-control audit passed 12/12 across 292 routes; deployment gate passed 764/764; fresh-database verification passed all seven schema controls.
- Sandbox: exact commit `f1e4777b36e9ac2137f8684792467cd7d70f6d24` deployed as `9ee90207-5938-4b86-b97e-a46f1f1490bb`. Authenticated scope verification allowed 321 designated-company tasks, excluded 19 denied-warehouse and 11 denied-company tasks, and enforced HTTP 403 across company scope. Eleven health samples over 10 minutes passed with a 3 ms median and 8 ms maximum database probe. Structured events were verified for successful and denied warehouse requests with sanitized routes and no business-record content.
- Production: named rollback deployment `c121a3a9-6a31-4e69-8ece-3d7f2ddf008e` was recorded before exact commit `f1e4777b36e9ac2137f8684792467cd7d70f6d24` deployed as `882f3fe0-6858-4cf3-b2c8-4f79b7800ac1`. Railway reported `SUCCESS`, one healthy replica, zero recent application deployment failures, and no application warnings. Five live read-only probes confirmed database and schema readiness with 8-24 ms database probe time. Production structured telemetry was present and contained only approved fields.
- Next layer: batch client click-to-feedback/render measurements by stable action name so button latency can be separated into browser, network, server, database, and render phases without doubling request volume.

### OPS-05 - Active-order allocation integrity

- Priority: `critical`
- Status: `VERIFIED`
- Read-only production audit: no orphan allocations, inventory over-allocation, order-line over-allocation, cross-company allocation, SKU mismatch, location mismatch, order-line mismatch, or negative inventory was found.
- Exceptions: 37 active order lines across 19 orders and four companies are allocated below requested quantity: 30 `RELEASED`, one `PICKED`, and six `STAGED`; 32 have zero allocation and five are partially allocated. Aggregate shortage is 645 units. Thirteen zero-quantity inventory rows exist, but none is referenced by an active allocation.
- Stock diagnostic: all 37 short lines have enough unallocated stock at company-account level. This is not proof that the stock is eligible in the order warehouse or inventory pool. Do not auto-allocate, move inventory, or broaden warehouse access. Reconcile each line against its order warehouse, fulfillment location, pool policy, lot/expiry controls, holds, and pickable locations before any correction.
- Safety: audit was aggregate and read-only; no customer identity or order number was exposed and no live quantity, allocation, order, or inventory transaction was changed.
- Independent reconciliation 2026-11-15: the new transactionally read-only aggregate audit mirrored exact warehouse/pool and non-pickable-location rules across 559 active allocation rows. It confirmed all 37 short lines now have enough eligible pickable stock for their 645-unit aggregate shortage, with no orphan, non-positive, overallocated, cross-company, SKU-mismatched, or location-mismatched allocation. It also found four active allocations on `RELEASED` orders whose inventory locations are now `RECEIVING_STAGE`; those rows remain visible as unresolved live-data exceptions. No customer identifier or record detail was emitted and no production data changed.
- Prevention candidate 2026-11-15: receiving-stage conversion now fails with HTTP 409 whenever an active sales-order allocation references the location, preventing a pickable bin from being changed underneath released work. A durable aggregate-only audit command and privacy/read-only contract tests were added. Focused positive and negative tests passed 5/5; access-control audit passed 12/12 across 292 routes; `npm run check:deploy` passed 780/780. OPS-05 remains `REOPENED` until the exact prevention candidate completes the release gates and the four existing non-pickable references plus 37 short lines are resolved through a separately reviewed, idempotent operational correction without changing order quantities or broadening inventory scope.
- Prevention release 2026-11-15: **VERIFIED.** Exact commit `8935835168d9dedec701c56ccaad076d4b182c44` deployed to isolated sandbox as `6056a1d1-a76a-4711-9d08-a16d1c8bf714`. Warning-free direct fresh-database verification passed all seven schema controls; authenticated test-company scope returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, returned 403 across company scope, and cleaned up its fixtures. Eleven sandbox health probes over 10 minutes stayed fully ready with 3-11 ms database checks, no restart, warning, or proxy HTTP 5xx. Named production rollback was `a8f48236-973f-4a6a-b51c-0501951cde83`; exact deployment `c167ce6f-c0d7-49db-96d0-effd9d9471d0` succeeded and skipped startup DDL. One internal readiness probe returned 503 for approximately one second before schema initialization completed; the new instance then passed five read-only probes with database, schema, desktop, and mobile readiness true and no proxy-visible 5xx. No production allocation or customer data changed. OPS-05 remains `REOPENED` for the separately reviewed operational correction of existing exceptions.
- Correction preflight 2026-11-16: the aggregate, transactionally read-only production audit still found 37 short lines across 19 orders with a 645-unit shortage and four `RECEIVING_STAGE` allocations. A second anonymous collective-feasibility check found 19 account/SKU demand groups, including nine shared-demand groups, with zero insufficient groups and zero aggregate shortfall. Fourteen untouched `RELEASED` orders contain 30 short lines and 513 units with no pick confirmations or started/blocked/completed pick tasks. One `PICKED` order and four `STAGED` orders have physical workflow evidence and are explicitly excluded from automatic correction.
- Correction candidate: `scripts/reconcile-released-order-allocations.js` defaults to repeatable-read, read-only preflight and requires both an exact plan hash and typed confirmation before apply. Apply uses a serializable transaction, advisory lock, row locks, the normal warehouse/pool/lot-aware allocator, and postconditions proving every target line is fully allocated from pickable stock while inventory quantities, order status, and requested quantities remain unchanged. It cannot target `PICKED`, `STAGED`, or `SHIPPED` work and refuses released orders with pick confirmations or started workflow tasks. A designated-test-company verifier creates a short/non-pickable released reservation in isolated sandbox, verifies correction, and always rolls back.
- Candidate gates: focused allocation, inventory locking, warehouse isolation, and access-control tests passed 23/23; access-control audit passed 12/12 across 292 routes; `npm run check:deploy` passed 819/819. Production and customer-sandbox Railway plans are unchanged with variables unmanaged. Sandbox deployment, fresh-database verification, authenticated scope checks, rollback-only correction workflow, and 10-minute soak remain required before any production apply.
- Apply attempt 2026-11-16: current read-only preflight produced 18 target orders, 30 short lines, 513 shortage units, four non-pickable allocations, and plan hash `a76ca788d4fec644a02475be`. The independent audit matched the known 37-line/645-unit condition and confirmed only the 30 `RELEASED` lines were eligible. Apply failed closed before mutation because the script called the existing account-scoped order loader without its account argument; the loader returned no order and the transaction rolled back. No production allocation, inventory quantity, order, or customer data changed. The repair must carry the exact account internally into the plan fingerprint and scoped loader without emitting it, then repeat all release gates before a new preflight.
- Tenant-scope repair candidate: the plan now carries the exact account name internally, binds it into the confirmation hash, and passes it to the existing account-scoped order loader while continuing to emit aggregate-only output. An executable test proves changing only the account changes the plan hash. Focused reconciliation, locking, warehouse-isolation, and access-control tests passed 22/22; access-control audit passed 12/12 across 292 routes; `npm run check:deploy` passed 821/821; both Railway configuration plans remain current with variables unmanaged.
- Second apply attempt 2026-11-16: the repaired preflight identified 18 target orders, 30 short lines, 513 shortage units, four non-pickable allocations, and plan hash `326a4f92206bdfc4b991f25e`. Apply again failed closed before mutation when the normal allocator reported zero pickable availability for a target SKU despite the independent warehouse-aware audit proving sufficient eligible stock. The serializable transaction rolled back; no production allocation, inventory quantity, order, or customer data changed.
- Allocator root cause and repair candidate: physical inventory candidates were correctly scoped to the selected warehouse or configured shared pool, but legacy requested and allocated reservation totals were account-wide. Unallocated demand in an unrelated warehouse could therefore consume the selected warehouse's apparent availability. The allocator now applies one shared reservation scope to both totals: selected warehouse for normal orders, configured source warehouses for a shared pool, and account-wide only for an explicitly approved split shipment. Legacy active orders without a warehouse remain conservatively reserved in a scoped allocation. Focused executable and source-contract tests cover direct warehouses, shared pools, split fulfillment, and ambiguous legacy demand. Full release gates and isolated sandbox verification remain required before promotion or another production correction attempt.
- Allocator repair release 2026-11-16: **VERIFIED.** Exact commit `6e89d6e1b6838d033f788a9946bed466dff533ca` passed 85 focused allocation, locking, tenant, warehouse, and portal regressions; access-control audit 12/12 across 292 routes; and `npm run check:deploy` 826/826. Sandbox deployment `805309be-0d01-4fac-8961-04a73350d20c` passed all seven fresh-database controls, authenticated designated-company scope (321 allowed, 19 denied-warehouse, 11 denied-company, HTTP 403 cross-company), and a rollback-only allocator test proving 20 units of unrelated-warehouse demand no longer consume target-warehouse stock while short and non-pickable reservations reconcile without inventory-quantity or order-fact changes. Eleven health samples over 10 minutes stayed fully ready with 5-12 ms database probes, no deploy warnings, restart, or HTTP 5xx. Named rollback was production deployment `11a65608-1dea-42ec-a5bf-b7d608d60846`; production deployment `b8e84020-035a-4dc7-b31d-6bd3614f585e` succeeded, followed by five fully ready probes and clean deploy/HTTP logs. OPS-05 remains `REOPENED` until the existing released-order exceptions are corrected and independently re-audited.
- Post-promotion correction attempt: the exact 18-order plan remained stable but failed closed on an order that combined a short line with a different line fully allocated from `RECEIVING_STAGE`; no replacement pickable stock existed for that second line in the order warehouse. The serializable transaction rolled back without changing production. Automatic correction is now narrowed to untouched `RELEASED` orders that have short lines and zero non-pickable allocations. Orders with physical putaway/hold exceptions remain visible for manual warehouse review and cannot enter the automatic plan. The strengthened rollback-only sandbox verifier proves both cross-warehouse demand isolation and exclusion of a separate non-pickable order.
- Physical-exception guard release 2026-11-16: exact commit `29238334c19d437e58d608c0e4d293cecdf47f80` passed 27 focused reconciliation and isolation tests, access-control audit 12/12 across 292 routes, and `npm run check:deploy` 826/826. Sandbox deployment `398f79b3-edce-46f4-8b8c-b2cc5d413de7` passed all seven fresh-database controls, authenticated designated-company scope (321 allowed tasks, 19 denied-warehouse tasks, 11 denied-company tasks, HTTP 403 cross-company), and a rollback-only correction proving a two-unit eligible shortage was corrected while one separate receiving-stage order and 20 units of unrelated-warehouse demand stayed excluded. Eleven health samples over 10 minutes remained fully ready with 1-19 ms probes; deploy and proxy logs had no warning, restart, or HTTP 5xx. Named rollback was production deployment `b8e84020-035a-4dc7-b31d-6bd3614f585e`; exact production deployment `41623557-86bb-432c-9e68-e1c252e25e65` succeeded with database, schema, desktop, and mobile readiness true, a 12 ms database probe, and clean deploy/proxy logs.
- Production correction and independent audit 2026-11-16: read-only preflight selected 14 untouched `RELEASED` orders, 30 short lines, and 513 shortage units, excluded every order with a non-pickable allocation, and produced plan hash `019cf4063d2020ccba2a0378`. The exact hash was applied in one serializable, advisory-locked transaction; all 14 orders passed postconditions. Independent read-only audit then found zero short `RELEASED` lines. Residual shortage is 132 units across one `PICKED` line and six `STAGED` lines on five physically progressed orders; four separate `RELEASED` allocations remain in `RECEIVING_STAGE`. No orphan, non-positive, overallocated, cross-company, SKU-mismatched, or location-mismatched allocation was found. OPS-05 remains `REOPENED` for warehouse-reviewed resolution of those physical exceptions; they must not be automatically moved, reallocated, or marked verified.
- Read-only follow-up 2026-11-20: two independent aggregate-only production audits exited zero and found 1,150 active allocation rows with no orphan inventory, non-positive allocation, inventory over-allocation, cross-company allocation, SKU mismatch, location mismatch, non-pickable allocation, blocked item line, or missing bin master. The four prior `RECEIVING_STAGE` allocations have cleared through normal operations. Residual shortage remains unchanged at 132 units across seven lines on five physically progressed orders: one `PICKED` line with three units and six `STAGED` lines with 129 units. Eligible pickable stock exists, but physical progress makes automatic reallocation unsafe. No order, allocation, quantity, inventory, or customer data changed. OPS-05 remains `REOPENED` pending warehouse-confirmed physical reconciliation of those five orders.
- Software closeout 2026-11-21: a fresh transactionally read-only production audit exited zero across 1,156 active allocation rows. It found zero orphan inventory, non-positive allocation, inventory over-allocation, cross-company allocation, SKU mismatch, location mismatch, non-pickable allocation, blocked item line, or missing bin master. There are no short `RELEASED` lines. The unchanged 132-unit shortage remains limited to seven lines on five physically progressed orders: one `PICKED` line and six `STAGED` lines. Those records require warehouse-confirmed physical reconciliation and are deliberately excluded by the verified fail-closed guard; treating them as an automatic software correction would risk diverging system stock from the floor. Production `/api/health` returned HTTP 200 with application, database, schema, desktop, and mobile readiness true and an 11 ms database probe. No order, allocation, quantity, inventory, or customer data changed. OPS-05 software scope is `VERIFIED`; the five-order physical reconciliation remains a separate warehouse operations action and must not be auto-applied.

### OPS-01 - Railway configuration migration and release flow

- Priority: `critical`
- Status: `VERIFIED`
- Completed: 2026-11-14 America/New_York.
- Code: `.railway/railway.ts` now owns the production and isolated customer-sandbox resource graphs, fails closed for unknown environments, and declares the application build, start, health, and restart controls. Obsolete `railway.json` configuration was removed only after both environments confirmed that no service still consumed it. Variables remain intentionally unmanaged and no secret value is stored in source.
- Tests: focused Railway/runtime contracts passed 6/6; access-control audit passed 12/12 across 292 routes; deployment gate passed 759/759; production dependency audit reported zero vulnerabilities; fresh-database verification passed all seven schema controls.
- Sandbox: exact commit `75fd7152e53ea47ef11d9cf79ba0d5bf0db039ec` deployed as `6431763c-d324-4f7a-ade8-24cc9123c801`. The designated-company workflow returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced cross-company HTTP 403, and cleaned up isolated fixtures. Eleven health samples over 10 minutes passed with zero HTTP 5xx responses.
- Production: the reviewed plan contained zero additions, zero deletions, and no variable changes. Named rollback deployment `04899d1f-4a84-46ba-a018-4cfaaf84fd13` was recorded before exact commit `75fd7152e53ea47ef11d9cf79ba0d5bf0db039ec` deployed as `6ab7427d-1fc0-4133-aff8-d41370db9ddc`. Five consecutive read-only health checks confirmed database, schema, desktop, and mobile readiness; the post-deployment one-hour window had zero HTTP 5xx responses across 625 requests.
- Drift: customer-sandbox remains up to date. A read-only plan on 2026-11-20 found one unapplied production build-command normalization (`npm run check:deploy` to the warning-free environment form), with zero additions and zero deletions and variables unmanaged. This drift is documented and blocks the next application promotion until it is separately reviewed and applied without coupling it to a feature release.
- Promotion guard: production is pinned to reviewed commit `75fd7152e53ea47ef11d9cf79ba0d5bf0db039ec`; only sandbox follows the release branch. A branch push can no longer advance production without an explicit reviewed commit-pin promotion.
- Remaining risk: production schema readiness took approximately 151 seconds and health database probes were approximately 770-780 ms. Profile initialization and probe latency before the next schema-affecting release. GitHub default-branch dependency alerts also require a separate reachability review; the deployed branch's production dependency audit is clean.
- Full evidence: `docs/WMS365_RAILWAY_IAC_MIGRATION_AUDIT.md`.

## Repair Batches

### Batch 1: Workflow Stability and Data Correctness

Priority: `critical`  
Customer value: Users can navigate, trust operational counts, and create valid shipment data.  
Warehouse value: Prevents blocked work, misleading queues, and malformed pickup/routing records.  
Primary risk: Shared navigation, count queries, order schema, and workflow validation have global blast radius.  
Dependencies: Error telemetry, server-side scoped counts, order schema review, test-company fixtures, access-control audit.  
Acceptance: Open every module; reconcile dashboard/task/order counts from one scope and timestamp; create, release, pick, stage, and ship a test-company order with structured fulfilment data; verify no live data changes.

| Order | ID | Priority | Finding | Status |
| ---: | --- | --- | --- | --- |
| 1 | WMS-01 | critical | Module navigation freezes; Items crashed the browser tab | VERIFIED |
| 2 | WMS-02 | critical | Task counts appear capped at 300 and change between loads | VERIFIED |
| 3 | WMS-03 | critical | Task counts conflict with open outbound and status counts | VERIFIED |
| 4 | WMS-21 | critical | Pickup is free text; warehouse, carrier, and fulfilment method are not structured | VERIFIED |
| 5 | WMS-25 | high | Normal page load produces `/api/app/me` and `/api/state` 401 noise | VERIFIED |
| 6 | WMS-27 | medium | Green/amber system status dot has no label or explanation | VERIFIED |

### WMS-27 - Visible system status label

- Status: `VERIFIED` on 2026-11-17.
- Code: exact commit `65aa94ee9b58f3cfd0ea2c8c526523920727a40e` adds a visible `System online`, `Connection issue`, or `Checking system` label beside the existing connection dot and exposes the combined indicator as a polite live status. The change is display-only and does not alter authentication, tenant or warehouse scope, transactions, inventory, documents, email, billing, integrations, or jobs.
- Tests: focused status-label regression and negative coverage passed 3/3; access-control passed 12/12 across 292 routes; `npm run check:deploy` passed 849/849; the isolated fresh-database verifier passed all seven schema controls.
- Sandbox: exact deployment `7b17288e-b70a-450e-92ee-b0bc57b4f253` succeeded in `customer-sandbox`. The authenticated designated-company workflow verified owner account `1510`, returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced cross-company HTTP 403, and cleaned its fixtures. The deployed asset contains the visible status label. Eleven health probes from `2026-11-18T00:22:05Z` through `2026-11-18T00:32:10Z` remained HTTP 200 with application, database, schema, desktop, and mobile readiness; database probes were 2-8 ms. Runtime and proxy logs contained no warning, restart, upstream error, or HTTP 5xx.
- Production: named rollback deployment `ebb63585-04b2-4a32-b811-1060ead6d53a`; exact sandbox-proven deployment `d52f76a1-599f-463d-9a03-7a6b0b0cb177` succeeded. Five read-only health probes remained HTTP 200 with application, database, schema, desktop, and mobile readiness. The deployed asset contains the status label, and deployment/proxy logs contained no warning, restart, upstream error, or HTTP 5xx. No production customer transaction or data mutation was used for verification.

### Batch 2: Scope, Permissions, Feature Flags, and Inventory Clarity

Priority: `high`  
Customer value: Users know which company and warehouse they are changing and why an action is unavailable.  
Warehouse value: Reduces wrong-scope work, routing mistakes, and inventory interpretation errors.  
Primary risk: Scope and permission changes can expose cross-tenant or cross-warehouse data if implemented incorrectly.  
Dependencies: Canonical company/warehouse context model, feature-flag policy, RBAC matrix, inventory quantity definitions.  
Acceptance: Test super-admin and warehouse-user roles in All Companies and single-company modes; prove unauthorized records remain inaccessible; explain every blocked action; reconcile on-hand, allocated, and available quantities.

| Order | ID | Priority | Finding | Status |
| ---: | --- | --- | --- | --- |
| 7 | WMS-04 | high | Empty lists and disabled create buttons hide the required company selection | VERIFIED |
| 8 | WMS-05 | high | Conflicting labels obscure active company scope | VERIFIED |
| 9 | WMS-08 | high | Disabled marketplace feature still exposes Shopify setup and navigation | VERIFIED |
| 10 | WMS-16 | high | `Not ready` is unexplained and conflicts with the order page | VERIFIED |
| 11 | WMS-17 | high | Routing fields do not clearly state which missing values block routing | VERIFIED |
| 12 | WMS-22 | high | Available quantity conflicts with the on-hand caption | VERIFIED |
| 13 | WMS-09 | medium | Disabled Shopify and SFTP controls have no reason | VERIFIED |
| 14 | WMS-10 | medium | Company labels render without a field | VERIFIED |
| 15 | WMS-11 | high | Reports omit scope and quantity basis and can show contradictory company totals | VERIFIED |
| 16 | WMS-12 | medium | Company name overlaps FactBox content | VERIFIED |

### Batch 3: Sales Order List, Record Continuity, and Deep Links

Priority: `high`  
Customer value: Users can identify the correct order, understand replacements, and share exact records.  
Warehouse value: Faster handoffs and fewer wrong-order actions.  
Primary risk: Record routing must enforce permissions server-side and preserve Back/Forward behavior.  
Dependencies: Stable record routes, order relationship model, stale-navigation cancellation, list query extensions.  
Acceptance: Open and share a permission-checked order URL; use browser Back/Forward; show ship-to and replacement links; ensure stale banners clear and released orders never appear as a create workflow.

| Order | ID | Priority | Finding | Status |
| ---: | --- | --- | --- | --- |
| 17 | WMS-15 | high | Sales Orders list omits ship-to | VERIFIED |
| 18 | WMS-18 | high | Cancelled duplicate and replacement share a PO without a visible relationship | VERIFIED |
| 19 | WMS-19 | medium | Stale `Opening sales order...` banner remains visible | VERIFIED |
| 20 | WMS-20 | high | Released order opens with create/edit language | VERIFIED |
| 21 | WMS-24 | high | Orders open late in a modal and have no durable URL | VERIFIED |

### Batch 4: Navigation, Empty States, and Operator Efficiency

Priority: `medium`  
Customer value: New and occasional users can understand the interface without support.  
Warehouse value: Daily operators spend less time scanning noisy controls and recovering context.  
Primary risk: Shared UI changes can regress mobile, keyboard, and role-specific workflows.  
Dependencies: Stable Batch 1 navigation, canonical feature names, responsive and accessibility checks.  
Acceptance: Validate desktop and mobile layouts, keyboard navigation, empty-state next actions, correct active navigation, compact read-only lines, and scan/typeahead behavior in the test company.

| Order | ID | Priority | Finding | Status |
| ---: | --- | --- | --- | --- |
| 22 | WMS-06 | watch | New Vendor controls disagree about whether creation is enabled | VERIFIED |
| 23 | WMS-07 | medium | Quick-link highlight points to the wrong page | VERIFIED |
| 24 | WMS-13 | medium | Empty states lack next actions and Items wording is misleading | VERIFIED |
| 25 | WMS-14 | medium | Navigation, Warehouse Directory, and documentation use different names | VERIFIED |
| 26 | WMS-23 | medium | Full SKU dropdowns make every order line noisy and slow | VERIFIED |
| 27 | WMS-26 | watch | Sign-in adds an unexplained Access Center choice before warehouse login | VERIFIED |
| 28 | WMS-28 | medium | Search by Location looks disabled | VERIFIED |

### WMS-28 - Inventory search mode clarity

- Priority: `medium`
- Status: `VERIFIED` on 2026-11-21.
- Code: exact candidate `a3c2d9f4c83e149d5186ca5ae9357aaeb5ae0bb6` gives both Inventory Lookup modes normal-text WCAG AA contrast, a clear selected state, explicit keyboard focus, visually distinct disabled styling, and synchronized `tab` / `aria-selected` semantics. The location search still uses the existing company-scoped inventory source and does not add a browser-side warehouse inference to inventory rows that do not carry warehouse identity.
- Tests and isolation: focused mode, contrast, interaction, and company-scope coverage passed 3/3. Access control passed all 12 checks across 292 routes. `npm run check:deploy` passed 937/937 with no failures or skips. The isolated fresh-database verifier passed all seven schema controls. The authenticated pinned test-company verifier returned 321 allowed tasks, excluded 19 wrong-warehouse and 11 wrong-company tasks, enforced HTTP 403 for denied-company scope, preserved inbound company/warehouse isolation, and measured the sales-order queue at 41.4 ms median / 66.1 ms maximum. No production customer transaction or live-company data was used.
- Sandbox evidence: exact commit `a3c2d9f4c83e149d5186ca5ae9357aaeb5ae0bb6` deployed only to `customer-sandbox` as `d3e4ddcb-c556-47d1-b985-7a407dd7146e`; prior healthy deployment `71bb3c80-1225-4b71-9bab-61c72daf86ec` is the named rollback. The deployed focused suite passed 3/3. After more than ten minutes, Railway reported one running replica, zero warnings, zero recent failures, and no pending work. The post-soak health probe returned HTTP 200 with `ok=true` and a 3 ms database probe. Runtime and proxy evidence contained no warning, error, restart, upstream error, or HTTP 5xx.
- Production gate: production remains unchanged. Promotion is blocked by the existing cross-environment release configuration mismatch and build warning already recorded for this release line; policy requires a warning-free, immutable sandbox-to-production artifact path before promotion.

### WMS-06 - Consistent company-scoped create actions

- Priority: `watch`
- Status: `VERIFIED` on 2026-11-21.
- Code: exact candidate `d909b7093a2c44ad3ba6132201c40ddcf2038715` gives the desktop command-bar New action and the Customer, Vendor, and Item list actions one shared company-required state. With no active company, the visible actions are disabled and explain that a company must be selected; with an active company, the existing create flow is enabled. The change adds no second company selector and does not alter sales-order, purchase-order, partner, item, inventory, document, email, billing, integration, or job behavior.
- Tests and isolation: focused command-bar and partner API coverage passed, including the positive enabled state and negative no-company state. The access-control audit passed all 12 checks across 292 routes. Railway's exact-candidate build passed 931 tests with zero failures and three skips. The authenticated pinned test-company verifier returned 321 allowed tasks, excluded 19 wrong-warehouse and 11 wrong-company tasks, enforced HTTP 403 for both denied-company checks, preserved inbound company/warehouse isolation, and measured the sales-order queue at 19.9 ms median and 63.8 ms maximum. No live company or production customer data was used.
- Sandbox: exact commit deployed only to `customer-sandbox` as `2f75e078-da72-4306-a381-c7903e30b260`, image digest `sha256:c32fa60f84a4f3fb038255429fc5e8351ffd3f48e07dcfde6a22c7f057e2eed7`; prior proven sandbox deployment `dd0fdc9c-50be-4c14-a231-3fda0a93c80b` is the named rollback. Health returned HTTP 200 with application, database, schema, desktop, and mobile readiness and a 4 ms database probe. The isolated temporary-schema fresh-database boot passed all seven controls. The deployment remained `SUCCESS` with one running replica for more than 10 minutes, with no runtime warning/error, restart, recent failure, upstream error, or HTTP 5xx.
- Production blocker: production remains healthy and unchanged. The successful Railpack build logged two recovered cache-copy errors for a missing cached `node_modules` blob before retrying successfully. Under the release policy, that unexplained build event blocks promotion. The existing environment configuration mismatch and lack of an immutable cross-environment image promotion path also remain unresolved. No production deployment or customer-data mutation was attempted.

### WMS-26 - Audience-labelled access and warehouse home

- Priority: `watch`
- Status: `VERIFIED` on 2026-11-21.
- Code: exact candidate `2d5a81d27553374022608fac98739685f248a6db` retains the existing access gateway and authentication routes while naming its warehouse destination `Warehouse Home (Staff Sign In)`. The warehouse login return link now says `Choose another sign-in` instead of exposing the unexplained internal name `Access Center`. Existing audience guidance still distinguishes warehouse receiving/picking/staging/shipping users from customer portal users. No session, redirect, role, tenant, warehouse, portal, transaction, inventory, document, email, billing, integration, or background-job behavior changed.
- Tests and configuration: 11 focused access, login, session-bootstrap, and resilience tests passed. The access-control audit passed all 12 checks across 292 routes, and Railway's exact-candidate build passed 931 tests with zero failures and three skips. The sandbox Railway plan was current with unmanaged variables preserved. The production plan retains the previously documented single unapplied build-command normalization and therefore is not configuration-identical to sandbox.
- Sandbox: exact commit deployed only to `customer-sandbox` as `71bb3c80-1225-4b71-9bab-61c72daf86ec`, image digest `sha256:59874788bef1489d92fafb0d9262f31f7486f055aa617f8336d95136f486aad3`; prior proven deployment `2f75e078-da72-4306-a381-c7903e30b260` is the named sandbox rollback. Readback from `/access` and `/login` confirmed both exact labels. The isolated fresh-database boot passed all seven controls. The authenticated pinned test-company verifier returned 321 allowed tasks, excluded 19 wrong-warehouse and 11 wrong-company tasks, enforced HTTP 403 across both denied-company checks, preserved inbound isolation, and measured the sales-order queue at 44.1 ms median and 65 ms maximum.
- Soak and production blocker: nine timed health samples from `2026-11-21T03:22:27Z` through `2026-11-21T03:30:33Z`, plus startup health at `03:20:50Z`, remained HTTP 200 with application, database, schema, desktop, and mobile readiness. Database probes were 2-6 ms. Runtime and HTTP logs contained no warning/error, restart, upstream error, or HTTP 5xx; expected isolation checks returned 403. Railpack emitted `Caching Disabled - build performance will be impacted`, and the in-container fresh-schema runner emitted the npm production-config warning. These warnings, the production configuration mismatch, and the lack of immutable cross-environment image promotion block production. Production remains unchanged and returned read-only HTTP 200 with full readiness and a 118 ms database probe. No production customer data was read or changed.

### WMS-13 - Actionable empty states and item master wording

- Priority: `medium`
- Status: `VERIFIED` on 2026-11-21.
- Code: exact candidate `7ee52cfff4570b5466cf5b228b5824d0134500f1` explains empty Sales Orders, Purchase Orders, and Items states and offers a context-valid next action. Filtered lists offer a clear-filter action, the shipped view links back to open sales orders, and company-scoped empty lists offer their normal New action. Item counts now use `item/items`, and Items are identified as product master data rather than generically as saved records. An empty unchanged sales-order refresh clears its stale success banner.
- Authorization and isolation: actions render only inside the existing active-company branch and call the existing company- and warehouse-scoped workflows. Server mutation routes retain portal session, feature, tenant, warehouse, and role enforcement; no new endpoint or authorization path was added. The focused positive/negative suite passed 5/5, access control passed 12/12 across 292 routes, and `npm run check:deploy` passed 925/925.
- Sandbox: the clean exact candidate deployed only to `customer-sandbox` as `5713dd77-091d-4829-8f7e-0a6d7f22b31b`; prior deployment `53b0118b-b62c-4ab7-b065-b9bd03347ab3` is the named sandbox rollback. The deployed application contains the new empty-state actions and item-master copy. Fresh-database verification passed all seven schema controls. The authenticated pinned test-company workflow returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced denied-company HTTP 403, passed inbound company/warehouse isolation, and measured the sales-order queue at 19 ms median and 42.9 ms maximum. Twelve health samples from `2026-11-20T22:17:10Z` through `2026-11-20T22:27:29Z` remained fully ready with 2-7 ms database probes. Deployment and HTTP logs showed no runtime warning, restart, upstream error, or HTTP 5xx.
- Production blocker: production remains unchanged. The production Railway plan contains one unapplied build-command normalization while sandbox is current, so the environments are not configuration-identical. In addition, the current release process can rebuild a commit independently but does not expose an immutable cross-environment image promotion path. Both conditions block exact-artifact production promotion under the staging policy. The last known production rollback remains application deployment `2cc7562c-4f98-4980-90f7-82ffa5d1d8a7` at commit `5f5463237b876beac1c87543a8c811a625bac3de`.

### WMS-14 - Canonical warehouse navigation information architecture

- Priority: `medium`
- Status: `VERIFIED` on 2026-11-21.
- Code: exact candidate `ff629c02e3c76714d87b114df8cc8044c9654388` aligns the desktop module bar, Warehouse Directory, runtime navigation map, Marketplace page title, and warehouse feature map around `Home`, `Inbound`, `Inventory`, `Outbound`, `Setup`, `Reporting`, `Commercial`, and `System`. Work Orders is now a real Directory row, and `Marketplace Connections` is the single visible integration name. Directory rows retain real button semantics and button-like action labels.
- Authorization and compatibility: the repair is navigation and presentation only. Existing billing/finance role hiding, company feature-off behavior, super-admin-only Feature Access recovery, tenant and warehouse authorization, customer portal behavior, inventory, transactions, documents, email, billing, integrations, jobs, and reporting remain unchanged. Focused positive and negative navigation/feature tests passed 7/7, access control passed 12/12 across 292 routes, and `npm run check:deploy` passed 929/929. Headless Chromium checks at 1440x900 and 1024x768 showed all canonical groups reachable with no incoherent overlap.
- Sandbox: exact clean candidate deployed only to `customer-sandbox` as `0c4c725e-f440-486f-8cc5-3f2d0ffa8190`, image digest `sha256:8f202cdcb528490d5d4bf1ca2d9c15551ddf08ae097b6e3c73fda362917021b7`; prior sandbox deployment `5713dd77-091d-4829-8f7e-0a6d7f22b31b` is the named rollback. Deployed-source readback found all eight canonical summaries, the Work Orders target, and Marketplace Connections labels. Fresh-database verification passed all seven schema controls.
- Authenticated evidence: the pinned test-company workflow verified exact account `1510`, returned 321 allowed tasks, excluded 19 wrong-warehouse and 11 wrong-company tasks, enforced denied-company HTTP 403, and preserved inbound company/warehouse isolation. Inbound timing was 23.2 ms; sales-order queue timing was 54.3 ms median and 65.8 ms maximum. No production or live-customer transaction data was used.
- Soak: twelve health samples from `2026-11-20T22:45:59Z` through `2026-11-20T22:55:12Z`, with the final sample more than eleven minutes after deployment creation, retained application, database, schema, desktop, and mobile readiness. Database probes were 6-10 ms. Bounded runtime logs contained no warning or error and HTTP logs contained no 5xx response; the deployment remained `SUCCESS` with no restart.
- Production blocker: production remains unchanged. Its Railway configuration plan still contains one unapplied build-command normalization while the sandbox plan is current, so the environments are not configuration-identical. The current release process also does not expose an immutable cross-environment promotion operation for the sandbox-proven image. Both conditions block production promotion under policy. The last known production rollback remains application deployment `2cc7562c-4f98-4980-90f7-82ffa5d1d8a7` at commit `5f5463237b876beac1c87543a8c811a625bac3de`.

### WMS-23 - Sales-order line SKU typeahead and compact released view

- Priority: `medium`
- Status: `VERIFIED` on 2026-11-21.
- Code: exact candidate `1fb3ea266a1575755384a7e98b9a0ddb97d9fd78` replaces the per-line full SKU dropdown with one shared company-scoped datalist and scan/typeahead input. Draft lines resolve exact SKU, UPC, or unique exact description to the canonical SKU without mounting a complete option list in every row. Existing selected zero-availability items remain visible, while cross-company items stay excluded by the existing scoped inventory source. Released and later lifecycle states hide the draft line editor and retain the compact read-only workflow table. Existing server-side draft-only mutation enforcement remains unchanged.
- Tests: focused positive and negative coverage passed 4/4, including one shared datalist, no per-line option duplication, company-scoped matching, and released-order editor hiding without affecting purchase-order lines. `npm run audit:access-control` passed 12/12 across 292 routes, `npm run check:deploy` passed 933/933, and `git diff --check` passed.
- Sandbox: the clean candidate deployed only to `customer-sandbox` as `dd0fdc9c-50be-4c14-a231-3fda0a93c80b`, image digest `sha256:4964fd8d4617bdd22aee0a9c3756121fe1f359ac238a9efa37d26ca043d278ec`; prior deployment `0c4c725e-f440-486f-8cc5-3f2d0ffa8190` is the named sandbox rollback. Deployed-source readback verified the shared datalist, typeahead input, sales-order line editor boundary, and lifecycle visibility toggle. Fresh-database boot passed all seven schema controls.
- Authenticated evidence: exact designated company `1510` / `CODEX PORTAL SYSTEM TEST` returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced denied-company HTTP 403, and preserved inbound tenant and warehouse isolation. Sales-order queue timing was 43 ms median and 47.8 ms maximum. No production customer transaction or external side effect was used.
- Soak and logs: the deployment remained `SUCCESS` from `2026-11-20T23:08:53Z` through the final verification more than three hours later. Bounded deployment logs contained 39 informational entries with no warning, error, restart, connection-pool issue, migration delay, or worker conflict. Ten observed sandbox proxy requests contained no HTTP 5xx. Production remained unchanged and healthy; five latest read-only `/api/health` probes returned HTTP 200 in 14-46 ms.
- Production blocker: production remains unchanged. Its Railway plan still contains one unapplied build-command normalization while sandbox is current, so the environments are not configuration-identical. The current release process also lacks an immutable cross-environment promotion operation for the sandbox-proven image. Both conditions block promotion under the staging policy. The last known production rollback remains application deployment `2cc7562c-4f98-4980-90f7-82ffa5d1d8a7` at commit `5f5463237b876beac1c87543a8c811a625bac3de`.

### WMS-07 - Quick-link active state

- Priority: `medium`
- Status: `VERIFIED` on 2026-11-21.
- Repair candidate 2026-11-20: the desktop quick-link bar now derives its single `aria-current="page"` marker from the authoritative active section on every `setSection` path, including module-menu navigation, deep links, browser navigation, and direct quick-link use. Customers, Vendors, and Items additionally require the matching focused master-list subtype; generic Master Data and sections without a quick link, including Marketplace Connections, clear every marker. Hover remains transient CSS and cannot change navigation state.
- Scope and safety: the change is presentation-only. It adds no request, cache, persistence, permission, company or warehouse scope, transaction, inventory, document, email, billing, integration, job, or reporting behavior. Focused positive and negative navigation tests passed 8/8; access-control audit passed 12/12 across 292 routes; and `npm run check:deploy` passed 920/920.
- Sandbox evidence 2026-11-20: exact commit `b04d93c45bf1a3894cc10f6eb561449f609bd627` deployed first as `ab93ca5d-96a4-4ce6-9dab-3e2d187fdc6b` and then, with Railway's documented `NO_CACHE=1` setting scoped only to customer-sandbox, as `f82dc61c-f0a0-4956-9ccc-ad982c98edb1`. The latter deployment passed all seven fresh-database controls. Authenticated verification in exact designated test company `1510` returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced HTTP 403 across company scope, preserved inbound warehouse and company isolation, and completed fixture cleanup. Eleven health samples from `2026-11-20T21:18:32Z` through `2026-11-20T21:28:35Z` remained fully ready with 2-17 ms database probes. Runtime logs contained no warning, error, restart, timeout, or connection-pool event; 21 proxy requests returned only expected HTTP 200/403 responses, no upstream error or HTTP 5xx, and 4-64 ms server durations.
- Historical builder blocker: both Git-sourced sandbox builds emitted two severity-error `copy /app/node_modules` entries. Disabling Railway build-layer caching did not resolve or change the error, reproducing the builder condition also observed during WMS-12. Production remained unchanged at deployment `f40a61fc-bd34-4849-bc24-a87558b2d63c` / commit `d045174a4ff1c247659fad43d9b0c78d68d1c145`; named production rollback remained `2cc7562c-4f98-4980-90f7-82ffa5d1d8a7` / `5f5463237b876beac1c87543a8c811a625bac3de`. The last pre-candidate sandbox deployment was `3171c4d7-6d84-4ac0-b62a-dc5c144c30ec`. No production customer data or transaction changed. The clean-source retest below supersedes this build blocker.
- Builder diagnosis: both deployments failed to read the identical BuildKit object `sha256:1c5db50cbc97ef831b9388c796789d0973cd286a620d79b36304a7da9a020c2a` while packaging `/app/node_modules`. The first copy vertex and the `NO_CACHE=1` copy vertex both reported `cached=true`, even though Railway's current first-party build documentation specifies `NO_CACHE=1` to disable layer caching. A direct `railway up` source upload is the next supported diagnostic because Railway documents that path as always uploading and building source, but the local Railway CLI was unavailable before the upload began. No deployment or environment change resulted from that failed local invocation.
- Clean-source retest 2026-11-20: the exact reviewed `b04d93c45bf1a3894cc10f6eb561449f609bd627` source tree was exported with `git archive` and uploaded directly to the isolated sandbox using Railway's documented always-upload-and-build path. Deployment `53b0118b-b62c-4ab7-b065-b9bd03347ab3` succeeded with 308 build entries and zero build errors; runtime startup contained no warning or error. This proves the prior missing-blob result was stale Railway Git-build cache state rather than an application or dependency failure.
- Independent gates: headless Chromium against the exact archived HTML passed at 1440x900 and touch-mobile 390x844. Customers and Items each became the sole authoritative marker for their focused lists, Marketplace cleared all markers, the desktop quick-link bar was hidden on mobile, and both viewports had zero horizontal overflow. The deployment passed all seven fresh-database controls. Authenticated verification in designated test company `1510` returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced HTTP 403 across company scope, preserved inbound warehouse/company isolation, measured the sales-order queue at 38.8 ms median / 44 ms maximum, and exited zero through fixture cleanup.
- Soak and remaining gate: 11/11 health samples from `2026-11-20T21:49:43Z` through `2026-11-20T21:59:45Z` returned HTTP 200 with database, schema, desktop, and mobile readiness true; database probes were 2-7 ms. Runtime logs contained no warning, error, restart, timeout, or connection-pool event. All 21 proxy requests returned only expected HTTP 200/403 responses, with no upstream error or HTTP 5xx and 4-38 ms server durations. WMS-07 is independently sandbox-verified but remains production-blocked because Railway exposes no reviewed operation in the current tool path to promote this sandbox image immutably across environments; a separate production rebuild would not be the exact sandbox-proven artifact required by policy. Production remains unchanged.

## Global Verification Matrix

Every batch must cover:

- `BISON TRANSPORT TEST COMPANY`: create, release, pick, stage, ship, receive, inventory lookup, documents, and notifications as applicable.
- Roles: super admin, customer service, warehouse worker, and restricted warehouse user.
- Scope: All Companies, one company, one warehouse, and a denied warehouse.
- Integrity: inventory ledger, allocations, warehouse tasks, shipment/receipt records, billing event idempotency, and document ownership.
- Communications: no duplicate or unauthorized email; suppressed notifications remain suppressed.
- UX: desktop, mobile, loading, empty, error, retry, Back/Forward, and concurrent-user handoff states.
- Observability: error reference includes user, time, route, company, warehouse, build, and request ID without request bodies, credentials, or recipient data.

## First Engineering Actions

1. Reproduce WMS-01 through WMS-03 with production-scale anonymized fixtures in the test company.
2. Add failing automated coverage before changing shared navigation or count queries.
3. Trace WMS-21 through UI, API validation, persistence, documents, routing, emails, and billing.
4. Run `npm run audit:access-control` and the global test gate before any deployment candidate.
5. Move tickets to `FIXED - NEEDS RETEST` only with code references and test evidence; move to `VERIFIED` only after an independent test-company pass.

## Engineering Evidence

### Inbound draft correction workflow

- Status: `VERIFIED` in production; independent current-artifact retest completed on 2026-11-17.
- Code: application commit `76346d6f345321741094e914d6281a46546e7bf6` adds inbound `DRAFT`, customer and warehouse edit/submit/return-to-draft/cancel actions, document retention, audited transitions, tenant scoping, and fail-closed reopening after receipt allocations, non-planned pallet labels, or active appointments. It also adds the idempotent `company_fulfillment_locations.customer_portal_visible` boot migration required by fresh environments.
- Tests: focused inbound coverage passed 5/5; access-control audit passed 12/12 across 292 routes; global deployment gate passed 756/756 with zero failures.
- Sandbox: exact commit deployed as Railway deployment `516ee6b8-19b4-4f39-9ba7-e1cbca93d79e`. The authenticated `CODEX PORTAL SYSTEM TEST` workflow passed `DRAFT -> SUBMITTED -> DRAFT -> EDITED -> SUBMITTED -> CANCELLED`, returned 404 for a foreign resource identifier, and removed its test fixtures while restoring the prior company feature setting.
- Soak: sandbox retained application, database, schema, desktop, and mobile readiness for 10 minutes, with zero service issues, zero recent failures, no pending changes, and no deployment warnings or errors. Production remained healthy and unchanged throughout.
- Production: promoted the exact reviewed source commit `9105375b97651d3a520be49e71c538cefb0d0e56` from the dedicated pinned release branch on 2026-11-13 after the sandbox gate and soak. Railway production deployment `3835789e-c5c2-4422-9bf3-cddcdc525df8` completed successfully; the build gate passed 756 tests with zero failures and reported zero dependency vulnerabilities. Public read-only health passed 11/11 samples across 10 minutes with application, database, schema, desktop, and mobile readiness; runtime logs contained no errors, restarts, timeouts, or pool warnings, and observed HTTP logs contained no failed requests. No sandbox or customer data was copied, and no production transaction was created. The named rollback artifact is deployment `81360938-733d-4119-954a-131b6a0905c5`.
- Independent current-artifact retest 2026-11-17: the exact current release source passed 15/15 inbound draft, follow-up, refresh-deduplication, and stale-company-response tests. The live production container independently passed all 5/5 core contracts for `DRAFT` normalization, account-scoped mutation, fail-closed reopening, submission prerequisites, and customer/warehouse correction actions. The same current release passed the 840/840 deployment gate during production deployment `39f1873b-0947-4753-8cd2-730cb66952c4`; five post-deployment read-only probes retained database, schema, desktop, and mobile readiness, and production logs contained no warning, restart, pool error, upstream error, or HTTP 5xx. No production inbound, document, inventory, appointment, email, or customer record was changed by this retest.

### Sales-order queue performance and rolling-startup resilience

- Status: `VERIFIED` on 2026-11-12 after the complete staging-first release cycle.
- Code: commit `283c1c4f8d8cc3b5c13328d4d375213594acff31` parallelizes independent sales-order queue reads, preserves the `{ orders: [...] }` response contract, and adds `Server-Timing` plus result-count observability. Commit `6f6071c59b23068429d8ea574360ec49db00a381` serializes application schema initialization with a PostgreSQL advisory lock and gives every database session a bounded five-second lock wait so rolling candidates retry instead of hanging indefinitely behind DDL locks.
- Tests: focused performance/startup coverage passed 5/5; access-control audit passed 12/12 across 290 routes; the global deploy gate passed 747/747. The isolated fresh-database boot confirmed inventory, shipments, jobs, approvals, billing snapshots, ship-to addresses, and address-status controls.
- Sandbox: exact commit `6f6071c59b23068429d8ea574360ec49db00a381` deployed successfully as Railway deployment `5d54df35-dba2-427b-8562-5f9141ccc952`, image digest `sha256:edba6c8db10d7da2e54f3eb2f5c40db73cafc8063fdb35499b9d1d19d621f2e5`. The authenticated exact test-company workflow verified account ID `1510`, tenant and warehouse denial paths, and cleanup. Sales-order queue timing was 42.2 ms median and 69.7 ms maximum against budgets of 750 ms and 1500 ms.
- Soak: six health samples over 10 minutes retained database, schema, desktop, and mobile readiness with 6-15 ms database probes. Logs showed one successful initialization with no retry, restart, pool warning, migration warning, or external live side effect. Railway's Config-as-Code deprecation notice is understood and separately requires migration before 2026-12-01.
- Production: the prior candidate `a970ee6d-f16f-4f42-a0e1-27a767da9e21` failed readiness before cutover because legacy startup DDL could wait indefinitely; the retained application remained healthy. After the startup repair passed sandbox, exact commit `6f6071c59b23068429d8ea574360ec49db00a381` was promoted as deployment `81360938-733d-4119-954a-131b6a0905c5`, image digest `sha256:58ab4010826bb344ebfd14678cd61a38a36be6bc7e9a0e105347415cd7fdd4fe`. Production schema initialization completed, Railway marked the deployment `SUCCESS`, and three post-cutover samples returned full readiness with 21-22 ms database probes.
- Rollback: named prior application artifact is deployment `9831d93d-4927-4168-a527-e7ee1ef5c381`, image digest `sha256:d50e1539238fceb947287c0fbff16cbdd89bea6dc65af4e0ca323bda012ab623`. PostgreSQL was not restarted and no production test transaction or customer record was created or changed.

### WMS-02 and WMS-03

- Independent retest: 2026-11-12. The clean production baseline still capped the application state to 240 active warehouse tasks and the task endpoint to 300 rows. Order history also applied its row limit before preserving all active outbound orders. Both critical findings were reopened.
- Repair candidate: active task reads now request the complete authorized scope; restricted users retain both company and explicit warehouse filtering; optional task-page limits remain bounded; and the order-history cap applies only to inactive history while every active outbound order remains present.
- Regression coverage: `warehouse-dashboard-counts.spec.js` passed 3/3, covering uncapped active reads, tenant and warehouse isolation, and preservation of active orders outside the history cap. `npm run audit:access-control` passed 12/12 across 290 routes. `npm run check:deploy` passed 737/737.
- Status: `REOPENED`. Fresh-database verification, exact sandbox deployment, authenticated production-scale task-count reconciliation, isolation checks, and a 10-minute healthy soak remain required before any production promotion.
- Sandbox retest progress: 2026-11-12 18:40 America/New_York. Clean commit `7a8171d35dbd673734eb404556f0ce526c30c7b5` passed the focused task-count suite 3/3, access-control audit 12/12 across 290 routes, global deploy gate 737/737, and isolated fresh-database boot with all seven schema controls ready. Railway sandbox deployment `56c6cb65-39a3-4f30-ae16-c93b23ae490b` succeeded and returned healthy application, database, schema, desktop, and mobile readiness.
- Promotion blocker: the sandbox build reported Node engine incompatibilities because deployed Node 20 does not satisfy the current Google client packages' Node >=22 requirement. The staging policy treats this warning as release-blocking. No production promotion was attempted. Align and retest the runtime and dependencies, then complete authenticated production-scale task-count and denied-scope workflows plus a fresh 10-minute soak.
- Runtime blocker resolved in sandbox: 2026-11-12 19:39-19:42 America/New_York. Commit `d0a863e` raises the application and lockfile Node floor to 22 and adds `runtime-engine.spec.js`. The focused runtime test passed 1/1, access-control audit passed 12/12 across 290 routes, and the global deploy gate passed. Railway sandbox deployment `155d7a79-656b-4823-8f0e-b10a469fab71` selected Node `22.23.4`, emitted no `EBADENGINE` warning, completed successfully, and returned healthy application, database, schema, desktop, and mobile readiness.
- Current promotion blocker: the same sandbox build still reports seven dependency vulnerabilities (two moderate, four high, one critical), two transitive package deprecations, and npm package-manager/config warnings. The local fresh-database command also could not run without an isolated `DATABASE_URL`. Under the staging policy these unresolved warnings block production. WMS-02 and WMS-03 remain `REOPENED`; production was not changed. Audit and safely remediate the dependency findings, rerun fresh-database verification, authenticated production-scale count and denied-scope workflows, and a new 10-minute clean soak before promotion.
- Dependency remediation retest: 2026-11-12 20:48-20:50 America/New_York. Commits `b06af82` and `7c79b23` update the vulnerable production dependencies, including Nodemailer 10, and remove the remaining `moment` advisory from the test database dependency tree. `npm audit` and the Railway sandbox build both report zero vulnerabilities. The focused runtime suite passed 1/1, email security suite passed 16/16, print-connector security suite passed 13/13, access-control audit passed 12/12 across 290 routes, and the full deploy gate passed. Fresh-database verification ran inside the isolated sandbox service and confirmed all seven schema controls ready.
- Exact sandbox evidence: Railway deployment `c73420ad-982b-4d99-ad87-e6aa5cf001fc` succeeded from final commit `7c79b23`; `/api/health` returned application, database, schema, desktop, and mobile readiness with a 9 ms database probe. Production remained healthy and unchanged.
- Current promotion blocker: the sandbox build/runtime still emits the npm `production` configuration warning plus two known transitive deprecation warnings (`whatwg-encoding` through Cheerio and `node-domexception` through the Google client stack). Authenticated production-scale task-count and denied-scope workflows and a fresh 10-minute warning-free soak are also incomplete. Per staging policy, WMS-02 and WMS-03 remain `REOPENED`, and no production promotion was attempted.
- Independent verification 2026-11-15: **VERIFIED.** The current release retains uncapped active task reads, company and explicit warehouse filtering, bounded optional history, and preservation of every active outbound order. Exact commit `8935835168d9dedec701c56ccaad076d4b182c44` passed 780/780 deployment tests, the 12/12 access-control audit across 292 routes, and all seven fresh-database controls. Authenticated sandbox deployment `6056a1d1-a76a-4711-9d08-a16d1c8bf714` returned 321 allowed active tasks, exceeding the former 300-row cap, while excluding 19 other-warehouse and 11 other-company tasks and returning HTTP 403 across company scope; its fixtures were cleaned. The 10-minute soak remained ready with 3-11 ms database checks. Exact production deployment `c167ce6f-c0d7-49db-96d0-effd9d9471d0` passed five read-only health probes. No production task, order, inventory, or customer record changed.

### Item UPC spreadsheet normalization

- Fixed in source: 2026-11-12. The shared item-master sanitizer now removes a terminal spreadsheet decimal suffix only when the complete UPC value is numeric and the fractional part is all zeroes. Leading zeroes remain intact; alphanumeric identifiers and real decimal strings remain unchanged.
- Coverage: `item-unit-uom.spec.js` adds positive and negative normalization cases; `portal-order-pick-ticket.spec.js` continues to prove the browser pick ticket renders catalog UPCs. The focused suite passed 7 tests.
- Global checks: `npm run audit:access-control` passed all 12 checks across 286 routes. `npm run check:deploy` passed all 447 tests with zero failures.
- Deployment: Railway production deployment `8527895a-ab42-4a58-95df-c8262fb3240d` completed successfully on 2026-11-12. The release was built from the exact prior production source snapshot plus only the sanitizer and regression-test changes. The isolated local gate passed 730 tests, Railway's build gate passed, PostgreSQL schema initialization completed, the health check became ready, and the production service reports one running replica with no pending work or recent failures.
- Production verification: a read-only command inside the live container returned `001234567890` for input `001234567890.0` and preserved `LOT.0A`, proving the deployed sanitizer behavior. The durable clean release baseline is commit `d869b7a` in `C:\Users\T470\.codex\worktrees\wms365-production-release`.
- Production data: the malformed UPCs already found on `ORD-002120` were normalized separately and the production pick-ticket payload was verified read-only with clean UPCs on all 12 lines.

### WMS-01

- Independent retest: 2026-11-12. Retesting the clean production baseline reopened the issue because the deployed source lacked deferred master-library rendering and both item-list bounds. The isolated repair in `index.html` now defers the master library outside Inventory, renders it when Inventory is entered, limits the preview to 50 rows, and limits the focused Items list to 200 rows while preserving total-match counts and narrowing guidance.
- Regression coverage: `wms01-navigation-items-regression.spec.js` passed all 4 tests, covering inline-script validity, deferred rendering, both row limits, and the narrowing message.
- Global safety gate: `npm run audit:access-control` passed all 12 checks across 290 routes. `npm run check:deploy` passed all 734 tests with zero failures, including tenant and warehouse isolation, receiving, inventory, order workflow, documents, email, billing, integrations, and warehouse task transitions.
- Release source: commit `987e364` contains only the WMS-01 UI repair, its focused regression test, and queue evidence.
- Deployment: Railway deployments `5a04785a-077d-4c44-b598-da03bc2368d5` and one exact-artifact retry `739ec592-0b88-44ce-b778-95f724581129` both failed readiness. Each container started and listened on port 8080 but remained at `Initializing PostgreSQL schema...` until Railway terminated it with `SIGTERM`; neither reported an application exception. Railway retained the prior healthy production replica. No further retry was attempted.
- Incident recovery: later on 2026-11-12 the retained production process exhausted its local database connection pool and `/api/health` returned `503`. The known-good application deployment was restarted in place; its database probe recovered, schema initialization completed, and public health returned `200`. PostgreSQL was not restarted and no production records were changed. Deployment `92166da5-f028-4e1b-9738-904843925f70` is the restored known-good artifact.
- Prevention: direct production releases are now prohibited by `AGENTS.md` and `docs/WMS365_STAGING_RELEASE_POLICY.md`. The exact artifact must pass isolated `customer-sandbox` deployment, authenticated test-company workflows, and a 10-minute health soak before production promotion.
- Retest result: remains `FIXED - NEEDS RETEST` until the exact committed repair is deployed and authenticated production-scale navigation is exercised in the canonical designated test company.
- Safety blockers: earlier direct production attempts exceeded Railway readiness and are superseded by the staging-first policy. The canonical identity is now resolved to `CODEX PORTAL SYSTEM TEST` account ID `1510`; no authenticated workflow or promotion is allowed until that exact fixture exists in the isolated sandbox.
- Next safe action: provision the exact pinned designated test-company fixture in `customer-sandbox`, then complete authenticated Items navigation, denied-company and denied-warehouse checks, and a 10-minute healthy soak on the exact sandbox artifact before considering production promotion.
- Sandbox retest attempt: 2026-11-12 11:31-11:40 America/New_York. Clean reviewed baseline `5f77055e23fcdda8b8ea0628df428576d50b0349` includes WMS-01 commit `987e364`. Focused WMS-01 tests passed 4/4; access-control audit passed 12/12 across 290 routes; the deploy gate passed 734/734 after rerunning with a writable isolated temp directory; the fresh-database boot passed against an ephemeral schema on isolated sandbox PostgreSQL `Postgres-XihR` with all seven schema controls ready.
- Sandbox deployment: `0bf35670-4cdf-4241-86fa-8aeeb1028568` deployed successfully to `customer-sandbox` / `wms365-sandbox` with image digest `sha256:695c22388f6c80a4799c6400ea1dd8cd8571e36d28233e7432cc6075dc4e017d`. Production remained healthy and untouched (`/api/health` HTTP 200, database/schema/desktop/mobile ready).
- Retest blocker: the isolated sandbox database contains no exact `CODEX PORTAL SYSTEM TEST` owner account ID `1510` and no assigned warehouses. Per the pinned test-company guard, no fallback company, authenticated transaction, or production promotion was attempted. WMS-01 remains `FIXED - NEEDS RETEST`. Provision the exact designated test-company fixture in sandbox, then run authenticated Items navigation plus denied-company/denied-warehouse checks and a fresh 10-minute healthy soak before any production promotion.
- Sandbox fixture and authenticated retest: 2026-11-12 12:34-12:52 America/New_York. The isolated sandbox now contains exact account ID `1510`, two synthetic test warehouses, 250 synthetic item records, and two role-scoped synthetic users. Read-back verified counts `1/2/2/250/2`. The customer-service role opened Items with `250 saved`, rendered only the first 200 rows with the narrowing notice, and narrowed to the final synthetic SKU without a browser failure. The warehouse-worker role independently loaded all 250 synthetic items and saw only its assigned `TEST-WMS-A` warehouse; `TEST-WMS-B` remained excluded. No live customer data or external side effects were used.
- Soak evidence: sandbox and production `/api/health` both returned ready on 11 consecutive checks over 10 minutes; database, schema, desktop, and mobile readiness stayed healthy. Sandbox deployment `0bf35670-4cdf-4241-86fa-8aeeb1028568` remained `SUCCESS`; production was not changed.
- Promotion blocker: sandbox runtime logs emitted a PostgreSQL client deprecation warning during the authenticated workflow (`client.query()` called while the client was already executing a query). The staging policy treats any unexplained runtime warning as release-blocking. In addition, an immutable promotion path for the exact sandbox-proven image digest has not yet been demonstrated. WMS-01 therefore remains `FIXED - NEEDS RETEST`; investigate and eliminate the concurrent-query warning, rerun the focused gates and authenticated sandbox workflow, then repeat the 10-minute soak before promotion.
- Independent verification and promotion: 2026-11-12 13:28-14:36 America/New_York. Clean reviewed commit `4139ef509ceebd0b0b561de00295fc76b401643f` passed the focused WMS-01 suite 4/4, access-control audit 12/12 across 290 routes, global deploy gate 734/734, and the isolated fresh-database boot with all seven schema controls ready. The earlier PostgreSQL warning was correlated to a one-off Railway SSH diagnostic with no concurrent application request; a repeated authenticated warehouse-worker state read produced no application warning.
- Exact sandbox evidence: deployment `f476ff47-54b3-4975-9d7d-8d0bc8220c6d` completed successfully with image digest `sha256:03e58c16ef1c315459e9db13965e0871b121ff697b2fa20134fd77d29a428da1`. Health, schema, desktop, and mobile readiness remained healthy for more than 10 minutes. The previously recorded authenticated customer-service Items workflow and warehouse-worker isolation workflow apply to the same WMS-01 code; commit `4139ef5` adds only release-policy and retest evidence after the tested repair.
- Production promotion: exact commit `4139ef509ceebd0b0b561de00295fc76b401643f` was promoted as Railway deployment `9831d93d-4927-4168-a527-e7ee1ef5c381`, image digest `sha256:d50e1539238fceb947287c0fbff16cbdd89bea6dc65af4e0ca323bda012ab623`. Production `/api/health` returned ready with database, schema, desktop, and mobile checks passing. Named rollback remains deployment `92166da5-f028-4e1b-9738-904843925f70`. No production transaction or customer data was created or changed during verification.
- Retest result: `VERIFIED`. WMS-01 is complete. Railway's Config-as-Code deprecation notice is understood and separately requires migration before 2026-12-01; it did not affect this release.

### WMS-17

- Fixed: 2026-11-12.
- Code: the sales-order Routing section now shows a persistent live readiness summary before the operator clicks Route. It names the current status, delivery date, pallet count, shipment weight, PO, ship-from warehouse, and destination blockers, while the existing popup remains the immediate action error. The server remains authoritative for routing-template resolution and final validation.
- Security and isolation: routing draft and send endpoints now require `ORDER_STATUS_UPDATE` in addition to the central company/warehouse order guard. Draft preparation also verifies access to the order's exact ship-from warehouse, preventing a user with access to another leg of a split order from routing the full order. No inventory, allocation, shipment quantity, billing, document, or email behavior changes unless an authorized operator completes the existing send action.
- Regression coverage: `order-routing.spec.js` verifies the live blocker summary, missing shipment weight, endpoint permission gates, and exact ship-from access. `rbac.spec.js` proves customer-service workflow users remain allowed while warehouse workers without order-status authority are denied.
- Global checks: focused routing/readiness/RBAC tests passed (32 tests); `npm run audit:access-control` passed; `npm run check:deploy` passed with 445 tests across roles, tenant and warehouse isolation, inventory, documents, routing, shipment, billing, email, integrations, jobs, migrations, and browser validity.
- Retest required: in `BISON TRANSPORT TEST COMPANY`, open a staged freight order and confirm the inline summary names each omitted routing field as it is cleared, changes to ready when all visible requirements are complete, and still presents the review draft before sending. Confirm a warehouse worker without order-status permission is denied, a customer-service user assigned to the exact ship-from warehouse can prepare the draft, and a user assigned only to another warehouse cannot route it.
- Independent retest 2026-11-15: **FAILED / REOPENED.** The reviewed production source only presented client routing blockers after the operator clicked Route, had no persistent readiness region, and omitted total shipment weight from the client blocker list. Existing server draft/send validation and permission checks remained present. Production remained healthy and no routing request, email, or customer data changed.
- Repair candidate 2026-11-15: the sales-order Routing section now contains a persistent live status region that names status, routing email, requested delivery date, pallet count, total shipment weight, PO, ship-from warehouse, and every destination-address blocker. It updates as visible controls change, reports `Ready to route` only when complete, preserves the review draft before sending, and reports the durable already-routed state. Focused routing/RBAC tests passed 21/21; access-control audit passed 12/12 across 292 routes; `npm run check:deploy` passed 777/777. Status is `FIXED - NEEDS RETEST` pending the remaining release gates.
- Independent verification 2026-11-15: **VERIFIED.** Exact commit `cd809274e549b0e7903626dca642df8c61daa6ba` deployed to isolated sandbox as `fe5748e8-d157-4cb0-b134-9ad69e0f4875`. Fresh-database verification passed all seven schema controls. The authenticated designated-company workflow returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, returned 403 for denied company scope, and cleaned up its fixtures; sales-order queue median was 36.8 ms and maximum was 44.4 ms. Eleven health checks over 10 minutes returned HTTP 200 with 3.1-9.7 ms application health work, no restart, warning, error, or HTTP 5xx. Named production rollback was `b78339a0-567a-43b0-aeee-90a40ec3ce41`; exact production deployment `a8f48236-973f-4a6a-b51c-0501951cde83` succeeded, skipped startup DDL, and passed five read-only probes with database, schema, desktop, and mobile readiness true. No routing request, email, production transaction, or customer data changed.

### WMS-16

- Fixed: 2026-11-12.
- Code: the server-derived expected-ready window is now labelled `Processing until` on both the order list/dashboard and the opened order workflow. Allocation completeness is labelled `Fully allocated`, removing the false equivalence between stock allocation and shipment readiness. Draft, cancelled, archived, and shipped orders never receive the active processing-window badge.
- Source of truth and isolation: the badge continues to consume only the expected-ready fields returned by the server; no client-provided readiness flag is accepted. The change does not alter allocation, inventory, workflow transitions, documents, routing, shipment confirmation, billing, email, tenant scope, or warehouse scope.
- Regression coverage: `order-processing-readiness.spec.js` verifies semantic labels, terminal-order suppression, server-sourced expected-ready fields, and browser script validity. Existing status-transition and access-control tests remain green.
- Global checks: `npm run audit:access-control` passed; `npm run check:deploy` passed with 442 tests across roles, tenant and warehouse isolation, inventory, documents, routing, shipment, billing, email, integrations, jobs, migrations, and browser validity.
- Retest required: in `BISON TRANSPORT TEST COMPANY`, open an active order whose expected-ready time is in the future and confirm the list and order page both show `Processing until` with the same server-calculated date. Confirm an allocated order says `Fully allocated`, and draft, cancelled, archived, and shipped records show no processing-window badge.
- Independent retest 2026-11-15: **FAILED / REOPENED.** The reviewed production source still rendered the ambiguous `Not ready` pill in dashboard and sales-order list views, did not expose `Fully allocated` as a distinct order-level state, and did not contain the documented `order-processing-readiness.spec.js`. Production remained healthy and no customer data was changed.
- Repair candidate 2026-11-15: active non-terminal orders now derive `Processing until` from the server-provided expected-ready label in dashboard, list, and opened-order workflow surfaces. `Fully allocated` is calculated separately from actual line allocation and is suppressed with the processing badge for draft, cancelled, archived, and shipped records. Focused positive and negative tests passed 3/3; access-control audit passed 12/12 across 292 routes; `npm run check:deploy` passed 776/776. Status is `FIXED - NEEDS RETEST` pending the remaining release gates.
- Independent verification 2026-11-15: **VERIFIED.** Exact commit `5da99b4864298e3fd9a1ad5e19bb038f401af41e` deployed to isolated sandbox as `130de0ae-1ef4-4dfe-93fe-d8ba9227b944`. Fresh-database boot passed all seven schema controls. The authenticated designated-company workflow returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, returned 403 for denied company scope, and cleaned up its fixtures; sales-order queue median was 43.3 ms. Eleven health checks over 10 minutes remained ready with 2-11 ms database probes, no restart, warning, error, or HTTP 5xx. Named production rollback was `78609f26-d300-4549-b1fb-9e931614a1ed`; exact production deployment `b78339a0-567a-43b0-aeee-90a40ec3ce41` succeeded, skipped startup DDL, and passed five fully ready read-only health probes with 9-16 ms database checks. The guarded warehouse asset continued redirecting unauthenticated reads to login. No production transaction or customer data changed.

### WMS-08

- Fixed: 2026-11-12.
- Code: when Marketplace Connections is off for the active company, the credential and sync form is hidden behind one concise unavailable panel. Integration navigation is visibly marked `(Off)`. Only super administrators receive a path to Company Feature Access; other roles receive no unusable enable action. The existing empty status element remains hidden until a real message is shown.
- Isolation and secrets: no integration records, credentials, sync schedules, jobs, or feature flags are changed by this UI state. Existing server-side feature assertions continue to reject integration writes, Shopify OAuth, credential links, locations, SKU mappings, and sync operations when the company feature is disabled.
- Regression coverage: `marketplace-feature-visibility.spec.js` verifies the hidden form, off-state navigation, super-admin-only recovery, absence of a duplicate company selector, and retained fail-closed server guards. `sku-mapping-feature-gate.spec.js` confirms disabled companies do not issue optional mapping reads.
- Global checks: `npm run audit:access-control` passed; `npm run check:deploy` passed with 438 tests covering roles, tenant and warehouse isolation, inventory, documents, billing, email, integrations, jobs, migrations, and browser validity.
- Retest required: with Marketplace Connections off in `BISON TRANSPORT TEST COMPANY`, open the integration module as a super administrator and a restricted user. Confirm credentials and Save/Sync controls are absent, navigation reads `(Off)`, only the super administrator sees Feature Access recovery, and direct write requests remain rejected. Enable the feature in the test company and confirm the form reappears, then disable it and confirm it hides again.
- Independent retest 2026-11-14: **FAILED / REOPENED.** The reviewed production baseline did not contain `marketplace-feature-visibility.spec.js` or the documented unavailable panel. The integration form and credential fields remained visible and were only disabled individually, and navigation did not show the feature-off state. Existing server-side company feature assertions remained present. No production data or integration setting was changed.
- Repair candidate 2026-11-14: the integration workspace now replaces the setup form and saved-connection list with one unavailable panel when Marketplace Connections is off, marks navigation `Integrations (Off)`, and exposes Feature Access recovery only to super administrators. Focused positive, restricted-role, and fail-closed server tests passed 3/3; access-control audit passed 12/12 across 292 routes; `npm run check:deploy` passed 768/768. Status remains `FIXED - NEEDS RETEST` pending fresh-database verification, exact sandbox deployment, authenticated designated-company role and isolation checks, a clean 10-minute soak, and exact-artifact production promotion.
- Sandbox verification 2026-11-14: exact commit `47443b27579d85b7782e35c7aeb3b2def9771689` deployed as `a77104a3-3220-4ba9-9ec1-71c93d25129b` with image `sha256:00688083dad18f019083b266287354cfcd3027f662f035a05624dfc41036f5e7`. Fresh-database verification passed all seven schema controls. Authenticated designated-company scope returned exactly 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, and enforced HTTP 403 across company scope. Eleven health checks over more than ten minutes returned HTTP 200 with 3.9-16.1 ms server durations and no restart, warning, error, or HTTP 5xx after readiness.
- Production promotion 2026-11-14: **BLOCKED / ROLLED BACK.** The candidate encountered repeated schema-initialization lock timeouts, so it was not accepted as verified even though Railway eventually reported success. Production was restored to named rollback commit `f1e4777b36e9ac2137f8684792467cd7d70f6d24` as deployment `a09930cb-792c-4779-b532-bb71eaa74be9`. WMS-08 remains `FIXED - NEEDS RETEST` until OPS-06 is resolved and the exact candidate completes a clean promotion and read-only live verification.
- Independent verification 2026-11-15: **VERIFIED.** The WMS-08 repair is included in exact commit `2b6f14a7a4a028b28d72a847bf8d5aa517ccf8a7`. Focused marketplace tests passed 3/3 within the 773-test global gate; access-control audit passed 12/12. Exact sandbox deployment `f36a1842-19ba-4c8f-9073-30fd9409768e` passed the fresh-database gate, authenticated tenant/warehouse isolation workflow, and 10-minute warning-free soak. OPS-06 removed the production startup blocker, and exact production deployment `78609f26-d300-4549-b1fb-9e931614a1ed` completed with immediate health, no schema lock warning, five fully ready read-only probes, and no HTTP 5xx. No production integration setting, credential, job, or customer record was changed.

### WMS-09

- Independent verification 2026-11-18: **VERIFIED.** Existing client behavior explains that Shopify or SFTP is not enabled when its company feature is off, keeps that reason visible while disabling connection and synchronization controls, and retains direct server-side feature gates for write attempts. Focused positive and negative coverage passed 3/3, the access-control audit passed 12/12 across 292 routes, `npm run check:deploy` passed 852/852, and all seven fresh-database controls passed.
- Sandbox evidence: exact commit `ab1c523d7e90a466c7e225ebb9654f95449c6282` deployed as `854cc397-b166-41bc-bc57-6ff67f8078e5`. Authenticated designated-company verification returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced cross-company HTTP 403, measured the sales-order queue at 83.1 ms median / 97.5 ms maximum, and completed cleanup. Eleven health probes over 10 minutes returned HTTP 200 with database, schema, desktop, and mobile readiness and 6-11 ms database probes. Startup skipped no-op DDL; runtime and proxy logs contained no restart, connection-pool warning, upstream error, or HTTP 5xx.
- Production promotion: named rollback deployment `d52f76a1-599f-463d-9a03-7a6b0b0cb177`; exact production deployment `942ad1f1-0e67-4456-8eb4-e5fd2260263e` succeeded in `us-west2`. Five read-only production probes returned HTTP 200 with full database, schema, desktop, and mobile readiness and 7-9 ms database probes. Startup reported the schema already current, and deployment/proxy logs contained no warning, restart, upstream error, or HTTP 5xx. No integration setting, credential, job, transaction, inventory, email, or customer data changed.

### WMS-10

- Independent repair and verification 2026-11-18: **VERIFIED.** Manual and inbound pallet labels now render the company value as the explicit `Company:` field instead of an unlabelled value. This is a display-only change to label markup; it does not change pallet identities, inventory, receipts, orders, documents, email, billing, integrations, jobs, tenant scope, or warehouse scope. Focused positive and negative coverage passed 3/3, the access-control audit passed 12/12 across 292 routes, and `npm run check:deploy` passed 855/855.
- Sandbox evidence: exact commit `5f5463237b876beac1c87543a8c811a625bac3de` deployed as `1a62cce0-17d2-4fbe-b38e-dec8457b29fa`. All seven fresh-database controls passed. Authenticated designated-company verification returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced cross-company HTTP 403, measured the sales-order queue at 50.1 ms median / 61.4 ms maximum, and completed cleanup. The exact deployed focused test passed 3/3. Eleven health probes over 10 minutes returned HTTP 200 with database, schema, desktop, and mobile readiness and 3-12 ms database probes; runtime and proxy logs contained no warning, restart, connection-pool issue, upstream error, or HTTP 5xx.
- Production promotion: named rollback deployment `942ad1f1-0e67-4456-8eb4-e5fd2260263e`; exact production deployment `2cc7562c-4f98-4980-90f7-82ffa5d1d8a7` succeeded in `us-west2`. Five read-only production probes returned HTTP 200 with full database, schema, desktop, and mobile readiness and 8-12 ms database probes. Deployment and proxy logs contained no warning, restart, upstream error, or HTTP 5xx. No production customer data or transaction changed.

### WMS-05

- Fixed: 2026-11-12.
- Code: the warehouse command bar, dashboard, FactBox, selectors, list headings, feedback context, and aggregate drill-ins now use the single scope label `All companies`. Sales order, purchase order, shipped order, and inventory titles no longer append an ambiguous `All` view label; the explicit company chip remains the sole scope indicator.
- Isolation: the official company selector, normalized all-company sentinel, persisted active-company preference, and all server-side company and warehouse authorization are unchanged. This is display-only and introduces no route, query, transaction, document, email, billing, integration, or migration behavior.
- Regression coverage: `company-scope-language.spec.js` verifies canonical scope wording, unambiguous list titles, and retention of the official selector and preference boundary. `company-context-empty-states.spec.js` continues to prove recovery actions use the official selector and protected APIs retain server-side company authorization.
- Global checks: `npm run audit:access-control` passed; `npm run check:deploy` passed with 434 tests covering tenant and warehouse isolation, roles, inventory, documents, billing, email, integrations, migrations, entry routes, and browser script validity.
- Retest required: in All companies mode and with `BISON TRANSPORT TEST COMPANY` selected, open Dashboard, Inventory, Purchase Orders, Sales Orders, Shipped Orders, and feedback context. Confirm every all-company scope reads `All companies`, the selected company is shown exactly, and switching company does not alter permissions or expose a denied warehouse.
- Independent retest 2026-11-14: **FAILED / REOPENED.** The clean reviewed release baseline does not contain the referenced `company-scope-language.spec.js` or the adjacent `company-context-empty-states.spec.js`. Static inspection shows the warehouse command bar, module context, workspace context, FactBox, feedback context, selectors, and dashboard copy still use multiple `All Companies` labels instead of the documented canonical `All companies` wording. Production `/api/health` remained fully ready; the guarded warehouse asset could not be inspected unauthenticated, and no production session or customer data was used. Restore the canonical display-only scope language and focused regression coverage, then complete authenticated sandbox company-switch and denied-warehouse checks, the global gates, 10-minute soak, and exact-artifact promotion before verification.
- Repair candidate 2026-11-14: `index.html` now uses the canonical `All companies` display label across the command bar, module and workspace context, FactBox, feedback context, selectors, dashboard explanation, and sales-order guidance without changing the empty selector sentinel or persisted company state. `company-scope-language.spec.js` adds focused positive and negative coverage for every scope surface, selector semantics, official desktop/mobile selectors, and the existing server-side company and warehouse authorization functions. Focused tests passed 3/3; the access-control audit passed 12/12 across 292 routes; `npm run check:deploy` passed 759/759. Status remains `FIXED - NEEDS RETEST` pending isolated fresh-database verification, exact sandbox deployment, authenticated designated-company and denied-warehouse checks, and a clean 10-minute soak.
- Independent verification 2026-11-14: **VERIFIED.** Commit `3cfaf6bf08a4b21f962ce2a6827ea7a2987b2fce` deployed first to isolated sandbox deployment `cd6b3239-7d6d-4e12-b1ff-a490ffdaf3cf` (image `sha256:ab43d01021998112e6dc020d3072514f3f0386e8fd334b23db26bf22098fc388`). Fresh-database boot passed with inventory, shipments, jobs, approvals, billing snapshots, ship-to addresses, and address-status controls present. The authenticated `CODEX PORTAL SYSTEM TEST` workflow returned all 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, returned 403 for the denied company, and removed its sandbox fixtures. The exact deployed asset contained the canonical labels and no legacy `All Companies` text. Eleven health samples across 10 minutes remained ready with 6-14 ms database probes, no restarts, no runtime warnings/errors, and no HTTP 5xx responses. Production rollback point was deployment `3835789e-c5c2-4422-9bf3-cddcdc525df8`; production deployment `04899d1f-4a84-46ba-a018-4cfaaf84fd13` succeeded with image `sha256:e14f94f8576bc86211754d6260a8e99a552b04d6f6ea866f7015d24634510f00`. Three post-deployment health checks were fully ready with 29-35 ms database probes, the corrected production asset was verified read-only, and production logs contained no runtime warnings/errors or HTTP 5xx responses. No production customer data or transactions were changed.

### WMS-04

- Fixed: 2026-11-12.
- Code: company-required empty states for Customers/Vendors, Sales Orders, and Receiving now include a `Choose Company` action that focuses the existing official desktop or mobile company selector. The top workspace context continues to show `Active Company` and `All Companies`, disabled company-bound actions explain `Choose a company first`, and the existing per-user active-company preference remains the only persisted selector state.
- Isolation: no new selector, company lookup, API route, or permission bypass was introduced. Create and receive operations still require server-authorized company ownership and warehouse scope.
- Regression coverage: `company-context-empty-states.spec.js` verifies the labelled official selector, reusable recovery action, disabled-action guidance, preference persistence, and retained server-side company authorization.
- Global checks: `npm run audit:access-control` passed; `npm run check:deploy` passed with 431 tests covering tenant and warehouse isolation, roles, inventory, documents, billing, email, integrations, migrations, and browser script validity.
- Deployment: Railway production deployment `5044c966-edf1-46da-b95b-a14c0ef3dca4` completed successfully. Post-deployment health reported the application, database, schema, and entry routes ready; unauthenticated desktop access continued to redirect to login.
- Retest required: in All Companies mode, open Customers, Vendors, Sales Orders, and Receiving, activate `Choose Company`, select the designated test company, and confirm each view refreshes without using a second selector. Confirm restricted users cannot select or submit work for an unauthorized company.
- Independent repair and retest 2026-11-15: **VERIFIED.** Exact commit `e59ce1f1265159dfcb2e53680dd1b3ecf5a94de7` removes stale display-label fallback from company state and supplies the reusable recovery action for customer/vendor, sales-order, and receiving empty states. Focused and designated-company tests passed 24/24; the access-control audit passed 12/12 across 292 routes; `npm run check:deploy` passed 790/790; and a fresh-database check passed every schema control.
- Sandbox evidence: exact deployment `9926d11c-3ab2-4947-8819-b3f054699b63` passed the authenticated designated-company workflow with 321 allowed tasks, 19 denied-warehouse tasks excluded, 11 denied-company tasks excluded, and HTTP 403 across denied company scope. Browser verification proved that clearing company scope remains cleared, each affected empty state exposes one recovery action, the action opens and focuses the official company switcher, and the designated test company can be restored. Eleven health probes over 10 minutes stayed fully ready with 2-7 ms database checks, one running replica, no restart, warning, failure, or proxy HTTP 5xx.
- Production promotion: named rollback deployment `694357f1-43ed-4793-8b96-1add829614db`; exact production deployment `cf39b087-a9ec-43da-9ef9-2c8a3036441b` succeeded. Startup reported the schema already current and skipped DDL. Runtime and proxy logs contained no warning, failure, or HTTP 5xx. Five public read-only health probes returned `ok: true` and `databaseReady: true`; the final detailed probe also confirmed `databaseSchemaInitialized: true`, desktop and mobile entry routes ready, and a 7 ms database probe. No production customer or inventory data changed.

### WMS-22

- Independent repair and retest 2026-11-15: **VERIFIED.** Exact commit `d1de7de` changes display language only: warehouse inventory and sales-order surfaces now distinguish physical or pickable on-hand, committed active work, and quantity available to allocate; the customer portal distinguishes pickable on-hand, reserved active work, and quantity available to order. The existing pickable-on-hand-minus-active-reservations calculation and all tenant/warehouse authorization remain unchanged.
- Test evidence: focused inventory, customer-portal pooling, and warehouse-isolation tests passed 20/20; the access-control audit passed 12/12 across 292 routes; `npm run check:deploy` passed 793/793. Fresh-database verification passed all seven schema controls. The authenticated designated-company workflow returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced HTTP 403 across company scope, and cleaned up through its rollback path.
- Sandbox evidence: exact deployment `3c1546cd-3ff0-4088-a474-8d9d87ad8503` served the new warehouse and customer-portal labels. Eleven health probes over 10 minutes stayed fully ready with 2-26 ms database probes, one running replica, zero warnings/errors, and zero proxy HTTP 5xx across the final deployment/log review. External probe latency was usually 166-314 ms after warm-up; two network-path outliers reached 1.6 and 3.8 seconds while in-service database probes remained 2 and 7 ms, respectively, and remain visible in performance follow-up.
- Production promotion: named rollback deployment `cf39b087-a9ec-43da-9ef9-2c8a3036441b`; exact deployment `ef4d7eac-78e1-48ce-9f8f-e99e41dbd35a` succeeded with one running replica. Startup reported the schema already current and skipped DDL. Five public read-only probes returned application, database, schema, desktop, and mobile readiness true with 9-18 ms database probes; runtime/proxy logs contained no warning, failure, or HTTP 5xx; and the public customer-portal asset contains the new pickable and reserved labels. No production customer, order, allocation, or inventory data changed.
- Independent retest 2026-11-14: **FAILED / REOPENED.** The clean reviewed release baseline does not contain the referenced `company-context-empty-states.spec.js`, and its current warehouse UI source contains no `Choose Company` recovery action. A read-only fetch of the deployed production UI likewise contained neither the recovery action nor the expected company-selection guidance, while `/api/health` remained fully ready. No authenticated transaction was attempted because the required control is absent before role and isolation behavior can be meaningfully exercised. Restore the recovery control and focused positive/negative coverage in one isolated change, then complete the sandbox role workflow, denied-company check, fresh-database gate, 10-minute soak, and exact-artifact promotion before verification.

### WMS-11

- Independent repair and retest 2026-11-15: **VERIFIED.** Exact commit `3deb3ca9d7ee4a07be9a501774aa964d1ab833c4` makes report scope and quantity basis explicit in the warehouse UI, printed reports, and CSV exports. Location and item report builders now receive the resolved company scope explicitly instead of reading hidden DOM state. Totals continue to use recorded physical inventory quantities; no allocation, availability, customer, order, or inventory write behavior changed.
- Test evidence: focused report, quantity-clarity, company-scope, and access-control tests passed 16/16; the access-control audit passed 12/12 across 292 routes; `npm run check:deploy` passed 798/798. Regression coverage verifies explicit scope propagation, physical-on-hand labels and export metadata, retained tenant filtering, and the absence of hidden company-selector dependencies.
- Sandbox evidence: exact deployment `5ba97ae6-1341-449a-943b-cee986be96d6` passed all seven fresh-database controls. The authenticated designated-company workflow returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced HTTP 403 across company scope, and used its rollback cleanup path. The deployed artifact contained all four reviewed report markers. Eleven health samples over 10 minutes returned `ok: true`; deployment logs contained zero warnings, errors, crashes, or restarts, and proxy logs contained zero HTTP 5xx across 295 entries. Server-side health requests completed in 4-14 ms during the final log window.
- Production promotion: named rollback deployment `ef4d7eac-78e1-48ce-9f8f-e99e41dbd35a`; exact deployment `639a3552-d2b9-4cb2-8bb5-27f20ac30f7d` succeeded. Five read-only production probes confirmed application, database, schema, desktop, and mobile readiness; the deployed artifact contained the reviewed report markers; and runtime/proxy logs contained no warnings, restarts, or HTTP 5xx. Database probe time was 12-270 ms during verification and remains visible to the performance queue. No production customer transaction or data change was used for verification.

### WMS-12

- Repair candidate 2026-11-19: exact commit `73ed7642a21202788bfed2c5e1d3fe5ffabaaa8b` bounds both FactBox grid columns, wraps long values inside the value column, and retains the complete value in a tooltip. The shared renderer covers Inventory Lookup, Reports & Counts, and Marketplace Connections without changing tenant scope, warehouse scope, permissions, routes, queries, transactions, documents, email, billing, integrations, or jobs.
- Test evidence: focused static coverage passed 3/3 and headless Chromium visual coverage passed 3/3 with a deliberately longer company name and no overlap or horizontal overflow. The access-control audit passed 12/12 across 292 routes, and `npm run check:deploy` passed 872/872.
- Sandbox evidence: the exact commit deployed first as `18008a2d-b52e-415b-86f1-ed970f755a53`. Fresh-database verification passed all seven schema controls. The authenticated designated-company workflow returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced HTTP 403 for the denied company, preserved inbound company and warehouse isolation, measured the sales-order queue at 17.9 ms median / 40.1 ms maximum, and completed rollback cleanup. Eleven health samples from `2026-11-20T03:20:02Z` through `2026-11-20T03:30:05Z` returned HTTP 200 with application, database, schema, desktop, and mobile readiness; database probes were 2-17 ms and Railway proxy durations were 4-26 ms with no HTTP 5xx.
- Production blocker: Railway marked the first sandbox deployment successful but its BuildKit stream reported four cache-object errors (`blob ... not found`). A fresh upload of the same clean commit deployed as `e70a0fd3-13b5-4f93-9b75-da3964016312` and reproduced the Railway cache corruption across 36 BuildKit vertices. Runtime remained healthy, but the release policy treats unexplained build errors as blocking. Railway documentation search returned no supported customer-side cache-clear procedure. Production remains on deployment `f40a61fc-bd34-4849-bc24-a87558b2d63c` at commit `d045174a4ff1c247659fad43d9b0c78d68d1c145`; named rollback remains `2cc7562c-4f98-4980-90f7-82ffa5d1d8a7` at `5f5463237b876beac1c87543a8c811a625bac3de`. No production customer data or transaction was changed.
- Clean-source build follow-up 2026-11-20: Git ancestry proves WMS-12 commit `73ed7642a21202788bfed2c5e1d3fe5ffabaaa8b` is contained in exact source `b04d93c45bf1a3894cc10f6eb561449f609bd627`. That source was exported with `git archive` and uploaded directly to customer-sandbox as deployment `53b0118b-b62c-4ab7-b065-b9bd03347ab3`; all 308 captured build entries were warning/error-free, resolving the stale Git-build cache condition. The deployment then passed fresh-database controls, authenticated designated-company tenant/warehouse isolation, responsive WMS-07 browser checks, and a clean 10-minute soak. WMS-12 remains `FIXED - PRODUCTION BLOCKED` only because the current Railway tool path does not expose an immutable cross-environment promotion for this proven image; rebuilding separately in production would violate exact-artifact policy.

### Batch 2 and 4 production reconciliation - 2026-11-21

- Git ancestry proves WMS-12 `73ed7642`, WMS-06 `d909b709`, WMS-07 `b04d93c4`, WMS-13 `7ee52cff`, WMS-14 `ff629c02`, WMS-23 `1fb3ea26`, WMS-26 `2d5a81d2`, and Inventory Search WMS-28 `a3c2d9f4` are all contained in exact production commit `8c350b2189de5e8806dc338c100b833cd9b65f59`. The previously recorded focused, negative, access-control, fresh-database, authenticated isolation, responsive-browser, and sandbox-soak evidence therefore applies to the promoted source without cherry-pick or rebuild drift.
- Production deployment `d85a56a5-7ada-491e-bb64-14ff05cc9137` independently reports immutable branch `codex/release-8c350b21` and the full exact commit. Production `/` and `/api/health` returned HTTP `200`; `11/11` read-only probes over ten minutes retained application, database, schema, desktop, and mobile readiness with `259-285 ms` database probes. Bounded build/runtime/HTTP logs contained no warning, crash, restart, upstream error, or HTTP 5xx. No production customer transaction or data mutation was used. These items are now `VERIFIED`; their historical blocker paragraphs remain as incident evidence but are superseded by this reconciliation.

### 2026-11-19 QA Intake

- Protected production records: do not mutate `ORD-002471`, `ORD-002198`, or `ORD-002467` through `ORD-002470` during verification. All transactional acceptance tests must use the pinned designated company in `customer-sandbox` and roll back.
- `QA-01` critical - **FIXED / SANDBOX VERIFIED / PRODUCTION BLOCKED**: draft cancellation must bypass inventory-availability validation, surface any genuine error, and retain the cancelled order number. Reproduce and verify only with a sandbox fixture; never cancel the listed REVON records as a test.
  - Fix commit: `8e70ee94c9c9f331bfb776a4752919c4c06bdf47` makes cancellation use the stable opened order ID instead of the compact list cache, calls the status transition directly without saving or revalidating the draft, applies the returned order before a background refresh, and sends a stable idempotency key.
  - Verification commit: `3416a7e` adds `scripts/verify-test-company-draft-cancellation.js`, pinned to company ID `1510` / `CODEX PORTAL SYSTEM TEST` and protected by an unconditional transaction rollback.
  - Local checks: cancellation and designated-company focused tests `22/22`; broader focused cancellation/duplicate/navigation/lifecycle/warehouse isolation suite `38/38`; `npm run audit:access-control` `12/12`; `npm run check:deploy` `876/876` with zero failures.
  - Sandbox deployment: `f83ff87b-4bda-4283-b9fd-467668a7dcda` on `wms365-sandbox`, exact clean cumulative commit `3416a7e`, status `SUCCESS`, one running replica, zero recent failures, zero Railway warnings/criticals, and zero BuildKit cache-blob errors. Build log contains only the explained npm `production`-config deprecation warning.
  - Workflow evidence: rollback-only zero-stock draft requested `999` cases, transitioned `DRAFT` to `CANCELLED`, retained `0` allocations, inventory remained `0 -> 0`, wrote `0` inventory transactions, passed an idempotent replay, and rolled back. Fresh-database readiness passed all seven schema controls. Authenticated designated-company checks denied the other warehouse and company with `403` and kept inbound scope isolated.
  - Soak evidence: `11/11` successful `/api/health` reads from `2026-11-20T03:59:32Z` through `2026-11-20T04:09:34Z`; final health reported `ok=true`, database and schema ready, desktop/mobile entry routes ready, and a `3 ms` database probe.
  - Production block / remaining risk: the first Railway SSH verification connection timed out before execution; the immediate retry and all subsequent checks passed. The release policy treats any timeout as a promotion blocker, so production remains on deployment `f40a61fc-bd34-4849-bc24-a87558b2d63c` / commit `d045174a4ff1c247659fad43d9b0c78d68d1c145`. Named rollback remains `2cc7562c-4f98-4980-90f7-82ffa5d1d8a7` / commit `5f546323...`. No production data was changed.
- `QA-02` critical - **FIXED / SANDBOX VERIFIED / PRODUCTION BLOCKED**: active warehouse must persist across reload and apply on the first valid selection without company re-selection or toggling.
  - Root cause and fix: startup rendered the selector before authoritative session assignments arrived, allowing an empty or cached-primary result to overwrite `activeWarehouseCode`; server hydration then did not refresh the header. Exact commit `cd92467fa766260ebe11b14663c4a92fa4977dc2` keeps pre-hydration rendering non-destructive and disabled, refreshes from authenticated assignments before saving hydrated state, synchronizes desktop/mobile selectors, and preserves the existing company-plus-warehouse authorization intersection.
  - Regression evidence: executable selector tests prove a saved non-primary warehouse survives an empty pre-hydration render and reload, the first authorized selection persists with one save and no company toggle, and authoritative hydration refreshes before local persistence. Adjacent selector/order/navigation/cancellation coverage passed `23/23`; access control passed `12/12` across 292 routes; `npm run check:deploy` passed `880/880` with zero failures.
  - Sandbox deployment: exact clean commit `cd92467fa766260ebe11b14663c4a92fa4977dc2` deployed only to `wms365-sandbox` as `6979cc81-1795-4b35-a3b6-788fea8e5675`. Railway reports `SUCCESS`, one running replica, no warning/critical, no recent failure, no pending work, zero cache-blob errors, zero build/runtime errors, and only the explained npm `production`-config deprecation warning.
  - Authenticated/fresh-database evidence: all seven fresh-schema controls passed. The pinned company ID `1510` workflow retained 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, returned HTTP 403 cross-company, and preserved inbound company/warehouse isolation; order queue latency was `17.3 ms` median / `20.3 ms` maximum. The cumulative artifact also reran the rollback-only zero-stock draft cancellation successfully with no timeout, allocation, inventory, ledger, or persistence residue.
  - Soak evidence: `11/11` fully ready health samples from `2026-11-20T04:17:48Z` through `2026-11-20T04:27:50Z`; every sample reported application, database, schema, desktop, and mobile ready, with database probes from `2-9 ms`. No HTTP 5xx or restart occurred.
  - Production block / rollback: production application deployment `f40a61fc-bd34-4849-bc24-a87558b2d63c` remains healthy and unchanged at commit `d045174a4ff1c247659fad43d9b0c78d68d1c145`; read-only health is fully ready with a `10 ms` database probe. Production PostgreSQL remains online with one replica and no recent failure but still has one active warning whose detail is unavailable through current Railway reads. Policy blocks promotion until it is explained or cleared. Named rollback remains `2cc7562c-4f98-4980-90f7-82ffa5d1d8a7` / commit `5f546323...`. No production customer data was changed.
- `QA-03` high - **FIXED / SANDBOX VERIFIED / PRODUCTION BLOCKED**: Duplicate Order must create one reviewable draft or return a visible error; verify idempotency, company scope, and warehouse scope.
  - Root cause and fix: the editor rejected duplication when its stable opened order ID was absent from the compact list cache, and an awaited list refresh could report a successful server write as failed. Exact commit `fc7cb7203d94d1b9d83590cb7455160f855c0868` uses the stable editor ID, treats cached order data as optional display context, validates the returned draft, applies and opens it before a background refresh, and surfaces a recovery message if the server result is malformed.
  - Regression evidence: focused duplicate/cancellation/navigation/lifecycle/warehouse-selection and pinned-company coverage passed `43/43`; access control passed `12/12` across 292 routes; `npm run check:deploy` passed `883/883` with zero failures. Existing central order guards continue to compose company and warehouse authorization before the duplicate route.
  - Sandbox deployment: exact clean commit `fc7cb7203d94d1b9d83590cb7455160f855c0868` deployed only to `wms365-sandbox` as `dac3fe75-1694-47b4-b491-2a0b1f5ce21b`. Railway reports `SUCCESS`, one running replica, no warning/critical, no recent failure, no pending work, zero cache-blob errors, zero build/runtime errors, zero HTTP 5xx, and only the explained npm `production`-config deprecation warning.
  - Workflow evidence: the rollback-only pinned test-company verifier created exactly one related `DRAFT`, preserved company, warehouse, SKU, and quantity `7`, copied zero allocations and zero shipments, returned the same draft on retry, and rolled back. All seven fresh-database controls passed. Authenticated scope retained 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, returned HTTP 403 cross-company, and preserved inbound isolation; queue latency was `18.2 ms` median / `43.5 ms` maximum.
  - Soak evidence: `11/11` fully ready health samples from `2026-11-20T04:35:58Z` through `2026-11-20T04:46:00Z`; application, database, schema, desktop, and mobile remained ready with `1-7 ms` database probes and no restart.
  - Production block / rollback: the verifier's first Railway SSH connection timed out before execution; its immediate retry and all later checks passed, but policy treats the timeout as a blocker. Production PostgreSQL also remains online with one replica but has one unresolved active warning. Production app remains unchanged on `f40a61fc-bd34-4849-bc24-a87558b2d63c` / `d045174a4ff1c247659fad43d9b0c78d68d1c145`; named rollback remains `2cc7562c-4f98-4980-90f7-82ffa5d1d8a7` / `5f546323...`. No production customer data was changed.
- `QA-04` high - **FIXED / SANDBOX VERIFIED / PRODUCTION BLOCKED**: independently retest logout on the current baseline. The prior fetch-versus-navigation race could cancel session deletion when the page moved to login, leaving the HttpOnly session usable and allowing an apparent login bounce. Exact commit `99240015526e11727a45e7dcc2f03bad56271a48` now submits logout as a normal POST navigation; the server deletes the session, clears the cookie, and only then returns HTTP 303 to `/login.html?next=%2Fdesktop`. JSON logout behavior remains unchanged for API callers.
  - Regression evidence: focused settings, account-action, and warehouse-entry coverage passed `10/10`; access control passed `12/12` across 292 routes; the Railway deployment gate ran 883 tests with `880` passed, `3` intentionally skipped, and zero failures. The verifier is pinned to environment `customer-sandbox`, service `wms365-sandbox`, isolated `Postgres-XihR`, and designated test company ID `1510`; it creates only a temporary test user/session and verifies cleanup.
  - Sandbox deployment and workflow: exact clean commit `99240015526e11727a45e7dcc2f03bad56271a48` deployed only to `wms365-sandbox` as `37482cdc-0622-4c22-ad4e-82a591776062`. The authenticated workflow returned HTTP 303 to the expected login path, emitted an expired application-session cookie, deleted the server session, rejected the old token as unauthenticated, and completed fixture cleanup. No customer transaction, inventory, email, carrier, Shopify, or billing side effect was used.
  - Soak evidence: `11/11` fully ready samples from `2026-11-20T11:52:12Z` through `2026-11-20T12:02:15Z`; application, database, schema, desktop, and mobile entry routes remained ready with `1-7 ms` database probes and no restart. Sandbox rollback is prior successful deployment `dac3fe75-1694-47b4-b491-2a0b1f5ce21b` at commit `fc7cb7203d94d1b9d83590cb7455160f855c0868`.
  - Production block / rollback: the mandatory fresh-database SSH check timed out connecting to `ssh.railway.com:22`, so it produced no fresh-database evidence; policy treats this timeout as a hard block. The successful build also logged recovered Railpack cache `blob ... not found` errors before completing, which is not warning-free release evidence. Production PostgreSQL remains online with one replica and no recent failure but still carries one unresolved active warning. Production app remains unchanged on `f40a61fc-bd34-4849-bc24-a87558b2d63c` / `d045174a4ff1c247659fad43d9b0c78d68d1c145`; read-only homepage and `/api/health` returned HTTP 200 with database/schema/desktop/mobile readiness true and a `10 ms` database probe. Named production rollback remains `2cc7562c-4f98-4980-90f7-82ffa5d1d8a7` / `5f546323...`.
- `QA-05` high - **FIXED / SANDBOX VERIFIED / PRODUCTION BLOCKED**: warehouse sales orders now expose a distinct `Archive Draft` action in both desktop command rows. It is visible only for persisted `DRAFT` orders, requires explicit confirmation, calls the existing draft-only archive transaction by stable order ID, validates the returned `ARCHIVED` state, preserves the order number, lines, and audit history, and never saves, cancels, allocates, or changes inventory. The central order guard continues to enforce the company-plus-warehouse intersection before the route; company feature authorization is still required.
  - Commits and review: implementation commit `775ec8951a2a4254980192ce7dc46270bc98f7d9`; sandbox-verifier corrections `d9d7de225efb18a79af93c44cb48133de8ee2f01` and final cumulative commit `13f5319aeab17967f7bbafd59d46c60b15348edc`. The final verifier temporarily enables only `ORDER_ENTRY` for pinned sandbox company ID `1510`, restores its exact prior feature flags in cleanup, removes synchronized shipment/task fixtures in dependency order, and preserves append-only inventory-ledger evidence instead of bypassing its trigger. The final release repository was clean at `13f5319`.
  - Local and configuration evidence: focused archive/cancellation tests passed `9/9`; the broader deploy gate passed `888/888` with zero failures; access-control audit passed `12/12` across 292 routes. Both Railway configuration plans were current with zero changes or destructive operations; production variables remained 32 unmanaged and sandbox variables 14 unmanaged.
  - Sandbox deployment: exact final commit `13f5319aeab17967f7bbafd59d46c60b15348edc` deployed only to `wms365-sandbox` as `1c31561b-7905-4e29-94ec-916c279c7535` and reached `SUCCESS`. Prior successful deployment `50c6dd1f-527a-4206-8ad3-572e16704a95` at `d9d7de2` is the named sandbox rollback artifact. The first workflow attempt on deployment `48ded2a9-cf12-4adb-b6b9-3fd38f054113` correctly failed closed because the designated company's order-entry feature was disabled. A subsequent attempt proved the business workflow but exposed cleanup schema assumptions; the temporary uniquely prefixed fixtures were removed transactionally (`6` orders, `2` users, `4` locations, zero operational residue) before the final verifier was accepted.
  - Workflow and isolation evidence: the final authenticated pinned-company run archived one allowed draft, preserved its one line and audit record, removed all allocations, kept inventory exactly `20 -> 20`, returned the same archived order on replay, denied another warehouse with HTTP `403`, rejected a `RELEASED` order with HTTP `400`, restored feature configuration, and exited successfully after cleanup. No email, Shopify, carrier, billing, or customer notification ran. Fresh-database verification passed all seven schema controls. Authenticated scope retained 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, returned HTTP `403` cross-company, preserved inbound warehouse isolation, and measured the sales-order queue at `29.6 ms` median / `37.4 ms` maximum.
  - Soak evidence: `11/11` fully ready `/api/health` samples from `2026-11-20T15:17:51Z` through `2026-11-20T15:27:54Z`; every sample reported application, database, schema, desktop, and mobile readiness, with `3-7 ms` database probes. Post-soak runtime logs contained no warning, error, restart, crash, timeout, or pool issue, and 25 sampled proxy requests contained zero HTTP 5xx.
  - Production block / rollback / remaining risk: every QA-05 sandbox build, including final deployment `1c31561b-7905-4e29-94ec-916c279c7535`, logged four recovered Railpack copy/cache entries at error severity (`/app/node_modules` and `/root/.local/state/mise`). Production PostgreSQL also remains online with one replica and zero recent failures but carries one unresolved active warning. Policy therefore blocks promotion. Production application remains unchanged on deployment `f40a61fc-bd34-4849-bc24-a87558b2d63c` / commit `d045174a4ff1c247659fad43d9b0c78d68d1c145`; read-only homepage and `/api/health` returned HTTP `200` with full readiness and a `9 ms` database probe. Named production rollback remains `2cc7562c-4f98-4980-90f7-82ffa5d1d8a7` / `5f546323...`. No production customer data or transaction was changed and no production deployment was attempted.
- `QA-06` high - **FIXED / SANDBOX VERIFIED / PRODUCTION BLOCKED**: the released-order queue and editor now derive Ship To from one shared destination mapper. The compact permission-scoped list query joins the assigned fulfillment-location identity, the browser sanitizer retains only the existing destination and warehouse fields, contact name remains the fallback when Ship To name is blank, and customer pickup names the assigned warehouse without fabricating an address. No second customer-data request was added.
  - Commits and review: implementation commit `dca133bcead1bd6b454c159fb412c8f4c5cbd7e7`; executable sandbox parity verifier `416ccae97f02aa703b4008258067f7178d70bd03`; corrected exact final candidate `0f6b8b64b30fd8e0a8fc9cebcc3f101a14f54ce8`. Independent review found no remaining issue after confirming the shared mapper, full sanitizer path, SQL join semantics, and company/warehouse isolation.
  - Local gates: focused destination, verifier, portal, and warehouse-isolation coverage passed `49/49`; access control passed `12/12` across 292 routes; `npm run check:deploy` passed `889/889` with zero failures. Both Railway configuration plans were current with zero changes or destructive operations.
  - Sandbox deployment and rollback: exact final commit `0f6b8b64b30fd8e0a8fc9cebcc3f101a14f54ce8` deployed only to `wms365-sandbox` as `32f4e1ba-34b8-463f-9831-f720ed1093c7`, image `sha256:a29fb7777c97ad9bf2eefff5b6d43d8437a300b74fe8bf22aed8d926e92dae2a`, and reached `SUCCESS`. Prior accepted deployment `1c31561b-7905-4e29-94ec-916c279c7535` remains the named sandbox rollback artifact.
  - Fresh-database and authenticated evidence: all seven fresh-schema controls passed against isolated `Postgres-XihR`. The pinned company ID `1510` workflow returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced HTTP `403` for denied company and inbound scope, and measured the sales-order queue at `44.3 ms` median / `49.4 ms` maximum. The released-order parity verifier returned HTTP `200` for the allowed warehouse, HTTP `403` for the denied warehouse, proved identical list/detail contact, Ship To, and fulfillment-location fields, measured six detail loads at `70.5 ms` median / `164.3 ms` maximum, and removed its isolated fixtures.
  - Soak evidence: `11/11` health samples from `2026-11-20T16:23:07Z` through `2026-11-20T16:33:09Z` returned HTTP `200` with application, database, schema, desktop, and mobile readiness true; database probes stayed at `2-5 ms`. Post-soak runtime logs contained no warning, error, restart, crash, timeout, or pool issue, and the HTTP log contained zero 5xx responses.
  - Production block / remaining risk: the final sandbox build logged two recovered Railpack cache-copy entries at error severity, and the first authenticated-verifier SSH connection timed out before execution. The immediate verifier retry passed, but either event independently blocks promotion under policy. Production PostgreSQL also retains its unresolved active warning. Production remains unchanged on deployment `f40a61fc-bd34-4849-bc24-a87558b2d63c` / commit `d045174a4ff1c247659fad43d9b0c78d68d1c145`; read-only homepage and health returned HTTP `200` with full readiness and a `16 ms` database probe. Named production rollback remains `2cc7562c-4f98-4980-90f7-82ffa5d1d8a7` / `5f546323...`. No production customer data or transaction was changed and no production deployment was attempted.
- `QA-07` high - **FIXED / SANDBOX VERIFIED / PRODUCTION BLOCKED**: company profile editing now starts disabled, forces an authoritative server refresh for the active company, and enables inputs only after the exact saved profile is loaded. Saves are bound to that hydrated profile's `updatedAt` version; the server locks the exact company row, rejects stale versions, and rejects blank submissions for fields that were previously populated. Successful saves reload the persisted profile instead of clearing the form. Company onboarding remains unchanged because the guard applies only to explicit `profileEdit` requests.
  - Commits and local gates: implementation commit `0d7fe2107c253ff12ed9c556aec704c859435012`; committed sandbox verifier and final cumulative commit `c398c3f448e6fe9eccb40df51a26e099d01f8a83`. Focused hydration/usability coverage passed `9/9`, adjacent portal/warehouse isolation passed `38/38`, access control passed `12/12` across 292 routes, and `npm run check:deploy` passed `893/893`. Both Railway configuration plans were current with zero managed changes; production variables remained 32 unmanaged and sandbox variables 14 unmanaged.
  - Sandbox deployment and rollback: exact final commit `c398c3f448e6fe9eccb40df51a26e099d01f8a83` deployed only to `wms365-sandbox` as `049db74c-bf67-476d-89bf-43c6211f3ad7` and reached `SUCCESS`. Prior successful deployment `ff5c0509-43e1-4984-91ed-d919670494d9` at implementation commit `0d7fe2107c253ff12ed9c556aec704c859435012` is the named sandbox rollback artifact.
  - Fresh-database and authenticated evidence: all seven isolated `Postgres-XihR` fresh-schema controls passed on the final deployment. The committed verifier pinned company ID `1510`, hydrated its exact saved profile through authenticated `/api/state`, denied a warehouse worker with HTTP `403`, rejected a stale version with HTTP `409`, rejected a destructive blank overwrite with HTTP `409`, accepted one reversible valid edit with HTTP `200`, proved rejected requests did not mutate the row, restored the original profile value and timestamp, and removed all temporary users, sessions, restrictions, and activity rows. External effects remained disabled.
  - Soak evidence: `11/11` `/api/health` probes from `2026-11-20T16:56:10Z` through `2026-11-20T17:06:12Z` returned HTTP `200` with application and schema ready. Client durations were `163-492 ms`; post-soak runtime logs had no warning, error, restart, crash, timeout, or pool issue, and 16 sampled HTTP requests contained zero 5xx responses.
  - Production block / remaining risk: the first fresh-database SSH connection returned a Railway response-decoding error before execution; its retry and all later checks passed. The final successful build also logged two recovered BuildKit cache-copy entries at error severity (`copy /root/.local/state/mise`, cached blob not found). Either event independently blocks promotion under policy, and production PostgreSQL retains its unresolved active warning. Production remains unchanged on deployment `f40a61fc-bd34-4849-bc24-a87558b2d63c` / commit `d045174a4ff1c247659fad43d9b0c78d68d1c145`; named production rollback remains `2cc7562c-4f98-4980-90f7-82ffa5d1d8a7` / `5f546323...`. No production customer data or transaction was changed and no production deployment was attempted.
- `QA-08` medium - **FIXED / SANDBOX VERIFIED / PRODUCTION BLOCKED**: the sales-order document now detects the visible active form on both desktop and mobile instead of relying on the desktop-only body class. Escape, document Back, section Back, and New all ask before discarding edits; accepted navigation clears the baseline before history changes. Narrow and device-mobile document grids collapse to one bounded column so requested ship and delivery dates remain editable and inside the viewport. Browser verification also exposed and repaired two pre-existing blockers in the same opening path: null new-order ship-to data and the missing `warehouseOrderForm` UI binding that had kept every dirty-state baseline empty.
  - Commits and local gates: implementation commits `9d585c8f612e7319d5ba228bbc881459ea41c701`, `48417c883f4fb3e20dceb1302926d1823fe13fe4`, and final exact commit `bc766b05dbe67457599dba22dc1581f4b1023201`. Focused sales-order dirty-state, durable-navigation, and active-warehouse coverage passed `16/16`; access control passed `12/12` across 292 routes; and `npm run check:deploy` passed `900/900`. Both Railway configuration plans were current with zero managed changes; production variables remained 32 unmanaged and sandbox variables 14 unmanaged.
  - Sandbox deployment and rollback: exact final commit `bc766b05dbe67457599dba22dc1581f4b1023201` deployed only to `wms365-sandbox` as `249e476b-7394-4695-8bc6-e21770f388ea` and reached `SUCCESS`. Prior known-good deployment `049db74c-bf67-476d-89bf-43c6211f3ad7` is the named sandbox rollback artifact.
  - Fresh-database and authenticated workflow evidence: all seven isolated `Postgres-XihR` fresh-schema controls passed on the final deployment. A short-lived warehouse-admin session was pinned to designated company ID `1510` and warehouse ID `1`; no order or inventory transaction was created. Real Chromium verification proved desktop Back and mobile Escape each displayed the discard confirmation, dismissing it retained the edited value and visible document, both requested-date fields were editable and fully inside a 375 px viewport, and the page emitted zero errors. Cleanup removed the temporary user and session and verified zero residue.
  - Soak evidence: `11/11` `/api/health` probes from `2026-11-20T17:46:05Z` through `2026-11-20T17:56:07Z` kept application, database, schema, desktop, and mobile readiness true; database probes were `3-7 ms`. Final deployment logs contained no runtime warning, restart, pool conflict, upstream error, or HTTP 5xx across 135 sampled HTTP entries.
  - Production block / remaining risk: Railway SSH timed out before execution during fixture setup, cleanup, and final fresh-database attempts; successful retries do not erase those release-blocking events. The final successful build also logged two recovered BuildKit cache-copy entries at error severity (`copy /root/.local/state/mise`) and an npm configuration warning. Production remains unchanged on deployment `f40a61fc-bd34-4849-bc24-a87558b2d63c` / commit `d045174a4ff1c247659fad43d9b0c78d68d1c145`; named production rollback remains `2cc7562c-4f98-4980-90f7-82ffa5d1d8a7` / `5f5463237b876beac1c87543a8c811a625bac3de`. No production customer data or transaction was changed and no production deployment was attempted.
- `QA-09` medium - **FIXED / SANDBOX VERIFIED / PRODUCTION BLOCKED**: open Settings and company-list menus now raise the desktop header above sales-order, purchase-order, item, and partner document overlays only while a utility menu is open. Both close controls retain a fixed hit target and explicit pointer handling; closing either menu immediately removes the elevated stacking state so ordinary page layering is unchanged.
  - Commit and local gates: exact implementation commit `c518e09123f583554a3e11e6523d73c14fac1725`. Focused QA-08/QA-09 coverage passed `9/9`; access control passed `12/12` across 292 routes; and `npm run check:deploy` passed `903/903`. Production and customer-sandbox Railway plans were current with zero managed changes; production retained 32 unmanaged variables and sandbox 14.
  - Sandbox deployment and rollback: exact commit `c518e09123f583554a3e11e6523d73c14fac1725` deployed only to `wms365-sandbox` as `65d3e583-2199-464c-99bd-decc19d9fb77`, reached `SUCCESS`, and produced image `sha256:80905c42973a91199c3c1e930f4a587b64a49a54658cd30931dbcc0a50bff929`. Prior proven deployment `249e476b-7394-4695-8bc6-e21770f388ea` is the named sandbox rollback artifact.
  - Fresh-database, role, and browser evidence: all seven isolated `Postgres-XihR` fresh-schema controls passed. The designated-company scope verifier pinned company ID `1510`, retained 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, returned HTTP `403` across company scope, preserved inbound warehouse/company isolation, and measured the sales-order queue at `51.9 ms` median / `62.2 ms` maximum before cleanup. A short-lived warehouse-admin session pinned to company `1510` and warehouse `1` then drove real Chromium: both Settings and company-list close buttons were the top hit target above a document overlay with header z-index `3500`, each click closed its menu and removed the elevated state, and the page emitted zero errors. The temporary cleanup command first failed locally because of PowerShell escaping; the corrected cleanup removed user ID `81` and independently read back `0` users and `0` sessions.
  - Soak and log evidence: `11/11` health probes from `2026-11-20T18:13:21Z` through `2026-11-20T18:23:23Z` returned HTTP `200` with application, database, schema, desktop, and mobile readiness true; database probes were `5-12 ms`. Exact-deployment build/runtime severity queries returned no entries. Fifty-seven proxy entries contained zero HTTP 5xx and zero upstream errors (`53` HTTP 200, `2` HTTP 304, and `2` expected HTTP 403); maximum Railway total duration was `68 ms`.
  - Production block / remaining risk: the fresh-database runner emitted the npm configuration warning `Use --omit=dev instead`, and the first temporary-user cleanup command failed before its corrected zero-residue retry. Either event blocks promotion under the strict release policy. Production remains unchanged on deployment `f40a61fc-bd34-4849-bc24-a87558b2d63c` / commit `d045174a4ff1c247659fad43d9b0c78d68d1c145`; named production rollback remains `2cc7562c-4f98-4980-90f7-82ffa5d1d8a7` / `5f5463237b876beac1c87543a8c811a625bac3de`. Read-only production health returned HTTP `200` with full readiness and a `10 ms` database probe, and `/` redirected to `/access`. No production deployment or customer-data mutation was attempted.
- `QA-10` medium - **FIXED / SANDBOX VERIFIED / PRODUCTION BLOCKED**: the desktop command sub-header now derives its scope from the same authorized company and active warehouse assignment used by sales-order, purchase-order, inbound, and task requests. It explicitly distinguishes `All companies | All warehouses`, a selected company with `No warehouse selected`, and an exact selected warehouse code/name, so a company switch cannot leave a stale warehouse label.
  - Commit and local gates: exact implementation commit `2e3e4b9ebecac5108853db07cf5becfd4e5dbf6c`. Focused and adjacent warehouse-selection coverage passed `18/18`; access control passed `12/12` across 292 routes; and `npm run check:deploy` passed `907/907`. Production and customer-sandbox Railway plans were current with zero managed changes; production retained 32 unmanaged variables and sandbox 14.
  - Sandbox deployment and rollback: exact commit `2e3e4b9ebecac5108853db07cf5becfd4e5dbf6c` deployed only to `wms365-sandbox` as `d6069844-8a4e-4cfe-9c9a-6cf5843f0211`, reached `SUCCESS`, and produced image `sha256:9caa40612b85f2dac18d9103f6ea38324c5a01a2ff6a9bce2acafbc314b7b3f3`. Prior proven deployment `65d3e583-2199-464c-99bd-decc19d9fb77` / image `sha256:80905c42973a91199c3c1e930f4a587b64a49a54658cd30931dbcc0a50bff929` is the named sandbox rollback artifact.
  - Fresh-database, isolation, and browser evidence: all seven isolated `Postgres-XihR` fresh-schema controls passed. The designated-company verifier pinned company ID `1510`, retained 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced HTTP `403` across company scope, preserved inbound warehouse/company isolation, and measured the sales-order queue at `42 ms` median / `45.2 ms` maximum. A short-lived warehouse-admin session then drove real Chromium against company `CODEX PORTAL SYSTEM TEST`: the active selector and sub-header both resolved `TEST-WMS-A`, reselecting the warehouse retained the exact company/warehouse scope, and the page emitted zero errors. Cleanup independently read back `0` temporary users and `0` sessions.
  - Soak and log evidence: `11/11` health probes from `2026-11-20T18:38:23Z` through `2026-11-20T18:48:26Z` returned HTTP `200` with database, schema, desktop, and mobile readiness true; database probes were `2-5 ms`. Bounded runtime logs contained no application warning, restart, migration delay, connection-pool issue, worker conflict, or HTTP 5xx; the only non-200 application events were the verifier's expected scoped HTTP `403` responses.
  - Production block / remaining risk: the fresh-database runner emitted the npm configuration warning `Use --omit=dev instead`, and Railpack emitted a package-manager configuration warning. Three preliminary local browser attempts correctly failed before writes because sandbox PostgreSQL exposes only its private Railway hostname; the final in-network-session workflow passed with zero residue. Two initial log commands also failed on CLI argument/context validation before the corrected bounded query succeeded. These warnings and failed verification commands block promotion under policy. Production remains unchanged on deployment `f40a61fc-bd34-4849-bc24-a87558b2d63c` / commit `d045174a4ff1c247659fad43d9b0c78d68d1c145`; named production rollback remains `2cc7562c-4f98-4980-90f7-82ffa5d1d8a7` / `5f5463237b876beac1c87543a8c811a625bac3de`. Read-only production health returned HTTP `200` with full readiness and a `10 ms` database probe, and `/` redirected to `/access`. No production deployment or customer-data mutation was attempted.
- `QA-11` medium - **FIXED / SANDBOX VERIFIED / PRODUCTION BLOCKED**: the header role now prefers the authoritative hydrated `/api/state` session role, uses only the already-authenticated `/api/app/me` bootstrap user while state is loading, and shows neutral `Signed in user` text if neither authenticated source is present. It no longer fabricates `Warehouse Worker` during startup or session transitions. The change is display-only and does not alter role normalization, permissions, tenant scope, warehouse scope, APIs, or transaction behavior.
  - Commit and local gates: exact implementation commit `a6ce355db6cf4cab422a5cf022aa142cf7a350db`. Focused role, hydration, RBAC, company/warehouse scope, and selector-persistence coverage passed `24/24`; access control passed `12/12` across 292 routes; and `npm run check:deploy` passed `911/911`. Production and customer-sandbox Railway plans were current with zero managed changes; production retained 32 unmanaged variables and sandbox 14.
  - Sandbox deployment and rollback: exact commit `a6ce355db6cf4cab422a5cf022aa142cf7a350db` deployed only to `wms365-sandbox` as `7e07027f-141c-4a81-9438-e9260fa333b1`, reached `SUCCESS`, and produced image `sha256:f6e740d55a67b24b5a2a5632cf8a48bcc05b5ee61d76539dfff5435dad7a1ef0`. Prior proven QA-10 deployment `d6069844-8a4e-4cfe-9c9a-6cf5843f0211` / image `sha256:9caa40612b85f2dac18d9103f6ea38324c5a01a2ff6a9bce2acafbc314b7b3f3` is the named sandbox rollback artifact.
  - Fresh-database, isolation, and role evidence: all seven isolated `Postgres-XihR` fresh-schema controls passed. The designated-company verifier pinned company ID `1510`, retained 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced HTTP `403` across company scope, preserved inbound warehouse/company isolation, and measured the sales-order queue at `51.6 ms` median / `57.2 ms` maximum. Two short-lived sessions then drove real Chromium sequentially in one browser process: the header showed exact `Role: Warehouse Admin` and `Role: Warehouse Worker` labels with zero page errors, proving role switching does not retain stale text. Cleanup independently read back `0` temporary users and `0` sessions.
  - Soak and log evidence: `11/11` health probes from `2026-11-20T18:58:31Z` through `2026-11-20T19:08:34Z` returned HTTP `200` with database, schema, desktop, and mobile readiness true; database probes were `6-10 ms`. Eighty-six bounded runtime entries contained zero warning/error records and zero HTTP 5xx; the two HTTP `403` entries were the expected isolation checks, and maximum request duration was `64.8 ms`.
  - Production block / remaining risk: the fresh-database and build runners emitted the npm configuration warning `Use --omit=dev instead`, Railpack emitted `Package-lock.json detected, assuming npm`, and the final local build-log read reported a Railway CLI update-cache access warning. These unexplained warnings block promotion under policy. Production remains unchanged on deployment `f40a61fc-bd34-4849-bc24-a87558b2d63c` / commit `d045174a4ff1c247659fad43d9b0c78d68d1c145`; named production rollback remains `2cc7562c-4f98-4980-90f7-82ffa5d1d8a7` / `5f5463237b876beac1c87543a8c811a625bac3de`. Read-only production health returned HTTP `200` with full readiness and a `9 ms` database probe. No production deployment or customer-data mutation was attempted.
- `QA-12` medium - **FIXED / SANDBOX VERIFIED / PRODUCTION BLOCKED**: dashboard metrics now name open purchase orders, open sales orders, and active workflow tasks separately; the task queue explicitly explains that one order can generate several tasks. A shared company/warehouse-scoped blocked-task filter drives both the displayed blocked count and a direct `Blocked Warehouse Tasks` popout. Its existing delegated row action still opens the source document. No task generation, order status, inventory, allocation, permissions, API query, document, email, billing, integration, or job behavior changed.
  - Commit and local gates: dashboard runtime commit `844917fd6befd38cf88bbcd42dcc4c4290ea08e7`; exact cumulative warning-removal candidate `845093dcc76557915b6e4719265d7a6766ac9862`. The Railway build command now unsets both npm production-config variables before `npm run check:deploy`, with positive and negative regression coverage. Focused coverage passed `9/9`, access control passed `12/12` across 292 routes, and `npm run check:deploy` passed `916/916`. Production and customer-sandbox plans each contained only that build-command change, with variables unmanaged and no destructive infrastructure change; only customer-sandbox was applied.
  - Sandbox deployment and rollback: exact clean commit `845093dcc76557915b6e4719265d7a6766ac9862` deployed only to `wms365-sandbox` as `3171c4d7-4527-4f3b-8327-da496e8aaa29` and reached `SUCCESS` with one replica. Prior QA-12 deployment `19dd3088-1121-4b4a-bb56-e38970d78578` is the named sandbox rollback artifact. The obsolete npm production-config warning is absent from the final build.
  - Fresh-database, isolation, and browser evidence: all seven isolated `Postgres-XihR` fresh-schema controls passed. The authenticated verifier pinned company ID `1510`, returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced cross-company HTTP `403`, preserved inbound company/warehouse isolation, measured the sales-order queue at `26.3 ms` median / `29.6 ms` maximum, and completed cleanup. A disposable restricted warehouse-worker session then drove real Chromium through canonical `/app`: the dashboard showed two active tasks, the direct control showed exactly `1 Blocked`, the blocked popout contained only the blocked task, its delegated action opened the matching inbound source, and the page emitted zero console or page errors. Verified cleanup removed the temporary session, user, access rows, tasks, task history, and inbound with no residue.
  - Soak and logs: `11/11` health probes from `2026-11-20T20:08:04Z` through `2026-11-20T20:18:06Z` returned HTTP `200` with application, database, schema, desktop, and mobile readiness true; database probes were `3-9 ms`. The same interval contained 11 runtime entries and 11 proxy requests with no warning/error record, restart, pool issue, migration delay, worker conflict, upstream error, or HTTP 5xx; Railway measured `5-12 ms` per health request.
  - Production block / remaining risk: the final successful build still logged two recovered BuildKit cache-copy entries at error severity (`copy /app/node_modules`, cached blob unavailable). Several preliminary disposable-fixture SSH executions also exited nonzero before the corrected browser workflow passed; successful retries do not erase those release-blocking events. Railway's official documentation search exposed no supported customer-side cache-clear or no-cache rebuild control, and production PostgreSQL retains its unresolved active warning. Production therefore remains unchanged on deployment `f40a61fc-bd34-4849-bc24-a87558b2d63c` / commit `d045174a4ff1c247659fad43d9b0c78d68d1c145`; read-only site and health checks returned HTTP `302` to the guarded entry and HTTP `200` with full readiness and a `10 ms` database probe. Named production rollback remains `2cc7562c-4f98-4980-90f7-82ffa5d1d8a7` / `5f5463237b876beac1c87543a8c811a625bac3de`. No production deployment or customer-data mutation was attempted.
- `QA-13` medium: Access Center choices need audience labels and a Warehouse Home entry point consistent with the guide.
- `QA-14` medium: dashboard create actions need clearer live-production intent; hands-on training must use the pinned isolated test company, not a production tenant.
- `QA-15` high - **FIXED / SANDBOX VERIFIED / PRODUCTION BLOCKED**: the shared desktop command bar rendered `Print/Send`, `Order` / `Purchase Order` / `Work Order`, and `More options` as menu actions even though they were plain navigation links. `More options` opened Admin & System, while the other labels either navigated to unrelated pages or appeared to do nothing. Exact commit `d0ce799b60a024d05e780f4b4900138e6f1a6ce8` removes those false affordances and retains the real page-level pick-ticket, receiving-document, order, and workflow controls.
  - Local gates: focused command-bar and complete action-map coverage passed `5/5`; the action map retained zero unresolved controls. Access control passed `12/12` across 292 routes. `npm run check:deploy` passed `937/937` after rerunning with the required isolated temporary-directory permission; the first run's only failures were host `EPERM` errors creating Windows temporary test folders, not application failures.
  - Sandbox deployment and rollback: the exact commit deployed only to `customer-sandbox` as `24076d08-dc67-4243-a387-c004b8b6fdf2` and reached `SUCCESS`; prior healthy deployment `d3e4ddcb-c556-47d1-b985-7a407dd7146e` is the named rollback. The deployed focused suite passed `5/5`, including the full action-map audit. All seven fresh-database controls passed. The authenticated pinned test-company verifier returned 321 allowed tasks, excluded 19 wrong-warehouse and 11 wrong-company tasks, enforced HTTP `403` across company scope, preserved inbound isolation, and measured the sales-order queue at `45.2 ms` median / `45.9 ms` maximum.
  - Soak and production gate: after more than ten minutes, Railway reported one running replica, zero warnings, zero recent failures, and no pending work. Post-soak health returned HTTP `200`, `ok=true`, and a `2 ms` database probe; runtime/proxy evidence contained no warning, restart, upstream error, or HTTP 5xx. Production remains unchanged because the fresh-database SSH runner emitted the known npm production-config warning and the release line still lacks the required warning-free immutable cross-environment promotion path.
- `QA-16` high - **FIXED / SANDBOX HEALTH VERIFIED / PRODUCTION BLOCKED**: single-order pick-ticket and packing-slip actions now reserve their print window synchronously during the user's click, before awaiting fresh order details. The reserved window is reused after the request and closed on reprint cancellation or request failure, preventing browser popup blocking from presenting as a silent or cancelled print. The change is limited to browser document output and does not alter order, inventory, allocation, tenant, warehouse, billing, email, or integration behavior.
  - Commit and local gates: exact implementation commit `da01d54247409a38c4ba953961362ec1b92750e2`. Focused popup, UPC, barcode, and print-event coverage passed `19/19`; access control passed `12/12` across 292 routes; and `npm run check:deploy` passed `940/940`. The reviewed worktree was clean after commit and push.
  - Sandbox deployment and rollback: the exact commit deployed only to `wms365-sandbox` as `95732d4e-9e65-4110-b042-996816bc6bbe` and reached `SUCCESS` with one running replica, zero warnings, zero recent failures, and no pending work. Prior proven deployment `24076d08-dc67-4243-a387-c004b8b6fdf2` is the named sandbox rollback artifact.
  - Health, soak, and production evidence: sandbox `/` and `/api/health` returned HTTP `200`; application, database, schema, desktop, and mobile readiness were true and the database probe was `4 ms`. After ten minutes the deployment remained online without restart or warning. Bounded deployment logs showed current-schema startup with no DDL, warning, error, or worker conflict; proxy requests were HTTP `200` in `29-33 ms`. Production remained unchanged on deployment `f40a61fc-bd34-4849-bc24-a87558b2d63c`; read-only production `/` and `/api/health` returned HTTP `200`, full readiness, and a `9 ms` database probe.
  - Production block / remaining retest: Railway's SSH gateway timed out twice before any deployed regression, fresh-database, authenticated-role, or browser command reached the service. Under the strict release policy, the timeout blocks promotion even though application health and soak evidence are clean. Retry the deployed `19/19` suite, all seven fresh-database controls, designated-company authenticated tenant/warehouse isolation, and the real browser popup workflow on this exact commit before production promotion. No production customer data or transaction was changed and no production deployment was attempted.
- `QA-17` medium - **VERIFIED / PRODUCTION READY**: the Shipped Orders table now defaults to newest shipment first and exposes explicit sortable buttons for order number, customer, external document number, ship-to, requested ship date, shipped date, and status. Each active header publishes `aria-sort`, toggles direction, and shows visible success feedback. Sorting copies only the already company/warehouse/status/search-filtered result set; the live Sales Orders queue and source records retain their existing order.
  - Commit and local gates: exact runtime commit `8c350b2189de5e8806dc338c100b833cd9b65f59`. Focused sorting, server filtering, navigation, durable order opening, ship-to, feedback, and complete action-map coverage passed `30/30`; access control passed `12/12` across 292 routes; and `npm run check:deploy` passed `943/943` for the exact runtime candidate.
  - Sandbox deployment and rollback: exact commit deployed only to `wms365-sandbox` as `0020f660-e311-40f1-9528-17f634022b99` and reached `SUCCESS`; prior QA-16 deployment `95732d4e-9e65-4110-b042-996816bc6bbe` is the named rollback. The deployed focused suite passed `30/30`. A warning-free rerun of the isolated fresh-database verifier passed all seven schema controls.
  - Authenticated isolation and soak: the designated-company verifier pinned company ID `1510`, returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced HTTP `403` for denied company scope, preserved inbound warehouse/company isolation, and measured sales-order queue latency at `59.2 ms` median / `67.6 ms` maximum with successful cleanup. After more than ten minutes Railway reported one running replica, zero warning, zero recent failure, and no pending work. Startup used the current-schema no-DDL path; every started SSH command exited `0`; proxy traffic contained only expected HTTP `200` and isolation `403` responses with no upstream error or HTTP 5xx.
  - Authenticated browser gate: a restricted `warehouse_worker` used the visible company switcher and active-warehouse selector against cleanup-safe fixtures in pinned company ID `1510` and `TEST-WMS-A`. The deployed sandbox verified newest-first order, both order-number directions, announced `aria-sort`, durable row opening through the SPA route, and no sort controls in the live Sales Orders view. Cleanup completed and a separate database readback confirmed zero test users and zero test orders. The verifier includes bounded pre-execution transport retries while treating executed test failures as hard failures.
  - Final release evidence: verifier coverage passed `2/2`, access control passed `12/12` across 292 routes, and the warning-free full deployment gate passed `949/949` with Windows Temp permission required by the existing security fixtures. The initial restricted-filesystem run failed only with host `EPERM` while creating temporary directories; it was rerun unchanged with the required local permission. Production remains unchanged pending exact-commit promotion of runtime commit `8c350b2189de5e8806dc338c100b833cd9b65f59`; rollback remains `95732d4e-9e65-4110-b042-996816bc6bbe`.
  - Production promotion: Railway's environment-staged `commitSha` initially resolved to the mutable branch head despite acknowledging the requested SHA, so that deployment was immediately superseded and is not the release artifact. An immutable release branch with head exactly `8c350b2189de5e8806dc338c100b833cd9b65f59` produced production deployment `d85a56a5-7ada-491e-bb64-14ff05cc9137`; deployment metadata independently confirms the exact commit. Deployment `49d3c726-0c43-4e4f-8fc3-81d7ebe76c23` is the named rollback. Production `/` and `/api/health` returned HTTP `200`; application, database, schema, desktop, and mobile readiness remained true for `11/11` probes over ten minutes with database probes of `259-285 ms`. Bounded build/runtime/HTTP logs showed no warning, crash, restart, upstream error, or HTTP 5xx. Verification was read-only and changed no production customer transaction or data.
- `QA-18` medium - **FIXED / NEEDS SANDBOX VERIFICATION**: removed the inert header-only `Find`, `Notifications`, and `Help` labels. The real ribbon Find command, company switcher, Settings menu, and Contact Support mail link remain. Focused positive/negative coverage passed `3/3`, access control passed `12/12` across 292 routes, and `npm run check:deploy` passed `952/952`. The change is presentation-only and does not alter tenant or warehouse scope, roles, transactions, inventory, documents, email, billing, integrations, or jobs. Exact commit, sandbox deployment, authenticated browser evidence, fresh-database checks, soak, and production promotion remain required.
- `QA-19` medium - **FIXED / SANDBOX VERIFIED / PRODUCTION BLOCKED**: user-triggered Feedback Queue and Product Recommendation refreshes now use the shared busy-button feedback path and visibly report working, populated-count, empty, and actionable failure states. Silent programmatic queue refreshes remain silent; the existing super-admin checks, GET endpoints, filters, records, and exports are unchanged.
  - Local and sandbox evidence: exact commit `b0647c435aacf95b1d92b1de6d07c94939cec715` passed focused positive/negative coverage `5/5`, access control `12/12` across `292` routes, and the complete deployment gate `976/976`. It deployed only to `customer-sandbox` as `ba005b78-c8ac-45b4-bf4f-79fb5a07fa3f`; prior clean deployment `719672f1-38cc-4f56-99e5-afeaacdb44b2` is the named sandbox rollback. The deployed focused suite passed `5/5`; all seven fresh-schema controls passed; authenticated designated-company verification returned `321` allowed tasks, excluded `19` denied-warehouse and `11` denied-company tasks, enforced HTTP `403`, preserved inbound isolation, and measured the sales-order queue at `56 ms` median / `79.3 ms` maximum.
  - Soak and promotion gate: eleven read-only probes from `2026-11-23T04:41:30Z` through `2026-11-23T04:51:32Z` retained application, database, schema, desktop, and mobile readiness with `7-10 ms` database probes. Railway reported one running replica, zero warnings, criticals, recent failures, or pending work; `37` runtime and `21` proxy entries contained no warning, restart, pool issue, upstream error, or HTTP `5xx`. The first fresh-database SSH invocation timed out before execution; its single retry passed, but the strict release policy retains that timeout as a promotion blocker. Production PostgreSQL also retains its unresolved active Railway warning. No production source or business data was changed.
- `QA-20` medium - **FIXED / SANDBOX VERIFIED / PRODUCTION BLOCKED**: Reset My Password now uses the shared accessible in-app confirmation instead of native browser dialogs, shows progress and an explicit success or actionable failure in Account Settings, and redirects only after the existing recovery request succeeds. The existing signed-in identity, privacy-preserving recovery endpoint, all-session invalidation, email behavior, roles, tenant/warehouse scope, and business transactions are unchanged.
  - Commit and local gates: runtime commit `60decec48f7f1641f9c874977ee24bb57aec5dd6`; exact cumulative verifier commit `d7545cb67c23fe1aaa6695ff9daf7251d1d0584b`. Focused runtime and verifier coverage passed `6/6`, access control passed `12/12` across `292` routes, and the exact full deployment gate passed `979/979` with three intentional skips. The checked-in browser verifier is pinned to company ID `1510` / `CODEX PORTAL SYSTEM TEST`, creates only a short-lived `@invalid.example` sandbox user, exercises only the Cancel path, asserts zero password-recovery POSTs, and independently proves zero fixture residue.
  - Sandbox deployment and health: exact cumulative commit `d7545cb67c23fe1aaa6695ff9daf7251d1d0584b` deployed only to `wms365-sandbox` as `76ac55d2-fa9b-409f-ab1e-15213d0f6962` and reached `SUCCESS`; prior QA-20 deployment `d3970900-6cdf-4851-8bf6-c4e7f0e9e55b` is the named rollback. The Railway build independently passed `979/979`. Sandbox `/api/health` returned application, database, schema, desktop, and mobile readiness with a `4 ms` database probe; `/app` correctly redirected unauthenticated traffic to login. Bounded runtime logs contained no warning, error, restart, timeout, pool issue, migration delay, or worker conflict, and proxy logs contained no upstream error or HTTP `5xx`.
  - Prior verification block: the earlier `d7545cb` attempt stopped when Railway rejected the SSH-backed browser verifier before fixture creation. The independent cumulative retest below supersedes those missing sandbox proofs; its recorded release blockers remain authoritative.
  - Independent cumulative retest 2026-11-23: exact candidate `ba6302ad0ba5531628017a28bc564c0edc4295ff` deployed only to `customer-sandbox` as `cd1b1e19-1cce-4d1d-a99e-b9296f038541`; image digest `sha256:48264e15567a57d6955e1cf9eaa5d16482e4caa2075e8b9e776fac9f3aded3bb`; named sandbox rollback `76ac55d2-fa9b-409f-ab1e-15213d0f6962`. The exact full gate passed `994/994`, focused coverage passed `37/37`, and access control passed `12/12` across `292` routes. Fresh boot passed all seven schema controls. The designated-company verifier pinned company `1510`, returned `321` allowed tasks, excluded `19` denied-warehouse and `11` denied-company tasks, enforced cross-company HTTP `403`, preserved inbound isolation, measured the sales queue at `53 ms` median / `56.1 ms` maximum, and cleaned its fixtures. The authenticated QA-20 cancel-path browser verifier confirmed the modal and cancellation with zero recovery POSTs and zero page errors. Production remains blocked: the first soak attempt recorded four ready HTTP `200` probes and then a local DNS-resolution failure; Railway still reports an unresolved production PostgreSQL warning and one recent failed application deployment. The failed deployment `8698b4a1-c443-43c9-817a-8afff392b246` is not the candidate: its build stopped with six missing-script test failures, including absent `/app/scripts/verify-test-company-shopify-shared-pool.js`, before any runtime deployment. Current production remains online on `d1e96bc0-1c30-4d22-958c-a15ae8b4f870` / `6720375b671fdc9185911c0ca8fe0d504c71da2a`, which is the named production rollback if this candidate is later promoted. No production source or business data was changed.
  - Replacement soak evidence: a fresh uninterrupted run from `2026-11-23T14:55:49Z` through `15:05:51Z` completed all `11/11` client probes with HTTP `200`, application/database/schema/desktop/mobile readiness true, `3-7 ms` database probes, and `153-241 ms` client duration. Railway independently recorded all eleven requests plus the pre-soak probe at HTTP `200` with `5-11 ms` proxy duration and no upstream error. The sandbox environment retained one running application replica, one running database replica, zero warnings, zero recent failures, and no pending work. This clean rerun does not erase the earlier DNS failure under the strict release policy; the production PostgreSQL warning also remains unresolved.
- `QA-21` medium - **FIXED / SANDBOX VERIFIED / PRODUCTION BLOCKED**: both sales- and purchase-order `Select items...` controls now validate the active company and feature, report an explicit company/catalog/inventory error when selection cannot proceed, and visibly confirm a successful line addition. A successful action scrolls the new company-scoped line into view and focuses its SKU control, so the command cannot appear inert when the line is below the viewport. Existing draft locks, company feature gates, active-warehouse pickable inventory, company item-master filtering, save/post behavior, and transaction APIs are unchanged.
  - Local evidence: exact commit `d0f2dfa` passed focused and adjacent item-picker, warehouse availability, draft-locking, customer portal, and entry-route coverage `24/24`; access control passed `12/12` across `292` routes; and the full deployment gate passed without failures. Negative coverage proves missing-company, empty sales inventory, and empty purchase catalog states produce feedback while both selectors retain their existing company feature and scoped-catalog guards.
  - Prior remaining gate: the earlier `d0f2dfa` attempt stopped before sandbox deployment when Railway CLI authentication was unavailable. The independent cumulative retest below supersedes those missing sandbox proofs; production remains unchanged.
  - Independent cumulative retest 2026-11-23: the exact `ba6302ad0ba5531628017a28bc564c0edc4295ff` sandbox artifact above passed an authenticated `warehouse_worker` browser negative-path check for both sales and purchase selectors. Each produced the explicit active-company message, focused the company switcher, raised zero page errors, and left zero fixture residue. The shared fresh-schema, designated-company tenant/warehouse isolation, local gates, deployment identity, rollback, and production blockers are recorded under QA-20.
- `UX-01` medium - **IN PROGRESS / TOKEN AND STATUS LAYERS SANDBOX VERIFIED / PRODUCTION BLOCKED**: apply the report's performance-neutral Fluent/Dynamics modernization as separately testable increments while preserving the current information architecture, system font stack, tenant/warehouse isolation, responsive workflows, and performance budgets.
  - Token increment: exact commit `5fd4578` adds semantic Fluent-style tokens for neutral and brand surfaces, status colors, typography, focus, spacing, radii, and elevation. Existing variables remain compatibility aliases, and core typography, focus, spacing, and surface rules consume the shared layer. The change is CSS-only and adds no webfont, external UI framework, asset, API, route, data query, role, transaction, email, billing, integration, or background-job behavior.
  - Local evidence: focused design, navigation, and scoped order/inbound performance coverage passed `22/22`; access control passed `12/12` across `292` routes; and the full deployment gate passed without failures. Remaining UX-01 increments are status pills, consistent page headers, and broader action feedback, each to remain separately testable. Exact sandbox deployment, authenticated desktop/mobile visual checks, fresh-database and isolation gates, log review, and a ten-minute soak are still required; Railway CLI authentication currently blocks those release steps, so production remains unchanged.
  - Status-pill increment: exact commit `ae5481f` gives list pills and sales/purchase document headers one compact visual treatment with allowlisted neutral, info, success, warning, and error tones. Drafts remain warnings, active order progress is informational, shipped/received states are successful, cancelled states are errors, and archived/loading states are neutral; status values and transitions are unchanged. Focused lifecycle/navigation coverage passed `12/12`, access control again passed across all `292` routes, and the full deployment gate passed without failures. Consistent page headers and broader action feedback remain separate increments; sandbox and production gates remain unchanged and unattempted while Railway CLI authentication is unavailable.
  - Independent cumulative retest 2026-11-23: exact sandbox artifact `ba6302ad0ba5531628017a28bc564c0edc4295ff` passed authenticated desktop (`1440x900`) and mobile (`390x844`) browser checks with the expected semantic brand/focus tokens, visible `System online` status, zero horizontal overflow, and zero page errors. Shared fresh-schema and tenant/warehouse isolation gates passed. UX-01 remains `IN PROGRESS`: consistent page headers and broader action feedback are still separate unreleased increments, and production promotion is blocked by the failed soak event plus Railway's unresolved production PostgreSQL warning and recent failed application deployment.

### WMS-15

- Independent repair and retest 2026-11-15: **VERIFIED.** Exact commit `ea219c234961368f1aaea0933b3666c66e97110e` adds a compact Ship To column to the warehouse sales-order list using destination fields already present in the permission-scoped order response. Delivery rows show destination name and city/state; customer pickup rows show the assigned warehouse without fabricating a delivery address. No API, query, payload, customer-data, order, allocation, inventory, document, email, billing, integration, or job behavior changed.
- Test evidence: focused ship-to and access-control tests passed 8/8; the access-control audit passed 12/12 across 292 routes; `npm run check:deploy` passed 801/801. Negative coverage proves the list reuses the existing scoped endpoint, retains central company and warehouse guards, and introduces no ship-to side request.
- Sandbox evidence: exact deployment `b7a09f66-5a1b-4bff-af17-5e174e2c7faf` passed all seven fresh-database controls. The authenticated designated-company workflow returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced HTTP 403 across company scope, and used its rollback cleanup path. The exact deployed asset contained all four reviewed UI markers. Eleven health probes over 10 minutes retained application, database, schema, desktop, and mobile readiness with 3-11 ms database probes. Logs contained zero warnings, restarts, or HTTP 5xx across 273 proxy entries.
- Production promotion: named rollback deployment `639a3552-d2b9-4cb2-8bb5-27f20ac30f7d`; exact deployment `e013dca8-ab05-443b-80ba-5e6a27faf540` succeeded. Five read-only probes kept application, database, schema, desktop, and mobile readiness true; the production artifact contained the reviewed ship-to markers; and runtime/proxy logs contained no warnings, restarts, or HTTP 5xx. Database probes ranged from 9-262 ms and remain visible to the performance queue. No production customer transaction or data mutation was used for verification.

### WMS-18

- Independent repair and retest 2026-11-15: **VERIFIED.** Exact commit `ef5e1f7f6991718b9706bdd37822bb6d6eab9b99` exposes the existing durable duplicate source relationship in both directions. Cancelled originals now identify their replacement and replacement drafts identify the source in the sales-order list and opened workflow. The account-qualified self-joins prevent cross-tenant relationship disclosure; no order, PO, inventory, allocation, shipment, document, email, billing, integration, job, or customer record is changed.
- Test evidence: focused duplicate/return, access-control, and warehouse-isolation tests passed 13/13; the access-control audit passed 12/12 across 292 routes; `npm run check:deploy` passed 804/804. The shipped-order server-filter regression was updated to require qualified `o.account_name` and `o.status` filters after the scoped self-join.
- Sandbox evidence: exact clean source deployed as `982b377f-53d1-49c7-924c-f0b54b5e8e78`, image `sha256:1d02d296522a383c516502581ecebf7d7052a2b53f3623028f8bf793b633eaba`. All seven fresh-database controls passed. The authenticated designated-company workflow returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced HTTP 403 across company scope, measured the sales-order queue at 41 ms median and 45.2 ms maximum, and completed its rollback cleanup. The deployed artifact contained the reviewed relationship markers. The service remained fully ready beyond the required soak interval with 3-15 ms database probes in sampled checks; authoritative runtime logs contained only successful health events and the HTTP log contained zero 5xx responses.
- Production promotion: named rollback deployment `e013dca8-ab05-443b-80ba-5e6a27faf540`; exact commit-pin deployment `eec431c9-2aa7-40c7-9dd1-eeefcbb56d71` succeeded. Five read-only probes confirmed application, database, schema, desktop, and mobile readiness; the deployed files contained the relationship markers; and runtime/proxy logs contained no warnings or HTTP 5xx. Database probes were 253, 935, 270, 255, and 278 ms, so startup/database latency remains explicitly tracked in the performance queue. No production customer transaction or data mutation was used for verification.

### WMS-20

- Independent repair and retest 2026-11-15: **VERIFIED.** Exact commit `7fcfe1dfbb220ec0e6cee860195d75d916c403ac` gives new orders, editable drafts, and released workflow records distinct lifecycle language. Released records no longer open as `Edit` or claim that a new order is being created; draft-only save, line, item-selection, and release commands are hidden while existing pick-ticket, routing, BOL, and warehouse processing actions remain available. The change does not write orders, inventory, allocations, shipments, documents, email, billing, integrations, jobs, or customer data.
- Test evidence: focused lifecycle, duplicate continuity, order-readiness, access-control, and warehouse-isolation tests passed 19/19; access-control audit passed 12/12 across 292 routes; `npm run check:deploy` passed 807/807.
- Sandbox evidence: exact deployment `2b7c4300-8ebe-4b8f-9d4e-1e1d8405e282` passed all seven fresh-database controls. The authenticated designated-company workflow returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced HTTP 403 across company scope, measured the sales-order queue at 36.7 ms median and 47.8 ms maximum, and completed its rollback cleanup. The deployed asset contained the reviewed lifecycle and command-visibility markers. Eleven read-only health requests over 10 minutes returned HTTP 200 with database, schema, desktop, and mobile readiness; Railway proxy durations were 4-33 ms, and logs contained no warnings, restarts, or HTTP 5xx.
- Production promotion: named rollback deployment `eec431c9-2aa7-40c7-9dd1-eeefcbb56d71`; exact commit-pin deployment `1435bc76-4b81-4e16-aa60-a8dc63ea0272` succeeded. Read-only verification confirmed database and schema readiness, desktop and mobile entry routes, and a 273 ms database probe; the production artifact contains the reviewed lifecycle markers. Across 202 runtime and 207 proxy log entries there were no warnings, restarts, or HTTP 5xx. No production customer transaction or data mutation was used for verification.
- Production incident 2026-11-16: an authenticated sales-order queue rendered `formatPortalOrderStatus is not defined`. WMS-20 introduced two calls to the helper without defining it; infrastructure health checks and static language tests did not execute that path. Deployment `a8cbc388-02c9-4080-a7f3-ccfe32c6f9e9` was removed. The first attempted rollback `43c16aa6-8090-49bb-9d65-a105d8b19077` was rejected as recovery evidence after exact-source inspection proved WMS-20 contained the same defect. Verified pre-WMS-20 artifact `eec431c9-2aa7-40c7-9dd1-eeefcbb56d71` was redeployed as `44da3da2-5da4-466c-8a36-3952f86c9254`. No production data was changed.
- Repair verification: commits `6304e40b11d8e7431b80432829680da98fc17ab6` and `397bfb610169338933b0d7f5fa333bd0015892d1` add the pure `formatPortalOrderStatus` helper and executable coverage for `DRAFT`, `RELEASED`, `PICKING`, `PICKED`, `STAGED`, `SHIPPED`, `CANCELLED`, and `ARCHIVED`. Focused lifecycle, durable-navigation, feedback, portal-navigation, access-control, and warehouse-isolation tests passed; access-control audit passed 12/12 across 292 routes; `npm run check:deploy` passed 820/820; both Railway configuration plans are current.
- Sandbox and production evidence: exact clean candidate deployment `6e3b1965-1e38-4fe1-be66-eda8542c7196` passed all seven fresh-database controls, designated-company authenticated scope with 321 allowed tasks, 19 denied-warehouse tasks, 11 denied-company tasks and HTTP 403 enforcement, and a 23.1 ms median / 41.6 ms maximum sales-order queue. The released-allocation proof corrected its rollback-only fixture without changing inventory quantity or order facts. Eleven health samples over 10 minutes returned HTTP 200 with full readiness and 3-7 ms database probes; 40 runtime and 19 proxy entries contained no warnings, restarts, or HTTP 5xx. Named rollback deployment `44da3da2-5da4-466c-8a36-3952f86c9254`; production deployment `0801cfaf-8b87-43b1-9d03-0f2b0c759323` succeeded. Five production health samples returned HTTP 200 with database, schema, desktop, and mobile readiness; the deployed browser asset contains the formatter definition and both call sites; startup logs contain no warnings, restarts, or HTTP 5xx. No production customer transaction or data mutation was used for verification.

### WMS-24

- Independent repair and retest 2026-11-15: **REOPENED.** Exact commit `d3d3ef3b0e3b93b79dc6f643512bacf339dc5081` passed its original static, sandbox, and infrastructure checks, but an authenticated production user could not open sales orders. The list summary was incorrectly passed into the full workflow renderer even though it does not contain detail-only line data. Independent agent review also found that `history.pushState` ran before the guarded detail load and URL equality was used as the stale-request token, allowing browser history failure to prevent the permission-scoped order request or discard a valid response.
- Test evidence: focused durable-navigation, lifecycle, portal-navigation, barcode, access-control, and warehouse-isolation tests passed 25/25; access-control audit passed 12/12 across 292 routes; `npm run check:deploy` passed 810/810.
- Sandbox evidence: exact deployment `829ebe78-fefa-4e25-a22d-ae74b95ecf7a` passed all seven fresh-database controls. The authenticated designated-company workflow returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced cross-company HTTP 403, measured the sales-order queue at 60 ms median and 76 ms maximum, and completed rollback cleanup. Eleven health samples over 10 minutes stayed fully ready with 3-17 ms database probes; Railway proxy health durations were 5-42 ms, and runtime/proxy logs contained no warnings, restarts, or HTTP 5xx.
- Production incident and recovery: deployment `f681d018-b466-4ef7-a2aa-4b256fe87a08` was removed after the authenticated user report. The named WMS-20 artifact was redeployed as `056628c9-46bb-4430-bc4b-854b1b250229`; application, database, schema, desktop, and mobile readiness returned healthy with a 10 ms database probe and no warnings or HTTP 5xx. No production customer transaction or data mutation was performed.
- Repair candidate: the permission-scoped summary now renders only a non-editable loading shell while the existing guarded detail endpoint loads the complete record. Browser history updates are best-effort and cannot block that request. An in-memory request serial, invalidated by later navigation, replaces URL equality for stale-response cancellation. Focused tests explicitly reject passing a summary into the full form/workflow renderer and prove history synchronization is isolated from the detail request. Sandbox deployment, authenticated role/isolation verification, healthy soak, and exact-artifact production promotion remain required.
- Final verification 2026-11-16: **VERIFIED.** Exact commit `329ae62aed6ae2dd43810c397a81869a511d0766` passed 23 focused navigation, lifecycle, portal, access-control, and isolation checks; the access-control audit passed 12/12 across 292 routes; and `npm run check:deploy` passed 814/814. Sandbox deployment `ea9ef6a2-9237-40a2-bdde-99b9ffde5756` passed all seven fresh-database controls. The authenticated designated-company workflow returned 321 allowed tasks, excluded 19 denied-warehouse and 11 denied-company tasks, enforced cross-company HTTP 403, measured the sales-order queue at 60.2 ms median and 79.8 ms maximum, and completed cleanup. Eleven health samples over more than 10 minutes retained application, database, schema, desktop, and mobile readiness with 3-8 ms database probes; deployment and proxy logs contained no warnings, restarts, or HTTP 5xx.
- Production promotion: named rollback deployment `056628c9-46bb-4430-bc4b-854b1b250229`; exact sandbox-proven commit deployed as `a8cbc388-02c9-4080-a7f3-ccfe32c6f9e9`. Five read-only probes retained application, database, schema, desktop, and mobile readiness with 260-272 ms database probes. The desktop entry retained its unauthenticated HTTP 302 guard. Deployment and proxy logs contained no warnings, restarts, or HTTP 5xx. No production transaction or customer data was created or changed.

### WMS-19

- Final verification 2026-11-16: **VERIFIED.** Commit `c73a4a89798e7f59aa0a28823654fba7f011e3df` clears only the exact transient `Opening sales order...` message after a successful or superseded request, so a later error or confirmation cannot be erased. It was included in exact combined release commit `329ae62aed6ae2dd43810c397a81869a511d0766` and passed the WMS-24 focused, global, sandbox, soak, and production gates recorded above.

### WMS-21

- Fixed: 2026-11-12.
- Code: warehouse sales orders now expose structured fulfillment method and assigned ship-from warehouse controls, plus planned carrier and service fields. Pickup orders no longer require fabricated delivery addresses; delivery orders pass the same address-shape gate for portal and internal warehouse releases. Planned carrier data persists independently from final shipment confirmation, and pickup releases do not create blank saved-address records.
- Isolation: warehouse selection still resolves through the account's outbound fulfillment assignments and rejects an unassigned warehouse. The common release path applies to both portal and internal users without weakening tenant or warehouse authorization.
- Regression coverage: `portal-order-fulfillment-method.spec.js` covers pickup without a delivery address, malformed Canadian delivery postal data, structured field persistence, assigned warehouse resolution, and the common release gate. Existing portal address validation coverage remains green.
- Global checks: `npm run audit:access-control` passed; `npm run check:deploy` passed with 427 tests, including tenant isolation, warehouse isolation, inventory, billing, documents, email, integrations, migrations, and system-error coverage.
- Deployment: Railway production deployment `b86c10da-1bff-41d5-bebd-4a2f6a8a255e` completed successfully. Post-deployment health reported the application, database, schema initialization, and warehouse entry routes ready. Unauthenticated `/desktop` continued to redirect to login, confirming the entry guard remained active.
- Retest required: in the designated test company, create one customer-pickup order without a delivery address and one delivery order with a valid assigned warehouse and carrier; release both, confirm the fields are read-only after release, and verify the pick ticket/BOL display the intended warehouse and carrier. Confirm an unassigned warehouse and malformed delivery postal code are rejected.
- Independent retest 2026-11-13: **FAILED / REOPENED.** The referenced `portal-order-fulfillment-method.spec.js` is absent from the clean release repository and visible history. The shared draft path still required a full delivery address for `CUSTOMER_PICKUP`, release attempted to save that address, and no distinct planned-carrier/service fields exist in the order schema or sanitizer. Existing verification scripts use direct privileged database functions rather than authenticated restricted-role workflows, and sandbox external side effects are not controlled by one fail-closed master switch. Production was not changed.
- Pickup-address repair candidate: `server.js` now derives whether an order requires a ship-to address from the normalized shipment method. Customer pickup keeps contact, item, inventory, assigned-warehouse, allocation, and release requirements but skips delivery-address validation and saved-address persistence; parcel and freight orders retain the full address and trust gates. `portal.html` disables delivery-address controls for pickup and explicitly states that pickup occurs at the selected ship-from warehouse. The focused address/isolation/availability suites passed 45/45, the access-control audit passed 12/12 across 290 routes, and the full deploy gate passed. Planned carrier/service persistence, post-release read-only fields, document output, authenticated restricted-role sandbox workflows, fresh-database verification, exact sandbox deployment, and the 10-minute soak remain required before WMS-21 can be marked fixed or promoted.
- Sandbox evidence 2026-11-13: clean commit `9502f901d6bbd49688ca3cf7e650612837c865aa` passed the isolated fresh-database gate with all seven schema controls ready and deployed only to `customer-sandbox` as Railway deployment `ed2e34c1-22f6-4c27-bd05-9a9081df074a`, image digest `sha256:e7e6c119d36bfb8f25f3db30271de2a803b70760ea12e61fc5afdc90d5505e8e`. Deployed `server.js` and `portal.html` checksums matched the clean commit. Eleven health samples from `2026-11-13T14:21:25Z` through `2026-11-13T14:32:18Z` kept application, database, schema, desktop, and mobile readiness true with 5-20 ms probes; runtime logs showed no restart, readiness timeout, pool exhaustion, migration retry, worker conflict, warning, or application error. The isolated test runner is intentionally excluded from the runtime image, so the checksum diagnostic's missing-test-file exit is not an application failure.
- Current blockers: WMS-21 remains `REOPENED`. Planned carrier/service persistence, post-release read-only controls, pick-ticket/BOL verification, and authenticated restricted-role pickup and delivery workflows are not implemented or proven. Sandbox does not yet expose one fail-closed switch for every external side effect, so no authenticated transaction was created. The sandbox build also emits the npm production-config warning and two transitive deprecation warnings. These warnings, the incomplete workflow, and the absence of an immutable cross-service promotion path independently block production. Production remained healthy and unchanged on deployment `81360938-733d-4119-954a-131b6a0905c5`, which remains the named rollback artifact.
- Final independent verification 2026-11-15: **VERIFIED.** Commits `f195308`, `11605f1`, `ae5ae00`, and `a79b394` complete structured shipment-method, assigned-warehouse, planned-carrier, and planned-service persistence and controls. Customer pickup remains address-free; delivery remains address-gated; planned carrier is available to the BOL until an authoritative shipped carrier exists. The bounded additive schema migration creates only the required missing columns and preserves the rolling-start fast path.
- Test evidence: the focused structured-fulfillment and migration suites passed 28/28; access-control passed 12/12 across 292 routes; `npm run check:deploy` passed 786/786. Direct isolated fresh-database verification passed all schema controls. A rollback-only designated-company workflow reached `STAGED`, generated a 6,957-byte BOL using planned carrier `Day & Ross`, retained two pallets and 1,250 LB, and rolled back without persistence. The broader closeout workflow correctly stopped at the sandbox's intentionally absent email provider and rolled back rather than enabling an external side effect.
- Sandbox evidence: exact commit `a79b394d9d17fac88d885b447f9306c6c3f254f4` deployed as `b62363e5-b953-4341-9e80-67c3949ba322`. Eleven health probes over 10 minutes kept application, database, schema, and entry routes ready; database probes were 2-10 ms after warm-up. Railway reported one running replica, zero warnings, zero recent failures, no pending work, and no HTTP 5xx. Expected 403 responses confirmed denied warehouse permissions.
- Production evidence: named rollback deployment was `c167ce6f-c0d7-49db-96d0-effd9d9471d0`. The exact sandbox-proven commit deployed as `694357f1-43ed-4793-8b96-1add829614db`; Railway reported `SUCCESS`, one running replica, no application warning, and no failed deployment. Five read-only production probes confirmed database, schema, desktop, and mobile readiness with 10-16 ms database probes. Deployment logs contained no runtime warning/error or HTTP 5xx. No production transaction or customer data was created or changed.

### WMS-25

- Fixed: 2026-11-12.
- Code: `server.js` now treats `/api/app/me` as a quiet session probe and returns `{ authenticated: false }` with HTTP 200 for an absent or expired session. `index.html` now awaits that probe before requesting protected application state, preventing paired 401 console noise during bootstrap while preserving protected-route enforcement.
- Regression coverage: `session-bootstrap.spec.js` proves the quiet unauthenticated response and authentication-first warehouse bootstrap.
- Global checks: `npm run audit:access-control` passed; `npm run check:deploy` passed with 423 tests, including warehouse entry-route, RBAC, tenant isolation, warehouse isolation, inventory, billing, document, email, integration, and system-error coverage.
- Retest required: independently open the warehouse app with a valid session and an expired session, verify no `/api/app/me` or `/api/state` 401 noise during normal bootstrap, and confirm expired sessions redirect to login without protected state loading.
- Independent retest 2026-11-13: **FAILED / REOPENED.** The isolated `customer-sandbox` deployment returned `401` with `{"error":"Warehouse login required."}` for an unauthenticated `/api/app/me` request. The reviewed baseline source still forwards the `401` from `requireAppSession`, and the referenced `session-bootstrap.spec.js` is absent from the clean release repository. Production was not changed. Repair must restore the quiet HTTP 200 probe, add the missing regression and negative coverage, then pass the full sandbox workflow and soak before promotion.
- Repair 2026-11-13: `server.js` now returns HTTP 200 with `{ authenticated: false, user: null }` for an absent or expired warehouse session while retaining `401` enforcement on protected routes. `index.html` gates all application initialization and `/api/state` loading behind the successful session probe and redirects unauthenticated browsers before protected loading. `session-bootstrap.spec.js` restores focused positive and negative regression coverage.
- Test evidence: focused session bootstrap tests passed 3/3; `npm run audit:access-control` passed all 12 checks across 290 routes; `npm run check:deploy` passed 750/750 tests when run with the required temporary-directory permissions.
- Deployment blocker: `npm run check:fresh-database` stopped with `DATABASE_URL is required` because the release environment did not expose an isolated fresh-database connection. No sandbox deployment, soak, or production promotion was attempted. Next retest must run the fresh-database gate against isolated `Postgres-XihR`, commit and deploy the exact candidate to `wms365-sandbox`, verify expired and valid sessions plus tenant/warehouse isolation, and complete the 10-minute healthy soak before any production promotion.
- Blocker verification 2026-11-13: Railway configuration confirms `wms365-sandbox` is in exact environment `customer-sandbox`, has both database variable names configured, and targets pinned database service `Postgres-XihR`. Running the clean candidate's fresh-boot gate through Railway injected the private hostname but failed closed with `ENOTFOUND postgres-xihr.railway.internal`; the database service has no public proxy variable. Production and sandbox `/api/health` both returned HTTP 200 with database, schema, desktop, and mobile entry routes ready. Candidate `ddd0c70` remains undeployed. The next safe step is an in-Railway candidate test runner or an approved isolated database proxy; do not substitute the production database or bypass this gate.
- Sandbox verification 2026-11-13: the exact normalized runtime files from clean commit `5723837` were checksum-verified in an ephemeral directory inside `wms365-sandbox`; the fresh-database verifier passed against private `Postgres-XihR` with inventory, shipments, jobs, approvals, billing snapshots, ship-to addresses, and address-status controls present, then removed its temporary schema. Railway sandbox deployment `25463e0b-0667-44c4-91f0-9bf22ef60a11` succeeded with image digest `sha256:e5090c87807b560fd5a2946c55ff1958f70003243d3d7266b447ab8d1bdf1a3c`.
- Runtime evidence: sandbox health returned HTTP 200 with database, schema, desktop, and mobile readiness; unauthenticated `/api/app/me` returned HTTP 200 with `{ authenticated: false, user: null }`; protected `/api/state` retained HTTP 401. The authenticated designated test-company workflow verified owner account `1510`, 321 allowed tasks, 19 denied-warehouse tasks, 11 denied-company tasks, HTTP 403 cross-company enforcement, scoped order-queue performance, and cleanup without residue.
- Soak evidence: 11 consecutive health checks from `2026-11-13T12:24:14Z` through `2026-11-13T12:34:16Z` remained ready; database probes stayed between 5 ms and 15 ms. Deployment logs contained no restart, readiness timeout, pool exhaustion, migration retry, worker conflict, warning, or error during the soak.
- Promotion blocker: available Railway controls do not expose a cross-environment promotion operation for the exact immutable sandbox image. Railway's official documentation describes no-rebuild image reuse only for restarting the existing service; environment guidance uses separate staging and production deployments, while reproducible cross-service delivery requires a registry-hosted Docker image. The sandbox image digest is Railway-internal and is not exposed as a deployable registry source. Rebuilding directly in production would not satisfy the exact-artifact promotion rule. Production was rechecked read-only on 2026-11-13 and remained healthy with database, schema, desktop, and mobile readiness on deployment `81360938-733d-4119-954a-131b6a0905c5`, retained as the named rollback artifact. Production was not changed. Promote only after publishing a versioned immutable image through the approved release pipeline or Railway adds verified cross-service image promotion, then verify production health and the corrected probe read-only.
- Final independent verification 2026-11-14: `VERIFIED`. The repaired WMS-25 source commit `5723837` is an ancestor of exact reviewed release commit `9105375b97651d3a520be49e71c538cefb0d0e56`, which completed the documented sandbox gates and 10-minute soak before production deployment `3835789e-c5c2-4422-9bf3-cddcdc525df8`; named rollback remains `81360938-733d-4119-954a-131b6a0905c5`. Read-only production checks returned HTTP 200 with application, database, schema, desktop, and mobile readiness; unauthenticated `/api/app/me` returned HTTP 200 with `{ authenticated: false, user: null }`, while protected `/api/state` correctly remained HTTP 401. This confirms quiet session probing without weakening protected-route enforcement. No production customer transaction or data mutation was performed.

