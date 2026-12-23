# Offscript Paystack rehearsal
Unified guest roster for demo-001 and demo-002. Automatic OAGO reservations, group refresh and seat moves. Next change requested: buyer contact and name capture, preferences or private choice before seating. Existing seats must be preserved.
Verify with node cloudflare/tools/verify-release.mjs cloudflare/releases/2026-12-23-pass69-test16-site40/manifest.json from the repository root.
Run node test.mjs in this directory with Node 24. For a simulated checkout run node test.mjs serve and python browser.py 390 or 1366 with Playwright and Chrome. Restart the fixture between tests.
The fixture uses fictional contacts and simulated provider responses. No live payment credentials or customer records are included.
