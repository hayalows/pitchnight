# OAGO scientific and engineering report
14 December 2026 | Research only | Synthetic data throughout

## 1. Decision and evidence boundary

The strongest reason to proceed is the group result on a fresh mixed-topic panel. The strongest reason to defer replacement is the lack of any measured participant outcome. The experiments assess feasibility, contact variety, exact overlap and a designed utility. These measures can disagree. Keep release behaviour as the default. No production or IP exclusivity claim follows from this work.

The public site on main ce49fd2 lacks the Pass planning modules. The research branch adds only research/oago. The comparison imports archived code without running workers. The release history in pass/V241-COMMAND.md and pass/V242-FOUNDATION.md records production promotion. A direct check of the live domain did not confirm the current binary. The two reference revisions are v2.4.1 at 706ceac and v2.4.2 at d2e28b2. Adapt 2bc8c5c has the same five relevant files as Foundation. Revisions are pinned in reproduce.sh.

Pass worker calls intelligence-v095.interestPlan over intelligence-fast and connection/engine, plus seating-engine.optimizeSeats. The older planner already has affine schedules, randomized construction, repeat repair, compatibility families, scarce options and swaps. The seat solver uses dense pair arrays, local improvement and published locks. It can preserve existing placements in ways this prototype cannot. The older suggest function returns ranked candidates for one actor. OAGO solves simultaneous disjoint pairs, so a direct speed comparison to suggest would be misleading. Prior Offscript work includes Common Ground 5f4eb2a, Adaptive 7d956b6 and the Frontier branch 9772653. This study does not replicate every prior experiment.

Methods were guided by the requested Skills repository snapshot 4da0ebf, with engineering and model checks. The available session contained excerpts of earlier requests, not a full transcript archive.

## 2. Design and prior art

