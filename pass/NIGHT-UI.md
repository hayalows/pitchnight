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
- **Event settings:** create events from a template (Pitch night, Mixer, Talk or workshop, Blank). Edit the name, date, doors, end time and venue. Build the **lineup** (time, title, kind). Switch each tool on or off per event: groups, assigned seats, live questions, phones down, bonus chats. Choose what to call rounds (Round, Scene, Take, Table, Turn) and add table-talk prompts. Practice mode and close event live here too.
- **Run the night** shows the lineup with "Now" and a "Next" button, so guests see what is on. It follows the clock until the team marks an item.
- **Message every guest** (Live room): a short banner at the top of every pass.
- **Guest details** (tap any guest in Bookings): status, payment, whether they opened their pass, admit by hand, send a new link for a lost phone (old link, code and QR stop working), cancel the pass.
- **Money:** received, refunds, expenses and balance; record an expense, refund or correction (never deleted); export CSV. Amounts are entered in cedis and stored in pesewas, as before.
- **Team access** (owner): invite by link with a role (Admin, Bookings, Door, Host or Custom), accept the invite in the Night UI, change roles, switch accounts off and on. Each person only sees the tools their role allows.
- **Night report:** attendance, no-shows, walk-ins, an arrivals chart, rounds played, new meetings, mutual hellos, votes, preferences in aggregate (groups under five hidden) and money. Export as CSV, or print and save as PDF.
- The classic screens stay at `/pass/team/classic/` and `/pass/classic/` as a **backup**. Only guest passkeys and the Passport book still open there; everything the team needs is in the Night UI.

## Server additions (V2.5)

- `features` (groups, seating, questions, phones, bonus, label, prompts) and a structured `lineup` on create and edit-event. Both are exposed in `publicEvent`. Switched-off tools are refused by the server, not just hidden.
- `announce` (host): a short message shown to guests for 4 hours. `now` (host): marks the current lineup item.
- `report` (admin GET): aggregate after-event report; no names.

## Server changes (found by synthetic events)

1. **A preference edit during a live round paused that round.** Saving a profile mid-event invalidated the OAGO plan, which cleared the round timer for everyone. Now:
   - adding interests keeps the plan;
   - withdrawing consent, help or an interest removes only the unplayed rounds;
   - the live round keeps running, and the host re-plans when ready.
2. **A published seating layout could not grow.** Walk-ins beyond capacity stayed without a seat for the rest of the night. Now the host can add rows of the same width. Every seated guest keeps their seat, and the width still cannot change.

3. **Cancelling a pass during a round paused the round for everyone.** Now only the unplayed rounds are cleared.
4. **A block between two guests in a future round paused the live round.** Now it pauses only if they share the live table; otherwise only the unplayed rounds are cleared.
5. **The Night UI sent pass amounts in cedis where the server stores pesewas** (caught before any release). It is fixed: the UI converts, so GH₵70 is stored as 7000.

Covered by `pass/tests/night-fixes.e2e.mjs`. `pass/tests/api.e2e.mjs` is updated for fix 4: the safety intent is kept (the pair is never grouped again).

## Synthetic event results (15 Dec 2026)

`pass/tests/night-sim/` runs the real bundled Worker with OAGO 9 on a controllable clock:

- **S1, Pitch Night 003, 15 Jan 2027.** 48 paid; 40 at doors, 5 latecomers and 6 walk-ins (51 in the room). Covers check-in refused before doors, duplicate QR refused, walk-ins beyond seats, a withdrawal mid-round, 5 latecomers flagged then re-planned into round 2, 30 votes, a no-show unable to vote, phones down, and auto-close at the end time.
- **S2.** 45 booked (including a 3-person group payment), 43 in. Covers a duplicate MoMo reference refused, the blocked pair never at one table, no-shows left out of groups, and a mutual hello.
- **S3.** 50 booked, 60 in (10 walk-ins). The host adds 2 rows and all are seated; OAGO plan for 60 people.
- **S4.** A tiny event and edge cases: groups need 2 checked-in guests, and revoked or other-event passes are refused.
- **S5.** 150 booked, 130 in: OAGO plans 5 rounds instantly, and the slowest API call was 132 ms locally.

- **S6, talk night with rounds switched off:** groups are refused, guests see the lineup "Now" and the team message, the lineup is edited mid-event, and the report comes after the night.
- **S7, mixer with Scenes and prompts:** seating is refused when off, a lost phone gets a new link (old link and door code dead), an expense and a refund are recorded and a double refund refused, a pass is cancelled mid-scene and the scene keeps running, and the report shows scenes, meetings and balance.

Result: 48 of 48 checks pass. The second browser run (`ui_test2.py`, 29 pages at 1440 and 390 px) covered event settings and the lineup, Next/Now, the guest message, money with password confirm, guest details and a new link, an invite accepted in a fresh browser (the Door role sees only Run, Door and More), creating an event from a template, and guest views with Scenes and with rounds off. The browser run (`ui_test.py`) covered 55 pages at 360, 390, 768, 1280, 1440, 1920 and 2560 px with no horizontal scroll. It included camera QR scan → Admit through a fake camera feed, the tune flow, voting, Say hi, bookings issue, and bad-link and door-code errors.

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
