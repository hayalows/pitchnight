import { performance } from 'node:perf_hooks';
import { writeFileSync } from 'node:fs';
import { plan as connPlan } from '../pitchnight/connection/engine.mjs';
import { interestPlan as fastPlan } from '../pitchnight/pass/intelligence-fast.mjs';
import { interestPlan as v095Plan } from '../pitchnight/pass/intelligence-v095.mjs';
import { optimizeSeats, seatNeighborPairs } from '../pitchnight/pass/seating-engine.mjs';
import { propose as adaptivePropose } from '../pitchnight/pass/adaptive-planner.mjs';
import { compatibilityGraph } from '../pitchnight/pass/compatibility.mjs';

const TOPIC_POOL = [
  'finance', 'accounting', 'investment banking', 'economics',
  'music', 'songwriting', 'music production', 'djing',
  'design', 'graphic design', 'typography', 'brand identity',
  'technology', 'software engineering', 'coding', 'web development',
  'sports', 'football', 'basketball', 'running',
  'food', 'cooking', 'baking', 'culinary arts',
  'books', 'reading', 'fiction', 'literature',
  'business', 'entrepreneurship', 'startups', 'small business',
  'travel', 'tourism', 'hospitality',
  'movies', 'filmmaking', 'cinema',
  'fashion', 'streetwear', 'styling',
  'photography', 'photojournalism',
  'board games', 'chess', 'strategy games',
  'podcasts', 'ai research', 'climate tech', 'education'
];
const GOALS = ['network', 'learn', 'collaborate', 'hire', 'fundraise'];
const PARTS = ['active', 'observer', 'speaker', 'facilitator'];

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function generateDataset(n, seed = 42) {
  const rand = makeRng(seed + n * 7919);
  const guests = [];
  for (let i = 0; i < n; i++) {
    const optIn = rand() < 0.88;
    const k = optIn ? 2 + Math.floor(rand() * 4) : 0;
    const interests = [];
    const seen = new Set();
    for (let t = 0; t < k; t++) {
      // Slight Zipfian skew so some tags are common and some rare
      const idx = Math.floor(Math.pow(rand(), 1.35) * TOPIC_POOL.length);
      const tag = TOPIC_POOL[Math.min(TOPIC_POOL.length - 1, idx)];
      if (!seen.has(tag)) {
        seen.add(tag);
        interests.push(tag);
      }
    }
    guests.push({
      id: `g${i}`,
      optIn,
      consent: optIn,
      interests,
      goal: optIn ? GOALS[Math.floor(rand() * GOALS.length)] : null,
      participation: optIn ? PARTS[Math.floor(rand() * PARTS.length)] : null,
      reference: `org_${Math.floor(rand() * Math.max(4, Math.floor(n / 5)))}`
    });
  }
  // Generate ~1.2% avoid pairs (capped so feasibility stays realistic)
  const avoid = [];
  const avoidSet = new Set();
  const targetAvoid = Math.min(Math.floor(n * 0.4), Math.floor(n * (n - 1) * 0.015));
  let guard = 0;
  while (avoid.length < targetAvoid && guard < targetAvoid * 20) {
    guard++;
    const a = Math.floor(rand() * n);
    const b = Math.floor(rand() * n);
    if (a === b) continue;
    const k = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (!avoidSet.has(k)) {
      avoidSet.add(k);
      avoid.push([guests[a].id, guests[b].id]);
    }
  }
  return { guests, avoid };
}

function measureMem() {
  const m = process.memoryUsage();
  return { rssMb: m.rss / (1024 * 1024), heapUsedMb: m.heapUsed / (1024 * 1024) };
}

