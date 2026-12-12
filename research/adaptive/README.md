# Offscript adaptive event research

Start with a staff preview of balanced replacements. Keep the original engines for first drafts and large preference changes. This is an offline library with no application imports, database, network calls, publication path or changes to contact permissions. All evidence uses synthetic data. Run `node demo.mjs` for the late companion and delayed talk example.

## Evidence

Each panel contains 160 paired events, 15,000 guest instances and 45,000 guest-rounds. Groups of five, three future rounds, 40 seeds each at 25, 50, 100 and 200 guests. Replace one person on odd seeds and ceil(10%) on even seeds. Keep the same surviving seat assignments. In the second panel, use fresh seeds, change topics for every fourth guest and opt out every seventh. Base uses the actual V2.4.2 planning functions with the previous draft. Stable includes Frontier wrapper and improvement costs. Node 24.24.0 single-process wall time per call, rotated order, nearest-rank percentiles. No device, browser or server latency claims.

|Panel and method|Median / p95 ms|Returning guest group changes|Groups touched|Repeat pairs|Topic hits|Seat overlaps|
|---|---:|---:|---:|---:|---:|---:|
|Replacement, base|15.76 / 46.84|19,639|5,394|0|36,851|1,768|
|Replacement, Stable|20.41 / 131.79|0|2,150|419|36,322|1,871|
|Replacement, adaptive|1.22 / 14.30|0|2,150|0|36,834|1,722|
|New preferences, base|15.75 / 48.35|30,418|8,181|0|27,642|1,614|
|New preferences, Stable|29.07 / 126.88|0|2,133|356|23,533|1,838|
|New preferences, adaptive|1.29 / 14.98|0|2,133|0|23,982|1,725|
|New preferences, optional swaps|1.70 / 14.89|1,920|unmeasured|0|25,401|1,736|

A change counts once per returning guest per round by group index. All three primary methods moved zero returning guests between seats. A touched group has a new member. This approximates staff workload only. A hit counts one guest-round with at least one shared opt-in topic, using exact equality. It does not measure actual interaction. Repeats count extra occurrences across rounds. Overlap counts adjacent seatmates grouped together. Every guest had 12 distinct group contacts in the adaptive panels. Stable's minimum per event averaged 11.15 and 11.175. The original planner also achieved 12. The adaptive approach scans the snapshot and repairs locally. It does not maintain a live index between requests.

The optional policy was developed **after** seeing the second panel. Its results are exploratory. Floor(5% of attendees) changes per round permit no swap at 25 people. It improved 120 events, tied 40, protected every previously covered guest-round and added 11 seat overlaps versus adaptive. Confirm on fresh data before choosing a cap.

## What worked and what failed

