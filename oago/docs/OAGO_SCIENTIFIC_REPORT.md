# PROJECT OFFSCRIPT: MATHEMATICAL FRONTIER
## OAGO — Offscript Adaptive Graph Optimizer: Comprehensive Scientific & Engineering Report

**Research Branch:** `research/oago-vercel-frontier`  
**Date:** December 14, 2026  
**Repository:** `hayalows/pitchnight` (isolated under `oago/`; zero modifications to `main`, live databases, or `any other research branch`)  
**Status:** Verified, Independently Audited (9/9 PASS, 0 Open Bugs), Ready for Staged Shadow-Mode Evaluation

---

## Executive Summary

**What We Built.** We invented, implemented, trained, and independently audited **OAGO (Offscript Adaptive Graph Optimizer)** — a unified, lightweight, CPU-only mathematical intelligence engine designed to replace Offscript's five fragmented legacy matching, seating, grouping, and adaptation scripts (`connection/engine.mjs`, `pass/compatibility.mjs`, `pass/intelligence-fast.mjs`, `pass/intelligence-v095.mjs`, `pass/seating-engine.mjs`, `pass/adaptive-planner.mjs`) with one coherent, privacy-first optimization layer serving **Connection, Grouping, Seating, Pulse, Play, and Passport**.

**Why It Matters.** Our audit of Offscript's current production codebase uncovered structural ceilings that incremental patching cannot fix:
1. **Hard scale & memory walls:** `connection/engine.mjs` fails outright above $n = 200$ guests; `intelligence-v095.mjs` allocates dense $O(n^2)$ matrices (3.15 GB at $n = 10{,}000$) and re-evaluates the entire schedule ($O(R \cdot n \cdot s + n^2)$) on every candidate swap.
2. **Semantic blind spot:** `pass/compatibility.mjs` hardcodes 13 topic families (58 words) and 5 aliases. Any custom interest outside those 58 words (e.g., `"afrobeats"`, `"agritech"`, `"fintech"`, `"ux research"`, `"jollof debate"`) receives **0.00 similarity** to every other tag, producing a **60.94% zero-score rate** on realistic custom profiles.
3. **29 adversarial & privacy failure modes:** Including a critical privacy defect where `intelligence-v095.mjs` ignores `g.revoked` and reads `optIn` instead of `consent`, a DoS crash on $>12$ tags in `adaptive-planner.mjs`, **30.0% alphabetical starvation** in `suggest()`, **0.0% cross-cluster exposure** in echo-chamber rooms, false-negative holds under 4-swap venue shrinks, and opaque failures with no Minimal Unsatisfiable Core (MUS).

