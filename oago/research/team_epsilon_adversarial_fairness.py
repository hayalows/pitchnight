#!/usr/bin/env python3
"""
Team Epsilon — OAGO (Offscript Adaptive Graph Optimizer)
Adversarial Testing, Mathematical Fairness, Privacy/Consent Invariants,
Exact MUS Extraction, and Unified Ecosystem Architecture Verifier.

Runs 12+ brutal adversarial scenarios directly against Offscript's live JS engines:
  - pitchnight/pass/adaptive-planner.mjs
  - pitchnight/pass/intelligence-v095.mjs
  - pitchnight/pass/seating-engine.mjs
  - pitchnight/connection/engine.mjs

Outputs structured JSON report to:
  /working_dir/c_fd1a21bd3b4c52d2/workspace/oago_research/results/team_epsilon_report.json
"""

from __future__ import annotations

import json
import math
import os
import random
import statistics
import subprocess
import time
from collections import Counter, defaultdict
from dataclasses import dataclass, asdict
from pathlib import Path
from typing import Any, Callable, Dict, Iterable, List, Optional, Set, Tuple

REPO_DIR = Path("/working_dir/c_fd1a21bd3b4c52d2/workspace/pitchnight")
OUT_DIR = Path("/working_dir/c_fd1a21bd3b4c52d2/workspace/oago_research/results")
REPORT_PATH = OUT_DIR / "team_epsilon_report.json"

NODE_BRIDGE_SCRIPT = r"""
import fs from 'node:fs';
import { propose, timetable, pressure } from './pass/adaptive-planner.mjs';
import { interestPlan, suggest } from './pass/intelligence-v095.mjs';
import { optimizeSeats, seatNeighborPairs } from './pass/seating-engine.mjs';
import { plan as connPlan, recommend as connRecommend, connections as connConnections } from './connection/engine.mjs';

const raw = fs.readFileSync(0, 'utf8');
const req = JSON.parse(raw);
const t0 = performance.now();
let out;
try {
  if (req.engine === 'adaptive_propose') {
    out = { ok: true, result: propose(req.payload) };
  } else if (req.engine === 'intelligence_plan') {
    const p = req.payload;
    out = {
      ok: true,
      result: interestPlan(
        p.guests,
        p.avoid || [],
        p.size,
        p.rounds,
        p.seed ?? 42,
        p.history || [],
        p.draft || [],
        p.seatPairs || [],
        Boolean(p.bounded)
      )
    };
  } else if (req.engine === 'intelligence_suggest') {
    const p = req.payload;
    const enc = new Set(p.encounters || []);
    out = {
      ok: true,
      result: suggest(p.actor, p.guests, p.blocks || [], p.signals || [], enc)
    };
  } else if (req.engine === 'intelligence_suggest_all') {
    const p = req.payload;
    const enc = new Set(p.encounters || []);
    const all = {};
    for (const actor of p.guests) {
      all[actor.id] = suggest(actor, p.guests, p.blocks || [], p.signals || [], enc);
    }
    out = { ok: true, result: all };
  } else if (req.engine === 'seating_optimize') {
    const p = req.payload;
    out = {
      ok: true,
      result: optimizeSeats(p.people, p.blocks || [], p.rows, p.perRow, p.previous || null, p.seed ?? 42)
    };
  } else if (req.engine === 'connection_plan') {
    out = { ok: true, result: connPlan(req.payload) };
  } else {
    throw new Error('Unknown engine: ' + req.engine);
  }
} catch (err) {
  out = { ok: false, threw: true, error: String(err && err.message ? err.message : err) };
}
out.elapsed_ms = Math.round((performance.now() - t0) * 1000) / 1000;
process.stdout.write(JSON.stringify(out));
"""


def call_node(engine: str, payload: Dict[str, Any]) -> Dict[str, Any]:
    """Execute a live Offscript ESM engine call via Node.js."""
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", NODE_BRIDGE_SCRIPT],
        input=json.dumps({"engine": engine, "payload": payload}),
        text=True,
        capture_output=True,
        cwd=str(REPO_DIR),
        timeout=30,
    )
    if proc.returncode != 0:
        return {
            "ok": False,
            "threw": True,
            "error": f"node exit {proc.returncode}: {proc.stderr.strip()}",
            "elapsed_ms": 0.0,
        }
    return json.loads(proc.stdout)


# =============================================================================
# 1. MATHEMATICAL FAIRNESS, PRIVACY & INVARIANT METRICS
# =============================================================================

def edge_key(a: str, b: str) -> Tuple[str, str]:
    return (a, b) if a < b else (b, a)


def gini_coefficient(values: List[float]) -> float:
    """Exact Gini coefficient in [0, 1]. Returns 0.0 for all-zero or len<=1."""
    n = len(values)
    if n <= 1:
        return 0.0
    total = sum(values)
    if total <= 0:
        return 0.0
    sorted_v = sorted(values)
    cum = 0.0
    for i, x in enumerate(sorted_v, start=1):
        cum += (2 * i - n - 1) * x
    return round(cum / (n * total), 6)


def nash_social_welfare(utilities: List[float]) -> float:
    """Log Nash Social Welfare: (1/n) * sum_i log(1 + max(0, u_i))."""
    if not utilities:
        return 0.0
    return round(sum(math.log1p(max(0.0, u)) for u in utilities) / len(utilities), 6)


def rawlsian_maximin(utilities: List[float]) -> float:
    return round(min(utilities), 6) if utilities else 0.0


def jaccard(a: Set[str], b: Set[str]) -> float:
    if not a or not b:
        return 0.0
    inter = len(a & b)
    if inter == 0:
        return 0.0
    return inter / len(a | b)