// Fine-grained profiler for intelligence-v095.mjs (replicates exact algorithm with phase timers)
function profileV095(guests, avoid, size, rounds, seed, seatPairs) {
  const n = guests.length;
  const t0 = performance.now();
  const base = fastPlan(guests, avoid, size, rounds, seed, [], false);
  const tLegacy = performance.now() - t0;
  if (!base.ok) return { ok: false, error: base.error };

  const t1 = performance.now();
  const ids = guests.map(g => g.id);
  const idx = new Map(ids.map((id, i) => [id, i]));
  const key = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
  const pairs = (g, fn) => { for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) fn(g[i], g[j]); };
  const blocked = new Set(avoid.map(p => key(...p)));
  const { score: semanticScore } = compatibilityGraph(guests, p => p.optIn === true);
  const raw = guests.map(p => new Set(p.optIn ? p.interests : []));
  const freq = new Map();
  for (const l of raw) for (const t of l) freq.set(t, (freq.get(t) || 0) + 1);
  const w = t => 1 + Math.log((n + 1) / ((freq.get(t) || 0) + 1));
  const semantic = new Float64Array(n * n);
  const exact = new Float64Array(n * n);
  const anchor = new Uint8Array(n * n);
  const forbid = new Uint8Array(n * n);
  const compatible = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const k = i * n + j, l = j * n + i, A = guests[i], B = guests[j], a = raw[i], b = raw[j];
      forbid[k] = forbid[l] = Number(blocked.has(key(A.id, B.id)));
      const shared = [...a].filter(t => b.has(t));
      anchor[k] = anchor[l] = Number(shared.length > 0);
      let total = 0, common = 0;
      for (const t of new Set([...a, ...b])) { total += w(t); if (a.has(t) && b.has(t)) common += w(t); }
      const goals = A.optIn && B.optIn ? (0.15 * Number(!!A.goal && A.goal === B.goal) + 0.1 * Number(!!A.participation && A.participation === B.participation)) : 0;
      exact[k] = exact[l] = (total ? common / total : 0) + goals;
      const c = semanticScore(i, j);
      semantic[k] = semantic[l] = c;
      if (c > 0 && !forbid[k]) compatible[i] = compatible[j] = 1;
    }
  }
  const tMatrix = performance.now() - t1;

  const convert = rs => rs.map(r => r.map(g => g.filter(id => idx.has(id)).map(id => idx.get(id))));
  const seen = new Uint8Array(n * n), contacts = new Uint16Array(n), coverage = new Uint8Array(n), anchored = new Uint8Array(n), seatMatrix = new Uint8Array(n * n);
  for (const [a, b] of seatPairs) { const i = idx.get(a), j = idx.get(b); if (i !== undefined && j !== undefined) seatMatrix[i * n + j] = seatMatrix[j * n + i] = 1; }
  const tagIds = new Map();
  for (const set of raw) for (const t of set) if (!tagIds.has(t)) tagIds.set(t, tagIds.size);
  const rawIds = raw.map(x => [...x].map(t => tagIds.get(t))), tagMark = new Uint32Array(tagIds.size), localEx = new Uint8Array(12), localSem = new Uint8Array(12);

  let evalCalls = 0, evalTotalMs = 0, evalSeenFillMs = 0, evalScanMs = 0;
  function evaluate(rs) {
    evalCalls++;
    const e0 = performance.now();
    seen.fill(0);
    const e1 = performance.now();
    evalSeenFillMs += (e1 - e0);
    contacts.fill(0); coverage.fill(0); anchored.fill(0); tagMark.fill(0);
    let mark = 0, slots = 0, unique = 0, semanticAnchors = 0, interestAnchors = 0, affinity = 0, semanticAffinity = 0, eligible = 0, interestVariety = 0, seatRepeated = 0;
    function encounter(a, b) { slots++; const k = Math.min(a, b) * n + Math.max(a, b); if (!seen[k]) { seen[k] = 1; unique++; contacts[a]++; contacts[b]++; } }
    for (let ri = 0; ri < rs.length; ri++) for (const g of rs[ri]) {
      mark++; localEx.fill(0); localSem.fill(0);
      for (const a of g) { if (rawIds[a].length) eligible++; for (const t of rawIds[a]) if (tagMark[t] !== mark) { tagMark[t] = mark; interestVariety++; } }
      for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
        const a = g[i], b = g[j], k = a * n + b;
        encounter(a, b);
        if (anchor[k]) localEx[i] = localEx[j] = 1;
        if (semantic[k] > 0) localSem[i] = localSem[j] = 1;
        affinity += exact[k]; semanticAffinity += semantic[k];
        if (seatMatrix[k]) seatRepeated++;
      }
      for (let i = 0; i < g.length; i++) { if (localEx[i]) { interestAnchors++; anchored[g[i]] = 1; } if (localSem[i]) { semanticAnchors++; coverage[g[i]]++; } }
    }
    let minRounds = Infinity, covered = 0;
    for (let i = 0; i < n; i++) { if (coverage[i]) covered++; if (compatible[i]) minRounds = Math.min(minRounds, coverage[i]); }
    const e2 = performance.now();
    evalScanMs += (e2 - e1);
    evalTotalMs += (e2 - e0);
    return { uniquePairs: unique, repeatPairs: slots - unique, minContacts: Math.min(...contacts), maxContacts: Math.max(...contacts), interestAnchors, guestsWithAnchor: anchored.reduce((s, v) => s + v, 0), affinity: Math.round(affinity * 1000) / 1000, semanticAnchors, semanticCoveredGuests: covered, semanticMinRounds: Number.isFinite(minRounds) ? minRounds : 0, semanticAffinity: Math.round(semanticAffinity * 1000) / 1000, retainedDraftPairs: 0, seatedNeighborRepeats: seatRepeated };
  }

  const t2 = performance.now();
  const start = convert(base.schedule), floor = evaluate(start), spread = m => m.maxContacts - m.minContacts;
  const safe = m => m.uniquePairs >= floor.uniquePairs && m.minContacts >= floor.minContacts && spread(m) <= spread(floor) && m.interestAnchors >= floor.interestAnchors && m.guestsWithAnchor >= floor.guestsWithAnchor && m.affinity >= floor.affinity && m.semanticAnchors >= floor.semanticAnchors && m.semanticCoveredGuests >= floor.semanticCoveredGuests;
  const objective = m => [m.uniquePairs, m.minContacts, -spread(m), m.semanticCoveredGuests, m.semanticMinRounds, m.semanticAnchors, m.semanticAffinity, m.interestAnchors, m.affinity];
  const better = (a, b) => { const x = objective(a), y = objective(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
  let schedule = start, best = floor, state = (seed ^ 0x9e3779b9) >>> 0;
  const rand = m => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return Math.floor(state / 4294967296 * m); };
  const multiplicity = new Uint16Array(n * n), edge = (a, b) => Math.min(a, b) * n + Math.max(a, b);
  for (const round of schedule) for (const group of round) pairs(group, (a, b) => multiplicity[edge(a, b)]++);
  function uniqueDelta(A, B, a, b, x, y, commit = false) {
    let delta = 0;
    const update = (oldGuest, newGuest, other) => {
      const remove = edge(oldGuest, other), add = edge(newGuest, other);
      delta += Number(multiplicity[add] === 0) - Number(multiplicity[remove] === 1);
      if (commit) { multiplicity[remove]--; multiplicity[add]++; }
    };
    for (let i = 0; i < A.length; i++) if (i !== a) update(x, y, A[i]);
    for (let i = 0; i < B.length; i++) if (i !== b) update(y, x, B[i]);
    return delta;
  }
  const limit = Math.min(1800, Math.max(260, Math.floor(110000 / (n * rounds))));
  for (let t = 0; t < limit; t++) {
    const ri = rand(rounds), r = schedule[ri]; if (r.length < 2) break;
    const gi = rand(r.length), gj = rand(r.length); if (gi === gj) continue;
    const A = r[gi], B = r[gj], a = rand(A.length), b = rand(B.length), x = A[a], y = B[b];
    if (A.some((v, i) => i !== a && forbid[y * n + v]) || B.some((v, i) => i !== b && forbid[x * n + v])) continue;
    if (uniqueDelta(A, B, a, b, x, y) < 0) continue;
    A[a] = y; B[b] = x;
    const m = evaluate(schedule);
    if (safe(m) && better(m, best)) { uniqueDelta(A, B, a, b, x, y, true); best = m; } else { A[a] = x; B[b] = y; }
  }
  if (best.seatedNeighborRepeats > 0) {
    const quality = { ...best };
    for (let step = 0; step < Math.min(1000, Math.max(200, Math.floor(30000 / n))) && best.seatedNeighborRepeats > 0; step++) {
      const ri = rand(rounds), r = schedule[ri]; if (r.length < 2) break;
      const gi = rand(r.length), gj = rand(r.length); if (gi === gj) continue;
      const A = r[gi], B = r[gj], a = rand(A.length), b = rand(B.length), x = A[a], y = B[b];
      if (A.some((v, i) => i !== a && forbid[y * n + v]) || B.some((v, i) => i !== b && forbid[x * n + v])) continue;
      let seatDelta = 0;
      for (let i = 0; i < A.length; i++) if (i !== a) seatDelta += seatMatrix[y * n + A[i]] - seatMatrix[x * n + A[i]];
      for (let i = 0; i < B.length; i++) if (i !== b) seatDelta += seatMatrix[x * n + B[i]] - seatMatrix[y * n + B[i]];
      if (seatDelta >= 0) continue;
      A[a] = y; B[b] = x;
      const m = evaluate(schedule);
      if (m.seatedNeighborRepeats < best.seatedNeighborRepeats && m.uniquePairs >= quality.uniquePairs && m.minContacts >= quality.minContacts && spread(m) <= spread(quality) && m.interestAnchors >= quality.interestAnchors && m.guestsWithAnchor >= quality.guestsWithAnchor && m.affinity >= quality.affinity && m.semanticAnchors >= quality.semanticAnchors && m.semanticCoveredGuests >= quality.semanticCoveredGuests && m.semanticMinRounds >= quality.semanticMinRounds && m.semanticAffinity >= quality.semanticAffinity) { best = m; } else { A[a] = x; B[b] = y; }
    }
  }
  const tSearchTotal = performance.now() - t2;
  const totalMs = performance.now() - t0;
  // Dense typed arrays in v095 (22 bytes * n^2) + fast (11 bytes * n^2)
  const denseBytesV095 = 22 * n * n;
  const denseBytesFast = 11 * n * n;
  return {
    ok: true,
    n,
    total_ms: +totalMs.toFixed(3),
    legacy_plan_ms: +tLegacy.toFixed(3),
    matrix_build_ms: +tMatrix.toFixed(3),
    search_total_ms: +tSearchTotal.toFixed(3),
    eval_calls: evalCalls,
    eval_total_ms: +evalTotalMs.toFixed(3),
    eval_seen_fill_ms: +evalSeenFillMs.toFixed(3),
    eval_scan_ms: +evalScanMs.toFixed(3),
    search_overhead_ms: +(tSearchTotal - evalTotalMs).toFixed(3),
    eval_share_of_search_pct: +(100 * evalTotalMs / Math.max(0.001, tSearchTotal)).toFixed(1),
    dense_matrix_mb_v095_only: +(denseBytesV095 / (1024 * 1024)).toFixed(4),
    dense_matrix_mb_combined: +((denseBytesV095 + denseBytesFast) / (1024 * 1024)).toFixed(4)
  };
}

