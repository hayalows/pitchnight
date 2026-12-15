# OffScript design system and build SOP

**Who this is for:** any person or AI agent (Claude, ChatGPT, Codex, Gemini, Cursor, Copilot) that adds or changes a page on offscriptgh.com.

**The one rule:** every new page is built from the home page's own parts. Same tokens, same type, same header and footer, same buttons, same cards. You extend the kit; you never invent a second look.

If something you need is not in this file, add it to the kit first (tokens or `.ui-*` component), document it here, then use it.

---

## 1. Where the brand lives (source of truth)

| File | What it owns | Edit? |
| --- | --- | --- |
| `site/src/foundation.css` | Fonts, **all colour and type tokens**, base elements, the `.btn` family | Only to change the brand everywhere |
| `site/src/experience.css`, `pages.css` | Home and family page layouts (`.page-hero`, `.page-section`, `.paper-panel`, `.cta-band`, header, menu) | Legacy. Extend, do not fork |
| `site/src/components.css` | Tool components (`.ui-*`): tabs, fields, cards, stats, notices, chips, tags | Add new reusable parts here |
| `site/src/shared.css` | Footer, sheets (list, Connection Board, prop viewer). Uses `--os-*` copies of the tokens for event pages | Keep `--os-*` equal to foundation (checked) |
| `site/src/partials/header.html`, `footer.html`, `list-sheet.html` | The one header, footer and sign-up sheet | Change once, every page follows |
| `site/src/logo-paths.json` | Original OffScript logo vectors | **Never redraw.** The flipped f keeps its exact angle. Always the full stacked logo |
| `site/src/props/prop-01..10.svg` | The ten Pitch Night 001 props (stickers) | Reuse with `{{PROP_NN}}` |
| `site/src/stickers/sticker-01..20.svg` | The Pass sticker pack (V2), made by `make-stickers.mjs`; names and moments in `stickers.json` | Reuse with `{{STICKER_NN}}`; `{{STICKER_ALL}}` loads all as symbols. Edit the generator, not the SVGs |
| `site/src/objects/object-01..24.svg` | Object props (Prop Pack 02, Dec 2026), made by `make-objects.py`; names and suggested pages in `objects.json` | Place with `{{OBJECT_NN}}`. See `docs/NEW-2026-12-passport-and-objects.md` |
| `site/src/styleguide.html` | Living style guide built from the real CSS | Update when you add a component |
| `site/src/_new-page.html` | Starter for a new page | Copy it |

Generated (never edit by hand): `site/*.html`, `site/offscript.css`, `connection/index.html`, `connection/brand.css`, `connection/site.js`, `favicon.svg`, constants in `cloudflare/offscriptgh-site-worker.js`.

Figma may hold earlier explorations. **The code above wins** when Figma and code disagree, because the code is what is live.

## 2. Tokens

Use `var(--name)`. Raw hex values and font names are rejected by `node site/check-design.mjs` in any new CSS file.

**Colour**

| Token | Value | Use for |
| --- | --- | --- |
| `--paper` | `#faf4e7` | Page background |
| `--chalk` | `#fffdf5` | Cards, inputs, light sections |
| `--ink` | `#141414` | Text, all lines, hard shadows, dark cards |
| `--smoke` | `#5a554e` | Secondary text (passes AA on paper and chalk) |
| `--rule` | `#e4dcc8` | Soft dividers inside lists |
| `--blue` | `#1036af` | The accent word in a headline, secondary card shadow |
| `--yellow` | `#ffd63b` | Primary button, highlighted stat, text on ink |
| `--red` | `#e8382b` | Kicker dots, serif lines, offset shadows, alerts. Large text only |
| `--red-text` | `#c42a1e` | Red at small sizes |
| `--mint` | `#aeef9d` | Success text on ink |

Approved one-off tints (no token): `#fff0ee` invalid field, `#ffe27a` yellow hover.

**Type**

| Token | Face | Use |
| --- | --- | --- |
| `--display` | Anton | All headings. Uppercase. Tight line height (.88 to 1) |
| `--serif` | Instrument Serif italic | One short emotional line per block, usually red. Never body text |
| `--body` | Space Grotesk | Everything else. Labels are 700, .74rem, .12 to .14em tracking, uppercase |

**Shape and space**

- Lines: `--line` (2px solid ink). Section dividers 2 to 3px ink. **No rounded corners. No soft blur shadows.**
- Shadows are hard offsets: `--shadow` (5px 5px ink); cards 8px; colour variants red / blue.
- Width: `.wrap` (uses `--gutter` and `--max`). Section padding: `clamp(48px,7vw,95px)` top and bottom.
- Touch targets at least 44px. Buttons 50px (`.btn--sm` 42px).

## 3. Components (pick, don't invent)

