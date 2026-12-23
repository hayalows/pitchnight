# Event links and check-in

Open /pass/team/e/demo-003/bookings/ for the rehearsal. Linked checkout passes use /pass/e/demo-003/ and direct Team-issued passes use /pass/e/demo-003/guest/. The event address alone grants no ticket access. Keep claim fragments, private codes and private invites confidential. Previously issued query links are accepted. Internal keys still identify the payment record and QR scope.

Use Event settings to copy the saved public or unlisted listing link. Use Bookings → Customers to filter visible contacts by name, phone, email, tier and attendance. Contact details are for booking support.

For normal events, leave rehearsal unchecked and issue free or independently verified passes in Bookings. For test orders, use a separate hidden rehearsal. Paystack simulations never authorize genuine admission. Rehearsal mode restores the previous event when exited. Only delivered@resend.dev can receive test confirmations.

[Browser QA](https://github.com/hayalows/pitchnight/actions/runs/51450378330) exercised fixture checkout, QR display and reload, seating, contact search, owner overview and fresh templates at 390 and 1366 px. Use Node 24, Python Playwright and Chrome. Run node test-mail.mjs and node test-ops.mjs. Start node test.mjs serve separately for each run of python browser.py 390 or python browser.py 1366. The fixture uses a single-use claim and does not serve all production routes, including ticket configuration and listing APIs. On the live site the Demo 003 pass recovery form, signed-in booking, guest contact status and unlisted event controls were verified. Physical scanning and real payments were not tested.