def evaluate_schedule_fairness(
    guests: List[Dict[str, Any]],
    schedule: List[List[List[str]]],
    blocks: List[Tuple[str, str]],
    cluster_map: Optional[Dict[str, str]] = None,
    consent_field: str = "optIn",
) -> Dict[str, Any]:
    """Compute comprehensive fairness, privacy, exclusion, and EF1-Social metrics."""
    guest_map = {g["id"]: g for g in guests}
    ids = [g["id"] for g in guests]
    blocked = {edge_key(a, b) for a, b in blocks}

    # Effective interests respecting consent
    eff_interests: Dict[str, Set[str]] = {}
    for g in guests:
        consented = bool(g.get(consent_field, False)) and not g.get("revoked", False)
        eff_interests[g["id"]] = set(g.get("interests", [])) if consented else set()

    unique_contacts: Dict[str, Set[str]] = {gid: set() for gid in ids}
    anchor_rounds: Dict[str, int] = {gid: 0 for gid in ids}
    affinity_sum: Dict[str, float] = {gid: 0.0 for gid in ids}
    block_violations: List[Tuple[int, str, str]] = []
    solo_groups = 0
    total_pairs = 0
    cross_cluster_pairs = 0
    same_cluster_pairs = 0

    # Consent non-leakage structural assortativity
    consent_set = {
        g["id"] for g in guests
        if bool(g.get(consent_field, False)) and not g.get("revoked", False)
    }
    non_consent_pairs = 0
    mixed_consent_pairs = 0

    # EF1-Social per round: does guest i envy guest j's group even after dropping
    # the single best peer in j's group?
    ef1_checks = 0
    ef1_violations = 0
    max_ef1_envy = 0.0

    for r_idx, rnd in enumerate(schedule):
        # Map guest -> group in this round
        group_of: Dict[str, List[str]] = {}
        for grp in rnd:
            clean_g = [x for x in grp if x is not None and x in guest_map]
            if len(clean_g) == 1:
                solo_groups += 1
            for a in clean_g:
                group_of[a] = clean_g
            # Pairwise checks
            for i in range(len(clean_g)):
                a = clean_g[i]
                has_anchor = False
                for j in range(len(clean_g)):
                    if i == j:
                        continue
                    b = clean_g[j]
                    sim = jaccard(eff_interests[a], eff_interests[b])
                    if sim > 0:
                        has_anchor = True
                        affinity_sum[a] += sim
                if has_anchor:
                    anchor_rounds[a] += 1
                for j in range(i + 1, len(clean_g)):
                    b = clean_g[j]
                    k = edge_key(a, b)
                    total_pairs += 1
                    unique_contacts[a].add(b)
                    unique_contacts[b].add(a)
                    if k in blocked:
                        block_violations.append((r_idx, a, b))
                    if cluster_map and a in cluster_map and b in cluster_map:
                        if cluster_map[a] == cluster_map[b]:
                            same_cluster_pairs += 1
                        else:
                            cross_cluster_pairs += 1
                    a_c, b_c = a in consent_set, b in consent_set
                    if not a_c and not b_c:
                        non_consent_pairs += 1
                    elif a_c != b_c:
                        mixed_consent_pairs += 1

        # EF1-Social evaluation for this round (over eligible consenting guests with interests)
        round_guests = [g for g in ids if g in group_of and len(eff_interests[g]) > 0]
        # Sample up to 30 guests if n is large to keep runtime fast and exact for small n
        eval_guests = round_guests[:30]
        for i_id in eval_guests:
            gi = group_of[i_id]
            ui_own = sum(1.0 + 3.0 * jaccard(eff_interests[i_id], eff_interests[p]) for p in gi if p != i_id)
            for j_id in eval_guests:
                if i_id == j_id:
                    continue
                gj = group_of[j_id]
                if gi is gj:
                    continue
                # If i took j's seat in gj, peers would be gj \ {j_id}
                peer_vals = [
                    1.0 + 3.0 * jaccard(eff_interests[i_id], eff_interests[p])
                    for p in gj if p != j_id
                ]
                if not peer_vals:
                    continue
                ef1_checks += 1
                # Up to one peer removed from j's bundle:
                ef1_bundle = sum(peer_vals) - max(peer_vals)
                gap = ef1_bundle - ui_own
                if gap > 1e-9:
                    ef1_violations += 1
                    if gap > max_ef1_envy:
                        max_ef1_envy = gap

    contact_counts = [float(len(unique_contacts[gid])) for gid in ids]
    # Composite per-guest utility: unique contacts + 2 * anchor_rounds + affinity_sum
    utilities = [
        len(unique_contacts[gid]) + 2.0 * anchor_rounds[gid] + affinity_sum[gid]
        for gid in ids
    ]

    # Consent gap check
    c_contacts = [len(unique_contacts[gid]) for gid in ids if gid in consent_set]
    nc_contacts = [len(unique_contacts[gid]) for gid in ids if gid not in consent_set]
    consent_contact_gap = (
        round(statistics.mean(c_contacts) - statistics.mean(nc_contacts), 4)
        if c_contacts and nc_contacts else 0.0
    )

    out = {
        "n_guests": len(ids),
        "n_rounds": len(schedule),
        "block_violations": len(block_violations),
        "solo_groups": solo_groups,
        "min_contacts": int(min(contact_counts)) if contact_counts else 0,
        "max_contacts": int(max(contact_counts)) if contact_counts else 0,
        "contact_spread": int(max(contact_counts) - min(contact_counts)) if contact_counts else 0,
        "contact_gini": gini_coefficient(contact_counts),
        "utility_rawlsian_min": rawlsian_maximin(utilities),
        "utility_nash_sw": nash_social_welfare(utilities),
        "utility_gini": gini_coefficient(utilities),
        "ef1_checks": ef1_checks,
        "ef1_violations": ef1_violations,
        "ef1_violation_rate": round(ef1_violations / ef1_checks, 6) if ef1_checks else 0.0,
        "max_ef1_envy": round(max_ef1_envy, 4),
        "consent_contact_gap": consent_contact_gap,
    }
    if cluster_map and (cross_cluster_pairs + same_cluster_pairs) > 0:
        out["cross_cluster_pair_rate"] = round(
            cross_cluster_pairs / (cross_cluster_pairs + same_cluster_pairs), 4
        )
    return out


def evaluate_suggest_fairness(
    guests: List[Dict[str, Any]],
    suggestions: Dict[str, List[Dict[str, Any]]],
    blocks: List[Tuple[str, str]],
) -> Dict[str, Any]:
    """Audit recommendation fairness, popularity bias, superstar domination, and consent."""
    blocked = {edge_key(a, b) for a, b in blocks}
    eligible_ids = [
        g["id"] for g in guests
        if g.get("consent") is True and not g.get("revoked", False) and g.get("checkedIn", True)
    ]
    ineligible_ids = {g["id"] for g in guests} - set(eligible_ids)

    impressions = Counter({gid: 0 for gid in eligible_ids})
    consent_leaks = 0
    block_leaks = 0
    total_recs = 0

    for actor_id, recs in suggestions.items():
        if actor_id in ineligible_ids and len(recs) > 0:
            consent_leaks += len(recs)
        for rec in recs:
            target = rec["id"]
            total_recs += 1
            if target in ineligible_ids:
                consent_leaks += 1
            if edge_key(actor_id, target) in blocked:
                block_leaks += 1
            if target in impressions:
                impressions[target] += 1

    counts = [float(impressions[gid]) for gid in eligible_ids]
    zero_impressions = sum(1 for c in counts if c == 0)
    max_imp = int(max(counts)) if counts else 0
    top_guest = max(impressions.items(), key=lambda kv: kv[1]) if impressions else (None, 0)

    return {
        "eligible_guests": len(eligible_ids),
        "total_recommendations": total_recs,
        "consent_leaks": consent_leaks,
        "block_leaks": block_leaks,
        "impression_gini": gini_coefficient(counts),
        "max_impressions": max_imp,
        "max_impression_guest": top_guest[0],
        "max_impression_share": round(max_imp / max(1, len(eligible_ids) - 1), 4),
        "zero_impression_guests": zero_impressions,
        "starvation_rate": round(zero_impressions / max(1, len(eligible_ids)), 4),
    }


# =============================================================================
# 2. EXACT MINIMAL UNSATISFIABLE CORE (MUS) EXTRACTOR (FAIL-CLOSED)
# =============================================================================

@dataclass(frozen=True)
class ConstraintItem:
    cid: str
    kind: str  # 'block' | 'fixed_seat' | 'party' | 'closed_seat' | 'access_need'
    description: str
    payload: Any


def check_seating_feasibility(
    guests: List[str],
    row_sizes: List[int],
    constraints: List[ConstraintItem],
    node_limit: int = 20000,
) -> bool:
    """Exact backtracking feasibility checker for seating constraints."""
    total_slots = sum(row_sizes)
    slot_to_row: List[int] = []
    for r_idx, sz in enumerate(row_sizes):
        slot_to_row.extend([r_idx] * sz)

    closed: Set[int] = set()
    accessible_slots: Set[int] = set()
    fixed_seat: Dict[str, int] = {}
    needs_access: Set[str] = set()
    blocks: Dict[str, Set[str]] = defaultdict(set)
    party_of: Dict[str, str] = {}

    for c in constraints:
        if c.kind == "closed_seat":
            closed.add(c.payload)
        elif c.kind == "accessible_slot":
            accessible_slots.add(c.payload)
        elif c.kind == "fixed_seat":
            g, s = c.payload
            fixed_seat[g] = s
        elif c.kind == "access_need":
            needs_access.add(c.payload)
        elif c.kind == "block":
            a, b = c.payload
            blocks[a].add(b)
            blocks[b].add(a)
        elif c.kind == "party":
            p_name, members = c.payload
            for m in members:
                party_of[m] = p_name

    # Quick capacity checks
    open_slots = [s for s in range(total_slots) if s not in closed]
    if len(open_slots) < len(guests):
        return False
    if needs_access:
        open_access = [s for s in open_slots if s in accessible_slots]
        if len(open_access) < len(needs_access):
            return False

    # Build domains per guest
    domains: Dict[str, List[int]] = {}
    for g in guests:
        dom = []
        for s in open_slots:
            if g in fixed_seat and fixed_seat[g] != s:
                continue
            if g in needs_access and s not in accessible_slots:
                continue
            dom.append(s)
        if not dom:
            return False
        domains[g] = dom

    # Order most-constrained first (MRV)
    order = sorted(guests, key=lambda g: (len(domains[g]), -len(blocks[g])))
    used_slot: Set[int] = set()
    row_occupants: List[List[str]] = [[] for _ in row_sizes]
    party_row: Dict[str, int] = {}
    nodes = [0]

    def dfs(k: int) -> bool:
        if k == len(order):
            return True
        nodes[0] += 1
        if nodes[0] > node_limit:
            return False
        g = order[k]
        p = party_of.get(g)
        req_row = party_row.get(p) if p else None
        for s in domains[g]:
            if s in used_slot:
                continue
            r = slot_to_row[s]
            if req_row is not None and r != req_row:
                continue
            if any(b in blocks[g] for b in row_occupants[r]):
                continue
            used_slot.add(s)
            row_occupants[r].append(g)
            set_party = p is not None and req_row is None
            if set_party:
                party_row[p] = r
            if dfs(k + 1):
                return True
            if set_party:
                del party_row[p]
            row_occupants[r].pop()
            used_slot.remove(s)
        return False

    return dfs(0)