| Need | Use |
| --- | --- |
| Page title block | `.page-hero` with `.page-title` (+ `.blue` span on the last word), `.page-serif`, `.page-lede`, optional `.page-hero-prop` sticker, `.breadcrumb` |
| Section title | `.ui-head` > `.ui-kicker` + `h2` + short `p`, optional `.ui-tag` on the right |
| Main action | `.btn` (yellow). Second action `.btn--ghost`. On yellow backgrounds `.btn--ink`. Small `.btn--sm`. Icons via `<svg class="icon"><use href="#i-arrow"/></svg>` |
| Any other button inside a tool | Plain `<button>` inside `.ui-scope`. It gets the ghost look automatically |
| Switching views | `.ui-tabs` with `aria-pressed` (or `role="tab"` + `aria-selected`) |
| Box of content | `.ui-card` (+ `--red`, `--blue`, `--ink`, `--yellow`). Editorial pages may use `.paper-panel` |
| Form inputs | `.ui-fields` grid of `label.ui-field` wrapping the input. Checkboxes `label.ui-check`. Extra options in `details.ui-more` |
| Big numbers | `.ui-stats` > `.ui-stat` (`--accent` for the hero number) |
| Status / result | `.ui-notice` (red bar) or `.ui-notice--ok` (blue bar). Live text `.ui-status` with `role="status"` |
| Short codes, tags | `.ui-chips` > `.ui-chip`; badges `.ui-tag` |
| End of page | `.cta-band` (yellow) then the shared footer |
| Playful motion | The footer already carries the brand's signature moves: logo letters lift and colour up near the pointer (yellow, red, mint) and the flipped f flips; the tagline goes "off script" (letters leave the line, the red pen strikes out "usual"), then the pen rings "connection" and ties its two o's. Logo and tagline trigger each other. All in `shared.js` / `shared.css`, off under reduced motion. Reuse the red pen (`pathLength="1"` stroke draw) for new moments; do not add unrelated effects |
| A sticker for a moment (check-in, phones down, your group) | `{{STICKER_NN}}` from the Pass pack. One sticker per moment, tilted a few degrees, overlapping a card corner. Never over text people must read or over a QR code |
| App-style private tools (Pass) | Night UI (V2.5): `pass/nx/` (`nx.css`, `.nx-*` classes, tokens only). Bottom tab bar on phones, left rail from 900px, toasts above the bar, the night step tracker, ticket, door confirm card. Classic screens stay at `/pass/classic/` and `/pass/team/classic/` (`pass/pass.css`). See `pass/NIGHT-UI.md` and `pass/V2-EXPERIENCE.md` |
| Guest history / attendance | The Passport book in the Pass History tab (`passportBook()` in `pass/experience.mjs`, `.pp-*` in `pass/pass.css`). Each edition's stamp is drawn by `stampSVG()`. See `docs/NEW-2026-12-passport-and-objects.md` |
| Email sign-up | Any link with `data-os-list` opens the shared list sheet. Never build a second form |

See every one rendered: build, then open `site/styleguide.html`.

## 4. Voice

Plain English, short sentences, one idea each. Headlines are 2 to 5 words and end with a full stop ("Design the room."). Labels say what the thing is, not marketing. Cut helper text that only explains a confusing layout; fix the layout instead. Keep text that protects people: privacy, safety, consent, errors.

## 5. SOP: adding a new page

1. **Copy** `site/src/_new-page.html` to `site/src/<slug>.html`. Set `data-page`, title, description, canonical.
2. **Compose** from section 3 only. Recipe: `page-hero` -> 1 to 4 sections -> optional `cta-band` -> `{{FOOTER}}`.
3. **Page-only CSS** (if truly needed) goes in a new file that uses tokens only. Prefix its classes with a short page code (`.cx-` is Connection). If a pattern could serve two pages, put it in `components.css` as `.ui-*` and add it to the style guide instead.
4. **Register** the page in `site/build.mjs` (the `for(const p of [...])` list and the Worker constants) and add its route in `cloudflare/offscriptgh-site-worker.js`. A page served by its own Worker (like `/connection/`) is rendered separately; copy the Connection block in `build.mjs`.
5. **Navigation**: add to `partials/header.html` and `footer.html` only if it should be public. Pilots stay unlinked.
6. **Build and check**: `npm run build` then `npm run check`.
7. **Look at it** (section 6). Fix the biggest problem first. Repeat.
8. **Ship** (section 7).

## 6. Definition of done (every page)

- [ ] `node site/check-design.mjs` passes.
- [ ] Shared header, footer, favicon and fonts load. No console errors.
- [ ] Rendered and looked at at 360, 390, 768 and 1280 px. No horizontal scroll. Headline fits before and after fonts load.
- [ ] Keyboard: every control reachable, visible focus ring, dialogs trap focus and close on Escape.
- [ ] Text contrast WCAG 2.2 AA. Red only for large text or decoration; `--red-text` for small red text.
- [ ] Empty, loading, error and success states exist for every action.
- [ ] `prefers-reduced-motion` respected.
- [ ] Side by side with the home page, it looks like the same brand.

## 7. Build, test, ship

```
npm run build                         # site pages, offscript.css, Worker constants, Connection page and its Worker bundle
npm run check                         # design guard + Connection engine tests
node tools/local-worker.mjs 8787      # whole site locally (see site/README.md)
OFFSCRIPT_TEST_URL=http://127.0.0.1:8787 CHROME=/path/to/chrome python3 connection/tests/browser.e2e.py
```

Deploy (Cloudflare, account Hayalows Ventures). A Git push does **not** publish.

- Main site: Worker `offscriptgh-site`, upload `cloudflare/offscriptgh-site-worker.js` as a module Worker (details in `site/README.md`).
- Connection Lab: Worker `offscript-connection`, upload `connection/edge.generated.mjs` (details in `connection/DEPLOYMENT.md`). For example: `npx wrangler deploy connection/edge.generated.mjs --name offscript-connection --compatibility-date 2026-12-01` with existing routes, secrets and cron left in place.
- After deploying, open the live URL, run the browser test against it and compare with the home page.

## 8. Never

- Never use system fonts, new colours, rounded corners, gradients, blurred shadows or stock icons.
- Never redraw, recolour, crop or split the logo, or use "Off" alone.
- Never copy the header or footer into a page by hand; use `{{HEADER}}` and `{{FOOTER}}`.
- Never edit generated files.
- Never weaken an existing test, the CSP or the privacy rules to make a design work.