// Fine-grained profiler for seating-engine.mjs
function profileSeating(people, blocks, rows, perRow, seed) {
  const n = people.length, cap = rows * perRow;
  const t0 = performance.now();
  const ids = people.map(p => p.id), idx = new Map(ids.map((id, i) => [id, i]));
  const weights = new Int32Array(n * n), forbidden = new Uint8Array(n * n), degree = new Uint16Array(n);
  const graph = compatibilityGraph(people, p => p.consent === true);
  for (const [a, b] of blocks) { const i = idx.get(a), j = idx.get(b); if (i !== undefined && j !== undefined && i !== j) { forbidden[i * n + j] = forbidden[j * n + i] = 1; degree[i]++; degree[j]++; } }
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (forbidden[i * n + j]) continue;
    const v = graph.score(i, j);
    if (v > 0) { const same = people[i].reference && people[i].reference === people[j].reference; weights[i * n + j] = weights[j * n + i] = Math.max(1, Math.round(v * 10000 * (same ? 0.15 : 1))); }
  }
  const tMatrix = performance.now() - t0;
  const tFull0 = performance.now();
  const res = optimizeSeats(people, blocks, rows, perRow, null, seed);
  const tFull = performance.now() - tFull0;
  return {
    n,
    cap,
    ok: res.ok,
    total_ms: +tFull.toFixed(3),
    matrix_build_ms: +tMatrix.toFixed(3),
    search_and_construct_ms: +Math.max(0, tFull - tMatrix).toFixed(3),
    matrix_share_pct: +Math.min(100, 100 * tMatrix / Math.max(0.001, tFull)).toFixed(1),
    dense_matrix_mb: +((5 * n * n) / (1024 * 1024)).toFixed(4)
  };
}

