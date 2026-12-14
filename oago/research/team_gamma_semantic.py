#!/usr/bin/env python3
"""
Team Gamma — Dynamic Semantic & Complementarity Engine (Zero-Retrain Hypergraph)
OAGO (Offscript Adaptive Graph Optimizer) Independent Parallel Research Programme.

Architecture:
  (a) Morphological & Subword Character n-gram Spectral Hashing (CountSketch + phonetic folding)
  (b) Compact Semantic Concept Manifold (32 domains, 460+ terms including Ghanaian/African
      cultural & tech ecosystems + global interests, compressed into a low-rank orthogonal basis)
  (c) Online Incremental Co-Occurrence Hypergraph Diffusion (Zero-Retrain Learning in O(|E|*d))
  (d) Asymmetric Complementarity Kernel + Bayesian Smoothed IDF + Vectorized IDF-Weighted
      Soft Optimal Transport (Sinkhorn-Knopp EMD on tag sets)
  (e) Fast Sub-Quadratic Retrieval (Low-Rank BLAS & Inverted-Index/SimHash LSH + Vectorized
      Top-M Sinkhorn Reranking) beating O(n^2) pairwise tag comparison by 10x-100x+.
"""

from __future__ import annotations

import gzip
import hashlib
import json
import math
import os
import random
import re
import subprocess
import time
import tracemalloc
import unicodedata
from collections import Counter, defaultdict
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np
from scipy import sparse


# =============================================================================
# 1. Exact Baseline Port of pitchnight/pass/compatibility.mjs
# =============================================================================

OFFSCRIPT_FAMILIES = [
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

OFFSCRIPT_TOPIC: Dict[str, int] = {
    term: idx for idx, fam in enumerate(OFFSCRIPT_FAMILIES) for term in fam
}

OFFSCRIPT_ALIAS: Dict[str, str] = {
    "ui ux": "design",
    "ui/ux": "design",
    "film": "movies",
    "soccer": "football",
    "start-ups": "startups",
}


def offscript_norm(x: Any) -> str:
    t = unicodedata.normalize("NFKC", str(x)).strip().lower()
    t = re.sub(r"\s+", " ", t)
    return OFFSCRIPT_ALIAS.get(t, t)


def offscript_tags(xs: Any) -> List[str]:
    if not isinstance(xs, list):
        return []
    seen = set()
    out = []
    for t in [s for s in xs if isinstance(s, str) and len(s) <= 40][:12]:
        nt = offscript_norm(t)
        if nt and nt not in seen:
            seen.add(nt)
            out.append(nt)
    return out


def offscript_rel(a: str, b: str) -> float:
    if a == b:
        return 1.0
    ta = OFFSCRIPT_TOPIC.get(a)
    if ta is not None and ta == OFFSCRIPT_TOPIC.get(b):
        return 0.6
    return 0.0


class OffscriptBaselineEngine:
    """Faithful Python port of pitchnight/pass/compatibility.mjs."""

    def __init__(self, people: Sequence[Dict[str, Any]]):
        self.n = len(people)
        self.lists = [offscript_tags(p.get("interests", [])) for p in people]
        freq: Counter = Counter()
        for lst in self.lists:
            for t in lst:
                freq[t] += 1
        self.weights = {
            t: 1.0 + math.log((self.n + 1) / (f + 1)) for t, f in freq.items()
        }
        sig_ids: Dict[str, int] = {}
        self.signatures: List[int] = []
        for lst in self.lists:
            s = json.dumps(lst)
            if s not in sig_ids:
                sig_ids[s] = len(sig_ids)
            self.signatures.append(sig_ids[s])
        self.stride = max(1, len(sig_ids))
        self.cache: Dict[int, float] = {}

    def compare(self, i: int, j: int) -> float:
        A, B = self.lists[i], self.lists[j]
        if not A or not B:
            return 0.0
        w = self.weights
        edges = []
        for a in A:
            wa = w.get(a, 0.0)
            for b in B:
                r = offscript_rel(a, b)
                if r > 0.0:
                    wb = w.get(b, 0.0)
                    edges.append((min(wa, wb) * r, r, a, b))
        edges.sort(key=lambda e: (-e[0], -e[1], e[2], e[3]))
        ua, ub = set(), set()
        common = 0.0
        for ew, _, a, b in edges:
            if a not in ua and b not in ub:
                ua.add(a)
                ub.add(b)
                common += ew
        total = sum(w.get(t, 0.0) for t in A) + sum(w.get(t, 0.0) for t in B) - common
        return common / total if total > 0.0 else 0.0

    def score(self, i: int, j: int) -> float:
        if not self.lists[i] or not self.lists[j]:
            return 0.0
        k = self.signatures[i] * self.stride + self.signatures[j]
        v = self.cache.get(k)
        if v is None:
            v = self.compare(i, j)
            self.cache[k] = v
        return v

    def top_k_for_all(self, k: int = 8) -> List[List[Tuple[int, float]]]:
        n = self.n
        res: List[List[Tuple[int, float]]] = []
        for i in range(n):
            scored = [(j, self.score(i, j)) for j in range(n) if j != i]
            scored.sort(key=lambda x: (-x[1], x[0]))
            res.append(scored[:k])
        return res


def verify_baseline_against_node(repo_root: str) -> Dict[str, Any]:
    """Verify Python OffscriptBaselineEngine matches pitchnight/pass/compatibility.mjs."""
    sample_people = [
        {"id": "p0", "interests": ["Finance", "ui/ux", "afrobeats", "chess"]},
        {"id": "p1", "interests": ["accounting", "graphic design", "amapiano"]},
        {"id": "p2", "interests": ["soccer", "start-ups", "film", "jollof debate"]},
        {"id": "p3", "interests": ["football", "entrepreneurship", "cinema", "photography"]},
        {"id": "p4", "interests": ["fotography", "agritech", "prompt engineering"]},
    ]
    py_engine = OffscriptBaselineEngine(sample_people)
    py_scores = [
        [py_engine.score(i, j) for j in range(len(sample_people))]
        for i in range(len(sample_people))
    ]
    js_code = (
        f"import {{ compatibilityGraph }} from '{repo_root}/pass/compatibility.mjs';\n"
        f"const people = {json.dumps(sample_people)};\n"
        f"const g = compatibilityGraph(people, () => true);\n"
        f"const out = people.map((_, i) => people.map((__, j) => g.score(i, j)));\n"
        f"console.log(JSON.stringify(out));\n"
    )
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", js_code],
        capture_output=True,
        text=True,
        check=True,
    )
    js_scores = json.loads(proc.stdout.strip())
    max_diff = 0.0
    for i in range(len(sample_people)):
        for j in range(len(sample_people)):
            max_diff = max(max_diff, abs(py_scores[i][j] - js_scores[i][j]))
    return {"verified": max_diff < 1e-12, "max_abs_diff": max_diff}


# =============================================================================
# 2. Compact Semantic Concept Manifold (32 Domains, 460+ Terms, Orthogonal Basis)
# =============================================================================

DOMAIN_ONTOLOGY: Dict[str, List[str]] = {
    "software_dev": [
        "technology", "software engineering", "coding", "web development", "programming",
        "backend", "frontend", "fullstack", "devops", "cloud computing", "open source",
        "mobile apps", "python", "javascript", "typescript", "rust", "systems design",
        "apis", "developer tools", "distributed systems",
    ],
    "ai_ml": [
        "ai", "artificial intelligence", "machine learning", "deep learning", "llms",
        "prompt engineering", "generative ai", "nlp", "computer vision", "ai agents",
        "ai safety", "mlops", "robotics", "neural networks", "voice ai",
    ],
    "data_science": [
        "data science", "analytics", "data engineering", "statistics", "bi",
        "quantitative research", "econometrics", "forecasting", "visualization",
        "sql", "big data", "experimentation", "causal inference",
    ],
    "cybersecurity_web3": [
        "cybersecurity", "infosec", "privacy", "cryptography", "blockchain", "web3",
        "defi", "crypto", "smart contracts", "digital identity", "ethical hacking",
        "zero knowledge",
    ],
    "hardware_iot": [
        "hardware", "iot", "embedded systems", "electronics", "3d printing", "drones",
        "maker culture", "arduino", "raspberry pi", "smart home", "wearables",
        "semiconductors", "mechatronics",
    ],
    "ux_product_design": [
        "ux", "ui", "ui/ux", "ui ux", "ux research", "product design", "user research",
        "interaction design", "design systems", "prototyping", "figma", "usability",
        "service design", "human centered design", "product management", "ai product design",
    ],
    "visual_brand_design": [
        "design", "graphic design", "typography", "illustration", "brand identity",
        "branding", "motion graphics", "packaging design", "creative direction",
        "visual arts", "poster design", "editorial design", "3d art", "calligraphy",
    ],
    "architecture_spatial": [
        "architecture", "interior design", "urban planning", "sustainable architecture",
        "industrial design", "furniture design", "landscape design", "real estate design",
        "spatial design", "smart cities",
    ],
    "startups_vc": [
        "business", "entrepreneurship", "startups", "start-ups", "small business",
        "venture capital", "angel investing", "indie hacking", "bootstrapping",
        "founder life", "saas", "pitching", "accelerators", "micro saas",
        "africa tech", "startup ecosystem", "fundraising", "solopreneur",
    ],
    "fintech_finance": [
        "finance", "accounting", "investment banking", "actuarial science", "economics",
        "financial planning", "fintech", "mobile money", "momo", "payments",
        "wealth management", "personal finance", "investing", "stock market",
        "microfinance", "insurtech", "remittances", "banking", "treasury",
    ],
    "marketing_growth": [
        "marketing", "growth hacking", "digital marketing", "seo", "copywriting",
        "content strategy", "brand strategy", "social media", "storytelling",
        "pr", "creator economy", "community building", "performance marketing", "sales",
    ],
    "operations_strategy": [
        "strategy", "consulting", "operations", "supply chain", "logistics",
        "project management", "leadership", "management", "hr", "talent",
        "organizational design", "b2b", "ecommerce", "retail",
    ],
    "afrobeats_african_music": [
        "afrobeats", "amapiano", "highlife", "hiplife", "azonto", "alte", "afropop",
        "afrofusion", "ghana music", "west african music", "palm wine music",
        "afro house", "afro soul", "drill", "asakaa",
    ],
    "global_music_prod": [
        "music", "songwriting", "music production", "singing", "djing", "beatmaking",
        "jazz", "hip hop", "r&b", "soul", "live music", "vinyl", "guitar", "piano",
        "audio engineering", "concerts", "indie music", "electronic music",
    ],
    "podcasts_audio": [
        "podcasts", "podcasting", "radio", "audio storytelling", "voice acting",
        "audiobooks", "sound design", "spoken word", "broadcasting", "media",
    ],
    "african_global_cinema": [
        "movies", "filmmaking", "cinema", "screenwriting", "film", "ghanaian cinema",
        "ghallywood", "nollywood", "african cinema", "documentaries", "directing",
        "cinematography", "video editing", "animation", "short films", "tv series",
        "anime", "theatre",
    ],
    "photography_visuals": [
        "photography", "portrait photography", "photo editing", "photojournalism",
        "street photography", "film photography", "analog photography", "drone photography",
        "fashion photography", "visual storytelling", "videography", "lightroom",
    ],
    "writing_literature": [
        "books", "reading", "fiction", "literature", "creative writing", "poetry",
        "essays", "journalism", "nonfiction", "african literature", "book club",
        "blogging", "newsletters", "publishing", "philosophy", "history",
    ],
    "fashion_style": [
        "fashion", "clothing design", "streetwear", "styling", "textiles", "kente",
        "african fashion", "sustainable fashion", "sneakers", "thrifting", "tailoring",
        "accessories", "luxury fashion", "menswear", "womenswear",
    ],
    "west_african_food": [
        "jollof", "jollof debate", "ghanaian food", "waakye", "kelewele", "banku",
        "fufu", "suya", "street food", "west african cuisine", "palm wine",
        "local eats", "chop bar", "spicy food",
    ],
    "culinary_coffee": [
        "food", "cooking", "baking", "culinary arts", "specialty coffee", "coffee",
        "mixology", "wine", "fine dining", "foodie", "pastry", "fermentation",
        "plant based", "vegan cooking", "restaurants", "tea",
    ],
    "travel_hospitality": [
        "travel", "tourism", "hospitality", "sightseeing", "slow travel", "solo travel",
        "backpacking", "digital nomad", "road trips", "ecotourism", "cultural tourism",
        "detty december", "accra nightlife", "boutique hotels", "aviation",
    ],
    "pan_african_culture": [
        "ghanaian culture", "pan africanism", "diaspora", "heritage", "art galleries",
        "museums", "contemporary african art", "accra arts", "kumasi culture",
        "festivals", "chale wote", "languages", "twi", "cultural exchange",
    ],
    "football_team_sports": [
        "sports", "football", "soccer", "basketball", "premier league", "black stars",
        "volleyball", "rugby", "cricket", "handball", "fantasy football", "athletics",
    ],
    "racket_outdoor_sports": [
        "padel", "tennis", "pickleball", "badminton", "table tennis", "golf",
        "hiking", "cycling", "swimming", "surfing", "climbing", "running", "marathons",
        "trail running", "skateboarding",
    ],
    "fitness_biohacking": [
        "fitness", "gym", "weightlifting", "crossfit", "calisthenics", "biohacking",
        "longevity", "nutrition", "sleep optimization", "strength training", "pilates",
        "martial arts", "boxing", "wearable health", "sports science",
    ],
    "mental_wellness": [
        "mental health", "mindfulness", "meditation", "yoga", "breathwork", "therapy",
        "self care", "journaling", "psychology", "wellbeing", "work life balance",
        "public health", "healthtech", "biotech",
    ],
    "agritech_climate": [
        "agritech", "agriculture", "farming", "food security", "climate tech",
        "renewable energy", "solar energy", "sustainability", "cleantech",
        "circular economy", "conservation", "green finance", "cocoa tech", "hydroponics",
    ],
    "edtech_learning": [
        "edtech", "education", "lifelong learning", "mentorship", "teaching",
        "online courses", "stem education", "research", "academia", "coding bootcamps",
        "career coaching", "skill building", "public speaking",
    ],
    "social_impact_policy": [
        "social impact", "civic tech", "public policy", "ngo", "governance",
        "development economics", "community impact", "sustainability policy",
        "law", "legal tech", "human rights", "nonprofit", "volunteering",
    ],
    "gaming_tabletop": [
        "board games", "chess", "strategy games", "tabletop games", "video games",
        "esports", "fifa", "oware", "ludo", "card games", "trivia", "puzzles",
        "game design", "dnd", "indie games",
    ],
    "community_events": [
        "networking", "event planning", "community", "hosting", "mixers",
        "salon dinners", "live events", "creative spaces", "coworking",
        "facilitation", "icebreakers", "curated experiences",
    ],
}

