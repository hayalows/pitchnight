# Pitch Night — Make Your Case

> **Current production source and versions:** [Offscript live deployment record](cloudflare/DEPLOYED.md). The sections below describe the earlier static-site architecture; the deployment record identifies the exact live Workers.

A playful, mobile-first event website for **Off Script's Pitch Night: Make Your Case**. The visual design is intentionally based on the official Pitch Night flyer rather than a generic event template: warm paper background, large blue/black display typography, red hand-drawn marks, and yellow/mint/blue poster blocks.

## Event details (from the flyer)
- **Date:** Friday, 13 November 2026
- **Time:** 6:30 PM (GMT, Ghana time)
- **Entry:** GHC 70
- **Venue:** Communicated after registration
- **Website question:** "Why should another young single adult consider dating your friend?" (spelled out for readability)
- **Registration:** https://hqr.la/68d7f6f7 — decoded from the original flyer QR code. Its destination has **not** been independently verified; check that it is the intended live registration and payment page before publishing.

## What's included in v1
- Responsive flyer-led hero with animated red marker circle around YOUR and a prominent GHC 70 ticket action.
- An original SVG cartoon pitch booth with two characters, playful stickers, and a three-line interactive pitch rehearsal.
- A native accessible programme dialog (Escape to dismiss, focus restored).
- Illustrative programme board. **Provisional only**: activity order and timing await organiser confirmation.
- Host reveal placeholder; no invented host name, image, or biography.
- Ticket visual with registration link and GMT-based countdown.
- Share button with system sharing, clipboard, and WhatsApp fallback.
- FAQs and basic SEO/social metadata.
- Reduced-motion support, keyboard focus styles, clear heading hierarchy, and no user tracking.

## Local preview

There is no build step, package installation, framework, or database. Open \`index.html\` in a browser. For a local HTTP server, run:

\`\`\`bash
python -m http.server 8080
\`\`\`

Then visit \`http://localhost:8080\`.

## Deploy

The root \`index.html\` works on any static hosting provider, including Vercel, Netlify, Cloudflare Pages, or GitHub Pages. For Vercel, import \`hayalows/pitchnight\`, select **Other** as the framework if prompted, leave the build command empty, and set the output directory to the repository root.

## Before public launch

1. Verify the shortened registration URL and payment recipient. The website links out to the existing flyer registration flow; it does **not** collect payments or attendee data directly.
2. Confirm the city/location (not printed on the flyer) and replace the venue placeholder when appropriate.
3. Confirm and publish the actual programme/timing.
4. Replace the host reveal placeholder after the host has been announced.
5. Add a final event social preview image and domain to the Open Graph metadata once a public URL is assigned.

## Structure

\`\`\`
index.html   Semantic page and programme dialogue
styles.css   Design system, layout, responsive styles and motion
main.js      Countdown, programme and sharing interactions
favicon.svg  Event favicon
\`\`\`

## Icons and illustration consistency

The interface uses locally inlined **Lucide** vector icons for arrows, close controls, stars, and asterisk marks. Icon geometry is fixed across Windows, macOS, Android, and iOS. The original Pitch Night character illustration and marker strokes are retained as bespoke inline SVG artwork. No Icons8 Ouch assets have been embedded, so no paid illustration license or external image dependency is required. See `THIRD_PARTY_NOTICES.md` for attribution.

## Official Off Script identity

The website's header, footer, and ticket panel display the official transparent logo at `assets/offscript-logo.png`. It is the exact Git blob from the uploaded PNG with no pixel edits. CSS visually crops the transparent padding. The original uploaded file remains in the repository.

## Logo refinement and motion

The official Off Script logo is proportionally cropped from the original transparent image. Header, footer, and ticket variants use reduced sizes. One animated yellow brand seal appears in the About section, replacing an existing decorative asterisk, with a one-time entrance and subtle periodic sway. Motion respects `prefers-reduced-motion`, and the logo is static if JavaScript is unavailable.

## Mobile composition pass (November 2026)

The phone layout places a mint comic-note in the empty space beside the hero title. The animated Off Script stamp sits inside the About heading's unused area rather than creating an additional content row. Mobile section padding follows a consistent rhythm, the three Pitch/Fun/Games cards are shorter numbered strips, and the host/programme/ticket areas have tighter proportional spacing. Section entrances use one-time IntersectionObserver reveals only when motion preferences allow; the site remains fully visible when JavaScript is off. Registration, programme modal, share actions, and the existing event information are unchanged.

## Embedded registration ticket desk

The existing QR short link resolves to the official Google Form at `https://docs.google.com/forms/d/e/1FAIpQLSeISQIPuQUJdY39OOy-cupp-UQroZf7H2zV5auRe0nt2OAYNA/viewform`. The website's five ticket CTAs now open a native accessible registration dialog containing Google's supported iframe embed (the original QR link remains the no-JavaScript fallback). Visitors fill and submit the form, acknowledge completion themselves, and then follow the separately verified Paystack checkout link `https://paystack.shop/pay/pitchnight`. Their confirmation checkbox **is not server verification**. The site neither reads form answers nor handles card or mobile-money details. A direct Google Form fallback is always available, and `/?register=1` opens the dialog directly for sharing.

**Current payment status (4 November 2026):** The official Google Form now links to the new Pitch Night Paystack page, displaying GHS 70. The site uses that destination. Attendees should review the displayed amount before paying and retain their receipt. The organiser should reconcile Google Form submissions with confirmed Paystack transactions; the website cannot independently verify submission or payment.

## Ticket desk v1.2 phone usability

