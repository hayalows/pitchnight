# Offscript public menu refinement

**Worker:** offscriptgh-site, candidate c1aff5ef-e045-4fd7-8217-8e93cd3bf41e (previous live version 7a762294-8444-45a4-8688-dd4d3ce27175). Check [the live release index](../../DEPLOYED.md) for activation status.

The global primary menu is Home, About, Events, Memories, Join us. Under Get on the list are Find my Pass, Prop Studio (the original tool’s name and destination), and Email us. The original Connection Board and Pitch Night remain available within the original event, not as global navigation. Event-specific ticket, archive and recovery actions were not removed. The Demo event sheet now matches the public pages on phones. Desktop top navigation no longer lists Pitch Night 001; the logo links home. No sales or payment service changed.

The [manifest](manifest.json) identifies all nine exact deployable module files under site/. Only detail-template.mjs, original-marketing.js and public-ux.mjs changed from [v42](../2026-12-26-commercial-audit/site). Runtime/bindings matched byte-normalized Cloudflare version metadata before activation. Roll back by routing 100% of this Worker alone to its previous version shown above.

## Reproduce

With Node 22+, Python Playwright and its Chromium browser installed, run `python qa/menu.py local`. Set CHROMIUM_PATH to use a system Chromium. The local test does not create an order. It uses a synthetic event and tests a local Worker plus the earlier public release for layout comparisons. The repo root or closest package must interpret the baseline worker.js as an ES module (Node 22+ syntax detection also supports this). `python qa/menu.py live` is a read-only browser smoke on public routes, no buying or registry mutations. Tested 9 routes at 320×568, 390×844, 844×390 and 1366×768; 36/36 passed, in addition to the existing 22+24 checkout, catalog, camera-free navigation and other public Worker regression checks. [Cases](qa/local-route-evidence.json).

Known non-regression: the privacy page body is 413px in both versions at a 320px viewport; the menu fits and all menu links pass hit-target checks. Physical iPhone not tested in this run.
