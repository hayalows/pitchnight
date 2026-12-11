# Offscript · Mathematical Frontier 01

11 December 2026 · isolated research · synthetic guests only · no deployment

**Decision.** Pilot the guarded repair offline beside V2.4.2. Let staff compare a second, zero-repeat plan only when a room fits the design and the tradeoffs are visible. Preserve the existing recommendation and mutual-connection logic. Never treat a planned encounter as permission to contact someone.

[Mathematics and original sources](MATH.md) · [Execution and reproduction](AUDIT.md) · [First protocol](PROTOCOL.md) · [Challenge](CHALLENGE.md)

## What changed

The current engine uses a good seat assignment as an input to group planning. We also run the dependency in reverse before publication. After improving group membership, the planner reorders guests within the same rows to avoid using a group opportunity on an existing seat neighbor. It protects each previously anchored guest, not only a room average. Once seats are locked, this reorder is disabled.

A compatible guest-round means one person has at least one compatible group member in that round. An overlap counts a group pair that is also adjacent in the seating plan, once per round. A repeat counts an extra occurrence of a group pair, including active participants' shared history. These are separate quantities. Scores describe scheduled opportunities. No attendance, comfort, conversation, exchange of details or later friendship was observed.

### Fresh confirmation of guarded repair

84 events, 7,854 guest instances. Three seeds × seven profiles × four sizes (24, 55, 96, 199). Widths include 5, 6 and 8. Production means the unmodified planning functions invoked locally, not a request to production. The baseline simulates checked-in planning with provisional seats supplied as the adjacency signal. A second pass may reorder these seats only before anyone has received a confirmed seat.

| Measure | V2.4.2 | Guarded | Reading |
|---|---:|---:|---|
| Seat-neighbor occurrences in groups | 947 | 244 | 74.2% lower, 80 wins, 4 ties |
| Compatible guest-rounds | 12,964 | 14,141 | 9.1% higher, 34 wins, 50 ties |
| People covered at least once | 3,997 | 4,002 | Only five more across all events |
| People with compatible seats | 3,761 | 3,761 | All existing anchors retained |
| Sum of semantic affinity | 11,466.15 | 13,257.42 | 15.6% higher |
| Distinct group pairs | 65,717 | 65,738 | 21 more |
| Repeated group pairs | 61 | 40 | Six events improved |
| Expected covered guest-rounds at 80% iid attendance | 9,448.98 | 10,526.42 | Model only |
| Lost draft pairs, 12 churn cases | 6,331 | 6,185 | Includes unavoidable losses |
| Invalid returned plans | 0 | 0 | Checked fixture constraints |

The main gain is better distribution across rounds for guests already reached. A claim that 1,177 new people found a connection would be wrong. The average event avoided 8.37 overlaps. Resampling seven profile families as whole clusters 5,000 times gave a descriptive 95% range of 6.11–10.13 fewer, and 4.54–25.11 additional compatible guest-rounds. Only seven designed families exist. These intervals describe sensitivity to the mix, not population uncertainty. The scripts check membership, capacity, blocks, published locks, edge counts and profile-derived scores. The scorer reuses the product's topic definitions.

### Which mechanism helped?

The first holdout contained 84 events at 20, 53, 100 and 200 guests. Of 1,022 overlaps, group repair alone left 703. Conditional seat ordering reduced that to 362. The original joint policy increased compatible guest-rounds from 13,499 to 14,725. But nine events lost expected coverage under independent 80% attendance. A count of people with two partners was too coarse.

We added the truncated-degree test in [MATH.md](MATH.md). Replaying those cases left 369 overlaps and 14,711 compatible guest-rounds, with zero modeled declines at the five equal attendance rates. Fresh confirmation is the table above. When alternating synthetic guest attendance between 25% and 95%, guarded still lost expected coverage in five old cases and one fresh case. Guest parity is a stress input, never a learned prediction.

The more conservative **universal** option preserves every compatible pair in each round. On a third set of 84 cases it left 436 of 997 overlaps and increased compatible guest-rounds from 13,771 to 14,788. Guarded reached 382 and 14,986 respectively, while losing 8,619 original compatible pair-rounds in 37 cases. Pair substitution can help the room while failing a particular pair. See the exact counterexample in [analysis.txt](analysis.txt). Use universal when retaining every compatible opportunity matters. Neither method promises to preserve a person’s favorite partner if that relationship has not been expressed in the inputs.

### A different result for square rooms

When q² people form q groups of q over q rounds, the pattern of who never meets whom provides an exact test for zero-repeat feasibility in the supported finite fields. A single chain of nine blocked guests rules this out for 64 guests in eight rounds, even if each guest blocks only one or two others. This does **not** mean no safe schedule exists.

For 54 fresh synthetic events with q in 4, 5, 7, 8, 9 and 11, we compared full unblocked q+1 rounds, q rounds with sparse blocks, and q rounds with a blocked path. The below totals count repeated scenarios, not distinct people across events.

