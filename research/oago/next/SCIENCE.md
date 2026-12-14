# OAGO 2 | Research findings
14 December 2026. All measurements use simulated guests. Read with the [first report](../REPORT.md) for the scoring equation, permissions, literature, release history and rollback rules.

## 1. A certificate for crowded rooms

Count a repeat every time an unordered pair meets again after its first encounter. Assume q tables of k people each, n=qk, the same roster and three complete rounds. This differs from counting distinct pairs that meet at least twice.

Intersect the first partition with any later one. There are q² cells. A cell with m people contributes m(m−1)/2 pairs that already met in round one. If two cells differ by at least two, moving a unit from the larger to the smaller reduces this convex sum. Ignoring row and column constraints gives a valid lower bound. Write a=floor(n/q²) and e=n−aq². The minimum over cell counts is

    B = q² a(a−1)/2 + ea
    total repeated encounters ≥ (R−1)B

Each later round is charged separately. For n=20, q=4 and R=3 this gives eight. A simple bound using only the number of possible pairs gives zero.

**Construction.** Let k=aq+d. Label each person by three table numbers (x,y,L(x,y)) using a Latin square L. Place a copies in every cell and one extra in a d-regular subset meeting every row, column and symbol exactly d times. Each table then holds k people. Two different cells can share at most one coordinate because any two coordinates determine the third. Only copies of the same cell meet repeatedly. Their total is exactly 2B. Relabelling people by a common permutation preserves the proof. The code optimizes shared-topic hits by swapping labels and rescoring the at most six affected tables.

For odd q, use L=x+y modulo q and the first d shifted diagonals. Multiplication by two permutes the residues. For even q and even d, consecutive shifts balance the two parity classes. For even q≥4 with d=1 or q−1, extend the odd square of order q−1. Replace each diagonal symbol by the new symbol, put the displaced symbol in the new row and column and set the new corner to the new symbol. The shift-one diagonal in the original submatrix together with the corner meets each symbol once. Use it or its complement. Other cases decline this route. Search for unsupported constructions remains open.

**Evidence.** For q from 1 through 60 and k from 2 through 16, an independent pair recount verified the certificate for all 711 supported shapes. The remaining 189 are unsupported, not proved impossible. Four additional panels of 50 events each tested label optimization. Totals below are across 50 events.

|Guests|Previous repeats|Certified repeats|Previous hits|Certified hits|
|---:|---:|---:|---:|---:|
|15|600|600|2,204|2,235|
|20|442|400|2,862|2,956|
|25|0|0|3,261|3,625|
|30|0|0|3,963|4,284|

The theorem covers repeat counts only. It can concentrate repeats on a few people, including three encounters with the same partner. Do not use it if that conflicts with host policy. The production candidate chooses this route only on small eligible rooms. The verifier uses no scoring code. Template enumeration takes O(q²+n), relabelling O(bnk²) for budget b, plus the graph. See design.mjs and design-test.mjs.

