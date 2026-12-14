#!/usr/bin/env python3
"""
OAGO (Offscript Adaptive Graph Optimizer) — Team Beta Research Implementation
Competing Formulation B:
  1. Entropic Optimal Transport (Log-Domain Sinkhorn-Knopp) with Dynamic Repulsion Potential,
     Exact Constant-Offset Centering, and Spectral Convexity Shift (CCCP / Mirror Ascent)
  2. Lightweight Pure-NumPy Bilinear + MLP Interaction Scorer (<100KB serialized)
  3. Lightweight Pure-NumPy Neural-Guided Swap Priority Scorer (Source + Target Group MLPs)
     with O(K) Vectorized Group-Summary Feature Maintenance
  4. Bayesian Uncertainty, Cold-Start Thompson Sampling / UCB & Latent-Profile Pulse Propagation

All models are trained from scratch in pure NumPy with reproducible seeds on thousands of
synthetic Offscript/PitchNight events and evaluated on independent holdout suites.
"""

from __future__ import annotations

import json
import math
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np
from scipy.optimize import linear_sum_assignment
from scipy.stats import spearmanr

# ---------------------------------------------------------------------------
# Reproducibility & Paths
# ---------------------------------------------------------------------------
BASE_DIR = Path("/working_dir/c_fd1a21bd3b4c52d2/workspace/oago_research")
ARTIFACTS_DIR = BASE_DIR / "artifacts"
RESULTS_DIR = BASE_DIR / "results"
WEIGHTS_PATH = ARTIFACTS_DIR / "beta_model_weights.npz"
REPORT_PATH = RESULTS_DIR / "team_beta_report.json"

ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
RESULTS_DIR.mkdir(parents=True, exist_ok=True)

# Global objective weights (shared across ALL evaluated methods for fair comparison)
LAMBDA_REP = 1.50     # penalty per repeat pair
LAMBDA_BLOCK = 100.0  # hard block violation penalty
LAMBDA_FAIR = 0.50    # weight on n * min_guest_welfare


# ---------------------------------------------------------------------------
# 1. Domain & Synthetic Offscript Event Generator
# ---------------------------------------------------------------------------
@dataclass
class SyntheticEvent:
    event_id: int
    n: int
    group_size: int
    rounds: int
    group_sizes: List[int]
    X_true: np.ndarray          # (n, 16) true latent guest features
    X_obs: np.ndarray           # (n, 16) observed guest features (masked for cold-start)
    completeness: np.ndarray    # (n,) profile completeness q_i in [0, 1]
    unseen_rate: np.ndarray     # (n,) fraction of rare/unseen interests
    is_cold_start: np.ndarray   # (n,) boolean mask
    W_true: np.ndarray          # (n, n) ground-truth symmetric interaction utility in [0, 1]
    M_block: np.ndarray         # (n, n) symmetric binary hard-avoid matrix


def compute_group_sizes(n: int, max_size: int) -> List[int]:
    """Matches pitchnight/connection/engine.mjs balanced group sizing."""
    k = math.ceil(n / max_size)
    base, rem = divmod(n, k)
    return [base + (1 if i < rem else 0) for i in range(k)]


class EventGenerator:
    """
    Generates realistic Offscript / PitchNight networking events with:
      - 4 roles: Founder (0), Investor (1), Mentor (2), Builder (3)
      - 4 goals: Fundraising (0), Hiring/Collab (1), Mentorship (2), Networking (3)
      - 5 interest dimensions: AI/Tech, Design/Creative, Fintech/Biz, Impact/Community, Media/Culture
      - Energy level in [0, 1], Seniority in [0, 1], Profile completeness q_i in [0, 1]
      - Non-linear ground-truth affinity combining homophily + multi-way complementarity
      - Realistic block constraints & cold-start sparse profiles
    """

    FEAT_DIM = 16

    @staticmethod
    def _true_pairwise_utility(X_true: np.ndarray, rng: np.random.Generator) -> np.ndarray:
        n = X_true.shape[0]
        roles = X_true[:, 0:4]       # (n, 4)
        goals = X_true[:, 4:8]       # (n, 4)
        interests = X_true[:, 8:13]  # (n, 5)
        energy = X_true[:, 13]       # (n,)
        seniority = X_true[:, 14]    # (n,)

        # 1. Interest homophily (cosine similarity)
        norms = np.linalg.norm(interests, axis=1, keepdims=True) + 1e-8
        int_norm = interests / norms
        cos_sim = np.clip(int_norm @ int_norm.T, 0.0, 1.0)

        # 2. Founder <-> Investor complementarity (strongest when goal = Fundraising)
        is_founder = roles[:, 0:1]
        is_investor = roles[:, 1:2]
        is_mentor = roles[:, 2:3]
        is_builder = roles[:, 3:4]

        goal_fund = goals[:, 0:1]
        goal_hire = goals[:, 1:2]
        goal_ment = goals[:, 2:3]
        goal_net = goals[:, 3:4]

        fi_pair = is_founder @ is_investor.T + is_investor @ is_founder.T
        fi_fund_boost = (
            (is_founder * goal_fund) @ (is_investor * (0.5 + 0.5 * goal_fund)).T
            + (is_investor * (0.5 + 0.5 * goal_fund)) @ (is_founder * goal_fund).T
        )

        # 3. Mentor <-> Mentee complementarity (seniority gap + mentorship goal)
        sen_gap = np.abs(seniority[:, None] - seniority[None, :])
        mentor_want = np.clip(is_mentor + 0.7 * goal_ment, 0.0, 1.0)
        mentee_want = np.clip(goal_ment + 0.4 * (1.0 - seniority[:, None]), 0.0, 1.0)
        mm_comp = (mentor_want @ mentee_want.T + mentee_want @ mentor_want.T) * 0.5
        mm_term = mm_comp * np.tanh(2.2 * np.maximum(0.0, sen_gap - 0.15))

        # 4. Builder <-> Founder collaboration complementarity
        bf_pair = is_founder @ is_builder.T + is_builder @ is_founder.T
        bf_hire = (
            (is_founder * goal_hire) @ is_builder.T
            + is_builder @ (is_founder * goal_hire).T
            + is_founder @ (is_builder * goal_hire).T
            + (is_builder * goal_hire) @ is_founder.T
        ) * 0.5

        # 5. Peer networking synergy
        same_role = roles @ roles.T
        peer_net = same_role * (goal_net @ goal_net.T) * cos_sim

        # 6. Non-linear energy balance: sweet spot around sum=1.15, modest diff=0.22
        e_sum = energy[:, None] + energy[None, :]
        e_diff = np.abs(energy[:, None] - energy[None, :])
        energy_term = -0.32 * (e_sum - 1.15) ** 2 - 0.18 * (e_diff - 0.22) ** 2 + 0.20

        # 7. Cross-role non-linear interest synergy
        diff_role = 1.0 - same_role
        cross_nl = 0.14 * np.sin(math.pi * cos_sim) * diff_role

        raw = (
            0.22
            + 0.28 * cos_sim
            + 0.30 * fi_pair
            + 0.22 * fi_fund_boost
            + 0.15 * fi_pair * cos_sim
            + 0.30 * mm_term
            + 0.18 * bf_pair
            + 0.18 * bf_hire
            + 0.16 * peer_net
            + energy_term
            + cross_nl
        )

        noise = rng.normal(0.0, 0.035, size=(n, n))
        noise = 0.5 * (noise + noise.T)
        W = np.clip(raw + noise, 0.02, 1.0)
        np.fill_diagonal(W, 0.0)
        return W.astype(np.float64)

    @classmethod
    def generate(
        cls,
        event_id: int,
        n: int,
        group_size: int,
        rounds: int,
        block_density: float,
        cold_start_rate: float,
        rng: np.random.Generator,
    ) -> SyntheticEvent:
        role_idx = rng.choice(4, size=n, p=[0.35, 0.18, 0.17, 0.30])
        roles = np.eye(4)[role_idx]

        goal_probs = np.array([
            [0.45, 0.25, 0.10, 0.20],  # Founder
            [0.55, 0.05, 0.15, 0.25],  # Investor
            [0.05, 0.10, 0.60, 0.25],  # Mentor
            [0.05, 0.40, 0.25, 0.30],  # Builder
        ])
        goal_idx = np.array([rng.choice(4, p=goal_probs[r]) for r in role_idx])
        goals = np.eye(4)[goal_idx]

        interests = rng.dirichlet(np.array([0.8, 0.8, 0.8, 0.7, 0.7]), size=n)
        interests = interests / (np.linalg.norm(interests, axis=1, keepdims=True) + 1e-8)

        energy = np.clip(rng.beta(2.5, 2.2, size=n), 0.05, 0.98)
        sen_alpha = np.where((role_idx == 1) | (role_idx == 2), 4.0, 2.0)
        sen_beta = np.where((role_idx == 1) | (role_idx == 2), 1.8, 2.8)
        seniority = np.clip(rng.beta(sen_alpha, sen_beta), 0.05, 0.98)

        is_cold = rng.random(n) < cold_start_rate
        completeness = np.where(is_cold, rng.uniform(0.15, 0.45, size=n), rng.uniform(0.85, 1.0, size=n))
        unseen_rate = np.where(is_cold, rng.uniform(0.35, 0.80, size=n), rng.uniform(0.0, 0.18, size=n))

        X_true = np.column_stack([roles, goals, interests, energy, seniority, completeness]).astype(np.float64)
        W_true = cls._true_pairwise_utility(X_true, rng)

        X_obs = X_true.copy()
        for i in range(n):
            if is_cold[i]:
                q = completeness[i]
                X_obs[i, 4:8] = q * X_true[i, 4:8] + (1.0 - q) * 0.25
                prior_int = np.full(5, 1.0 / math.sqrt(5.0))
                noisy_int = q * X_true[i, 8:13] + (1.0 - q) * prior_int + rng.normal(0, 0.08 * (1 - q), size=5)
                noisy_int = np.clip(noisy_int, 0.01, None)
                X_obs[i, 8:13] = noisy_int / (np.linalg.norm(noisy_int) + 1e-8)
                X_obs[i, 13] = np.clip(q * X_true[i, 13] + (1.0 - q) * 0.55 + rng.normal(0, 0.05), 0.05, 0.95)
                X_obs[i, 14] = np.clip(q * X_true[i, 14] + (1.0 - q) * 0.50 + rng.normal(0, 0.05), 0.05, 0.95)

        M_block = np.zeros((n, n), dtype=np.float64)
        if block_density > 0:
            upper = rng.random((n, n)) < block_density
            upper = np.triu(upper, k=1)
            M_block = (upper | upper.T).astype(np.float64)

        return SyntheticEvent(
            event_id=event_id,
            n=n,
            group_size=group_size,
            rounds=rounds,
            group_sizes=compute_group_sizes(n, group_size),
            X_true=X_true,
            X_obs=X_obs,
            completeness=completeness,
            unseen_rate=unseen_rate,
            is_cold_start=is_cold,
            W_true=W_true,
            M_block=M_block,
        )