* Common Ground 5f4eb2a showed that activity benefits depend on overhead. Keep minimum durations and optional participation. Frontier 9772653 already protects seats and restores drafts. We targeted changes after initial planning.
* Independent vacancy filling in 5094cb4 had zero returning group changes but 113 repeats and 36,108 hits in the first panel. A single bijection from missing IDs to arrivals across all future rounds preserves every pair multiplicity by renaming vertices. Permuting whole paths lifted hits to 36,593 with zero repeats. Local newcomer swaps then lifted hits to 36,834. Only accept improvements to five times covered guests minus adjacent overlaps when no new repeat is introduced. A draft with repeats can retain them.
* Inheritance requires equal replacements, identical draft rosters, at most 64 arrivals, sufficient capacities and no active history edges, blocks or companion units. Otherwise repair the bins directly. A party stays together in a row and group, without guaranteed adjacent seats. Blocks forbid the whole shared row or group. Place fixed guests first and preserve access. For large rooms prefer fewer displaced parties, then score placements with a 10,000 move penalty, extra credit for new contacts with low prior degree and smaller topic, reserve and adjacency terms. This is a heuristic. Depth three, at most two evictions per step and shared search budgets can miss solutions. A hold means staff review. Check budget counters before interpreting it.
* The first bounded search missed three feasible six-seat cases and made 77 excess moves across 69 others. The final branch-and-bound fallback for at most nine slots minimizes moves before scoring ties. Independent enumeration of 720 arrangements in each of 2,000 six-seat cases confirmed 1,320 optimal solutions and 680 holds. No general large-room guarantee.
* Stress tested 420 snapshots from 10 to 1,000 guests including a fixed accessible seat for an existing guest, exclusions, companion pair, history, closure, departure or replacement and delayed activity. All returned feasible proposals under the independent checks. These repeat a known feasible layout pattern with randomized topics. Above 200 there is no production comparator. The 500 additional clock cases agreed with independent enumeration.
* Timing uses integer minutes in a single ordered track. Maximize weighted duration minus one per changed start. Never move a protected start, go below a minimum or cross close. An optional skip gets zero. For each finish time keep the best prefix because future choices depend only on that time. The resulting slots select which rounds to repair. The clock does not revisit a choice after a grouping failure. Multiple rooms with competing resources, travel times, hard minimum group sizes and individual availability windows remain open.
* Pressure uses supplied weighted scenarios, with no inferred traits or fitted probabilities. In demo.json, a seven-minute delay leaves 11 minutes before the fixed talk. A further five minutes makes the minimum impossible. A 40% hold share follows only from the chosen example weights.

## Interface and integration gates

Call propose(snapshot) from planner.mjs. Use only authorized, pseudonymous current guests. Omit absences, departures and revoked guests. Supply rectangular or ragged rows with null vacancies and zero-based flattened fixed, closed and accessible slots. Keep history separate from future activities. Use stable group indices and capacities. IDs must be alphanumeric, hyphen or underscore. See demo.mjs and stress.mjs. Invalid inputs may throw. A hold has no partial assignments. A review contains staff-only proposed rows, timings, move counts and candidate pairs. An interest opt-in is never contact permission. Do not expose pair lists, blocks, access needs or private preferences to attendees.

The default preserves surviving groups when feasible. Only call alternative(snapshot, cap) on an organizer request for an unpublished draft. It skips complex constraints, repeated schedules and rooms over 200. It does not freeze announced groups. Never submit an already published round as editable. The revision is echoed only. Offline computation requires a previously available authorized snapshot. No cache, sync or conflict resolution ships here.

Next implement a read-only staff preview behind existing permissions, requiring fresh consent and authoritative revision checks on reconnect. Before any write, add server revalidation, explicit approval, audit, rollback and tests with two conflicting organizers. Validate movement burden with staff. Test unbalanced churn, sparse contact history, different group sizes and multiple delayed tracks against the original engine. Do not promote the optional policy based on these simulations.

## Reproduce

Run from this directory with Node 24, Python 3 and a separate checkout of the reference. No packages required.

```sh
export FRONTIER="$(mktemp -d)"
git clone --depth 1 --branch research/mathematical-frontier-01 https://github.com/hayalows/pitchnight "$FRONTIER"
git -C "$FRONTIER" checkout --detach 977265306aa3c22d4f6c1960afbc86bc0a30d856
node demo.mjs
node stress.mjs
node exact.mjs
python3 verify.py
node compare.mjs /tmp/replacement.jsonl
HOLDOUT=1 node compare.mjs /tmp/preferences.jsonl
node preference.mjs
```

verify.py reads saved results. Text summary columns are size (0 pooled), method, median, p95, changes, touched, seat moves, repeats, hits, overlaps, sum of event minima. Timings vary. Direct and wrapped base outputs were checked for equality on two seeds per size per panel. Main ce49fd2 contains the site. The planning sources match feature/pass-v242-foundation d2e28b2 for the compared files. No live service was queried. Method snapshot 06c98a0 used Master Craft, The Master Prompt, Personal Craft including Radical Improvement, Engineering Workshop, Model Assurance, Product Evidence and Deep Intelligence.