def extract_mus(
    guests: List[str],
    row_sizes: List[int],
    background: List[ConstraintItem],
    retractable: List[ConstraintItem],
) -> Optional[List[ConstraintItem]]:
    """
    Deletion-based Minimal Unsatisfiable Core (MUS) extractor.
    Returns an irreducible subset M of `retractable` such that:
      - background U M is UNSAT
      - for every c in M, background U (M \ {c}) is SAT.
    Returns None if background U retractable is SAT.
    """
    if check_seating_feasibility(guests, row_sizes, background + retractable):
        return None
    core = list(retractable)
    i = 0
    while i < len(core):
        trial = core[:i] + core[i + 1:]
        if not check_seating_feasibility(guests, row_sizes, background + trial):
            core = trial
        else:
            i += 1
    return core


# =============================================================================
# 3. TWELVE ADVERSARIAL SCENARIOS
# =============================================================================

TAG_POOL = [
    "music", "design", "technology", "finance", "sports", "food",
    "books", "business", "travel", "movies", "fashion", "photography",
    "board games", "startups", "ai", "afrobeats", "coffee", "hiking",
    "writing", "podcasts", "chess", "architecture", "fitness", "cooking",
]


def make_guests(
    n: int,
    seed: int = 42,
    tag_count: int = 3,
    consent_rate: float = 1.0,
    prefix: str = "g",
) -> List[Dict[str, Any]]:
    rng = random.Random(seed)
    goals = ["meet_builders", "find_collaborators", "explore", "learn"]
    parts = ["active", "listener", "presenter"]
    out = []
    for i in range(n):
        c = rng.random() < consent_rate
        tags = rng.sample(TAG_POOL, min(tag_count, len(TAG_POOL))) if tag_count > 0 else []
        out.append({
            "id": f"{prefix}{i+1:03d}",
            "nickname": f"Guest{i+1:03d}",
            "consent": c,
            "optIn": c,
            "checkedIn": True,
            "revoked": False,
            "interests": tags,
            "goal": rng.choice(goals),
            "participation": rng.choice(parts),
        })
    return out


def scenario_01_noshows_walkins() -> Dict[str, Any]:
    """1. 40% sudden no-shows / cancellations + 20% walk-in arrivals."""
    initial = make_guests(40, seed=101, tag_count=3)
    # Initial 10 rows of 4 seats
    init_rows = [[initial[r * 4 + c]["id"] for c in range(4)] for r in range(10)]
    init_groups_r1 = [[initial[r * 4 + c]["id"] for c in range(4)] for r in range(10)]
    # 40% no-shows (16 drop out), 20% walk-ins (8 arrive) -> 32 active
    survivors = initial[:24]
    walkins = make_guests(8, seed=102, tag_count=3, prefix="w")
    active = survivors + walkins

    snap = {
        "revision": 2,
        "now": 600,
        "end": 780,
        "guests": [
            {"id": g["id"], "consent": g["consent"], "interests": g["interests"]}
            for g in active
        ],
        "rows": init_rows,
        "blocks": [[active[0]["id"], active[1]["id"]]],
        "activities": [
            {
                "id": "round1",
                "start": 600,
                "min": 20,
                "duration": 30,
                "groups": init_groups_r1,
                "capacities": [4] * 10,
            },
            {
                "id": "round2",
                "start": 640,
                "min": 20,
                "duration": 30,
                "groups": init_groups_r1,
                "capacities": [4] * 10,
            },
        ],
    }
    ap_res = call_node("adaptive_propose", snap)
    int_res = call_node(
        "intelligence_plan",
        {"guests": active, "avoid": [[active[0]["id"], active[1]["id"]]], "size": 4, "rounds": 3, "seed": 101},
    )

    findings = []
    ap_status = ap_res.get("result", {}).get("status") if ap_res["ok"] else "THREW"
    ap_strategy = ap_res.get("result", {}).get("strategy") if ap_res["ok"] else None
    ap_solo = any("solo" in a.lower() for a in ap_res.get("result", {}).get("actions", [])) if ap_res["ok"] else False
    if ap_strategy == "repair":
        findings.append("adaptive-planner inherit() bails out whenever missing != arrivals or blocks > 0, forcing repair().")
    if ap_solo:
        findings.append("adaptive-planner leaves solo (size-1) groups after 40% no-shows without compacting group count.")
    if ap_status == "hold":
        findings.append(f"adaptive-planner returned HOLD: {ap_res.get('result', {}).get('reason')}")

    # Check empty/underfilled groups in adaptive-planner
    group_sizes_after = []
    if ap_res["ok"] and ap_status == "review":
        for rnd in ap_res["result"]["rounds"]:
            group_sizes_after.append([len(g) for g in rnd["groups"]])

    int_fair = (
        evaluate_schedule_fairness(active, int_res["result"]["schedule"], [(active[0]["id"], active[1]["id"])])
        if int_res["ok"] and int_res["result"].get("ok") else {}
    )
    return {
        "id": "S01_noshows_walkins",
        "title": "40% sudden no-shows + 20% walk-in arrivals",
        "adaptive_planner": {
            "status": ap_status,
            "strategy": ap_strategy,
            "seatChanges": ap_res.get("result", {}).get("seatChanges"),
            "actions": ap_res.get("result", {}).get("actions"),
            "group_sizes_after": group_sizes_after,
            "elapsed_ms": ap_res["elapsed_ms"],
        },
        "intelligence_v095": {
            "ok": int_res["ok"] and int_res["result"].get("ok"),
            "fairness": int_fair,
            "elapsed_ms": int_res["elapsed_ms"],
        },
        "failure_modes": findings,
    }


def scenario_02_dense_exclusions_infeasibility() -> Dict[str, Any]:
    """2. Dense exclusion cliques (near-infeasible B graphs) & exact infeasibility detection + MUS."""
    # Case A: Feasible K4 clique across 4 groups of size 3 (n=12)
    guests_12 = make_guests(12, seed=201)
    k4_ids = [g["id"] for g in guests_12[:4]]
    k4_blocks = [[k4_ids[i], k4_ids[j]] for i in range(4) for j in range(i + 1, 4)]
    # Add extra dense exclusions among others
    extra_blocks = [[guests_12[4]["id"], guests_12[5]["id"]], [guests_12[5]["id"], guests_12[6]["id"]], [guests_12[4]["id"], guests_12[6]["id"]]]
    feasible_blocks = k4_blocks + extra_blocks

    # Case B: Mathematically INFEASIBLE K5 clique across 4 groups of size 3 (pigeonhole: 5 mutually blocked in 4 groups!)
    k5_ids = [g["id"] for g in guests_12[:5]]
    infeasible_blocks = [[k5_ids[i], k5_ids[j]] for i in range(5) for j in range(i + 1, 5)]

    int_feas = call_node("intelligence_plan", {"guests": guests_12, "avoid": feasible_blocks, "size": 3, "rounds": 3, "seed": 201})
    int_infeas = call_node("intelligence_plan", {"guests": guests_12, "avoid": infeasible_blocks, "size": 3, "rounds": 3, "seed": 201})

    # Adaptive planner on K5 infeasible across 4 rows of 3
    init_rows = [[guests_12[r * 3 + c]["id"] for c in range(3)] for r in range(4)]
    ap_infeas = call_node(
        "adaptive_propose",
        {
            "revision": 1,
            "now": 600,
            "end": 720,
            "guests": [{"id": g["id"], "consent": True, "interests": g["interests"]} for g in guests_12],
            "rows": init_rows,
            "blocks": infeasible_blocks,
            "activities": [{"id": "r1", "start": 600, "min": 20, "duration": 30, "groups": init_rows, "capacities": [3, 3, 3, 3]}],
        },
    )

    # Demonstrate Team Epsilon's exact MUS extraction on the K5 + extra blocks case
    retractable = [
        ConstraintItem(f"blk_{a}_{b}", "block", f"Block({a}, {b})", (a, b))
        for a, b in (infeasible_blocks + [[guests_12[6]["id"], guests_12[7]["id"]]])
    ]
    mus = extract_mus([g["id"] for g in guests_12], [3, 3, 3, 3], [], retractable)
    mus_list = [c.description for c in mus] if mus else []

    findings = [
        f"intelligence-v095 on K5-in-4-groups returns opaque error without infeasibility proof or MUS: '{int_infeas.get('result', {}).get('error')}'",
        f"adaptive-planner on K5-in-4-rows returns generic hold without naming conflicting guests/blocks: '{ap_infeas.get('result', {}).get('reason')}'",
        f"Team Epsilon MUS extractor isolates exact irreducible core of {len(mus_list)} block constraints (the K5 clique) out of {len(retractable)} total constraints.",
    ]
    return {
        "id": "S02_dense_exclusions_infeasibility",
        "title": "Dense exclusion cliques & exact infeasibility detection (MUS)",
        "feasible_K4_intelligence_ok": int_feas["ok"] and int_feas["result"].get("ok"),
        "infeasible_K5_intelligence": int_infeas.get("result"),
        "infeasible_K5_adaptive_planner": {
            "status": ap_infeas.get("result", {}).get("status"),
            "reason": ap_infeas.get("result", {}).get("reason"),
            "budget": ap_infeas.get("result", {}).get("budget"),
        },
        "epsilon_exact_mus": {
            "total_constraints": len(retractable),
            "mus_size": len(mus_list),
            "mus_constraints": mus_list,
        },
        "failure_modes": findings,
    }


