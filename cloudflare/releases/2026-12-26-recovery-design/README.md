# Offscript branded Pass recovery

This release only changes the two dedicated recovery pages and their presentation asset. It does not change the already-deployed menu order, catalog classification, credential format, guest authentication, Pass data, staff permissions, payment processing, or test mode. No guest was opened or order placed during production smoke testing.

## Public visitor journey

- The same Offscript site header, logo, menu, typography, palette and footer used on event pages now appear on the recovery screens.
- The branded Finder card links to each eligible public rehearsal event. It uses the same classification and routing as before; privately listed/draft and unsupported real events are still excluded. Empty and unavailable states are explicit.
- Choose an event and enter the existing 16-character private code. The form, private-code request path and validation semantics are unchanged. The short entry code is for staff at the door. First-time individual guest links and later recovery are distinct.
- The event recovery form links back to the event list and provides concise help. No private credentials appear in the page or query string. Existing restrictive CSP is retained: styles are a first-party public CSS asset at /offscript-recovery.css?v=1, so no inline CSS permission was added.

## Exact sources
See [manifest.json](manifest.json) for the exact 31 module hashes, prior versions, and candidate version IDs. Live activation is recorded in [cloudflare/DEPLOYED.md](../../DEPLOYED.md). Prior complete sources: [public menu](../2026-12-26-public-menu/) and [commercial audit](../2026-12-26-commercial-audit/). Deployment order is public marketing Worker first (serves shared static stylesheet), Pass Worker second. Rollback reverses that order: Pass back to `93abf669-1eaa-4031-9542-1f6e440fe288`, then public site `c1aff5ef-e045-4fd7-8217-8e93cd3bf41e`. The test checkout Worker remains `a3ea6b37-dfe0-4b74-b941-6f0a3f37e64b`.

## Verification and reproduction
Node 22+, Python Playwright, installed Chromium. From this release folder, run `node --test qa/route.test.mjs`, then `python qa/verify.py`. The latter starts a local fixture server; the fake code is intercepted on localhost and never sent to production. Images and browser results are local. Set CHROMIUM_PATH to use an installed Chromium.

- Previous public regression suites: 22/22 and 24/24.
- Recovery route/security suite: 7/7.
- Browser replay: 17 route/viewport cases; 320×568, 375×667, 390×844, 430×932, 390×520, 844×390, 1366×768, plus empty/unavailable/multiple listings. Included local synthetic short private code, network outage, 429, wrong-event and matching-event results. Physical iPhone and real Paystack payment were not tested.
- [Frozen browser evidence](qa/verify.json).
