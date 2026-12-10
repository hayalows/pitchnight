# New in December 2026: OffScript Passport book, Object props, motion piece

**For any person or AI agent working here:** this is new work (added 2026-12-10, branch `feature/pass-passport-book`, built on `feature/pass-v2-experience`). It is ready to review and extend. Read DESIGN.md first; everything below follows it.

## 1. The Passport book (`/pass/` > History tab)

The History tab used to show a plain list. It now shows an interactive OffScript passport.

- **Closed** by default: blue cover, the real stacked logo in a ring, "PASSPORT", "Beyond the usual.", a red elastic strap. If a stamp is waiting, a yellow "1 stamp ready." tag sits on the cover.
- **Tap / Enter / Space on the cover** to open. The strap slides off and the cover turns on the left spine (3D `rotateY`).
- **Pages:** inside cover ("This passport belongs to someone who went off script."), the holder page (name, passport no., member since, stamp count, signature, a playful machine-readable zone), stamp pages (4 slots each, at least 2 pages, more appear as stamps grow), then House rules and the back cover.
- **Navigate:** Back / Next / Close buttons, arrow keys, or swipe. Wide screens (860px+) show a two-page spread; phones show one page at a time.
- **Every edition gets its own stamp.** `stampSVG()` in `pass/experience.mjs` draws it from the stamp's `event`, `title`, `edition` and `at`: shape (circle, notched ticket, hexagon, oval), ink colour (red, blue, sometimes ink), tilt and icon (mic for Pitch Night, card for Wild Card, peak for Off Road, fork for Off Menu, note for Off Beat, star otherwise) are deterministic, so the same edition always looks the same on every phone. Worn-ink texture comes from the `#pp-ink` SVG filter in `site/src/pass.html`. Unverified older test stamps get a grey "TEST" overprint.
- **Saving a stamp:** when the server says the guest is eligible, the next empty slot becomes a yellow "Stamp it." button. It clicks the existing `#passport-stamp` button, so the consent prompt and every server check are unchanged. When the new stamp arrives the book jumps to its page and the stamp lands with a thump (off under reduced motion).

### How it is wired (no server change)

- `pass/client.mjs`: one line. `refreshPassport()` now ends with `emit('passport',d)`.
- `pass/experience.mjs`: new "Passport book" section (`passportBook()`, `stampSVG()`), presentation only. It listens to `pass:passport` and `pass:guest`, never calls the API.
- `site/src/pass.html`: History section now holds `#passport-book`, the hidden `.pp-defs` SVG (logo path + `#pp-ink` filter), and the old list inside a "Stamps as a list" disclosure. **All ids the tests use are kept** (`#passport-list`, `#passport-stamp`, `#passport-delete`).
- `pass/pass.css`: `.pp-*` styles, tokens only (`node site/check-design.mjs` passes).
- Schema, Worker, CSP: unchanged.

### Ideas for the next agent

- Let guests download a stamp page as an image (needs fonts embedded in the exported SVG).
- Give future editions a custom stamp by adding a `stampStyle` to the event in the Worker and reading it in `stampSVG()`.
- A full "passport" page outside an event (`/passport/`) once stamps sync across devices.

Screens: `docs/screens/passport/` (390 px and 1440 px). The red "saved pass is no longer available" bar in those shots comes from the preview harness (fake data, no session), not from the passport.

## 2. Object props (Prop Pack 02)

24 new vector props, different from the text stickers: real objects from a night that went off script.

| Files | `site/src/objects/object-01.svg` … `object-24.svg`, names and suggested pages in `objects.json`, generator `make-objects.py` |
| --- | --- |
| Place one | `{{OBJECT_NN}}` in any `site/src` page (inline SVG, class `.obj-art`, sizes to its container) |
| See them all | `site/styleguide.html`, "Objects." section, or `docs/objects/objects-board.png` |
| PNG previews | `docs/objects/png/` (for social posts, Figma, decks) |

01 The script · 02 Take one · 03 Cross it out · 04 First name only · 05 First hello · 06 Admit two strangers · 07 All access · 08 Coat check · 09 Now boarding · 10 Your fortune · 11 Strike up · 12 Side B · 13 Copy that · 14 Every click counts · 15 On air · 16 Hit your mark · 17 Tied · 18 No signal needed · 19 Getting there · 20 You fit · 21 Stamped · 22 Got my stamp · 23 Next stop · 24 You are invited.

Rules: brand colours only, Anton / Instrument Serif / Space Grotesk by family name (the site already loads them), white die-cut edge plus hard ink offset (no blur). One object per moment, tilted a few degrees, never over text people must read or over a QR code. They are **not placed on public pages yet**; suggested homes are in `objects.json` (About, Connection, team workspace, live room, Join).

## 3. Motion piece

`docs/motion/offscript-go-off-script.mp4` (12 s, 1080x1350, 30 fps, no audio). "beyond the USUAL" gets struck out in red, six objects drop in, it turns into "GO OFF SCRIPT.", then the real logo and "Beyond the usual." Source: `docs/motion/source/motion.html` (timeline in `frame(t)`) and `motion.py` (renders frames with Playwright, then `ffmpeg -framerate 30 -i frames/%04d.png -c:v libx264 -pix_fmt yuv420p out.mp4`). Swap the PNG paths to the objects in `docs/objects/png/` to re-render.

## Status

Built with `npm run build`; `node site/check-design.mjs` and `npm run check:pass` pass. Rendered and checked at 390 px and 1280 px. Not deployed. Browser e2e suites (`pass/tests/*.py`) were not run in this session.
