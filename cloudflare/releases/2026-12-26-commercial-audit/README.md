# Offscript commercial audit remediation, 26 Dec 2026

Source is the exact version-hashed Worker bundle. The three version IDs in `manifest.json` were uploaded and verified against all 49 modules, preserving runtime and bindings. The original active versions v41 (site), v76 (Pass), v21 (test stage) are the rollback anchors. Stage v22 was a superseded inactive intermediate. No real payment, data schema, or admission changes were authorized or made by this release.

## Verification
See the release report in the shared audit folder for the audited findings, Team settings and test ledger reconciliation. Independent checks included existing browser routes and QR decoding, price/stock/promo/restoration, payment cancellation and transient DB failures, stale responses on receipts, private recovery, mobile navigation, consent withdrawal, and aggregate rehearsal money. All browser fixtures were local and synthetic. Physical iPhone/Android, real Mobile Money, refunds/settlement, owner/legal booking policy and original footer-on-fresh-iPhone symptom remain external acceptance requirements. Real payments remain disabled.

The prior code was pinned to d0c22b902e259e9efd14c5419323363ff5ab19a4; old release is preserved. `manifest.json` gives the exact module, byte count and hash for each worker and each new version. Use the Cloudflare version history to confirm active traffic; no traffic activation should be inferred from code existence alone.
