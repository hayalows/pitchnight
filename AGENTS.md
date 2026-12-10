# Instructions for AI agents working in this repository

This repo holds offscriptgh.com (OffScript Ghana), the Pitch Night 001 event archive and the Connection Lab.

**Before you change anything a visitor can see, read [DESIGN.md](DESIGN.md).** It is the design system and the step-by-step SOP. New pages must reuse the home page's tokens, type, header, footer, buttons and components. Do not invent a new style.

Short version:

1. Edit sources only: `site/src/` (pages, partials, CSS) and `connection/` logic files. Everything else is generated.
2. Start new pages from `site/src/_new-page.html`. Use classes from DESIGN.md section 3.
3. New CSS uses tokens only (`var(--ink)`, `var(--display)` ...). `node site/check-design.mjs` enforces it.
4. Run `npm run build` then `npm run check`. Render the page at phone and desktop widths and look at it before you say it is done.
5. Keep the original logo exactly as it is. Keep privacy, consent and CSP rules intact.
6. A Git push does not deploy. Deployment steps are in DESIGN.md section 7.

**New (Dec 2026):** the OffScript Passport book on `/pass/` History, 24 Object props (`{{OBJECT_NN}}`) and a motion piece. Start with [docs/NEW-2026-12-passport-and-objects.md](docs/NEW-2026-12-passport-and-objects.md).

Project notes: `site/README.md` (main site and email backend), `connection/DEPLOYMENT.md` (Connection Lab), `ANALYTICS.md`.
