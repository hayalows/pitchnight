# V2.4.2 Foundation candidate
Base: verified V2.4.1 Command (706ceac). Nine public asset bodies preserved from its archived bundle.
Operational audit history is now a bounded recent-history window; older records are evicted when full. Durable archival is a separate follow-up.
Guest writes are throttled, repeated blocks are idempotent and unrelated blocks do not reset the plan. Rotation issues a new session cookie, invalidates old credentials and advances the generation.
Large group optimization is iteration-bounded, not guaranteed to finish within any particular Cloudflare CPU limit. Existing Connection schema declaration corrected to match production BIGINT. Pass CSP permits the intended Google Forms frame.
Guest and staff WebAuthn, SQLite and PostgreSQL-dialect checks, schedule corrections, concurrency, key access and saturated audit PostgreSQL fixture passed. No real data used.
Transport configuration hardened separately. No changes to marketing or Connection Worker deployed by this candidate.

## Production promotion
2026-12-10 22:52:11 UTC: Cloudflare offscript-pass build 23, version cd2576be-afcb-4be2-bfff-c55476d28251, deployment ba6bc0b8-c93f-4f3d-ac3b-f9af6607813a, 100% traffic. Rollback: 01b3a366-22ea-4d34-856b-e6159d351559 (V2.4.1). Source commit 4e204df4be63c6b971241cb0775ebe381601e549; exact SHA256 ea314839ca228a922665f3e912680d310f7a53b1312b66a9ce1af2448e6894ee. All seven secret bindings inherited and verified. Live HTTP redirected 301, seven public paths returned 200, guest/staff Pass HSTS and frame-src checked, unauthenticated staff status returned account:null. Local 200-person/12-round bounded planning fixture took 3536 ms; no production stress test or physical biometric rehearsal. Main-site/Connection Worker, WAF, durable archival, DNS/email and recovery policy changes remain outside this release.
