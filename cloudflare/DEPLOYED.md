# Offscript: deployed versions

Cloudflare runs three separate Workers. At the 23 December 2026 snapshot, the production **Pass/Team** Worker was v67, the isolated **test checkout** Worker was v14, and the public **site** Worker was v40. The three numbers are Cloudflare Worker versions, not a single app version.

| Component | Version | Cloudflare version ID | Source |
|---|---:|---|---|
| Pass and Team | 67 | `9a38970f-6a39-46d2-bd23-8d092299f93e` | [Pass modules](releases/2026-12-23-pass67-test14-site40/pass) |
| Isolated test checkout | 14 | `56f656c5-7a1e-413e-9ebd-9db6031f6e62` | [Test checkout modules](releases/2026-12-23-pass67-test14-site40/stage) |
| Public marketing and Events | 40 | `4033d46d-70dc-4ef1-a1cb-1a20e09ff14e` | [Public site modules](releases/2026-12-23-pass67-test14-site40/site) |

[Snapshot and verification instructions](releases/2026-12-23-pass67-test14-site40/README.md) · [Versioned byte manifest](releases/2026-12-23-pass67-test14-site40/manifest.json)

**Payment mode: test.** Public visibility of an event is separate from collecting real money. Do not infer that later local builds, live payments, or a deployment change are active just because they exist in this repository.
