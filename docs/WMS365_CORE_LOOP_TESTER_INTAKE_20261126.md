# Core-loop tester intake: November 26, 2026

Source: `core-loop-builder-brief-2026-11-26.md`, reported baseline
`C89A86BF`, SHA-256
`D0D263E593CB6C2F8349FCC071F7334FB31BDE452BDD1050435588DCD2D7906E`.
Tester observations are reproduction leads, not blanket proof of current
production state or authorization to run tests there.

## Reported P0s

- **#30 / #37, customer entry:** Independently verify consistent feature flags,
  an active portal user, subscription access, and portal navigation for PO/SO
  entry and history. Existing portal order, inbound, and tracking APIs mean
  a missing menu is not evidence that the workflow is absent. The designated
  sandbox login was verified only after enabling Customer Portal and no-charge
  access for that sandbox company; this is not a production sign-in diagnosis.
- **#22 / #35 / #38, receiving:** On the designated company, reproduce default
  bin persistence, purchase order reopen, the reported silent receipt, and
  checked-in cancellation. Preserve shared-bin and cross-warehouse protections.
  A dedicated bin must be valid, scoped and pickable as appropriate; avoid
  creating generic production bins from tester notes. Do not cancel a completed
  receipt to satisfy the tester's wording about cancellation at every status.
- **#33, packing-slip quantity:** Source inspection confirms the renderer uses
  `line.quantity` without a post-shipment override or shortage note. Test a
  persisted 2-of-3 shipment, a zero-confirmed line, full and pre-shipment slips,
  and multi-warehouse output. Draft and pre-ship document behavior must not be
  overwritten by shipped quantities from another warehouse.

## Related findings

- **#36:** The cited live order already reached STAGED after the bulk-bin release.
  Do not reopen or mutate it based on the brief. Retest persistence and recovery
  independently with a sandbox fixture.
- Keep #28 (BOL actual quantities), #32 (availability parity), #11 (discard
  dialog), #6/#19 (list/search completeness), and missing-recipient visibility
  as separate work. Keep #39/#40 and keyboard/UI cleanup separate from P0 fixes.
- Test completion timestamps, proof and document visibility from both roles.
  Verify parcel and freight workflows without external email, billing or carrier
  effects. Portal invoice visibility may use synthetic records in sandbox.
- The tester's billing acceptance is not permission to enable real invoice
  creation or emailing. The Alcona/EMO [handoff](ALCONA_EMO_BILLING_HANDOFF_INTAKE.md)
  still governs its historical exclusions, pricing, approval and sends.

## Retest criterion

Use only `CODEX PORTAL SYSTEM TEST` (owner ID 1510) on isolated
`customer-sandbox` / `Postgres-XihR` for transactions. Replay the brief's six
checks: portal PO/SO entry; default-bin receipt and putaway; full parcel shipment
and document; short shipment and shortage evidence; LTL proof closeout; and
portal completion, invoice visibility and draft cancellation. Record each result
under its individual defect. Do not call the loop complete until all six pass.
Live verification remains read-only.