function buildAdaptiveSnapshot(n, guests, avoid, perRow = 8, groupSize = 6) {
  // Simulate 5% dropouts and 5% new arrivals on top of a prior draft
  const dropCount = Math.max(1, Math.floor(n * 0.05));
  const priorGuests = guests.slice(0, n);
  const activeGuests = [
    ...guests.slice(dropCount, n),
    ...Array.from({ length: dropCount }, (_, k) => ({
      id: `new_${k}`,
      consent: true,
      interests: guests[k % n].interests
    }))
  ];
  const rowsCount = Math.ceil((n + 4) / perRow);
  const rows = Array.from({ length: rowsCount }, () => Array(perRow).fill(null));
  for (let i = 0; i < priorGuests.length; i++) {
    rows[Math.floor(i / perRow)][i % perRow] = priorGuests[i].id;
  }
  const numGroups = Math.ceil(n / groupSize);
  const makeGroups = (offset) => {
    const gs = Array.from({ length: numGroups }, () => []);
    for (let i = 0; i < priorGuests.length; i++) {
      gs[(i + offset) % numGroups].push(priorGuests[i].id);
    }
    return gs;
  };
  const caps = Array.from({ length: numGroups }, () => groupSize + 1);
  // Filter avoid pairs to active guests
  const activeSet = new Set(activeGuests.map(g => g.id));
  const blocks = avoid.filter(([a, b]) => activeSet.has(a) && activeSet.has(b));
  return {
    revision: 1,
    now: 0,
    end: 180,
    guests: activeGuests.map(g => ({ id: g.id, consent: !!g.optIn || !!g.consent, interests: g.interests || [] })),
    blocks,
    rows,
    accessible: [0, 1, perRow],
    closed: [],
    activities: [
      { id: 'r1', start: 0, min: 20, duration: 30, weight: 5, groups: makeGroups(0), capacities: caps },
      { id: 'r2', start: 35, min: 20, duration: 30, weight: 5, groups: makeGroups(1), capacities: caps },
      { id: 'r3', start: 70, min: 20, duration: 30, weight: 5, groups: makeGroups(2), capacities: caps }
    ]
  };
}

