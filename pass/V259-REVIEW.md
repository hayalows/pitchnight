# V2.5.9 integration review

Claude's five commits from b163a40 (production V2.5.6) to d2dcfb795de8059cd17f46c8fe9953edc7ed153d are retained in full. Scope: review and deploy, not another redesign. OAGO 9 research pin unchanged. No schema migration.

Review corrections:
- Delegate mobile bottom-tab navigation from its stable parent so badge refresh after admission cannot detach click handlers.
- Restore synchronous navigation; CSS entry motion remains. Avoid deferred View Transition DOM updates racing a subsequent data load.
- Preserve opened lineup and planner disclosures across background refreshes.
- Clear previous-event booking pane and door-result state when switching events; clear prior result when scanning again.
- Recognize numeric SQLite pilot flags in the event picker.
- Admission preview distinguishes pending assigned seating from free seating.
- Overlay input changes mark forms dirty, preventing accidental backdrop dismissal; focus trap skips hidden/negative-tab-index controls.

Independent server suites passed: V255 seat advice, V254 live operations (90 assertions), OAGO unified (100 seating stress cases). Browser review uses the V255 focus suite and V253 guest suite against an isolated Worker and fictional data. Physical phones, camera hardware, screen readers and production write actions are outside the verification scope. Claude's original test evidence is recorded separately in V259-CRAFT.md.
