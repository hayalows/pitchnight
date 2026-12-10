# OffScript V2.4.1 Command — release candidate
Status: not deployed until new staff-specific cryptographic and browser checks pass. Base is verified V2.4 guest release, commit 01fd695a6cd60b2036c4c839aac60695cabd8a2f, Cloudflare version 028519ba-6bcd-48c3-9031-1cb495132d8f.

- Optional staff passkeys separate from guest credentials, native user verification, up to five, username/password fallback.
- My security dialog, credential removal, active-session listing and sign-out of other sessions; recent passkey/session changes (last 30).
- Lock signs out the current session server-side, retaining event link. Existing Event Director, roles and event workspace remain.
- Password confirmation for enrolling/removing credentials, revoking sessions, and five-minute session-bound confirmation for selected owner actions and finance-entry if the account has enrolled a passkey. This is fresh password verification, not a mandatory second factor. No forced passkey migration.
- Owner recovery and disabling an account clear staff credentials and retire existing sessions. Role updates retire prior sessions. No standalone short PINs, new recovery-code bypass, session-specific device fingerprinting or password removal. Owner recovery remains as before; secure recovery codes and delegated non-owner recovery need separate design.
- No schema changes, uses existing durable staff config CAS, claim-limit nonce markers, and session store. Exact origin and required user verification. Credential management requires password; user must not enroll a shared device.
- Build: npm ci --prefix pass; node site/build.mjs; node pass/releases/capture-command-base.mjs; PASS_COMMAND_ASSET_BASE=pass/releases/v2.4.1-assets-base.json node pass/build-edge.mjs.
- Gates: new SQLite/PostgreSQL-compatible ES256 API tests, existing staff and guest regression, Chromium virtual authenticator UI rehearsal, verify preserved live asset bodies and release hash, then Cloudflare version upload and live read-only/negative smoke checks.
- Physical iPhone/Android and independent review remain outstanding. No real staff account or attendee data used in tests. Separate main-site source consolidation deferred.