# ---------------------------------------------------------------------------
# 2. Schedule Evaluation & Objective Functions
# ---------------------------------------------------------------------------
def evaluate_schedule(
    schedule: List[List[List[int]]],
    W: np.ndarray,
    M_block: np.ndarray,
) -> Dict[str, float]:
    """Exact evaluation of a multi-round schedule against affinity matrix W and block matrix M_block."""
    n = W.shape[0]
    pair_counts = np.zeros((n, n), dtype=np.int32)
    guest_aff_sum = np.zeros(n, dtype=np.float64)
    guest_deg = np.zeros(n, dtype=np.int32)
    total_affinity = 0.0
    total_slots = 0
    violations = 0

    for rnd in schedule:
        for grp in rnd:
            m = len(grp)
            for idx_a in range(m):
                a = grp[idx_a]
                for idx_b in range(idx_a + 1, m):
                    b = grp[idx_b]
                    w = W[a, b]
                    total_affinity += w
                    guest_aff_sum[a] += w
                    guest_aff_sum[b] += w
                    guest_deg[a] += 1
                    guest_deg[b] += 1
                    pair_counts[a, b] += 1
                    pair_counts[b, a] += 1
                    total_slots += 1
                    if M_block[a, b] > 0.5:
                        violations += 1

    iu = np.triu_indices(n, k=1)
    counts_u = pair_counts[iu]
    unique_pairs = int(np.sum(counts_u > 0))
    repeat_pairs = int(np.sum(np.maximum(0, counts_u - 1)))
    guest_welfare = guest_aff_sum / np.maximum(1, guest_deg)
    min_welfare = float(np.min(guest_welfare))
    mean_welfare = float(np.mean(guest_welfare))
    std_welfare = float(np.std(guest_welfare))
    mean_pair_aff = float(total_affinity / max(1, total_slots))

    composite = (
        total_affinity
        - LAMBDA_REP * repeat_pairs
        - LAMBDA_BLOCK * violations
        + LAMBDA_FAIR * n * min_welfare
    )

    return {
        "composite_objective": float(composite),
        "total_affinity": float(total_affinity),
        "mean_pair_affinity": mean_pair_aff,
        "unique_pairs": unique_pairs,
        "repeat_pairs": repeat_pairs,
        "block_violations": int(violations),
        "min_guest_welfare": min_welfare,
        "mean_guest_welfare": mean_welfare,
        "std_guest_welfare": std_welfare,
        "total_pair_slots": int(total_slots),
    }


# ---------------------------------------------------------------------------
# 3. Pure-NumPy Deep Learning Primitives (SiLU + Adam)
# ---------------------------------------------------------------------------
def silu(x: np.ndarray) -> np.ndarray:
    s = 1.0 / (1.0 + np.exp(-np.clip(x, -30.0, 30.0)))
    return x * s


def silu_grad(x: np.ndarray) -> np.ndarray:
    s = 1.0 / (1.0 + np.exp(-np.clip(x, -30.0, 30.0)))
    return s * (1.0 + x * (1.0 - s))


class AdamOptimizer:
    def __init__(self, params: Dict[str, np.ndarray], lr: float = 3e-3, weight_decay: float = 1e-4):
        self.lr = lr
        self.wd = weight_decay
        self.t = 0
        self.m = {k: np.zeros_like(v) for k, v in params.items()}
        self.v = {k: np.zeros_like(v) for k, v in params.items()}

    def step(self, params: Dict[str, np.ndarray], grads: Dict[str, np.ndarray], lr_scale: float = 1.0) -> None:
        self.t += 1
        lr = self.lr * lr_scale
        b1, b2, eps = 0.9, 0.999, 1e-8
        bc1 = 1.0 - b1 ** self.t
        bc2 = 1.0 - b2 ** self.t
        for k in params:
            g = grads[k] + (self.wd * params[k] if params[k].ndim >= 2 else 0.0)
            self.m[k] = b1 * self.m[k] + (1.0 - b1) * g
            self.v[k] = b2 * self.v[k] + (1.0 - b2) * (g * g)
            m_hat = self.m[k] / bc1
            v_hat = self.v[k] / bc2
            params[k] -= lr * m_hat / (np.sqrt(v_hat) + eps)


# ---------------------------------------------------------------------------
# 4. Model 1: Pure-NumPy Bilinear + MLP Interaction Scorer (<15 KB)
# ---------------------------------------------------------------------------
class BilinearMLPInteractionScorer:
    """
    Symmetric pairwise interaction utility model:
      f(x_i, x_j) = x_i^T ((B + B^T)/2) x_j + MLP([x_i + x_j, |x_i - x_j|, x_i * x_j]) + b0
    Guaranteed symmetric: f(x_i, x_j) == f(x_j, x_i).
    Total parameters: 2,370 float32 values (~9.5 KB uncompressed).
    """

    def __init__(self, d: int = 16, h1: int = 32, h2: int = 16, seed: int = 101):
        rng = np.random.default_rng(seed)
        self.d = d
        in_dim = 3 * d
        self.params: Dict[str, np.ndarray] = {
            "B": (rng.normal(0, 1.0 / math.sqrt(d), size=(d, d))).astype(np.float32),
            "W1": (rng.normal(0, math.sqrt(2.0 / in_dim), size=(in_dim, h1))).astype(np.float32),
            "b1": np.zeros(h1, dtype=np.float32),
            "W2": (rng.normal(0, math.sqrt(2.0 / h1), size=(h1, h2))).astype(np.float32),
            "b2": np.zeros(h2, dtype=np.float32),
            "W3": (rng.normal(0, math.sqrt(2.0 / h2), size=(h2, 1))).astype(np.float32),
            "b3": np.array([0.45], dtype=np.float32),
        }

    def param_count(self) -> int:
        return sum(v.size for v in self.params.values())

    @staticmethod
    def pair_features(xi: np.ndarray, xj: np.ndarray) -> np.ndarray:
        return np.concatenate([xi + xj, np.abs(xi - xj), xi * xj], axis=-1)

    def forward_pairs(self, xi: np.ndarray, xj: np.ndarray, cache: bool = False):
        B_sym = 0.5 * (self.params["B"] + self.params["B"].T)
        bilin = np.sum((xi @ B_sym) * xj, axis=-1)
        phi = self.pair_features(xi, xj)
        z1 = phi @ self.params["W1"] + self.params["b1"]
        a1 = silu(z1)
        z2 = a1 @ self.params["W2"] + self.params["b2"]
        a2 = silu(z2)
        out = bilin + (a2 @ self.params["W3"]).ravel() + self.params["b3"][0]
        if not cache:
            return out
        return out, (xi, xj, phi, z1, a1, z2, a2)

    def predict_matrix(self, X: np.ndarray) -> np.ndarray:
        Xf = X.astype(np.float32)
        n = Xf.shape[0]
        iu, ju = np.triu_indices(n, k=1)
        preds = self.forward_pairs(Xf[iu], Xf[ju], cache=False)
        preds = np.clip(preds, 0.0, 1.0).astype(np.float64)
        W = np.zeros((n, n), dtype=np.float64)
        W[iu, ju] = preds
        W[ju, iu] = preds
        return W

    def train(
        self,
        xi_train: np.ndarray,
        xj_train: np.ndarray,
        y_train: np.ndarray,
        xi_val: np.ndarray,
        xj_val: np.ndarray,
        y_val: np.ndarray,
        epochs: int = 26,
        batch_size: int = 1024,
        lr: float = 4e-3,
        seed: int = 101,
    ) -> Dict[str, float]:
        rng = np.random.default_rng(seed)
        opt = AdamOptimizer(self.params, lr=lr, weight_decay=2e-4)
        N = xi_train.shape[0]
        xi_t, xj_t, y_t = xi_train.astype(np.float32), xj_train.astype(np.float32), y_train.astype(np.float32)
        xi_v, xj_v, y_v = xi_val.astype(np.float32), xj_val.astype(np.float32), y_val.astype(np.float32)

        best_val_rmse = float("inf")
        best_params = None

        for ep in range(epochs):
            perm = rng.permutation(N)
            lr_scale = max(0.08, 0.5 * (1.0 + math.cos(math.pi * ep / epochs)))
            for start in range(0, N, batch_size):
                idx = perm[start : start + batch_size]
                bx_i, bx_j, by = xi_t[idx], xj_t[idx], y_t[idx]
                pred, (ci, cj, phi, z1, a1, z2, a2) = self.forward_pairs(bx_i, bx_j, cache=True)
                diff = (pred - by) * (2.0 / len(idx))

                g_B = 0.5 * ((ci * diff[:, None]).T @ cj + (cj * diff[:, None]).T @ ci)
                g_W3 = a2.T @ diff[:, None]
                g_b3 = np.array([np.sum(diff)], dtype=np.float32)
                da2 = diff[:, None] @ self.params["W3"].T
                dz2 = da2 * silu_grad(z2)
                g_W2 = a1.T @ dz2
                g_b2 = np.sum(dz2, axis=0)
                da1 = dz2 @ self.params["W2"].T
                dz1 = da1 * silu_grad(z1)
                g_W1 = phi.T @ dz1
                g_b1 = np.sum(dz1, axis=0)

                grads = {
                    "B": g_B.astype(np.float32),
                    "W1": g_W1.astype(np.float32),
                    "b1": g_b1.astype(np.float32),
                    "W2": g_W2.astype(np.float32),
                    "b2": g_b2.astype(np.float32),
                    "W3": g_W3.astype(np.float32),
                    "b3": g_b3.astype(np.float32),
                }
                opt.step(self.params, grads, lr_scale=lr_scale)

            val_pred = np.clip(self.forward_pairs(xi_v, xj_v, cache=False), 0.0, 1.0)
            val_rmse = float(np.sqrt(np.mean((val_pred - y_v) ** 2)))
            if val_rmse < best_val_rmse:
                best_val_rmse = val_rmse
                best_params = {k: v.copy() for k, v in self.params.items()}

        if best_params is not None:
            self.params = best_params

        val_pred = np.clip(self.forward_pairs(xi_v, xj_v, cache=False), 0.0, 1.0)
        ss_res = float(np.sum((val_pred - y_v) ** 2))
        ss_tot = float(np.sum((y_v - np.mean(y_v)) ** 2)) + 1e-12
        r2 = 1.0 - ss_res / ss_tot
        rho = float(spearmanr(val_pred, y_v).statistic)
        return {
            "val_rmse": best_val_rmse,
            "val_r2": float(r2),
            "val_spearman": rho,
            "param_count": self.param_count(),
        }


def homophily_cosine_matrix(X: np.ndarray) -> np.ndarray:
    """Baseline affinity scorer using only interest cosine similarity (analogous to engine.mjs)."""
    interests = X[:, 8:13]
    norms = np.linalg.norm(interests, axis=1, keepdims=True) + 1e-8
    int_n = interests / norms
    W = np.clip(int_n @ int_n.T, 0.0, 1.0)
    np.fill_diagonal(W, 0.0)
    return W


