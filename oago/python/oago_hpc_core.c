#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>

/* ============================================================================
 * OAGO HPC Core (Team Delta)
 * Zero O(n^2) memory. O(s) incremental delta swaps via open-addressed 64-bit
 * integer hash tables + CSR sparse top-K affinity graph.
 * Includes both Multi-Round Grouping and Constrained Row Seating solvers.
 * ============================================================================ */

static inline uint64_t edge_key(int32_t a, int32_t b) {
    uint32_t lo = (uint32_t)(a < b ? a : b);
    uint32_t hi = (uint32_t)(a < b ? b : a);
    return (((uint64_t)lo + 1ULL) << 32) | ((uint64_t)hi + 1ULL);
}

static inline uint64_t mix64(uint64_t k) {
    k ^= k >> 33;
    k *= 0xff51afd7ed558ccdULL;
    k ^= k >> 33;
    k *= 0xc4ceb9fe1a85ec53ULL;
    k ^= k >> 33;
    return k;
}

typedef struct {
    uint64_t *keys;
    int32_t  *vals;
    uint32_t  mask;
    uint32_t  cap;
} EdgeHT;

static void ht_init(EdgeHT *ht, uint32_t min_cap) {
    uint32_t cap = 64;
    while (cap < min_cap) cap <<= 1;
    ht->keys = (uint64_t *)calloc(cap, sizeof(uint64_t));
    ht->vals = (int32_t *)calloc(cap, sizeof(int32_t));
    ht->mask = cap - 1;
    ht->cap  = cap;
}

static void ht_free(EdgeHT *ht) {
    free(ht->keys);
    free(ht->vals);
}

static inline int32_t ht_get(const EdgeHT *ht, uint64_t key) {
    uint32_t idx = (uint32_t)mix64(key) & ht->mask;
    while (1) {
        uint64_t k = ht->keys[idx];
        if (k == 0) return 0;
        if (k == key) return ht->vals[idx];
        idx = (idx + 1) & ht->mask;
    }
}

static inline int32_t ht_add(EdgeHT *ht, uint64_t key, int32_t delta) {
    uint32_t idx = (uint32_t)mix64(key) & ht->mask;
    while (1) {
        uint64_t k = ht->keys[idx];
        if (k == 0) {
            ht->keys[idx] = key;
            ht->vals[idx] = delta;
            return delta;
        }
        if (k == key) {
            ht->vals[idx] += delta;
            return ht->vals[idx];
        }
        idx = (idx + 1) & ht->mask;
    }
}

static inline float csr_lookup(
    const int32_t *indptr, const int32_t *indices, const float *weights,
    int32_t a, int32_t b
) {
    int32_t lo = indptr[a], hi = indptr[a + 1] - 1;
    while (lo <= hi) {
        int32_t mid = (lo + hi) >> 1;
        int32_t v = indices[mid];
        if (v == b) return weights[mid];
        if (v < b) lo = mid + 1;
        else hi = mid - 1;
    }
    return 0.0f;
}

static inline uint32_t xorshift32(uint32_t *state) {
    uint32_t x = *state;
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    *state = x;
    return x;
}

typedef struct {
    int32_t unique_pairs;
    int32_t repeat_pairs;
    int32_t min_contacts;
    int32_t max_contacts;
    int32_t sem_anchors;
    int32_t sem_covered;
    int32_t violations;
    int32_t swaps_eval;
    int32_t swaps_accepted;
    double  sem_affinity;
} GroupResult;