This is a project-specific proof and implementation using established [social golfer](https://csplib.github.io/csplib-PR-builds/PR-21/Problems/prob010/) and Latin square ideas. We did not establish priority in the mathematical literature. No patent or exclusivity claim is made.

## 2. A trained model and an independent safeguard

We trained a compact feed-forward network on edge membership in exact SciPy/HiGHS solutions. [Gasse et al.](https://arxiv.org/abs/1906.01629) studied learning from optimization experts. Here the model ranks candidate pairs. It does not branch a MILP solver or predict human satisfaction.

Seeds 600000–601999 supplied 213,480 edge labels, followed by 500 untouched event seeds through 602499. Features are scaled utility, sorted inverse endpoint degrees, sorted local deficits relative to each endpoint's strongest option and a constant. A 6×12 matrix, tanh and 12 output weights give 84 parameters. Binary cross entropy, minibatches near 256, step 0.15, 35 epochs, NumPy seed 615. Cross entropy fell from 0.26580 after epoch one to 0.26031. Equivalent optimal matchings may label equally good edges differently. The labels describe a policy, not people.

The CPU job including reference solutions took 47.38 seconds wall time and 81.23 process CPU seconds with 198,020 KiB peak RSS. Saved weights and training trace occupy about 2.5 KB. No Colab or GPU was used. A repeat training run produced the same net.json bytes. No real profiles, GNN, language model or reinforcement learning were used.

**Component safeguard.** The union of two matchings decomposes into alternating paths, cycles and common edges. Each component can independently keep either full proposal. Taking the larger sum per component maximizes utility over these binary choices. It does not optimize all possible mixed subsets of edges. The guarded rule only switches if utility, matched count and number matched without listed topics do not fall on the component. Adding the inequalities proves the same three guarantees globally. The rule allows equal-utility changes for increased coverage. This does not protect a particular individual's placement. Additional work is linear in graph edges for scoring plus sorting and matching sweeps, with near-linear practical component bookkeeping. The original repair still has O(EΔ) worst-case work.

|500-event panel|Mean fraction of optimum|Exact ties|People matched without topics|
|---|---:|---:|---:|
|First OAGO priority rule|98.63%|292|931|
|Neural alone|98.69%|285|1,001|
|First rule plus neural|98.95%|323|955|
|Unrestricted portfolio including greedy repair|99.41%|391|881|
|Guarded decision|99.01%|332|968|

The first holdout informed the guard, so a second test changed the population. Seeds 3000000–3000499 removed topics from every third guest, added common goals, directed declines and skill offers and needs. Mean fractions were 98.19% for the first rule, 98.18% for neural alone, 99.23% for unrestricted selection, 98.48% for a guarded classical alternative and 98.74% for the guarded hybrid. The last two differed by 0.24 objective points per event with approximate paired 95% interval 0.143–0.337. The classical ablation combines the first rule with unweighted-priority repair. Selection order also changes, so the difference measures the full method change. The hybrid matched 3,986 guest instances without topics versus 3,921 for the first rule. The neural network alone did not consistently win.

## 3. Layout and speed

The fast path represents pair weight in six bits, exact shared topic in bit six and contact history in bit seven. It updates only changed rows. A bit mask counts each guest with at least one anchor once. A final sweep concentrates effort on uncovered guests. The square table costs n² bytes, 25 MB at 5,000, in addition to the sparse graph. A byte table trades memory for speed. Above 5,000, with uneven rows, access requirements or hard exclusions the planner uses the older general search. The fast path inherits candidate truncation for large events. Rotation and input order still affect matches.

The initial byte path averaged 0.6 repeats at 25. Restarts and then the certified route resolved that case. A 10-attempt budget at large sizes was selected on developmental trials, compared with the earlier 32 attempts. The speed ratios include this budget change. Equal-budget results are in large.jsonl. For example, at 5,000 the equal-budget median ratio was about 6.4×. Neither implementation is a certified fastest solver.

**Final mixed-topic panel.** One warm-up, rotated order, 30 fresh paired scenarios at each release size and seven at each larger size. Every seventh guest lacks topics. Others have one recurring label and one generated tag. Seed 42 for planning, source seeds in panel.jsonl. The baseline is archived v2.4.2 d2e28b2 with bounded flag, not a remote service test. The large comparison uses only the previous OAGO. All group plans averaged zero repeats and twelve distinct contacts. Times exclude I/O. Hits count one per guest-round with any exact topic shared at that table.

|Guests|Comparator|Comparator ms|New ms|Median ratio|Comparator hits|New hits|
|---:|---|---:|---:|---:|---:|---:|
|25|v2.4.2|3.84|1.35|2.8×|31.93|47.17|
|50|v2.4.2|6.17|1.14|5.4×|85.43|106.60|
|100|v2.4.2|12.47|2.26|5.5×|167.90|248.43|
|200|v2.4.2|36.46|6.54|5.6×|269.00|512.60|
|500|First OAGO|142.12|10.15|14.0×|1,283.29|1,283.29|
|2,000|First OAGO|758.42|41.40|18.3×|5,125.57|5,130.00|
|5,000|First OAGO|2,890.82|214.07|13.5×|12,784.29|12,816.57|

At 200 the mean paired gain was 243.60 ± 9.02 hits using a two-sided 95% t interval. At 5,000 it was 32.29 ± 13.33 against first OAGO. Small exploratory samples, repeated workloads and machine noise limit generalization. No correction for multiple comparisons. The combined harness peaked at 541,032 KiB across all methods. This is not a per-engine memory figure. Use an isolated server job until measured within the target worker budget.

Seat coverage tied the release at 50, 100 and 200 and trailed by one hit total across 30 events at 25. At 200 the seat median was 6.90 vs 16.59 ms. At 5,000 the restart mode regressed to 679.43 vs 556.34 ms. The follow-up seven-case panel in seats.jsonl tested a separate single-pass policy. At 5,000 the old solver, restart and single pass averaged 4,207.29, 4,283.00 and 4,280.71 hits with medians 536.34, 559.73 and 84.79 ms. Single pass became the large-seat default. Its tiny coverage loss relative to restarts is deliberate. These results are from different panels and should not be divided across panels.

## 4. Reliability and limits

- Twenty new shards cover 200,000 synthetic events, seeds 1500000–1699999, 30,755,054 allowed pair evaluations, 3,420,165 eligible guest instances and 1,442,293 proposed pairs. About 51.27 CPU seconds in four workers. Peak individual worker RSS 122,256 KiB. No tested permission, block, uniqueness, accounting or aggregate dominance assertion failed. These are matching tests, not complete events.
- A separate 2,000-case constrained run returned complete plans, with 1,784 repeats in 341 of the 1,000 group scenarios. The exact proof does not cover these heterogeneous constraints. Among 10,423 eligible instances without interests, 3,984 got proposals and 9,529 did under universal optional-round consent. The latter assumption is optimistic. No algorithm can responsibly guarantee every guest a match.
- Venue recovery branches on the smallest remaining legal slot domain. Every returning guest whose old slot is already impossible must move. Counting those guests plus fixed moves bounds the remaining objective below. Search prunes by this bound and can stop with an incumbent and a nonoptimal status. Worst-case time is factorial. Custom geometry is limited to 300 slots and a default 30,000 search nodes. All 1,000 small ring cases agreed with exhaustive permutation, 922 feasible and 78 infeasible. These use repeated structural patterns. Four larger simple cancellation cases up to 200 each required exactly one move. This does not prove performance on arbitrary layouts. Missing edges in a venue map cannot be detected automatically.
- Adversarial snapshots yielded 2,500 pairs for 5,000 uniform guests and for 5,000 complementary profiles, zero for absent evidence, revoked access and all-veto cases. A negated phrase exposed a false word match. The new entry point disables that signal. This does not solve language understanding. Topic dictionaries still require permission and moderation.
- Pulse, Play, Passport and snapshot rechecks are offline adapters. The release worker, user interface, transactional publication, capacity monitoring, end-to-end human trial, multilingual evaluation and demographic fairness audit remain outside this branch. Never expose raw model outputs or personal signals. Follow the pilot and rollback sequence in the parent report. Disable on any consent failure. Restore only a still-valid draft.

The defensible result is a set of tested engineering methods and a bounded mathematical certificate. It provides no evidence for replacing the full platform today.
