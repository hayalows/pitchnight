# Offscript deployed versions

Verified 26 December 2026. Each Worker is serving its listed version at 100% traffic. The public-menu release changed only the public site's three navigation-related modules; all nine public Worker modules, bindings and compatibility settings match the verified candidate. Both other Workers stayed on their previous versions.

| Surface | Active Cloudflare version | Exact source |
|---|---|---|
| Public website | `c1aff5ef-e045-4fd7-8217-8e93cd3bf41e` | [Public menu](releases/2026-12-26-public-menu/site) · [manifest](releases/2026-12-26-public-menu/manifest.json) |
| Pass and Team | `93abf669-1eaa-4031-9542-1f6e440fe288` | [Commercial audit: Pass](releases/2026-12-26-commercial-audit/pass) |
| Test checkout | `a3ea6b37-dfe0-4b74-b941-6f0a3f37e64b` | [Commercial audit: payments](releases/2026-12-26-commercial-audit/stage) |

[Public-menu release notes and test instructions](releases/2026-12-26-public-menu/README.md) · [live verification](releases/2026-12-26-public-menu/qa/production.json). The previous [commercial audit release](releases/2026-12-26-commercial-audit/README.md) keeps its exact source and [manifest](releases/2026-12-26-commercial-audit/manifest.json). The immediately previous public Worker is `7a762294-8444-45a4-8688-dd4d3ce27175`.

Paystack remains in test mode. Only the Resend simulator receives automated test confirmations. Real payment/cancellation/refund/settlement acceptance remains unverified.
