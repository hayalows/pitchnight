# Offscript Worker snapshot: Pass 67 · test checkout 14 · site 40

These are the ES modules used by three independently versioned Cloudflare Workers. Each manifest entry identifies the immutable provider version, its startup file, and the byte count and SHA-256 of every source module. The marketing worker includes the underlying site as well as its event catalogue adapter. The wrapper alone is not the complete website.

`pass/` handles the original Pass and Team experience. `stage/` is the isolated Paystack **test** checkout. `site/` handles the public site and catalogue. An original guest and a test pass are not interchangeable.

## Provider comparison

On 23 December 2026, the downloaded multipart module bodies matched this manifest one-for-one: **39/39**, no missing or extra modules. Each Worker's version was serving 100% of its traffic both before and after its content was read. This is a point-in-time verification, not a claim that production cannot change.

| Worker | Modules | Source bytes |
|---|---:|---:|
| Pass / Team v67 | 15 | 2,582,341 |
| Test checkout v14 | 16 | 2,136,598 |
| Marketing / Events v40 | 8 | 1,385,237 |
| Total | 39 | 6,104,176 |

## Verify the snapshot

From the repo root:

    node cloudflare/tools/verify-release.mjs cloudflare/releases/2026-12-23-pass67-test14-site40/manifest.json

This reports missing, extra or changed module files. The check runs offline with standard Node.js and makes no changes. Matching a digest establishes that the stored file matches the manifest, not that the snapshot is still receiving traffic. To check traffic, compare each current Cloudflare deployment’s version ID and traffic share with the manifest.

## Reproduction boundary

These are deployable module *sources*, not a clone of the deployment environment. A laboratory Worker would also need matching runtime dates/flags, service-entrypoint mappings, test-only storage and the corresponding schema. No live bindings, environment secrets, database records, registered guests, customer receipts, or order/pass codes are included. Never attach test checkout to a real event’s database or replace test keys with live keys. This snapshot has no automatic deployment hook.

Use an additive new version folder and update the current pointer only after Cloudflare confirms the release. Do not edit a historic file in place or treat an unreleased candidate as deployed. Asset bytes outside these module files, Cloudflare account configuration and database migrations are not verified by this source manifest.
