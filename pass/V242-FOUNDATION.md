# V2.4.2 Foundation candidate
Base: verified V2.4.1 Command (706ceac). Nine public asset bodies preserved from its archived bundle.
Operational audit history is now a bounded recent-history window; older records are evicted when full. Durable archival is a separate follow-up.
Guest writes are throttled, repeated blocks are idempotent and unrelated blocks do not reset the plan. Rotation issues a new session cookie, invalidates old credentials and advances the generation.
Large group optimization is iteration-bounded, not guaranteed to finish within any particular Cloudflare CPU limit. Existing Connection schema declaration corrected to match production BIGINT. Pass CSP permits the intended Google Forms frame.
Guest and staff WebAuthn, SQLite and PostgreSQL-dialect checks, schedule corrections, concurrency, key access and saturated audit PostgreSQL fixture passed. No real data used.
Transport configuration hardened separately. No changes to marketing or Connection Worker deployed by this candidate.
