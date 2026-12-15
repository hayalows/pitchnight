# OffScript Pass V2.5.7 → V2.5.9: Craft

Built on V2.5.6 (`feature/pass-v255-focus`, commit b163a40). OAGO 9 private pin unchanged (022f11756acc5f4ffbcbdcac4447e9706248a3e3). No schema migration, no new secret, no new service.

Goal: the same brand and the same engine, but every screen answers "what do I do now?" first, every control shows its state, and the phone is the main device.

## Three versions

**V2.5.7 · Shell and states**
- New icon set drawn for the Pass (moon for Run the night, round table for Rounds, seat rows, ticket, door scanner with a QR module, lanyard for Team access). 24 px grid, 2 px square strokes, one filled "punch" detail each.
- One state grammar for every control (`pass/nx/craft.css`): hover lifts, press sinks into its shadow, selected is ink with yellow, focus is a 3 px blue ring, busy shows a spinner without changing width, disabled explains itself.
- Motion with a purpose: route changes cross-fade through the View Transitions API, sheets wipe up from the bottom on phones, toasts carry an icon, the arrival count bumps when someone is admitted. Everything is off under reduced motion. Soft refreshes never animate.
- Rail becomes the night line: Set up, Before, Doors, Room, After, with the current phase marked Now and earlier phases ticked.
- Phone tab bar shows how many guests are still outside (Door) and a live dot when a round is running (Rounds).
- Run the night puts "Do this now" and the round clock first, then one pulse row (arrived, not arrived, registered, seats, tuned, questions), then Lineup as Now / Next with one "Move to" button, then Night progress as a stepper with no strike-throughs.
- Door: the confirm card and the result dock above the thumb on phones. "Welcome in" shows a stamp and the seat in large type.
- Guest Pass: a "Right now" card. Before doors: seat and doors time with Show QR. In the room: table number, timer, who to find, the table prompt. After the door with no round: take your seat, now and next.

**V2.5.8 · Flows**
- Event picker shows edition, date, venue and status (Tonight, In 35 days, Finished, Pilot). The events list API now also returns `eventDate`, `venue`, `completedAt` and `pilot` (read-only fields, both SQLite and Postgres queries).
- Bookings on phones: Guest list / New pass tabs at the top; status pills In, Not in, Revoked read by shape and text, not colour alone.
- Rounds: once a round is running, planner settings and "Why this plan" fold into one line, so the live round and its tables come first.
- Team access: roles are selectable cards with a clear chosen state.
- Seating: a key for Checked in, Reserved, Open, Selected, OAGO suggestion and Review first.
- Live room: vote results as bars; the top answer is highlighted.
- More tools uses the new icons. A fresh event hides empty counters and shows the setup steps.
- Guest Room tab puts the guest's own table before optional extras; the Right now card replaces duplicate prompts.

**V2.5.9 · Proof**
- Small red labels moved to `--red-text` (chalk on `--red` measured 4.1:1; on `--red-text` 5.58:1).
- No clipped content at 360 px (bookings list and seat map now shrink and scroll inside their own box).
- Long settings forms keep Save within reach on phones once something changes.

## Bugs found and fixed
1. **Door result vanished.** After Admit, the 7-second refresh re-rendered the page and wiped "Welcome in", sometimes instantly. The result now survives refreshes for 9 seconds or until the next guest.
2. **Message field overflow.** The Live room message input pushed Send off-screen on phones.
3. **Clipped content at 360 px** in Bookings and Seating (hidden, not scrollable).
4. **Duplicate prompts** on the guest Pass (Right now and What's next saying the same thing).

## Verification (local, fictional data)
- `npm run check:pass`, plus night-fixes, oago9, oago9-unified, v254-live-ops, v255-seat-advice, v22-schedule, adaptive-assets, staff-auth, v14-key, v13-recovery, v11-concurrency: all pass.
- `v253-full-events`: 30/30 events, 1,629 registrations, 1,470 check-ins, 7,821 API calls, 11,383 checks, no failures.
- Browser suites `v255-focus`, `v254-ops`, `v252-guest`, `v253-browser` (Chrome in place of Edge): all pass.
- One whole night driven through the UI on a 390 px phone (create, issue passes, draft and publish seats, doors, scan and admit, plan and start a round, message, live question, close) with the guest Pass checked at each stage: no script errors, no sideways scroll.
- Sweep: 11 team routes and 4 guest tabs at 360, 768, 1024, 1280×600 and 1920: no clipping, no overflow, no errors.
- Keyboard: 40 tab stops on Run the night follow reading order; every stop has a visible focus ring.
- `ui-lint` (Product Design OS): 0 errors, 0 warnings.
- Pre-existing, not changed: `night-sim/ui_test.py` waits for the old V2.5 guest heading "Hi," that V2.5.2 replaced; it fails the same way on V2.5.6.
- Not verified: real phones (iOS Safari camera, Android), real WhatsApp delivery, screen readers, production data.

## Deploy (a push does not deploy)
Same as V2.5.6: build with `OAGO_CORE_PATH` set to a clean checkout of oago-core at 022f117 and `PASS_ADAPT_ASSET_BASE=1`, then `versions upload` → `versions deploy` on the **offscript-pass** Worker. Record the active version first for rollback.

Design guidance applied: Product Design OS, Master Craft, Personal Craft (radical improvement), Gemini Frontend Design, and DESIGN.md (tokens only, no rounded corners, no gradients, hard shadows).
