# OAGO 3 | Offscript rehearsal

This is a server-side preview adapter on the Offscript research branch. Production keeps its existing planner. The private engine runs in a separate checkout. Do not put its source, weights, tokens or private results in this repository.

## What ran

We ran 500 synthetic event scripts twice against the archived v2.4.2 Pass Worker contained in revision 2bc8c5c. Each run used fresh in-memory SQLite databases, a simulated clock, fictional verifications and synthetic profiles. No live guest data, payment network, messages or production writes. The 35–200 ticket scripts include 58,725 issued tickets, 54,124 check-ins, 999 published rounds and 254,800 Worker requests per run, excluding three route checks per process. These are the same 500 events replayed twice.

Each event covers setup, issue, claim, preferences for a subset, no-shows, check-in, duplicate scan rejection, seat planning and publication, group planning and publication, conversation timer, poll, votes, poll closure, late vote rejection, scheduled completion and one voluntary Passport stamp. The 200-ticket scenarios check that another ticket is refused. site.jsonl records the baseline. linked.jsonl adds the shadow outputs. All non-preview fields matched. Matching counts alone do not prove identical database state.

The linked run also generated OAGO seating, groups and feedback for every event. Every checked-in synthetic ID appeared once per proposed round and seat plan. The adapter uses a parallel synthetic profile projection, with explicit test permissions and fictional feedback roles. It does not extract new permissions from real profiles. The archived engine still determines published plans. Larger events were tested independently in the private engine.

The original API suite passed 12 scenarios, including late arrivals and withdrawal. The six public route checks cover status and HTML title. A Chromium executable was unavailable during the run. Browser rendering, keyboard and touch navigation, QR camera use and actual user satisfaction remain unverified.

## Run locally

Use Node 24, Bash, Python 3 and Git from this directory. Run bash verify.sh for the release-only suite. To include private shadow proposals, set OAGO_ENTRY to the absolute path of the private checkout's index.mjs before running the same script. The runner fetches the pinned Git revision if absent, uses six isolated local processes and compares aggregate output to the archived file. Run bash preview.sh separately with CHROME pointing to a real Chromium installation for optional browser tests. Its stock selectors may need updating for this release.

bridge.mjs has no public endpoint. Only a trusted server that has authenticated staff may construct the snapshot. Never accept staffAuthorized, permissions, activity roles or version from the client. Use opaque event-local IDs, approved labels and trusted options. Check revocations and version immediately before any later publication. Review open introductions and feedback separately. The deployment, new consent UI and production service binding are intentionally absent. Rollback for a future trial is to disable the preview call and discard unpublished drafts.