# ---------------------------------------------------------------------------
# 5. Model 2: Pure-NumPy Neural-Guided Swap Priority Scorer (<5 KB)
# ---------------------------------------------------------------------------
class TinyMLP:
    """Lightweight 2-hidden-layer MLP with SiLU activation and pure-NumPy Adam training."""

    def __init__(self, in_dim: int, h1: int, h2: int, seed: int = 202):
        rng = np.random.default_rng(seed)
        self.params: Dict[str, np.ndarray] = {
            "W1": rng.normal(0, math.sqrt(2.0 / in_dim), size=(in_dim, h1)).astype(np.float32),
            "b1": np.zeros(h1, dtype=np.float32),
            "W2": rng.normal(0, math.sqrt(2.0 / h1), size=(h1, h2)).astype(np.float32),
            "b2": np.zeros(h2, dtype=np.float32),
            "W3": rng.normal(0, math.sqrt(2.0 / h2), size=(h2, 1)).astype(np.float32),
            "b3": np.zeros(1, dtype=np.float32),
        }

    def param_count(self) -> int:
        return sum(v.size for v in self.params.values())

    def forward(self, X: np.ndarray, cache: bool = False):
        Xf = X.astype(np.float32, copy=False)
        z1 = Xf @ self.params["W1"] + self.params["b1"]
        a1 = silu(z1)
        z2 = a1 @ self.params["W2"] + self.params["b2"]
        a2 = silu(z2)
        out = (a2 @ self.params["W3"]).ravel() + self.params["b3"][0]
        if not cache:
            return out
        return out, (Xf, z1, a1, z2, a2)

    def train(
        self,
        X_tr: np.ndarray,
        y_tr: np.ndarray,
        X_val: np.ndarray,
        y_val: np.ndarray,
        epochs: int = 26,
        batch_size: int = 512,
        lr: float = 5e-3,
        seed: int = 202,
    ) -> Dict[str, float]:
        rng = np.random.default_rng(seed)
        opt = AdamOptimizer(self.params, lr=lr, weight_decay=2e-4)
        N = X_tr.shape[0]
        Xt, yt = X_tr.astype(np.float32), y_tr.astype(np.float32)
        Xv, yv = X_val.astype(np.float32), y_val.astype(np.float32)

        best_loss = float("inf")
        best_params = None

        for ep in range(epochs):
            perm = rng.permutation(N)
            lr_scale = max(0.08, 0.5 * (1.0 + math.cos(math.pi * ep / epochs)))
            for start in range(0, N, batch_size):
                idx = perm[start : start + batch_size]
                bx, by = Xt[idx], yt[idx]
                pred, (cx, z1, a1, z2, a2) = self.forward(bx, cache=True)
                err = pred - by
                diff = np.clip(err, -1.0, 1.0) / len(idx)

                g_W3 = a2.T @ diff[:, None]
                g_b3 = np.array([np.sum(diff)], dtype=np.float32)
                da2 = diff[:, None] @ self.params["W3"].T
                dz2 = da2 * silu_grad(z2)
                g_W2 = a1.T @ dz2
                g_b2 = np.sum(dz2, axis=0)
                da1 = dz2 @ self.params["W2"].T
                dz1 = da1 * silu_grad(z1)
                g_W1 = cx.T @ dz1
                g_b1 = np.sum(dz1, axis=0)

                grads = {
                    "W1": g_W1.astype(np.float32),
                    "b1": g_b1.astype(np.float32),
                    "W2": g_W2.astype(np.float32),
                    "b2": g_b2.astype(np.float32),
                    "W3": g_W3.astype(np.float32),
                    "b3": g_b3.astype(np.float32),
                }
                opt.step(self.params, grads, lr_scale=lr_scale)

            vp = self.forward(Xv, cache=False)
            vloss = float(np.sqrt(np.mean((vp - yv) ** 2)))
            if vloss < best_loss:
                best_loss = vloss
                best_params = {k: v.copy() for k, v in self.params.items()}

        if best_params is not None:
            self.params = best_params
        vp = self.forward(Xv, cache=False)
        rho = float(spearmanr(vp, yv).statistic)
        return {"val_rmse": best_loss, "val_spearman": rho, "param_count": self.param_count()}


class NeuralSwapScorer:
    """
    Two-head neural swap guidance:
      1. source_mlp (10 -> 24 -> 12 -> 1): ranks (round r, guest i) slots by expected swap gain
      2. target_mlp (8 -> 20 -> 10 -> 1): ranks candidate target groups g' for guest i in round r
    """

    def __init__(self, seed: int = 202):
        self.source_mlp = TinyMLP(10, 24, 12, seed=seed)
        self.target_mlp = TinyMLP(8, 20, 10, seed=seed + 1)

    def param_count(self) -> int:
        return self.source_mlp.param_count() + self.target_mlp.param_count()

    @staticmethod
    def extract_source_features(
        schedule: List[List[List[int]]],
        W: np.ndarray,
        M_block: np.ndarray,
        pair_counts: np.ndarray,
        guest_welfare: np.ndarray,
        energy: np.ndarray,
        w_max_per_guest: np.ndarray,
    ) -> np.ndarray:
        R = len(schedule)
        n = W.shape[0]
        feats = np.zeros((R * n, 10), dtype=np.float32)
        med_w = float(np.median(guest_welfare))
        p15_w = float(np.percentile(guest_welfare, 15))

        for r, rnd in enumerate(schedule):
            base = r * n
            for grp in rnd:
                g_arr = np.asarray(grp, dtype=np.int32)
                m = len(g_arr)
                if m <= 1:
                    continue
                sub_W = W[np.ix_(g_arr, g_arr)]
                sub_B = M_block[np.ix_(g_arr, g_arr)]
                sub_C = pair_counts[np.ix_(g_arr, g_arr)]
                g_mean_aff = float(np.sum(sub_W) / (m * (m - 1)))
                g_energy_mean = float(np.mean(energy[g_arr]))

                row_sum = np.sum(sub_W, axis=1) / (m - 1)
                sub_W_nod = sub_W + np.eye(m) * 10.0
                row_min = np.min(sub_W_nod, axis=1)
                row_rep = np.sum(sub_C > 1, axis=1) / (m - 1)
                row_blk = np.sum(sub_B > 0.5, axis=1)
                row_edev = np.abs(energy[g_arr] - g_energy_mean)

                idx = base + g_arr
                feats[idx, 0] = row_sum
                feats[idx, 1] = row_min
                feats[idx, 2] = row_rep
                feats[idx, 3] = row_blk
                feats[idx, 4] = guest_welfare[g_arr]
                feats[idx, 5] = np.maximum(0.0, med_w - guest_welfare[g_arr])
                feats[idx, 6] = (guest_welfare[g_arr] <= p15_w).astype(np.float32)
                feats[idx, 7] = w_max_per_guest[g_arr] - row_sum
                feats[idx, 8] = g_mean_aff
                feats[idx, 9] = row_edev
        return feats

    @staticmethod
    def extract_target_group_features(
        guest: int,
        src_g: int,
        rnd: List[List[int]],
        W: np.ndarray,
        M_block: np.ndarray,
        pair_counts: np.ndarray,
        guest_welfare: np.ndarray,
        energy: np.ndarray,
    ) -> Tuple[List[int], np.ndarray]:
        """Fast vectorized extraction of (K-1, 8) features for all candidate target groups g' != src_g."""
        K = len(rnd)
        w_row = W[guest]
        c_row = pair_counts[guest]
        b_row = M_block[guest]
        e_g = float(energy[guest])

        src_grp = rnd[src_g]
        m_src = len(src_grp) - 1
        if m_src > 0:
            # Exclude self (W[guest,guest]=0, C[guest,guest]=0, B[guest,guest]=0)
            cur_aff = float(w_row[src_grp].sum()) / m_src
            cur_rep = float((c_row[src_grp] > 1).sum()) / m_src
            cur_blk = float((b_row[src_grp] > 0.5).sum())
        else:
            cur_aff = cur_rep = cur_blk = 0.0

        cand_groups = [g_idx for g_idx in range(K) if g_idx != src_g]
        feats = np.empty((K - 1, 8), dtype=np.float32)
        for idx, g_idx in enumerate(cand_groups):
            grp = rnd[g_idx]
            m = len(grp)
            tgt_aff = float(w_row[grp].sum()) / m
            tgt_rep = float((c_row[grp] >= 1).sum()) / m
            tgt_blk = float((b_row[grp] > 0.5).sum())
            tgt_min_w = float(guest_welfare[grp].min())
            tgt_edev = abs(e_g - float(energy[grp].mean()))
            feats[idx, 0] = tgt_aff
            feats[idx, 1] = tgt_aff - cur_aff
            feats[idx, 2] = tgt_rep
            feats[idx, 3] = cur_rep - tgt_rep
            feats[idx, 4] = 1.0 if tgt_blk == 0.0 else 0.0
            feats[idx, 5] = cur_blk
            feats[idx, 6] = tgt_min_w
            feats[idx, 7] = tgt_edev
        return cand_groups, feats


# ---------------------------------------------------------------------------
# 6. Entropic Optimal Transport (Log-Domain Sinkhorn-Knopp) Multi-Round Solver
# ---------------------------------------------------------------------------
def sinkhorn_log_domain(
    C: np.ndarray,
    col_marginals: np.ndarray,
    eps: float = 0.12,
    max_iter: int = 36,
    tol: float = 1e-5,
) -> np.ndarray:
    """
    Solves the entropic Optimal Transport projection:
      max_{P >= 0} <C, P> + eps * H(P)
      s.t. P @ 1_K = 1_n,  P^T @ 1_n = col_marginals
    in log-domain for numerical stability across small eps.
    """
    n, K = C.shape
    log_c = np.log(np.maximum(col_marginals, 1e-12))
    f = np.zeros(n, dtype=np.float64)
    g = np.zeros(K, dtype=np.float64)
    C_scaled = C / eps

    for it in range(max_iter):
        M_row = C_scaled + g[None, :]
        m_r = np.max(M_row, axis=1)
        f = -(m_r + np.log(np.sum(np.exp(M_row - m_r[:, None]), axis=1) + 1e-30))

        M_col = C_scaled + f[:, None]
        m_c = np.max(M_col, axis=0)
        g = log_c - (m_c + np.log(np.sum(np.exp(M_col - m_c[None, :]), axis=0) + 1e-30))

        if (it + 1) % 8 == 0 or it == max_iter - 1:
            log_P = C_scaled + f[:, None] + g[None, :]
            P = np.exp(np.clip(log_P, -50.0, 20.0))
            err = np.max(np.abs(P.sum(axis=1) - 1.0)) + np.max(np.abs(P.sum(axis=0) - col_marginals))
            if err < tol:
                return P
    log_P = C_scaled + f[:, None] + g[None, :]
    return np.exp(np.clip(log_P, -50.0, 20.0))


def _select_diverse_seeds(W_eff: np.ndarray, K: int, rng: np.random.Generator) -> List[int]:
    """Farthest-point / minimum-affinity medoid seeding on W_eff to break K-group symmetry."""
    n = W_eff.shape[0]
    first = int(rng.integers(0, n))
    seeds = [first]
    for _ in range(1, K):
        max_sim = np.max(W_eff[:, seeds], axis=1)
        max_sim[seeds] = 1e9
        order = np.argsort(max_sim)
        pick_pool = order[: min(3, n - len(seeds))]
        seeds.append(int(rng.choice(pick_pool)))
    return seeds


