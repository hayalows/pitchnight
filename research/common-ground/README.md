# Common Ground — OffScript V3 experimental research
Date: 2026-12-10. Status: research only; not a release or patent claim.

## Decision
Keep V2.3.1 production unchanged. Preserve the existing engine as a fallback. Continue Atlas (fast, safe schedule generation), Resonance (uncertainty-aware opportunity optimization), and Voice/Tempo (optional low-friction activity design). Never force disclosure or speech, infer private traits, or use minutes spent on phones as a success metric. Synthetic inputs only.

## Source and reproducibility
- Branch starts at site main 8e7eaab9d4c948c50fef727917f663f661bfb8c0.
- Baseline algorithm snapshot: 3d01354d20c880b39525e946f36011de226e08a2, embedded in phase1/benchmark.cjs; source matches known relevant live-engine markers, not a byte-for-byte production certification. For 500-person comparisons only, MAX is increased from 200 to 500 in memory. No actual production 500-person support is implied.
- Phase 1: archived original laptop benchmark, stress harness and actual reports. Run from phase1 with Node 24: node benchmark.cjs; node stress.cjs. These generate report.json and stress-results.json; use a disposable checkout to avoid overwriting recorded evidence.
- Phase 2: from this directory, node phase2/benchmark.cjs /tmp/cg-phase2.json; node phase2/attention.cjs /tmp/cg-attention.json. Use a writable output path appropriate to your OS. No npm dependencies, network, real data, or database needed. Phase 2 was executed in a V8 isolate; the CLI harness uses the same algorithm function. Wall-clock timings diagnostic, not production latency. No full site regression run because application source was untouched.

## Observed synthetic results
Phase 1 stress: 1,000 successful schedules/replans, 335,377 guest instances, 2,340,902 distinct pair opportunities; no blocked/repeated pair violations in the checked schedules. Impossible all-blocked case rejected. See phase1/stress-results.json.
Phase 2 matching: 18 events, 4,500 guest instances per policy, 45,000 pair opportunities per policy. 72 event/world comparisons. Affinity-only mean lift 0.82 pp; robust mean lift 0.98 pp. Worst modeled held-out regression -6.91 pp vs -3.89 pp. Robust improves 53/72 held-out comparisons; affinity-only 48/72. Three private-profile mutation checks pass. Worst proxy mean change -0.0130 pp; worst fixed-cohort change 0.0000 pp; worst dynamic bottom-quintile change -0.1251 pp. Proxy guards do not guarantee actual outcomes; note the dynamic-cohort metric is reported, not constrained. Combined robust+structured modeled lift 8.77 pp. Existing grouping+structured modeled lift 7.70 pp; additional robust matching with structured activity 1.07 pp. This difference is a scenario decomposition, not a causal estimate.
Phase 2 attention sensitivity: 12 new events, 4200 guest instances, 1440 scenario cells including controls. Full uptake, zero overhead: reciprocal-attention mean +7.84 pp; equal-contact model 0; arithmetic exposure +1.10 pp. 50% uptake, 1 minute overhead: +0.26 pp under reciprocal mechanism, -3.16 pp equal contact, -2.57 pp arithmetic. 2 minutes overhead at 50% uptake: all three mechanisms negative. These are conditional results. The first idealized activity model is not a release basis. Optional invitations must be brief and never enforce talking. Check the full grid for negatives.
There is no actual attendee outcome evidence, independent replication, or end-to-end 500-person API rehearsal. There is no guarantee of individual human chemistry.

