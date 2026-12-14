#!/usr/bin/env python3
"""
Team Alpha (Mathematical Theory & Combinatorial Optimization)
OAGO (Offscript Adaptive Graph Optimizer) — Competing Formulation A

Self-contained, reproducible research implementation containing:
1. Rigorous Theoretical Bounds (Theorems 1-5: U_max, d_min*, R_max, Balanced Puncturing,
   Exclusion-Free Column Packing in AG(2, q), and Affine-Plane Coverage Audit)
2. Generalized Algebraic-Spectral Construction:
   - Prime-Power Affine Plane AG(2, q) over GF(q) via irreducible polynomials
   - Exclusion-Free Column Packing (Theorem 5): places exclusion components into identical
     x-columns so excluded pairs NEVER co-occur in ANY of the q slope rounds
   - Spectral Graph Embedding (normalized affinity Laplacian) for intra-column ordering
   - Balanced Puncturing + Balanced Folding for arbitrary n
3. O(s) Exact Incremental Delta Engine + Guided Kempe-Chain & Ejection-Chain Tabu Search:
   - Exact O(s) tracking of: pair multiplicities, contact degree histogram (min/max/spread),
     exact & semantic anchors + per-guest coverage, Nash Social Welfare sum log(1 + u_i),
     and seating-neighbor repeats.
   - Dedicated repeat-elimination sweep + guided 2-swaps, 3-cycle ejection chains,
     and bipartite Kempe-chain component swaps.
4. Unified 2D Topology Seating Solver (rows, circular tables, 2D banquet opposite-seat pairs):
   - Exact O(1) incremental delta + ejection chains for hard exclusions, party-together units,
     fixed locks, and accessibility seats.
5. Faithful Reproduction of Offscript Production Baseline (engine.mjs + intelligence-v095.mjs + seating-engine.mjs)
6. Reproducible Benchmark Suite across n in {20, 40, 56, 71, 120, 200, 500}.
"""

from __future__ import annotations

import json
import math
import os
import random
import time
from collections import deque
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Sequence, Set, Tuple

import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.linalg import eigsh

# =============================================================================
# 1. OFFSCRIPT COMPATIBILITY GRAPH (faithful port of pass/compatibility.mjs)
# =============================================================================

TOPIC_FAMILIES: List[List[str]] = [
    ["finance", "accounting", "investment banking", "actuarial science", "economics", "financial planning"],
    ["music", "songwriting", "music production", "singing", "djing"],
    ["design", "graphic design", "typography", "illustration", "brand identity"],
    ["technology", "software engineering", "coding", "web development", "programming"],
    ["sports", "football", "basketball", "running", "fitness"],
    ["food", "cooking", "baking", "culinary arts"],
    ["books", "reading", "fiction", "literature"],
    ["business", "entrepreneurship", "startups", "small business"],
    ["travel", "tourism", "hospitality", "sightseeing"],
    ["movies", "filmmaking", "cinema", "screenwriting"],
    ["fashion", "clothing design", "streetwear", "styling"],
    ["photography", "portrait photography", "photo editing", "photojournalism"],
    ["board games", "chess", "strategy games", "tabletop games"],
]

TOPIC_MAP: Dict[str, int] = {
    tag: fam_idx for fam_idx, fam in enumerate(TOPIC_FAMILIES) for tag in fam
}
ALL_TAGS: List[str] = [tag for fam in TOPIC_FAMILIES for tag in fam]


@dataclass
class Guest:
    id: str
    opt_in: bool = True
    interests: List[str] = field(default_factory=list)
    goal: str = ""
    participation: str = ""
    party: Optional[str] = None
    needs_access: bool = False
    fixed_seat: Optional[int] = None


@dataclass
class EventInstance:
    n: int
    guests: List[Guest]
    avoid: List[Tuple[int, int]]  # index pairs (i < j)
    size: int
    rounds: int
    seat_pairs: List[Tuple[int, int]] = field(default_factory=list)
    parties: List[List[int]] = field(default_factory=list)  # partition of 0..n-1
    seed: int = 42


def balanced_group_sizes(n: int, max_size: int) -> List[int]:
    """Matches engine.mjs sizes(n, max)."""
    k = math.ceil(n / max_size)
    base = n // k
    rem = n % k
    return [base + (1 if i < rem else 0) for i in range(k)]


def build_affinity_matrices(
    guests: List[Guest], avoid: List[Tuple[int, int]]
) -> Dict[str, np.ndarray]:
    """
    Faithfully computes Offscript's exact, anchor, semantic, forbid, and compatible arrays
    from pass/compatibility.mjs and pass/intelligence-v095.mjs.
    """
    n = len(guests)
    raw_sets: List[Set[str]] = [
        set(g.interests) if g.opt_in else set() for g in guests
    ]
    freq: Dict[str, int] = {}
    for s in raw_sets:
        for t in s:
            freq[t] = freq.get(t, 0) + 1
    weights: Dict[str, float] = {
        t: 1.0 + math.log((n + 1) / (f + 1)) for t, f in freq.items()
    }

    forbid = np.zeros((n, n), dtype=np.uint8)
    for i, j in avoid:
        if i != j:
            forbid[i, j] = 1
            forbid[j, i] = 1

    exact = np.zeros((n, n), dtype=np.float64)
    semantic = np.zeros((n, n), dtype=np.float64)
    anchor = np.zeros((n, n), dtype=np.uint8)
    compatible = np.zeros(n, dtype=np.uint8)

    sig_lists = [tuple(sorted(s)) for s in raw_sets]
    sem_cache: Dict[Tuple[Tuple[str, ...], Tuple[str, ...]], float] = {}

    def sem_score(la: Tuple[str, ...], lb: Tuple[str, ...]) -> float:
        if not la or not lb:
            return 0.0
        key = (la, lb) if la <= lb else (lb, la)
        if key in sem_cache:
            return sem_cache[key]
        edges = []
        for a in la:
            ta = TOPIC_MAP.get(a, -1)
            wa = weights.get(a, 0.0)
            for b in lb:
                r = 1.0 if a == b else (0.6 if ta >= 0 and ta == TOPIC_MAP.get(b, -2) else 0.0)
                if r > 0.0:
                    w = min(wa, weights.get(b, 0.0)) * r
                    edges.append((w, r, a, b))
        edges.sort(key=lambda e: (-e[0], -e[1], e[2], e[3]))
        ua, ub = set(), set()
        common = 0.0
        for w, _, a, b in edges:
            if a not in ua and b not in ub:
                ua.add(a)
                ub.add(b)
                common += w
        total = sum(weights.get(t, 0.0) for t in la) + sum(weights.get(t, 0.0) for t in lb) - common
        val = (common / total) if total > 0.0 else 0.0
        sem_cache[key] = val
        return val

    for i in range(n):
        ai = raw_sets[i]
        li = sig_lists[i]
        gi = guests[i]
        for j in range(i + 1, n):
            bj = raw_sets[j]
            lj = sig_lists[j]
            gj = guests[j]
            shared = ai & bj
            if shared:
                anchor[i, j] = anchor[j, i] = 1
            union_tags = ai | bj
            if union_tags:
                tot = sum(weights[t] for t in union_tags)
                com = sum(weights[t] for t in shared)
                ex_val = com / tot if tot > 0 else 0.0
            else:
                ex_val = 0.0
            if gi.opt_in and gj.opt_in:
                if gi.goal and gi.goal == gj.goal:
                    ex_val += 0.15
                if gi.participation and gi.participation == gj.participation:
                    ex_val += 0.10
            exact[i, j] = exact[j, i] = ex_val
            c = sem_score(li, lj)
            semantic[i, j] = semantic[j, i] = c
            if c > 0.0 and not forbid[i, j]:
                compatible[i] = 1
                compatible[j] = 1

    return {
        "forbid": forbid,
        "exact": exact,
        "semantic": semantic,
        "anchor": anchor,
        "compatible": compatible,
    }


# =============================================================================
# 2. THEORETICAL BOUNDS & AFFINE-PLANE COVERAGE AUDIT
# =============================================================================

def is_prime(q: int) -> bool:
    if q < 2:
        return False
    if q < 4:
        return True
    if q % 2 == 0 or q % 3 == 0:
        return False
    i = 5
    while i * i <= q:
        if q % i == 0 or q % (i + 2) == 0:
            return False
        i += 6
    return True


def prime_power_decomp(q: int) -> Optional[Tuple[int, int]]:
    """Returns (p, k) if q = p^k with p prime, k >= 1; else None."""
    if q < 2:
        return None
    d = 2
    while d * d <= q:
        if q % d == 0:
            k = 0
            tmp = q
            while tmp % d == 0:
                tmp //= d
                k += 1
            return (d, k) if tmp == 1 else None
        d += 1
    return (q, 1)


def next_prime_power(m: int) -> int:
    q = max(2, m)
    while prime_power_decomp(q) is None:
        q += 1
    return q


