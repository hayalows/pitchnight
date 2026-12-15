# OffScript Pass "Night" UI (V2.5)

New guest and team screens for OffScript Pass, built on the OAGO 9 engine (V2.4.5). Built with the Master Craft and Product Design OS skills, and tested on synthetic events before release.

## What changes for people

**Guests (`/pass/`)**
- One step tracker for the night: Pass → Tune → Door → Seat → Groups.
- Short greeting ("Hi, Ama.") instead of a long headline.
- "Tune your night" is now 5 tap-only steps instead of one long form: share or not, interests, why you are coming, skill swap (OAGO help topics), extras (bonus chats, follow-up). Privacy notes sit on every step.
- Tonight changes as the night goes. Before the door it shows the ticket with QR (tap for full-screen door mode, screen kept awake). Once in, it shows the round timer, your table and its people, the live question and your seat. Latecomers see "You join the next round".
- Room: live questions, bonus chats, phones down (full-screen timer).
- People: OAGO suggestions with the reason ("Both: design"), Say hi (mutual only), "Not for me" (block).
- Passport: stamp status plus links to the Passport book, passkeys and sign out.

**Team (`/pass/team/`)**
- Run the night: the director's "Do this now", a round clock, arrivals, a checklist for the night, and "Not here yet" with WhatsApp nudges.
- Door: camera QR scanning (BarcodeDetector where the phone has it, a bundled jsQR fallback elsewhere, iPhone included), then "Is this them?" → Admit. Duplicate, revoked and wrong-event passes are refused with a clear card. A pass just admitted is not re-read for 8 seconds. Also: find by name, and walk-in "sell and admit" in one form.
- Groups: table size, rounds, minutes and planner as steppers. "Why this plan" puts OAGO metrics in plain words. Rounds show as columns. One button starts the next round. Late arrivals get an "Add them" banner (repair plan).
- Seating: room map, tap-to-move, export for ushers, and **add rows after publishing** for walk-ins.
- Bookings: one-screen issue with quick amounts, group bookings (up to 12), Send on WhatsApp with the private link, and a searchable, filterable guest list.
- Live room: questions with live counts, phones down, OAGO bonus chats.
- Works from 320 px phones to 2560 px monitors: bottom tabs on phones, a left rail on laptops, wider layouts on large screens. Keyboard: 1–6 switch views; / jumps to the code field at the door.
- Everything else (edit event, money, team access, revoke or recover, rehearsal, close event) stays in the classic screens at `/pass/team/classic/` and `/pass/classic/`, linked from More tools.

## Server changes (found by synthetic events)

1. **A preference edit during a live round paused that round.** Saving a profile mid-event invalidated the OAGO plan, which cleared the round timer for everyone. Now:
   - adding interests keeps the plan;
   - withdrawing consent, help or an interest removes only the unplayed rounds;
   - the live round keeps running, and the host re-plans when ready.
2. **A published seating layout could not grow.** Walk-ins beyond capacity stayed without a seat for the rest of the night. Now the host can add rows of the same width. Every seated guest keeps their seat, and the width still cannot change.

Covered by `pass/tests/night-fixes.e2e.mjs`.

## Synthetic event results (15 Dec 2026)

`pass/tests/night-sim/` runs the real bundled Worker with OAGO 9 on a controllable clock:

- **S1, Pitch Night 003, 15 Jan 2027.** 48 paid; 40 at doors, 5 latecomers and 6 walk-ins (51 in the room). Covers check-in refused before doors, duplicate QR refused, walk-ins beyond seats, a withdrawal mid-round, 5 latecomers flagged then re-planned into round 2, 30 votes, a no-show unable to vote, phones down, and auto-close at the end time.
- **S2.** 45 booked (including a 3-person group payment), 43 in. Covers a duplicate MoMo reference refused, the blocked pair never at one table, no-shows left out of groups, and a mutual hello.
- **S3.** 50 booked, 60 in (10 walk-ins). The host adds 2 rows and all are seated; OAGO plan for 60 people.
- **S4.** A tiny event and edge cases: groups need 2 checked-in guests, and revoked or other-event passes are refused.
- **S5.** 150 booked, 130 in: OAGO plans 5 rounds instantly, and the slowest API call was 132 ms locally.

Result: 35 of 35 checks pass after the fixes; 2 failed before them. The browser run (`ui_test.py`) covered 55 pages at 360, 390, 768, 1280, 1440, 1920 and 2560 px with no horizontal scroll. It included camera QR scan → Admit through a fake camera feed, the tune flow, voting, Say hi, bookings issue, and bad-link and door-code errors.

Not verified: real phones (iOS Safari camera, Android BarcodeDetector), real WhatsApp delivery, screen readers, production data.

## Build, test, deploy

```sh
npm ci --prefix pass --ignore-scripts
OAGO_CORE_PATH=/abs/path/to/clean/oago-core@022f117 PASS_ADAPT_ASSET_BASE=1 node pass/build-edge.mjs
npm run check
node pass/tests/adaptive-assets.e2e.mjs && node pass/tests/oago9.e2e.mjs && node pass/tests/oago9-unified.e2e.mjs && node pass/tests/night-fixes.e2e.mjs
# optional: synthetic events and browser sweep
node pass/tests/night-sim/sim-preview.mjs &   # port 18800
cd pass/tests/night-sim && python3 scenarios.py 18800 && python3 ui_test.py
```

Deploy to the existing **offscript-pass** Worker (Wrangler 4). Record the active version first for rollback:

```sh
npx wrangler@4 versions list --name offscript-pass
npx wrangler@4 versions upload pass/edge.generated.mjs --name offscript-pass --compatibility-date 2026-12-09 --no-bundle --keep-vars --tag pass-v25-night
npx wrangler@4 versions deploy <UPLOADED_VERSION>@100% --name offscript-pass --yes
```

Then, on a phone and a laptop, open `/pass/`, `/pass/team/`, `/pass/classic/` and `/pass/team/classic/`. Scan one test pass at the door. Rollback: deploy the recorded version at 100%. No schema change and no new secret. Set `PASS_NIGHT_UI=0` at build time to ship the classic screens only. Never commit `pass/edge.generated.mjs` or `pass/oago-runtime.generated.mjs`.