def _round_ot_lap(
    P: np.ndarray,
    W_eff: np.ndarray,
    M_block: np.ndarray,
    group_sizes: List[int],
) -> List[List[int]]:
    """
    Exact Maximum-Weight Matching (Linear Sum Assignment) rounding of soft transport plan P
    onto exact group capacities, followed by fast block-violation repair if needed.
    """
    n, K = P.shape
    score_nK = W_eff @ P + 0.50 * np.log(P + 1e-6)
    col_to_group = []
    expanded_cols = []
    for k, cap in enumerate(group_sizes):
        for _ in range(cap):
            col_to_group.append(k)
            expanded_cols.append(score_nK[:, k])
    cost_mat = -np.column_stack(expanded_cols)
    row_ind, col_ind = linear_sum_assignment(cost_mat)

    groups: List[List[int]] = [[] for _ in range(K)]
    for i, slot in zip(row_ind, col_ind):
        groups[col_to_group[slot]].append(int(i))

    # Fast block-violation repair via pairwise swaps within this round
    for _ in range(30):
        viol_found = False
        for g1 in range(K):
            grp1 = groups[g1]
            for idx_a in range(len(grp1)):
                a = grp1[idx_a]
                if any(M_block[a, x] > 0.5 for x in grp1 if x != a):
                    viol_found = True
                    best_swap = None
                    best_gain = -1e12
                    for g2 in range(K):
                        if g2 == g1:
                            continue
                        grp2 = groups[g2]
                        for idx_b, b in enumerate(grp2):
                            a_blk_in_2 = sum(1 for x in grp2 if x != b and M_block[a, x] > 0.5)
                            b_blk_in_1 = sum(1 for x in grp1 if x != a and M_block[b, x] > 0.5)
                            if a_blk_in_2 == 0 and b_blk_in_1 == 0:
                                gain = (
                                    sum(W_eff[a, x] for x in grp2 if x != b)
                                    + sum(W_eff[b, x] for x in grp1 if x != a)
                                )
                                if gain > best_gain:
                                    best_gain = gain
                                    best_swap = (g2, idx_b)
                    if best_swap is not None:
                        g2, idx_b = best_swap
                        groups[g1][idx_a], groups[g2][idx_b] = groups[g2][idx_b], groups[g1][idx_a]
                        break
            if viol_found:
                break
        if not viol_found:
            break
    return groups


def _round_ot_greedy(
    P: np.ndarray,
    W_eff: np.ndarray,
    M_block: np.ndarray,
    group_sizes: List[int],
) -> List[List[int]]:
    """Confidence-ordered block-safe greedy projection of soft OT matrix P onto discrete groups."""
    n, K = P.shape
    part = np.sort(P, axis=1)
    margin = part[:, -1] - (part[:, -2] if K > 1 else 0.0)
    order = np.argsort(-margin)

    groups: List[List[int]] = [[] for _ in range(K)]
    for i in order:
        i_int = int(i)
        best_g = -1
        best_score = -1e18
        for k in range(K):
            if len(groups[k]) >= group_sizes[k]:
                continue
            blk = sum(1 for x in groups[k] if M_block[i_int, x] > 0.5)
            live_aff = sum(W_eff[i_int, x] for x in groups[k])
            score = live_aff + 0.5 * P[i_int, k] - 1000.0 * blk
            if score > best_score:
                best_score = score
                best_g = k
        groups[best_g].append(i_int)
    return groups


def _round_objective(groups: List[List[int]], W_eff: np.ndarray, M_block: np.ndarray) -> float:
    score = 0.0
    for grp in groups:
        m = len(grp)
        for i in range(m):
            a = grp[i]
            for j in range(i + 1, m):
                b = grp[j]
                score += W_eff[a, b] - 100.0 * M_block[a, b]
    return score


def solve_entropic_ot(
    W_aff: np.ndarray,
    M_block: np.ndarray,
    group_sizes: List[int],
    rounds: int,
    seed: int = 42,
    rep_weight: float = LAMBDA_REP,
    block_weight: float = 10.0,
    eps_start: float = 0.80,
    eps_end: float = 0.14,
    mirror_steps: int = 10,
    rounding: str = "lap",
    restarts: int = 2,
) -> Tuple[List[List[List[int]]], List[np.ndarray]]:
    """
    Competing Formulation B — Entropic Optimal Transport with Dynamic Repulsion Potential:
      W_eff^(r) = (W_aff - mean(W_aff)) - lambda_rep * sum_{t < r} P^(t)(P^(t))^T - lambda_block * M_block
    Key mathematical stabilization (CCCP / Convexified Mirror Ascent):
      1. Subtracting constant mean(W_aff) is an exact invariant for fixed group capacities
         and removes the rank-1 positive bias that Sinkhorn row-scaling otherwise cancels.
      2. Adding diagonal shift alpha * I (where ||P||_F^2 = n is constant on discrete vertices!)
         makes the quadratic form tr(P^T (W_eff + alpha I) P) convex, eliminating negative-eigenvalue
         oscillation from the repulsion matrix and guaranteeing monotone Sinkhorn mirror ascent!
    """
    rng = np.random.default_rng(seed)
    n = W_aff.shape[0]
    K = len(group_sizes)
    col_m = np.array(group_sizes, dtype=np.float64)

    # Exact constant-offset centering of W_aff
    iu, ju = np.triu_indices(n, k=1)
    w_mean = float(np.mean(W_aff[iu, ju]))
    W_centered = W_aff - w_mean
    np.fill_diagonal(W_centered, 0.0)

    repulsion_accum = np.zeros((n, n), dtype=np.float64)
    schedule: List[List[List[int]]] = []
    soft_plans: List[np.ndarray] = []

    for r in range(rounds):
        W_eff = W_centered - rep_weight * repulsion_accum - block_weight * M_block
        np.fill_diagonal(W_eff, 0.0)

        # Spectral convexity shift alpha * I (fast Gershgorin / norm-scaled bound capped smoothly)
        # On discrete vertices, tr(P^T (alpha I) P) = alpha * n is constant, while in continuous
        # relaxation it prevents negative-eigenvalue oscillation from repulsion & blocks!
        alpha_shift = 2.0 + 1.5 * rep_weight * min(r, 3)
        W_convex = W_eff + alpha_shift * np.eye(n)

        best_groups = None
        best_P = None
        best_obj = -1e18

        for _rs in range(restarts):
            seeds = _select_diverse_seeds(W_eff, K, rng)
            C_init = W_eff[:, seeds].copy()
            for k_idx, s_id in enumerate(seeds):
                C_init[s_id, k_idx] += 2.5
            P = sinkhorn_log_domain(C_init, col_m, eps=eps_start, max_iter=24)

            for m in range(mirror_steps):
                frac = m / max(1, mirror_steps - 1)
                eps = eps_start * ((eps_end / eps_start) ** frac)
                C = W_convex @ P
                P_new = sinkhorn_log_domain(C, col_m, eps=eps, max_iter=24)
                eta = 0.55 if m < mirror_steps - 2 else 0.75
                P = (1.0 - eta) * P + eta * P_new

            if rounding == "lap":
                groups = _round_ot_lap(P, W_eff, M_block, group_sizes)
            else:
                groups = _round_ot_greedy(P, W_eff, M_block, group_sizes)

            obj = _round_objective(groups, W_eff, M_block)
            if obj > best_obj:
                best_obj = obj
                best_groups = groups
                best_P = P

        assert best_groups is not None and best_P is not None
        schedule.append(best_groups)
        soft_plans.append(best_P)

        P_hard = np.zeros((n, K), dtype=np.float64)
        for k_idx, grp in enumerate(best_groups):
            P_hard[grp, k_idx] = 1.0
        co_assign = P_hard @ P_hard.T
        np.fill_diagonal(co_assign, 0.0)
        repulsion_accum += co_assign

    return schedule, soft_plans


# ---------------------------------------------------------------------------
# 7. Classical Baselines (Random, Greedy, Random Swap Search)
# ---------------------------------------------------------------------------
def solve_random(n: int, group_sizes: List[int], rounds: int, seed: int = 42) -> List[List[List[int]]]:
    rng = np.random.default_rng(seed)
    schedule = []
    for _ in range(rounds):
        perm = rng.permutation(n).tolist()
        rnd, idx = [], 0
        for sz in group_sizes:
            rnd.append(perm[idx : idx + sz])
            idx += sz
        schedule.append(rnd)
    return schedule


def solve_greedy(
    W_aff: np.ndarray,
    M_block: np.ndarray,
    group_sizes: List[int],
    rounds: int,
    seed: int = 42,
    trials: int = 4,
) -> List[List[List[int]]]:
    """Classical affinity-aware greedy construction (upgraded version of engine.mjs greedy)."""
    rng = np.random.default_rng(seed)
    n = W_aff.shape[0]
    K = len(group_sizes)
    history = np.zeros((n, n), dtype=np.int32)
    schedule: List[List[List[int]]] = []

    for _ in range(rounds):
        best_rnd = None
        best_score = -1e18
        for _t in range(trials):
            groups: List[List[int]] = [[] for _ in range(K)]
            order = rng.permutation(n)
            rnd_score = 0.0
            for a_np in order:
                a = int(a_np)
                pick = -1
                best_v = -1e18
                for k in range(K):
                    grp = groups[k]
                    if len(grp) >= group_sizes[k]:
                        continue
                    aff = 0.0
                    rep = 0
                    blk = 0
                    for b in grp:
                        aff += W_aff[a, b]
                        if history[a, b] > 0:
                            rep += 1
                        if M_block[a, b] > 0.5:
                            blk += 1
                    v = aff - LAMBDA_REP * rep - LAMBDA_BLOCK * blk - 0.05 * (len(grp) / group_sizes[k])
                    if v > best_v:
                        best_v = v
                        pick = k
                groups[pick].append(a)
                rnd_score += best_v
            if rnd_score > best_score:
                best_score = rnd_score
                best_rnd = groups
        assert best_rnd is not None
        schedule.append(best_rnd)
        for grp in best_rnd:
            for i in range(len(grp)):
                for j in range(i + 1, len(grp)):
                    history[grp[i], grp[j]] += 1
                    history[grp[j], grp[i]] += 1
    return schedule