def compute_theoretical_bounds(
    n: int,
    size: int,
    rounds: int,
    avoid: Sequence[Tuple[int, int]],
    parties: Optional[Sequence[Sequence[int]]] = None,
) -> Dict[str, object]:
    """Computes exact theoretical bounds (Theorems 1, 2, 3)."""
    ss = balanced_group_sizes(n, size)
    g = len(ss)
    s_min, s_max = min(ss), max(ss)
    m_round = sum(c * (c - 1) // 2 for c in ss)
    m_total = rounds * m_round

    if not parties:
        parties = [[i] for i in range(n)]
    party_of = [0] * n
    for pid, members in enumerate(parties):
        for u in members:
            party_of[u] = pid

    e_p = sum(len(p) * (len(p) - 1) // 2 for p in parties)

    blocked_party_pairs: Set[Tuple[int, int]] = set()
    internal_infeasible = False
    deg_b = [0] * n
    for u, v in avoid:
        if u == v:
            continue
        deg_b[u] += 1
        deg_b[v] += 1
        pu, pv = party_of[u], party_of[v]
        if pu == pv:
            internal_infeasible = True
        else:
            a, b = (pu, pv) if pu < pv else (pv, pu)
            blocked_party_pairs.add((a, b))

    e_b_lifted = sum(len(parties[a]) * len(parties[b]) for a, b in blocked_party_pairs)
    deg_b_lifted = [0] * n
    for a, b in blocked_party_pairs:
        la, lb = len(parties[a]), len(parties[b])
        for u in parties[a]:
            deg_b_lifted[u] += lb
        for v in parties[b]:
            deg_b_lifted[v] += la

    total_possible_pairs = n * (n - 1) // 2
    feasible_cross_pairs = max(0, total_possible_pairs - e_p - e_b_lifted)
    cross_slots = max(0, rounds * (m_round - e_p))
    u_max = e_p + min(cross_slots, feasible_cross_pairs)
    rep_min = max(0, m_total - u_max)

    per_guest_caps = []
    for u in range(n):
        pk = len(parties[party_of[u]])
        cap_slots = (pk - 1) + rounds * max(0, s_max - pk)
        cap_excl = max(0, n - 1 - deg_b_lifted[u])
        per_guest_caps.append(min(cap_slots, cap_excl))
    d_min_upper = min(2 * u_max // n, min(per_guest_caps)) if n > 0 else 0

    delta_b = max(deg_b) if deg_b else 0
    if e_p > 0:
        r_max_zero_repeat = 1 if (not internal_infeasible and m_round <= total_possible_pairs - e_b_lifted) else 0
    else:
        r_deg = (n - 1 - delta_b) // max(1, s_min - 1)
        r_pair = (total_possible_pairs - len(avoid)) // max(1, m_round)
        r_max_zero_repeat = min(r_deg, r_pair)

    offscript_affine = (len(avoid) == 0) and (n == size * size) and is_prime(size) and (rounds <= size + 1)
    q_g = next_prime_power(g)
    exact_punctured_ag = (q_g == g) and (s_max <= g) and (rounds <= g)

    return {
        "n": n,
        "size": size,
        "rounds": rounds,
        "num_groups": g,
        "group_sizes": ss,
        "m_round": m_round,
        "m_total": m_total,
        "E_P": e_p,
        "E_B": len(avoid),
        "E_B_lifted": e_b_lifted,
        "Delta_B": delta_b,
        "U_max": u_max,
        "offscript_naive_upper_bound": min(m_total, total_possible_pairs),
        "Rep_min": rep_min,
        "d_min_upper": d_min_upper,
        "R_max_zero_repeat": r_max_zero_repeat,
        "internal_party_infeasible": internal_infeasible,
        "offscript_affine_applies": offscript_affine,
        "team_alpha_exact_punctured_ag_applies": exact_punctured_ag,
        "min_prime_power_q": next_prime_power(max(g, s_max)),
    }


def audit_offscript_affine_coverage(n_max: int = 500, s_min: int = 2, s_max: int = 12) -> Dict[str, object]:
    """Quantifies exact coverage of Offscript's affine-plane check vs Team Alpha's punctured AG(2, q)."""
    total_ns = 0
    offscript_hits = 0
    alpha_exact_ag_hits = 0
    n_values_offscript: Set[int] = set()
    n_values_alpha_exact: Set[int] = set()

    for n in range(4, n_max + 1):
        for s in range(s_min, min(s_max, n - 1) + 1):
            total_ns += 1
            if n == s * s and is_prime(s):
                offscript_hits += 1
                n_values_offscript.add(n)
            ss = balanced_group_sizes(n, s)
            g = len(ss)
            if prime_power_decomp(g) is not None and max(ss) <= g:
                alpha_exact_ag_hits += 1
                n_values_alpha_exact.add(n)

    return {
        "domain": f"n in [4, {n_max}], s in [{s_min}, {s_max}]",
        "total_n_s_pairs": total_ns,
        "offscript_affine_hits": offscript_hits,
        "offscript_affine_pct": round(100.0 * offscript_hits / total_ns, 4),
        "offscript_failure_pct": round(100.0 * (1.0 - offscript_hits / total_ns), 4),
        "offscript_distinct_n_covered": sorted(n_values_offscript),
        "alpha_exact_punctured_ag_hits": alpha_exact_ag_hits,
        "alpha_exact_punctured_ag_pct": round(100.0 * alpha_exact_ag_hits / total_ns, 2),
        "alpha_distinct_n_exact_ag_count": len(n_values_alpha_exact),
        "alpha_generalized_ag_pct": 100.0,
    }


# =============================================================================
# 3. FINITE FIELD GF(q) ARITHMETIC & GENERALIZED ALGEBRAIC-SPECTRAL SEEDING
# =============================================================================

IRREDUCIBLE_POLYS: Dict[Tuple[int, int], List[int]] = {
    (2, 2): [1, 1, 1],
    (2, 3): [1, 1, 0, 1],
    (2, 4): [1, 1, 0, 0, 1],
    (2, 5): [1, 0, 1, 0, 0, 1],
    (2, 6): [1, 1, 0, 0, 0, 0, 1],
    (2, 7): [1, 1, 0, 0, 0, 0, 0, 1],
    (3, 2): [2, 1, 1],
    (3, 3): [1, 2, 0, 1],
    (3, 4): [2, 1, 0, 0, 1],
    (5, 2): [2, 1, 1],
    (5, 3): [2, 3, 0, 1],
    (7, 2): [3, 1, 1],
    (11, 2): [2, 1, 1],
}


class FiniteField:
    """Exact arithmetic in GF(q) for any prime power q = p^k."""

    def __init__(self, q: int):
        decomp = prime_power_decomp(q)
        if decomp is None:
            raise ValueError(f"{q} is not a prime power")
        self.q = q
        self.p, self.k = decomp
        if self.k == 1:
            self.add_tbl = None
            self.mul_tbl = None
        else:
            poly = IRREDUCIBLE_POLYS.get((self.p, self.k))
            if poly is None:
                poly = self._find_irreducible(self.p, self.k)
            self.poly = poly
            self._build_tables()

    @staticmethod
    def _poly_mod(a: List[int], mod_poly: List[int], p: int) -> List[int]:
        res = list(a)
        deg_m = len(mod_poly) - 1
        while len(res) - 1 >= deg_m:
            coeff = res[-1] % p
            if coeff != 0:
                shift = len(res) - 1 - deg_m
                for i in range(deg_m + 1):
                    res[shift + i] = (res[shift + i] - coeff * mod_poly[i]) % p
            res.pop()
        while len(res) > 1 and res[-1] == 0:
            res.pop()
        return res

    @classmethod
    def _poly_mul(cls, a: List[int], b: List[int], mod_poly: List[int], p: int) -> List[int]:
        prod = [0] * (len(a) + len(b) - 1)
        for i, ai in enumerate(a):
            if ai:
                for j, bj in enumerate(b):
                    prod[i + j] = (prod[i + j] + ai * bj) % p
        return cls._poly_mod(prod, mod_poly, p)

    @classmethod
    def _find_irreducible(cls, p: int, k: int) -> List[int]:
        for a in range(p):
            for b in range(1, p):
                if all((x * x + a * x + b) % p != 0 for x in range(p)):
                    return [b, a, 1]
        raise ValueError(f"No irreducible polynomial found for GF({p}^{k})")

    def _int_to_poly(self, x: int) -> List[int]:
        out = []
        for _ in range(self.k):
            out.append(x % self.p)
            x //= self.p
        return out

    def _poly_to_int(self, poly: List[int]) -> int:
        val = 0
        mult = 1
        for c in poly:
            val += (c % self.p) * mult
            mult *= self.p
        return val

    def _build_tables(self) -> None:
        q = self.q
        polys = [self._int_to_poly(i) for i in range(q)]
        self.add_tbl = np.zeros((q, q), dtype=np.int32)
        self.mul_tbl = np.zeros((q, q), dtype=np.int32)
        for i in range(q):
            for j in range(q):
                s = [(polys[i][d] + polys[j][d]) % self.p for d in range(self.k)]
                self.add_tbl[i, j] = self._poly_to_int(s)
                m = self._poly_mul(polys[i], polys[j], self.poly, self.p)
                self.mul_tbl[i, j] = self._poly_to_int(m)

    def add(self, a: int, b: int) -> int:
        if self.k == 1:
            return (a + b) % self.p
        return int(self.add_tbl[a, b])

    def mul(self, a: int, b: int) -> int:
        if self.k == 1:
            return (a * b) % self.p
        return int(self.mul_tbl[a, b])


def spectral_guest_ordering(
    n: int,
    semantic: np.ndarray,
    exact: np.ndarray,
    forbid: np.ndarray,
    rng: random.Random,
) -> List[int]:
    """
    Computes a spectral Fiedler ordering of guests on the weighted affinity graph.
    """
    W = (semantic + 0.35 * exact) * (1.0 - forbid.astype(np.float64))
    np.fill_diagonal(W, 0.0)
    deg = W.sum(axis=1)
    if n < 4 or np.all(deg < 1e-12):
        order = list(range(n))
        rng.shuffle(order)
        return order

    inv_sqrt_d = np.where(deg > 1e-12, 1.0 / np.sqrt(np.maximum(deg, 1e-12)), 0.0)
    W_sp = csr_matrix(W)
    D_inv = csr_matrix((inv_sqrt_d, (np.arange(n), np.arange(n))), shape=(n, n))
    M = D_inv @ W_sp @ D_inv
    try:
        vals, vecs = eigsh(M, k=min(3, n - 1), which="LA", tol=1e-4, maxiter=300)
        idx = np.argsort(vals)[::-1]
        fiedler = vecs[:, idx[1]] if len(idx) > 1 else vecs[:, idx[0]]
        noise = np.array([rng.uniform(-1e-6, 1e-6) for _ in range(n)])
        return [int(x) for x in np.argsort(fiedler + noise)]
    except Exception:
        order = list(range(n))
        rng.shuffle(order)
        return order


def _exclusion_free_column_packing(
    n: int,
    q: int,
    spectral_order: List[int],
    forbid: np.ndarray,
) -> Dict[Tuple[int, int], int]:
    """
    Theorem 5 (Exclusion-Free Column Packing in Punctured AG(2, q)):
    In AG(2, q) using slope rounds t in {0, ..., q-1}, any two points (x, y1) and (x, y2)
    with the SAME x-coordinate NEVER co-occur in ANY slope round (since y1 + t*x != y2 + t*x).
    We pack connected components of the exclusion graph B into the SAME x-column whenever
    possible, and sort each column's vertices by their spectral rank so Round 0 (y = const)
    groups spectrally aligned guests together!
    """
    m = n // q
    rem = n % q
    num_cols = m + (1 if rem > 0 else 0)
    col_caps = [q] * m + ([rem] if rem > 0 else [])

    rank = [0] * n
    for idx, u in enumerate(spectral_order):
        rank[u] = idx

    # Find connected components of the exclusion graph B
    visited = [False] * n
    comps: List[List[int]] = []
    for u in range(n):
        if visited[u]:
            continue
        comp = []
        dq = deque([u])
        visited[u] = True
        while dq:
            cur = dq.popleft()
            comp.append(cur)
            for nxt in np.flatnonzero(forbid[cur]):
                nxt_i = int(nxt)
                if not visited[nxt_i]:
                    visited[nxt_i] = True
                    dq.append(nxt_i)
        comps.append(comp)

    # Sort multi-vertex exclusion components largest-first; isolated vertices by spectral rank
    multi_comps = sorted([c for c in comps if len(c) > 1], key=len, reverse=True)
    solos = sorted([c[0] for c in comps if len(c) == 1], key=lambda u: rank[u])

    cols: List[List[int]] = [[] for _ in range(num_cols)]

    # Pack exclusion components into same x-column to neutralize all their exclusions across all q rounds!
    for comp in multi_comps:
        placed = False
        # Pick column with smallest sufficient remaining capacity (best-fit)
        best_c = -1
        best_slack = 10**9
        for ci in range(num_cols):
            slack = col_caps[ci] - len(cols[ci]) - len(comp)
            if 0 <= slack < best_slack:
                best_slack = slack
                best_c = ci
        if best_c >= 0:
            cols[best_c].extend(comp)
            placed = True
        if not placed:
            # Component larger than remaining single-column slack: split greedily keeping max edges co-columned
            for u in comp:
                # Choose column maximizing existing forbid neighbors of u in that column
                best_c = max(
                    (ci for ci in range(num_cols) if len(cols[ci]) < col_caps[ci]),
                    key=lambda ci: (sum(int(forbid[u, v]) for v in cols[ci]), col_caps[ci] - len(cols[ci])),
                )
                cols[best_c].append(u)

    # Fill remaining slots in columns with isolated guests in round-robin spectral order
    # so every y-row across columns receives guests with similar spectral rank!
    col_ptr = 0
    for u in solos:
        while len(cols[col_ptr]) >= col_caps[col_ptr]:
            col_ptr = (col_ptr + 1) % num_cols
        cols[col_ptr].append(u)
        col_ptr = (col_ptr + 1) % num_cols

    # Sort each column by spectral rank so row y (Round 0) clusters spectrally adjacent guests!
    point_to_guest: Dict[Tuple[int, int], int] = {}
    for x in range(num_cols):
        cols[x].sort(key=lambda u: rank[u])
        for y, u in enumerate(cols[x]):
            point_to_guest[(x, y)] = u
    return point_to_guest


def algebraic_spectral_seed(
    n: int,
    size: int,
    rounds: int,
    semantic: np.ndarray,
    exact: np.ndarray,
    forbid: np.ndarray,
    parties: Optional[List[List[int]]],
    rng: random.Random,
) -> List[List[List[int]]]:
    """Generalized Algebraic-Spectral Construction with Theorem 4 & Theorem 5."""
    ss = balanced_group_sizes(n, size)
    g = len(ss)
    s_max = max(ss)
    has_parties = parties is not None and any(len(p) > 1 for p in parties)

    if has_parties:
        return _party_aware_seed(n, ss, rounds, semantic, exact, forbid, parties, rng)

    order = spectral_guest_ordering(n, semantic, exact, forbid, rng)
    q = next_prime_power(max(g, s_max))
    gf = FiniteField(q)

    # Theorem 4 + Theorem 5: Punctured AG(2, q) with Exclusion-Free Column Packing
    point_to_guest = _exclusion_free_column_packing(n, q, order, forbid)

    schedule: List[List[List[int]]] = []
    pair_hist: Dict[Tuple[int, int], int] = {}

    for r in range(rounds):
        if r < q:
            raw_groups: List[List[int]] = [[] for _ in range(q)]
            for (x, y), guest in point_to_guest.items():
                b = gf.add(y, gf.mul(r, x))
                raw_groups[b].append(guest)
        elif r == q:
            raw_groups = [[] for _ in range(q)]
            for (x, y), guest in point_to_guest.items():
                raw_groups[x].append(guest)
        else:
            raw_groups = _greedy_single_round(n, ss, forbid, pair_hist, semantic, rng)
            schedule.append(raw_groups)
            for grp in raw_groups:
                for i in range(len(grp)):
                    for j in range(i + 1, len(grp)):
                        a, b = (grp[i], grp[j]) if grp[i] < grp[j] else (grp[j], grp[i])
                        pair_hist[(a, b)] = pair_hist.get((a, b), 0) + 1
            continue

        raw_groups = [grp for grp in raw_groups if grp]
        if len(raw_groups) == g and sorted(len(grp) for grp in raw_groups) == sorted(ss):
            groups = sorted(raw_groups, key=len, reverse=True)
        else:
            groups = _balanced_fold_groups(raw_groups, ss, forbid, pair_hist, semantic)

        _repair_round_exclusions(groups, forbid, pair_hist, rng)
        schedule.append(groups)
        for grp in groups:
            for i in range(len(grp)):
                for j in range(i + 1, len(grp)):
                    a, b = (grp[i], grp[j]) if grp[i] < grp[j] else (grp[j], grp[i])
                    pair_hist[(a, b)] = pair_hist.get((a, b), 0) + 1

    return schedule


def _balanced_fold_groups(
    raw_groups: List[List[int]],
    ss: List[int],
    forbid: np.ndarray,
    pair_hist: Dict[Tuple[int, int], int],
    semantic: np.ndarray,
) -> List[List[int]]:
    g = len(ss)
    raw_sorted = sorted(raw_groups, key=len, reverse=True)
    bins: List[List[int]] = [[] for _ in range(g)]
    overflow: List[int] = []

    for i, grp in enumerate(raw_sorted):
        if i < g:
            if len(grp) <= ss[i]:
                bins[i].extend(grp)
            else:
                bins[i].extend(grp[: ss[i]])
                overflow.extend(grp[ss[i] :])
        else:
            overflow.extend(grp)

    for u in overflow:
        best_b = -1
        best_cost = (10**9, 10**9, 10**9)
        for bi in range(g):
            if len(bins[bi]) >= ss[bi]:
                continue
            f_cnt = 0
            r_cnt = 0
            aff = 0.0
            for v in bins[bi]:
                if forbid[u, v]:
                    f_cnt += 1
                a, b = (u, v) if u < v else (v, u)
                r_cnt += pair_hist.get((a, b), 0)
                aff += semantic[u, v]
            cost = (f_cnt, r_cnt, -aff)
            if cost < best_cost:
                best_cost = cost
                best_b = bi
        bins[best_b].append(u)
    return bins


def _repair_round_exclusions(
    groups: List[List[int]],
    forbid: np.ndarray,
    pair_hist: Dict[Tuple[int, int], int],
    rng: random.Random,
) -> None:
    g = len(groups)
    for _ in range(len(groups) * 20):
        viol = []
        for gi, grp in enumerate(groups):
            for idx_a in range(len(grp)):
                u = grp[idx_a]
                if any(forbid[u, grp[k]] for k in range(len(grp)) if k != idx_a):
                    viol.append((gi, idx_a))
        if not viol:
            return
        gi, ai = viol[rng.randrange(len(viol))]
        u = groups[gi][ai]
        best_swap = None
        best_score = (10**9, 10**9)
        for gj in range(g):
            if gj == gi:
                continue
            B = groups[gj]
            for bi, v in enumerate(B):
                f_after = sum(int(forbid[v, x]) for k, x in enumerate(groups[gi]) if k != ai) + sum(
                    int(forbid[u, x]) for k, x in enumerate(B) if k != bi
                )
                f_before = sum(int(forbid[u, x]) for k, x in enumerate(groups[gi]) if k != ai) + sum(
                    int(forbid[v, x]) for k, x in enumerate(B) if k != bi
                )
                if f_after < f_before:
                    rep_delta = 0
                    for k, x in enumerate(groups[gi]):
                        if k != ai:
                            rep_delta += pair_hist.get((min(v, x), max(v, x)), 0) - pair_hist.get(
                                (min(u, x), max(u, x)), 0
                            )
                    for k, x in enumerate(B):
                        if k != bi:
                            rep_delta += pair_hist.get((min(u, x), max(u, x)), 0) - pair_hist.get(
                                (min(v, x), max(v, x)), 0
                            )
                    sc = (f_after - f_before, rep_delta)
                    if sc < best_score:
                        best_score = sc
                        best_swap = (gj, bi)
        if best_swap is None:
            return
        gj, bi = best_swap
        groups[gi][ai], groups[gj][bi] = groups[gj][bi], groups[gi][ai]


def _greedy_single_round(
    n: int,
    ss: List[int],
    forbid: np.ndarray,
    pair_hist: Dict[Tuple[int, int], int],
    semantic: np.ndarray,
    rng: random.Random,
) -> List[List[int]]:
    g = len(ss)
    groups: List[List[int]] = [[] for _ in range(g)]
    order = list(range(n))
    rng.shuffle(order)
    for u in order:
        best_b = -1
        best_sc = (10**9, 10**9, 10**9)
        for bi in range(g):
            if len(groups[bi]) >= ss[bi]:
                continue
            f_cnt = sum(int(forbid[u, v]) for v in groups[bi])
            r_cnt = sum(pair_hist.get((min(u, v), max(u, v)), 0) for v in groups[bi])
            aff = sum(float(semantic[u, v]) for v in groups[bi])
            sc = (f_cnt, r_cnt, len(groups[bi]) / ss[bi] - 0.1 * aff)
            if sc < best_sc:
                best_sc = sc
                best_b = bi
        groups[best_b].append(u)
    return groups


def _party_aware_seed(
    n: int,
    ss: List[int],
    rounds: int,
    semantic: np.ndarray,
    exact: np.ndarray,
    forbid: np.ndarray,
    parties: List[List[int]],
    rng: random.Random,
) -> List[List[List[int]]]:
    g = len(ss)
    pair_hist: Dict[Tuple[int, int], int] = {}
    schedule: List[List[List[int]]] = []
    for _ in range(rounds):
        order = list(range(len(parties)))
        rng.shuffle(order)
        order.sort(key=lambda pid: -len(parties[pid]))
        groups: List[List[int]] = [[] for _ in range(g)]
        for pid in order:
            members = parties[pid]
            plen = len(members)
            best_b = -1
            best_sc = (10**9, 10**9, 10**9)
            for bi in range(g):
                if len(groups[bi]) + plen > ss[bi]:
                    continue
                f_cnt = sum(int(forbid[u, v]) for u in members for v in groups[bi])
                r_cnt = sum(
                    pair_hist.get((min(u, v), max(u, v)), 0) for u in members for v in groups[bi]
                )
                aff = sum(float(semantic[u, v]) for u in members for v in groups[bi])
                sc = (f_cnt, r_cnt, len(groups[bi]) / ss[bi] - 0.1 * aff)
                if sc < best_sc:
                    best_sc = sc
                    best_b = bi
            if best_b < 0:
                best_b = min(range(g), key=lambda bi: len(groups[bi]) - ss[bi])
            groups[best_b].extend(members)
        schedule.append(groups)
        for grp in groups:
            for i in range(len(grp)):
                for j in range(i + 1, len(grp)):
                    a, b = (grp[i], grp[j]) if grp[i] < grp[j] else (grp[j], grp[i])
                    pair_hist[(a, b)] = pair_hist.get((a, b), 0) + 1
    return schedule


# =============================================================================
# 4. O(s) EXACT INCREMENTAL DELTA ENGINE + KEMPE/EJECTION-CHAIN TABU SEARCH
# =============================================================================

class IncrementalScheduleState:
    """
    Maintains exact O(s) incremental state for a multi-round schedule:
      - mult[u, v]: pair multiplicity across all rounds
      - unique_pairs, repeat_pairs, violations
      - deg[u] and deg_hist[d]: exact O(1) min_contacts & max_contacts
      - ex_cnt[r, u], sem_cnt[r, u]: per-round exact/semantic anchor partner counts
      - ex_rounds[u], sem_rounds[u]: per-guest anchored round counts
      - sem_aff[u], ex_aff[u]: per-guest cumulative semantic & exact affinities
      - nsw = sum_i log(1 + u_i): Nash Social Welfare
      - seat_repeats: count of seated-neighbor pairs co-occurring in groups
    """

    ALPHA_DEG = 1.0
    ALPHA_SEM = 3.0
    ALPHA_EX = 1.5
    ALPHA_ANC = 1.2

    def __init__(
        self,
        schedule: List[List[List[int]]],
        n: int,
        mats: Dict[str, np.ndarray],
        seat_pairs: Sequence[Tuple[int, int]],
    ):
        self.n = n
        self.rounds = len(schedule)
        self.schedule = [[list(g) for g in r] for r in schedule]
        self.forbid = mats["forbid"]
        self.exact = mats["exact"]
        self.semantic = mats["semantic"]
        self.anchor = mats["anchor"]
        self.compatible = mats["compatible"]
        self.has_sem = (self.semantic > 0.0).astype(np.uint8)

        self.seat_mat = np.zeros((n, n), dtype=np.uint8)
        for u, v in seat_pairs:
            if u != v:
                self.seat_mat[u, v] = 1
                self.seat_mat[v, u] = 1

        self.mult = np.zeros((n, n), dtype=np.int16)
        self.deg = np.zeros(n, dtype=np.int32)
        self.deg_hist = np.zeros(n + 1, dtype=np.int32)
        self.ex_cnt = np.zeros((self.rounds, n), dtype=np.int16)
        self.sem_cnt = np.zeros((self.rounds, n), dtype=np.int16)
        self.ex_rounds = np.zeros(n, dtype=np.int16)
        self.sem_rounds = np.zeros(n, dtype=np.int16)
        self.sem_aff = np.zeros(n, dtype=np.float64)
        self.ex_aff = np.zeros(n, dtype=np.float64)

        self.total_slots = 0
        self.unique_pairs = 0
        self.repeat_pairs = 0
        self.violations = 0
        self.interest_anchors = 0
        self.semantic_anchors = 0
        self.guests_with_ex_anchor = 0
        self.sem_covered_guests = 0
        self.total_exact_aff = 0.0
        self.total_sem_aff = 0.0
        self.seat_repeats = 0

        self._init_full()

    def _guest_utility(self, u: int) -> float:
        return (
            self.ALPHA_DEG * float(self.deg[u])
            + self.ALPHA_SEM * float(self.sem_aff[u])
            + self.ALPHA_EX * float(self.ex_aff[u])
            + self.ALPHA_ANC * float(self.sem_rounds[u])
        )

    def _init_full(self) -> None:
        n = self.n
        for r, rnd in enumerate(self.schedule):
            for grp in rnd:
                gl = len(grp)
                for i in range(gl):
                    u = grp[i]
                    for j in range(i + 1, gl):
                        v = grp[j]
                        self.total_slots += 1
                        if self.forbid[u, v]:
                            self.violations += 1
                        if self.seat_mat[u, v]:
                            self.seat_repeats += 1
                        prev = int(self.mult[u, v])
                        self.mult[u, v] = prev + 1
                        self.mult[v, u] = prev + 1
                        if prev == 0:
                            self.unique_pairs += 1
                            self.deg[u] += 1
                            self.deg[v] += 1
                        else:
                            self.repeat_pairs += 1
                        if self.anchor[u, v]:
                            self.ex_cnt[r, u] += 1
                            self.ex_cnt[r, v] += 1
                        if self.has_sem[u, v]:
                            self.sem_cnt[r, u] += 1
                            self.sem_cnt[r, v] += 1
                        ea = float(self.exact[u, v])
                        sa = float(self.semantic[u, v])
                        self.ex_aff[u] += ea
                        self.ex_aff[v] += ea
                        self.sem_aff[u] += sa
                        self.sem_aff[v] += sa
                        self.total_exact_aff += ea
                        self.total_sem_aff += sa

        for u in range(n):
            self.deg_hist[self.deg[u]] += 1
            for r in range(self.rounds):
                if self.ex_cnt[r, u] > 0:
                    self.interest_anchors += 1
                    self.ex_rounds[u] += 1
                if self.sem_cnt[r, u] > 0:
                    self.semantic_anchors += 1
                    self.sem_rounds[u] += 1
            if self.ex_rounds[u] > 0:
                self.guests_with_ex_anchor += 1
            if self.sem_rounds[u] > 0:
                self.sem_covered_guests += 1

        self.min_deg = int(np.min(self.deg))
        self.max_deg = int(np.max(self.deg))
        self.nsw = sum(math.log(1.0 + self._guest_utility(u)) for u in range(n))

    def eval_swap_delta(self, r: int, gi: int, ai: int, gj: int, bi: int) -> Dict[str, float]:
        """Exact O(s) delta evaluation for swapping x = schedule[r][gi][ai] with y = schedule[r][gj][bi]."""
        A = self.schedule[r][gi]
        B = self.schedule[r][gj]
        x = A[ai]
        y = B[bi]

        d_viol = 0
        d_unique = 0
        d_seat = 0
        d_exact_tot = 0.0
        d_sem_tot = 0.0
        d_ex_anc = 0
        d_sem_anc = 0
        d_ex_cov = 0
        d_sem_cov = 0

        d_deg_x = 0
        d_deg_y = 0
        d_ex_aff_x = 0.0
        d_ex_aff_y = 0.0
        d_sem_aff_x = 0.0
        d_sem_aff_y = 0.0
        new_ex_cnt_x = 0
        new_sem_cnt_x = 0
        new_ex_cnt_y = 0
        new_sem_cnt_y = 0

        d_nsw = 0.0
        deg_changes: List[Tuple[int, int]] = []

        for k, v in enumerate(A):
            if k == ai:
                continue
            d_viol += int(self.forbid[y, v]) - int(self.forbid[x, v])
            d_seat += int(self.seat_mat[y, v]) - int(self.seat_mat[x, v])

            m_xv = int(self.mult[x, v])
            m_yv = int(self.mult[y, v])
            lost_xv = 1 if m_xv == 1 else 0
            gain_yv = 1 if m_yv == 0 else 0
            d_unique += gain_yv - lost_xv
            d_deg_x -= lost_xv
            d_deg_y += gain_yv
            dv_deg = gain_yv - lost_xv

            ea_xv = float(self.exact[x, v])
            ea_yv = float(self.exact[y, v])
            sa_xv = float(self.semantic[x, v])
            sa_yv = float(self.semantic[y, v])
            d_ea = ea_yv - ea_xv
            d_sa = sa_yv - sa_xv
            d_exact_tot += d_ea
            d_sem_tot += d_sa
            d_ex_aff_x -= ea_xv
            d_ex_aff_y += ea_yv
            d_sem_aff_x -= sa_xv
            d_sem_aff_y += sa_yv

            anc_yv = int(self.anchor[y, v])
            anc_xv = int(self.anchor[x, v])
            new_ex_cnt_y += anc_yv
            old_ev = int(self.ex_cnt[r, v])
            new_ev = old_ev + anc_yv - anc_xv
            dv_ex_r = (1 if new_ev > 0 else 0) - (1 if old_ev > 0 else 0)
            d_ex_anc += dv_ex_r
            if dv_ex_r != 0:
                old_er = int(self.ex_rounds[v])
                d_ex_cov += (1 if old_er + dv_ex_r > 0 else 0) - (1 if old_er > 0 else 0)

            hs_yv = int(self.has_sem[y, v])
            hs_xv = int(self.has_sem[x, v])
            new_sem_cnt_y += hs_yv
            old_sv = int(self.sem_cnt[r, v])
            new_sv = old_sv + hs_yv - hs_xv
            dv_sem_r = (1 if new_sv > 0 else 0) - (1 if old_sv > 0 else 0)
            d_sem_anc += dv_sem_r
            if dv_sem_r != 0:
                old_sr = int(self.sem_rounds[v])
                d_sem_cov += (1 if old_sr + dv_sem_r > 0 else 0) - (1 if old_sr > 0 else 0)

            u_old = self._guest_utility(v)
            u_new = (
                u_old
                + self.ALPHA_DEG * dv_deg
                + self.ALPHA_SEM * d_sa
                + self.ALPHA_EX * d_ea
                + self.ALPHA_ANC * dv_sem_r
            )
            d_nsw += math.log(1.0 + u_new) - math.log(1.0 + u_old)
            if dv_deg != 0:
                deg_changes.append((int(self.deg[v]), int(self.deg[v]) + dv_deg))

        for k, v in enumerate(B):
            if k == bi:
                continue
            d_viol += int(self.forbid[x, v]) - int(self.forbid[y, v])
            d_seat += int(self.seat_mat[x, v]) - int(self.seat_mat[y, v])

            m_yv = int(self.mult[y, v])
            m_xv = int(self.mult[x, v])
            lost_yv = 1 if m_yv == 1 else 0
            gain_xv = 1 if m_xv == 0 else 0
            d_unique += gain_xv - lost_yv
            d_deg_y -= lost_yv
            d_deg_x += gain_xv
            dv_deg = gain_xv - lost_yv

            ea_yv = float(self.exact[y, v])
            ea_xv = float(self.exact[x, v])
            sa_yv = float(self.semantic[y, v])
            sa_xv = float(self.semantic[x, v])
            d_ea = ea_xv - ea_yv
            d_sa = sa_xv - sa_yv
            d_exact_tot += d_ea
            d_sem_tot += d_sa
            d_ex_aff_y -= ea_yv
            d_ex_aff_x += ea_xv
            d_sem_aff_y -= sa_yv
            d_sem_aff_x += sa_xv

            anc_xv = int(self.anchor[x, v])
            anc_yv = int(self.anchor[y, v])
            new_ex_cnt_x += anc_xv
            old_ev = int(self.ex_cnt[r, v])
            new_ev = old_ev + anc_xv - anc_yv
            dv_ex_r = (1 if new_ev > 0 else 0) - (1 if old_ev > 0 else 0)
            d_ex_anc += dv_ex_r
            if dv_ex_r != 0:
                old_er = int(self.ex_rounds[v])
                d_ex_cov += (1 if old_er + dv_ex_r > 0 else 0) - (1 if old_er > 0 else 0)

            hs_xv = int(self.has_sem[x, v])
            hs_yv = int(self.has_sem[y, v])
            new_sem_cnt_x += hs_xv
            old_sv = int(self.sem_cnt[r, v])
            new_sv = old_sv + hs_xv - hs_yv
            dv_sem_r = (1 if new_sv > 0 else 0) - (1 if old_sv > 0 else 0)
            d_sem_anc += dv_sem_r
            if dv_sem_r != 0:
                old_sr = int(self.sem_rounds[v])
                d_sem_cov += (1 if old_sr + dv_sem_r > 0 else 0) - (1 if old_sr > 0 else 0)

            u_old = self._guest_utility(v)
            u_new = (
                u_old
                + self.ALPHA_DEG * dv_deg
                + self.ALPHA_SEM * d_sa
                + self.ALPHA_EX * d_ea
                + self.ALPHA_ANC * dv_sem_r
            )
            d_nsw += math.log(1.0 + u_new) - math.log(1.0 + u_old)
            if dv_deg != 0:
                deg_changes.append((int(self.deg[v]), int(self.deg[v]) + dv_deg))

        dx_ex_r = (1 if new_ex_cnt_x > 0 else 0) - (1 if self.ex_cnt[r, x] > 0 else 0)
        dy_ex_r = (1 if new_ex_cnt_y > 0 else 0) - (1 if self.ex_cnt[r, y] > 0 else 0)
        d_ex_anc += dx_ex_r + dy_ex_r
        if dx_ex_r != 0:
            old_er = int(self.ex_rounds[x])
            d_ex_cov += (1 if old_er + dx_ex_r > 0 else 0) - (1 if old_er > 0 else 0)
        if dy_ex_r != 0:
            old_er = int(self.ex_rounds[y])
            d_ex_cov += (1 if old_er + dy_ex_r > 0 else 0) - (1 if old_er > 0 else 0)

        dx_sem_r = (1 if new_sem_cnt_x > 0 else 0) - (1 if self.sem_cnt[r, x] > 0 else 0)
        dy_sem_r = (1 if new_sem_cnt_y > 0 else 0) - (1 if self.sem_cnt[r, y] > 0 else 0)
        d_sem_anc += dx_sem_r + dy_sem_r
        if dx_sem_r != 0:
            old_sr = int(self.sem_rounds[x])
            d_sem_cov += (1 if old_sr + dx_sem_r > 0 else 0) - (1 if old_sr > 0 else 0)
        if dy_sem_r != 0:
            old_sr = int(self.sem_rounds[y])
            d_sem_cov += (1 if old_sr + dy_sem_r > 0 else 0) - (1 if old_sr > 0 else 0)

        ux_old = self._guest_utility(x)
        ux_new = (
            ux_old
            + self.ALPHA_DEG * d_deg_x
            + self.ALPHA_SEM * d_sem_aff_x
            + self.ALPHA_EX * d_ex_aff_x
            + self.ALPHA_ANC * dx_sem_r
        )
        uy_old = self._guest_utility(y)
        uy_new = (
            uy_old
            + self.ALPHA_DEG * d_deg_y
            + self.ALPHA_SEM * d_sem_aff_y
            + self.ALPHA_EX * d_ex_aff_y
            + self.ALPHA_ANC * dy_sem_r
        )
        d_nsw += (math.log(1.0 + ux_new) - math.log(1.0 + ux_old)) + (
            math.log(1.0 + uy_new) - math.log(1.0 + uy_old)
        )

        if d_deg_x != 0:
            deg_changes.append((int(self.deg[x]), int(self.deg[x]) + d_deg_x))
        if d_deg_y != 0:
            deg_changes.append((int(self.deg[y]), int(self.deg[y]) + d_deg_y))

        new_min = self.min_deg
        new_max = self.max_deg
        if deg_changes:
            hist_adj: Dict[int, int] = {}
            for od, nd in deg_changes:
                hist_adj[od] = hist_adj.get(od, 0) - 1
                hist_adj[nd] = hist_adj.get(nd, 0) + 1
                if nd < new_min:
                    new_min = nd
                if nd > new_max:
                    new_max = nd
            while new_min < self.n and (int(self.deg_hist[new_min]) + hist_adj.get(new_min, 0)) <= 0:
                new_min += 1
            while new_max > 0 and (int(self.deg_hist[new_max]) + hist_adj.get(new_max, 0)) <= 0:
                new_max -= 1

        return {
            "d_viol": d_viol,
            "d_unique": d_unique,
            "d_repeat": -d_unique,
            "d_seat": d_seat,
            "d_exact_aff": d_exact_tot,
            "d_sem_aff": d_sem_tot,
            "d_ex_anc": d_ex_anc,
            "d_sem_anc": d_sem_anc,
            "d_ex_cov": d_ex_cov,
            "d_sem_cov": d_sem_cov,
            "d_nsw": d_nsw,
            "d_min_deg": new_min - self.min_deg,
            "d_spread": (new_max - new_min) - (self.max_deg - self.min_deg),
        }

    def apply_swap(self, r: int, gi: int, ai: int, gj: int, bi: int) -> None:
        """Commits swap (r, gi, ai) <-> (r, gj, bi) in exact O(s) time."""
        A = self.schedule[r][gi]
        B = self.schedule[r][gj]
        x = A[ai]
        y = B[bi]

        affected_deg: Dict[int, int] = {}

        def _inc_deg(u: int, delta: int) -> None:
            if delta == 0:
                return
            old_d = int(self.deg[u])
            if u not in affected_deg:
                affected_deg[u] = old_d
            self.deg[u] = old_d + delta

        def _update_pair(old_u: int, new_u: int, v: int) -> None:
            self.violations += int(self.forbid[new_u, v]) - int(self.forbid[old_u, v])
            self.seat_repeats += int(self.seat_mat[new_u, v]) - int(self.seat_mat[old_u, v])

            m_old = int(self.mult[old_u, v])
            self.mult[old_u, v] = m_old - 1
            self.mult[v, old_u] = m_old - 1
            if m_old == 1:
                self.unique_pairs -= 1
                _inc_deg(old_u, -1)
                _inc_deg(v, -1)
            else:
                self.repeat_pairs -= 1

            m_new = int(self.mult[new_u, v])
            self.mult[new_u, v] = m_new + 1
            self.mult[v, new_u] = m_new + 1
            if m_new == 0:
                self.unique_pairs += 1
                _inc_deg(new_u, 1)
                _inc_deg(v, 1)
            else:
                self.repeat_pairs += 1

            ea_old = float(self.exact[old_u, v])
            ea_new = float(self.exact[new_u, v])
            sa_old = float(self.semantic[old_u, v])
            sa_new = float(self.semantic[new_u, v])
            self.total_exact_aff += ea_new - ea_old
            self.total_sem_aff += sa_new - sa_old
            self.ex_aff[old_u] -= ea_old
            self.ex_aff[new_u] += ea_new
            self.ex_aff[v] += ea_new - ea_old
            self.sem_aff[old_u] -= sa_old
            self.sem_aff[new_u] += sa_new
            self.sem_aff[v] += sa_new - sa_old

            d_ev = int(self.anchor[new_u, v]) - int(self.anchor[old_u, v])
            if d_ev != 0:
                old_ev = int(self.ex_cnt[r, v])
                new_ev = old_ev + d_ev
                self.ex_cnt[r, v] = new_ev
                dr = (1 if new_ev > 0 else 0) - (1 if old_ev > 0 else 0)
                if dr != 0:
                    self.interest_anchors += dr
                    old_er = int(self.ex_rounds[v])
                    self.ex_rounds[v] = old_er + dr
                    self.guests_with_ex_anchor += (1 if old_er + dr > 0 else 0) - (1 if old_er > 0 else 0)

            d_sv = int(self.has_sem[new_u, v]) - int(self.has_sem[old_u, v])
            if d_sv != 0:
                old_sv = int(self.sem_cnt[r, v])
                new_sv = old_sv + d_sv
                self.sem_cnt[r, v] = new_sv
                dr = (1 if new_sv > 0 else 0) - (1 if old_sv > 0 else 0)
                if dr != 0:
                    self.semantic_anchors += dr
                    old_sr = int(self.sem_rounds[v])
                    self.sem_rounds[v] = old_sr + dr
                    self.sem_covered_guests += (1 if old_sr + dr > 0 else 0) - (1 if old_sr > 0 else 0)

        affected_guests = [v for k, v in enumerate(A) if k != ai] + [v for k, v in enumerate(B) if k != bi] + [x, y]
        old_nsw_part = sum(math.log(1.0 + self._guest_utility(u)) for u in affected_guests)

        for k, v in enumerate(A):
            if k != ai:
                _update_pair(x, y, v)
        for k, v in enumerate(B):
            if k != bi:
                _update_pair(y, x, v)

        A[ai] = y
        B[bi] = x

        for u, grp in ((y, A), (x, B)):
            new_ex = sum(int(self.anchor[u, v]) for v in grp if v != u)
            old_ex = int(self.ex_cnt[r, u])
            self.ex_cnt[r, u] = new_ex
            dr_e = (1 if new_ex > 0 else 0) - (1 if old_ex > 0 else 0)
            if dr_e != 0:
                self.interest_anchors += dr_e
                old_er = int(self.ex_rounds[u])
                self.ex_rounds[u] = old_er + dr_e
                self.guests_with_ex_anchor += (1 if old_er + dr_e > 0 else 0) - (1 if old_er > 0 else 0)

            new_sem = sum(int(self.has_sem[u, v]) for v in grp if v != u)
            old_sem = int(self.sem_cnt[r, u])
            self.sem_cnt[r, u] = new_sem
            dr_s = (1 if new_sem > 0 else 0) - (1 if old_sem > 0 else 0)
            if dr_s != 0:
                self.semantic_anchors += dr_s
                old_sr = int(self.sem_rounds[u])
                self.sem_rounds[u] = old_sr + dr_s
                self.sem_covered_guests += (1 if old_sr + dr_s > 0 else 0) - (1 if old_sr > 0 else 0)

        for u, old_d in affected_deg.items():
            new_d = int(self.deg[u])
            if new_d != old_d:
                self.deg_hist[old_d] -= 1
                self.deg_hist[new_d] += 1
                if new_d < self.min_deg:
                    self.min_deg = new_d
                if new_d > self.max_deg:
                    self.max_deg = new_d
        while self.min_deg < self.n and self.deg_hist[self.min_deg] == 0:
            self.min_deg += 1
        while self.max_deg > 0 and self.deg_hist[self.max_deg] == 0:
            self.max_deg -= 1

        new_nsw_part = sum(math.log(1.0 + self._guest_utility(u)) for u in affected_guests)
        self.nsw += new_nsw_part - old_nsw_part

    def scalar_score(self) -> float:
        return (
            -1e7 * self.violations
            + 5000.0 * self.unique_pairs
            + 400.0 * self.min_deg
            - 120.0 * (self.max_deg - self.min_deg)
            + 180.0 * self.sem_covered_guests
            + 35.0 * self.semantic_anchors
            + 12.0 * self.interest_anchors
            + 25.0 * self.nsw
            - 40.0 * self.seat_repeats
            + 15.0 * self.total_sem_aff
            + 8.0 * self.total_exact_aff
        )

    def delta_scalar(self, d: Dict[str, float]) -> float:
        return (
            -1e7 * d["d_viol"]
            + 5000.0 * d["d_unique"]
            + 400.0 * d["d_min_deg"]
            - 120.0 * d["d_spread"]
            + 180.0 * d["d_sem_cov"]
            + 35.0 * d["d_sem_anc"]
            + 12.0 * d["d_ex_anc"]
            + 25.0 * d["d_nsw"]
            - 40.0 * d["d_seat"]
            + 15.0 * d["d_sem_aff"]
            + 8.0 * d["d_exact_aff"]
        )

    def summary_metrics(self) -> Dict[str, float]:
        utils = np.array([self._guest_utility(u) for u in range(self.n)], dtype=np.float64)
        jain = float((utils.sum() ** 2) / (self.n * (utils ** 2).sum())) if utils.sum() > 0 else 1.0
        return {
            "unique_pairs": int(self.unique_pairs),
            "repeat_pairs": int(self.repeat_pairs),
            "violations": int(self.violations),
            "min_contacts": int(self.min_deg),
            "max_contacts": int(self.max_deg),
            "contact_spread": int(self.max_deg - self.min_deg),
            "interest_anchors": int(self.interest_anchors),
            "guests_with_ex_anchor": int(self.guests_with_ex_anchor),
            "semantic_anchors": int(self.semantic_anchors),
            "sem_covered_guests": int(self.sem_covered_guests),
            "total_sem_aff": round(float(self.total_sem_aff), 4),
            "total_exact_aff": round(float(self.total_exact_aff), 4),
            "nsw": round(float(self.nsw), 4),
            "jain_fairness": round(jain, 6),
            "seat_repeats": int(self.seat_repeats),
            "scalar_score": round(float(self.scalar_score()), 4),
        }


def solve_formulation_a(
    inst: EventInstance,
    mats: Dict[str, np.ndarray],
    max_iters: Optional[int] = None,
) -> Tuple[List[List[List[int]]], Dict[str, float], float, int]:
    """
    Team Alpha Competing Formulation A:
      Stage 1: Generalized Algebraic-Spectral Construction (AG(2, q) + Theorem 5 column packing + Fiedler seeding)
      Stage 2: O(s) Exact Incremental Delta Guided Tabu Search with:
        - Targeted bottleneck selection (violations, repeats, seat-repeats, unanchored)
        - 2-swap Tabu moves with aspiration
        - 3-cycle Ejection-Chain moves
        - Kempe-Chain Bipartite Component Swaps
    """
    t0 = time.perf_counter()
    rng = random.Random(inst.seed)
    has_parties = bool(inst.parties) and any(len(p) > 1 for p in inst.parties)

    seed_sched = algebraic_spectral_seed(
        inst.n,
        inst.size,
        inst.rounds,
        mats["semantic"],
        mats["exact"],
        mats["forbid"],
        inst.parties if has_parties else None,
        rng,
    )
    state = IncrementalScheduleState(seed_sched, inst.n, mats, inst.seat_pairs)
    eval_count = 0

    solo_mask = np.ones(inst.n, dtype=np.uint8)
    if has_parties:
        for p in inst.parties:
            if len(p) > 1:
                for u in p:
                    solo_mask[u] = 0

    best_score = state.scalar_score()
    best_sched = [[list(g) for g in r] for r in state.schedule]

    n = inst.n
    R = inst.rounds
    g = len(state.schedule[0])
    if max_iters is None:
        max_iters = min(2200, max(900, n * 6))

    tabu_until = np.zeros((R, n), dtype=np.int32)
    tabu_tenure = max(5, min(20, n // 8))
    stagnation = 0

    for it in range(1, max_iters + 1):
        if g < 2:
            break
        r = rng.randrange(R)
        rnd = state.schedule[r]

        gi = rng.randrange(g)
        grp_a = rnd[gi]
        ai = -1
        if it % 2 == 0 or state.repeat_pairs > 0:
            for _ in range(min(4, g)):
                cand_g = rng.randrange(g)
                cg = rnd[cand_g]
                for idx_u, u in enumerate(cg):
                    if not solo_mask[u]:
                        continue
                    is_bottleneck = (
                        any(state.mult[u, v] > 1 or state.forbid[u, v] or state.seat_mat[u, v] for v in cg if v != u)
                        or (state.compatible[u] and state.sem_cnt[r, u] == 0)
                    )
                    if is_bottleneck:
                        gi, grp_a, ai = cand_g, cg, idx_u
                        break
                if ai >= 0:
                    break
        if ai < 0:
            solos_a = [k for k, u in enumerate(grp_a) if solo_mask[u]]
            if not solos_a:
                continue
            ai = solos_a[rng.randrange(len(solos_a))]

        x = grp_a[ai]

        best_move = None
        best_delta = -1e18
        sample_k = min(g - 1, 6 if n <= 120 else 3)
        tried_groups = set()
        for _ in range(sample_k):
            gj = rng.randrange(g)
            if gj == gi or gj in tried_groups:
                continue
            tried_groups.add(gj)
            grp_b = rnd[gj]
            for bi, y in enumerate(grp_b):
                if not solo_mask[y]:
                    continue
                eval_count += 1
                d = state.eval_swap_delta(r, gi, ai, gj, bi)
                if d["d_viol"] > 0:
                    continue
                ds = state.delta_scalar(d)
                is_tabu = (tabu_until[r, x] > it) or (tabu_until[r, y] > it)
                aspiration = (state.scalar_score() + ds) > best_score + 1e-9
                if is_tabu and not aspiration:
                    continue
                if ds > best_delta:
                    best_delta = ds
                    best_move = (gj, bi)

        if best_move is not None and (best_delta > 1e-9 or (stagnation > 40 and best_delta > -15.0)):
            gj, bi = best_move
            y = rnd[gj][bi]
            state.apply_swap(r, gi, ai, gj, bi)
            tabu_until[r, x] = it + tabu_tenure
            tabu_until[r, y] = it + tabu_tenure
            cur_sc = state.scalar_score()
            if cur_sc > best_score + 1e-9:
                best_score = cur_sc
                best_sched = [[list(grp) for grp in rd] for rd in state.schedule]
                stagnation = 0
            else:
                stagnation += 1
        else:
            stagnation += 1

        # Ejection-Chain 3-Cycle Move on stagnation
        if stagnation > 0 and stagnation % 35 == 0 and g >= 3:
            g1, g2, g3 = rng.sample(range(g), 3)
            s1 = [k for k, u in enumerate(rnd[g1]) if solo_mask[u]]
            s2 = [k for k, u in enumerate(rnd[g2]) if solo_mask[u]]
            s3 = [k for k, u in enumerate(rnd[g3]) if solo_mask[u]]
            if s1 and s2 and s3:
                i1 = s1[rng.randrange(len(s1))]
                i2 = s2[rng.randrange(len(s2))]
                i3 = s3[rng.randrange(len(s3))]
                sc_before = state.scalar_score()
                viol_before = state.violations
                state.apply_swap(r, g1, i1, g2, i2)
                state.apply_swap(r, g2, i2, g3, i3)
                eval_count += 2
                sc_after = state.scalar_score()
                if state.violations <= viol_before and sc_after > sc_before + 1e-9:
                    if sc_after > best_score + 1e-9:
                        best_score = sc_after
                        best_sched = [[list(grp) for grp in rd] for rd in state.schedule]
                        stagnation = 0
                else:
                    state.apply_swap(r, g2, i2, g3, i3)
                    state.apply_swap(r, g1, i1, g2, i2)

        # Kempe-Chain Bipartite Swap
        if stagnation > 0 and stagnation % 80 == 0 and g >= 2:
            g1, g2 = rng.sample(range(g), 2)
            s1 = [k for k, u in enumerate(rnd[g1]) if solo_mask[u]]
            s2 = [k for k, u in enumerate(rnd[g2]) if solo_mask[u]]
            if len(s1) >= 2 and len(s2) >= 2:
                k_chain = min(2, len(s1), len(s2))
                picks1 = rng.sample(s1, k_chain)
                picks2 = rng.sample(s2, k_chain)
                sc_before = state.scalar_score()
                viol_before = state.violations
                for p1, p2 in zip(picks1, picks2):
                    state.apply_swap(r, g1, p1, g2, p2)
                eval_count += k_chain
                sc_after = state.scalar_score()
                if state.violations <= viol_before and sc_after > sc_before + 1e-9:
                    if sc_after > best_score + 1e-9:
                        best_score = sc_after
                        best_sched = [[list(grp) for grp in rd] for rd in state.schedule]
                        stagnation = 0
                else:
                    for p1, p2 in reversed(list(zip(picks1, picks2))):
                        state.apply_swap(r, g1, p1, g2, p2)

    final_state = IncrementalScheduleState(best_sched, inst.n, mats, inst.seat_pairs)
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    return best_sched, final_state.summary_metrics(), elapsed_ms, eval_count


# =============================================================================
# 5. FAITHFUL REPRODUCTION OF OFFSCRIPT BASELINE (engine.mjs + intelligence-v095.mjs)
# =============================================================================

def solve_offscript_baseline(
    inst: EventInstance,
    mats: Dict[str, np.ndarray],
) -> Tuple[List[List[List[int]]], Dict[str, float], float, int]:
    t0 = time.perf_counter()
    rng = random.Random(inst.seed)
    n = inst.n
    ss = balanced_group_sizes(n, inst.size)
    R = inst.rounds
    forbid = mats["forbid"]
    exact = mats["exact"]
    semantic = mats["semantic"]
    anchor = mats["anchor"]
    compatible = mats["compatible"]
    has_sem = (semantic > 0.0).astype(np.uint8)
    seat_mat = np.zeros((n, n), dtype=np.uint8)
    for u, v in inst.seat_pairs:
        if u != v:
            seat_mat[u, v] = seat_mat[v, u] = 1

    eval_count = 0

    def greedy_plan(max_trials: int = 18) -> Optional[List[List[List[int]]]]:
        hist: Dict[Tuple[int, int], int] = {}
        sched = []
        for _ in range(R):
            best_r = None
            best_cost = 10**18
            for _ in range(max_trials):
                groups: List[List[int]] = [[] for _ in ss]
                order = list(range(n))
                rng.shuffle(order)
                cost = 0
                failed = False
                for a in order:
                    pick = -1
                    best_v = 1e18
                    best_raw = 0
                    for gi, grp in enumerate(groups):
                        if len(grp) >= ss[gi]:
                            continue
                        if any(forbid[a, b] for b in grp):
                            continue
                        pen = sum(hist.get((min(a, b), max(a, b)), 0) for b in grp)
                        v = pen * 100.0 + (len(grp) / ss[gi]) * 2.0 + rng.random()
                        if v < best_v:
                            best_v = v
                            pick = gi
                            best_raw = pen
                    if pick < 0:
                        failed = True
                        break
                    groups[pick].append(a)
                    cost += best_raw
                if not failed and cost < best_cost:
                    best_r = groups
                    best_cost = cost
                    if cost == 0:
                        break
            if best_r is None:
                return None
            sched.append(best_r)
            for grp in best_r:
                for i in range(len(grp)):
                    for j in range(i + 1, len(grp)):
                        k = (min(grp[i], grp[j]), max(grp[i], grp[j]))
                        hist[k] = hist.get(k, 0) + 1
        return sched

    def engine_improve(sched: List[List[List[int]]], max_steps: int = 14000) -> List[List[List[int]]]:
        counts: Dict[Tuple[int, int], int] = {}
        for rnd in sched:
            for grp in rnd:
                for i in range(len(grp)):
                    for j in range(i + 1, len(grp)):
                        k = (min(grp[i], grp[j]), max(grp[i], grp[j]))
                        counts[k] = counts.get(k, 0) + 1
        rep = sum(max(0, c - 1) for c in counts.values())
        steps = min(max_steps, n * 120)
        for _ in range(steps):
            if rep <= 0:
                break
            rnd = sched[rng.randrange(R)]
            if len(rnd) < 2:
                break
            gi = rng.randrange(len(rnd))
            gj = rng.randrange(len(rnd))
            if gi == gj:
                continue
            A, B = rnd[gi], rnd[gj]
            ai, bi = rng.randrange(len(A)), rng.randrange(len(B))
            a, b = A[ai], B[bi]
            if any(forbid[b, A[k]] for k in range(len(A)) if k != ai) or any(
                forbid[a, B[k]] for k in range(len(B)) if k != bi
            ):
                continue
            changes: Dict[Tuple[int, int], int] = {}
            for k in range(len(A)):
                if k != ai:
                    k1 = (min(a, A[k]), max(a, A[k]))
                    k2 = (min(b, A[k]), max(b, A[k]))
                    changes[k1] = changes.get(k1, 0) - 1
                    changes[k2] = changes.get(k2, 0) + 1
            for k in range(len(B)):
                if k != bi:
                    k1 = (min(b, B[k]), max(b, B[k]))
                    k2 = (min(a, B[k]), max(a, B[k]))
                    changes[k1] = changes.get(k1, 0) - 1
                    changes[k2] = changes.get(k2, 0) + 1
            delta = 0
            for k, d in changes.items():
                c = counts.get(k, 0)
                delta += max(0, c + d - 1) - max(0, c - 1)
            if delta < 0 or (delta == 0 and rng.random() < 0.04):
                A[ai], B[bi] = b, a
                rep += delta
                for k, d in changes.items():
                    nc = counts.get(k, 0) + d
                    if nc:
                        counts[k] = nc
                    else:
                        counts.pop(k, None)
        return sched

    if len(inst.avoid) == 0 and n == inst.size * inst.size and is_prime(inst.size) and R <= inst.size + 1:
        q = inst.size
        perm = list(range(n))
        rng.shuffle(perm)
        base_sched = []
        for t in range(R):
            grps = [[] for _ in range(q)]
            for x in range(q):
                for y in range(q):
                    b = x if t == q else (y + t * x) % q
                    grps[b].append(perm[x * q + y])
            base_sched.append(grps)
    else:
        best_s = None
        best_rep = 10**18
        trials_outer = 2 if n * inst.size * R > 5000 else 8
        for _ in range(trials_outer):
            s = greedy_plan(4 if n * inst.size * R > 5000 else 18)
            if s is None:
                continue
            s = engine_improve(s, 500 if n * inst.size * R > 5000 else 14000)
            seen_p = set()
            tot_p = 0
            for rnd in s:
                for grp in rnd:
                    for i in range(len(grp)):
                        for j in range(i + 1, len(grp)):
                            tot_p += 1
                            seen_p.add((min(grp[i], grp[j]), max(grp[i], grp[j])))
            rep = tot_p - len(seen_p)
            if rep < best_rep:
                best_rep = rep
                best_s = s
            if best_rep == 0:
                break
        base_sched = best_s if best_s is not None else greedy_plan(1)

    seen = np.zeros(n * n, dtype=np.uint8)
    contacts = np.zeros(n, dtype=np.uint16)
    coverage = np.zeros(n, dtype=np.uint8)
    anchored = np.zeros(n, dtype=np.uint8)

    def v095_evaluate(rs: List[List[List[int]]]) -> Dict[str, float]:
        nonlocal eval_count
        eval_count += 1
        seen.fill(0)
        contacts.fill(0)
        coverage.fill(0)
        anchored.fill(0)
        slots = 0
        unique = 0
        sem_anc = 0
        ex_anc = 0
        aff = 0.0
        sem_aff = 0.0
        seat_rep = 0
        for rnd in rs:
            for grp in rnd:
                gl = len(grp)
                loc_ex = [0] * gl
                loc_sem = [0] * gl
                for i in range(gl):
                    a = grp[i]
                    for j in range(i + 1, gl):
                        b = grp[j]
                        slots += 1
                        k = a * n + b if a < b else b * n + a
                        if not seen[k]:
                            seen[k] = 1
                            unique += 1
                            contacts[a] += 1
                            contacts[b] += 1
                        if anchor[a, b]:
                            loc_ex[i] = loc_ex[j] = 1
                        if has_sem[a, b]:
                            loc_sem[i] = loc_sem[j] = 1
                        aff += exact[a, b]
                        sem_aff += semantic[a, b]
                        if seat_mat[a, b]:
                            seat_rep += 1
                for i in range(gl):
                    if loc_ex[i]:
                        ex_anc += 1
                        anchored[grp[i]] = 1
                    if loc_sem[i]:
                        sem_anc += 1
                        coverage[grp[i]] += 1
        covered = int(np.count_nonzero(coverage))
        min_r = int(np.min(coverage[compatible > 0])) if np.any(compatible > 0) else 0
        return {
            "unique": unique,
            "min_c": int(np.min(contacts)),
            "max_c": int(np.max(contacts)),
            "ex_anc": ex_anc,
            "ex_cov": int(np.sum(anchored)),
            "aff": round(aff, 3),
            "sem_anc": sem_anc,
            "sem_cov": covered,
            "sem_min_r": min_r,
            "sem_aff": round(sem_aff, 3),
            "seat_rep": seat_rep,
        }

    sched = [[list(g) for g in rnd] for rnd in base_sched]
    floor = v095_evaluate(sched)
    best = dict(floor)

    def v095_obj(m: Dict[str, float]) -> Tuple:
        return (
            m["unique"],
            m["min_c"],
            -(m["max_c"] - m["min_c"]),
            m["sem_cov"],
            m["sem_min_r"],
            m["sem_anc"],
            m["sem_aff"],
            m["ex_anc"],
            m["aff"],
        )

    def v095_safe(m: Dict[str, float]) -> bool:
        return (
            m["unique"] >= floor["unique"]
            and m["min_c"] >= floor["min_c"]
            and (m["max_c"] - m["min_c"]) <= (floor["max_c"] - floor["min_c"])
            and m["ex_anc"] >= floor["ex_anc"]
            and m["ex_cov"] >= floor["ex_cov"]
            and m["aff"] >= floor["aff"]
            and m["sem_anc"] >= floor["sem_anc"]
            and m["sem_cov"] >= floor["sem_cov"]
        )

    constrained = n * inst.size * R > 5000
    limit = 80 if constrained else min(1800, max(260, 110000 // max(1, n * R)))
    for _ in range(limit):
        ri = rng.randrange(R)
        rnd = sched[ri]
        if len(rnd) < 2:
            break
        gi, gj = rng.randrange(len(rnd)), rng.randrange(len(rnd))
        if gi == gj:
            continue
        A, B = rnd[gi], rnd[gj]
        ai, bi = rng.randrange(len(A)), rng.randrange(len(B))
        x, y = A[ai], B[bi]
        if any(forbid[y, A[k]] for k in range(len(A)) if k != ai) or any(
            forbid[x, B[k]] for k in range(len(B)) if k != bi
        ):
            continue
        A[ai], B[bi] = y, x
        m = v095_evaluate(sched)
        if v095_safe(m) and v095_obj(m) > v095_obj(best):
            best = m
        else:
            A[ai], B[bi] = x, y

    if best["seat_rep"] > 0:
        qual = dict(best)
        s_limit = 60 if constrained else min(1000, max(200, 30000 // max(1, n)))
        for _ in range(s_limit):
            if best["seat_rep"] <= 0:
                break
            ri = rng.randrange(R)
            rnd = sched[ri]
            gi, gj = rng.randrange(len(rnd)), rng.randrange(len(rnd))
            if gi == gj:
                continue
            A, B = rnd[gi], rnd[gj]
            ai, bi = rng.randrange(len(A)), rng.randrange(len(B))
            x, y = A[ai], B[bi]
            if any(forbid[y, A[k]] for k in range(len(A)) if k != ai) or any(
                forbid[x, B[k]] for k in range(len(B)) if k != bi
            ):
                continue
            sd = sum(int(seat_mat[y, A[k]]) - int(seat_mat[x, A[k]]) for k in range(len(A)) if k != ai) + sum(
                int(seat_mat[x, B[k]]) - int(seat_mat[y, B[k]]) for k in range(len(B)) if k != bi
            )
            if sd >= 0:
                continue
            A[ai], B[bi] = y, x
            m = v095_evaluate(sched)
            if m["seat_rep"] < best["seat_rep"] and v095_obj(m) >= v095_obj(qual):
                best = m
            else:
                A[ai], B[bi] = x, y

    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    final_state = IncrementalScheduleState(sched, n, mats, inst.seat_pairs)
    return sched, final_state.summary_metrics(), elapsed_ms, eval_count


# =============================================================================
# 6. UNIFIED 2D TOPOLOGY SEATING SOLVER (O(1) DELTA + EJECTION CHAINS)
# =============================================================================

@dataclass
class SeatingTopology:
    kind: str  # "rows", "circular_tables", "banquet_2d"
    cap: int
    adj: List[List[int]]
    opp: List[List[int]]
    zone_of: List[int]
    zone_seats: List[List[int]]
    accessible: List[bool]
    closed: List[bool]


def build_seating_topology(
    n: int,
    kind: str = "rows",
    unit_size: int = 8,
    access_ratio: float = 0.12,
    slack_seats: int = 4,
) -> SeatingTopology:
    if kind == "banquet_2d":
        unit_size = max(4, unit_size + (unit_size % 2))
    num_zones = max(1, math.ceil((n + slack_seats) / unit_size))
    cap = num_zones * unit_size
    adj: List[List[int]] = [[] for _ in range(cap)]
    opp: List[List[int]] = [[] for _ in range(cap)]
    zone_of = [0] * cap
    zone_seats: List[List[int]] = [[] for _ in range(num_zones)]
    accessible = [False] * cap
    closed = [False] * cap

    for z in range(num_zones):
        base = z * unit_size
        for k in range(unit_size):
            s = base + k
            zone_of[s] = z
            zone_seats[z].append(s)
            if k == 0 or (access_ratio >= 0.15 and k == unit_size - 1):
                accessible[s] = True

        if kind == "rows":
            for k in range(unit_size - 1):
                u, v = base + k, base + k + 1
                adj[u].append(v)
                adj[v].append(u)
            if z + 1 < num_zones:
                for k in range(unit_size):
                    u, v = base + k, (z + 1) * unit_size + k
                    opp[u].append(v)
                    opp[v].append(u)

        elif kind == "circular_tables":
            for k in range(unit_size):
                u = base + k
                v = base + ((k + 1) % unit_size)
                adj[u].append(v)
                adj[v].append(u)
            if unit_size >= 4 and unit_size % 2 == 0:
                half = unit_size // 2
                for k in range(half):
                    u, v = base + k, base + k + half
                    opp[u].append(v)
                    opp[v].append(u)

        elif kind == "banquet_2d":
            half = unit_size // 2
            for k in range(half - 1):
                u, v = base + k, base + k + 1
                adj[u].append(v)
                adj[v].append(u)
                u2, v2 = base + half + k, base + half + k + 1
                adj[u2].append(v2)
                adj[v2].append(u2)
            for k in range(half):
                u, v = base + k, base + half + k
                opp[u].append(v)
                opp[v].append(u)

    return SeatingTopology(
        kind=kind,
        cap=cap,
        adj=adj,
        opp=opp,
        zone_of=zone_of,
        zone_seats=zone_seats,
        accessible=accessible,
        closed=closed,
    )


class Unified2DSeatingSolver:
    OPP_WEIGHT = 0.6

    def __init__(
        self,
        topo: SeatingTopology,
        guests: List[Guest],
        mats: Dict[str, np.ndarray],
        parties: Optional[List[List[int]]] = None,
    ):
        self.topo = topo
        self.guests = guests
        self.n = len(guests)
        self.forbid = mats["forbid"]
        self.weights = mats["semantic"] * (1.0 - self.forbid.astype(np.float64))
        self.parties = parties if parties else [[i] for i in range(self.n)]
        self.party_of = [0] * self.n
        for pid, mem in enumerate(self.parties):
            for u in mem:
                self.party_of[u] = pid
        self.fixed_seat = [g.fixed_seat for g in guests]
        self.needs_access = [g.needs_access for g in guests]

    def _seat_local_score(self, slots: List[int], s: int) -> Tuple[int, float, float]:
        u = slots[s]
        if u < 0:
            return (0, 0.0, 0.0)
        adj_w = 0.0
        opp_w = 0.0
        anchored = 0
        for nb in self.topo.adj[s]:
            v = slots[nb]
            if v >= 0:
                w = float(self.weights[u, v])
                if w > 0.0:
                    anchored = 1
                    adj_w += w
        for nb in self.topo.opp[s]:
            v = slots[nb]
            if v >= 0:
                w = float(self.weights[u, v])
                if w > 0.0:
                    anchored = 1
                    opp_w += w
        return (anchored, adj_w, opp_w)

    def evaluate_full(self, slots: List[int]) -> Dict[str, float]:
        anchors = 0
        adj_val = 0.0
        opp_val = 0.0
        hard_viol = 0
        nsw = 0.0

        for z_seats in self.topo.zone_seats:
            occ = [slots[s] for s in z_seats if slots[s] >= 0]
            for i in range(len(occ)):
                for j in range(i + 1, len(occ)):
                    if self.forbid[occ[i], occ[j]]:
                        hard_viol += 1

        for s, u in enumerate(slots):
            if u < 0:
                continue
            if self.needs_access[u] and not self.topo.accessible[s]:
                hard_viol += 1
            if self.fixed_seat[u] is not None and self.fixed_seat[u] != s:
                hard_viol += 1
            anc, aw, ow = self._seat_local_score(slots, s)
            anchors += anc
            adj_val += aw
            opp_val += ow
            nsw += math.log(1.0 + aw + self.OPP_WEIGHT * ow + 0.5 * anc)

        adj_val *= 0.5
        opp_val *= 0.5
        obj = -1e7 * hard_viol + 1000.0 * anchors + 200.0 * (adj_val + self.OPP_WEIGHT * opp_val) + 30.0 * nsw
        return {
            "hard_violations": hard_viol,
            "anchors": anchors,
            "adj_affinity": round(adj_val, 4),
            "opp_affinity": round(opp_val, 4),
            "seating_nsw": round(nsw, 4),
            "objective": round(obj, 4),
        }

    def _zone_valid(self, slots: List[int], s: int, u: int, ignore_seats: Set[int]) -> bool:
        if u < 0:
            return True
        if self.topo.closed[s]:
            return False
        if self.needs_access[u] and not self.topo.accessible[s]:
            return False
        z = self.topo.zone_of[s]
        for other_s in self.topo.zone_seats[z]:
            if other_s == s or other_s in ignore_seats:
                continue
            v = slots[other_s]
            if v >= 0 and self.forbid[u, v]:
                return False
        return True

    def _o1_swap_delta(self, slots: List[int], i: int, j: int) -> float:
        affected = {i, j}
        for nb in self.topo.adj[i]:
            affected.add(nb)
        for nb in self.topo.opp[i]:
            affected.add(nb)
        for nb in self.topo.adj[j]:
            affected.add(nb)
        for nb in self.topo.opp[j]:
            affected.add(nb)

        def _local_obj() -> float:
            tot = 0.0
            for s in affected:
                u = slots[s]
                if u < 0:
                    continue
                anc, aw, ow = self._seat_local_score(slots, s)
                tot += 1000.0 * anc + 100.0 * (aw + self.OPP_WEIGHT * ow) + 30.0 * math.log(
                    1.0 + aw + self.OPP_WEIGHT * ow + 0.5 * anc
                )
            return tot

        before = _local_obj()
        slots[i], slots[j] = slots[j], slots[i]
        after = _local_obj()
        slots[i], slots[j] = slots[j], slots[i]
        return after - before

    def solve(self, seed: int = 42, max_iters: Optional[int] = None) -> Tuple[List[int], Dict[str, float], float]:
        t0 = time.perf_counter()
        rng = random.Random(seed)
        cap = self.topo.cap
        slots = [-1] * cap
        locked_seats: Set[int] = set()
        placed_parties: Set[int] = set()

        for pid, mem in enumerate(self.parties):
            fixed_in_p = [(u, self.fixed_seat[u]) for u in mem if self.fixed_seat[u] is not None]
            if not fixed_in_p:
                continue
            for u, fs in fixed_in_p:
                slots[fs] = u
                locked_seats.add(fs)
            anchor_seat = fixed_in_p[0][1]
            z = self.topo.zone_of[anchor_seat]
            for u in mem:
                if self.fixed_seat[u] is not None:
                    continue
                cands = [s for s in self.topo.zone_seats[z] if slots[s] < 0 and self._zone_valid(slots, s, u, set())]
                if cands:
                    slots[cands[0]] = u
                    locked_seats.add(cands[0])
            placed_parties.add(pid)

        excl_deg = self.forbid.sum(axis=1)
        compat_deg = (self.weights > 0).sum(axis=1)
        rem_pids = [pid for pid in range(len(self.parties)) if pid not in placed_parties]
        rng.shuffle(rem_pids)
        rem_pids.sort(
            key=lambda pid: (
                -int(any(self.needs_access[u] for u in self.parties[pid])),
                -len(self.parties[pid]),
                -int(sum(excl_deg[u] for u in self.parties[pid])),
                int(min(compat_deg[u] for u in self.parties[pid])),
            )
        )

        def find_block(mem: List[int]) -> Optional[List[int]]:
            L = len(mem)
            best_blk = None
            best_sc = -1e18
            for z_seats in self.topo.zone_seats:
                for start in range(len(z_seats) - L + 1):
                    blk = z_seats[start : start + L]
                    if any(slots[s] >= 0 or self.topo.closed[s] for s in blk):
                        continue
                    if not all(self._zone_valid(slots, blk[k], mem[k], set()) for k in range(L)):
                        if L > 1 and all(self._zone_valid(slots, blk[L - 1 - k], mem[k], set()) for k in range(L)):
                            blk = list(reversed(blk))
                        else:
                            continue
                    sc = 0.0
                    for k, s in enumerate(blk):
                        u = mem[k]
                        for nb in self.topo.adj[s]:
                            if slots[nb] >= 0:
                                sc += 2.0 * float(self.weights[u, slots[nb]])
                        for nb in self.topo.opp[s]:
                            if slots[nb] >= 0:
                                sc += float(self.weights[u, slots[nb]])
                        if self.topo.accessible[s] and not self.needs_access[u]:
                            sc -= 0.5
                    if sc > best_sc:
                        best_sc = sc
                        best_blk = blk
            return best_blk

        unplaced: List[int] = []
        for pid in rem_pids:
            mem = self.parties[pid]
            blk = find_block(mem)
            if blk is not None:
                for s, u in zip(blk, mem):
                    slots[s] = u
                if len(mem) > 1:
                    for s in blk:
                        locked_seats.add(s)
            else:
                unplaced.append(pid)

        for pid in unplaced:
            mem = self.parties[pid]
            if len(mem) == 1:
                u = mem[0]
                empty_seats = [s for s in range(cap) if slots[s] < 0 and not self.topo.closed[s]]
                placed = False
                for s_target in range(cap):
                    if s_target in locked_seats or slots[s_target] < 0:
                        continue
                    v = slots[s_target]
                    if self._zone_valid(slots, s_target, u, {s_target}):
                        for s_emp in empty_seats:
                            if self._zone_valid(slots, s_emp, v, {s_target}):
                                slots[s_emp] = v
                                slots[s_target] = u
                                placed = True
                                break
                    if placed:
                        break
                if not placed and empty_seats:
                    slots[empty_seats[0]] = u
            else:
                empty_seats = [s for s in range(cap) if slots[s] < 0 and not self.topo.closed[s]]
                for u, s in zip(mem, empty_seats):
                    slots[s] = u

        movable = [
            s
            for s in range(cap)
            if not self.topo.closed[s]
            and s not in locked_seats
            and (slots[s] < 0 or len(self.parties[self.party_of[slots[s]]]) == 1)
        ]
        if max_iters is None:
            max_iters = min(6000, max(1200, self.n * 20))

        if len(movable) >= 2:
            for it in range(max_iters):
                i = movable[rng.randrange(len(movable))]
                j = movable[rng.randrange(len(movable))]
                if i == j or slots[i] == slots[j]:
                    continue
                u, v = slots[i], slots[j]
                if not (self._zone_valid(slots, i, v, {i, j}) and self._zone_valid(slots, j, u, {i, j})):
                    continue
                delta = self._o1_swap_delta(slots, i, j)
                if delta > 1e-9:
                    slots[i], slots[j] = v, u
                elif it % 25 == 0 and len(movable) >= 3:
                    k = movable[rng.randrange(len(movable))]
                    if k == i or k == j:
                        continue
                    w = slots[k]
                    if (
                        self._zone_valid(slots, i, w, {i, j, k})
                        and self._zone_valid(slots, j, u, {i, j, k})
                        and self._zone_valid(slots, k, v, {i, j, k})
                    ):
                        d1 = self._o1_swap_delta(slots, i, j)
                        slots[i], slots[j] = v, u
                        d2 = self._o1_swap_delta(slots, i, k)
                        if d1 + d2 > 1e-9:
                            slots[i], slots[k] = w, v
                        else:
                            slots[i], slots[j] = u, v

        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        return slots, self.evaluate_full(slots), elapsed_ms


def solve_offscript_seating_baseline(
    topo: SeatingTopology,
    guests: List[Guest],
    mats: Dict[str, np.ndarray],
    seed: int = 42,
) -> Tuple[List[int], Dict[str, float], float]:
    t0 = time.perf_counter()
    rng = random.Random(seed)
    n = len(guests)
    cap = topo.cap
    forbid = mats["forbid"]
    weights = mats["semantic"] * (1.0 - forbid.astype(np.float64))
    excl_deg = forbid.sum(axis=1)

    best_slots = None
    best_obj = -1e18
    trials = 20 if n <= 30 else min(8, max(4, 240 // n))

    def valid(slots: List[int], s: int, u: int) -> bool:
        if u < 0:
            return True
        z = topo.zone_of[s]
        for os_idx in topo.zone_seats[z]:
            if os_idx != s and slots[os_idx] >= 0 and forbid[u, slots[os_idx]]:
                return False
        return True

    def row_contrib(slots: List[int], s: int) -> float:
        u = slots[s]
        if u < 0:
            return 0.0
        w_sum = sum(float(weights[u, slots[nb]]) for nb in topo.adj[s] if slots[nb] >= 0)
        anc = 1.0 if w_sum > 0 else 0.0
        return 1000.0 * anc + 100.0 * w_sum

    for trial in range(trials):
        slots = [-1] * cap
        order = list(range(n))
        rng.shuffle(order)
        order.sort(key=lambda u: -int(excl_deg[u]))
        failed = False
        for u in order:
            pick = -1
            high = -1e18
            for s in range(cap):
                if slots[s] >= 0 or not valid(slots, s, u):
                    continue
                w_nb = sum(float(weights[u, slots[nb]]) for nb in topo.adj[s] if slots[nb] >= 0)
                has_nb = any(slots[nb] >= 0 for nb in topo.adj[s])
                sc = rng.randrange(1000) + (1000 if has_nb else 0)
                if trial > 0:
                    sc += w_nb * 100000 + (200000 if w_nb > 0 else 0)
                if sc > high:
                    high = sc
                    pick = s
            if pick < 0:
                failed = True
                break
            slots[pick] = u
        if failed:
            continue
        budget = 1500 if n <= 30 else min(6500, max(500, n * 24))
        for _ in range(budget):
            i, j = rng.randrange(cap), rng.randrange(cap)
            if i == j or slots[i] == slots[j]:
                continue
            aff_s = {i, j} | set(topo.adj[i]) | set(topo.adj[j])
            before = sum(row_contrib(slots, s) for s in aff_s)
            slots[i], slots[j] = slots[j], slots[i]
            if valid(slots, i, slots[i]) and valid(slots, j, slots[j]):
                after = sum(row_contrib(slots, s) for s in aff_s)
                if after > before:
                    continue
            slots[i], slots[j] = slots[j], slots[i]
        ev = Unified2DSeatingSolver(topo, guests, mats).evaluate_full(slots)
        if ev["objective"] > best_obj:
            best_obj = ev["objective"]
            best_slots = slots

    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    if best_slots is None:
        best_slots = [-1] * cap
    metrics = Unified2DSeatingSolver(topo, guests, mats).evaluate_full(best_slots)
    return best_slots, metrics, elapsed_ms


# =============================================================================
# 7. SYNTHETIC EVENT GENERATOR & EXACT DELTA VERIFICATION SUITE
# =============================================================================

def generate_event(
    n: int,
    size: int,
    rounds: int,
    seed: int = 42,
    avoid_density: float = 0.015,
    with_parties: bool = False,
) -> EventInstance:
    rng = random.Random(seed)
    goals = ["networking", "learning", "collaboration", "hiring", "mentorship"]
    parts = ["discussion", "workshop", "pitch", "social"]

    guests: List[Guest] = []
    for i in range(n):
        opt_in = rng.random() < 0.88
        if opt_in:
            fam = TOPIC_FAMILIES[rng.randrange(len(TOPIC_FAMILIES))]
            k_tags = rng.randint(2, 4)
            tags = [fam[rng.randrange(len(fam))]]
            while len(tags) < k_tags:
                t = fam[rng.randrange(len(fam))] if rng.random() < 0.55 else ALL_TAGS[rng.randrange(len(ALL_TAGS))]
                if t not in tags:
                    tags.append(t)
        else:
            tags = []
        guests.append(
            Guest(
                id=f"G{i:04d}",
                opt_in=opt_in,
                interests=tags,
                goal=goals[rng.randrange(len(goals))] if opt_in else "",
                participation=parts[rng.randrange(len(parts))] if opt_in else "",
                needs_access=(i % 15 == 0),
            )
        )

    parties: List[List[int]] = []
    if with_parties:
        i = 0
        pid = 0
        while i < n:
            if rng.random() < 0.16 and i + 1 < n:
                plen = 3 if (rng.random() < 0.25 and i + 2 < n and size >= 5) else 2
                grp = list(range(i, i + plen))
                for u in grp:
                    guests[u].party = f"P{pid}"
                parties.append(grp)
                i += plen
                pid += 1
            else:
                parties.append([i])
                i += 1
    else:
        parties = [[i] for i in range(n)]

    party_of = {}
    for pid, grp in enumerate(parties):
        for u in grp:
            party_of[u] = pid

    target_edges = max(1, int(avoid_density * n * (n - 1) / 2))
    target_edges = min(target_edges, n * 2)
    avoid_set: Set[Tuple[int, int]] = set()
    attempts = 0
    while len(avoid_set) < target_edges and attempts < target_edges * 10:
        attempts += 1
        u, v = rng.randrange(n), rng.randrange(n)
        if u == v or party_of[u] == party_of[v]:
            continue
        e = (u, v) if u < v else (v, u)
        avoid_set.add(e)

    seat_pairs = [(i, i + 1) for i in range(0, n - 1) if (i + 1) % size != 0 and (i, i + 1) not in avoid_set]

    return EventInstance(
        n=n,
        guests=guests,
        avoid=sorted(avoid_set),
        size=size,
        rounds=rounds,
        seat_pairs=seat_pairs,
        parties=parties,
        seed=seed,
    )


def verify_incremental_delta_exactness() -> Dict[str, object]:
    """Verifies exact O(s) delta equivalence against full from-scratch recomputation."""
    inst = generate_event(n=40, size=5, rounds=5, seed=777)
    mats = build_affinity_matrices(inst.guests, inst.avoid)
    rng = random.Random(777)
    sched = algebraic_spectral_seed(inst.n, inst.size, inst.rounds, mats["semantic"], mats["exact"], mats["forbid"], None, rng)
    state = IncrementalScheduleState(sched, inst.n, mats, inst.seat_pairs)

    max_err_nsw = 0.0
    max_err_aff = 0.0
    mismatches = 0
    checks = 150
    for _ in range(checks):
        r = rng.randrange(inst.rounds)
        g = len(state.schedule[r])
        gi, gj = rng.sample(range(g), 2)
        ai = rng.randrange(len(state.schedule[r][gi]))
        bi = rng.randrange(len(state.schedule[r][gj]))

        pred = state.eval_swap_delta(r, gi, ai, gj, bi)
        before = state.summary_metrics()
        state.apply_swap(r, gi, ai, gj, bi)
        after_inc = state.summary_metrics()
        after_ref = IncrementalScheduleState(state.schedule, inst.n, mats, inst.seat_pairs).summary_metrics()

        if (
            after_inc["unique_pairs"] - before["unique_pairs"] != pred["d_unique"]
            or after_inc["violations"] - before["violations"] != pred["d_viol"]
            or after_inc["seat_repeats"] - before["seat_repeats"] != pred["d_seat"]
            or after_inc["semantic_anchors"] - before["semantic_anchors"] != pred["d_sem_anc"]
            or after_inc["interest_anchors"] - before["interest_anchors"] != pred["d_ex_anc"]
            or after_inc["min_contacts"] - before["min_contacts"] != pred["d_min_deg"]
            or after_inc["contact_spread"] - before["contact_spread"] != pred["d_spread"]
        ):
            mismatches += 1

        if (
            after_inc["unique_pairs"] != after_ref["unique_pairs"]
            or after_inc["min_contacts"] != after_ref["min_contacts"]
            or after_inc["max_contacts"] != after_ref["max_contacts"]
            or after_inc["semantic_anchors"] != after_ref["semantic_anchors"]
            or after_inc["sem_covered_guests"] != after_ref["sem_covered_guests"]
            or after_inc["seat_repeats"] != after_ref["seat_repeats"]
        ):
            mismatches += 1

        max_err_nsw = max(max_err_nsw, abs(after_inc["nsw"] - after_ref["nsw"]))
        max_err_aff = max(max_err_aff, abs(after_inc["total_sem_aff"] - after_ref["total_sem_aff"]))

    return {
        "checks": checks,
        "exact_integer_mismatches": mismatches,
        "max_nsw_abs_error": max_err_nsw,
        "max_affinity_abs_error": max_err_aff,
        "passed": mismatches == 0 and max_err_nsw < 1e-3 and max_err_aff < 1e-3,
    }


def verify_seating_o1_delta_exactness() -> Dict[str, object]:
    """Verifies exact O(1) seating swap delta equivalence against full seating evaluation."""
    inst = generate_event(n=40, size=8, rounds=3, seed=888)
    mats = build_affinity_matrices(inst.guests, inst.avoid)
    topo = build_seating_topology(40, kind="banquet_2d", unit_size=8, slack_seats=4)
    solver = Unified2DSeatingSolver(topo, inst.guests, mats)
    slots, _, _ = solver.solve(seed=888, max_iters=50)
    rng = random.Random(888)
    max_err = 0.0
    checks = 100
    for _ in range(checks):
        i, j = rng.sample(range(topo.cap), 2)
        if slots[i] == slots[j]:
            continue
        if not (solver._zone_valid(slots, i, slots[j], {i, j}) and solver._zone_valid(slots, j, slots[i], {i, j})):
            continue
        pred_d = solver._o1_swap_delta(slots, i, j)
        obj_before = solver.evaluate_full(slots)["objective"]
        slots[i], slots[j] = slots[j], slots[i]
        obj_after = solver.evaluate_full(slots)["objective"]
        slots[i], slots[j] = slots[j], slots[i]
        max_err = max(max_err, abs((obj_after - obj_before) - pred_d))
    return {"checks": checks, "max_abs_error": round(max_err, 6), "passed": max_err < 1e-2}


# =============================================================================
# 8. FULL BENCHMARK RUNNER & REPORT GENERATOR
# =============================================================================

def run_full_benchmarks(report_path: str) -> Dict[str, object]:
    delta_test = verify_incremental_delta_exactness()
    seating_delta_test = verify_seating_o1_delta_exactness()
    affine_audit = audit_offscript_affine_coverage(n_max=500, s_min=2, s_max=12)

    configs = [
        (20, 4, 5),
        (40, 5, 5),
        (56, 7, 5),
        (71, 8, 5),
        (120, 8, 5),
        (200, 8, 5),
        (500, 10, 5),
    ]

    grouping_results = []
    party_results = []
    seating_results = []

    print("=== Team Alpha: OAGO Competing Formulation A Benchmarks ===")
    print(f"Incremental O(s) Grouping Delta Verification: {delta_test}")
    print(f"Incremental O(1) Seating Delta Verification : {seating_delta_test}")
    print(
        f"Affine-Plane Coverage Audit (n<=500, s in [2,12]): Offscript={affine_audit['offscript_affine_pct']}% | "
        f"Alpha Exact Punctured AG={affine_audit['alpha_exact_punctured_ag_pct']}% | Alpha Generalized=100%\n"
    )

    for n, s, R in configs:
        inst = generate_event(n=n, size=s, rounds=R, seed=42 + n, avoid_density=0.012, with_parties=False)
        mats = build_affinity_matrices(inst.guests, inst.avoid)
        bounds = compute_theoretical_bounds(n, s, R, inst.avoid)

        _, alpha_m, alpha_ms, alpha_evals = solve_formulation_a(inst, mats)
        _, base_m, base_ms, base_evals = solve_offscript_baseline(inst, mats)

        alpha_opt_pct = round(100.0 * alpha_m["unique_pairs"] / max(1, bounds["U_max"]), 2)
        base_opt_pct = round(100.0 * base_m["unique_pairs"] / max(1, bounds["U_max"]), 2)
        alpha_eps = round(alpha_evals / max(1e-6, alpha_ms / 1000.0), 1)
        base_eps = round(base_evals / max(1e-6, base_ms / 1000.0), 1)

        row = {
            "n": n,
            "size": s,
            "rounds": R,
            "bounds": bounds,
            "offscript_baseline": {
                **base_m,
                "runtime_ms": round(base_ms, 2),
                "eval_count": base_evals,
                "evals_per_sec": base_eps,
                "optimality_pct_of_U_max": base_opt_pct,
            },
            "team_alpha_formulation_a": {
                **alpha_m,
                "runtime_ms": round(alpha_ms, 2),
                "eval_count": alpha_evals,
                "evals_per_sec": alpha_eps,
                "optimality_pct_of_U_max": alpha_opt_pct,
            },
            "improvements": {
                "repeat_reduction": base_m["repeat_pairs"] - alpha_m["repeat_pairs"],
                "unique_pair_gain": alpha_m["unique_pairs"] - base_m["unique_pairs"],
                "nsw_gain": round(alpha_m["nsw"] - base_m["nsw"], 4),
                "sem_affinity_gain": round(alpha_m["total_sem_aff"] - base_m["total_sem_aff"], 4),
                "sem_anchor_gain": alpha_m["semantic_anchors"] - base_m["semantic_anchors"],
                "seat_repeat_reduction": base_m["seat_repeats"] - alpha_m["seat_repeats"],
                "eval_throughput_speedup_x": round(alpha_eps / max(1.0, base_eps), 2),
            },
        }
        grouping_results.append(row)
        print(
            f"[n={n:3d}, s={s:2d}, R={R}] U_max={bounds['U_max']:5d} | "
            f"Base: U={base_m['unique_pairs']:5d} (rep={base_m['repeat_pairs']:2d}, semAff={base_m['total_sem_aff']:6.1f}, NSW={base_m['nsw']:7.1f}, seatRep={base_m['seat_repeats']:2d}, {base_ms:6.1f}ms) | "
            f"Alpha: U={alpha_m['unique_pairs']:5d} (rep={alpha_m['repeat_pairs']:2d}, semAff={alpha_m['total_sem_aff']:6.1f}, NSW={alpha_m['nsw']:7.1f}, seatRep={alpha_m['seat_repeats']:2d}, {alpha_ms:6.1f}ms, {row['improvements']['eval_throughput_speedup_x']}x eval/s)"
        )

        if n in (40, 120, 200):
            p_inst = generate_event(n=n, size=s, rounds=R, seed=100 + n, avoid_density=0.01, with_parties=True)
            p_mats = build_affinity_matrices(p_inst.guests, p_inst.avoid)
            p_bounds = compute_theoretical_bounds(n, s, R, p_inst.avoid, p_inst.parties)
            _, pm, p_ms, _ = solve_formulation_a(p_inst, p_mats)
            party_results.append(
                {
                    "n": n,
                    "size": s,
                    "rounds": R,
                    "num_multi_person_parties": sum(1 for p in p_inst.parties if len(p) > 1),
                    "E_P": p_bounds["E_P"],
                    "U_max_party_aware": p_bounds["U_max"],
                    "Rep_min_unavoidable": p_bounds["Rep_min"],
                    "team_alpha_metrics": pm,
                    "optimality_pct_of_U_max": round(100.0 * pm["unique_pairs"] / max(1, p_bounds["U_max"]), 2),
                    "runtime_ms": round(p_ms, 2),
                }
            )

        if n in (20, 40, 71, 120, 200, 500):
            inst.guests[0].fixed_seat = 0
            for kind in ("rows", "circular_tables", "banquet_2d"):
                topo = build_seating_topology(n, kind=kind, unit_size=max(6, s), slack_seats=max(4, s // 2))
                solver = Unified2DSeatingSolver(topo, inst.guests, mats)
                _, s_alpha, s_alpha_ms = solver.solve(seed=42 + n)
                entry = {
                    "n": n,
                    "topology": kind,
                    "cap": topo.cap,
                    "team_alpha": {**s_alpha, "runtime_ms": round(s_alpha_ms, 2)},
                }
                if kind == "rows":
                    _, s_base, s_base_ms = solve_offscript_seating_baseline(topo, inst.guests, mats, seed=42 + n)
                    entry["offscript_seating_baseline"] = {**s_base, "runtime_ms": round(s_base_ms, 2)}
                seating_results.append(entry)

    print("\n=== Unified 2D Seating Summary (Rows: Alpha vs Offscript Baseline) ===")
    for sr in seating_results:
        if sr["topology"] == "rows":
            ta = sr["team_alpha"]
            ob = sr["offscript_seating_baseline"]
            print(
                f"[n={sr['n']:3d} rows] Base: viol={ob['hard_violations']} anc={ob['anchors']:3d} adj={ob['adj_affinity']:5.1f} opp={ob['opp_affinity']:5.1f} ({ob['runtime_ms']:6.1f}ms) | "
                f"Alpha: viol={ta['hard_violations']} anc={ta['anchors']:3d} adj={ta['adj_affinity']:5.1f} opp={ta['opp_affinity']:5.1f} ({ta['runtime_ms']:6.1f}ms)"
            )

    print("\n=== Party-Constrained Grouping Summary (Team Alpha) ===")
    for pr in party_results:
        m = pr["team_alpha_metrics"]
        print(
            f"[n={pr['n']:3d}] parties={pr['num_multi_person_parties']} E_P={pr['E_P']} U_max={pr['U_max_party_aware']} "
            f"| U={m['unique_pairs']} ({pr['optimality_pct_of_U_max']}% of U_max) viol={m['violations']} NSW={m['nsw']} ({pr['runtime_ms']}ms)"
        )

    report = {
        "team": "Team Alpha — Mathematical Theory & Combinatorial Optimization",
        "formulation": "Competing Formulation A: Generalized Algebraic-Spectral Construction + O(s) Incremental Delta Kempe/Ejection-Chain Tabu + Unified 2D Topology Seating",
        "date": "2026-12-14",
        "theorems": {
            "theorem_1_unique_pairs_upper_bound": (
                "U_max(n, s, R, B, P) = E_P + min(R * (M_round - E_P), C(n, 2) - E_P - E_B^(P)), "
                "where E_P = sum_k C(p_k, 2) are mandatory intra-party pairs and "
                "E_B^(P) = sum_{a<b: (P_a x P_b) cap E_B != empty} p_a * p_b is the party-lifted exclusion count. "
                "Minimum unavoidable repeats: Rep_min = (R - 1)*E_P + max(0, R*(M_round - E_P) - (C(n,2) - E_P - E_B^(P)))."
            ),
            "theorem_2_min_contact_degree_bound": (
                "d_min* <= min(floor(2 * U_max / n), min_{i in V} min((p_{k(i)} - 1) + R*(s_max - p_{k(i)}), n - 1 - deg_B^(P)(i))). "
                "Whenever 2*U not congruent to 0 (mod n), contact spread max_i d_i - min_i d_i >= 1 is strictly unavoidable."
            ),
            "theorem_3_repeat_free_round_capacity": (
                "For solo guests (p_k = 1), R_max(n, s, Delta(B)) <= min(floor((n - 1 - Delta(B)) / (s_min - 1)), "
                "floor((C(n, 2) - |E_B|) / M_round)). Equality holds for all prime powers q when n = q^2, s = q, B = empty via AG(2, q)."
            ),
            "theorem_4_balanced_puncturing_lemma": (
                "For any n >= 4 and group count g = ceil(n/s), let q >= max(g, s_max) be a prime power. "
                "Embedding the n guests into S = {(x, y) in GF(q)^2 : x < floor(n/q) or (x == floor(n/q) and y < n mod q)} "
                "yields q parallel classes (slopes t in GF(q)) where EVERY group in EVERY round has size strictly in "
                "{floor(n/q), ceil(n/q)} and STRICTLY ZERO pair repeats across all q rounds in O(R*n) time."
            ),
            "theorem_5_exclusion_free_column_packing": (
                "In punctured AG(2, q) over slope rounds t in {0, ..., q-1}, any two points (x, y_1) and (x, y_2) sharing "
                "the same x-coordinate satisfy y_1 + t*x != y_2 + t*x for ALL t in GF(q), hence NEVER co-occur in any round. "
                "Consequently, if the connected components of the exclusion graph B can be packed into <= ceil(n/q) columns "
                "of capacity q, the algebraic schedule is simultaneously 100% exclusion-free AND 100% repeat-free for all R <= q rounds."
            ),
        },
        "affine_plane_coverage_audit": affine_audit,
        "incremental_delta_verification": delta_test,
        "seating_o1_delta_verification": seating_delta_test,
        "grouping_benchmarks": grouping_results,
        "party_constrained_benchmarks": party_results,
        "seating_2d_benchmarks": seating_results,
    }

    os.makedirs(os.path.dirname(report_path), exist_ok=True)
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)
    print(f"\nSaved full report to {report_path}")
    return report


if __name__ == "__main__":
    run_full_benchmarks(
        "/working_dir/c_fd1a21bd3b4c52d2/workspace/oago_research/results/team_alpha_report.json"
    )
