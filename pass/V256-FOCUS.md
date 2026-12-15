# OffScript V2.5.6 — Focus and live operations refinement

Based on V2.5.4, two V2.5.5 iterations and final save-state correction. OAGO 9 private research pin unchanged (022f11756acc5f4ffbcbdcac4447e9706248a3e3). No database migration or new service.

- Compact seat summary and separate edit dialog. Save applies returned settings before closing. Reopen retains saved value.
- Door roster shows all non-revoked, not-arrived guests without requiring a query; desktop supporting pane; mobile stacked layout; live list refresh after admission. No phone numbers in this list.
- Desktop rail independently scrolls beneath measured sticky header, with native touch/keyboard navigation preserved.
- Walk-in modal uses two columns where space permits; footer stays accessible with short or mobile viewport. Payment and capacity confirmation retained.
- OAGO seat suggestions distinguish shared interests, known mismatch and unknown data; missing consent is not treated as mismatch. Safe mismatch requires explicit confirmation in the new client. Reserved-seat exchanges and hard restrictions remain guarded server-side. Reasons do not reveal private interest content or block identities. Native drag and tap alternative retained.
- Team invite form remains mounted during refreshes. Only roster changes, and confirmation is a centered dialog with a reopen action.
- No 3D seating work in this release.

## Evidence
30/30 final repeat lifecycle events, 1,629 synthetic registrations, 1,470 check-ins, 7,821 API calls, 11,383 assertions. V2.5.4 operations test 90 assertions; OAGO advisory fixture verifies matching, mismatch, unknown/no consent, private-data protection, safety restrictions, authorization, explicit override, stale revisions. Earlier same-release server regression: 100/100 seat cases, 200 claims and 350 votes. Final focus browser suite: all 11 Team routes at 1280x600 and 390x844, sticky sidebar wheel, compact save/reopen, invite form identity and reopening, immediate roster, walk-in footer at 1280x600 and 390x600, guest claim/preferences, drag and tap, poll deletion; zero uncaught errors. Eight guest viewport suite passed after invitation changes, before final seat-settings-only save correction. No physical-device, real-payment or real-camera field certification; not every possible interaction/route state covered.

Design guidance: Product Design OS, MasterCraft, Personal Craft, Gemini Frontend Design from skill checkout 4da0ebf187132551ef1ba376e67bdc0a2f5dff1c. Apple disclosure/layout, Vercel Geist modal/navigation, Google Material adaptive supporting panes. Rendered and inspected screenshots at laptop/phone sizes. Evidence covers layout, hierarchy, interaction, state stability and regressions; full formal WCAG and performance audit not certified.

Sources: https://developer.apple.com/design/human-interface-guidelines/layout ; https://vercel.com/geist/modal ; https://vercel.com/changelog/new-dashboard-navigation-available ; https://developer.android.com/develop/adaptive-apps/guides/build-a-supporting-pane-layout