## Mathematical connection: limited attention
If k participants have allocated speaking times t_i >= 0 summing to T, and pair exposure is approximated by sqrt(t_i t_j), then
sum_{i<j} sqrt(t_i t_j) = ((sum_i sqrt(t_i))^2 - T)/2 <= (k-1)T/2 by Cauchy-Schwarz.
Equality occurs at equal time allocation. Under arithmetic mean exposure, the aggregate unweighted pair exposure is already constant for any allocation; equalizing time does not create additional aggregate exposure in that model. This explains why benefit depends on mechanism. For nonnegative symmetric pair weights W with zero diagonal, setting x_i=sqrt(t_i) makes weighted exposure x^T W x/2, bounded above by T lambda_max(W)/2 via the Rayleigh quotient. A nonnegative leading eigenvector attains the relaxation when no additional constraints exist. These are standard inequalities, not novel theorems or evidence of actual behavior. With voluntary participation, individual bounds, varying attention and uncertainty, this becomes a constrained robust allocation problem. Do not translate mathematical speaking-time recommendations into mandatory behavior.

## Evidence and prior art
- Miller, Valkov, Abel (2025), Combinatorial solutions to the Social Golfer Problem and Social Golfer Problem with Adjacent Group Sizes: https://arxiv.org/abs/2507.23376
- Krause et al. (2008), Robust Submodular Observation Selection: https://www.jmlr.org/papers/v9/krause08b.html. No claimed approximation guarantee for our constrained local search.
- Joel, Eastwick, Finkel (2017), Is Romantic Desire Predictable?: https://doi.org/10.1177/0956797617714580. Romantic speed dating is a distinct context; specific dyadic prediction failed in that study.
- Rohrer, Keller, Elwert (2021), Proximity can induce diverse friendships: https://doi.org/10.1371/journal.pone.0255097. Semester-long classroom intervention is not transferable effect size.
- Ingram and Morris (2007), Do People Mix at Mixers?: https://business.columbia.edu/faculty/research/do-people-mix-mixers-structure-homophily-and-life-party
- Fairness formulation review: https://pmc.ncbi.nlm.nih.gov/articles/PMC10081824/
- Temporal contact duration: https://doi.org/10.1140/epjds/s13688-023-00444-z
- Conservative contextual linear bandits: https://arxiv.org/abs/1611.06426 (method to investigate, not implemented).
- Causal effects under interference: https://arxiv.org/abs/1305.6156; two-stage design: https://pmc.ncbi.nlm.nih.gov/articles/PMC2600548/
- Group communication and collective intelligence: https://pubmed.ncbi.nlm.nih.gov/20929725/; nonlinear models of talking: https://pubmed.ncbi.nlm.nih.gov/31789199/
- Firecrawl secondary: 50 additional ranked research records across five queries, focused reading/verification; not a full systematic literature review or exhaustive prior-art search.

## Next experimental gates
1. Verify full baseline bundle against production revision and actual API, not only solver source. Expand stress to 10,000 heterogeneous schedules, extreme constraint graphs, accessibility, indivisible companion groups, attendance churn, fixed seats, failure recovery and rate limits. Measure 500-person end-to-end performance in disposable environment.
2. Treat the robust objective as a candidate with explicit fallback. Test competing duration, fatigue, opt-out, hidden preferences and group interaction mechanisms with independent holdout seeds; assess lower tail and privacy cohorts.
3. Run a small cluster-randomized event pilot comparing existing group planning with and without optional prompts. Then compare matching policies separately; account for interference across group rotations, baseline covariates, cluster size and missing responses. Measure voluntary mutual connection, feeling heard, comfort and seven-day follow-up; never equate scheduled encounters with friendship. Use an independent analyst and power calculation before drawing causal conclusions.
4. Calibrate outcomes on consenting data only; reserve held-out editions, track calibration error, drift, selection bias, uncertainty, and manual safety controls. Do not collect recordings, private contact details, or sensitive traits for modeling.
5. Review prior art and IP protection before publishing any further proprietary implementation. This repo is public; the branch is not confidential.

## Skills and limitations
Master Craft manual routing, Personal Craft depth-before-execution/radical improvement, Deep Intelligence and Model Assurance were inspected at f1d2089fff2befb288c597480c42b830a0cb5e39. Protocol files were committed before the new experiments. Full recursive inventory and automated Master Craft planner were not run; independent reviewer not obtained. No application code, main branch, deployments or production data were changed. Phase I's separate Python activity experiment is not part of this branch; phase II attention experiments are fully archived. 
