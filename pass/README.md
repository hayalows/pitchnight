# OffScript Pass pilot

Manual payment verification only. The WhatsApp button becomes active on a valid phone number and opens the chat using wa.me. After issuance the message can be copied or opened as a draft. No payment webhooks, WhatsApp API, automatic SMS or automatic message sending. No provider credentials in source.

Use the [staff operating guide](./v095-staff-guide.md) for Prepare, Run and Review. The guest entry is `/pass/?event=EVENT` and staff use `/pass/team/?event=EVENT`. Production staff sign in individually. The owner manages invitations and permissions. Keep setup keys, private claim links and admission codes private. Reissue a lost pass only after verifying identity. Confirm access, retention and physical check-in procedures before onboarding real guests.

## Verify and release

From the repository root, with Node 24:

```sh
npm ci --prefix pass --ignore-scripts
npm run check:release
node pass/tests/v10-seating-comparison.e2e.mjs
```

The comparison needs Git history through commit `326f2e6`. The release command generates `pass/edge.generated.mjs`. Local tests use disposable SQLite. The hosted Worker uses the existing Neon database. This release requires no schema changes.

Use an authenticated Wrangler session for the existing **offscript-pass** Worker. Record the active version and compare it with the intended rollback target immediately before the upload. With Wrangler 4:

```sh
npx wrangler@4 versions list --name offscript-pass
npx wrangler@4 versions upload pass/edge.generated.mjs --name offscript-pass --compatibility-date 2026-12-09 --no-bundle --keep-vars --tag pass-v1-pilot
npx wrangler@4 versions deploy <UPLOADED_VERSION>@100% --name offscript-pass --yes
```

Inspect the staged version's binding names and compatibility date before promotion. Keep `DATABASE_URL` and existing Pass secrets bound and `PASS_LOCAL` absent. Version deployment preserves the existing routes and scheduled cleanup. Verify both public entry points, asset revalidation and staff-auth status. To restore service, deploy the previously recorded version at 100% using the same command. Code rollback preserves tickets and ledger history. Staff whose credentials or permissions changed may need to sign in again. Rehearse physical scanning and recovery on staff devices.

UX structure (v0.7): guests open their pass by link first; codes sit behind "I have a pass code instead". Interests appear only after the consent box is ticked. A red dot on the Live tab means something new was published while the guest was elsewhere. Staff tabs stay on one row (they scroll sideways on phones and stick under the header). The Live room is three tools (Groups and rounds, Live questions, Phones down) with one open at a time; each closed tool still shows its state. Team access opens as a side sheet (Escape or Close returns focus). Tests that use a Live room tool open its summary first.