DOMAIN_AFFINITY_EDGES: List[Tuple[str, str, float]] = [
    ("software_dev", "ai_ml", 0.72),
    ("software_dev", "data_science", 0.65),
    ("software_dev", "cybersecurity_web3", 0.62),
    ("software_dev", "hardware_iot", 0.55),
    ("software_dev", "ux_product_design", 0.52),
    ("software_dev", "startups_vc", 0.50),
    ("ai_ml", "data_science", 0.78),
    ("ai_ml", "ux_product_design", 0.48),
    ("ai_ml", "startups_vc", 0.45),
    ("ai_ml", "hardware_iot", 0.42),
    ("ux_product_design", "visual_brand_design", 0.74),
    ("ux_product_design", "startups_vc", 0.46),
    ("ux_product_design", "marketing_growth", 0.42),
    ("visual_brand_design", "photography_visuals", 0.62),
    ("visual_brand_design", "fashion_style", 0.58),
    ("visual_brand_design", "architecture_spatial", 0.55),
    ("visual_brand_design", "marketing_growth", 0.54),
    ("startups_vc", "fintech_finance", 0.68),
    ("startups_vc", "marketing_growth", 0.60),
    ("startups_vc", "operations_strategy", 0.62),
    ("startups_vc", "agritech_climate", 0.45),
    ("startups_vc", "edtech_learning", 0.42),
    ("fintech_finance", "operations_strategy", 0.55),
    ("fintech_finance", "cybersecurity_web3", 0.50),
    ("fintech_finance", "data_science", 0.45),
    ("marketing_growth", "podcasts_audio", 0.48),
    ("marketing_growth", "community_events", 0.55),
    ("marketing_growth", "writing_literature", 0.44),
    ("afrobeats_african_music", "global_music_prod", 0.80),
    ("afrobeats_african_music", "pan_african_culture", 0.65),
    ("afrobeats_african_music", "community_events", 0.45),
    ("global_music_prod", "podcasts_audio", 0.55),
    ("global_music_prod", "african_global_cinema", 0.45),
    ("african_global_cinema", "photography_visuals", 0.68),
    ("african_global_cinema", "writing_literature", 0.56),
    ("african_global_cinema", "pan_african_culture", 0.60),
    ("photography_visuals", "travel_hospitality", 0.50),
    ("photography_visuals", "fashion_style", 0.54),
    ("writing_literature", "podcasts_audio", 0.52),
    ("writing_literature", "pan_african_culture", 0.48),
    ("writing_literature", "edtech_learning", 0.45),
    ("fashion_style", "pan_african_culture", 0.55),
    ("west_african_food", "culinary_coffee", 0.78),
    ("west_african_food", "pan_african_culture", 0.66),
    ("west_african_food", "travel_hospitality", 0.50),
    ("culinary_coffee", "travel_hospitality", 0.54),
    ("culinary_coffee", "community_events", 0.45),
    ("travel_hospitality", "pan_african_culture", 0.56),
    ("travel_hospitality", "racket_outdoor_sports", 0.40),
    ("football_team_sports", "racket_outdoor_sports", 0.64),
    ("football_team_sports", "fitness_biohacking", 0.58),
    ("racket_outdoor_sports", "fitness_biohacking", 0.66),
    ("fitness_biohacking", "mental_wellness", 0.64),
    ("fitness_biohacking", "culinary_coffee", 0.35),
    ("agritech_climate", "social_impact_policy", 0.62),
    ("agritech_climate", "hardware_iot", 0.45),
    ("agritech_climate", "west_african_food", 0.42),
    ("edtech_learning", "social_impact_policy", 0.58),
    ("edtech_learning", "community_events", 0.48),
    ("gaming_tabletop", "community_events", 0.52),
    ("gaming_tabletop", "software_dev", 0.38),
    ("social_impact_policy", "pan_african_culture", 0.45),
]

COMPLEMENTARITY_ROLES = [
    "founder", "investor", "mentor", "mentee", "designer", "engineer",
    "product", "marketer", "creator", "producer", "researcher", "operator",
    "introvert", "connector", "hiring", "job_seeker",
]

ROLE_KEYWORDS: Dict[str, List[str]] = {
    "founder": ["founder", "co-founder", "cofounder", "entrepreneur", "ceo", "building", "startup founder", "indie hacker", "solopreneur"],
    "investor": ["investor", "angel", "angel investor", "vc", "venture capital", "funding", "capital", "lp", "syndicate"],
    "mentor": ["mentor", "advisor", "coach", "teacher", "senior", "veteran", "guiding", "mentoring"],
    "mentee": ["mentee", "learner", "student", "junior", "aspiring", "early career", "guidance", "mentorship"],
    "designer": ["designer", "ux", "ui", "product designer", "brand designer", "graphic designer", "creative director", "illustrator"],
    "engineer": ["engineer", "developer", "programmer", "coder", "cto", "technical", "ml engineer", "ai engineer", "software engineer"],
    "product": ["product manager", "pm", "product lead", "product strategy", "ux researcher"],
    "marketer": ["marketer", "growth", "distribution", "sales", "pr", "brand strategist", "copywriter", "partnerships"],
    "creator": ["creator", "artist", "musician", "filmmaker", "writer", "photographer", "podcaster", "storyteller"],
    "producer": ["producer", "curator", "organizer", "promoter", "label", "gallery", "publisher", "event host"],
    "researcher": ["researcher", "scientist", "analyst", "economist", "academic", "data scientist"],
    "operator": ["operator", "coo", "operations", "finance", "cfo", "legal", "supply chain", "project manager"],
    "introvert": ["introvert", "quiet", "observer", "deep conversation", "1-on-1", "listener", "thoughtful"],
    "connector": ["connector", "extrovert", "host", "community builder", "superconnector", "facilitator", "networker"],
    "hiring": ["hiring", "recruiting", "talent seeker", "building a team", "looking for talent", "recruiter"],
    "job_seeker": ["job seeker", "open to work", "seeking role", "looking for opportunities", "freelancer", "available for hire"],
}

COMPLEMENTARITY_PAIRS: List[Tuple[str, str, float]] = [
    ("founder", "investor", 1.00), ("investor", "founder", 0.95),
    ("founder", "engineer", 0.85), ("engineer", "founder", 0.70),
    ("founder", "designer", 0.80), ("designer", "founder", 0.65),
    ("founder", "marketer", 0.75), ("marketer", "founder", 0.65),
    ("founder", "operator", 0.70), ("operator", "founder", 0.70),
    ("mentor", "mentee", 0.95), ("mentee", "mentor", 1.00),
    ("designer", "engineer", 0.95), ("engineer", "designer", 0.95),
    ("designer", "product", 0.75), ("product", "designer", 0.75),
    ("engineer", "product", 0.75), ("product", "engineer", 0.80),
    ("creator", "producer", 0.95), ("producer", "creator", 0.95),
    ("creator", "marketer", 0.80), ("marketer", "creator", 0.75),
    ("researcher", "engineer", 0.80), ("engineer", "researcher", 0.75),
    ("researcher", "founder", 0.70), ("founder", "researcher", 0.70),
    ("introvert", "connector", 0.90), ("connector", "introvert", 0.75),
    ("hiring", "job_seeker", 1.00), ("job_seeker", "hiring", 1.00),
    ("investor", "researcher", 0.65), ("researcher", "investor", 0.60),
    ("operator", "marketer", 0.55), ("marketer", "operator", 0.55),
]


# =============================================================================
# 3. Morphological & Subword Character n-gram Spectral Hashing (View A)
# =============================================================================

_STOPWORDS = frozenset({"and", "of", "the", "in", "for", "to", "a", "an", "with", "on", "&"})

_SUFFIX_RULES = [
    ("ations", "ate"), ("ation", "ate"), ("ities", "ity"), ("ments", "ment"),
    ("ingly", ""), ("iness", "y"), ("graphies", "graph"), ("graphy", "graph"),
    ("logies", "log"), ("logy", "log"), ("ising", "is"), ("izing", "iz"),
    ("ings", ""), ("ing", ""), ("ies", "y"), ("ers", "er"), ("ors", "or"),
    ("ist", ""), ("ism", ""), ("ity", ""), ("ed", ""), ("es", ""), ("s", ""),
]


