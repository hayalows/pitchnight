# Booking contacts and test receipts

In Team, choose Demo 001 or Demo 002, Bookings, then Customers. This button appears for an eligible owner/admin when issued test bookings have contact details. It groups exact email and WhatsApp pairs within the active event. A buyer can hold multiple passes. Contact actions open the mail or WhatsApp app. No marketing list or automatic outreach.

The test Worker keeps the provider sandbox address separate from the buyer. Only new public rehearsal orders using delivered@resend.dev trigger the simulator after verified issuance. The private RECEIPT_LAB service binding points to offscript-pass entrypoint ReceiptLab. Keep all existing bindings, including PASS_RECOVERY_EMAIL_KEY. The simulator receives no guest names or pass credentials. Provider acceptance is recorded in details.receiptLab. An immediate retry uses the same idempotency key. There is no background retry queue, bounce handling or real customer delivery.

Run node test.mjs and node test-mail.mjs with Node 24. For local checkout use node test.mjs serve then python browser.py 390 or 1366 with Playwright and Chrome. Restart the server between runs. Browser tests use simulated payment and omit external CSS and fonts. [Browser run](https://github.com/hayalows/pitchnight/actions/runs/51388352997) tested the contact UI. The hosted checkout reached Paystack security verification. Separate simulator delivery passed. No commercial payments enabled.

Rollback in reverse dependency order to checkout v17 then Pass v70. See the previous release manifest. Public site v41 is unchanged.