const SIZES = [20, 40, 56, 71, 120, 200, 400, 600];
const GROUP_SIZE = 6;
const ROUNDS = 4;
const PER_ROW = 8;
const SEED = 42;

const results = {
  config: { sizes: SIZES, group_size: GROUP_SIZE, rounds: ROUNDS, per_row: PER_ROW, seed: SEED, node_version: process.version },
  engines: {
    connection_engine: [],
    intelligence_fast: [],
    intelligence_v095: [],
    seating_engine: [],
    adaptive_planner: []
  },
  profiles: {
    intelligence_v095: [],
    seating_engine: []
  }
};

// Warmup V8 JIT on small instance
{
  const w = generateDataset(16, 99);
  connPlan({ guests: w.guests, avoid: w.avoid, size: 4, rounds: 3, seed: 1 });
  fastPlan(w.guests, w.avoid, 4, 3, 1);
  v095Plan(w.guests, w.avoid, 4, 3, 1);
  optimizeSeats(w.guests, w.avoid, 2, 8, null, 1);
}

for (const n of SIZES) {
  const { guests, avoid } = generateDataset(n, SEED);
  const rows = Math.ceil(n / PER_ROW);

  // 1. seating-engine.mjs
  let seatPairs = [];
  {
    const m0 = measureMem();
    const t0 = performance.now();
    let res;
    try {
      res = optimizeSeats(guests, avoid, rows, PER_ROW, null, SEED);
    } catch (e) {
      res = { ok: false, error: e.message };
    }
    const dt = performance.now() - t0;
    const m1 = measureMem();
    if (res.ok) {
      seatPairs = seatNeighborPairs({ published: true, perRow: PER_ROW, slots: res.slots }, guests);
    }
    results.engines.seating_engine.push({
      n, ok: !!res.ok, error: res.error || null,
      runtime_ms: +dt.toFixed(3),
      rss_mb: +m1.rssMb.toFixed(2),
      heap_delta_mb: +(m1.heapUsedMb - m0.heapUsedMb).toFixed(3),
      dense_matrix_mb: +((5 * n * n) / (1024 * 1024)).toFixed(4),
      anchors: res.metrics?.anchors ?? null,
      compatible_eligible: res.metrics?.compatibleEligible ?? null,
      pairs: res.metrics?.pairs ?? null,
      value: res.metrics?.value ?? null,
      attempts: res.metrics?.attempts ?? null,
      accepted: res.metrics?.accepted ?? null
    });
    results.profiles.seating_engine.push(profileSeating(guests, avoid, rows, PER_ROW, SEED));
  }

  // 2. connection/engine.mjs
  {
    const m0 = measureMem();
    const t0 = performance.now();
    let res;
    try {
      res = connPlan({ guests, avoid, size: GROUP_SIZE, rounds: ROUNDS, seed: SEED });
    } catch (e) {
      res = { ok: false, error: e.message };
    }
    const dt = performance.now() - t0;
    const m1 = measureMem();
    results.engines.connection_engine.push({
      n, ok: !!res.ok, error: res.error || null,
      runtime_ms: +dt.toFixed(3),
      rss_mb: +m1.rssMb.toFixed(2),
      heap_delta_mb: +(m1.heapUsedMb - m0.heapUsedMb).toFixed(3),
      unique_pairs: res.metrics?.uniquePairs ?? null,
      upper_bound: res.metrics?.upperBound ?? null,
      repeat_pairs: res.metrics?.repeatPairs ?? null,
      min_contacts: res.metrics?.minContacts ?? null,
      max_contacts: res.metrics?.maxContacts ?? null,
      violations: res.metrics?.violations ?? null
    });
  }

  // 3. pass/intelligence-fast.mjs
  {
    const m0 = measureMem();
    const t0 = performance.now();
    let res;
    try {
      res = fastPlan(guests, avoid, GROUP_SIZE, ROUNDS, SEED);
    } catch (e) {
      res = { ok: false, error: e.message };
    }
    const dt = performance.now() - t0;
    const m1 = measureMem();
    results.engines.intelligence_fast.push({
      n, ok: !!res.ok, error: res.error || null,
      runtime_ms: +dt.toFixed(3),
      rss_mb: +m1.rssMb.toFixed(2),
      heap_delta_mb: +(m1.heapUsedMb - m0.heapUsedMb).toFixed(3),
      dense_matrix_mb: +((11 * n * n) / (1024 * 1024)).toFixed(4),
      unique_pairs: res.metrics?.uniquePairs ?? null,
      upper_bound: res.metrics?.upperBound ?? null,
      repeat_pairs: res.metrics?.repeatPairs ?? null,
      min_contacts: res.metrics?.minContacts ?? null,
      max_contacts: res.metrics?.maxContacts ?? null,
      interest_anchors: res.metrics?.interestAnchors ?? null,
      guests_with_anchor: res.metrics?.guestsWithAnchor ?? null,
      affinity: res.metrics?.affinity ?? null
    });
  }

  // 4. pass/intelligence-v095.mjs
  {
    const m0 = measureMem();
    const t0 = performance.now();
    let res;
    try {
      res = v095Plan(guests, avoid, GROUP_SIZE, ROUNDS, SEED, [], [], seatPairs, false);
    } catch (e) {
      res = { ok: false, error: e.message };
    }
    const dt = performance.now() - t0;
    const m1 = measureMem();
    results.engines.intelligence_v095.push({
      n, ok: !!res.ok, error: res.error || null,
      runtime_ms: +dt.toFixed(3),
      rss_mb: +m1.rssMb.toFixed(2),
      heap_delta_mb: +(m1.heapUsedMb - m0.heapUsedMb).toFixed(3),
      dense_matrix_mb: +((33 * n * n) / (1024 * 1024)).toFixed(4),
      unique_pairs: res.metrics?.uniquePairs ?? null,
      upper_bound: res.metrics?.upperBound ?? null,
      repeat_pairs: res.metrics?.repeatPairs ?? null,
      min_contacts: res.metrics?.minContacts ?? null,
      max_contacts: res.metrics?.maxContacts ?? null,
      interest_anchors: res.metrics?.interestAnchors ?? null,
      semantic_anchors: res.metrics?.semanticAnchors ?? null,
      semantic_covered: res.metrics?.semanticCoveredGuests ?? null,
      semantic_affinity: res.metrics?.semanticAffinity ?? null,
      seated_neighbor_repeats: res.metrics?.seatedNeighborRepeats ?? null,
      semantic_accepted: res.semanticAccepted ?? null
    });
    if (res.ok) {
      results.profiles.intelligence_v095.push(profileV095(guests, avoid, GROUP_SIZE, ROUNDS, SEED, seatPairs));
    }
  }

  // 5. pass/adaptive-planner.mjs
  {
    const snap = buildAdaptiveSnapshot(n, guests, avoid, PER_ROW, GROUP_SIZE);
    const m0 = measureMem();
    const t0 = performance.now();
    let res;
    try {
      res = adaptivePropose(snap);
    } catch (e) {
      res = { status: 'error', reason: e.message };
    }
    const dt = performance.now() - t0;
    const m1 = measureMem();
    results.engines.adaptive_planner.push({
      n,
      ok: res.status === 'review',
      status: res.status,
      strategy: res.strategy || null,
      error: res.reason || null,
      runtime_ms: +dt.toFixed(3),
      rss_mb: +m1.rssMb.toFixed(2),
      seat_moves: res.seatChanges?.moves ?? null,
      seat_arrivals: res.seatChanges?.arrivals ?? null,
      budget: res.budget ?? null
    });
  }
}

