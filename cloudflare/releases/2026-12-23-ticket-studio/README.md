# Offscript Pass and Team

The event ticket now comes first. It shows the guest, event, venue, date, seat and current admission status with the existing event QR. Guests can enlarge the QR, change colour and sticker, or save a private PNG. The saved image includes venue, edition, seating information and the selected colour. It omits the sign-in link and reminds guests to check the live pass for changes. A fresh pass replaces a previous one.

Team now shows the next action and attendance counts in a more compact layout. Expand Ticket inventory in Bookings to see held, sold and available quantities. Payment and door permissions have not changed.

## Review notes

- Responsive layout and stability (01–03). The previous ticket began below the first viewport. The new layout puts it above the action panels on phones. The QR retains a dedicated white area, independent of the ticket colour. The existing loading states remain. No new remote font, image or script request.
- Controls and hierarchy (04–07). The keyboard can open door mode. The ticket has separate styling and saving actions. The extra success toast no longer covers those actions. Seat guidance follows the guest's preference state. The Team booking summary uses the same palette, button sizes and border treatment.
- State and regressions (08–09). The test order creates a single-use pass. Separate server runs prevent one test from consuming the next test's credential. Coverage includes guest choice, seating, page reload, ticket filters and owner tools.
- Performance (10–12). The guest pattern uses inline SVG and only redraws when ticket details change. Brand fonts are reused. Production loading performance and exact font metrics were not measured.
- Verification and scope (13–16). The screenshots below use synthetic data, simulated Paystack, fallback fonts and no real guest credentials. The fixture omits unrelated site and listing calls. Keyboard coverage is partial. A camera on a physical phone, a screen reader and the real door were not tested.

## Reproduce

Run Node 24 with Python Playwright, Chrome, Pillow and zxing-cpp. Start a fresh node test.mjs serve for each browser.py width. Set PRE_ENTRY=yes for the pre-entry fixture. The tests decode the display and PNG independently and compare their contents. The launch script is on the qa/ticket-studio-23 branch.

[Browser test run](https://github.com/hayalows/pitchnight/actions/runs/51454162555)

## Before and after

The first pair shows the old Pass and Bookings screens. The other images show the updated views and exported test ticket.


<img src="preview/beforepass390.jpg" alt="beforepass390" width="260">
<img src="preview/beforebookings390.jpg" alt="beforebookings390" width="260">
<img src="preview/pass390.jpg" alt="pass390" width="260">
<img src="preview/bookings390.jpg" alt="bookings390" width="260">
<img src="preview/image390.jpg" alt="image390" width="260">
<img src="preview/run390.jpg" alt="run390" width="260">
<img src="preview/tone1366.jpg" alt="tone1366" width="640">
<img src="preview/bookings1366.jpg" alt="bookings1366" width="640">
