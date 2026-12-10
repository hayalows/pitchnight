# THAT FRIDAY. / Pitch Night 001 photo archive review

This branch is a design and interaction prototype, not a release. The supplied Drive folder returned HTTP 404 in all three connected accounts and an unauthenticated request from the desktop. No actual event photographs were retrieved or published. The colored frames are clearly labeled placeholders, and the file picker previews local photos in browser memory only; it never uploads or persists them. Browser QA used seven generated solid-color test fixtures, not attendee images.

Desktop and mobile screenshots show the empty editorial contact sheet; the floating menu and skip link were hidden only during component screenshot capture. Browser checks passed for seven-image import, overflow, opening and closing the viewer, arrow navigation, Escape, and focus restoration at 1440px and 390px.

Before release: retrieve approved photos, curate and verify captions, convert to WebP with small and full-sized variants, strip unnecessary metadata, publish with consent, use a static manifest instead of the local preview picker, and validate production routing. The GitHub main branch is older than the local V2.2 deployment work; port these scoped changes onto the current release rather than deploying this branch directly.