A short scroll hint above the embedded Google Form explains that it scrolls independently of the ticket desk. At widths 355px and below, the Google Form's own minimum width creates an internal horizontal scrollbar; the site therefore displays a prominent link to the same official form instead of a cramped iframe. The payment step remains a native link. An attendee's checkbox updates the visible two-step labels and reveals a reminder to check that the current Paystack page displays GH₵70. No submission or payment verification is claimed. This version does not alter the official form or Paystack configuration.

## Form loading performance (v1.3)

Google Forms is a third-party iframe. The site cannot shorten Google's script execution or read its internal state, but the initial connection and embed timing are now controlled. DNS prefetch / preconnect warm the Google Forms origins. The iframe now uses a deferred `data-src` populated opportunistically after the homepage finishes loading and becomes idle, with additional warm-up on ticket-link hover, focus, or tap. The warm-up is skipped for data-saving or 2G connections, and devices 355px wide or narrower retain their direct-form fallback. While connecting, the ticket desk shows a lightweight branded loading state and a direct-form link. The overlay clears on iframe load; that event indicates browser document load, **not proof that the form is fully interactive**. There is no tracking and no form-response or payment-status inference.

## Homepage composition and desktop event pass

The official Off Script mark appears once in the header alongside an editorial "presents" tag. The hero metadata strip now carries the event date/time and edition instead of repeating the organiser name. Desktop and wider layouts use a two-line "MAKE YOUR / CASE." headline with the marker around YOUR and a more balanced illustrated pitch booth; phones retain the stacked flyer treatment. The Save Your Spot ticket is a compact two-line horizontal event pass on desktop and retains the familiar three-line stacked layout on phones. Form and payment routes remain unchanged.

## Responsive and interactive refresh (4 November 2026)

The hero has a live countdown in its existing top metadata strip, sharing the ticket countdown calculations. The coloured Pitch/Fun/Games poster strips now open the programme on click, tap or keyboard activation, with restrained pointer hover tilt. The Off Script seal is a named button that gently floats, responds to hover, and performs a short spring animation when clicked. The custom SVG microphone cursor accent appears only with a fine hover pointer and no reduced-motion preference; the native pointer stays intact and the accent hides over forms and dialogs. The closing blue invitation is now a compact horizontal stage scene on desktop, featuring animated microphone rays, with a stacked layout on mobile. The registration header shows only the official logo and **YOUR SEAT.** The payment handoff uses the new link published in Google Forms. No Paystack credentials or participant data are collected by the site.

Visual QA was performed at phone and desktop widths. Browser checks covered event-card programme opening/closing, registration modal and focus restoration, checkbox-gated payment link, stamp click, and hero countdown. Google Form internal accessibility and Paystack transaction verification remain external boundaries.

**Duplicate payment-link caution:** The separately managed Google Form currently contains the Paystack URL as well as the ticket desk's own payment handoff. The ticket desk warns attendees to pay only once and retain a receipt. The preferable organiser-side cleanup is to remove the duplicate payment link from the Google Form after confirming the new Paystack checkout. No site-side claim of payment verification is made.

## Personalised share poster (4 November 2026)

In section 04, a **Make My Poster** action opens an accessible local-only poster studio. Visitors can enter a name (up to 40 characters), preview a 1080 × 1350 portrait canvas in the established Pitch Night poster style, and download the result as PNG or share it on supported devices. The poster labels itself a **share card, not an entry confirmation**. Entered names are neither submitted to Google Forms nor saved to a server. This is a shareable memento and does not verify registration or payment. The Google Form and Paystack integrations are unchanged. The registration desk footer was simplified to a small checkbox/action area with a brief amount confirmation and no extra service-provider explanations. The main footer now shows the event date, time and venue status instead of repeating the site slogan.

## Pitch Night Friend Poster v2 (4 November 2026)

The poster studio was rebuilt from the user's selected **third** graphic direction. The exported 1080×1350 PNG now features the repo's original Off Script logo, a retro microphone and yellow burst, a blue lanyard and white name badge, a clear **THE FRIEND I'M PITCHING** label, the editable friend's name, the event premise, PITCH/FUN/GAMES chips, the November 13 date and 6:30 PM GMT time. The print-style graphic is drawn locally via `poster-studio.js`; it is not a flattened image with an editable text overlay. Name lengths trigger dynamic single- or two-line fitting in the badge. The studio prompts specifically for the friend's name to avoid confusing the attendee with the person being pitched. The PNG footer says **SHARE POSTER · NOT A TICKET** and is not an admission credential. No names, form answers or payment data are submitted by this feature. `/?poster=1` opens the poster maker directly; PNG download and optional device sharing remain available.

## Collectible pass redesign (November 2026)

The user's selected Direction 01 is implemented as a real locally rendered, lanyard-and-badge share card. The logo is the exact bundled Off Script PNG; the badge, title and personalised name use live canvas text and scalable graphics, not a screenshot with baked-in names. There are two purpose-composed downloadable formats: 1080×1350 feed PNG and 1080×1920 story PNG. The name is the principal feature in a cobalt panel, and the period stays attached to MAKE YOUR CASE. Artwork is clearly labelled SHARE CARD · NOT VALID FOR ENTRY. No payment state or attendee status is inferred. The original Google Form and Paystack integrations remain untouched.

## Mobile ticket/footer and countdown update

A mobile two-line ticket display condenses Save Your Spot while keeping the poster identity. The entry cost and countdown sit side by side above the main registration action; repeated helper text is removed. The footer groups the organiser logo with date, time, and venue information, with Back to Top as an independent mobile target. The closing microphone indicator softly pulses with a reduced-motion fallback. The registration desk payment action simply says PAY GH₵70, in larger lettering. Both countdowns include smaller seconds and use one UTC-based clock that recalculates from the actual event timestamp each second and on tab visibility changes. The form, Paystack destination, and poster maker are untouched.