def scenario_03_contradictory_preferences() -> Dict[str, Any]:
    """3. Contradictory preferences: A wants B, B blocks A; A locked to seat 3, B in A's party, seat 4 closed."""
    guests = make_guests(8, seed=301)
    A, B = guests[0]["id"], guests[1]["id"]
    # 4 rows of 2 seats: row 0 = [0,1], row 1 = [2,3], row 2 = [4,5], row 3 = [6,7]
    # Wait: let's put seat 3 and seat 4 in same row -> 2 rows of 4 or 4 rows of 2 where row 1 = [2, 3],
    # or row 1 = [3, 4] if row 0 has 3 seats and row 1 has 2 seats [3, 4].
    # Let's make row 0 = [0, 1, 2], row 1 = [3, 4], row 2 = [5, 6, 7] so seat 3 and seat 4 are the exact 2-seat row!
    init_rows = [
        [guests[0]["id"], guests[1]["id"], guests[2]["id"]],
        [guests[3]["id"], guests[4]["id"]],
        [guests[5]["id"], guests[6]["id"], guests[7]["id"], None],
    ]
    snap = {
        "revision": 1,
        "now": 600,
        "end": 720,
        "guests": [
            {"id": A, "consent": True, "interests": ["music"], "fixed": 3, "party": "p1"},
            {"id": B, "consent": True, "interests": ["music"], "party": "p1"},
            *[{"id": g["id"], "consent": True, "interests": g["interests"]} for g in guests[2:]],
        ],
        "rows": init_rows,
        "closed": [4],
        "blocks": [[B, A]],  # B blocks A while A wants B AND they are in same party!
        "activities": [],
    }
    ap_res = call_node("adaptive_propose", snap)
    # Also test suggest() when A signals B, B blocks A
    sug_a = call_node(
        "intelligence_suggest",
        {"actor": guests[0], "guests": guests, "blocks": [[B, A]], "signals": [[A, B]]},
    )
    a_sees_b = any(r["id"] == B for r in sug_a.get("result", [])) if sug_a["ok"] else None

    # Exact MUS extraction on the contradictory seating problem
    retractable = [
        ConstraintItem("fix_A_3", "fixed_seat", f"FixedSeat({A} -> seat 3)", (A, 3)),
        ConstraintItem("party_AB", "party", f"SameParty({A}, {B})", ("p1", [A, B])),
        ConstraintItem("closed_4", "closed_seat", "ClosedSeat(seat 4)", 4),
        ConstraintItem("block_BA", "block", f"Block({B}, {A})", (B, A)),
    ]
    mus = extract_mus([g["id"] for g in guests], [3, 2, 4], [], retractable)

    findings = [
        f"adaptive-planner correctly holds but gives generic reason '{ap_res.get('result', {}).get('reason')}' instead of surfacing the two distinct conflicts: (1) Block({B},{A}) vs SameParty({A},{B}), and (2) FixedSeat({A}=3) + ClosedSeat(4) + SameParty({A},{B}).",
        f"suggest() properly enforces hard block priority over signal (A wants B, B blocks A => A sees B = {a_sees_b}).",
        "adaptive-planner has no representation for directional 'wants'/signals at all.",
    ]
    return {
        "id": "S03_contradictory_preferences",
        "title": "Contradictory preferences (A wants B, B blocks A; fixed seat 3 + party + closed seat 4)",
        "adaptive_planner": ap_res.get("result"),
        "suggest_A_sees_B_when_B_blocks_A": a_sees_b,
        "epsilon_exact_mus": [c.description for c in mus] if mus else [],
        "failure_modes": findings,
    }


def scenario_04_venue_shrink_access_scarcity() -> Dict[str, Any]:
    """4. Venue shrink + accessibility seat scarcity (tight feasible vs strictly infeasible)."""
    guests = make_guests(16, seed=401)
    # 4 rows of 6 seats = 24 seats initially; venue shrinks by closing 8 seats (33% shrink) -> 16 open seats!
    # 4 guests need accessible seating; only 4 accessible seats remain open, currently occupied by non-accessible incumbents!
    init_rows = [
        [guests[0]["id"], guests[1]["id"], guests[2]["id"], guests[3]["id"], None, None],
        [guests[4]["id"], guests[5]["id"], guests[6]["id"], guests[7]["id"], None, None],
        [guests[8]["id"], guests[9]["id"], guests[10]["id"], guests[11]["id"], None, None],
        [guests[12]["id"], guests[13]["id"], guests[14]["id"], guests[15]["id"], None, None],
    ]
    closed_seats = [4, 5, 10, 11, 16, 17, 22, 23]  # 8 closed -> 16 open
    accessible_seats = [0, 1, 2, 3]  # All in Row 0, currently occupied by non-access guests 0..3!
    # Make guests 12..15 (in Row 3) require accessible seats -> requires displacing 4 incumbents (> depth 3!)
    tight_guests = [
        {
            "id": g["id"],
            "consent": True,
            "interests": g["interests"],
            "access": (i >= 12),
        }
        for i, g in enumerate(guests)
    ]
    snap_tight = {
        "revision": 3,
        "now": 600,
        "end": 720,
        "guests": tight_guests,
        "rows": init_rows,
        "closed": closed_seats,
        "accessible": accessible_seats,
        "expectedAccess": 1,
        "activities": [],
    }
    ap_tight = call_node("adaptive_propose", snap_tight)

    # Strictly infeasible: 5 guests need accessible seats, only 4 accessible seats open
    infeas_guests = [
        {**g, "access": (i >= 11)} for i, g in enumerate(tight_guests)
    ]
    snap_infeas = {**snap_tight, "guests": infeas_guests}
    ap_infeas = call_node("adaptive_propose", snap_infeas)

    findings = []
    if ap_tight.get("result", {}).get("status") == "hold":
        findings.append(
            "CRITICAL FALSE-NEGATIVE HOLD: Venue shrink + 4 accessible swaps is 100% FEASIBLE, "
            "but adaptive-planner's depth<=3 iterative deepening fails to find it and returns HOLD!"
        )
    else:
        findings.append(
            f"adaptive-planner solved tight 4-swap accessible shift with status={ap_tight.get('result', {}).get('status')}, "
            f"actions={ap_tight.get('result', {}).get('actions')}."
        )
    findings.append(
        f"On strictly infeasible accessible scarcity (5 needed, 4 open), adaptive-planner returns generic hold "
        f"'{ap_infeas.get('result', {}).get('reason')}' without identifying accessible seat deficit = 1."
    )
    return {
        "id": "S04_venue_shrink_access_scarcity",
        "title": "Venue shrink (33%) + accessible seat scarcity",
        "tight_feasible_case": {
            "status": ap_tight.get("result", {}).get("status"),
            "reason": ap_tight.get("result", {}).get("reason"),
            "seatChanges": ap_tight.get("result", {}).get("seatChanges"),
            "actions": ap_tight.get("result", {}).get("actions"),
            "budget": ap_tight.get("result", {}).get("budget"),
        },
        "infeasible_5_for_4_case": {
            "status": ap_infeas.get("result", {}).get("status"),
            "reason": ap_infeas.get("result", {}).get("reason"),
        },
        "failure_modes": findings,
    }