writeFileSync('/working_dir/c_fd1a21bd3b4c52d2/workspace/oago_research/results/production_baselines.json', JSON.stringify(results, null, 2));
console.log('Saved production_baselines.json');
console.log('\n--- connection/engine.mjs ---');
console.table(results.engines.connection_engine.map(r => ({ n: r.n, ok: r.ok, ms: r.runtime_ms, uniq: r.unique_pairs, rep: r.repeat_pairs, minC: r.min_contacts, err: r.error || '' })));
console.log('\n--- intelligence-v095.mjs ---');
console.table(results.engines.intelligence_v095.map(r => ({ n: r.n, ok: r.ok, ms: r.runtime_ms, uniq: r.unique_pairs, rep: r.repeat_pairs, minC: r.min_contacts, semAnch: r.semantic_anchors, semAff: r.semantic_affinity, err: r.error || '' })));
console.log('\n--- v095 Profile Breakdown ---');
console.table(results.profiles.intelligence_v095.map(r => ({ n: r.n, total: r.total_ms, legacy: r.legacy_plan_ms, matrix: r.matrix_build_ms, evalMs: r.eval_total_ms, seenFill: r.eval_seen_fill_ms, scan: r.eval_scan_ms, calls: r.eval_calls, evalPct: r.eval_share_of_search_pct })));
console.log('\n--- seating-engine.mjs ---');
console.table(results.engines.seating_engine.map(r => ({ n: r.n, ok: r.ok, ms: r.runtime_ms, anchors: r.anchors, elig: r.compatible_eligible, val: r.value, matMB: r.dense_matrix_mb })));
console.log('\n--- adaptive-planner.mjs ---');
console.table(results.engines.adaptive_planner.map(r => ({ n: r.n, status: r.status, strat: r.strategy, ms: r.runtime_ms, moves: r.seat_moves, checks: r.budget?.checks, err: r.error || '' })));
