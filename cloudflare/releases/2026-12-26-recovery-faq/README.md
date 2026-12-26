# Offscript: branded recovery with concise help

This is the final owner-directed refinement of the public Finder and dedicated event private-code pages. It adopts the same logo, header/menu, fonts, sharp-corner paper/ink/yellow styling and footer as the existing event page. Help questions are native details/summary controls: initially closed, one open at a time, keyboard and touch accessible, with motion disabled for reduced-motion preferences. A small external fallback groups the named controls on browsers without native single-open support. Core action cards, code distinction, test-confirmation limitation and privacy warning remain visible.

The menu's existing order elsewhere is unchanged. No real event, payment, access, recovery credential format, or configuration changes were made; the exported original recovery client, Guide and native return form are byte-identical. The original protected dedicated recovery route keeps the exact CSP, private/no-store, and no-referrer behavior. The new stylesheet and enhancement are served same-origin from the public worker (`/offscript-recovery.css?v=2`, `/offscript-recovery.js?v=2`) without any guest data or API calls. The real event scope remains exactly as before: only eligible public rehearsal checkouts appear in the Finder.

## Release
Exact 31 module SHA-256s and version IDs: [manifest.json](manifest.json). Live status: [cloudflare/DEPLOYED.md](../../DEPLOYED.md). This follows the [interim visual source](../2026-12-26-recovery-design/) (public landing active temporarily; its Pass candidate was never activated). The tested sample is synthetic Demo-001, with no production private-code submission or order. Deploy public Worker first, then Pass. Rollback Pass first to `93abf669-1eaa-4031-9542-1f6e440fe288`, then site to `59ab3cbd-80f8-4e69-9dea-9d68daa69a49`; the test checkout Worker stays unchanged.

## Reproduction
From this release directory with Node 22+ and Python Playwright + Chromium:
- `node --test qa/route.test.mjs` (7 route/security checks).
- `python qa/verify.py` (17 route/viewport cases, with localhost fixtures only).
- `python qa/desktop.py` (1280 and 1440, four cases).
- `python qa/motion.py` (390×844, both routes with normal motion).
Set CHROMIUM_PATH to a local browser executable if needed. The sample private code and outcome bodies are synthetic only; no legitimate codes or private data are in the tests. All code requests are intercepted by the sample local test and never sent to Offscript production.

Results: existing public suites 22/22 and 24/24; recovery routes 7/7; browser 17+4+2 passed. The tests cover Enter/Space, one-open/collapse, 320/375/390/430 mobile, short landscape and 1280/1366/1440 desktop, empty/unavailable/multiple events, and unchanged synthetic recovery validation, outages, rate limits, mismatch and matching event results. Physical iPhone/real-money acceptance are still outside this test's scope.