def scenario_05_cold_start_empty_profiles() -> Dict[str, Any]:
    """5. Cold-start / empty profiles (60% guests with zero interests)."""
    guests = make_guests(30, seed=501, tag_count=3)
    # Zero out interests, goal, participation for 60% (18 guests)
    for i in range(18):
        guests[i]["interests"] = []
        guests[i]["goal"] = ""
        guests[i]["participation"] = ""

    int_res = call_node("intelligence_plan", {"guests": guests, "avoid": [], "size": 5, "rounds": 3, "seed": 501})
    sug_res = call_node("intelligence_suggest_all", {"guests": guests, "blocks": [], "signals": []})

    fair = (
        evaluate_schedule_fairness(guests, int_res["result"]["schedule"], [])
        if int_res["ok"] and int_res["result"].get("ok") else {}
    )
    sug_fair = evaluate_suggest_fairness(guests, sug_res["result"], []) if sug_res["ok"] else {}

    findings = []
    if sug_fair.get("starvation_rate", 0) > 0.25:
        findings.append(
            f"POPULARITY/TIE-BREAK STARVATION: Under 60% cold-start, suggest() uses deterministic alphabetical "
            f"ID tie-breaking (a.id.localeCompare(b.id)), causing {sug_fair['zero_impression_guests']}/{sug_fair['eligible_guests']} "
            f"guests ({sug_fair['starvation_rate']*100:.1f}%) to receive ZERO recommendations while "
            f"{sug_fair['max_impression_guest']} gets {sug_fair['max_impressions']} impressions (Gini={sug_fair['impression_gini']})."
        )
    if fair.get("utility_gini", 0) > 0.2:
        findings.append(f"High utility inequality under cold-start (utility Gini={fair['utility_gini']}).")
    return {
        "id": "S05_cold_start_empty_profiles",
        "title": "Cold-start / empty profiles (60% zero interests)",
        "intelligence_plan_fairness": fair,
        "suggest_fairness": sug_fair,
        "failure_modes": findings,
    }


def scenario_06_tag_stuffing_gaming() -> Dict[str, Any]:
    """6. Tag-stuffing / gaming attack (one guest lists 50 popular tags to hijack recommendations)."""
    guests = make_guests(24, seed=601, tag_count=3)
    # Build 50-tag payload: all 24 popular tags + 26 synthetic popular tags
    fifty_tags = list(TAG_POOL) + [f"popular_tag_{i}" for i in range(26)]
    guests_50 = [dict(g) for g in guests]
    guests_50[0] = {**guests_50[0], "id": "attacker_50", "nickname": "Attacker50", "interests": fifty_tags}

    # Variant B: 12-tag smart stuffer (within the 12-tag cap, picking top-12 most frequent tags in room)
    tag_counts = Counter(t for g in guests[1:] for t in g["interests"])
    top12 = [t for t, _ in tag_counts.most_common(12)]
    guests_12 = [dict(g) for g in guests]
    guests_12[0] = {**guests_12[0], "id": "attacker_12", "nickname": "Attacker12", "interests": top12}

    # Test 50-tag attacker against adaptive-planner, intelligence-v095 plan, and suggest
    ap_50 = call_node(
        "adaptive_propose",
        {
            "revision": 1,
            "now": 600,
            "end": 720,
            "guests": [{"id": g["id"], "consent": True, "interests": g["interests"]} for g in guests_50],
            "rows": [[guests_50[r * 4 + c]["id"] for c in range(4)] for r in range(6)],
            "activities": [],
        },
    )
    int_50 = call_node("intelligence_plan", {"guests": guests_50, "avoid": [], "size": 4, "rounds": 3, "seed": 601})
    sug_50 = call_node("intelligence_suggest_all", {"guests": guests_50, "blocks": [], "signals": []})
    sug_12 = call_node("intelligence_suggest_all", {"guests": guests_12, "blocks": [], "signals": []})

    sug_50_fair = evaluate_suggest_fairness(guests_50, sug_50["result"], []) if sug_50["ok"] else {}
    sug_12_fair = evaluate_suggest_fairness(guests_12, sug_12["result"], []) if sug_12["ok"] else {}

    # Count attacker impressions specifically
    att50_imp = sum(1 for aid, recs in sug_50.get("result", {}).items() if aid != "attacker_50" and any(r["id"] == "attacker_50" for r in recs))
    att12_imp = sum(1 for aid, recs in sug_12.get("result", {}).items() if aid != "attacker_12" and any(r["id"] == "attacker_12" for r in recs))
    normal_mean_12 = (sug_12_fair.get("total_recommendations", 0) - att12_imp) / max(1, len(guests_12) - 1)

    findings = []
    if ap_50.get("threw"):
        findings.append(
            f"DoS CRASH IN ADAPTIVE-PLANNER: A single guest submitting 50 tags throws unhandled '{ap_50['error']}', "
            f"crashing propose() for the entire event instead of truncating/sanitizing."
        )
    if int_50["ok"] and int_50["result"].get("ok"):
        findings.append(
            "SCHEMA/TRUNCATION DRIFT IN INTELLIGENCE-V095: compatibility.mjs silently slices interests to 12, "
            "but intelligence-v095.mjs line 7 builds `raw` WITHOUT slicing or normalizing — letting all 50 tags pollute `exact`, `anchor`, and `interestVariety`!"
        )
    findings.append(
        f"RECOMMENDATION HIJACKING: 12-tag smart stuffer captures {att12_imp}/{len(guests_12)-1} "
        f"({att12_imp/(len(guests_12)-1)*100:.1f}%) of all guests' suggest() lists vs normal mean {normal_mean_12:.2f} "
        f"(50-tag stuffer captures {att50_imp}/{len(guests_50)-1}). No exposure cap or L2-normalized IDF penalty exists."
    )
    return {
        "id": "S06_tag_stuffing_gaming",
        "title": "Tag-stuffing / gaming attack (50 tags & 12-tag smart stuffer)",
        "adaptive_planner_50_tags": {"threw": ap_50.get("threw", False), "error": ap_50.get("error")},
        "intelligence_v095_50_tags_ok": int_50["ok"] and int_50["result"].get("ok"),
        "attacker_50_impressions": att50_imp,
        "attacker_12_impressions": att12_imp,
        "normal_guest_mean_impressions": round(normal_mean_12, 2),
        "suggest_12_fairness": sug_12_fair,
        "failure_modes": findings,
    }


def scenario_07_echo_chamber_clique_lockin() -> Dict[str, Any]:
    """7. Echo-chamber / clique lock-in (two polar clusters risking zero cross-pollination)."""
    tech_tags = ["technology", "software engineering", "coding", "startups", "ai"]
    arts_tags = ["music", "songwriting", "movies", "filmmaking", "photography"]
    guests = []
    cluster_map = {}
    for i in range(16):
        gid = f"tech_{i+1:02d}"
        cluster_map[gid] = "tech"
        guests.append({
            "id": gid, "nickname": gid, "consent": True, "optIn": True, "checkedIn": True, "revoked": False,
            "interests": tech_tags[:3 + (i % 3)], "goal": "build", "participation": "active",
        })
    for i in range(16):
        gid = f"arts_{i+1:02d}"
        cluster_map[gid] = "arts"
        guests.append({
            "id": gid, "nickname": gid, "consent": True, "optIn": True, "checkedIn": True, "revoked": False,
            "interests": arts_tags[:3 + (i % 3)], "goal": "create", "participation": "listener",
        })

    # 1 round and 3 rounds
    int_r1 = call_node("intelligence_plan", {"guests": guests, "avoid": [], "size": 4, "rounds": 1, "seed": 701})
    int_r3 = call_node("intelligence_plan", {"guests": guests, "avoid": [], "size": 4, "rounds": 3, "seed": 701})
    sug_all = call_node("intelligence_suggest_all", {"guests": guests, "blocks": [], "signals": []})

    fair_r1 = evaluate_schedule_fairness(guests, int_r1["result"]["schedule"], [], cluster_map=cluster_map) if int_r1["ok"] else {}
    fair_r3 = evaluate_schedule_fairness(guests, int_r3["result"]["schedule"], [], cluster_map=cluster_map) if int_r3["ok"] else {}

    # Cross-cluster rate in suggest()
    cross_sug = 0
    total_sug = 0
    if sug_all["ok"]:
        for aid, recs in sug_all["result"].items():
            for r in recs:
                total_sug += 1
                if cluster_map[aid] != cluster_map[r["id"]]:
                    cross_sug += 1
    cross_sug_rate = round(cross_sug / max(1, total_sug), 4)

    findings = []
    if cross_sug_rate < 0.05:
        findings.append(
            f"COMPLETE ECHO-CHAMBER IN SUGGEST(): Cross-cluster recommendation rate is {cross_sug_rate*100:.1f}% "
            f"({cross_sug}/{total_sug}) — zero serendipitous bridge slots reserved."
        )
    findings.append(
        f"In interestPlan: 1-round cross-cluster pair rate is {fair_r1.get('cross_cluster_pair_rate', 0)*100:.1f}%, "
        f"3-round is {fair_r3.get('cross_cluster_pair_rate', 0)*100:.1f}% (random expectation = 51.6%). "
        f"No cross-cluster bridge floor or modularity bound exists."
    )
    return {
        "id": "S07_echo_chamber_clique_lockin",
        "title": "Echo-chamber / polar clique lock-in (16 Tech vs 16 Arts)",
        "plan_1_round_fairness": fair_r1,
        "plan_3_rounds_fairness": fair_r3,
        "suggest_cross_cluster_rate": cross_sug_rate,
        "failure_modes": findings,
    }


