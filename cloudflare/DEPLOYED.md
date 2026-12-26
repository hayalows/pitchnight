# Offscript deployed versions

Verified 26 December 2026. Each Worker serves its listed exact version at 100% traffic. The recovery refinement adds branded Finder/recovery layouts and a concise, single-open help accordion. All 31 public+Pass modules match the checked source; their bindings and compatibility settings are unchanged. The test checkout Worker is unchanged. No real charge, recovery-code submission, booking mutation or guest access was made during this release.

| Surface | Active Cloudflare version | Exact source |
|---|---|---|
| Public site | `03e49ed4-648e-4f52-bb16-2c70f02f1606` | [Final public source](releases/2026-12-26-recovery-faq/site) |
| Pass and Team | `874c3e8a-a5af-4b90-b8a7-c503a1ddd64a` | [Final Pass source](releases/2026-12-26-recovery-faq/pass) |
| Test checkout | `a3ea6b37-dfe0-4b74-b941-6f0a3f37e64b` | [Commercial audit source](releases/2026-12-26-commercial-audit/stage) |

[Recovery FAQ notes and reproduction](releases/2026-12-26-recovery-faq/README.md) · [Exact source manifest](releases/2026-12-26-recovery-faq/manifest.json) · [Production evidence](releases/2026-12-26-recovery-faq/qa/production.json). Previous [navigation-only change](releases/2026-12-26-public-menu/README.md) and [interim recovery design](releases/2026-12-26-recovery-design/README.md) remain archived. The interim Pass candidate was not activated.

To roll back this release, restore Pass to `93abf669-1eaa-4031-9542-1f6e440fe288` first, then restore the public site to `59ab3cbd-80f8-4e69-9dea-9d68daa69a49` (interim branded Finder) or `c1aff5ef-e045-4fd7-8217-8e93cd3bf41e` (previous menu-only update). Do not alter payments.

Paystack remains in test mode. Test bookings do not send email or WhatsApp; the Resend simulator is unchanged. Real provider payment/cancellation/refund/settlement acceptance remains unverified. The browser replay used mobile and desktop sizes, not a physical iPhone.
