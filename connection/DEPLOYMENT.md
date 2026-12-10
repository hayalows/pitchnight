# Connection Lab v0.1 deployment

Live: https://offscriptgh.com/connection/
Dedicated Cloudflare Worker: offscript-connection. Routes: offscriptgh.com/connection, /connection/* and /api/connection/*.
Neon project: offscript-connection, AWS London. Restricted connection_app role. Secrets DATABASE_URL and HOST_KEY configured only in the Worker. The host key is in a private user-profile file outside Git. Never publish or copy it into logs or documents.
Build: node connection/build-edge.mjs; deploy edge.generated.mjs as a module Worker. This Worker is independent of the parent site and existing analytics/subscriber Worker.
Schema: connection/schema.sql with PostgreSQL BIGINT expires_at. Hourly cron removes expired records; access expires after 48 hours. The cron schedule is configured; future scheduled execution has not been observed.
Testing: node connection/tests/engine.e2e.mjs; node connection/tests/room.e2e.mjs; run Python browser.e2e.py with OFFSCRIPT_TEST_URL=https://offscriptgh.com to validate public UI. neon-live-fixture.e2e.mjs expects a short-lived, synthetic room seeded by the database owner; do not run it with real attendee room IDs. Actual production verification (9 Dec 2026): public browser tests 3/3, real PostgreSQL-backed synthetic room API scenarios 5/5; host room creation with organizer key not yet tested live. No actual attendee data imported.
Production release remains a low-visibility pilot: no new main site navigation or production Worker modification. Before a real event: verify host creation, browser host/guest live workflow, 50â€“200 attendee load, privacy notice, accessibility and organizer security review. Monitor Neon free-plan quotas. The local D1-backed integration is experimental and should not replace the deployed dedicated Neon Worker without review.


## v0.9.5 regression repair
The room suite now compiles the exact production Connection module using
the build script's --stdout option and calls its exported fetch handler.
It exercises the actual routing, environment mapping, engine, and Neon
HTTP adapter; the external HTTP boundary is replaced by an isolated
in-memory SQLite fixture. No real credentials, upstream calls, or
production data are used. All original eight cases are retained, with
additional route and scheduled-expiry checks. Failures stop the suite
rather than cascading from uninitialized fixtures.

Use npm run check:connection for engine and room checks, npm run check
for all local regression suites, and npm run check:release (after
npm ci --prefix pass --ignore-scripts) for a full build plus Pass
generated-bundle stress checks. GitHub Actions runs the release check
on pull requests and pushes to the v0.9.5 branch. This workflow does
not deploy or configure branch protection. Real PostgreSQL behavior,
physical devices, authenticated production rehearsal, and independent
security review remain separate release gates.