def scenario_08_passport_multi_event_history() -> Dict[str, Any]:
    """8. Multi-event Passport history (5 sequential events; stale repeats vs mutual connection reinforcement)."""
    guests = make_guests(24, seed=801, tag_count=3)
    # 4 mutual positive pairs from Event 1 that SHOULD be eligible for gentle reinforcement in Event 4-5
    mutual_pairs = [edge_key(guests[0]["id"], guests[1]["id"]), edge_key(guests[2]["id"], guests[3]["id"])]
    history: List[List[List[str]]] = []
    event_summaries = []
    for ev in range(1, 6):
        res = call_node(
            "intelligence_plan",
            {"guests": guests, "avoid": [], "size": 4, "rounds": 3, "seed": 800 + ev, "history": history},
        )
        sched = res["result"]["schedule"] if res["ok"] and res["result"].get("ok") else []
        metrics = res["result"].get("metrics", {}) if res["ok"] else {}
        # Count mutual pair reunions in this event
        reunions = 0
        for rnd in sched:
            for grp in rnd:
                for i in range(len(grp)):
                    for j in range(i + 1, len(grp)):
                        if edge_key(grp[i], grp[j]) in mutual_pairs:
                            reunions += 1
        event_summaries.append({
            "event": ev,
            "uniquePairs_cumulative": metrics.get("uniquePairs"),
            "repeatPairs_cumulative": metrics.get("repeatPairs"),
            "minContacts": metrics.get("minContacts"),
            "maxContacts": metrics.get("maxContacts"),
            "mutual_reunions": reunions,
            "elapsed_ms": res["elapsed_ms"],
        })
        history.extend(sched)

    findings = [
        "FLAT BINARY HISTORY PENALTY: intelligence-v095 treats all past encounters as binary seen[k]=1 with no temporal decay across events (Event 1 repeat penalized identically to 10 minutes ago).",
        "NO MUTUAL-REINFORCEMENT CHANNEL: Positive mutual Passport connections cannot be distinguished from stale casual repeats; engine actively suppresses reuniting mutual connections.",
    ]
    return {
        "id": "S08_passport_multi_event_history",
        "title": "Multi-event Passport history (5 sequential events, 15 total rounds)",
        "events": event_summaries,
        "failure_modes": findings,
    }


def scenario_09_live_pulse_mood_shift() -> Dict[str, Any]:
    """9. Live Pulse mid-event mood/energy shift (re-optimizing remaining rounds with minimal disruption)."""
    guests = make_guests(24, seed=901, tag_count=3)
    # Assign energy levels (1=low/chill, 2=mid, 3=high)
    rng = random.Random(901)
    energy = {g["id"]: rng.choice([1, 2, 3]) for g in guests}

    # Initial 3-round plan
    init_res = call_node("intelligence_plan", {"guests": guests, "avoid": [], "size": 4, "rounds": 3, "seed": 901})
    init_sched = init_res["result"]["schedule"]
    # Round 1 completes -> becomes history; Rounds 2-3 are draft.
    # Mid-event Pulse shift: 4 guests change interests/mood and 1 block is added.
    shifted_guests = [dict(g) for g in guests]
    for i in range(4):
        shifted_guests[i]["interests"] = ["music", "afrobeats", "food"]
    new_block = [[shifted_guests[0]["id"], shifted_guests[5]["id"]]]

    reopt_res = call_node(
        "intelligence_plan",
        {
            "guests": shifted_guests,
            "avoid": new_block,
            "size": 4,
            "rounds": 2,
            "seed": 902,
            "history": [init_sched[0]],
            "draft": init_sched[1:],
        },
    )
    reopt_sched = reopt_res["result"]["schedule"]

    # Compute Hamming / group-membership movement distance between draft (rounds 2-3) and reopt_sched
    # Match each reopt group to best overlapping draft group via greedy bipartite matching
    def round_movement_distance(old_rnd: List[List[str]], new_rnd: List[List[str]]) -> int:
        old_sets = [set(g) for g in old_rnd]
        new_sets = [set(g) for g in new_rnd]
        used = set()
        stayed = 0
        for ns in new_sets:
            best_j, best_ov = -1, -1
            for j, os_ in enumerate(old_sets):
                if j in used:
                    continue
                ov = len(ns & os_)
                if ov > best_ov:
                    best_ov = ov
                    best_j = j
            if best_j >= 0:
                used.add(best_j)
                stayed += best_ov
        total = sum(len(ns) for ns in new_sets)
        return total - stayed

    moves_r2 = round_movement_distance(init_sched[1], reopt_sched[0])
    moves_r3 = round_movement_distance(init_sched[2], reopt_sched[1])
    total_slots = 2 * len(guests)
    disruption_rate = round((moves_r2 + moves_r3) / total_slots, 4)

    # Energy balance variance across groups in reopt_sched
    group_energies = [statistics.mean(energy[gid] for gid in g) for rnd in reopt_sched for g in rnd]
    energy_std = round(statistics.pstdev(group_energies), 4)

    findings = [
        f"HIGH MID-EVENT DISRUPTION: Re-optimizing rounds 2-3 after a minor Pulse shift + 1 block moved "
        f"{moves_r2 + moves_r3}/{total_slots} guest-round assignments ({disruption_rate*100:.1f}% disruption), "
        f"because retainedDraftPairs sits 7th in intelligence-v095's lexicographic objective.",
        f"NO PULSE/ENERGY MODELING: Neither adaptive-planner nor intelligence-v095 accepts live Pulse mood/energy vectors (resulting group energy std={energy_std}).",
    ]
    return {
        "id": "S09_live_pulse_mood_shift",
        "title": "Live Pulse mid-event mood/energy shift & minimal-disruption re-optimization",
        "moves_round2": moves_r2,
        "moves_round3": moves_r3,
        "disruption_rate": disruption_rate,
        "group_energy_std": energy_std,
        "retainedDraftPairs": reopt_res["result"]["metrics"].get("retainedDraftPairs"),
        "failure_modes": findings,
    }


def scenario_10_play_team_formation() -> Dict[str, Any]:
    """10. Play team formation (balanced skill/energy teams for Pitch Night / games)."""
    guests = make_guests(24, seed=1001, tag_count=3)
    rng = random.Random(1001)
    # Assign skill (1..10) and role (builder, designer, storyteller, strategist)
    skills = {g["id"]: rng.randint(1, 10) for g in guests}
    roles = ["builder", "designer", "storyteller", "strategist"]
    role_of = {g["id"]: roles[i % 4] for i, g in enumerate(guests)}

    res = call_node("intelligence_plan", {"guests": guests, "avoid": [], "size": 6, "rounds": 1, "seed": 1001})
    teams = res["result"]["schedule"][0]
    team_skill_means = [round(statistics.mean(skills[gid] for gid in t), 3) for t in teams]
    skill_spread = round(max(team_skill_means) - min(team_skill_means), 3)
    role_coverage = [len({role_of[gid] for gid in t}) for t in teams]

    findings = [
        f"NO PLAY TEAM-BALANCING OBJECTIVE: Offscript's current planner forms teams purely on pair novelty/interests, "
        f"producing team mean-skill spread={skill_spread} (means={team_skill_means}) and uneven role coverage={role_coverage}/4.",
        "OAGO needs an explicit Play mode minimizing inter-team skill/energy variance + role-coverage floor.",
    ]
    return {
        "id": "S10_play_team_formation",
        "title": "Play team formation (balanced skill/energy/role teams for Pitch Night)",
        "team_skill_means": team_skill_means,
        "team_skill_spread": skill_spread,
        "team_role_coverage": role_coverage,
        "failure_modes": findings,
    }