| Measure | Production | Field construction | Field + column exchanges (orbit) |
|---|---:|---:|---:|
| Group repeats | 15,657 | 0 | 0 |
| Distinct group pairs | 103,107 | 118,764 | 118,764 |
| Compatible guest-rounds | 24,010 | 23,922 | 24,891 |
| People covered at least once | 2,858 | 2,856 | 2,856 |
| Semantic affinity | 12,033.60 | 11,551.75 | 11,551.75 |
| Seat overlap | 2,653 | 1,598 | 1,598 |

The new construction attains the pair-slot upper bound in all 54 cases. Production already did so in 14. Orbit redistributes the **same** partners across rounds, adding 969 compatible guest-rounds to the field construction. It lost compatible guest-rounds versus production in five events. Total semantic affinity fell 4.0% versus production. A host prioritizing deeper common interests can reasonably prefer the original plan.

For 64 guests, eight rounds, seed 71387 and sparse blocks, production produced 257 repeats and 399 compatible guest-rounds. Orbit delivered zero and 419. The affinity sum fell from 161.0 to 149.1. No general improvement is claimed for arbitrary room sizes.

### Failures that changed the recommendation

- **Hard constraints.** With 40 people and only eight disjoint allowed cliques of five, production and the sparse planner found no plan. The forced-components path recovered all three test cases. Every safe plan must repeat 160 pairs over three rounds. Refusing to repeat would make this room impossible. The planner never removes a block.
- **Churn.** In 12 fresh cases, stability-first restored 5,297 of 6,624 old pair-rounds versus 293 for production and 439 for guarded. But it raised group repeats from 61 to 78 and lowered compatible guest-rounds from 2,471 to 2,148. Use only when minimizing reassignment is explicitly preferred. A 10% cancellation with one-for-one replacement is a limited arrival model. The disruption denominator includes departed guests. It does not measure physical movement.
- **Global optimality.** The exact joint model solved all 12 small instances at zero solver gap, with independent enumeration on all four eight-person cases. Production and guarded each hit just one optimum, averaging a 7.69% gap on the separate scalar oracle objective. Scale hit two with a 4.21% gap. The objective prioritizes distinct seat-plus-group partners, so these gaps cannot be interpreted as an accuracy or friendship score. In particular, width two leaves no useful within-row reorder. The candidate is deliberately conservative.
- **Large events.** The sparse method is fast but can repeat many pairings in small rooms. In the initial 84-case holdout, refined sparse still produced 1,151 repeats versus 440 for production. At 500–10,000 participants, production is unsupported. Across 51 held-out large cases, sparse refinement raised compatible guest-rounds from 158,729 to 235,744 and reduced 89 repeats to 16. These are internal comparisons only. The near-zero counts depend on the synthetic block density and four-round setup.

### Speed and memory

Separate fresh Node processes, fixed mixed seed 509. Median solver wall time in milliseconds, peak process RSS in MiB. Five repetitions at each small size and two above the cap. Input creation and independent audit excluded from the timer. RSS includes runtime and input. Runs alternated order. The main suite uses shared processes within a case, so use the isolated results here for cost comparisons.

| Guests | Production ms / MiB | Guarded ms / MiB | Sparse ms / MiB | Scale ms / MiB |
|---:|---:|---:|---:|---:|
| 20 | 105 / 59 | 115 / 59 | — | 18 / 50 |
| 100 | 93 / 65 | 137 / 70 | — | 79 / 68 |
| 200 | 145 / 68 | 297 / 89 | — | 190 / 85 |
| 1,000 | unsupported | unsupported | 54 / 56 | 306 / 106 |
| 10,000 | unsupported | unsupported | 446 / 150 | 6,571 / 444 |

The 200-person guarded plan was about twice as slow in this measurement. Ten thousand is an offline feasibility result. Neither timing nor memory justifies raising the Worker cap. No end-to-end browser, production CPU or live database test was run.

## Release recommendation

1. Keep V2.4.2 as fallback. Shadow-run guarded on synthetic rehearsals and an approved, disposable copy of the host workflow. Compare per-person floors, overlaps, total affinity and elapsed time before exposing a choice. Do not move a published seat.
2. Offer orbit only for certified square rooms where breadth matters. Display lost affinity, newly uncovered people and the actual number of repeats. If the certificate fails, keep blocks, allow repeats or change the event format with host approval.
3. Prefer universal when retaining compatible pair opportunities is a hard requirement. Use stability-first only as an explicitly selected draft repair. Never expose individual blocks or use one-sided interest signals to generate seating.
4. Before integration, add a versioned atomic plan review that rechecks the roster, constraints, consents and published prefix on acceptance. Reject stale plans. Measure the actual Worker cost under the intended plan. Keep 500+ offline. Test empty seats, accessibility and intact companion parties before adding those product commitments.
5. Evaluate real value across comparable event nights, randomizing whole rooms where possible because participants affect one another. Collect voluntary comfort, opportunity to speak and mutual opt-in outcomes. Missing responses must be reported. Avoid drawing conclusions from one night or treating a recommendation as contact consent.

**Verdict.** A practical advance with exact guarantees for narrow subproblems. No claim of a new general theorem, globally optimal social scheduling, or improved real-world friendships.
