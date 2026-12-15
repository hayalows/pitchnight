# V2.5.4 — Live Operations

Built on the approved V2.5.3 research candidate. Private OAGO 9 research pin remains 022f11756acc5f4ffbcbdcac4447e9706248a3e3. No schema migration or new external service.

## Operating rules
- Walk-in: issuer AND scanner permission, explicit room-space and received-payment confirmation, one atomic issue + admission mutation. With an existing seating layout, valid reservations count against capacity; the transaction fails without recording payment if full or if no safe chair exists. Without an assigned layout, staff must confirm physical space. Manual MoMo/cash verification is unchanged.
- Private link, WhatsApp, and private link QR directly from Door. Share panel persists until Done. A guest may claim immediately. Never show the QR to other guests.
- Default 30-minute grace period after scheduled doors; host can configure 0–180 minutes. An arrived guest may exchange with an absent guest after grace only if a safe replacement remains reserved. Checked-in occupants cannot be displaced. Revision checks reject stale edits. No automatic cancellation or overbooking.
- OAGO graph ranks safe candidate positions using consented interests and existing attendance. Empty chairs first. Drag on desktop or select and tap on mobile. Safety and capacity are server-side rules, not suggestions.
- Poll deletion requires host permission and explicit confirmation, removes votes from event state, retains audit event; completed history locked. Guest detail centered dialog, close/escape/backdrop. Sidebar groups collapse; scroll positions preserved on soft updates.
- No changes to underlying OAGO research revision, payment provider, external messaging, or the public Connection Lab.

## Verification
- 30/30 repeat full lifecycle events: 1,629 synthetic registrations, 1,470 check-ins, 7,821 API calls, 11,383 assertions.
- Targeted live operations: 88 calls / 90 assertions; 50-seat full room refused ten walk-ins despite only five arrivals; 60 seats accepted exactly ten more and rejected two concurrent excess attempts. Exchange, stale revision, role checks, poll delete-vote race.
- 100 seating stress cases passed; 200 shared-network claims and 350 votes; schedule regression passed.
- All eight previously tested browser viewports passed. Separate browser operations verified sidebar collapse, immediate private link and QR, mobile claim/preferences, dialog, ranked seat choices, desktop drag, 360/390px tap alternatives and deletion. No uncaught browser errors in final run.
- Synthetic data only. Physical device and actual payment/WhatsApp delivery not verified. Production verification is read-only; no fake bookings or votes on the live event.
- Design research: https://www.eventbrite.com/features/waitlist/ and https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.