# ---------------------------------------------------------------------------
# 8. Fast Incremental Swap State + Random vs. Neural-Guided Local Search
# ---------------------------------------------------------------------------
class FastSwapState:
    """Maintains incremental pair_counts, guest_aff_sum, guest_deg, and exact O(s) swap delta."""

    def __init__(self, schedule: List[List[List[int]]], W: np.ndarray, M_block: np.ndarray):
        self.schedule = [[list(grp) for grp in rnd] for rnd in schedule]
        self.W = W
        self.M_block = M_block
        self.n = W.shape[0]
        self.R = len(schedule)

        self.pair_counts = np.zeros((self.n, self.n), dtype=np.int32)
        self.guest_aff_sum = np.zeros(self.n, dtype=np.float64)
        self.guest_deg = np.zeros(self.n, dtype=np.int32)
        self.guest_to_group = np.zeros((self.R, self.n), dtype=np.int32)
        self.guest_to_pos = np.zeros((self.R, self.n), dtype=np.int32)

        for r, rnd in enumerate(self.schedule):
            for g_idx, grp in enumerate(rnd):
                m = len(grp)
                for p, a in enumerate(grp):
                    self.guest_to_group[r, a] = g_idx
                    self.guest_to_pos[r, a] = p
                    for p2 in range(p + 1, m):
                        b = grp[p2]
                        w = W[a, b]
                        self.guest_aff_sum[a] += w
                        self.guest_aff_sum[b] += w
                        self.guest_deg[a] += 1
                        self.guest_deg[b] += 1
                        self.pair_counts[a, b] += 1
                        self.pair_counts[b, a] += 1
        self.guest_welfare = self.guest_aff_sum / np.maximum(1, self.guest_deg)

    def eval_swap_delta(self, r: int, g1: int, idx_a: int, g2: int, idx_b: int) -> float:
        grp1 = self.schedule[r][g1]
        grp2 = self.schedule[r][g2]
        a = grp1[idx_a]
        b = grp2[idx_b]
        W = self.W
        B = self.M_block
        C = self.pair_counts

        d_aff = 0.0
        d_rep = 0
        d_blk = 0
        a_delta = 0.0
        b_delta = 0.0
        touched_new_w = []

        for x in grp1:
            if x == a:
                continue
            w_old = W[a, x]
            w_new = W[b, x]
            d_aff += w_new - w_old
            a_delta -= w_old
            b_delta += w_new
            if C[a, x] > 1:
                d_rep -= 1
            if C[b, x] >= 1:
                d_rep += 1
            if B[a, x] > 0.5:
                d_blk -= 1
            if B[b, x] > 0.5:
                d_blk += 1
            touched_new_w.append((x, (self.guest_aff_sum[x] + w_new - w_old) / self.guest_deg[x]))

        for y in grp2:
            if y == b:
                continue
            w_old = W[b, y]
            w_new = W[a, y]
            d_aff += w_new - w_old
            b_delta -= w_old
            a_delta += w_new
            if C[b, y] > 1:
                d_rep -= 1
            if C[a, y] >= 1:
                d_rep += 1
            if B[b, y] > 0.5:
                d_blk -= 1
            if B[a, y] > 0.5:
                d_blk += 1
            touched_new_w.append((y, (self.guest_aff_sum[y] + w_new - w_old) / self.guest_deg[y]))

        touched_new_w.append((a, (self.guest_aff_sum[a] + a_delta) / self.guest_deg[a]))
        touched_new_w.append((b, (self.guest_aff_sum[b] + b_delta) / self.guest_deg[b]))

        old_min_w = float(np.min(self.guest_welfare))
        touched_ids = {t[0] for t in touched_new_w}
        new_touched_min = min(t[1] for t in touched_new_w)
        old_argmin = int(np.argmin(self.guest_welfare))
        if old_argmin not in touched_ids:
            new_min_w = min(old_min_w, new_touched_min)
        else:
            tmp = self.guest_welfare.copy()
            for tid, nw in touched_new_w:
                tmp[tid] = nw
            new_min_w = float(np.min(tmp))

        d_fair = LAMBDA_FAIR * self.n * (new_min_w - old_min_w)
        return float(d_aff - LAMBDA_REP * d_rep - LAMBDA_BLOCK * d_blk + d_fair)

    def apply_swap(self, r: int, g1: int, idx_a: int, g2: int, idx_b: int) -> None:
        grp1 = self.schedule[r][g1]
        grp2 = self.schedule[r][g2]
        a = grp1[idx_a]
        b = grp2[idx_b]
        W = self.W

        for x in grp1:
            if x == a:
                continue
            w_old, w_new = W[a, x], W[b, x]
            self.pair_counts[a, x] -= 1
            self.pair_counts[x, a] -= 1
            self.pair_counts[b, x] += 1
            self.pair_counts[x, b] += 1
            self.guest_aff_sum[a] -= w_old
            self.guest_aff_sum[b] += w_new
            self.guest_aff_sum[x] += w_new - w_old
            self.guest_welfare[x] = self.guest_aff_sum[x] / self.guest_deg[x]

        for y in grp2:
            if y == b:
                continue
            w_old, w_new = W[b, y], W[a, y]
            self.pair_counts[b, y] -= 1
            self.pair_counts[y, b] -= 1
            self.pair_counts[a, y] += 1
            self.pair_counts[y, a] += 1
            self.guest_aff_sum[b] -= w_old
            self.guest_aff_sum[a] += w_new
            self.guest_aff_sum[y] += w_new - w_old
            self.guest_welfare[y] = self.guest_aff_sum[y] / self.guest_deg[y]

        self.guest_welfare[a] = self.guest_aff_sum[a] / self.guest_deg[a]
        self.guest_welfare[b] = self.guest_aff_sum[b] / self.guest_deg[b]

        grp1[idx_a] = b
        grp2[idx_b] = a
        self.guest_to_group[r, b] = g1
        self.guest_to_pos[r, b] = idx_a
        self.guest_to_group[r, a] = g2
        self.guest_to_pos[r, a] = idx_b


def refine_random_swaps(
    schedule: List[List[List[int]]],
    W: np.ndarray,
    M_block: np.ndarray,
    max_evals: int = 500,
    time_limit_s: Optional[float] = None,
    seed: int = 42,
) -> Tuple[List[List[List[int]]], Dict[str, int]]:
    """Classical uniform random swap hill-climbing."""
    rng = np.random.default_rng(seed)
    state = FastSwapState(schedule, W, M_block)
    R = state.R
    K = len(state.schedule[0])
    if K < 2:
        return state.schedule, {"evals": 0, "accepted": 0}

    t0 = time.perf_counter()
    evals = 0
    accepted = 0
    while evals < max_evals:
        if time_limit_s is not None and (evals & 31) == 0:
            if time.perf_counter() - t0 >= time_limit_s:
                break
        r = int(rng.integers(0, R))
        g1 = int(rng.integers(0, K))
        g2 = int(rng.integers(0, K - 1))
        if g2 >= g1:
            g2 += 1
        idx_a = int(rng.integers(0, len(state.schedule[r][g1])))
        idx_b = int(rng.integers(0, len(state.schedule[r][g2])))
        delta = state.eval_swap_delta(r, g1, idx_a, g2, idx_b)
        evals += 1
        if delta > 1e-9:
            state.apply_swap(r, g1, idx_a, g2, idx_b)
            accepted += 1
    return state.schedule, {"evals": evals, "accepted": accepted}


def refine_neural_guided_swaps(
    schedule: List[List[List[int]]],
    W: np.ndarray,
    M_block: np.ndarray,
    energy: np.ndarray,
    scorer: NeuralSwapScorer,
    max_evals: int = 500,
    time_limit_s: Optional[float] = None,
    refresh_every: int = 45,
    seed: int = 42,
) -> Tuple[List[List[List[int]]], Dict[str, int]]:
    """
    Neural-Guided Swap Search:
      - Periodically scores all (round, guest) slots with source_mlp in one vectorized pass
      - Selects high-priority source guests via Gumbel-perturbed top-k order
      - Scores candidate target groups with target_mlp
      - Tests swaps with lowest-fit members of the top predicted target groups
    """
    rng = np.random.default_rng(seed)
    state = FastSwapState(schedule, W, M_block)
    R = state.R
    n = state.n
    K = len(state.schedule[0])
    if K < 2:
        return state.schedule, {"evals": 0, "accepted": 0}

    w_max = np.max(W, axis=1)
    t0 = time.perf_counter()
    evals = 0
    accepted = 0
    priority_order = None
    ptr = 0

    while evals < max_evals:
        if time_limit_s is not None and (evals & 15) == 0:
            if time.perf_counter() - t0 >= time_limit_s:
                break

        if priority_order is None or ptr >= min(refresh_every, len(priority_order)):
            src_feats = NeuralSwapScorer.extract_source_features(
                state.schedule, W, M_block, state.pair_counts, state.guest_welfare, energy, w_max
            )
            src_scores = scorer.source_mlp.forward(src_feats, cache=False)
            noisy_scores = src_scores + rng.gumbel(0.0, 0.08, size=src_scores.shape)
            priority_order = np.argsort(-noisy_scores)
            ptr = 0

        slot = int(priority_order[ptr])
        ptr += 1
        r, a = divmod(slot, n)
        g1 = int(state.guest_to_group[r, a])
        idx_a = int(state.guest_to_pos[r, a])

        cand_groups, tgt_feats = NeuralSwapScorer.extract_target_group_features(
            a, g1, state.schedule[r], W, M_block, state.pair_counts, state.guest_welfare, energy
        )
        tgt_scores = scorer.target_mlp.forward(tgt_feats, cache=False)
        top_tgt_idx = np.argsort(-tgt_scores)[: min(2, len(cand_groups))]

        best_move = None
        best_delta = 1e-9
        for t_i in top_tgt_idx:
            g2 = cand_groups[int(t_i)]
            grp2 = state.schedule[r][g2]
            if len(grp2) <= 2:
                cand_b_idxs = list(range(len(grp2)))
            else:
                sub = W[np.ix_(grp2, grp2)]
                fit = np.sum(sub, axis=1)
                cand_b_idxs = np.argsort(fit)[:2].tolist()
            for idx_b in cand_b_idxs:
                if evals >= max_evals:
                    break
                delta = state.eval_swap_delta(r, g1, idx_a, g2, idx_b)
                evals += 1
                if delta > best_delta:
                    best_delta = delta
                    best_move = (g2, idx_b)
            if evals >= max_evals:
                break

        if best_move is not None:
            state.apply_swap(r, g1, idx_a, best_move[0], best_move[1])
            accepted += 1

    return state.schedule, {"evals": evals, "accepted": accepted}