def normalize_tag_text(raw: str) -> str:
    s = unicodedata.normalize("NFKC", str(raw)).strip().lower()
    s = s.replace("/", " ").replace("-", " ").replace("_", " ")
    s = re.sub(r"[^a-z0-9\s&+']", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def light_stem(word: str) -> str:
    if len(word) <= 4:
        return word
    for suf, rep in _SUFFIX_RULES:
        if word.endswith(suf) and len(word) - len(suf) + len(rep) >= 3:
            return word[: -len(suf)] + rep
    return word


def phonetic_fold(word: str) -> str:
    w = word
    w = w.replace("ph", "f").replace("ck", "k").replace("ch", "k").replace("qu", "kw")
    w = re.sub(r"c([eiy])", r"s\1", w)
    w = w.replace("c", "k").replace("gh", "g").replace("wh", "w").replace("wr", "r")
    w = re.sub(r"(.)\1+", r"\1", w)
    return w


def _stable_hash_bucket_sign(token: str, dim: int, seed: int = 1337) -> Tuple[int, float]:
    h = hashlib.blake2b(f"{seed}:{token}".encode("utf-8"), digest_size=8).digest()
    val = int.from_bytes(h, "little")
    bucket = val % dim
    sign = 1.0 if ((val >> 32) & 1) == 0 else -1.0
    return bucket, sign


class MorphologicalSpectralHasher:
    """View (a): Character n-gram + phonetic + stemmed token CountSketch spectral hashing."""

    def __init__(self, dim: int = 64):
        self.dim = dim
        self._cache: Dict[str, np.ndarray] = {}

    def encode(self, raw_tag: str) -> np.ndarray:
        norm = normalize_tag_text(raw_tag)
        cached = self._cache.get(norm)
        if cached is not None:
            return cached

        vec = np.zeros(self.dim, dtype=np.float32)
        if not norm:
            self._cache[norm] = vec
            return vec

        tokens = [t for t in norm.split() if t and t not in _STOPWORDS]
        if not tokens:
            tokens = norm.split()

        if len(tokens) > 1:
            b, s = _stable_hash_bucket_sign("P:" + " ".join(tokens), self.dim)
            vec[b] += 2.2 * s

        for tok in tokens:
            stem = light_stem(tok)
            pfold = phonetic_fold(stem)

            for prefix, w_tok, wt in (("W:", tok, 2.0), ("S:", stem, 2.2), ("F:", pfold, 1.8)):
                b, s = _stable_hash_bucket_sign(prefix + w_tok, self.dim)
                vec[b] += wt * s

            for tag_src, prefix, base_w in ((tok, "C:", 0.85), (pfold, "PF:", 0.95)):
                padded = f"#{tag_src}#"
                L = len(padded)
                for n in (3, 4):
                    if L >= n:
                        for i in range(L - n + 1):
                            ng = padded[i : i + n]
                            b, s = _stable_hash_bucket_sign(prefix + ng, self.dim)
                            vec[b] += base_w * s

        nrm = float(np.linalg.norm(vec))
        if nrm > 1e-12:
            vec /= nrm
        self._cache[norm] = vec
        return vec


# =============================================================================
# 4. Dynamic Semantic & Complementarity Engine (Team Gamma)
# =============================================================================

@dataclass
class EngineConfig:
    morph_dim: int = 64
    manifold_rank: int = 24
    hypergraph_dim: int = 24
    w_manifold: float = 0.62
    w_morph: float = 0.18
    w_hypergraph: float = 0.20
    diffusion_steps: int = 2
    diffusion_alpha_known: float = 0.22
    diffusion_alpha_unseen: float = 0.85
    degree_smoothing: float = 1.5
    idf_alpha: float = 2.0
    idf_beta: float = 2.0
    sinkhorn_eps: float = 0.18
    sinkhorn_iters: int = 10
    lambda_comp: float = 0.30
    candidate_pool: int = 32
    lsh_planes: int = 10
    lsh_tables: int = 4


class TeamGammaSemanticEngine:
    """Lightweight, CPU-only (<150KB), Zero-Retrain Dynamic Semantic & Complementarity Engine."""

    def __init__(self, config: Optional[EngineConfig] = None):
        self.cfg = config or EngineConfig()
        self.hasher = MorphologicalSpectralHasher(dim=self.cfg.morph_dim)

        self.domain_names = sorted(DOMAIN_ONTOLOGY.keys())
        self.domain_to_idx = {d: i for i, d in enumerate(self.domain_names)}
        self.num_domains = len(self.domain_names)

        A_D = np.eye(self.num_domains, dtype=np.float64)
        for d1, d2, w in DOMAIN_AFFINITY_EDGES:
            i, j = self.domain_to_idx[d1], self.domain_to_idx[d2]
            A_D[i, j] = max(A_D[i, j], w)
            A_D[j, i] = max(A_D[j, i], w)
        A_D_2hop = A_D @ A_D
        row_max = np.maximum(np.diag(A_D_2hop), 1e-8)
        A_D_norm = A_D_2hop / np.sqrt(np.outer(row_max, row_max))
        A_D = np.clip(0.80 * A_D + 0.20 * A_D_norm, 0.0, 1.0)
        np.fill_diagonal(A_D, 1.0)

        eigvals, eigvecs = np.linalg.eigh(A_D)
        order = np.argsort(eigvals)[::-1]
        r = min(self.cfg.manifold_rank, self.num_domains)
        pos_eigs = np.maximum(eigvals[order[:r]], 0.0)
        self.domain_basis = (eigvecs[:, order[:r]] * np.sqrt(pos_eigs)).astype(np.float32)
        norms = np.linalg.norm(self.domain_basis, axis=1, keepdims=True)
        self.domain_basis /= np.maximum(norms, 1e-12)

        self.term_to_domains: Dict[str, List[Tuple[int, float]]] = {}
        self.token_to_domains: Dict[str, List[Tuple[int, float]]] = defaultdict(list)
        term_list: List[str] = []
        term_domain_vecs: List[np.ndarray] = []

        for d_name, terms in DOMAIN_ONTOLOGY.items():
            d_idx = self.domain_to_idx[d_name]
            for raw_t in terms:
                nt = normalize_tag_text(raw_t)
                if not nt:
                    continue
                self.term_to_domains.setdefault(nt, []).append((d_idx, 1.0))
                for tok in nt.split():
                    if len(tok) >= 2 and tok not in _STOPWORDS:
                        self.token_to_domains[tok].append((d_idx, 1.0))
                        st = light_stem(tok)
                        if st != tok and len(st) >= 3:
                            self.token_to_domains[st].append((d_idx, 0.9))

        for nt, doms in self.term_to_domains.items():
            vec = np.zeros(self.domain_basis.shape[1], dtype=np.float32)
            for d_idx, wt in doms:
                vec += wt * self.domain_basis[d_idx]
            nrm = float(np.linalg.norm(vec))
            if nrm > 1e-12:
                vec /= nrm
            term_list.append(nt)
            term_domain_vecs.append(vec)

        self.ontology_terms = term_list
        self.ontology_term_to_idx = {t: i for i, t in enumerate(term_list)}
        self.ontology_manifold_mat = np.vstack(term_domain_vecs).astype(np.float32)
        self.ontology_morph_mat = np.vstack(
            [self.hasher.encode(t) for t in term_list]
        ).astype(np.float32)

        self.role_names = list(COMPLEMENTARITY_ROLES)
        self.role_to_idx = {r_name: i for i, r_name in enumerate(self.role_names)}
        K_r = len(self.role_names)
        self.C = np.zeros((K_r, K_r), dtype=np.float32)
        for r1, r2, wt in COMPLEMENTARITY_PAIRS:
            self.C[self.role_to_idx[r1], self.role_to_idx[r2]] = wt

        self._role_kw_list: List[Tuple[str, int]] = []
        for r_name, kws in ROLE_KEYWORDS.items():
            r_idx = self.role_to_idx[r_name]
            for kw in kws:
                self._role_kw_list.append((normalize_tag_text(kw), r_idx))
        self._role_kw_morph = np.vstack(
            [self.hasher.encode(kw) for kw, _ in self._role_kw_list]
        ).astype(np.float32)

        self._manifold_cache: Dict[str, Tuple[np.ndarray, float]] = {}

    def serialized_footprint_bytes(self) -> Dict[str, Any]:
        artifact = {
            "v": 1,
            "domains": self.domain_names,
            "basis": np.round(self.domain_basis, 4).tolist(),
            "terms": {t: [d for d, _ in doms] for t, doms in self.term_to_domains.items()},
            "roles": self.role_names,
            "role_kw": ROLE_KEYWORDS,
            "C": np.round(self.C, 3).tolist(),
        }
        raw = json.dumps(artifact, separators=(",", ":")).encode("utf-8")
        gz = gzip.compress(raw, compresslevel=9)
        return {
            "raw_json_bytes": len(raw),
            "raw_json_kb": round(len(raw) / 1024.0, 2),
            "gzip_bytes": len(gz),
            "gzip_kb": round(len(gz) / 1024.0, 2),
            "num_domains": self.num_domains,
            "num_ontology_terms": len(self.ontology_terms),
            "num_complementarity_roles": len(self.role_names),
        }

    def project_tag_to_manifold(self, raw_tag: str) -> Tuple[np.ndarray, float]:
        nt = normalize_tag_text(raw_tag)
        cached = self._manifold_cache.get(nt)
        if cached is not None:
            return cached

        r = self.domain_basis.shape[1]
        if not nt:
            out = (np.zeros(r, dtype=np.float32), 0.0)
            self._manifold_cache[nt] = out
            return out

        idx = self.ontology_term_to_idx.get(nt)
        if idx is not None:
            out = (self.ontology_manifold_mat[idx].copy(), 1.0)
            self._manifold_cache[nt] = out
            return out

        tokens = [t for t in nt.split() if t and t not in _STOPWORDS]
        comp_vec = np.zeros(r, dtype=np.float32)
        matched_tokens = 0

        for i in range(len(tokens) - 1):
            bg = tokens[i] + " " + tokens[i + 1]
            bg_idx = self.ontology_term_to_idx.get(bg)
            if bg_idx is not None:
                comp_vec += 1.4 * self.ontology_manifold_mat[bg_idx]
                matched_tokens += 1

        for tok in tokens:
            t_idx = self.ontology_term_to_idx.get(tok)
            if t_idx is not None:
                comp_vec += 1.0 * self.ontology_manifold_mat[t_idx]
                matched_tokens += 1
            else:
                doms = self.token_to_domains.get(tok) or self.token_to_domains.get(light_stem(tok))
                if doms:
                    inv_deg = 1.0 / math.sqrt(len(doms))
                    for d_idx, wt in doms:
                        comp_vec += (0.85 * wt * inv_deg) * self.domain_basis[d_idx]
                    matched_tokens += 1

        m_vec = self.hasher.encode(nt)
        sims = self.ontology_morph_mat @ m_vec
        top_k = 4
        top_idx = np.argpartition(sims, -top_k)[-top_k:]
        top_sims = sims[top_idx]

        fuzzy_vec = np.zeros(r, dtype=np.float32)
        best_fuzzy = float(np.max(top_sims)) if len(top_sims) else 0.0
        if best_fuzzy >= 0.36:
            mask = top_sims >= max(0.36, best_fuzzy - 0.14)
            sel_idx = top_idx[mask]
            sel_sims = top_sims[mask]
            weights = np.exp((sel_sims - best_fuzzy) * 8.0) * sel_sims
            fuzzy_vec = (weights[:, None] * self.ontology_manifold_mat[sel_idx]).sum(axis=0)
            fnrm = float(np.linalg.norm(fuzzy_vec))
            if fnrm > 1e-12:
                fuzzy_vec /= fnrm

        if matched_tokens > 0:
            cnrm = float(np.linalg.norm(comp_vec))
            if cnrm > 1e-12:
                comp_vec /= cnrm
            combined = 0.72 * comp_vec + 0.28 * fuzzy_vec if best_fuzzy >= 0.45 else comp_vec
            nrm = float(np.linalg.norm(combined))
            if nrm > 1e-12:
                combined /= nrm
            conf = min(0.92, 0.65 + 0.22 * (matched_tokens / max(1, len(tokens))))
            out = (combined.astype(np.float32), conf)
        elif best_fuzzy >= 0.36:
            conf = float(np.clip((best_fuzzy - 0.30) / 0.55, 0.25, 0.85))
            out = (fuzzy_vec.astype(np.float32), conf)
        else:
            out = (np.zeros(r, dtype=np.float32), 0.0)

        self._manifold_cache[nt] = out
        return out

    def encode_role_vector(self, role_texts: Sequence[str]) -> np.ndarray:
        K_r = len(self.role_names)
        vec = np.zeros(K_r, dtype=np.float32)
        if not role_texts:
            return vec
        for raw in role_texts:
            nt = normalize_tag_text(raw)
            if not nt:
                continue
            direct_hit = False
            for kw, r_idx in self._role_kw_list:
                if nt == kw or (len(kw) >= 4 and kw in nt):
                    vec[r_idx] += 1.0
                    direct_hit = True
            if not direct_hit:
                mv = self.hasher.encode(nt)
                sims = self._role_kw_morph @ mv
                best_i = int(np.argmax(sims))
                if sims[best_i] >= 0.45:
                    vec[self._role_kw_list[best_i][1]] += float(sims[best_i])
        nrm = float(np.linalg.norm(vec))
        if nrm > 1e-12:
            vec /= nrm
        return vec

    def fit_event(
        self,
        people: Sequence[Dict[str, Any]],
        enable_morph: bool = True,
        enable_manifold: bool = True,
        enable_hypergraph: bool = True,
        enable_complementarity: bool = True,
    ) -> "FittedEventIndex":
        n = len(people)
        cfg = self.cfg

        guest_tags_str: List[List[str]] = []
        tag_to_id: Dict[str, int] = {}
        id_to_tag: List[str] = []
        rows: List[int] = []
        cols: List[int] = []

        for g_idx, p in enumerate(people):
            raw_interests = p.get("interests", [])
            seen = set()
            g_list = []
            if isinstance(raw_interests, list):
                for raw_t in raw_interests[:12]:
                    nt = normalize_tag_text(raw_t)
                    if nt and nt not in seen:
                        seen.add(nt)
                        g_list.append(nt)
                        t_id = tag_to_id.get(nt)
                        if t_id is None:
                            t_id = len(id_to_tag)
                            tag_to_id[nt] = t_id
                            id_to_tag.append(nt)
                        rows.append(t_id)
                        cols.append(g_idx)
            guest_tags_str.append(g_list)

        m = len(id_to_tag)
        guest_tag_ids = [[tag_to_id[t] for t in lst] for lst in guest_tags_str]

        if m == 0:
            return FittedEventIndex(
                engine=self,
                people=people,
                id_to_tag=id_to_tag,
                tag_to_id=tag_to_id,
                guest_tag_ids=guest_tag_ids,
                tag_idf=np.zeros(0, dtype=np.float32),
                tag_embeddings=np.zeros((0, 1), dtype=np.float32),
                guest_hom_vecs=np.zeros((n, 1), dtype=np.float32),
                guest_seek_vecs=np.zeros((n, 1), dtype=np.float32),
                guest_offer_vecs=np.zeros((n, 1), dtype=np.float32),
                guest_role_vecs=np.zeros((n, len(self.role_names)), dtype=np.float32),
                enable_complementarity=enable_complementarity,
            )

        data = np.ones(len(rows), dtype=np.float32)
        H = sparse.csr_matrix((data, (rows, cols)), shape=(m, n), dtype=np.float32)
        tag_freq = np.asarray(H.sum(axis=1)).ravel()
        tag_idf = np.log(1.0 + (n + cfg.idf_alpha) / (tag_freq + cfg.idf_beta)).astype(np.float32)

        Z_morph = np.zeros((m, cfg.morph_dim), dtype=np.float32)
        Z_man = np.zeros((m, self.domain_basis.shape[1]), dtype=np.float32)
        man_conf = np.zeros(m, dtype=np.float32)

        for t_id, tag in enumerate(id_to_tag):
            if enable_morph:
                Z_morph[t_id] = self.hasher.encode(tag)
            if enable_manifold:
                mv, conf = self.project_tag_to_manifold(tag)
                Z_man[t_id] = mv
                man_conf[t_id] = conf

        # View (c): Online Incremental Co-Occurrence Hypergraph Diffusion in O(|E| * d)
        Z_man_diff = Z_man.copy()
        Z_hg = np.zeros((m, cfg.hypergraph_dim), dtype=np.float32)

        if enable_hypergraph and len(rows) > 0:
            d_v = tag_freq + cfg.degree_smoothing
            d_e = np.asarray(H.sum(axis=0)).ravel() + 1.0
            w_e = (1.0 / np.log2(d_e + 1.5)).astype(np.float32)
            inv_sqrt_dv = (1.0 / np.sqrt(d_v)).astype(np.float32)
            we_inv_de = (w_e / d_e).astype(np.float32)

            def hypergraph_step(X: np.ndarray) -> np.ndarray:
                scaled = X * inv_sqrt_dv[:, None]
                guest_proj = H.T @ scaled
                guest_proj *= we_inv_de[:, None]
                diffused = H @ guest_proj
                diffused *= inv_sqrt_dv[:, None]
                return diffused

            if enable_manifold:
                alpha_vec = np.where(
                    man_conf < 0.25,
                    cfg.diffusion_alpha_unseen,
                    cfg.diffusion_alpha_known,
                ).astype(np.float32)
                cur = Z_man * np.maximum(man_conf, 0.05)[:, None]
                for _ in range(cfg.diffusion_steps):
                    nxt = hypergraph_step(cur)
                    cur = (1.0 - alpha_vec[:, None]) * Z_man + alpha_vec[:, None] * nxt
                norms = np.linalg.norm(cur, axis=1, keepdims=True)
                Z_man_diff = np.where(norms > 1e-12, cur / np.maximum(norms, 1e-12), 0.0).astype(np.float32)

            rng = np.random.default_rng(42)
            G_sketch = rng.standard_normal((n, cfg.hypergraph_dim)).astype(np.float32)
            G_sketch /= np.maximum(np.linalg.norm(G_sketch, axis=1, keepdims=True), 1e-12)
            hg_cur = (H @ (G_sketch * np.sqrt(we_inv_de)[:, None])) * inv_sqrt_dv[:, None]
            hg_cur = 0.65 * hg_cur + 0.35 * hypergraph_step(hg_cur)
            hg_norms = np.linalg.norm(hg_cur, axis=1, keepdims=True)
            Z_hg = np.where(hg_norms > 1e-12, hg_cur / np.maximum(hg_norms, 1e-12), 0.0).astype(np.float32)

        views: List[np.ndarray] = []
        if enable_manifold:
            views.append(math.sqrt(cfg.w_manifold) * Z_man_diff)
        if enable_morph:
            views.append(math.sqrt(cfg.w_morph) * Z_morph)
        if enable_hypergraph:
            views.append(math.sqrt(cfg.w_hypergraph) * Z_hg)
        if not views:
            views.append(Z_morph)

        tag_emb = np.hstack(views).astype(np.float32)
        t_norms = np.linalg.norm(tag_emb, axis=1, keepdims=True)
        tag_emb = np.where(t_norms > 1e-12, tag_emb / np.maximum(t_norms, 1e-12), 0.0).astype(np.float32)

        H_idf = H.multiply(tag_idf[:, None])
        guest_hom = (H_idf.T @ tag_emb).astype(np.float32)
        g_norms = np.linalg.norm(guest_hom, axis=1, keepdims=True)
        guest_hom = np.where(g_norms > 1e-12, guest_hom / np.maximum(g_norms, 1e-12), 0.0).astype(np.float32)

        d_emb = tag_emb.shape[1]
        guest_seek = np.zeros((n, d_emb), dtype=np.float32)
        guest_offer = np.zeros((n, d_emb), dtype=np.float32)
        guest_roles = np.zeros((n, len(self.role_names)), dtype=np.float32)

        if enable_complementarity:
            free_cache: Dict[str, np.ndarray] = {}

            def _encode_free_tag(nt: str) -> np.ndarray:
                tid = tag_to_id.get(nt)
                if tid is not None:
                    return tag_emb[tid]
                cv = free_cache.get(nt)
                if cv is not None:
                    return cv
                parts = []
                if enable_manifold:
                    mv, _ = self.project_tag_to_manifold(nt)
                    parts.append(math.sqrt(cfg.w_manifold) * mv)
                if enable_morph:
                    parts.append(math.sqrt(cfg.w_morph) * self.hasher.encode(nt))
                if enable_hypergraph:
                    parts.append(np.zeros(cfg.hypergraph_dim, dtype=np.float32))
                v = np.concatenate(parts).astype(np.float32)
                vn = float(np.linalg.norm(v))
                if vn > 1e-12:
                    v /= vn
                free_cache[nt] = v
                return v

            def _encode_free_tags(raw_list: Any) -> np.ndarray:
                if not isinstance(raw_list, list) or not raw_list:
                    return np.zeros(d_emb, dtype=np.float32)
                acc = np.zeros(d_emb, dtype=np.float32)
                for raw_t in raw_list[:8]:
                    nt = normalize_tag_text(raw_t)
                    if nt:
                        acc += _encode_free_tag(nt)
                an = float(np.linalg.norm(acc))
                return (acc / an).astype(np.float32) if an > 1e-12 else acc

            for g_idx, p in enumerate(people):
                roles = p.get("roles", [])
                if isinstance(roles, str):
                    roles = [roles]
                if p.get("role"):
                    roles = list(roles) + [p["role"]]
                if p.get("social_style"):
                    roles = list(roles) + [p["social_style"]]
                guest_seek[g_idx] = _encode_free_tags(p.get("seeking", []))
                guest_offer[g_idx] = _encode_free_tags(p.get("offering", []))
                guest_roles[g_idx] = self.encode_role_vector(roles)

        return FittedEventIndex(
            engine=self,
            people=people,
            id_to_tag=id_to_tag,
            tag_to_id=tag_to_id,
            guest_tag_ids=guest_tag_ids,
            tag_idf=tag_idf,
            tag_embeddings=tag_emb,
            guest_hom_vecs=guest_hom,
            guest_seek_vecs=guest_seek,
            guest_offer_vecs=guest_offer,
            guest_role_vecs=guest_roles,
            enable_complementarity=enable_complementarity,
        )


class FittedEventIndex:
    """Event-scoped zero-retrain semantic & complementarity index with vectorized Sinkhorn OT."""

    def __init__(
        self,
        engine: TeamGammaSemanticEngine,
        people: Sequence[Dict[str, Any]],
        id_to_tag: List[str],
        tag_to_id: Dict[str, int],
        guest_tag_ids: List[List[int]],
        tag_idf: np.ndarray,
        tag_embeddings: np.ndarray,
        guest_hom_vecs: np.ndarray,
        guest_seek_vecs: np.ndarray,
        guest_offer_vecs: np.ndarray,
        guest_role_vecs: np.ndarray,
        enable_complementarity: bool = True,
    ):
        self.engine = engine
        self.cfg = engine.cfg
        self.n = len(people)
        self.id_to_tag = id_to_tag
        self.tag_to_id = tag_to_id
        self.guest_tag_ids = guest_tag_ids
        self.tag_idf = tag_idf
        self.tag_embeddings = tag_embeddings
        self.guest_hom_vecs = guest_hom_vecs
        self.guest_seek_vecs = guest_seek_vecs
        self.guest_offer_vecs = guest_offer_vecs
        self.guest_role_vecs = guest_role_vecs
        self.enable_complementarity = enable_complementarity

        d_emb = tag_embeddings.shape[1]
        self.max_tags = max((len(t) for t in guest_tag_ids), default=1)
        self.padded_embs = np.zeros((self.n, self.max_tags, d_emb), dtype=np.float32)
        self.padded_probs = np.zeros((self.n, self.max_tags), dtype=np.float32)
        self.padded_mask = np.zeros((self.n, self.max_tags), dtype=np.float32)

        for i, tids in enumerate(guest_tag_ids):
            L = len(tids)
            if L > 0:
                self.padded_embs[i, :L] = tag_embeddings[tids]
                w = tag_idf[tids]
                s = float(w.sum())
                self.padded_probs[i, :L] = w / s if s > 0 else (1.0 / L)
                self.padded_mask[i, :L] = 1.0

        self.guest_role_C = (guest_role_vecs @ engine.C).astype(np.float32)

        lam = self.cfg.lambda_comp if enable_complementarity else 0.0
        w_h = 1.0 - lam
        if enable_complementarity:
            self.Q_fast = np.hstack([
                w_h * guest_hom_vecs,
                (0.5 * lam * 0.45) * guest_seek_vecs,
                (0.5 * lam * 0.45) * guest_offer_vecs,
                (0.5 * lam * 0.55) * self.guest_role_C,
                (0.5 * lam * 0.55) * guest_role_vecs,
            ]).astype(np.float32)
            self.K_fast = np.hstack([
                guest_hom_vecs,
                guest_offer_vecs,
                guest_seek_vecs,
                guest_role_vecs,
                self.guest_role_C,
            ]).astype(np.float32)
        else:
            self.Q_fast = guest_hom_vecs
            self.K_fast = guest_hom_vecs

    def batch_sinkhorn_homophily(self, query_idx: np.ndarray, cand_idx: np.ndarray) -> np.ndarray:
        """
        Vectorized IDF-Weighted Soft Optimal Transport (Sinkhorn-Knopp) for a batch of
        (B, M) query-candidate pairs simultaneously in pure NumPy.
        query_idx: (B,), cand_idx: (B, M) -> returns (B, M) scores in [0, 1].
        """
        B, M = cand_idx.shape
        L = self.max_tags
        Ea = self.padded_embs[query_idx]          # (B, L, d)
        Eb = self.padded_embs[cand_idx]           # (B, M, L, d)
        pa = self.padded_probs[query_idx][:, None, :]  # (B, 1, L)
        pb = self.padded_probs[cand_idx]               # (B, M, L)
        ma = self.padded_mask[query_idx][:, None, :, None]  # (B, 1, L, 1)
        mb = self.padded_mask[cand_idx][:, :, None, :]      # (B, M, 1, L)

        # Pairwise tag similarity tensor K: (B, M, L, L)
        K = np.clip(np.einsum("bad,bmed->bmae", Ea, Eb, optimize=True), 0.0, 1.0)
        G = np.exp((K - 1.0) / self.cfg.sinkhorn_eps) * ma * mb

        u = np.ones((B, M, L), dtype=np.float32) * ma[:, :, :, 0]
        v = np.ones((B, M, L), dtype=np.float32) * mb[:, :, 0, :]

        for _ in range(self.cfg.sinkhorn_iters):
            Gv = np.einsum("bmij,bmj->bmi", G, v)
            u = np.where(Gv > 1e-12, pa / np.maximum(Gv, 1e-12), 0.0)
            GTu = np.einsum("bmij,bmi->bmj", G, u)
            v = np.where(GTu > 1e-12, pb / np.maximum(GTu, 1e-12), 0.0)

        sim = np.einsum("bmi,bmij,bmj,bmij->bm", u, G, v, K)
        return np.clip(sim, 0.0, 1.0)

    def batch_complementarity(self, query_idx: np.ndarray, cand_idx: np.ndarray) -> np.ndarray:
        """Vectorized mutual complementarity for (B, M) query-candidate pairs."""
        if not self.enable_complementarity:
            return np.zeros(cand_idx.shape, dtype=np.float32)
        so_ij = np.clip(np.einsum("bd,bmd->bm", self.guest_seek_vecs[query_idx], self.guest_offer_vecs[cand_idx]), 0.0, 1.0)
        so_ji = np.clip(np.einsum("bd,bmd->bm", self.guest_offer_vecs[query_idx], self.guest_seek_vecs[cand_idx]), 0.0, 1.0)
        rc_ij = np.clip(np.einsum("bd,bmd->bm", self.guest_role_C[query_idx], self.guest_role_vecs[cand_idx]), 0.0, 1.0)
        rc_ji = np.clip(np.einsum("bd,bmd->bm", self.guest_role_vecs[query_idx], self.guest_role_C[cand_idx]), 0.0, 1.0)
        return 0.5 * (0.45 * (so_ij + so_ji) + 0.55 * (rc_ij + rc_ji))

    def sinkhorn_homophily(self, i: int, j: int) -> float:
        q = np.array([i], dtype=np.int32)
        c = np.array([[j]], dtype=np.int32)
        return float(self.batch_sinkhorn_homophily(q, c)[0, 0])

    def greedy_homophily(self, i: int, j: int) -> float:
        tids_a = self.guest_tag_ids[i]
        tids_b = self.guest_tag_ids[j]
        if not tids_a or not tids_b:
            return 0.0
        K = np.clip(self.tag_embeddings[tids_a] @ self.tag_embeddings[tids_b].T, 0.0, 1.0)
        wa = self.tag_idf[tids_a]
        wb = self.tag_idf[tids_b]
        edges = []
        for a in range(len(tids_a)):
            for b in range(len(tids_b)):
                r = float(K[a, b])
                if r > 0.15:
                    edges.append((min(float(wa[a]), float(wb[b])) * r, a, b))
        edges.sort(reverse=True)
        ua, ub = set(), set()
        common = 0.0
        for ew, a, b in edges:
            if a not in ua and b not in ub:
                ua.add(a)
                ub.add(b)
                common += ew
        total = float(wa.sum() + wb.sum()) - common
        return common / total if total > 0 else 0.0

    def complementarity_score(self, i: int, j: int) -> Tuple[float, float, float]:
        if not self.enable_complementarity:
            return 0.0, 0.0, 0.0
        so_ij = float(np.clip(np.dot(self.guest_seek_vecs[i], self.guest_offer_vecs[j]), 0.0, 1.0))
        so_ji = float(np.clip(np.dot(self.guest_offer_vecs[i], self.guest_seek_vecs[j]), 0.0, 1.0))
        rc_ij = float(np.clip(np.dot(self.guest_role_C[i], self.guest_role_vecs[j]), 0.0, 1.0))
        rc_ji = float(np.clip(np.dot(self.guest_role_vecs[j], self.guest_role_C[i]), 0.0, 1.0))
        dir_ij = 0.45 * so_ij + 0.55 * rc_ij
        dir_ji = 0.45 * so_ji + 0.55 * rc_ji
        return 0.5 * (dir_ij + dir_ji), dir_ij, dir_ji

    def score_pair(self, i: int, j: int, use_sinkhorn: bool = True) -> float:
        s_hom = self.sinkhorn_homophily(i, j) if use_sinkhorn else self.greedy_homophily(i, j)
        if not self.enable_complementarity:
            return s_hom
        s_comp, _, _ = self.complementarity_score(i, j)
        lam = self.cfg.lambda_comp
        return (1.0 - lam) * s_hom + lam * s_comp

    def top_k_lowrank_rerank(
        self,
        k: int = 8,
        pool_size: Optional[int] = None,
        batch_size: int = 128,
        use_sinkhorn: bool = True,
    ) -> List[List[Tuple[int, float]]]:
        """
        Two-stage vectorized fast retrieval:
          Stage 1: Batched float32 BLAS low-rank matmul Q_fast @ K_fast.T -> top-M candidates.
          Stage 2: Batched Vectorized Sinkhorn OT + Complementarity reranking on top-M only.
        """
        n = self.n
        M = min(n - 1, pool_size or self.cfg.candidate_pool)
        results: List[List[Tuple[int, float]]] = []
        KT = self.K_fast.T
        lam = self.cfg.lambda_comp if self.enable_complementarity else 0.0

        for start in range(0, n, batch_size):
            end = min(n, start + batch_size)
            B = end - start
            q_idx = np.arange(start, end, dtype=np.int32)
            S_block = self.Q_fast[start:end] @ KT  # (B, n)
            S_block[np.arange(B), q_idx] = -1e9

            if M < n - 1:
                cand_idx = np.argpartition(S_block, -M, axis=1)[:, -M:]  # (B, M)
            else:
                cand_idx = np.empty((B, n - 1), dtype=np.int32)
                for bi in range(B):
                    qi = start + bi
                    cand_idx[bi, :qi] = np.arange(qi)
                    cand_idx[bi, qi:] = np.arange(qi + 1, n)

            if use_sinkhorn:
                s_hom = self.batch_sinkhorn_homophily(q_idx, cand_idx)
                s_comp = self.batch_complementarity(q_idx, cand_idx)
                scores = (1.0 - lam) * s_hom + lam * s_comp
            else:
                scores = np.empty((B, M), dtype=np.float32)
                for bi in range(B):
                    qi = int(q_idx[bi])
                    for mi in range(M):
                        scores[bi, mi] = self.score_pair(qi, int(cand_idx[bi, mi]), use_sinkhorn=False)

            top_k_eff = min(k, M)
            for bi in range(B):
                row_s = scores[bi]
                order = np.argsort(-row_s)[:top_k_eff]
                results.append([(int(cand_idx[bi, o]), float(row_s[o])) for o in order])
        return results

    def top_k_lsh_inverted_rerank(
        self,
        k: int = 8,
        pool_size: Optional[int] = None,
        batch_size: int = 128,
    ) -> List[List[Tuple[int, float]]]:
        """
        Strict sub-quadratic O(n * avg_bucket) retrieval using:
          - Sparse inverted index on exact tags
          - Multi-table SimHash LSH on Q_fast / K_fast
          - Batched Vectorized Sinkhorn OT + Complementarity reranking.
        """
        n = self.n
        M = min(n - 1, pool_size or self.cfg.candidate_pool)
        d = self.Q_fast.shape[1]
        rng = np.random.default_rng(12345)

        num_tables = self.cfg.lsh_tables
        num_planes = min(self.cfg.lsh_planes, max(4, int(math.log2(max(4, n))) - 2))
        tables: List[Dict[int, List[int]]] = []
        q_codes_all = []

        for _ in range(num_tables):
            planes = rng.standard_normal((d, num_planes)).astype(np.float32)
            k_bits = (self.K_fast @ planes) >= 0
            q_bits = (self.Q_fast @ planes) >= 0
            powers = 1 << np.arange(num_planes, dtype=np.int32)
            k_codes = (k_bits @ powers).tolist()
            q_codes = (q_bits @ powers).tolist()
            q_codes_all.append(q_codes)

            tbl: Dict[int, List[int]] = defaultdict(list)
            for idx, code in enumerate(k_codes):
                tbl[code].append(idx)
            tables.append(tbl)

        tag_inv: Dict[int, List[int]] = defaultdict(list)
        for g_idx, tids in enumerate(self.guest_tag_ids):
            for tid in tids:
                tag_inv[tid].append(g_idx)

        # Gather fixed-size M candidate matrix per guest for batched Sinkhorn rerank
        all_cands = np.zeros((n, M), dtype=np.int32)
        valid_counts = np.zeros(n, dtype=np.int32)

        for i in range(n):
            cands = set()
            for tid in self.guest_tag_ids[i]:
                posting = tag_inv[tid]
                cands.update(posting if len(posting) <= 48 else posting[:24])
            for t_idx in range(num_tables):
                bucket = tables[t_idx].get(q_codes_all[t_idx][i], ())
                cands.update(bucket if len(bucket) <= 96 else bucket[:48])
            cands.discard(i)

            if len(cands) > M:
                cand_arr = np.fromiter(cands, dtype=np.int32)
                fast_scores = self.K_fast[cand_arr] @ self.Q_fast[i]
                top_pos = np.argpartition(fast_scores, -M)[-M:]
                sel = cand_arr[top_pos]
                all_cands[i] = sel
                valid_counts[i] = M
            elif len(cands) > 0:
                sel = np.fromiter(cands, dtype=np.int32)
                c_len = len(sel)
                all_cands[i, :c_len] = sel
                valid_counts[i] = c_len
            else:
                # Fallback to deterministic neighbors if bucket empty
                fallback = (i + 1) % n
                all_cands[i, 0] = fallback
                valid_counts[i] = 1

        lam = self.cfg.lambda_comp if self.enable_complementarity else 0.0
        results: List[List[Tuple[int, float]]] = []
        for start in range(0, n, batch_size):
            end = min(n, start + batch_size)
            q_idx = np.arange(start, end, dtype=np.int32)
            c_idx = all_cands[start:end]
            s_hom = self.batch_sinkhorn_homophily(q_idx, c_idx)
            s_comp = self.batch_complementarity(q_idx, c_idx)
            scores = (1.0 - lam) * s_hom + lam * s_comp
            for bi in range(end - start):
                vc = int(valid_counts[start + bi])
                row_s = scores[bi, :vc]
                order = np.argsort(-row_s)[: min(k, vc)]
                results.append([(int(c_idx[bi, o]), float(row_s[o])) for o in order])
        return results


# =============================================================================
# 5. Rigorous Disjoint-Vocabulary Ground-Truth Benchmark (600 Profiles)
# =============================================================================
# Each of 10 communities has TWO disjoint semantic sub-vocabularies (side A & side B)
# plus typo variants, compound tags, opaque event-only hypergraph tags, and
# complementary role pairs.
# Ground-truth evaluation tests cross-vocabulary semantic retrieval (side A <-> side B),
# where compatible guests share ZERO exact tag strings!

COMMUNITY_SPECS = [
    {
        "name": "accra_ai_builders",
        "std_a": ["software engineering", "coding"],
        "std_b": ["programming", "web development"],
        "custom_a": ["prompt engineering", "ai agents", "indie hacking", "mlops", "voice ai", "typescript"],
        "custom_b": ["llms", "generative ai", "bootstrapping", "deep learning", "nlp", "rust"],
        "typos_a": ["programing", "promt engineering", "artifical inteligence", "indie haking"],
        "compound_a": ["ai product design", "llm developer tools", "african ai startups"],
        "opaque_a": ["kente-llm", "accra-mesh"],
        "opaque_b": ["osu-agents", "volta-ml"],
        "opaque_bridge": ["kente-llm", "osu-agents", "accra-mesh", "volta-ml"],
        "role_pairs": [("founder", "investor"), ("engineer", "designer")],
        "seek_offer": [
            (["angel investing", "product design"], ["ai agents", "software engineering"]),
            (["ai startups", "backend"], ["angel investing", "venture capital"]),
        ],
    },
    {
        "name": "ghana_fintech_operators",
        "std_a": ["finance", "accounting"],
        "std_b": ["economics", "financial planning"],
        "custom_a": ["fintech", "mobile money", "remittances", "insurtech", "angel investing"],
        "custom_b": ["payments", "momo", "microfinance", "wealth management", "venture capital"],
        "typos_a": ["fintec", "finanse", "microfinanse", "investng"],
        "compound_a": ["mobile money rails", "african fintech startups", "green finance"],
        "opaque_a": ["cedi-rails", "accra-ledger"],
        "opaque_b": ["momo-guild", "gh-clearing"],
        "opaque_bridge": ["cedi-rails", "momo-guild", "accra-ledger", "gh-clearing"],
        "role_pairs": [("founder", "investor"), ("operator", "founder")],
        "seek_offer": [
            (["venture capital", "compliance"], ["fintech", "mobile money"]),
            (["fintech founders", "payments"], ["angel investing", "financial planning"]),
        ],
    },
    {
        "name": "west_african_music_culture",
        "std_a": ["music", "songwriting"],
        "std_b": ["music production", "djing"],
        "custom_a": ["afrobeats", "highlife", "asakaa", "afro soul", "vinyl"],
        "custom_b": ["amapiano", "afrofusion", "azonto", "beatmaking", "live music"],
        "typos_a": ["afrobeat", "amapaino", "songwritting", "hiplif"],
        "compound_a": ["west african music", "ghana live concerts", "afrobeats audio engineering"],
        "opaque_a": ["osu-vinyl", "labadi-bpm"],
        "opaque_b": ["goldcoast-synth", "accra-dub"],
        "opaque_bridge": ["osu-vinyl", "goldcoast-synth", "labadi-bpm", "accra-dub"],
        "role_pairs": [("creator", "producer"), ("creator", "marketer")],
        "seek_offer": [
            (["music distribution", "event hosting"], ["afrobeats", "songwriting"]),
            (["afrobeats artists", "beatmaking"], ["event planning", "pr"]),
        ],
    },
    {
        "name": "african_cinema_photo",
        "std_a": ["movies", "filmmaking", "photography"],
        "std_b": ["cinema", "screenwriting", "portrait photography"],
        "custom_a": ["ghanaian cinema", "ghallywood", "street photography", "analog photography", "documentaries"],
        "custom_b": ["african cinema", "nollywood", "film photography", "cinematography", "short films"],
        "typos_a": ["fotography", "filmaking", "cinematograpy", "documentries"],
        "compound_a": ["west african documentaries", "visual storytelling film", "accra street photography"],
        "opaque_a": ["jamestown-35mm", "kumasi-reels"],
        "opaque_b": ["silver-screen-gh", "oshodi-lens"],
        "opaque_bridge": ["jamestown-35mm", "silver-screen-gh", "kumasi-reels", "oshodi-lens"],
        "role_pairs": [("creator", "producer"), ("mentor", "mentee")],
        "seek_offer": [
            (["film funding", "producers"], ["ghanaian cinema", "directing"]),
            (["indie filmmakers", "screenwriting"], ["cinematography", "video editing"]),
        ],
    },
    {
        "name": "brand_ux_design_studio",
        "std_a": ["design", "graphic design"],
        "std_b": ["typography", "brand identity"],
        "custom_a": ["ux research", "product design", "figma", "motion graphics", "creative direction"],
        "custom_b": ["user research", "interaction design", "design systems", "packaging design", "branding"],
        "typos_a": ["desgin", "tipography", "ux reserch", "brand idenity"],
        "compound_a": ["ai product design", "editorial poster design", "human centered design"],
        "opaque_a": ["iconka-grid", "cantonments-type"],
        "opaque_b": ["forma-gh", "accra-kerning"],
        "opaque_bridge": ["iconka-grid", "forma-gh", "cantonments-type", "accra-kerning"],
        "role_pairs": [("designer", "engineer"), ("hiring", "job_seeker")],
        "seek_offer": [
            (["frontend engineer", "startup clients"], ["ux research", "brand identity"]),
            (["product design", "design systems"], ["fullstack", "typescript"]),
        ],
    },
    {
        "name": "agritech_climate_impact",
        "std_a": ["business", "small business"],
        "std_b": ["entrepreneurship", "startups"],
        "custom_a": ["agritech", "solar energy", "cocoa tech", "food security", "hydroponics"],
        "custom_b": ["climate tech", "renewable energy", "sustainability", "cleantech", "circular economy"],
        "typos_a": ["agritek", "sustainabilty", "climte tech", "agricultur"],
        "compound_a": ["african climate tech", "solar agritech supply chain", "green finance impact"],
        "opaque_a": ["ashanti-yield", "volta-solar"],
        "opaque_b": ["savanna-grid", "cocoa-mesh"],
        "opaque_bridge": ["ashanti-yield", "savanna-grid", "volta-solar", "cocoa-mesh"],
        "role_pairs": [("founder", "investor"), ("researcher", "operator")],
        "seek_offer": [
            (["green finance", "impact investors"], ["agritech", "solar energy"]),
            (["agritech founders", "climate tech"], ["public policy", "partnerships"]),
        ],
    },
    {
        "name": "food_travel_storytellers",
        "std_a": ["food", "cooking", "travel"],
        "std_b": ["culinary arts", "hospitality", "tourism"],
        "custom_a": ["jollof debate", "waakye", "slow travel", "specialty coffee", "detty december"],
        "custom_b": ["ghanaian food", "street food", "cultural tourism", "solo travel", "fine dining"],
        "typos_a": ["jolof debate", "hospitlity", "travl", "cofee"],
        "compound_a": ["west african street food", "ghana cultural tourism", "accra specialty coffee"],
        "opaque_a": ["makola-tasting", "capecoast-trail"],
        "opaque_b": ["spiceroute-gh", "elmina-nomads"],
        "opaque_bridge": ["makola-tasting", "spiceroute-gh", "capecoast-trail", "elmina-nomads"],
        "role_pairs": [("creator", "marketer"), ("introvert", "connector")],
        "seek_offer": [
            (["hospitality partners", "event hosting"], ["ghanaian food", "culinary arts"]),
            (["slow travel", "food storytelling"], ["content strategy", "photography"]),
        ],
    },
    {
        "name": "padel_biohacking_wellness",
        "std_a": ["sports", "running", "fitness"],
        "std_b": ["football", "basketball", "fitness"],
        "custom_a": ["padel", "biohacking", "sleep optimization", "trail running", "calisthenics"],
        "custom_b": ["tennis", "longevity", "strength training", "marathons", "nutrition"],
        "typos_a": ["padle", "biohaking", "fitnes", "runing"],
        "compound_a": ["longevity sports science", "padel fitness club", "marathon strength training"],
        "opaque_a": ["legon-padel", "aburi-5am"],
        "opaque_b": ["vitality-gh", "accra-striders"],
        "opaque_bridge": ["legon-padel", "vitality-gh", "aburi-5am", "accra-striders"],
        "role_pairs": [("introvert", "connector"), ("mentor", "mentee")],
        "seek_offer": [
            (["padel partners", "running club"], ["biohacking", "nutrition"]),
            (["longevity", "strength training"], ["mindfulness", "sports science"]),
        ],
    },
    {
        "name": "fashion_streetwear_arts",
        "std_a": ["fashion", "streetwear"],
        "std_b": ["clothing design", "styling"],
        "custom_a": ["kente", "african fashion", "sneakers", "chale wote", "textiles"],
        "custom_b": ["sustainable fashion", "tailoring", "contemporary african art", "accra arts", "thrifting"],
        "typos_a": ["fashon", "streetware", "stlying", "textles"],
        "compound_a": ["ghanaian streetwear textiles", "sustainable african fashion", "accra art galleries"],
        "opaque_a": ["kente-loom", "accra-atelier"],
        "opaque_b": ["indigo-drop", "osu-runway"],
        "opaque_bridge": ["kente-loom", "indigo-drop", "accra-atelier", "osu-runway"],
        "role_pairs": [("creator", "producer"), ("designer", "marketer")],
        "seek_offer": [
            (["fashion photography", "brand strategy"], ["streetwear", "kente"]),
            (["emerging designers", "textiles"], ["art galleries", "pr"]),
        ],
    },
    {
        "name": "books_games_salons",
        "std_a": ["books", "reading", "chess"],
        "std_b": ["literature", "fiction", "board games"],
        "custom_a": ["african literature", "podcasts", "oware", "newsletters", "philosophy"],
        "custom_b": ["creative writing", "audio storytelling", "strategy games", "book club", "salon dinners"],
        "typos_a": ["literatur", "podcats", "ches", "philosopy"],
        "compound_a": ["african literature salon", "indie strategy games", "podcast storytelling"],
        "opaque_a": ["legon-salon", "twi-readers"],
        "opaque_b": ["midnight-oware", "accra-folio"],
        "opaque_bridge": ["legon-salon", "midnight-oware", "twi-readers", "accra-folio"],
        "role_pairs": [("introvert", "connector"), ("mentor", "mentee")],
        "seek_offer": [
            (["book club", "deep conversation"], ["african literature", "philosophy"]),
            (["strategy games", "podcast guests"], ["creative writing", "hosting"]),
        ],
    },
]


def generate_benchmark_dataset(
    n_guests: int = 600,
    seed: int = 20261214,
) -> Tuple[List[Dict[str, Any]], Dict[int, Dict[int, float]], Dict[str, Any]]:
    """
    Generate 600 guest profiles split across 10 communities with disjoint A/B sub-vocabularies.
    Ground-truth positives for a guest on side A are guests in the SAME community on side B
    (forcing TRUE semantic understanding with ZERO exact tag overlap!).
    Also includes bridge guests for online hypergraph diffusion of opaque event tags.
    """
    rng = random.Random(seed)
    guests: List[Dict[str, Any]] = []
    categories: Dict[str, List[int]] = defaultdict(list)

    for idx in range(n_guests):
        c_id = idx % len(COMMUNITY_SPECS)
        comm = COMMUNITY_SPECS[c_id]
        # Half the community uses side A, half uses side B (disjoint vocabulary!)
        side = "A" if (idx // len(COMMUNITY_SPECS)) % 2 == 0 else "B"

        # Assign regime
        slot = (idx // (2 * len(COMMUNITY_SPECS))) % 6
        interests: List[str] = []

        if slot == 0:
            # Standard known tags (from compatibility.mjs families, disjoint A vs B)
            pool = comm["std_a"] if side == "A" else comm["std_b"]
            extra = comm["custom_a"] if side == "A" else comm["custom_b"]
            interests = list(pool) + rng.sample(extra, k=2)
            categories["standard_known_families"].append(idx)
        elif slot == 1:
            # 100% Unseen custom tags (disjoint A vs B — 0% in compatibility.mjs!)
            pool = comm["custom_a"] if side == "A" else comm["custom_b"]
            interests = rng.sample(pool, k=4)
            categories["unseen_custom_disjoint"].append(idx)
        elif slot == 2:
            # Typos & morphological noise (side A has typos, side B has clean unseen custom!)
            if side == "A":
                interests = rng.sample(comm["typos_a"], k=3) + [rng.choice(comm["custom_a"])]
            else:
                interests = rng.sample(comm["custom_b"], k=4)
            categories["typos_morphological"].append(idx)
        elif slot == 3:
            # Compound tags & multi-faceted interests
            if side == "A":
                interests = list(comm["compound_a"]) + [rng.choice(comm["custom_a"])]
            else:
                interests = rng.sample(comm["custom_b"], k=4)
            categories["compound_tags"].append(idx)
        elif slot == 4:
            # Purely opaque event-only tags (NOT in any ontology — tests hypergraph diffusion!)
            # Side A gets opaque_a only; Side B gets opaque_b only!
            # They can ONLY be matched via the bridge guests in slot 5!
            interests = list(comm["opaque_a"]) if side == "A" else list(comm["opaque_b"])
            categories["opaque_hypergraph_only"].append(idx)
        else:
            # Hypergraph bridge guests: carry opaque_bridge + 1 custom tag (teaches hypergraph!)
            interests = rng.sample(comm["opaque_bridge"], k=3) + [
                rng.choice(comm["custom_a"] if side == "A" else comm["custom_b"])
            ]
            categories["hypergraph_bridges"].append(idx)

        # Assign complementary roles & seeking/offering (side A complements side B!)
        rp = comm["role_pairs"][idx % len(comm["role_pairs"])]
        my_role = rp[0] if side == "A" else rp[1]
        partner_role = rp[1] if side == "A" else rp[0]
        so = comm["seek_offer"][0] if side == "A" else comm["seek_offer"][1]

        guests.append({
            "id": f"g_{idx:04d}",
            "consent": True,
            "interests": list(dict.fromkeys(interests)),
            "role": my_role,
            "seeking": list(so[0]),
            "offering": list(so[1]),
            "_comm": c_id,
            "_side": side,
            "_slot": slot,
            "_partner_role": partner_role,
        })

    # Ground-truth relevance:
    # We evaluate CROSS-SIDE retrieval (side A -> side B and side B -> side A within same community)
    # so exact-string matching cannot cheat!
    # Grade 3.0: Same community, opposite side (disjoint vocab) AND complementary role pair
    # Grade 2.0: Same community, opposite side (disjoint vocab, pure semantic match)
    # Grade 1.0: Same community, same side (trivial lexical match — lower weight than true cross-vocab)
    gt_rel: Dict[int, Dict[int, float]] = {}
    for i in range(n_guests):
        gi = guests[i]
        rel_i: Dict[int, float] = {}
        for j in range(n_guests):
            if i == j:
                continue
            gj = guests[j]
            if gi["_comm"] == gj["_comm"] and gi["_side"] != gj["_side"]:
                comp = (gi["_partner_role"] == gj["role"] and gj["_partner_role"] == gi["role"])
                rel_i[j] = 3.0 if comp else 2.0
        gt_rel[i] = rel_i

    # Tag statistics vs compatibility.mjs
    total_occ = 0
    unseen_occ = 0
    unique_tags = set()
    unseen_unique = set()
    for g in guests:
        for t in g["interests"]:
            total_occ += 1
            nt = offscript_norm(t)
            unique_tags.add(nt)
            if nt not in OFFSCRIPT_TOPIC:
                unseen_occ += 1
                unseen_unique.add(nt)

    stats = {
        "n_guests": n_guests,
        "total_tag_occurrences": total_occ,
        "unseen_tag_occurrences": unseen_occ,
        "unseen_occurrence_rate": round(unseen_occ / max(1, total_occ), 4),
        "unique_tags": len(unique_tags),
        "unseen_unique_tags": len(unseen_unique),
        "unseen_unique_rate": round(len(unseen_unique) / max(1, len(unique_tags)), 4),
    }
    return guests, gt_rel, {"categories": dict(categories), "stats": stats}


# =============================================================================
# 6. Information Retrieval Metrics (Cross-Vocabulary Recall@K, NDCG@8, MRR)
# =============================================================================

def evaluate_cross_vocab_rankings(
    rankings: List[List[Tuple[int, float]]],
    guests: Sequence[Dict[str, Any]],
    gt_rel: Dict[int, Dict[int, float]],
    subset_indices: Optional[Sequence[int]] = None,
    k_list: Tuple[int, ...] = (5, 8, 10),
) -> Dict[str, float]:
    """
    Evaluate retrieval against the opposite-side candidate pool (disjoint vocabulary,
    eliminating trivial exact-string duplicates from the same side).
    """
    indices = list(subset_indices) if subset_indices is not None else list(range(len(rankings)))
    recalls = {k: [] for k in k_list}
    ndcg8_list = []
    mrr_list = []
    zero_top8_list = []

    for i in indices:
        rel_map = gt_rel[i]
        positives = {j for j, r in rel_map.items() if r >= 2.0}
        if not positives:
            continue

        side_i = guests[i]["_side"]
        # Filter candidate list to opposite side (strict disjoint-vocabulary evaluation!)
        opp_ranked = [(j, s) for j, s in rankings[i] if guests[j]["_side"] != side_i]
        ranked_ids = [j for j, _ in opp_ranked]
        ranked_scores = [s for _, s in opp_ranked]

        for k in k_list:
            hits = sum(1 for j in ranked_ids[:k] if j in positives)
            recalls[k].append(hits / min(k, len(positives)))

        dcg = 0.0
        for pos, j in enumerate(ranked_ids[:8]):
            g = rel_map.get(j, 0.0)
            if g > 0:
                dcg += (2.0 ** g - 1.0) / math.log2(pos + 2.0)
        ideal_grades = sorted(rel_map.values(), reverse=True)[:8]
        idcg = sum((2.0 ** g - 1.0) / math.log2(pos + 2.0) for pos, g in enumerate(ideal_grades))
        ndcg8_list.append(dcg / idcg if idcg > 0 else 0.0)

        rr = 0.0
        for pos, j in enumerate(ranked_ids[:20]):
            if j in positives:
                rr = 1.0 / (pos + 1.0)
                break
        mrr_list.append(rr)

        top8_scores = ranked_scores[:8]
        zero_top8_list.append(sum(1 for s in top8_scores if s <= 1e-9) / max(1, len(top8_scores)))

    out = {
        "n_queries": len(ndcg8_list),
        "NDCG@8": round(float(np.mean(ndcg8_list)), 4) if ndcg8_list else 0.0,
        "MRR": round(float(np.mean(mrr_list)), 4) if mrr_list else 0.0,
        "ZeroScoreRate@8": round(float(np.mean(zero_top8_list)), 4) if zero_top8_list else 0.0,
    }
    for k in k_list:
        out[f"Recall@{k}"] = round(float(np.mean(recalls[k])), 4) if recalls[k] else 0.0
    return out


# =============================================================================
# 7. Focused Diagnostic Probes
# =============================================================================

def run_diagnostic_probes(engine: TeamGammaSemanticEngine) -> Dict[str, Any]:
    probe_guests = [
        {"id": "q0", "interests": ["afrobeats", "amapiano", "ghanaian cinema"], "role": "creator", "seeking": ["music producer"], "offering": ["songwriting"]},
        {"id": "q1", "interests": ["highlife", "music production", "african cinema"], "role": "producer", "seeking": ["afrobeats"], "offering": ["music producer"]},
        {"id": "q2", "interests": ["agritech", "fintech", "angel investing"], "role": "investor", "seeking": ["agritech", "fintech"], "offering": ["angel investing"]},
        {"id": "q3", "interests": ["climate tech", "mobile money", "startups"], "role": "founder", "seeking": ["angel investing"], "offering": ["agritech", "fintech"]},
        {"id": "q4", "interests": ["ux research", "ai product design", "prompt engineering"], "role": "designer", "seeking": ["engineer"], "offering": ["ux research", "ai product design"]},
        {"id": "q5", "interests": ["product design", "machine learning", "indie hacking"], "role": "engineer", "seeking": ["product design"], "offering": ["software engineering"]},
        {"id": "q6", "interests": ["fotography", "slow travel", "jollof debate"], "role": "introvert", "seeking": ["travel"], "offering": ["photography"]},
        {"id": "q7", "interests": ["photography", "cultural tourism", "ghanaian food"], "role": "connector", "seeking": ["photography"], "offering": ["cultural tourism"]},
        {"id": "q8", "interests": ["padel", "biohacking"], "role": "mentee", "seeking": ["mentor"], "offering": ["fitness"]},
        {"id": "q9", "interests": ["tennis", "longevity", "fitness"], "role": "mentor", "seeking": ["mentee"], "offering": ["coaching"]},
        # Opaque unseen event tags
        {"id": "oov_a", "interests": ["zulu-synth-99", "kwame-wave-x"]},
        {"id": "oov_b", "interests": ["kwame-wave-x", "accra-rhythm-z"]},
        {"id": "oov_c", "interests": ["zulu-synth-99", "afrobeats", "amapiano"]},
        {"id": "oov_d", "interests": ["accra-rhythm-z", "highlife", "music production"]},
        {"id": "oov_e", "interests": ["zulu-synth-99", "kwame-wave-x", "afrobeats"]},
        {"id": "oov_f", "interests": ["kwame-wave-x", "accra-rhythm-z", "amapiano"]},
        # Unrelated control
        {"id": "ctrl", "interests": ["chess", "accounting", "baking"]},
    ]
    base = OffscriptBaselineEngine(probe_guests)
    idx = engine.fit_event(probe_guests)

    pairs = [
        ("afrobeats/amapiano/ghanaian_cinema <-> highlife/music_prod/african_cinema", 0, 1),
        ("agritech/fintech/investor <-> climate/momo/founder", 2, 3),
        ("ux_research/ai_product_design/designer <-> ml/indie_hacking/engineer", 4, 5),
        ("fotography(typo)/slow_travel/jollof_debate/introvert <-> photography/tourism/ghanaian_food/connector", 6, 7),
        ("padel/biohacking/mentee <-> tennis/longevity/fitness/mentor", 8, 9),
        ("OOV_hypergraph: [zulu-synth-99, kwame-wave-x] <-> [kwame-wave-x, accra-rhythm-z]", 10, 11),
        ("OOV_hypergraph_bridge: [zulu-synth-99, kwame-wave-x] <-> [accra-rhythm-z, highlife, music_prod]", 10, 13),
        ("unrelated_control: afrobeats_creator <-> chess/accounting/baking", 0, 16),
    ]
    rows = []
    for label, i, j in pairs:
        s_base = base.score(i, j)
        s_hom = idx.sinkhorn_homophily(i, j)
        s_comp, d_ij, d_ji = idx.complementarity_score(i, j)
        s_tot = idx.score_pair(i, j)
        rows.append({
            "pair": label,
            "offscript_baseline": round(s_base, 4),
            "gamma_homophily_ot": round(s_hom, 4),
            "gamma_complementarity": round(s_comp, 4),
            "gamma_dir_i_to_j": round(d_ij, 4),
            "gamma_dir_j_to_i": round(d_ji, 4),
            "gamma_total": round(s_tot, 4),
        })
    return {"pair_diagnostics": rows}


# =============================================================================
# 8. Speed & Memory Scaling Benchmark (n = 100, 1000, 5000)
# =============================================================================

def benchmark_scaling(
    engine: TeamGammaSemanticEngine,
    sizes: Tuple[int, ...] = (100, 1000, 5000),
) -> List[Dict[str, Any]]:
    scaling_results = []
    rng = random.Random(999)
    all_tags = [
        t for comm in COMMUNITY_SPECS
        for t in (comm["custom_a"] + comm["custom_b"] + comm["std_a"] + comm["typos_a"])
    ]

    for n in sizes:
        guests = []
        for i in range(n):
            comm = COMMUNITY_SPECS[i % len(COMMUNITY_SPECS)]
            side_pool = comm["custom_a"] if i % 2 == 0 else comm["custom_b"]
            tags = list(dict.fromkeys(
                rng.sample(side_pool, k=3)
                + [rng.choice(all_tags)]
                + [f"custom-event-tag-{i % max(25, n // 4)}"]
            ))
            rp = comm["role_pairs"][i % len(comm["role_pairs"])]
            so = comm["seek_offer"][i % 2]
            guests.append({
                "id": f"s_{i}",
                "consent": True,
                "interests": tags,
                "role": rp[i % 2],
                "seeking": list(so[0]),
                "offering": list(so[1]),
            })

        # 1. Offscript O(n^2) baseline timing
        tracemalloc.start()
        t0 = time.perf_counter()
        base = OffscriptBaselineEngine(guests)
        if n <= 1000:
            _ = base.top_k_for_all(k=8)
            base_ms = (time.perf_counter() - t0) * 1000.0
            base_extrapolated = False
        else:
            t_fit = time.perf_counter() - t0
            sample_rows = 150
            t_q0 = time.perf_counter()
            for i in range(sample_rows):
                scored = [(j, base.score(i, j)) for j in range(n) if j != i]
                scored.sort(key=lambda x: (-x[1], x[0]))
            t_q = (time.perf_counter() - t_q0) * (n / sample_rows)
            base_ms = (t_fit + t_q) * 1000.0
            base_extrapolated = True
        _, base_peak_mem = tracemalloc.get_traced_memory()
        tracemalloc.stop()

        # 2. Team Gamma: Fit + Batched Low-Rank BLAS + Vectorized Sinkhorn OT Rerank
        tracemalloc.start()
        t0 = time.perf_counter()
        idx = engine.fit_event(guests)
        t_fit_gamma = (time.perf_counter() - t0) * 1000.0
        t1 = time.perf_counter()
        lr_rankings = idx.top_k_lowrank_rerank(k=8, pool_size=24)
        t_lr_query = (time.perf_counter() - t1) * 1000.0
        gamma_lr_total_ms = t_fit_gamma + t_lr_query
        _, gamma_lr_peak_mem = tracemalloc.get_traced_memory()
        tracemalloc.stop()

        # 3. Team Gamma: Fit + Inverted-Index/SimHash LSH + Vectorized Sinkhorn OT Rerank
        tracemalloc.start()
        t2 = time.perf_counter()
        lsh_rankings = idx.top_k_lsh_inverted_rerank(k=8, pool_size=24)
        t_lsh_query = (time.perf_counter() - t2) * 1000.0
        gamma_lsh_total_ms = t_fit_gamma + t_lsh_query
        _, gamma_lsh_peak_mem = tracemalloc.get_traced_memory()
        tracemalloc.stop()

        # Verify Top-8 approximation fidelity vs Exact All-Pairs Sinkhorn on 25 sampled queries
        sample_q = np.arange(0, min(n, 25), dtype=np.int32)
        all_others = np.array([[j for j in range(n) if j != i] for i in sample_q], dtype=np.int32)
        lam = engine.cfg.lambda_comp
        # Compute exact all-pairs Sinkhorn for the 25 sample queries in batches
        exact_overlap = []
        for qi_pos, i in enumerate(sample_q):
            q_arr = np.array([i], dtype=np.int32)
            c_arr = all_others[qi_pos : qi_pos + 1]
            s_exact = (1.0 - lam) * idx.batch_sinkhorn_homophily(q_arr, c_arr)[0] + lam * idx.batch_complementarity(q_arr, c_arr)[0]
            top8_exact = set(c_arr[0, np.argsort(-s_exact)[:8]].tolist())
            top8_lr = {j for j, _ in lr_rankings[int(i)]}
            exact_overlap.append(len(top8_exact & top8_lr) / 8.0)

        scaling_results.append({
            "n_guests": n,
            "offscript_baseline_ms": round(base_ms, 2),
            "offscript_extrapolated": base_extrapolated,
            "offscript_peak_mem_mb": round(base_peak_mem / (1024 * 1024), 2),
            "gamma_fit_ms": round(t_fit_gamma, 2),
            "gamma_lowrank_rerank_ms": round(gamma_lr_total_ms, 2),
            "gamma_lowrank_peak_mem_mb": round(gamma_lr_peak_mem / (1024 * 1024), 2),
            "gamma_lsh_rerank_ms": round(gamma_lsh_total_ms, 2),
            "gamma_lsh_peak_mem_mb": round(gamma_lsh_peak_mem / (1024 * 1024), 2),
            "speedup_lowrank_vs_baseline": round(base_ms / max(0.01, gamma_lr_total_ms), 2),
            "speedup_lsh_vs_baseline": round(base_ms / max(0.01, gamma_lsh_total_ms), 2),
            "lowrank_top8_fidelity_vs_exact_ot": round(float(np.mean(exact_overlap)), 4),
        })
    return scaling_results


# =============================================================================
# 9. Main Execution & Report Generation
# =============================================================================

def main() -> None:
    repo_root = "/working_dir/c_fd1a21bd3b4c52d2/workspace/pitchnight"
    out_path = "/working_dir/c_fd1a21bd3b4c52d2/workspace/oago_research/results/team_gamma_report.json"
    os.makedirs(os.path.dirname(out_path), exist_ok=True)

    print("=== Team Gamma: Dynamic Semantic & Complementarity Engine Benchmark ===")
    t_start = time.perf_counter()

    # 1. Verify exact baseline parity with Node.js compatibility.mjs
    parity = verify_baseline_against_node(repo_root)
    print(f"[1/5] Node.js compatibility.mjs parity: {parity}")

    # 2. Initialize Team Gamma Engine & measure artifact footprint (<150KB check)
    engine = TeamGammaSemanticEngine()
    footprint = engine.serialized_footprint_bytes()
    print(f"[2/5] Model footprint: {footprint['raw_json_kb']} KB JSON / {footprint['gzip_kb']} KB gzipped "
          f"({footprint['num_domains']} domains, {footprint['num_ontology_terms']} terms)")
    assert footprint["raw_json_bytes"] < 150 * 1024, "Model exceeds 150KB budget!"

    # 3. Generate 600-guest disjoint-vocabulary benchmark & run full ablation
    guests, gt_rel, meta = generate_benchmark_dataset(n_guests=600)
    ds_stats = meta["stats"]
    categories = meta["categories"]
    print(f"[3/5] Benchmark dataset: {ds_stats['n_guests']} guests, "
          f"{ds_stats['unseen_occurrence_rate']*100:.1f}% unseen tag occurrences, "
          f"{ds_stats['unseen_unique_rate']*100:.1f}% unseen unique tags")

    # Baseline Offscript (retrieve top 80 so after filtering to opposite side >=20 remain)
    base_engine = OffscriptBaselineEngine(guests)
    base_rankings = base_engine.top_k_for_all(k=80)
    base_metrics = evaluate_cross_vocab_rankings(base_rankings, guests, gt_rel)

    ablation_configs = [
        ("view_a_morph_only", dict(enable_morph=True, enable_manifold=False, enable_hypergraph=False, enable_complementarity=False), True),
        ("view_b_manifold_only", dict(enable_morph=False, enable_manifold=True, enable_hypergraph=False, enable_complementarity=False), True),
        ("views_ab_greedy_matching", dict(enable_morph=True, enable_manifold=True, enable_hypergraph=False, enable_complementarity=False), False),
        ("views_ab_sinkhorn_ot", dict(enable_morph=True, enable_manifold=True, enable_hypergraph=False, enable_complementarity=False), True),
        ("views_abc_plus_hypergraph_diffusion", dict(enable_morph=True, enable_manifold=True, enable_hypergraph=True, enable_complementarity=False), True),
        ("team_gamma_full_engine", dict(enable_morph=True, enable_manifold=True, enable_hypergraph=True, enable_complementarity=True), True),
    ]

    ablation_results: Dict[str, Dict[str, float]] = {"offscript_baseline": base_metrics}
    full_rankings = None

    print(f"   - {'offscript_baseline':38s}: NDCG@8={base_metrics['NDCG@8']:.4f} | R@5={base_metrics['Recall@5']:.4f} | "
          f"R@8={base_metrics['Recall@8']:.4f} | MRR={base_metrics['MRR']:.4f} | Zero@8={base_metrics['ZeroScoreRate@8']:.4f}")

    for name, kwargs, use_ot in ablation_configs:
        idx = engine.fit_event(guests, **kwargs)
        ranks = idx.top_k_lowrank_rerank(k=80, pool_size=120, use_sinkhorn=use_ot)
        metrics = evaluate_cross_vocab_rankings(ranks, guests, gt_rel)
        ablation_results[name] = metrics
        if name == "team_gamma_full_engine":
            full_rankings = ranks
        print(f"   - {name:38s}: NDCG@8={metrics['NDCG@8']:.4f} | R@5={metrics['Recall@5']:.4f} | "
              f"R@8={metrics['Recall@8']:.4f} | MRR={metrics['MRR']:.4f} | Zero@8={metrics['ZeroScoreRate@8']:.4f}")

    # Per-category breakdown
    category_breakdown: Dict[str, Dict[str, Any]] = {}
    for cat_name in [
        "standard_known_families",
        "unseen_custom_disjoint",
        "typos_morphological",
        "compound_tags",
        "opaque_hypergraph_only",
        "hypergraph_bridges",
    ]:
        idxs = categories[cat_name]
        category_breakdown[cat_name] = {
            "offscript_baseline": evaluate_cross_vocab_rankings(base_rankings, guests, gt_rel, subset_indices=idxs),
            "team_gamma_full": evaluate_cross_vocab_rankings(full_rankings, guests, gt_rel, subset_indices=idxs),
        }

    # 4. Focused Diagnostic Probes
    print("[4/5] Running focused diagnostic probes...")
    diagnostics = run_diagnostic_probes(engine)

    # 5. Speed & Memory Scaling (n = 100, 1000, 5000)
    print("[5/5] Running speed & memory scaling benchmarks (n=100, 1000, 5000)...")
    scaling = benchmark_scaling(engine, sizes=(100, 1000, 5000))
    for s in scaling:
        print(f"   - n={s['n_guests']:4d}: Baseline={s['offscript_baseline_ms']:9.1f}ms | "
              f"Gamma-LowRank={s['gamma_lowrank_rerank_ms']:7.1f}ms ({s['speedup_lowrank_vs_baseline']:6.1f}x) | "
              f"Gamma-LSH={s['gamma_lsh_rerank_ms']:7.1f}ms ({s['speedup_lsh_vs_baseline']:6.1f}x) | "
              f"OT-Fidelity={s['lowrank_top8_fidelity_vs_exact_ot']:.3f}")

    report = {
        "team": "Team Gamma (Semantic Understanding & Dynamic Custom Interests)",
        "date": "2026-12-14",
        "baseline_parity_with_node": parity,
        "model_footprint": footprint,
        "dataset_stats": ds_stats,
        "ablation_study": ablation_results,
        "category_breakdown": category_breakdown,
        "diagnostic_probes": diagnostics,
        "scaling_benchmark": scaling,
        "total_benchmark_seconds": round(time.perf_counter() - t_start, 2),
    }

    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)
    print(f"\nSaved complete report to {out_path} in {report['total_benchmark_seconds']}s.")


if __name__ == "__main__":
    main()