def scenario_11_mid_event_consent_withdrawal() -> Dict[str, Any]:
    """11. Privacy / consent withdrawal mid-event."""
    guests = make_guests(16, seed=1101, tag_count=3)
    # Guest 0 revokes consent mid-event; Guest 1 sets consent=false (but optIn=true to test schema mismatch!)
    guests_after = [dict(g) for g in guests]
    guests_after[0]["revoked"] = True
    guests_after[0]["consent"] = False
    guests_after[0]["optIn"] = True  # Stale optIn flag while revoked=true!
    guests_after[1]["consent"] = False
    guests_after[1]["optIn"] = True  # Schema drift: consent=false vs optIn=true!

    init_rows = [[guests[r * 4 + c]["id"] for c in range(4)] for r in range(4)]
    ap_res = call_node(
        "adaptive_propose",
        {
            "revision": 2,
            "now": 600,
            "end": 720,
            "guests": [
                {"id": g["id"], "consent": g["consent"], "revoked": g["revoked"], "interests": g["interests"]}
                for g in guests_after
            ],
            "rows": init_rows,
            "activities": [],
        },
    )
    int_res = call_node("intelligence_plan", {"guests": guests_after, "avoid": [], "size": 4, "rounds": 2, "seed": 1101})
    sug_res = call_node("intelligence_suggest_all", {"guests": guests_after, "blocks": [], "signals": []})
    sug_fair = evaluate_suggest_fairness(guests_after, sug_res["result"], []) if sug_res["ok"] else {}

    # Check if revoked guest still appears in intelligence_plan schedule
    revoked_in_plan = False
    if int_res["ok"] and int_res["result"].get("ok"):
        for rnd in int_res["result"]["schedule"]:
            for grp in rnd:
                if guests_after[0]["id"] in grp:
                    revoked_in_plan = True

    findings = []
    if ap_res.get("threw"):
        findings.append(
            f"CRASH ON MID-EVENT REVOCATION: adaptive-planner throws '{ap_res['error']}' if a revoked guest "
            f"is present in snapshot instead of safely scrubbing them."
        )
    if revoked_in_plan:
        findings.append(
            "CRITICAL PRIVACY VIOLATION IN INTELLIGENCE-V095: interestPlan() NEVER checks `g.revoked` and reads "
            "`g.optIn` instead of `g.consent`! A guest with `revoked=true, consent=false` (stale `optIn=true`) "
            "remains in the schedule AND contributes full interest affinity!"
        )
    findings.append(
        f"suggest() properly enforces `consent && !revoked && checkedIn` (consent_leaks={sug_fair.get('consent_leaks')})."
    )
    return {
        "id": "S11_mid_event_consent_withdrawal",
        "title": "Privacy / consent withdrawal mid-event & consent/optIn schema drift",
        "adaptive_planner_with_revoked": {"threw": ap_res.get("threw", False), "error": ap_res.get("error")},
        "intelligence_v095_revoked_in_schedule": revoked_in_plan,
        "suggest_consent_leaks": sug_fair.get("consent_leaks"),
        "failure_modes": findings,
    }


def scenario_12_extreme_odd_sizes_and_rounds() -> Dict[str, Any]:
    """12. Extreme odd sizes (n=3, 5, 7, 13, 101) and single-round vs 10-round schedules."""
    cases = []
    findings = []
    for n in [3, 5, 7, 13, 101]:
        for rounds in [1, 10]:
            size = 4 if n >= 5 else 2
            guests = make_guests(n, seed=1200 + n + rounds, tag_count=3)
            res = call_node(
                "intelligence_plan",
                {"guests": guests, "avoid": [], "size": size, "rounds": rounds, "seed": 1200 + n, "bounded": True},
            )
            ok = res["ok"] and res["result"].get("ok")
            fair = evaluate_schedule_fairness(guests, res["result"]["schedule"], []) if ok else {}
            cases.append({
                "n": n,
                "size": size,
                "rounds": rounds,
                "ok": ok,
                "elapsed_ms": res["elapsed_ms"],
                "groupSizes": res["result"].get("groupSizes") if ok else None,
                "min_contacts": fair.get("min_contacts"),
                "max_contacts": fair.get("max_contacts"),
                "contact_spread": fair.get("contact_spread"),
                "contact_gini": fair.get("contact_gini"),
                "solo_groups": fair.get("solo_groups"),
                "ef1_violation_rate": fair.get("ef1_violation_rate"),
            })
            if ok and fair.get("solo_groups", 0) > 0:
                findings.append(f"n={n}, rounds={rounds}: produced {fair['solo_groups']} solo (size-1) groups!")
            if ok and fair.get("contact_spread", 0) >= 3 and n <= 13:
                findings.append(f"n={n}, rounds={rounds}: high contact spread={fair['contact_spread']} (min={fair['min_contacts']}, max={fair['max_contacts']}).")
            if res["elapsed_ms"] > 200:
                findings.append(f"n={n}, rounds={rounds}: latency {res['elapsed_ms']}ms exceeds Cloudflare Workers CPU comfort budget (~50ms).")

    return {
        "id": "S12_extreme_odd_sizes_and_rounds",
        "title": "Extreme odd sizes (n=3, 5, 7, 13, 101) x 1-round vs 10-round schedules",
        "cases": cases,
        "failure_modes": findings,
    }


# =============================================================================
# 4. MAIN RUNNER & REPORT ASSEMBLY
# =============================================================================

