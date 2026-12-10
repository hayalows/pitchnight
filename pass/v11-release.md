# OffScript Pass v1.1 Pilot: Live Reliability

Base: v1.0 source 55ce7cff5804c81c39e719048fb9971a890519d8. Scope: repair the fifty-person rehearsal findings, test second-order contention, preserve event state and previous engine improvements. Existing design tokens, privacy boundaries and manual payments remain. No schema migration.

## Changes
- Vote: atomic JSON update to the current event row, guarded by poll ID, live status, expiry, current session hash, attendance, revocation, event schedule and rehearsal state. Maintain legacy current-poll mirror and increment the event version. Same vote replaces the previous choice; private responses never include aggregate counts.
- Claim: atomic one-time token consumption, session creation and audit append; guard claim hash/expiry, revocation, guest identity and audit capacity. Existing compare-and-swap writers see the new version and cannot discard the mutation.
- Rate limits: atomic counter result, 240 claims per event/network/minute and 12 per pass/network/minute; staff authentication remains 8 per action/network/minute. Claims require an independent random 192-bit token. No unbounded retry; bounded staggered retries only for confirmed version conflicts. Existing rate-limit storage and hourly expiry retained.
- Admission: optional doors-open timestamp in Ghana time; default is midnight on the scheduled date. Early scans and live actions fail closed. Dated and undated legacy events supported. Date/opening time locked after first admission; end cannot precede an existing check-in. Director gives preparation guidance before opening.
- Round expiry: no old group or timer after expiry; explicit late arrival waiting message. Manual host review and published history retained.
- UI: initialize scanner confirmation state (previously undeclared); two-step manual admission; compact mobile heading, QR before seat for unadmitted guests and seat first after check-in, unanswered questions prioritized, saved vote feedback independent of refresh, seat legend and highlighted search. Staff check-in pane displays opening schedule.
- Second-order checks: concurrent profiles, same-network claims, duplicate claim race, close-vote race, multiple polls, refunds and recovery.

## Evidence (10 December 2026)
- v1.0 exact prior rehearsal: 12/48 immediate votes, 36 retry responses, 2329 ms including manual retries. v1.1 final 48/48, no retries, 756 ms in final local run. Full event: 705 requests, 14 stages, 50 fictional registrations, 48 admissions, 4 late arrivals, 2 no-shows, 4 rounds. 48 published seats unchanged; 41/41 pre-event consenting guests with compatible neighbour; no repeated pairs in the individual planned schedule sets. All four originally recorded findings resolved. SQLite p50 13.4 ms, p95 287.23 ms, max 752.39 ms; these timings include local harness workload, not production latency.
- Final generated-bundle release command passed, including 1000 seating cases, 20984 assignments, zero blocked violations; 200 claims in four shared-IP bursts of 50 (all accepted), 50 simultaneous profile saves (all accepted), 350 votes in bursts of 50/100/200 (all accepted), per-pass throttle retained.
- Embedded PostgreSQL (PGlite) with actual production SQL dialect, fictional snapshot, parameters stringified like Neon adapter: 50 simultaneous claims accepted, 50 audit entries, duplicate-token race yielded one success and one 401, 48 simultaneous votes accepted, stale vote after forced close rejected, legacy poll mirror and multiple polls, revoked/no-show denial. Not a live multi-connection Neon load test.
- Chromium 360/390/768/1280 viewport geometry, preparation, live and completed stages passed; actual manual 49th admission on copied live snapshot, staff poll publication/guest vote, Passport, finance review, QR precedence and question ordering. Final rendered images inspected. No physical phone camera tested.
- External reference: PostgreSQL transaction isolation (READ COMMITTED concurrent UPDATE re-evaluates current row predicate), https://www.postgresql.org/docs/18/transaction-iso.html ; PostgreSQL jsonb_set https://www.postgresql.org/docs/13/functions-json.html ; SQLite JSON functions https://www.sqlite.org/json1.html .

## Reproduce
From repo root: npm ci --prefix pass --ignore-scripts; npm run check:release.
node pass/tests/v11-rehearsal.e2e.mjs (writes fictional fixtures to new temporary folder; optionally set PASS_REHEARSAL_DIR to a fresh directory).
For embedded PG, install @electric-sql/pglite in an isolated temporary directory and set PASS_PGLITE_MODULE to its module file URL, PASS_REHEARSAL_DIR to the prior run output; node pass/tests/v11-postgres.e2e.mjs. Do not commit the SQLite snapshots or session JSON files, even though all are fictional.
Local browser driver and screenshots saved in C:/Users/USER/offscript-v11-reliability/rehearsal-20261220. Browser stage copies keep original fixture unchanged.

## Limits
Still a private pilot. The atomic mutations still serialize on the event row, avoiding optimistic retry storms but not eliminating all row contention. Profile and other state writes still use bounded CAS. Actual Neon network/load, physical camera and independent staff rehearsals remain required before public event readiness. No claim of infinite throughput or formal security certification. No real bookings or payments mutated.
