# v1.0 matching pilot: local comparison

Date: 2026-12-10 UTC. Candidate: `feature/pass-v10-pilot` with this report's changes to `seating-engine.mjs` and `intelligence-v095.mjs`; baseline: `326f2e65320f7128ea2767a4490224c3a5417b63`. Environment: Windows, Node v24.16.0, synthetic guests, local disposable SQLite for API checks. No production or participant data.

## Scenario and method

Run `node pass/tests/v10-seating-comparison.e2e.mjs` from the repository root. It loads the pinned v0.9.5 seating solver, then tests the same 30 fictional fixtures against both implementations: 20, 50, 80, 120 and 200 guests; three seeds; mixed consent and fully private profiles. Both implementations use the current shared compatibility graph. Each fixture warms both solvers and measures three alternating runs; case timing is the median. Assertions require every guest seated exactly once, no blocked pair in a row, no compatible-neighbor coverage regression, private interest invariance, and zero anchors for private profiles. Fixtures are in memory and need no cleanup. The test prints the full JSON report; redirect it locally to retain individual case timings.

Observed result: **30/30 passed; 11 improved, 19 tied, 0 regressed.** Across the 15 mixed fixtures, consenting guests with a compatible adjacent guest rose from **1,053 to 1,102**. The sum of per-case median solver times was **412.91 ms before, 502.67 ms after**. This is a quality gain with a roughly 22% direct-solver timing cost in these fixtures; medians are local diagnostic timings, not Worker CPU or live latency.

Run `node pass/tests/seating-benchmark.e2e.mjs` for the HTTP Worker handler and disposable SQLite adapter. The five mixed fixtures assigned all guests and reached eligible coverage of **16/16, 40/40, 64/64, 96/96 and 160/160**; five private fixtures had zero anchors, maintained deterministic assignments after private interest changes, and all blocked-row assertions passed. HTTP fixture timings ranged from 19 to 163 ms, including request handling, storage and cold start effects.

Run `npm run check` for the design, Connection, and Pass regression gates. It passed. Run `node pass/tests/v095-linked-stress.e2e.mjs` for 1,000 synthetic seating cases and six linked seating/group cases. It passed: 20,984 guest assignments, zero blocked violations, zero reported no-plan cases; 91 seated-neighbor repeats before group diversity search and 72 after. The E2E harness uses local SQLite or an isolated SQLite HTTP fixture at the Neon HTTP boundary, not live Neon. No browser or physical event rehearsal is established by these matching checks.

The recommendation change accepts a canonical pair-key encounter set (`smallerId|largerId`), favors an unseen guest by 0.02 score points, and omits reciprocal matches already shown separately. One-sided incoming signals remain absent from ranking. Full recommendation behavior through the guest dashboard depends on the Worker passing published encounters; verify that integration in the same branch before release.

## Seated-neighbor prefilter follow-up

Run `node pass/tests/v10-group-prefilter.e2e.mjs` from the repository root. It loads the pinned prefilter revision `9d2bd3dc18c062e32d7177753d54eec2e0f6515d`, creates six 20–200 guest fixtures, derives seat-neighbor pairs from the seating solver, and compares identical four-round group planning inputs. It warms both versions, alternates call order across three measured runs, and asserts exactly equal schedules and metrics. All **6/6 passed**. The summed per-case median group-planning times were **707.48 ms before, 564.17 ms after**. Four cases reduced seated-neighbor repeats and two were unchanged in both versions; the prefilter did not change any output. This is local algorithm timing, not production Worker CPU.

After the prefilter, `npm run check:pass` passed all Pass API, staff authorization, Director/seating, and 1,000-case linked stress checks. `node pass/v095-group-evaluation.mjs` also passed its 34 group comparison cases. Both test harnesses use fictional in-memory or disposable data and require no cleanup.