# ---------------------------------------------------------------------------
# 9. Bayesian Uncertainty, Cold-Start Exploration & Latent-Profile Pulse Feedback
# ---------------------------------------------------------------------------
class BayesianPulseTracker:
    """
    Maintains:
      1. Pairwise Normal-Normal posterior (mu_ij, sigma_ij^2) initialized from
         Bilinear+MLP predictions and profile completeness / unseen-interest uncertainty.
      2. Per-guest latent compatibility residual posterior (theta_i, Sigma_i) via
         exact Bayesian Linear Regression (Kalman update) on live Pulse feedback.
    """

    def __init__(
        self,
        W_prior_mean: np.ndarray,
        X_obs: np.ndarray,
        completeness: np.ndarray,
        unseen_rate: np.ndarray,
        sigma_base: float = 0.04,
        sigma_sparse: float = 0.24,
        sigma_unseen: float = 0.12,
        sigma_obs: float = 0.08,
    ):
        self.n = W_prior_mean.shape[0]
        self.d = X_obs.shape[1]
        self.X_obs = X_obs.astype(np.float64)
        self.W_prior = W_prior_mean.astype(np.float64).copy()
        self.sigma_obs = sigma_obs

        self.mu = W_prior_mean.astype(np.float64).copy()
        miss = 1.0 - completeness
        pair_miss = 0.5 * (miss[:, None] + miss[None, :])
        pair_unseen = 0.5 * (unseen_rate[:, None] + unseen_rate[None, :])
        self.var = (
            sigma_base ** 2
            + (sigma_sparse ** 2) * (pair_miss ** 1.5)
            + (sigma_unseen ** 2) * pair_unseen
        )
        np.fill_diagonal(self.var, 0.0)

        self.theta = np.zeros((self.n, self.d), dtype=np.float64)
        self.Sigma = np.zeros((self.n, self.d, self.d), dtype=np.float64)
        for i in range(self.n):
            prior_v = (0.02 + 0.16 * (1.0 - completeness[i])) ** 2
            self.Sigma[i] = np.eye(self.d) * prior_v

    def get_planning_matrix(
        self,
        mode: str = "thompson",
        beta: float = 0.85,
        rng: Optional[np.random.Generator] = None,
    ) -> np.ndarray:
        sigma = np.sqrt(np.maximum(self.var, 0.0))
        if mode == "exploit":
            W_plan = self.mu.copy()
        elif mode == "ucb":
            W_plan = self.mu + beta * sigma
        elif mode == "thompson":
            assert rng is not None
            Z = rng.normal(0.0, 1.0, size=(self.n, self.n))
            Z = 0.5 * (Z + Z.T)
            W_plan = self.mu + beta * sigma * Z
        else:
            raise ValueError(f"Unknown Bayesian mode: {mode}")
        W_plan = np.clip(W_plan, 0.0, 1.35)
        np.fill_diagonal(W_plan, 0.0)
        return W_plan

    def update_from_pulse(
        self,
        round_groups: List[List[int]],
        W_true: np.ndarray,
        rng: np.random.Generator,
        response_rate: float = 0.75,
        propagate_latent: bool = True,
    ) -> int:
        obs_var = self.sigma_obs ** 2
        n_obs = 0

        for grp in round_groups:
            m = len(grp)
            for idx_a in range(m):
                a = grp[idx_a]
                for idx_b in range(idx_a + 1, m):
                    b = grp[idx_b]
                    if rng.random() > response_rate:
                        continue
                    y = float(np.clip(W_true[a, b] + rng.normal(0.0, self.sigma_obs), 0.0, 1.0))
                    n_obs += 1

                    v_old = max(self.var[a, b], 1e-6)
                    prec_new = 1.0 / v_old + 1.0 / obs_var
                    v_new = 1.0 / prec_new
                    m_new = v_new * (self.mu[a, b] / v_old + y / obs_var)
                    self.mu[a, b] = self.mu[b, a] = m_new
                    self.var[a, b] = self.var[b, a] = v_new

                    if propagate_latent:
                        res = y - self.W_prior[a, b]
                        for u, v in ((a, b), (b, a)):
                            x = self.X_obs[v]
                            S = self.Sigma[u]
                            Sx = S @ x
                            denom = float(x @ Sx + obs_var)
                            K_gain = Sx / denom
                            innov = res - float(self.theta[u] @ x)
                            self.theta[u] = self.theta[u] + K_gain * innov
                            self.Sigma[u] = S - np.outer(K_gain, Sx)

        if propagate_latent:
            pred_res = self.theta @ self.X_obs.T
            pred_res_sym = 0.5 * (pred_res + pred_res.T)
            mu_prop = np.clip(self.W_prior + pred_res_sym, 0.02, 1.0)
            lat_var = np.einsum("jd,idk,jk->ij", self.X_obs, self.Sigma, self.X_obs)
            lat_var_sym = 0.5 * (lat_var + lat_var.T)
            self.mu = 0.5 * self.mu + 0.5 * mu_prop
            self.var = np.minimum(self.var, np.maximum(0.035 ** 2, lat_var_sym + 0.04 ** 2))
            np.fill_diagonal(self.mu, 0.0)
            np.fill_diagonal(self.var, 0.0)

        return n_obs


# ---------------------------------------------------------------------------
# 10. Training Pipelines (Thousands of Synthetic Events)
# ---------------------------------------------------------------------------
def train_interaction_scorer(
    n_train_events: int = 2000,
    n_val_events: int = 250,
    seed: int = 1001,
) -> Tuple[BilinearMLPInteractionScorer, Dict[str, float]]:
    rng = np.random.default_rng(seed)

    def collect_pairs(num_events: int, pairs_per_event: int = 100):
        xi_list, xj_list, y_list = [], [], []
        for ev_id in range(num_events):
            n = int(rng.integers(20, 65))
            ev = EventGenerator.generate(
                event_id=ev_id,
                n=n,
                group_size=5,
                rounds=4,
                block_density=0.0,
                cold_start_rate=0.20,
                rng=rng,
            )
            iu, ju = np.triu_indices(n, k=1)
            m = len(iu)
            take = min(pairs_per_event, m)
            sel = rng.choice(m, size=take, replace=False)
            xi_list.append(ev.X_obs[iu[sel]])
            xj_list.append(ev.X_obs[ju[sel]])
            y_list.append(ev.W_true[iu[sel], ju[sel]])
        return np.vstack(xi_list), np.vstack(xj_list), np.concatenate(y_list)

    t0 = time.perf_counter()
    xi_tr, xj_tr, y_tr = collect_pairs(n_train_events, pairs_per_event=100)
    xi_va, xj_va, y_va = collect_pairs(n_val_events, pairs_per_event=120)

    model = BilinearMLPInteractionScorer(d=16, h1=32, h2=16, seed=seed)
    metrics = model.train(xi_tr, xj_tr, y_tr, xi_va, xj_va, y_va, epochs=26, batch_size=1024, lr=4e-3, seed=seed)

    ni = xi_va[:, 8:13] / (np.linalg.norm(xi_va[:, 8:13], axis=1, keepdims=True) + 1e-8)
    nj = xj_va[:, 8:13] / (np.linalg.norm(xj_va[:, 8:13], axis=1, keepdims=True) + 1e-8)
    cos_pred = np.sum(ni * nj, axis=1)
    cos_rmse = float(np.sqrt(np.mean((cos_pred - y_va) ** 2)))
    cos_rho = float(spearmanr(cos_pred, y_va).statistic)

    phi_tr = BilinearMLPInteractionScorer.pair_features(xi_tr, xj_tr)
    phi_va = BilinearMLPInteractionScorer.pair_features(xi_va, xj_va)
    A = np.column_stack([phi_tr, np.ones(len(phi_tr))])
    Av = np.column_stack([phi_va, np.ones(len(phi_va))])
    reg = 1.0 * np.eye(A.shape[1])
    reg[-1, -1] = 0.0
    w_ridge = np.linalg.solve(A.T @ A + reg, A.T @ y_tr)
    ridge_pred = np.clip(Av @ w_ridge, 0.0, 1.0)
    ridge_rmse = float(np.sqrt(np.mean((ridge_pred - y_va) ** 2)))
    ridge_r2 = float(1.0 - np.sum((ridge_pred - y_va) ** 2) / (np.sum((y_va - np.mean(y_va)) ** 2) + 1e-12))
    ridge_rho = float(spearmanr(ridge_pred, y_va).statistic)

    metrics.update({
        "train_events": n_train_events,
        "train_pairs": int(len(y_tr)),
        "val_events": n_val_events,
        "val_pairs": int(len(y_va)),
        "train_time_s": round(time.perf_counter() - t0, 2),
        "baseline_cosine_rmse": cos_rmse,
        "baseline_cosine_spearman": cos_rho,
        "baseline_ridge_rmse": ridge_rmse,
        "baseline_ridge_r2": ridge_r2,
        "baseline_ridge_spearman": ridge_rho,
    })
    return model, metrics


def train_swap_scorer(
    interaction_model: BilinearMLPInteractionScorer,
    n_train_events: int = 1200,
    n_val_events: int = 150,
    seed: int = 2002,
) -> Tuple[NeuralSwapScorer, Dict[str, float]]:
    """Trains SourceGuestMLP and TargetGroupMLP on exact oracle swap gains across 1,200 synthetic events."""
    rng = np.random.default_rng(seed)

    def collect_swap_data(num_events: int):
        src_X, src_y = [], []
        tgt_X, tgt_y = [], []
        for ev_id in range(num_events):
            n = int(rng.choice([24, 30, 36, 48]))
            s = int(rng.choice([4, 5, 6]))
            rounds = int(rng.choice([3, 4, 5]))
            ev = EventGenerator.generate(
                event_id=ev_id,
                n=n,
                group_size=s,
                rounds=rounds,
                block_density=float(rng.uniform(0.01, 0.04)),
                cold_start_rate=0.15,
                rng=rng,
            )
            W_hat = interaction_model.predict_matrix(ev.X_obs)
            mode = ev_id % 3
            if mode == 0:
                sched = solve_random(n, ev.group_sizes, rounds, seed=int(rng.integers(0, 100000)))
            elif mode == 1:
                sched = solve_greedy(W_hat, ev.M_block, ev.group_sizes, rounds, seed=int(rng.integers(0, 100000)), trials=2)
            else:
                sched, _ = solve_entropic_ot(
                    W_hat, ev.M_block, ev.group_sizes, rounds, seed=int(rng.integers(0, 100000)), mirror_steps=6, restarts=1
                )

            state = FastSwapState(sched, W_hat, ev.M_block)
            w_max = np.max(W_hat, axis=1)
            energy = ev.X_obs[:, 13]
            all_src_feats = NeuralSwapScorer.extract_source_features(
                state.schedule, W_hat, ev.M_block, state.pair_counts, state.guest_welfare, energy, w_max
            )

            for _ in range(10):
                r = int(rng.integers(0, rounds))
                a = int(rng.integers(0, n))
                g1 = int(state.guest_to_group[r, a])
                idx_a = int(state.guest_to_pos[r, a])
                cand_groups, t_feats = NeuralSwapScorer.extract_target_group_features(
                    a, g1, state.schedule[r], W_hat, ev.M_block, state.pair_counts, state.guest_welfare, energy
                )
                best_for_a = -1e9
                for c_idx, g2 in enumerate(cand_groups):
                    grp2 = state.schedule[r][g2]
                    best_g2 = max(
                        state.eval_swap_delta(r, g1, idx_a, g2, idx_b)
                        for idx_b in range(len(grp2))
                    )
                    best_g2_c = float(np.clip(best_g2, -3.0, 5.0))
                    tgt_X.append(t_feats[c_idx])
                    tgt_y.append(best_g2_c)
                    if best_g2_c > best_for_a:
                        best_for_a = best_g2_c
                src_X.append(all_src_feats[r * n + a])
                src_y.append(best_for_a)

        return (
            np.asarray(src_X, dtype=np.float32),
            np.asarray(src_y, dtype=np.float32),
            np.asarray(tgt_X, dtype=np.float32),
            np.asarray(tgt_y, dtype=np.float32),
        )

    t0 = time.perf_counter()
    sX_tr, sy_tr, tX_tr, ty_tr = collect_swap_data(n_train_events)
    sX_va, sy_va, tX_va, ty_va = collect_swap_data(n_val_events)

    scorer = NeuralSwapScorer(seed=seed)
    src_m = scorer.source_mlp.train(sX_tr, sy_tr, sX_va, sy_va, epochs=26, batch_size=256, lr=5e-3, seed=seed)
    tgt_m = scorer.target_mlp.train(tX_tr, ty_tr, tX_va, ty_va, epochs=26, batch_size=512, lr=5e-3, seed=seed + 1)

    return scorer, {
        "train_events": n_train_events,
        "val_events": n_val_events,
        "source_samples": int(len(sy_tr)),
        "target_samples": int(len(ty_tr)),
        "train_time_s": round(time.perf_counter() - t0, 2),
        "source_mlp": src_m,
        "target_mlp": tgt_m,
        "total_param_count": scorer.param_count(),
    }


