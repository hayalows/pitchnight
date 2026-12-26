# Offscript deployed versions

[Commercial audit remediation release](releases/2026-12-26-commercial-audit/README.md) · [exact module manifest](releases/2026-12-26-commercial-audit/manifest.json)

Verified 26 December 2026: each production Worker serves its listed exact version at 100% traffic; all 49 modules matched the release manifest. Existing binding/runtime settings unchanged.

- [Pass and Team v77](releases/2026-12-26-commercial-audit/pass) — 93abf669-1eaa-4031-9542-1f6e440fe288
- [Test checkout v23](releases/2026-12-26-commercial-audit/stage) — a3ea6b37-dfe0-4b74-b941-6f0a3f37e64b
- [Public site v42](releases/2026-12-26-commercial-audit/site) — 7a762294-8444-45a4-8688-dd4d3ce27175

Paystack remains in test mode. Only the Resend simulator receives automated test confirmations. Real payment/cancellation/refund/settlement acceptance remains unverified. The previous [sharp-corner release](releases/2026-12-23-sharp-corners/README.md) preserves rollback versions.