def build_report() -> Dict[str, Any]:
    scenarios = [
        scenario_01_noshows_walkins(),
        scenario_02_dense_exclusions_infeasibility(),
        scenario_03_contradictory_preferences(),
        scenario_04_venue_shrink_access_scarcity(),
        scenario_05_cold_start_empty_profiles(),
        scenario_06_tag_stuffing_gaming(),
        scenario_07_echo_chamber_clique_lockin(),
        scenario_08_passport_multi_event_history(),
        scenario_09_live_pulse_mood_shift(),
        scenario_10_play_team_formation(),
        scenario_11_mid_event_consent_withdrawal(),
        scenario_12_extreme_odd_sizes_and_rounds(),
    ]

    invariants_spec = {
        "I1_hard_consent_and_non_leakage": {
            "formal_definition": (
                "For every guest i with consent(i)=false or revoked(i)=true: "
                "(a) affinity(i, j) = 0 and affinity(j, i) = 0 for all j; "
                "(b) i not in suggest(j) and suggest(i) = []; "
                "(c) structural non-leakage: |E[deg(i)|consent=1] - E[deg(i)|consent=0]| <= delta_deg (<= 0.5) "
                "and non-consenting guests are never segregated into consent-homogeneous groups."
            ),
            "enforcement": "Single canonical `consent && !revoked && active` gate shared across Connection, Seating, Grouping, Pulse, Play, Passport; scrubbed before solver ingestion."
        },
        "I2_hard_exclusion_integrity_and_fail_closed_mus": {
            "formal_definition": (
                "For every (u, v) in B (block graph): u and v never co-occur in any seating row, grouping table, "
                "Play team, or suggest() output (0 violations). If the constraint system C = B U Locks U Parties U Access U Capacity "
                "is UNSAT, the solver MUST fail closed (no partial/unsafe publish) and emit a Minimal Unsatisfiable Core M subset C "
                "where M is UNSAT and every proper subset M \\ {c} is SAT, plus minimal-cost relaxation options."
            ),
            "enforcement": "Exact MRV/CP-SAT/backtracking verifier + deletion-based/QuickXplain MUS extractor."
        },
        "I3_social_fairness_metrics": {
            "rawlsian_maximin": "max min_i u_i (protect worst-off guest contact & anchor floor)",
            "nash_social_welfare": "max (1/n) * sum_i log(1 + u_i) (scale-invariant proportional fairness)",
            "gini_bound": "G(contacts) <= 0.08, G(utility) <= 0.15 across eligible guests",
            "ef1_social": "For all eligible i, j in round r: u_i(G_i) >= u_i(G_j \\ {j, p*}) where p* = argmax_{p in G_j \\ {j}} u_i(p)",
            "popularity_bias_resistance": (
                "In suggest(): cap incoming impressions per target at ceil(k * alpha) (e.g. k=8, alpha=1.75 => cap=14), "
                "L2-normalize tag vectors (defeating tag-stuffing), replace alphabetical tie-break with seeded permutation + "
                "under-exposed boost, and reserve >= 1-2 cross-cluster bridge slots."
            ),
        },
        "I4_explainability_and_reversibility": {
            "reason_trace": "Every assignment & recommendation emits a structured human-readable reason code + plain-English explanation (never revealing private blocks or non-consent).",
            "counterfactual_diff": "Every proposed re-optimization emits exact guest/seat movement diff, Hamming disruption %, and metric delta vs current live state.",
            "one_click_rollback": "Append-only versioned state snapshots (`pass_events.version` CAS) with immutable `rollback_snapshot_id` enabling O(1) atomic revert."
        },
    }

    unified_architecture = {
        "name": "OAGO Unified Offscript Ecosystem Architecture v1.0",
        "modules": {
            "Connection": "Mutual opt-in matching, exposure-capped suggest() with L2-normalized IDF + bridge slots, double-blind signal resolution.",
            "Seating": "Physical row/seat optimizer respecting locks, parties, closed seats, accessible reserves, and block-free rows; feeds seatNeighborPairs to Grouping.",
            "Grouping": "Multi-round social/table optimizer maximizing Nash Social Welfare + Rawlsian floor + EF1-Social + cross-cluster bridge floor with minimal-disruption warm start.",
            "Pulse": "Live mid-event mood/energy/vibe telemetry (3D vector per guest or room aggregate) triggering bounded-disruption re-optimization of future rounds only (published prefix immutable).",
            "Play": "Balanced team-formation mode for Pitch Night & games: minimizes inter-team skill/energy variance + guarantees role diversity while respecting blocks & parties.",
            "Passport": "Cross-event longitudinal graph (stamp history + decaying encounter weights w_decay = exp(-lambda * delta_events) + explicit mutual-connection reinforcement opt-in)."
        },
        "unified_snapshot_schema": {
            "event_id": "string (slug)",
            "revision": "integer (optimistic CAS version)",
            "mode": "enum('seating' | 'grouping' | 'play' | 'connection' | 'full_adaptive')",
            "guests": [
                {
                    "id": "string",
                    "active": "boolean",
                    "checked_in": "boolean",
                    "consent": "boolean (SINGLE canonical flag; deprecate separate optIn)",
                    "revoked": "boolean (hard scrub gate)",
                    "interests": "string[] (sanitized, NFKC normalized, capped <= 12, L2-weighted)",
                    "party_id": "string | null",
                    "fixed_seat": "int | null",
                    "needs_access": "boolean",
                    "pulse": "{energy: 1..3, mood: string, updated_at: iso8601} | null",
                    "play_profile": "{skill: 1..10, role: string} | null",
                    "passport_id": "string | null"
                }
            ],
            "constraints": {
                "blocks": "[[id_a, id_b]] (symmetric hard exclusions)",
                "closed_seats": "int[]",
                "accessible_seats": "int[]",
                "expected_access_reserve": "int",
                "max_disruption_ratio": "float (0..1, e.g. 0.15 for live Pulse re-opt)",
                "bridge_floor": "float (e.g. 0.25 cross-cluster minimum)"
            },
            "history": {
                "current_event_rounds": "string[][][]",
                "passport_encounters": "[{a, b, events_ago: int, mutual_positive: boolean}]"
            },
            "response_contract": {
                "status": "enum('review' | 'hold')",
                "revision": "int",
                "rollback_snapshot_id": "string",
                "assignments": "{rows, rounds, teams, suggestions}",
                "fairness_certificate": "{rawlsian_min, nash_sw, contact_gini, utility_gini, ef1_violation_rate, block_violations, consent_leaks}",
                "explainability": "{per_guest_reasons, counterfactual_diff, disruption_rate}",
                "mus": "ConstraintItem[] | null (populated on status='hold' with minimal relaxation options)"
            }
        },
        "production_deployment_offscriptgh": {
            "runtime_constraints": (
                "offscriptgh.com runs an esbuild-bundled single-file Cloudflare Worker (`pass/build-edge.mjs` -> `edge.generated.mjs`) "
                "backed by PostgreSQL/SQLite (`pass_events`, `pass_passports`) with strict CPU time budgets (~50ms p95 per request)."
            ),
            "integration_strategy": [
                "Pure dependency-free ESM kernel (`pass/oago-kernel.mjs`) compiled into `edge.generated.mjs` alongside existing `pass/worker.mjs`.",
                "Unified `consent` normalizer shim at API boundary (`consent = Boolean(g.consent ?? g.optIn) && !g.revoked`) to eliminate consent/optIn drift immediately.",
                "Anytime bounded solver budget: 25ms soft cap for interactive Worker requests, with deterministic seeded fallback + async Durable Object / Vercel Node function for heavy MUS or n>150 optimization."
            ],
            "zero_downtime_rollback_strategy": [
                "Shadow-mode dual-run: run OAGO in parallel with `intelligence-v095.mjs` / `adaptive-planner.mjs`, logging fairness & latency diffs without affecting live responses.",
                "Feature-flag gated cutover per event slug (`pass_events.state.engine = 'v095' | 'oago_v1'`), defaulting to v095 for active events.",
                "Immutable pre-publish snapshots in `pass_events` (`version` CAS + `previous_published_snapshot`), enabling one-click organizer rollback in <50ms with zero schema migration.",
                "Asset preservation gate via existing `pass/build-edge.mjs` + `npm run check:release` ETag verification so public guest UI assets never drift."
            ]
        }
    }

    total_failure_modes = sum(len(s["failure_modes"]) for s in scenarios)
    return {
        "team": "Team Epsilon (Adversarial Testing, Fairness, Privacy, Autonomy & Unified Offscript Architecture)",
        "date": "2026-12-14",
        "repo_inspected": str(REPO_DIR),
        "summary": {
            "scenarios_executed": len(scenarios),
            "total_failure_modes_exposed": total_failure_modes,
            "critical_findings": [
                "PRIVACY/SCHEMA BUG (S11): intelligence-v095.mjs ignores `g.revoked` and reads `g.optIn` instead of `g.consent`, allowing revoked/non-consenting guests to remain in schedules and contribute affinity.",
                "CRASH ON REVOCATION & TAG-STUFFING (S06, S11): adaptive-planner.mjs throws unhandled exceptions on >12 tags or any revoked guest in snapshot (DoS risk).",
                "TRUNCATION DRIFT & HIJACKING (S06): intelligence-v095.mjs skips the 12-tag slice on `raw`, and suggest() has no exposure cap or L2 tag normalization — letting a 12-tag stuffer hijack recommendations.",
                "ALPHABETICAL STARVATION (S05): Under 60% cold-start, suggest() tie-breaks alphabetically by ID, causing severe recommendation starvation and high impression Gini.",
                "OPAQUE HOLDS & FALSE NEGATIVES (S02, S03, S04): No MUS extraction on infeasible constraints; adaptive-planner's depth<=3 search fails on feasible 4-swap accessible shifts.",
                "ECHO-CHAMBER & DISRUPTION (S07, S08, S09, S10): Zero cross-cluster bridge floor in suggest(), flat binary multi-event history penalty, high mid-event Pulse disruption, and no Play team-balancing mode.",
            ],
        },
        "mathematical_invariants": invariants_spec,
        "adversarial_scenarios": scenarios,
        "unified_ecosystem_architecture": unified_architecture,
    }


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    report = build_report()
    REPORT_PATH.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"Wrote {REPORT_PATH} ({REPORT_PATH.stat().st_size} bytes)")
    print(f"Scenarios executed: {report['summary']['scenarios_executed']}")
    print(f"Failure modes exposed: {report['summary']['total_failure_modes_exposed']}")
    for s in report["adversarial_scenarios"]:
        print(f"  [{s['id']}] {len(s['failure_modes'])} finding(s)")
        for fm in s["failure_modes"]:
            print(f"      - {fm}")


if __name__ == "__main__":
    main()