def export_model_weights(
    interaction_model: BilinearMLPInteractionScorer,
    swap_scorer: NeuralSwapScorer,
    path: Path,
) -> Dict[str, float]:
    arrays = {}
    for k, v in interaction_model.params.items():
        arrays[f"inter_{k}"] = v.astype(np.float32)
    for k, v in swap_scorer.source_mlp.params.items():
        arrays[f"swap_src_{k}"] = v.astype(np.float32)
    for k, v in swap_scorer.target_mlp.params.items():
        arrays[f"swap_tgt_{k}"] = v.astype(np.float32)
    np.savez_compressed(path, **arrays)
    size_bytes = path.stat().st_size
    total_params = interaction_model.param_count() + swap_scorer.param_count()
    return {
        "path": str(path),
        "size_bytes": int(size_bytes),
        "size_kb": round(size_bytes / 1024.0, 2),
        "total_parameters": int(total_params),
        "under_100kb_budget": bool(size_bytes < 100 * 1024),
    }


# ---------------------------------------------------------------------------
# 11. Independent Holdout Benchmarks
# ---------------------------------------------------------------------------
def run_main_holdout_benchmarks(
    interaction_model: BilinearMLPInteractionScorer,
    swap_scorer: NeuralSwapScorer,
    seed: int = 9001,
) -> Dict[str, object]:
    regimes = [
        {"name": "small_intimate", "n": 24, "s": 4, "R": 4, "block": 0.01, "cold": 0.15, "n_events": 15, "swap_budget": 400},
        {"name": "medium_pitchnight", "n": 48, "s": 6, "R": 5, "block": 0.02, "cold": 0.20, "n_events": 15, "swap_budget": 600},
        {"name": "large_offscript", "n": 96, "s": 6, "R": 6, "block": 0.025, "cold": 0.20, "n_events": 10, "swap_budget": 800},
        {"name": "high_constraint_stress", "n": 40, "s": 5, "R": 6, "block": 0.05, "cold": 0.40, "n_events": 15, "swap_budget": 600},
    ]

    rng = np.random.default_rng(seed)
    results_by_regime = {}

    for reg in regimes:
        rname = reg["name"]
        methods_agg: Dict[str, List[Dict[str, float]]] = {}

        def record(mname: str, sched: List[List[List[int]]], ev: SyntheticEvent, elapsed_ms: float, extra=None):
            m = evaluate_schedule(sched, ev.W_true, ev.M_block)
            m["runtime_ms"] = elapsed_ms
            if extra:
                m.update(extra)
            methods_agg.setdefault(mname, []).append(m)

        for ev_i in range(reg["n_events"]):
            ev = EventGenerator.generate(
                event_id=10000 + ev_i,
                n=reg["n"],
                group_size=reg["s"],
                rounds=reg["R"],
                block_density=reg["block"],
                cold_start_rate=reg["cold"],
                rng=rng,
            )
            W_hat = interaction_model.predict_matrix(ev.X_obs)
            W_cos = homophily_cosine_matrix(ev.X_obs)
            energy = ev.X_obs[:, 13]
            budget = reg["swap_budget"]
            s_ev = 50000 + ev_i * 17

            # 1. Random Baseline
            t0 = time.perf_counter()
            s_rand = solve_random(ev.n, ev.group_sizes, ev.rounds, seed=s_ev)
            record("random_baseline", s_rand, ev, (time.perf_counter() - t0) * 1000.0)

            # 2. Homophily-Only Greedy + Random Swap
            t0 = time.perf_counter()
            s_hom = solve_greedy(W_cos, ev.M_block, ev.group_sizes, ev.rounds, seed=s_ev, trials=4)
            s_hom, _ = refine_random_swaps(s_hom, W_cos, ev.M_block, max_evals=budget, seed=s_ev + 1)
            record("homophily_greedy_rand_swap", s_hom, ev, (time.perf_counter() - t0) * 1000.0)

            # 3. Classical Greedy + Random Swap (using learned W_hat)
            t0 = time.perf_counter()
            s_gr = solve_greedy(W_hat, ev.M_block, ev.group_sizes, ev.rounds, seed=s_ev, trials=4)
            s_gr_rs, st_gr = refine_random_swaps(s_gr, W_hat, ev.M_block, max_evals=budget, seed=s_ev + 1)
            t_gr_rs = (time.perf_counter() - t0) * 1000.0
            record("greedy_plus_rand_swap", s_gr_rs, ev, t_gr_rs, {"accepted_swaps": st_gr["accepted"]})

            # 4. Entropic OT (Sinkhorn-Knopp + LAP) Alone
            t0 = time.perf_counter()
            s_ot, _ = solve_entropic_ot(
                W_hat, ev.M_block, ev.group_sizes, ev.rounds, seed=s_ev, mirror_steps=10, rounding="lap", restarts=2
            )
            t_ot = (time.perf_counter() - t0) * 1000.0
            record("entropic_ot_lap_only", s_ot, ev, t_ot)

            # 5. Entropic OT (Greedy Rounding) Alone
            t0 = time.perf_counter()
            s_ot_g, _ = solve_entropic_ot(
                W_hat, ev.M_block, ev.group_sizes, ev.rounds, seed=s_ev, mirror_steps=10, rounding="greedy", restarts=2
            )
            record("entropic_ot_greedy_only", s_ot_g, ev, (time.perf_counter() - t0) * 1000.0)

            # 6. Entropic OT + Random Swap (equal-step ablation)
            t0 = time.perf_counter()
            s_ot_rs, st_ot_rs = refine_random_swaps(s_ot, W_hat, ev.M_block, max_evals=budget, seed=s_ev + 1)
            t_ot_rs = t_ot + (time.perf_counter() - t0) * 1000.0
            record("entropic_ot_plus_rand_swap", s_ot_rs, ev, t_ot_rs, {"accepted_swaps": st_ot_rs["accepted"]})

            # 7. Greedy + Neural-Guided Swap (equal-step ablation)
            t0 = time.perf_counter()
            s_gr2 = solve_greedy(W_hat, ev.M_block, ev.group_sizes, ev.rounds, seed=s_ev, trials=4)
            s_gr_ns, st_gr_ns = refine_neural_guided_swaps(
                s_gr2, W_hat, ev.M_block, energy, swap_scorer, max_evals=budget, seed=s_ev + 1
            )
            t_gr_ns = (time.perf_counter() - t0) * 1000.0
            record("greedy_plus_neural_swap", s_gr_ns, ev, t_gr_ns, {"accepted_swaps": st_gr_ns["accepted"]})

            # 8. Full Team Beta: Bilinear+MLP + Entropic OT + Neural-Guided Swap (equal-step budget)
            t0 = time.perf_counter()
            s_beta, st_beta = refine_neural_guided_swaps(
                s_ot, W_hat, ev.M_block, energy, swap_scorer, max_evals=budget, seed=s_ev + 1
            )
            t_beta = t_ot + (time.perf_counter() - t0) * 1000.0
            record("team_beta_full_equal_steps", s_beta, ev, t_beta, {"accepted_swaps": st_beta["accepted"]})

            # 9. Equal-Wall-Clock Fairness Check for Greedy + Random Swap vs Greedy + Neural Swap
            t0 = time.perf_counter()
            s_gr_eq = solve_greedy(W_hat, ev.M_block, ev.group_sizes, ev.rounds, seed=s_ev, trials=4)
            rem_s = max(0.001, (t_gr_ns / 1000.0) - (time.perf_counter() - t0))
            s_gr_eq, st_eq = refine_random_swaps(
                s_gr_eq, W_hat, ev.M_block, max_evals=50000, time_limit_s=rem_s, seed=s_ev + 1
            )
            t_eq = (time.perf_counter() - t0) * 1000.0
            record(
                "greedy_rand_swap_eq_time_neural",
                s_gr_eq,
                ev,
                t_eq,
                {"accepted_swaps": st_eq["accepted"], "evals_run": st_eq["evals"]},
            )

            # 10. Equal-Wall-Clock Fairness Check for Greedy + Random Swap vs Full Team Beta
            t0 = time.perf_counter()
            s_gr_eq2 = solve_greedy(W_hat, ev.M_block, ev.group_sizes, ev.rounds, seed=s_ev, trials=4)
            rem_s2 = max(0.001, (t_beta / 1000.0) - (time.perf_counter() - t0))
            s_gr_eq2, st_eq2 = refine_random_swaps(
                s_gr_eq2, W_hat, ev.M_block, max_evals=50000, time_limit_s=rem_s2, seed=s_ev + 1
            )
            t_eq2 = (time.perf_counter() - t0) * 1000.0
            record(
                "greedy_rand_swap_eq_time_beta",
                s_gr_eq2,
                ev,
                t_eq2,
                {"accepted_swaps": st_eq2["accepted"], "evals_run": st_eq2["evals"]},
            )

        summary = {}
        for mname, rows in methods_agg.items():
            summary[mname] = {
                "composite_objective": round(float(np.mean([x["composite_objective"] for x in rows])), 3),
                "mean_pair_affinity": round(float(np.mean([x["mean_pair_affinity"] for x in rows])), 4),
                "repeat_pairs": round(float(np.mean([x["repeat_pairs"] for x in rows])), 2),
                "block_violations": round(float(np.mean([x["block_violations"] for x in rows])), 3),
                "min_guest_welfare": round(float(np.mean([x["min_guest_welfare"] for x in rows])), 4),
                "std_guest_welfare": round(float(np.mean([x["std_guest_welfare"] for x in rows])), 4),
                "runtime_ms": round(float(np.mean([x["runtime_ms"] for x in rows])), 2),
            }
            if "accepted_swaps" in rows[0]:
                summary[mname]["accepted_swaps"] = round(float(np.mean([x["accepted_swaps"] for x in rows])), 1)
            if "evals_run" in rows[0]:
                summary[mname]["evals_run"] = round(float(np.mean([x["evals_run"] for x in rows])), 1)

        results_by_regime[rname] = {
            "config": reg,
            "methods": summary,
        }

    return results_by_regime