The [social golfer problem](https://csplib.github.io/csplib-PR-builds/PR-21/Problems/prob010/) motivates spreading encounters. For n guests in equal groups of k over R rounds, the total number of pair slots is nR(k−1)/2. At most n(n−1)/2 can be distinct. A further bound comes from any two rounds with q groups each. Their q² intersections must hold n people. Every intersection of size m contributes m(m−1)/2 repeated pairs, at least m−1 when nonempty. Thus those two rounds alone force at least max(0,n−q²) repeats. For 20 guests in four groups of five, at least four repeats are unavoidable even though 12 contacts per person would fit the elementary three-round degree bound. A repeated pair need not imply a software defect.

[Drake and Hougardy](https://irep.ntu.ac.uk/id/eprint/50628/) provide prior art for weighted matching improvement. Their approximation theorem does not transfer to this heuristic. [SciPy MILP](https://docs.scipy.org/doc/scipy/reference/generated/scipy.optimize.milp.html) provides an independent HiGHS reference. [Sentence-BERT](https://arxiv.org/abs/1908.10084) suggests reusable semantic vectors. [Neural combinatorial optimization beyond TSP](https://arxiv.org/abs/2201.00668) highlights graph representation challenges. A learned GNN policy, reinforcement learning, distillation and external embeddings remain literature options. We have no consented outcome labels or teacher with demonstrated human benefit. A supervised or reinforcement objective derived solely from these rules could reward the same assumptions twice. No GPU or Colab training was performed.

The project-specific contribution is a combination of scarcity-calibrated priorities, separate consent graphs, targeted exchanges and a measurable guard between plans. No novel matching theorem, patent clearance, universal approximation factor or breakthrough is claimed.

## 3. Formulation and algorithm versions

Each active guest with explicit permission for a purpose is a vertex. Remove an edge for either party's exclusion, decline or incompatible allow list. Empty allow lists deny everyone. Omitted preferences contribute no positive evidence. Let S be shared canonical topic, L a shared word of at least four characters without exact overlap, C the count of directions with a need met by an offer, G a shared goal, M mutual interest and H a prior encounter. All except C are binary.

    w = 8S + 2L + 6C + 4G + 12M − 10H

This is a policy score, not a probability. Only positive edges enter the standard matching. Maximize sum(w_e x_e) for binary x with sum of incident x at most one for every guest. This permits abstention. A high aggregate can still disadvantage one person. There is no stability or individual welfare guarantee. All proposals require later mutual confirmation.

**Pair A** takes the highest remaining weight first. **B** applies two sweeps. Two matched pairs can exchange partners for strictly higher combined weight. A free endpoint may replace one edge by two if their combined value is at least as high. Each move preserves degree at most one because former endpoints are reassigned together. The checks use original allowed edges. **C** adds α(1/dᵢ + 1/dⱼ) to ranking priority only, where d counts positive options. If a guest picked uniformly among available edges, 1/d is the share of options lost by removing one. This is the motivation, not an estimated behaviour model. The one-parameter policy was fitted by maximizing total repaired score on 3,000 synthetic events, seeds 1–3000. Grid and totals are in model.json. Values 0, 1, 3, 6, 9, 15, 25 selected 6. Increasing to 25 dropped the training score from 316,950 to 313,030. Direct core.match defaults to B. The public propose function uses C.

**Representation.** Normalize Unicode NFKC, case and spaces. Evaluate arbitrary new terms immediately. Moderated one-hop aliases can be updated by Beta(1,1) smoothing. After y approvals and z rejections the posterior mean is (1+y)/(2+y+z). Accept at 0.9 unless another target qualifies. Eight approvals without a rejection pass. One subsequent rejection removes that alias. The threshold is a design choice. Reviewers must be independent and trusted. This does not interpret negation, polysemy, dialects or arbitrary natural language. Even an apparent shared word can mislead. Unknown terms and private topics need human controls.

**Layout A** shuffles available slots, assigning guests with more requirements and exclusions earlier. Up to 12 starts per round. Check slot features and every relevant neighbour. Default 32 random swap attempts per slot. **Layout B** redirects alternate attempts toward a compatible guest's neighbourhood and retries small schedules with repeated pairs using up to eight alternate starts. Only affected rows are rescored. The row value is 4096 times guests with an exact shared topic plus summed edge weights minus one million per repeated pair. With width ≤32, two rows contain at most 992 edges worth ≤36 each and 64 anchor bonuses. Their combined positive range is ≤297,856, so removing a repeat dominates any such loss. Anchors do not have a universal lexicographic guarantee at large widths. **Rescue** optionally searches for swaps removing repeats in small schedules. It remains bounded and incomplete.

**Joint planning** supplies seat neighbours as soft history. The guarded variant accepts coordination only if total repeat count and seat overlap do not increase and shared-topic hits do not decrease relative to an independently feasible plan. If only the coordinated proposal succeeds there is no comparison. The guard is aggregate and cannot protect every individual.

**Complexity.** With bounded terms per person, up to 256 vertices use O(n²) comparisons. Larger cases scan at most W successors per term in cyclic posting lists plus explicit likes. For T postings and D directed likes this costs O(TW+D) candidate visits under expected constant map operations. Dense likes can still be quadratic. Input order affects recall. With E positive edges and maximum degree Δ, space is O(n+T+E+input references), sorting O(E log E), repair O(EΔ) worst case. Layout setup can take O(n²k) per attempt in crowded rooms of capacity n and width k. For budget B, ordinary swaps take O(Bnk²) per round. Optional rescue adds O(n²k²) per pass. History initialization uses linear ID lookup per history entry and scans table peers. History storage grows with past contacts. There is no hard wall-clock guarantee.

## 4. Experiments and results

All measurements are local CPU observations from the cloud workspace with Node 24.24.0 and SciPy 1.17.0. Nine logical processors were visible. The stress panel used four concurrent processes. Twenty atomic 10,000-event shard files allow restart. CPU timings below cover specific runs only. No whole-project billing, GPU time, production requests or worker timings were measured. A clean reproduction matched all metrics checked by verify.py, excluding timing and memory. Do not count that repetition as independent evidence.

### Exact matching holdout

Seeds 40001–40500 use 16–55 input guests before activity and permission filters. A custom deterministic generator varies frequency skew, missing interests, offers, needs, likes, exclusions and prior encounters. This is an independent seed split with the same generator, not an independent human population. SciPy/HiGHS solved all 500 edge-incidence binary programs with reported zero gap within 1e−8. Scores are evaluated against exactly the same graph. This verifies optimization quality only. It cannot validate the graph's definition of compatibility.

|Method|Total utility|Mean event fraction of optimum|Exact ties|Median solver ms|
|---|---:|---:|---:|---:|
|Greedy A|53,652|92.15%|76|0.023|
|Repair B|56,240|96.73%|204|0.038|
|Fitted C|57,434|98.62%|290|0.043|
|HiGHS|58,246|100%|500|3.890|

C minus B averaged 2.388 points per event with approximate paired 95% interval 2.012–2.764 using 1.96 standard errors. Solver timers exclude candidate creation and Python matrix assembly. Runtime overheads and guarantees differ. No end-to-end speedup against the live service follows. Python process CPU was about 18.03 seconds and peak RSS 77,152 KiB. Oracle rows contain seed, eligible count, edges, optimum, solver time and three arrays of score, pair count and milliseconds.

### Release comparisons

Replay uses the original modules directly. One warm-up per method and size, 20 paired timed seeds per cell, rotating order. Each group plan has three rounds of five-person tables. Seat rows contain five guests. No locks, blocks or missing permissions on this panel. Each hit counts a guest once per round with at least one exact topic in common at the table or with a horizontal neighbour. There are 600 possible group hits for 200 guests. This measure favours an explicit OAGO objective. The original software also considers related interests and other goals. No assertion of equivalent user utility is warranted.

Initial and replay use raw synthetic tags with variable skew. Structured replaces every seventh profile's topics with an empty list and gives others a recurring event topic plus a generated tag. Bounded uses fresh mixed profiles, the recorded v2.4.2 worker call with fixed seed 42 and bounded mode enabled, empty prior rounds and no seat history. The flag allows tighter limits, but n × size × rounds never exceeded 5,000 here, so the upper layer's tighter threshold did not activate. Timing excludes network, storage, authentication and UI.

|Bounded panel|Guests|Release hits|OAGO hits|Paired difference ± approximate 95% half width|Release median ms|OAGO median ms|
|---|---:|---:|---:|---:|---:|---:|
|Groups|25|30.90|40.40|9.50 ± 2.26|3.65|5.57|
|Groups|50|86.35|106.40|20.05 ± 3.30|6.12|7.02|
|Groups|100|167.00|245.60|78.60 ± 5.79|20.67|17.57|
|Groups|200|270.45|510.95|240.50 ± 10.83|35.98|40.29|
|Seats|25|20.45|20.00|−0.45 ± 0.32|9.20|0.54|
|Seats|50|42.00|41.10|−0.90 ± 0.43|3.01|1.23|
|Seats|100|85.00|84.35|−0.65 ± 0.41|6.15|3.22|
|Seats|200|170.95|169.65|−1.30 ± 0.51|15.93|7.06|

All bounded group cells had zero repeats and 12 contacts per guest. At 200 people the relative gain in hits was 88.9%. The slower group median also appeared on reproduction (43.13 vs 37.39 ms). The largest observed seat ratio was about 17× at 25, with a coverage loss. It fails a strict no-regression criterion. At 200 the seat ratio fell to 2.26×. Small samples, JIT, collection and host contention limit timing precision. See tables.txt for p95 and all panels. Intervals use paired t with 19 degrees of freedom and no multiple-testing correction. Exploratory results should be tested again before release.

On the initial 25-person panel, layout A averaged 1.1 repeats and 67.9 hits. B removed these repeats but averaged 65 hits. At 200, A to B improved seat hits from 173.75 to 191.35 versus 190.10 for v2.4.1. This apparent advantage vanished on mixed topics. Candidate selection on the initial seeds makes that panel developmental.

### Coverage, failures and scale

- Stress A/B default uses repair B, not C. Seeds 100000–299999 cover 200,000 events with 8–32 guests. There were 30,739,145 allowed pair evaluations, 3,419,191 eligible instances and 1,400,814 proposed pairs. Assertions checked activity, permission, uniqueness, blocks and accounting. No assertion failed. Four workers used about 21.79 CPU seconds in total. Maximum individual peak was 117,508 KiB. The assessments are small-event checks, not 200,000 full-platform simulations.
- In validate.mjs, seeds 310000–311999 mix 1,000 seating and 1,000 grouping scenarios with inactive guests, unilateral blocks and a single accessible slot. All returned complete drafts with access and exclusion assertions passing. Repeat encounters dropped from 1,740 in 328 group events to 1,615 in 284 with optional rescue. No exact feasibility proof per event was attempted. Repetition is a soft cost. Exclusions are hard.
- In the same panel, C matched 3,815/10,565 people without listed interests and 46,069/47,461 with interests. With universal explicit open-round approval these became 9,658 and 47,202. A guest without topics might still offer or need a skill. Universal approval is optimistic. This test does not measure discrimination across protected groups.
- On 300 events with 25, 50 or 100 guests, independent plans yielded 7,207 seat overlaps, zero group repeats and 48,516 hits. Feeding seating directly into groups reduced overlaps to 105 but created 236 repeats and lost 1,111 hits. The default guard gave 6,734 overlaps, zero repeats and 48,555 hits. That is 6.6% fewer overlaps. It costs a second group solve. These are aggregate metrics, not a guarantee to a particular guest.
- Scale uses five seeds per size and window, full consent, two generated tags and eight swaps per slot. Window 24 median matching times including graph creation were 14.9, 46.9 and 112.4 ms at 500, 2,000 and 5,000. Three rounds including checks took 64.0, 208.8 and 656.1 ms. At 5,000, median pairs were 2,492 and median candidate evaluations 41,300 versus 12,497,500 possible pairs. Candidate reduction is not speedup. Window 6 took 73.9 ms for 2,490 median pairs and 12,447 group hits versus 12,486. No repeats appeared across these 30 plans. Largest process RSS was 309,128 KiB, including the harness and retained graphs. Exact optimality was not assessed at scale. Do not assume an edge worker has sufficient memory.

The tests include denial overriding interest, malformed data, custom terms, slot loss, a cancellation, permission separation and rollback of alias evidence. They do not cover every malicious input, large dense allow lists, live mutations during publication, accessibility routes, family placement, locked seating, arbitrary venues, external integrations or every privacy risk. Input ordering can affect scarce opportunities. Terms can proxy sensitive traits. Do not infer identity, health, beliefs or protected traits. Screen free text and prohibit sensitive matching features. Measure abstention and exposure against profile completeness and attendance order. A proper fairness study requires separately governed data.

## 5. Adoption and rollback

1. Keep this branch outside the deploy path. A future separate change could call the pure module in an isolated job under a disabled flag. Begin with approved synthetic staff previews. Apply strict limits, timeouts and a memory budget. Recheck IDs, snapshot generation, venue, consent, cancellations, declines, capacity, locks and every assignment independently before showing a draft.
2. Evaluate groups against an existing draft. Reject reduced minimum contact count, extra repeats, any constraint failure or unsupported venue. Keep staff edits reversible. Runtime code stores nothing. Any later host should retain only a short-lived encrypted draft and necessary aggregate counters. Never log topics, likes, declines or pair IDs to public analytics.
3. Before any real trial require explicit participation and allow withdrawal without penalty. Never auto-introduce people or release contact details. Do not expose directional preferences through explanations. Treat Pulse, Play and Passport as experimental adapters, not product integrations. Pulse counts need release controls. Play lacks activity-specific rules. Passport is a shortlist, never an authorization mechanism.
4. Randomize future pilots by event to reduce interference. Predefine a useful voluntary conversation as the primary outcome, track response rates, comfort, declines, repeat exposure and accessibility failures, then estimate sample size from pilot variation across events. Stop on any veto breach or inappropriate recommendation. Keep a host override.
5. Disable the flag on failure, discard pending drafts and restore the previous still-valid version only after rechecking withdrawals and exclusions. Leave completed rounds intact. Revert alias state by replacing the map. No migration is needed for this branch.

Open work includes independent venue constraint solvers, multilingual meaning evaluation, calibrated uncertainty, participant-level fairness, latency under concurrent worker load, low-disruption repairs after cancellations and review of project distribution rights. The present evidence supports further group testing only.
