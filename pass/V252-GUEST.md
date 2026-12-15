# Pass V2.5.2: unified participant experience

The original guest ticket and responsive layout are the canonical participant experience at /pass/. The old /pass/classic/ URL redirects to it, preserving queries and browser fragments. The team interface and shared assets are unchanged. Older cached guest modules remain served for compatibility.

The guest-only merge adds current pilot state, event progress, live lineup and host announcements, event feature gates, assigned-table guidance, optional conversation groups and mutual Passport follow-ups. Native code/passkey/recovery flows, personalization, original Passport book and calendar tools are retained. Pilot dates do not become calendar invites or verified stamps. QR payloads use the current signed admission token understood by the new staff scanner.

Tests: v252-guest.py and current API regression suites. The old v251 guest screen test is superseded by the unified guest test; team coverage remains. Device emulation is not real-device validation. No database or engine changes.