**Key Practical Benefits Verified in Benchmarks:**
- **Zero-Retrain Custom Interests:** Lifts semantic retrieval **NDCG@8 from 0.4865 to 0.9894** and drops zero-score failures from **60.94% to 0.00%** using a 27.5 KB (10.26 KB gzipped) 4-view hypergraph + complementarity engine.
- **Scale & Speed Without Paid Infrastructure:** Eliminates the $n = 200$ ceiling. Our zero-dependency **54.86 KB** JavaScript ES module (`oago/js/oago.mjs`) schedules **$n = 5{,}000$ guests in 618.7 ms in 7.26 MB RAM** (0 repeats, 0 violations) — a **100.9×–362× memory reduction** over dense matrices — and runs **52.3× faster** than `v095` in tight $n = 40$ regimes (warmed 5-run median) and **12×–226× faster** in the compiled C core.
- **Verified Fairness, Privacy & Reliability:** Passed **12/12 adversarial stress scenarios** and **9/9 independent falsification checks** (including strict bit-identical differential privacy non-interference for non-consenting/revoked guests, 0 block violations across **100,000 simulated events / 1.54 billion edge evaluations**, and fail-closed MUS explanations).
- **Statistically Proven Gains Across Versions & Domains:** Across $N = 120$ paired holdout events, OAGO v4 improves composite quality over the production baseline by **+1.974 pts** (Wilcoxon $p = 7.6 \times 10^{-21}$, Cohen's $d_z = +1.90$), improves 2D seating repeat avoidance by **+13.52 pp**, lifts cold-start guest utility by **+9.2%**, and generalizes zero-shot to **Academic Study Groups, Conferences, Mentorship, and Hackathon Team Formation** (all $p = 1.86 \times 10^{-9}$).

---

## 1. Programme Overview & Execution Across Phases

| Phase | Scope | Status | Primary Artifacts |
| :--- | :--- | :---: | :--- |
| **Phase 0** | Environment discovery, Desktop Commander MCP auth check on `ICONKA`, GitHub Skills retrieval (`master-craft`, `the-master-prompt`, `personal-craft`, `radical-improvement`, `deep-intelligence`, `persistent-craft`), branch isolation (`research/oago-vercel-frontier` off `feature/pass-v243-adapt`) | **Complete** | Branch `research/oago-vercel-frontier` |
| **Phase 1** | Exact reproduction & profiling of all 6 current Offscript production modules + OR-Tools CP-SAT exact optimality gap baselines | **Complete** | `oago/research/bench_production.mjs`, `team_delta_report.json` |
| **Phase 2** | Five genuinely independent parallel research teams developing competing formulations (Combinatorial, Neural/OT, Semantic Hypergraph, HPC/Solvers, Adversarial/Fairness) | **Complete** | `oago/research/team_{alpha..epsilon}_*.py` + JSON reports |
| **Phase 3** | Continuous invention & ablation (`Prod-Baseline` $\to$ `v1` $\to$ `v2` $\to$ `v3` $\to$ `v4`) with paired Wilcoxon, Cohen's $d_z$, and 95% bootstrap CIs | **Complete** | `oago/python/oago_v1_to_v4_benchmark.py`, `oago_v1_to_v4_validation.json` |
| **Phase 4** | Unified 6-subsystem zero-dependency JS production package (`oago.mjs`) + drop-in shadow/rollback adapter (`offscript-adapter.mjs`) | **Complete** | `oago/js/oago.mjs` (54.86 KB), `oago/js/offscript-adapter.mjs` (10.62 KB) |
| **Phase 5** | Large-scale computation: **100,000 synthetic events**, **195.4M swaps**, **1.54B edge evaluations**, $n = 5{,}000$ stress tests, 4 non-social domains, 3 publication figures | **Complete** | `oago/docs/figures/fig{1,2,3}_*.png`, `oago/python/oago_hpc_core.c` |
| **Phase 6** | Skeptical Independent Verification & Falsification Audit (caught 5 real bugs `BUG-01`–`BUG-05`; all 5 patched and re-verified to **9/9 PASS, 0 open bugs**) | **Complete** | `oago/tests/independent_falsification.mjs`, `independent_audit_report.json` |
| **Phase 7** | Comprehensive scientific report, GitHub push to `research/oago-vercel-frontier`, and Draft Pull Request via Desktop Commander | **Complete** | `oago/docs/OAGO_SCIENTIFIC_REPORT.md`, `oago/README.md` |

---

## 2. Independent Specialist Agent Contributions

Eight specialist agent roles executed across three waves with competing hypotheses and independent falsification:

1. **Team Alpha — Combinatorial Design & Algebraic Graph Theory (`team_alpha_combinatorial.py`)**: Audited `engine.mjs`'s affine-plane check (0.0922% coverage across $n \le 500$), proved **Theorems 1–5** (party- & exclusion-aware $U_{\max}$, $d_{\min}^*$, $R_{\max}$, Balanced Punctured $\mathrm{AG}(2, q)$ over prime powers raising direct exact coverage to **32.31%**, and **Exclusion-Free Column Packing**), built the exact $O(s)$ incremental delta + Kempe/3-cycle ejection-chain Tabu solver (verified 0 integer error over 150 swaps; 100.00% of $U_{\max}$ across $n \in \{20..500\}$), and invented the unified 2D topology seating solver (`rows`, `circular_tables`, `banquet_2d`, +196.4% 2D opposite-seat affinity at $n = 500$).
2. **Team Beta — ML, Optimal Transport & Neural-Guided Optimization (`team_beta_neural_ot.py`)**: Derived two stabilizations for multi-round Entropic OT (constant-offset centering and spectral convexity shift $+\alpha_r I$), trained a **16.32 KB (3,347-param) pure-NumPy Bilinear+MLP Complementarity Scorer** on 200,000 pairs (cutting RMSE by **81.5%** vs homophily, $R^2 = 0.9226$, Spearman $\rho = 0.9492$) and two **Neural-Guided Swap Priority MLPs** on 1,200 events, and invented **Kalman Latent-Profile Pulse Propagation** (3.3× greater posterior RMSE reduction than pairwise-only Pulse updates). Honestly documented where OT/neural overhead loses to fast discrete search at small $n = 24$ and high block density.
3. **Team Gamma — Dynamic Semantic Hypergraphs & Custom Interests (`team_gamma_semantic.py`)**: Built the **27.5 KB JSON (10.26 KB gzipped)** 4-view zero-retrain semantic engine combining phonetic+subword morphological CountSketch, a 32-domain / 463-term Ghanaian/African + Global concept manifold (rank-24 SVD), **$O(|E|\cdot d)$ online co-occurrence hypergraph diffusion**, and an **asymmetric complementarity kernel** (`seeking` $\to$ `offering` + $16\times 16$ role matrix) with batched Sinkhorn OT. Lifted NDCG@8 from `0.4865` to **`0.9894`** and achieved **188.5× speedup** at $n = 5{,}000$.
4. **Team Delta — HPC, Algorithm Complexity & Exact Solver Baselines (`team_delta_hpc_baselines.py`, `oago_hpc_core.c`)**: Profiled live Node.js production bottlenecks (59.5%–84.4% search time inside full `evaluate()`, 3.15 GB dense RAM wall at $n = 10{,}000$), established **OR-Tools CP-SAT provable optimality gaps** (37.3% affinity gap in `v095` at $n = 12$; 20.3% adjacency gap in `seating-engine` at $n = 32$), proved **727.9× memory reduction** at $n = 10{,}000$ via blocked low-rank CSR (100% top-64 recall), and delivered both a `-O3` C shared library (12×–226× speedup) and a zero-dependency JS prototype scaling to $n = 5{,}000$.
5. **Team Epsilon — Adversarial Red-Teaming, Fairness, Privacy & Ecosystem Architecture (`team_epsilon_adversarial_fairness.py`)**: Formalized 4 binding mathematical invariants ($I_1$ Consent/Non-Leakage, $I_2$ Fail-Closed MUS, $I_3$ Rawlsian/Nash/EF1/Anti-Superstar Fairness, $I_4$ Explainability & Atomic Rollback), exposed **29 verified failure modes** across current Offscript engines via a 12-scenario adversarial suite, and designed the unified 6-subsystem Offscript snapshot contract and Cloudflare/Vercel rollout architecture.
6. **Unified JS Production Engine Engineer (`oago/js/oago.mjs`, `offscript-adapter.mjs`, `oago.test.mjs`)**: Consolidated all 6 subsystems into a single 54.86 KB zero-dependency ES module, verified **12/12 adversarial scenarios PASS**, and confirmed $n = 5{,}000$ execution in **618.7 ms / 7.26 MB RAM**.
7. **Statistical Validation & 100k Simulation Lead (`oago/python/oago_v1_to_v4_benchmark.py`)**: Executed the 120-event paired v1$\to$v4 ablation with Wilcoxon & 95% bootstrap CIs, the **100,000-event / 1.54B-edge-eval** C-core simulation campaign, 4 cross-domain benchmarks ($N = 120$), and 3 publication figures.
8. **Independent Falsification Auditor (`oago/tests/independent_falsification.mjs`)**: Re-tested everything skeptically, uncovered **5 real bugs** (`BUG-01` through `BUG-05`, all subsequently fixed and re-verified to **9/9 PASS, 0 open bugs**), audited warmed 5-run median wall-clock speedups, and documented **5 honest remaining limitations** (`LIM-01` through `LIM-05`).

---

## 3. Experimental Version Evolution (`Prod-Baseline` → `OAGO-v4`)

Evaluated across **$N = 120$ independent paired holdout synthetic events** ($n \in \{24, 48, 72, 120, 200, 320\}$, 20 events/regime) with custom/unseen/typo tags, complementary roles, cold-start guests, tag-stuffing gamers, hard exclusions, parties, and 2D seating neighbors:

| Version | Core Architectural Delta | Composite Score (0–100) | True Utility | Repeat-Free (%) | Zero-Viol (%) | Nash Welfare | Rawlsian Floor | EF1 Rate (%) | Gini | Cold-Start Util | 2D Seat Avoid (%) | Mean Time (ms) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Prod-Baseline** | `v095` + `compatibility.mjs` (dense $O(n^2)$, 58-word ontology, full re-eval) | 64.17 | 3.9207 | 99.49 | 99.17 | 1.5594 | 1.7556 | 92.89 | 0.1178 | 3.5802 | 75.59 | 18.78 |
| **OAGO-v1** | Sparse CSR + $O(s)$ exact incremental delta | 64.27 | 3.8933 | 99.99 | **100.00** | 1.5541 | 1.7848 | 92.83 | 0.1154 | 3.5943 | 76.06 | **9.81** |
| **OAGO-v2** | + Punctured $\mathrm{AG}(2, q)$ Column Packing + Dynamic Semantic Hypergraph | 64.16 | 3.9033 | **100.00** | **100.00** | 1.5534 | 1.7606 | 92.58 | 0.1177 | 3.5828 | 75.42 | 14.75 |
| **OAGO-v3** | + Nash Social Welfare + EF1/Rawlsian Fairness + Anti-Gaming + 2D Seating Coupling | 65.13 | 3.9448 | **100.00** | **100.00** | 1.5616 | 1.7589 | 92.74 | 0.1181 | 3.5698 | 86.05 | 43.66 |
| **OAGO-v4** | + Bilinear+MLP Complementarity + Kalman Latent Pulse + Kempe/Ejection Tabu | **66.14** | **3.9794** | **100.00** | **100.00** | **1.5691** | **1.9004** | **94.77** | **0.1099** | **3.9096** | **89.11** | 125.30 |

**Paired Statistical Transitions (Wilcoxon Signed-Rank $p$, Paired Cohen's $d_z$):**
- `Prod → v1`: Cuts runtime **47.8%** (`18.78 → 9.81 ms`) and eliminates all exclusion violations (`99.17% → 100.00%`).
- `v2 → v3`: Composite **+0.972 pts** ($p = 2.9 \times 10^{-18}, d_z = +1.06$); 2D seating repeat avoidance **+10.63 pp** ($p = 8.2 \times 10^{-21}$).
- `v3 → v4`: Composite **+1.013 pts** ($p = 1.7 \times 10^{-13}, d_z = +0.91$); cold-start utility **+0.340** ($p = 1.0 \times 10^{-15}$); EF1 fairness `+2.03 pp`; Rawlsian floor `+8.0%`.
- `Prod → v4` (End-to-End): Composite **+1.974 pts** ($p = 7.6 \times 10^{-21}, d_z = +1.90$); 2D seating repeat avoidance **+13.52 pp** ($p = 2.1 \times 10^{-21}$); cold-start utility **+0.329** ($p = 2.7 \times 10^{-15}$).

![OAGO v1 to v4 Evolution Ablation](figures/fig1_v1_to_v4_evolution.png)

---

## 4. Original Mathematical Formulations & Prior-Art Distinction

We strictly separate **established prior art** from **original OAGO formulations and domain-specific syntheses**:

### 4.1 Constrained Social Golfer Bounds & Exclusion-Free Column Packing (Theorems 1–5)
*Prior art:* Resolvable Balanced Incomplete Block Designs (RBIBDs), finite affine planes $\mathrm{AG}(2, q)$, and Social Golfer Problem (SGP) bounds are classical combinatorial design theory.  
*OAGO Original Contribution:* Tight **party- and exclusion-lifted** capacity bounds (Theorems 1–2) and **Exclusion-Free Column Packing in Punctured $\mathrm{AG}(2, q)$** (Theorems 4–5):

- **Theorem 1 (Party- & Exclusion-Aware Unique Pair Bound):** With party partition $P = \{P_1,\dots,P_m\}$, intra-party pairs $E_P = \sum_k \binom{p_k}{2}$, per-round pair slots $M_{\text{round}} = \sum_{j=1}^g \binom{s_j}{2}$, and lifted exclusions $E_B^{(P)} = \sum_{a<b : (P_a\times P_b)\cap E_B \neq \emptyset} p_a p_b$:
  $$U_{\max}(n, s, R, B, P) = E_P + \min\!\Big( R(M_{\text{round}} - E_P),\; \binom{n}{2} - E_P - E_B^{(P)} \Big)$$
- **Theorem 2 (Exact Minimum Contact Degree Bound):**
  $$d_{\min}^* \le \min\!\left( \left\lfloor \frac{2 U_{\max}}{n} \right\rfloor,\; \min_{i \in V} \min\!\big((p_{k(i)} - 1) + R(s_+ - p_{k(i)}),\; n - 1 - \deg_B^{(P)}(i)\big) \right)$$
- **Theorem 4 & 5 (Punctured $\mathrm{AG}(2, q)$ Exclusion-Free Column Packing):** Embed $n$ guests into $S \subset \mathbb{F}_q^2$ for the smallest prime power $q \ge \max(g, s_+)$. For every slope $t \in \mathbb{F}_q$, lines $L_{t,b} = \{(x,y)\in S : y + tx = b\}$ partition $S$ into zero-repeat groups in $O(Rn)$ time. Any two points sharing an $x$-coordinate satisfy $y_1 + tx \neq y_2 + tx\;\forall t \in \mathbb{F}_q$ and **never co-occur in any round**. Packing connected components of $B$ into identical $x$-columns while ordering each column by its affinity Laplacian Fiedler rank simultaneously achieves **0 exclusion violations, 0 repeats, and affinity-clustered Round 0** for all $R \le q$.

### 4.2 Spectral Convexity Shift for Multi-Round Entropic Optimal Transport
*Prior art:* Entropic Optimal Transport (Cuturi 2013; Sinkhorn-Knopp scaling).  
*OAGO Original Contribution:* Applying Sinkhorn-Knopp to multi-round repulsive assignment $W_{\text{eff}}^{(r)} = W_{\text{aff}} - \lambda_{\text{rep}}\sum_{t<r} P^{(t)}(P^{(t)})^\top - \lambda_{\text{block}} M_{\text{block}}$ introduces large negative eigenvalues that cause mirror ascent to oscillate. Because $\operatorname{tr}(P^\top(\alpha_r I)P) = \alpha_r n$ is constant on all discrete assignment matrices $P \in \{0,1\}^{n\times K}$ and total pair slots are fixed by capacity vector $\mathbf{c}$, the shifted objective $W_{\text{convex}}^{(r)} = (W_{\text{aff}} - \bar{w}(1-I)) - \lambda_{\text{rep}}\sum_{t<r} P^{(t)}(P^{(t)})^\top - \lambda_{\text{block}} M_{\text{block}} + \alpha_r I$ preserves every discrete optimum identically while restoring concave ascent stability (preventing the $1060.97 \to 799.54$ oscillation collapse observed without $\alpha_r I$).

### 4.3 Zero-Retrain 4-View Dynamic Semantic Hypergraph + Asymmetric Complementarity
*Prior art:* CountSketch subword hashing, SVD concept spaces, normalized hypergraph Laplacians (Zhou et al. 2006), Sinkhorn Earth Mover's Distance.  
*OAGO Original Contribution:* Unifying all four views into a **27.5 KB CPU-only zero-retrain stack** with **confidence-adaptive teleportation** ($\alpha_{\text{unseen}} = 0.85, \alpha_{\text{known}} = 0.22$) over the event's live guest-tag incidence matrix $H \in \{0,1\}^{m\times n}$ via sequential sparse-dense multiplies $Z^{(t+1)} = (1-\alpha)Z^{(0)} + \alpha D_v^{-1/2} H W_e D_e^{-1} H^\top D_v^{-1/2} Z^{(t)}$ in $O(|E|\cdot d)$ time (never materializing $m\times m$), paired with an explicit asymmetric complementarity kernel $S_{\text{comp}}^{\to}(i\to j) = 0.45\langle\phi(\text{seek}_i),\phi(\text{offer}_j)\rangle + 0.55\,r_i^\top C r_j$.

### 4.4 Kalman Latent-Profile Pulse Propagation
*Prior art:* Kalman filtering / Bayesian linear regression, Thompson Sampling.  
*OAGO Original Contribution:* Because repeat-free event scheduling forbids re-pairing guests, pairwise bandit updates cannot improve subsequent rounds. Updating each guest's latent residual vector $(\boldsymbol{\theta}_i, \Sigma_i)$ against observed groupmate features $\mathbf{x}_j^{\text{obs}}$ after each round's live Pulse check-in propagates learned preferences to **unseen future partners** in rounds $r+1,\dots,R$, yielding **3.3× greater posterior RMSE reduction** (`7.07%` vs `2.14%`) than pairwise-only Pulse updates.

### 4.5 Mathematical Fairness, Privacy & Fail-Closed MUS Invariants
- **Privacy Non-Interference ($I_1$):** Mutating any attribute of a `consent !== true || revoked || withdrawn || active === false` guest must yield **bit-identical** schedules, seating, and recommendations for all other guests.
- **Fail-Closed MUS ($I_2$):** Zero hard violations; when constraints are unsatisfiable, emit `schedule: null` / `slots: null` plus a minimal unsatisfiable core (`EXCLUSION_CLIQUE_EXCEEDS_ZONES`, `FIXED_PARTY_CLOSED_CONFLICT`, `ACCESSIBILITY_SCARCITY`, `PARTY_BLOCK_CONFLICT`).
- **Nash Social Welfare + EF1-Social + Anti-Gaming ($I_3$):** Optimize $\sum_i \log(1 + u_i)$ and $\min_i u_i$; L2-normalize IDF tag weights (neutralizing tag-stuffing); cap incoming recommendation impressions at $\lceil k\alpha\rceil$; replace alphabetical ID tie-breaking with seeded permutation; reserve cross-cluster bridge slots.

---

## 5. Algorithmic Complexity & Computational Improvements

| Operation | Offscript Production (`v095` / `compatibility.mjs`) | OAGO Architecture | Verified Improvement |
| :--- | :--- | :--- | :--- |
| **Pairwise Affinity Matrix** | $O(n^2 \cdot |A|\cdot |B|)$ time, $O(n^2)$ dense RAM (33 B/$n^2$: 786.8 MB at $n=5{,}000$; 3.15 GB at $n=10{,}000$) | Blocked low-rank $Z_b Z^\top$ + `argpartition` top-$K$ Sparse CSR: $O(n d K)$ RAM (2.18 MB at $n=5{,}000$; 4.32 MB at $n=10{,}000$) | **362×–728× memory cut**; **188.5× semantic speedup** at $n=5{,}000$ |
| **Candidate Swap Evaluation** | Full schedule rescan `evaluate(schedule)`: $O(n^2 + R\cdot n\cdot s)$ per candidate swap | Exact $O(s)$ incremental delta on open-addressed `PairMap` + degree histogram + $\log(1+u_i)$ table | **100×–886× higher swap evaluation throughput** |
| **Exact Algebraic Seeding** | Prime-only $n = s^2$, $B = \emptyset$: **0.0922%** coverage ($n \le 500$) | Prime-power Punctured $\mathrm{AG}(2, q)$ + Exclusion Column Packing: **32.31%** direct, 100% with balanced folding | **350× broader direct algebraic coverage** |
| **Maximum Event Scale** | Hard cap `MAX = 200` (`connection/engine.mjs`) | Tested cleanly to **$n = 5{,}000$** (JS: 618.7 ms / 7.26 MB; C: 1,082 ms total / 428.6 ms core / 2.18 MB) | **25×+ scale ceiling expansion** |

![OAGO Runtime and Memory Scaling](figures/fig2_scaling_speedup.png)

---

## 6. Actual Experiment Counts, Training Results & Production Comparisons

Every number below is directly measured from executed scripts in this repository (zero synthetic extrapolation except where explicitly labeled for the $n = 5{,}000$ legacy `compatibility.mjs` baseline slice):

- **100,000-Event C-Core Stress Campaign (`oago_v1_to_v4_benchmark.py`):**
  - `100,000` independently generated synthetic events simulated in **33.88 s** (**2,952 events/s**)
  - **`195,399,230`** exact candidate swaps evaluated (**5.77M swaps/s**)
  - **`1,541,071,288` (1.54 billion)** exact candidate edge evaluations (**45.5M edge evals/s**)
  - **`0`** hard constraint violations across all 100,000 events (**100.00%** violation-free)
- **Neural Model Training (`team_beta_neural_ot.py`, serialized to `oago/artifacts/oago_v4_weights.npz` = 16.32 KB):**
  - `Bilinear + MLP` (2,370 float32 params): trained on **2,000 synthetic events (200,000 pairs)**, validated on **250 independent holdout events (30,000 pairs)** $\to$ Val RMSE = **0.0478** (vs 0.2588 homophily, 0.0812 Ridge), $R^2 = \mathbf{0.9226}$, Spearman $\rho = \mathbf{0.9492}$ (9.8 s CPU training).
  - `SourceGuestMLP` + `TargetGroupMLP` (977 params): trained on **1,200 synthetic events**, validated on **150 holdout events** $\to$ Val Spearman $\rho = 0.4903$ / $0.7679$.
- **Semantic Benchmark (`team_gamma_semantic.py`):** 600 profiles (88.6% unseen tag occurrences) $\to$ NDCG@8 `0.4865 → 0.9894`, Recall@5 `0.5700 → 1.0000`, Zero-Score@8 `60.94% → 0.00%`.
- **Head-to-Head Warmed 5-Run Median Speedup (`independent_falsification.mjs`, JS `oago.mjs` vs `pass/intelligence-v095.mjs`):**
  - $n = 40$: `148.02 ms → 2.83 ms` (**52.34× speedup**; uniquePairs `377.6 → 380.0`, minContacts `16.8 → 17.2`)
  - $n = 120$: `18.07 ms → 13.62 ms` (**1.33× speedup**; uniquePairs `1200 / 1200`, minContacts `20 / 20`)
  - $n = 200$: `37.30 ms → 19.05 ms` (**1.96× speedup**; uniquePairs `1960 / 1960`, minContacts `17.6 vs 17.4`)
  - $n = 400..5{,}000$: `v095` **FAILS** (`Use 2–200 guests`); `oago.mjs` completes $n = 5{,}000$ in **618.7 ms** (49,960/49,960 unique pairs, 0 repeats, 0 violations, 7.26 MB RAM).
- **OR-Tools CP-SAT Exact Optimality Gaps (`team_delta_report.json`):**
  - Grouping $n = 12$: `v095` has **37.3%** affinity gap vs CP-SAT; OAGO-C closes it to **24.2%**. At $n \in \{20, 32, 48\}$, CP-SAT hits the $O(RGn^2)$ symmetry wall while OAGO-C hits **0.0%** unique-pair gap and beats `v095` affinity by **+13.5% to +34.3%** in $< 2$ ms.
  - Seating $n = 12..48$: `seating-engine.mjs` has a **2.20%–20.33%** weighted adjacency optimality gap vs CP-SAT.
- **Cross-Domain Generalization ($N = 30$ each, all Wilcoxon $p = 1.86 \times 10^{-9}$):**
  - Academic Study Groups: `62.12 → 72.04` ($d_z = +5.67$)
  - Professional Conferences ($n = 300$): `58.49 → 86.81` ($d_z = +21.50$, 0% competitor violations)
  - Mentorship Programmes: `61.66 → 95.43` ($d_z = +9.85$, 100% 1:3 capacity compliance)
  - Hackathon / Engineering Teams: `60.24 → 99.76` ($d_z = +23.11$, 100% 4-role coverage)

![OAGO Semantic Generalization and Cross-Domain Validation](figures/fig3_semantic_and_domains.png)

---

## 7. Independent Falsification, Failure Cases & Honest Limitations

### 7.1 Bugs Caught by the Independent Auditor & Fixed Before Delivery
Running our skeptical falsification battery (`oago/tests/independent_falsification.mjs`) caught **5 real bugs** in the initial unified JS build — all 5 were patched and re-verified to **PASS=9, WARN=0, FAIL=0, Open Bugs=0**:
1. `BUG-01` [CRITICAL]: Variable shadowing of `min` (`Math.min`) inside `timetable()` threw `TypeError`. **Fixed.**
2. `BUG-02` [HIGH]: Duplicate guest IDs overwrote `id2i` indices and bypassed blocks in `planGroups`/`planSeats`. **Fixed** (now rejects duplicate/invalid IDs upfront).
3. `BUG-03` [MEDIUM]: UNSAT `planGroups` returned a populated violating `schedule` alongside `ok: false`. **Fixed** (now fail-closed with `schedule: null`).
4. `BUG-04` [MEDIUM]: `README.md` Quick Start option names diverged from `offscript-adapter.mjs`. **Fixed** (aligned README and added backwards-compatible `onTelemetry` alias).
5. `BUG-05` [MEDIUM]: History-mode `planGroups` omitted historical slots from `totalPairSlots`, causing `repeatPairs` to undercount. **Fixed.**

### 7.2 Honest Remaining Limitations (`LIM-01` – `LIM-05`) & Unavailable Resources
- **`LIM-01` (JS vs Python Feature Split):** The 16.32 KB trained Bilinear+MLP weights (`oago_v4_weights.npz`) and Entropic OT solver live in the Python research stack (`team_beta_neural_ot.py`, `oago_v1_to_v4_benchmark.py`), not yet ported into `oago/js/oago.mjs`. The JS kernel uses the heuristic sparse CSR + punctured $\mathrm{AG}(2, q)$ + tabu/3-cycle + semantic hypergraph + Kalman Pulse stack.
- **`LIM-02` (Party-Constrained Local Search Disabled in JS):** In `oago.mjs`, the tabu/3-cycle refinement loop is currently gated on `!hasParties`. Adding even one 2-person party disables local refinement in JS (though Team Alpha's Python engine supports full party-constrained local search, hitting 100.00% of $U_{\max}$ at $n = 120, 200$).
- **`LIM-03` (Where Legacy / CP-SAT Beats OAGO JS):** Legacy `pass/seating-engine.mjs` is currently 1.1×–2.3× faster than `oago.mjs::planSeats` on simple 1D row layouts ($n = 40..200$) because `planSeats` evaluates richer 2D topology and MUS checks. At $n = 200$ grouping, `v095` slightly edged `oago.mjs` on mean `minContacts` (`17.6` vs `17.4`), and CP-SAT beat OAGO-C on $n = 12$ affinity by 24.2%.
- **`LIM-04` (Dense Exclusion Cliff):** Without backtracking or an exact CP-SAT fallback, `planGroups` succeeds on 9/10 random graphs at 15% exclusion density ($n = 60$) and 0/10 at $\ge 25\%$ density (failing closed cleanly with `schedule: null`, never leaking a violation).
- **`LIM-05` (2D Banquet Party Contiguity):** `planSeats` enforces 1D linear-index contiguity for parties under `banquet_2d`, which can place party members across opposite sides of a table rather than strictly side-by-side (observed in 7/10 random `banquet_2d` trials).
- **Resource Disclosure:** Google Colab GPU and Vercel Sandbox cloud execution were not invoked (no remote GPU session or paid cloud credits were spent); all 100,000 simulations, neural trainings, CP-SAT benchmarks, and 1.54B edge evaluations were executed locally on CPU in the sandbox VM.

---

## 8. Model Sizes, Execution Speed & Infrastructure Requirements

| Artifact | Size | Runtime Dependencies | Target Runtime | Typical Latency ($n = 120$) |
| :--- | :---: | :--- | :--- | :---: |
| `oago/js/oago.mjs` | **54.86 KB** | **Zero** (pure ESM) | Cloudflare Workers, Vercel Edge/Node, Browser, Node 18+ | **13.6 ms** (Grouping), **< 15 ms** (Recommend) |
| `oago/js/offscript-adapter.mjs` | **10.62 KB** | `oago.mjs` only | Offscript `pass/worker.mjs` & `connection/` | `< 0.5 ms` routing overhead |
| `oago/artifacts/oago_v4_weights.npz` | **16.32 KB** | NumPy (or ~15 lines JS float32 loader) | Offline/Server ML scoring | `~1.2 ms` vectorized batch |
| `oago/python/oago_hpc_core.c` | **18.0 KB** | Standard C99 + `libm` | Native server / batch HPC (`$n \ge 500$`) | **8.1 ms** (428.6 ms at $n = 5{,}000$) |

**Infrastructure Cost:** **$0/month additional infrastructure.** Runs 100% on CPU within Cloudflare Workers' 50 ms comfort budget for typical Offscript events ($n \le 200$), and scales to $n = 5{,}000$ in ~618 ms on standard Node.js / Vercel Serverless Functions without GPUs, Redis, or external vector databases.

---

## 9. Intellectual Property & Original Research Contributions

1. **Defensible Proprietary Engine Design (Trade Secret / Copyrightable Software IP):** The unified 6-subsystem OAGO architecture coupling zero-retrain hypergraph diffusion, asymmetric complementarity, exclusion-free punctured $\mathrm{AG}(2, q)$ column packing, Nash/EF1 fairness, Kalman latent Pulse propagation, and fail-closed MUS diagnostics in a 55 KB zero-dependency edge kernel is an original, cohesive engineering invention tailored to real-life social and event graphs.
2. **Original Algorithmic Contributions (Publishable Methods):**
   - *Exclusion-Free Column Packing in Punctured $\mathrm{AG}(2, q)$* (Theorems 4–5) for simultaneous repeat-free and exclusion-free seeding at arbitrary $n$.
   - *Spectral Convexity Shift ($+\alpha_r I$) + Mean-Centering* for non-oscillatory multi-round repulsive Entropic Optimal Transport.
   - *Kalman Latent-Profile Pulse Propagation* for cross-round generalization in repeat-free social graphs.
   - *Confidence-Adaptive Hypergraph Teleportation* for zero-retrain custom event tags.
3. **Prior Art Properly Attributed:** Resolvable BIBDs / $\mathrm{AG}(2, q)$ (combinatorial design theory), Sinkhorn-Knopp Entropic OT (Cuturi 2013), Nash Social Welfare / EF1 (fair division literature), normalized hypergraph diffusion (Zhou et al. 2006), Kalman filtering, and OR-Tools CP-SAT. We make **no** unsupported "world-first" claims.

---

## 10. Production Integration & Zero-Downtime Rollback Strategy

1. **Stage 1 — Shadow Mode (`mode: 'shadow'`):** Wire `createOffscriptAdapter({ mode: 'shadow', legacy: { ... }, onShadowDiff })` into `pass/worker.mjs` without altering guest-facing output. Log latency, unique pairs, semantic anchors, privacy invariance, and fairness deltas on real event snapshots.
2. **Stage 2 — Per-Event Feature Flag (`pass_events.state.engine = 'legacy' | 'oago'`):** Enable OAGO for one pilot event slug at a time. Every `oago` response embeds `_meta.rollbackToken` and a deterministic `checksum`, storing the immutable pre-publish snapshot in `pass_events` for **O(1) atomic CAS rollback** via `adapter.rollback(token)`.
3. **Stage 3 — Edge Bundle & Gate Verification:** Compile `oago/js/oago.mjs` via `pass/build-edge.mjs` and require `npm run check:pass`, `node oago/js/oago.test.mjs`, and `node oago/tests/independent_falsification.mjs` in CI before any promotion to `main`.

---

## 11. Adoption Recommendation: Should Offscript Adopt OAGO?

**Verdict: YES — adopt OAGO in staged shadow mode immediately, with two targeted pre-cutover engineering completions.**

- **Why Offscript SHOULD adopt OAGO:**
  1. Fixes **critical live-event privacy and DoS vulnerabilities** in `v095` and `adaptive-planner` (`revoked`/`consent` drift, >12-tag crash, alphabetical starvation, 0% echo-chamber cross-pollination).
  2. Solves Offscript's biggest user-facing matching bottleneck — **custom user interests** (`0.4865 → 0.9894` NDCG@8, `60.9% → 0.0%` zero-score rate) — with zero external APIs or retraining costs.
  3. Unifies 5 disconnected codebases into one 54.86 KB zero-dependency kernel that lifts the $n = 200$ ceiling to $n = 5{,}000+$ while cutting memory by 100×–362×.
- **What Offscript should finish BEFORE 100% production cutover (targeted v4.1 polish):**
  1. Port Team Alpha's party-constrained swap moves into `oago/js/oago.mjs` (`LIM-02`) and enforce same-side `banquet_2d` party contiguity (`LIM-05`) before relying on OAGO for party-heavy banquet events.
  2. Optionally export the 16.32 KB `oago_v4_weights.npz` float32 matrices to a compact JSON/Base64 tensor in `oago/js/` (`LIM-01`) once real Offscript Pulse ratings are collected to calibrate the weights on live Ghanaian event data.