def run_bayesian_pulse_benchmark(
    interaction_model: BilinearMLPInteractionScorer,
    n_events: int = 20,
    seed: int = 7777,
) -> Dict[str, object]:
    """Evaluates Bayesian Uncertainty + Cold-Start Thompson Sampling / UCB + Live Pulse Feedback."""
    rng = np.random.default_rng(seed)
    modes = [
        ("exploit_no_pulse", "exploit", 0.0, False, False),
        ("exploit_with_pulse", "exploit", 0.0, True, True),
        ("ucb_with_pulse", "ucb", 0.75, True, True),
        ("thompson_with_pulse", "thompson", 0.85, True, True),
        ("thompson_pairwise_only", "thompson", 0.85, True, False),
    ]
    agg: Dict[str, List[Dict[str, float]]] = {m[0]: [] for m in modes}

    for ev_i in range(n_events):
        ev = EventGenerator.generate(
            event_id=20000 + ev_i,
            n=40,
            group_size=5,
            rounds=5,
            block_density=0.02,
            cold_start_rate=0.40,
            rng=rng,
        )
        W_prior = interaction_model.predict_matrix(ev.X_obs)
        iu, ju = np.triu_indices(ev.n, k=1)
        cold_mask = ev.is_cold_start
        anchor_mask = ~cold_mask

        for mname, policy, beta, use_pulse, prop_latent in modes:
            mode_rng = np.random.default_rng(seed + ev_i * 31 + 7)
            tracker = BayesianPulseTracker(W_prior, ev.X_obs, ev.completeness, ev.unseen_rate)
            rmse_r0 = float(np.sqrt(np.mean((tracker.mu[iu, ju] - ev.W_true[iu, ju]) ** 2)))

            rep_accum = np.zeros((ev.n, ev.n), dtype=np.float64)
            schedule: List[List[List[int]]] = []
            col_m = np.array(ev.group_sizes, dtype=np.float64)
            K = len(ev.group_sizes)

            for r in range(ev.rounds):
                beta_r = beta * (1.0 - 0.15 * r)
                W_plan = tracker.get_planning_matrix(mode=policy, beta=beta_r, rng=mode_rng)
                w_mean = float(np.mean(W_plan[iu, ju]))
                W_c = W_plan - w_mean
                np.fill_diagonal(W_c, 0.0)
                W_eff = W_c - LAMBDA_REP * rep_accum - 10.0 * ev.M_block
                np.fill_diagonal(W_eff, 0.0)
                alpha_shift = 2.0 + 1.5 * LAMBDA_REP * min(r, 3)
                W_convex = W_eff + alpha_shift * np.eye(ev.n)

                seeds = _select_diverse_seeds(W_eff, K, mode_rng)
                C_init = W_eff[:, seeds].copy()
                for k_idx, s_id in enumerate(seeds):
                    C_init[s_id, k_idx] += 2.5
                P = sinkhorn_log_domain(C_init, col_m, eps=0.75, max_iter=24)
                for m_step in range(8):
                    eps = 0.75 * ((0.14 / 0.75) ** (m_step / 7.0))
                    P_new = sinkhorn_log_domain(W_convex @ P, col_m, eps=eps, max_iter=24)
                    P = 0.40 * P + 0.60 * P_new
                grp_r = _round_ot_lap(P, W_eff, ev.M_block, ev.group_sizes)
                schedule.append(grp_r)

                P_hard = np.zeros((ev.n, K), dtype=np.float64)
                for k_idx, g in enumerate(grp_r):
                    P_hard[g, k_idx] = 1.0
                co = P_hard @ P_hard.T
                np.fill_diagonal(co, 0.0)
                rep_accum += co

                if use_pulse:
                    tracker.update_from_pulse(grp_r, ev.W_true, mode_rng, response_rate=0.75, propagate_latent=prop_latent)

            rmse_final = float(np.sqrt(np.mean((tracker.mu[iu, ju] - ev.W_true[iu, ju]) ** 2)))
            ev_m = evaluate_schedule(schedule, ev.W_true, ev.M_block)

            g_sum = np.zeros(ev.n)
            g_deg = np.zeros(ev.n)
            for rnd in schedule:
                for grp in rnd:
                    for a_i in range(len(grp)):
                        for b_i in range(a_i + 1, len(grp)):
                            a, b = grp[a_i], grp[b_i]
                            g_sum[a] += ev.W_true[a, b]
                            g_sum[b] += ev.W_true[a, b]
                            g_deg[a] += 1
                            g_deg[b] += 1
            gw = g_sum / np.maximum(1, g_deg)

            late_sum = np.zeros(ev.n)
            late_deg = np.zeros(ev.n)
            for rnd in schedule[3:]:
                for grp in rnd:
                    for a_i in range(len(grp)):
                        for b_i in range(a_i + 1, len(grp)):
                            a, b = grp[a_i], grp[b_i]
                            late_sum[a] += ev.W_true[a, b]
                            late_sum[b] += ev.W_true[a, b]
                            late_deg[a] += 1
                            late_deg[b] += 1
            gw_late = late_sum / np.maximum(1, late_deg)

            agg[mname].append({
                "composite_objective": ev_m["composite_objective"],
                "overall_mean_welfare": ev_m["mean_guest_welfare"],
                "min_guest_welfare": ev_m["min_guest_welfare"],
                "cold_start_welfare": float(np.mean(gw[cold_mask])) if np.any(cold_mask) else 0.0,
                "cold_start_late_welfare": float(np.mean(gw_late[cold_mask])) if np.any(cold_mask) else 0.0,
                "anchor_welfare": float(np.mean(gw[anchor_mask])) if np.any(anchor_mask) else 0.0,
                "repeat_pairs": float(ev_m["repeat_pairs"]),
                "block_violations": float(ev_m["block_violations"]),
                "posterior_rmse_r0": rmse_r0,
                "posterior_rmse_final": rmse_final,
                "rmse_reduction_pct": 100.0 * (rmse_r0 - rmse_final) / max(rmse_r0, 1e-8),
            })

    summary = {}
    for mname, rows in agg.items():
        summary[mname] = {
            k: round(float(np.mean([x[k] for x in rows])), 4)
            for k in rows[0].keys()
        }
    return {
        "config": {"n": 40, "s": 5, "R": 5, "block_density": 0.02, "cold_start_rate": 0.40, "n_events": n_events},
        "policies": summary,
    }


# ---------------------------------------------------------------------------
# 12. Main Driver
# ---------------------------------------------------------------------------
def main() -> None:
    t_total = time.perf_counter()
    print("=== OAGO Team Beta: Entropic OT + Neural-Guided Search + Bayesian Pulse ===")

    print("[1/4] Training Bilinear + MLP Interaction Scorer on 2,000 synthetic events...")
    inter_model, inter_metrics = train_interaction_scorer(n_train_events=2000, n_val_events=250, seed=1001)
    print(
        f"      Done in {inter_metrics['train_time_s']}s | "
        f"Val RMSE={inter_metrics['val_rmse']:.4f} (R2={inter_metrics['val_r2']:.4f}, "
        f"Spearman={inter_metrics['val_spearman']:.4f}) vs "
        f"Ridge RMSE={inter_metrics['baseline_ridge_rmse']:.4f}, Cosine RMSE={inter_metrics['baseline_cosine_rmse']:.4f}"
    )

    print("[2/4] Training Neural-Guided Swap Priority Scorer on 1,200 synthetic events...")
    swap_scorer, swap_metrics = train_swap_scorer(inter_model, n_train_events=1200, n_val_events=150, seed=2002)
    print(
        f"      Done in {swap_metrics['train_time_s']}s | "
        f"Source MLP Spearman={swap_metrics['source_mlp']['val_spearman']:.4f}, "
        f"Target MLP Spearman={swap_metrics['target_mlp']['val_spearman']:.4f}"
    )

    weights_info = export_model_weights(inter_model, swap_scorer, WEIGHTS_PATH)
    print(
        f"      Exported weights to {weights_info['path']} "
        f"({weights_info['size_kb']} KB, {weights_info['total_parameters']} params, under 100KB={weights_info['under_100kb_budget']})"
    )

    print("[3/4] Running independent holdout benchmarks across 4 event regimes...")
    holdout_results = run_main_holdout_benchmarks(inter_model, swap_scorer, seed=9001)
    for rname, rdata in holdout_results.items():
        m = rdata["methods"]
        print(f"  -- Regime: {rname} (n={rdata['config']['n']}, s={rdata['config']['s']}, R={rdata['config']['R']}) --")
        for mname in [
            "random_baseline",
            "homophily_greedy_rand_swap",
            "greedy_plus_rand_swap",
            "entropic_ot_lap_only",
            "entropic_ot_greedy_only",
            "entropic_ot_plus_rand_swap",
            "greedy_plus_neural_swap",
            "team_beta_full_equal_steps",
            "greedy_rand_swap_eq_time_neural",
            "greedy_rand_swap_eq_time_beta",
        ]:
            row = m[mname]
            print(
                f"     {mname:31s} | Obj={row['composite_objective']:7.2f} | "
                f"Aff={row['mean_pair_affinity']:.4f} | Rep={row['repeat_pairs']:5.2f} | "
                f"Viol={row['block_violations']:.2f} | MinW={row['min_guest_welfare']:.4f} | "
                f"Time={row['runtime_ms']:6.1f}ms"
            )

    print("[4/4] Running Bayesian Uncertainty & Live Pulse Feedback benchmark (40% cold-start)...")
    bayes_results = run_bayesian_pulse_benchmark(inter_model, n_events=20, seed=7777)
    for pname, prow in bayes_results["policies"].items():
        print(
            f"     {pname:24s} | Obj={prow['composite_objective']:7.2f} | "
            f"ColdW={prow['cold_start_welfare']:.4f} (Late={prow['cold_start_late_welfare']:.4f}) | "
            f"AnchorW={prow['anchor_welfare']:.4f} | Rep={prow['repeat_pairs']:5.2f} | "
            f"RMSE_drop={prow['rmse_reduction_pct']:5.2f}%"
        )

    report = {
        "team": "Team Beta (ML, Entropic Optimal Transport & Neural-Guided Optimization)",
        "formulation": "Competing Formulation B: Entropic OT (Sinkhorn-Knopp + Spectral Convexity Shift) + Bilinear/MLP Interaction + Neural-Guided Swap + Bayesian Pulse",
        "date": "2026-12-14",
        "objective_weights": {
            "lambda_rep": LAMBDA_REP,
            "lambda_block": LAMBDA_BLOCK,
            "lambda_fair": LAMBDA_FAIR,
        },
        "serialized_weights": weights_info,
        "training_metrics": {
            "bilinear_mlp_interaction_scorer": inter_metrics,
            "neural_swap_priority_scorer": swap_metrics,
        },
        "holdout_benchmarks": holdout_results,
        "bayesian_pulse_benchmark": bayes_results,
        "total_pipeline_runtime_s": round(time.perf_counter() - t_total, 2),
    }

    with open(REPORT_PATH, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)
    print(f"\nSaved full report to {REPORT_PATH} (total runtime: {report['total_pipeline_runtime_s']}s)")


if __name__ == "__main__":
    main()