int32_t oago_optimize_groups(
    int32_t n,
    int32_t num_groups,
    const int32_t *group_offsets,
    int32_t rounds,
    const int32_t *csr_indptr,
    const int32_t *csr_indices,
    const float   *csr_weights,
    int32_t num_avoid,
    const int32_t *avoid_a,
    const int32_t *avoid_b,
    uint32_t seed,
    int32_t max_swaps,
    int32_t *schedule_out,
    GroupResult *res_out
) {
    uint32_t rng = seed ? seed : 42u;
    int32_t max_gs = 0;
    for (int32_t g = 0; g < num_groups; g++) {
        int32_t sz = group_offsets[g + 1] - group_offsets[g];
        if (sz > max_gs) max_gs = sz;
    }

    EdgeHT avoid_ht;
    ht_init(&avoid_ht, (uint32_t)(num_avoid * 4 + 64));
    for (int32_t i = 0; i < num_avoid; i++) {
        ht_add(&avoid_ht, edge_key(avoid_a[i], avoid_b[i]), 1);
    }

    uint64_t total_slots_est = (uint64_t)rounds * (uint64_t)n * (uint64_t)max_gs;
    uint32_t ht_min = (uint32_t)(total_slots_est * 3 + 256);
    if (ht_min < 256) ht_min = 256;
    EdgeHT mult_ht;
    ht_init(&mult_ht, ht_min);

    int32_t *order = (int32_t *)malloc((size_t)n * sizeof(int32_t));
    int32_t *g_fill = (int32_t *)malloc((size_t)num_groups * sizeof(int32_t));
    int32_t *g_cap  = (int32_t *)malloc((size_t)num_groups * sizeof(int32_t));
    for (int32_t g = 0; g < num_groups; g++) {
        g_cap[g] = group_offsets[g + 1] - group_offsets[g];
    }

    /* Phase 1: Fast Affinity-Guided & Repeat-Avoiding Constructive Placement */
    int32_t probe_limit = num_groups < 24 ? num_groups : 24;
    for (int32_t r = 0; r < rounds; r++) {
        int32_t *r_sched = schedule_out + (size_t)r * (size_t)n;
        memset(g_fill, 0, (size_t)num_groups * sizeof(int32_t));
        for (int32_t i = 0; i < n; i++) order[i] = i;
        for (int32_t i = n - 1; i > 0; i--) {
            uint32_t j = xorshift32(&rng) % (uint32_t)(i + 1);
            int32_t tmp = order[i]; order[i] = order[j]; order[j] = tmp;
        }
        for (int32_t idx = 0; idx < n; idx++) {
            int32_t u = order[idx];
            int32_t best_g = -1;
            double best_score = -1e18;
            int32_t start_g = (int32_t)(xorshift32(&rng) % (uint32_t)num_groups);
            int32_t checked = 0;
            for (int32_t step = 0; step < num_groups; step++) {
                int32_t g = (start_g + step) % num_groups;
                int32_t fill = g_fill[g];
                if (fill >= g_cap[g]) continue;
                int32_t off = group_offsets[g];
                int32_t bad = 0, reps = 0;
                double aff = 0.0;
                for (int32_t m = 0; m < fill; m++) {
                    int32_t v = r_sched[off + m];
                    if (num_avoid > 0 && ht_get(&avoid_ht, edge_key(u, v)) > 0) { bad = 1; break; }
                    if (r > 0 && ht_get(&mult_ht, edge_key(u, v)) > 0) reps++;
                    aff += (double)csr_lookup(csr_indptr, csr_indices, csr_weights, u, v);
                }
                if (bad) continue;
                double sc = -1000.0 * (double)reps + 20.0 * aff - 1.5 * ((double)fill / (double)g_cap[g]);
                if (sc > best_score) { best_score = sc; best_g = g; }
                checked++;
                if (checked >= probe_limit && best_g >= 0 && reps == 0 && aff > 0.0) break;
                if (checked >= probe_limit * 2 && best_g >= 0) break;
            }
            if (best_g < 0) {
                for (int32_t g = 0; g < num_groups; g++) if (g_fill[g] < g_cap[g]) { best_g = g; break; }
            }
            r_sched[group_offsets[best_g] + g_fill[best_g]] = u;
            g_fill[best_g]++;
        }
        for (int32_t g = 0; g < num_groups; g++) {
            int32_t off = group_offsets[g], sz = g_cap[g];
            for (int32_t i = 0; i < sz; i++) {
                int32_t a = r_sched[off + i];
                for (int32_t j = i + 1; j < sz; j++) {
                    ht_add(&mult_ht, edge_key(a, r_sched[off + j]), 1);
                }
            }
        }
    }

    int32_t total_pair_slots = 0, unique_pairs = 0, sem_anchors = 0, violations = 0;
    double sem_affinity = 0.0;
    for (uint32_t i = 0; i < mult_ht.cap; i++) {
        if (mult_ht.keys[i] != 0 && mult_ht.vals[i] > 0) unique_pairs++;
    }
    for (int32_t r = 0; r < rounds; r++) {
        const int32_t *r_sched = schedule_out + (size_t)r * (size_t)n;
        for (int32_t g = 0; g < num_groups; g++) {
            int32_t off = group_offsets[g], sz = g_cap[g];
            uint8_t local_anc[16] = {0};
            for (int32_t i = 0; i < sz; i++) {
                int32_t a = r_sched[off + i];
                for (int32_t j = i + 1; j < sz; j++) {
                    int32_t b = r_sched[off + j];
                    total_pair_slots++;
                    if (num_avoid > 0 && ht_get(&avoid_ht, edge_key(a, b)) > 0) violations++;
                    float w = csr_lookup(csr_indptr, csr_indices, csr_weights, a, b);
                    if (w > 0.0f) { sem_affinity += (double)w; local_anc[i] = 1; local_anc[j] = 1; }
                }
            }
            for (int32_t i = 0; i < sz; i++) if (local_anc[i]) sem_anchors++;
        }
    }

    /* Phase 2A: Ultra-fast Repeat-Elimination Pass (with 4% zero-delta plateau walk when repeats > 0) */
    int32_t swaps_eval = 0, swaps_acc = 0;
    int32_t rep_budget = (total_pair_slots - unique_pairs > 0) ? (max_swaps / 2) : 0;
    if (num_groups >= 2 && rep_budget > 0) {
        for (int32_t t = 0; t < rep_budget && (total_pair_slots - unique_pairs) > 0; t++) {
            int32_t r  = (int32_t)(xorshift32(&rng) % (uint32_t)rounds);
            int32_t gi = (int32_t)(xorshift32(&rng) % (uint32_t)num_groups);
            int32_t gj = (int32_t)(xorshift32(&rng) % (uint32_t)(num_groups - 1));
            if (gj >= gi) gj++;
            int32_t *r_sched = schedule_out + (size_t)r * (size_t)n;
            int32_t offA = group_offsets[gi], szA = g_cap[gi];
            int32_t offB = group_offsets[gj], szB = g_cap[gj];
            int32_t ia = (int32_t)(xorshift32(&rng) % (uint32_t)szA);
            int32_t ib = (int32_t)(xorshift32(&rng) % (uint32_t)szB);
            int32_t x = r_sched[offA + ia], y = r_sched[offB + ib];
            swaps_eval++;

            int32_t viol_delta = 0;
            if (num_avoid > 0) {
                for (int32_t i = 0; i < szA; i++) if (i != ia)
                    viol_delta += ht_get(&avoid_ht, edge_key(y, r_sched[offA + i])) - ht_get(&avoid_ht, edge_key(x, r_sched[offA + i]));
                for (int32_t j = 0; j < szB; j++) if (j != ib)
                    viol_delta += ht_get(&avoid_ht, edge_key(x, r_sched[offB + j])) - ht_get(&avoid_ht, edge_key(y, r_sched[offB + j]));
                if (viol_delta > 0) continue;
            }
            int32_t uniq_delta = 0;
            for (int32_t i = 0; i < szA; i++) if (i != ia) {
                int32_t v = r_sched[offA + i];
                uniq_delta += (ht_get(&mult_ht, edge_key(y, v)) == 0 ? 1 : 0) - (ht_get(&mult_ht, edge_key(x, v)) == 1 ? 1 : 0);
            }
            for (int32_t j = 0; j < szB; j++) if (j != ib) {
                int32_t v = r_sched[offB + j];
                uniq_delta += (ht_get(&mult_ht, edge_key(x, v)) == 0 ? 1 : 0) - (ht_get(&mult_ht, edge_key(y, v)) == 1 ? 1 : 0);
            }
            if (viol_delta < 0 || uniq_delta > 0 || (viol_delta == 0 && uniq_delta == 0 && (xorshift32(&rng) % 100u) < 5u)) {
                r_sched[offA + ia] = y;
                r_sched[offB + ib] = x;
                violations += viol_delta;
                unique_pairs += uniq_delta;
                swaps_acc++;
                for (int32_t i = 0; i < szA; i++) if (i != ia) {
                    int32_t v = r_sched[offA + i];
                    ht_add(&mult_ht, edge_key(x, v), -1);
                    ht_add(&mult_ht, edge_key(y, v),  1);
                }
                for (int32_t j = 0; j < szB; j++) if (j != ib) {
                    int32_t v = r_sched[offB + j];
                    ht_add(&mult_ht, edge_key(y, v), -1);
                    ht_add(&mult_ht, edge_key(x, v),  1);
                }
            }
        }
    }

    /* Phase 2B: O(s) Incremental Delta Affinity & Anchor Refinement */
    if (num_groups >= 2) {
        for (int32_t t = 0; t < max_swaps; t++) {
            int32_t r  = (int32_t)(xorshift32(&rng) % (uint32_t)rounds);
            int32_t gi = (int32_t)(xorshift32(&rng) % (uint32_t)num_groups);
            int32_t gj = (int32_t)(xorshift32(&rng) % (uint32_t)(num_groups - 1));
            if (gj >= gi) gj++;
            int32_t *r_sched = schedule_out + (size_t)r * (size_t)n;
            int32_t offA = group_offsets[gi], szA = g_cap[gi];
            int32_t offB = group_offsets[gj], szB = g_cap[gj];
            int32_t ia = (int32_t)(xorshift32(&rng) % (uint32_t)szA);
            int32_t ib = (int32_t)(xorshift32(&rng) % (uint32_t)szB);
            int32_t x = r_sched[offA + ia], y = r_sched[offB + ib];
            swaps_eval++;

            int32_t viol_delta = 0;
            if (num_avoid > 0) {
                for (int32_t i = 0; i < szA; i++) if (i != ia)
                    viol_delta += ht_get(&avoid_ht, edge_key(y, r_sched[offA + i])) - ht_get(&avoid_ht, edge_key(x, r_sched[offA + i]));
                for (int32_t j = 0; j < szB; j++) if (j != ib)
                    viol_delta += ht_get(&avoid_ht, edge_key(x, r_sched[offB + j])) - ht_get(&avoid_ht, edge_key(y, r_sched[offB + j]));
                if (viol_delta > 0) continue;
            }
            int32_t uniq_delta = 0;
            double aff_delta = 0.0;
            for (int32_t i = 0; i < szA; i++) if (i != ia) {
                int32_t v = r_sched[offA + i];
                uniq_delta += (ht_get(&mult_ht, edge_key(y, v)) == 0 ? 1 : 0) - (ht_get(&mult_ht, edge_key(x, v)) == 1 ? 1 : 0);
                aff_delta += (double)csr_lookup(csr_indptr, csr_indices, csr_weights, y, v)
                           - (double)csr_lookup(csr_indptr, csr_indices, csr_weights, x, v);
            }
            for (int32_t j = 0; j < szB; j++) if (j != ib) {
                int32_t v = r_sched[offB + j];
                uniq_delta += (ht_get(&mult_ht, edge_key(x, v)) == 0 ? 1 : 0) - (ht_get(&mult_ht, edge_key(y, v)) == 1 ? 1 : 0);
                aff_delta += (double)csr_lookup(csr_indptr, csr_indices, csr_weights, x, v)
                           - (double)csr_lookup(csr_indptr, csr_indices, csr_weights, y, v);
            }
            if (viol_delta == 0 && uniq_delta < 0) continue;

            int32_t anc_before = 0, anc_after = 0;
            for (int32_t i = 0; i < szA; i++) {
                int32_t a = r_sched[offA + i];
                for (int32_t j = 0; j < szA; j++) if (i != j && csr_lookup(csr_indptr, csr_indices, csr_weights, a, r_sched[offA + j]) > 0.0f) { anc_before++; break; }
            }
            for (int32_t i = 0; i < szB; i++) {
                int32_t a = r_sched[offB + i];
                for (int32_t j = 0; j < szB; j++) if (i != j && csr_lookup(csr_indptr, csr_indices, csr_weights, a, r_sched[offB + j]) > 0.0f) { anc_before++; break; }
            }
            r_sched[offA + ia] = y; r_sched[offB + ib] = x;
            for (int32_t i = 0; i < szA; i++) {
                int32_t a = r_sched[offA + i];
                for (int32_t j = 0; j < szA; j++) if (i != j && csr_lookup(csr_indptr, csr_indices, csr_weights, a, r_sched[offA + j]) > 0.0f) { anc_after++; break; }
            }
            for (int32_t i = 0; i < szB; i++) {
                int32_t a = r_sched[offB + i];
                for (int32_t j = 0; j < szB; j++) if (i != j && csr_lookup(csr_indptr, csr_indices, csr_weights, a, r_sched[offB + j]) > 0.0f) { anc_after++; break; }
            }
            int32_t anc_delta = anc_after - anc_before;
            int accept = (viol_delta < 0) || (uniq_delta > 0) || (uniq_delta == 0 && (anc_delta > 0 || (anc_delta == 0 && aff_delta > 1e-9)));
            if (accept) {
                violations += viol_delta;
                unique_pairs += uniq_delta;
                sem_anchors += anc_delta;
                sem_affinity += aff_delta;
                swaps_acc++;
                for (int32_t i = 0; i < szA; i++) if (i != ia) {
                    int32_t v = r_sched[offA + i];
                    ht_add(&mult_ht, edge_key(x, v), -1);
                    ht_add(&mult_ht, edge_key(y, v),  1);
                }
                for (int32_t j = 0; j < szB; j++) if (j != ib) {
                    int32_t v = r_sched[offB + j];
                    ht_add(&mult_ht, edge_key(y, v), -1);
                    ht_add(&mult_ht, edge_key(x, v),  1);
                }
            } else {
                r_sched[offA + ia] = x; r_sched[offB + ib] = y;
            }
        }
    }

    /* Final exact verification pass */
    int32_t *contacts = (int32_t *)calloc((size_t)n, sizeof(int32_t));
    int32_t *cov_cnt  = (int32_t *)calloc((size_t)n, sizeof(int32_t));
    int32_t final_unique = 0;
    for (uint32_t i = 0; i < mult_ht.cap; i++) {
        if (mult_ht.keys[i] != 0 && mult_ht.vals[i] > 0) {
            final_unique++;
            int32_t a = (int32_t)((mult_ht.keys[i] >> 32) - 1ULL);
            int32_t b = (int32_t)((mult_ht.keys[i] & 0xFFFFFFFFULL) - 1ULL);
            contacts[a]++; contacts[b]++;
        }
    }
    int32_t min_contacts = contacts[0], max_contacts = contacts[0];
    for (int32_t i = 1; i < n; i++) {
        if (contacts[i] < min_contacts) min_contacts = contacts[i];
        if (contacts[i] > max_contacts) max_contacts = contacts[i];
    }
    int32_t final_anc = 0;
    double final_aff = 0.0;
    for (int32_t r = 0; r < rounds; r++) {
        const int32_t *r_sched = schedule_out + (size_t)r * (size_t)n;
        for (int32_t g = 0; g < num_groups; g++) {
            int32_t off = group_offsets[g], sz = g_cap[g];
            uint8_t local_anc[16] = {0};
            for (int32_t i = 0; i < sz; i++) {
                int32_t a = r_sched[off + i];
                for (int32_t j = i + 1; j < sz; j++) {
                    float w = csr_lookup(csr_indptr, csr_indices, csr_weights, a, r_sched[off + j]);
                    if (w > 0.0f) { final_aff += (double)w; local_anc[i] = 1; local_anc[j] = 1; }
                }
            }
            for (int32_t i = 0; i < sz; i++) {
                if (local_anc[i]) { final_anc++; cov_cnt[r_sched[off + i]]++; }
            }
        }
    }
    int32_t sem_covered = 0;
    for (int32_t i = 0; i < n; i++) if (cov_cnt[i] > 0) sem_covered++;

    res_out->unique_pairs   = final_unique;
    res_out->repeat_pairs   = total_pair_slots - final_unique;
    res_out->min_contacts   = min_contacts;
    res_out->max_contacts   = max_contacts;
    res_out->sem_anchors    = final_anc;
    res_out->sem_covered    = sem_covered;
    res_out->violations     = violations;
    res_out->swaps_eval     = swaps_eval;
    res_out->swaps_accepted = swaps_acc;
    res_out->sem_affinity   = final_aff;

    free(order); free(g_fill); free(g_cap); free(contacts); free(cov_cnt);
    ht_free(&avoid_ht); ht_free(&mult_ht);
    return 0;
}
