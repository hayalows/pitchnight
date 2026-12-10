# Memories

- `/memories/` is the shelf: every OffScript night, a lab log of rolls, one album card per night (hover fans the prints), an empty card for the next edition, and a "From every night" strip of favourites.
- `/memories/<slug>/` is one night's own page (Pitch Night 001: `/memories/pitch-night-001/`). Each night keeps its own photos, parts, story and share links, so nights never mix.
- Old links like `/memories/#p-9564` move to the right night's page. `/memories/<slug>/#play` starts the story.

## Add a new night
1. Put photos in `assets/<slug>/photos/` as `img-<n>.webp` (1600 px) and `img-<n>-sm.webp` (640 px).
2. Add the night to `site/src/memories/events.json` (name, date, place, headline, cover, pile, highlights).
3. Add `site/src/memories/<slug>.json` with its parts, captions and alt text.
4. `node site/build.mjs`. The shelf, the night's page, the Worker route and the sitemap all update.

## One night's page

A page of its own for event photos, starting with Pitch Night 001 (50 photos, the same curated set as the event-page roll).

What it does
- **Light table hero.** Six prints you can drag around (mouse or finger). Tap one to open it.
- **Play the night.** A full-screen story: a card for each part of the night, then its photos with a slow zoom. Tap right or left, hold to pause, swipe sideways to jump a part, swipe down to close. Pause and Close buttons, arrow keys, Space and Esc do the same things. Pauses when the tab is hidden. On phones held upright the photo fills the screen.
- **The roll.** Five film strips (Doors open, New names, At the bar, The cup tower, Last word). Strips scroll sideways with snap, drag on a mouse, or the arrow buttons. Photos "develop" from negative to colour as they arrive (off under reduced motion).
- **Viewer.** Swipe sideways (follows the finger), swipe down to close, double tap to zoom and drag to look around. Share uses the phone's share sheet or copies a link. Links like `/memories/#p-9564` open straight to that photo.
- **Frame 51.** An empty frame saying "Your photo goes here." with the list sign-up, plus a take-down note with the OffScript email.

Files
- `site/src/memories.html` page and page-only CSS (tokens only), `site/src/memories.js` behaviour, `site/src/memories.json` parts, captions and alt text.
- `site/build.mjs` renders it into `site/memories.html` and the Worker constant `PAGE_MEMORIES`. Worker route `/memories/` and sitemap entry added. Event pages may link to `/memories/` (the event-link rewrite skips it).
- "Memories" added to the header and menu. Home teaser and event-page roll now point to `/memories/`.

Photos come from `assets/pitch-night-001/photos/` on the event origin. The 12 close-ups of guests' forms are still left out on purpose.

Checks run: build, `tests/offscript_family_e2e.py` (12/12 passed) against `node tools/local-worker.mjs`, plus a Playwright run of drag, viewer swipe and swipe-down, story cards and end card, deep link, at 1440 and 390 px, no page errors and no sideways scroll.

Deploy: unchanged process. Upload the Worker (`cloudflare/offscriptgh-site-worker.js`) and deploy the event origin (Vercel) so the photos and the event-page button are live.
