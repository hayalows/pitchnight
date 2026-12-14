import { writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { plan as connPlan } from '../pitchnight/connection/engine.mjs';
import { interestPlan as v095Plan } from '../pitchnight/pass/intelligence-v095.mjs';
import { optimizeSeats } from '../pitchnight/pass/seating-engine.mjs';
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

function generateDataset(n, seed = 42) {
  const rand = makeRng(seed + n * 7919);
  const guests = [];
  for (let i = 0; i < n; i++) {
    const optIn = rand() < 0.88;
    const k = optIn ? 2 + Math.floor(rand() * 4) : 0;
    const interests = [];
    const seen = new Set();
    for (let t = 0; t < k; t++) {
      const idx = Math.floor(Math.pow(rand(), 1.35) * TOPIC_POOL.length);
      const tag = TOPIC_POOL[Math.min(TOPIC_POOL.length - 1, idx)];
      if (!seen.has(tag)) { seen.add(tag); interests.push(tag); }
    }
    guests.push({
      id: `g${i}`, optIn, consent: optIn, interests,
      goal: optIn ? GOALS[Math.floor(rand() * GOALS.length)] : null,
      participation: optIn ? PARTS[Math.floor(rand() * PARTS.length)] : null,
      reference: `org_${Math.floor(rand() * Math.max(4, Math.floor(n / 5)))}`
    });
  }
  const avoid = [];
  const avoidSet = new Set();
  const targetAvoid = Math.min(Math.floor(n * 0.4), Math.floor(n * (n - 1) * 0.015));
  let guard = 0;
  while (avoid.length < targetAvoid && guard < targetAvoid * 20) {
    guard++;
    const a = Math.floor(rand() * n), b = Math.floor(rand() * n);
    if (a === b) continue;
    const k = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (!avoidSet.has(k)) { avoidSet.add(k); avoid.push([guests[a].id, guests[b].id]); }
  }
  return { guests, avoid };
}

// 1. Export CP-SAT instances (n = 12, 20, 32, 48) with exact compatibility weights & Node baselines
const cpsatConfigs = [
  { n: 12, size: 4, rounds: 3, perRow: 6 },
  { n: 20, size: 4, rounds: 3, perRow: 5 },
  { n: 32, size: 4, rounds: 3, perRow: 8 },
  { n: 48, size: 6, rounds: 3, perRow: 8 }
];

const cpsatInstances = [];
for (const cfg of cpsatConfigs) {
  const { n, size, rounds, perRow } = cfg;
  const rows = Math.ceil(n / perRow);
  const { guests, avoid } = generateDataset(n, 42);
  const idToIdx = new Map(guests.map((g, i) => [g.id, i]));
  const avoidIdx = avoid.map(([a, b]) => [idToIdx.get(a), idToIdx.get(b)]);
  const gSem = compatibilityGraph(guests, p => p.optIn === true);

  // Sparse edge list of positive semantic weights & seating weights
  const semEdges = [];
  const seatEdges = [];
  const avoidSet = new Set(avoidIdx.map(([a, b]) => (a < b ? `${a}|${b}` : `${b}|${a}`)));
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const v = gSem.score(i, j);
      if (v > 0) {
        semEdges.push([i, j, Math.round(v * 10000)]);
        if (!avoidSet.has(`${i}|${j}`)) {
          const same = guests[i].reference && guests[i].reference === guests[j].reference;
          seatEdges.push([i, j, Math.max(1, Math.round(v * 10000 * (same ? 0.15 : 1)))]);
        }
      }
    }
  }

  const t0 = performance.now();
  const rConn = connPlan({ guests, avoid, size, rounds, seed: 42 });
  const msConn = performance.now() - t0;

  const t1 = performance.now();
  const rV095 = v095Plan(guests, avoid, size, rounds, 42);
  const msV095 = performance.now() - t1;

  const t2 = performance.now();
  const rSeat = optimizeSeats(guests, avoid, rows, perRow, null, 42);
  const msSeat = performance.now() - t2;

  cpsatInstances.push({
    ...cfg, rows,
    guests,
    avoid_idx: avoidIdx,
    sem_edges: semEdges,
    seat_edges: seatEdges,
    node_baselines: {
      connection_engine: {
        ms: +msConn.toFixed(3),
        unique_pairs: rConn.metrics.uniquePairs,
        repeat_pairs: rConn.metrics.repeatPairs,
        upper_bound: rConn.metrics.upperBound,
        min_contacts: rConn.metrics.minContacts
      },
      intelligence_v095: {
        ms: +msV095.toFixed(3),
        unique_pairs: rV095.metrics.uniquePairs,
        repeat_pairs: rV095.metrics.repeatPairs,
        upper_bound: rV095.metrics.upperBound,
        min_contacts: rV095.metrics.minContacts,
        sem_anchors: rV095.metrics.semanticAnchors,
        sem_affinity: rV095.metrics.semanticAffinity
      },
      seating_engine: {
        ms: +msSeat.toFixed(3),
        anchors: rSeat.metrics.anchors,
        compatible_eligible: rSeat.metrics.compatibleEligible,
        pairs: rSeat.metrics.pairs,
        value: rSeat.metrics.value
      }
    }
  });
}

// 2. Export head-to-head grouping datasets (n = 20, 40, 56, 71, 120, 200) for C vs v095 comparison
const h2hSizes = [20, 40, 56, 71, 120, 200];
const h2hInstances = [];
for (const n of h2hSizes) {
  const { guests, avoid } = generateDataset(n, 42);
  const idToIdx = new Map(guests.map((g, i) => [g.id, i]));
  const avoidIdx = avoid.map(([a, b]) => [idToIdx.get(a), idToIdx.get(b)]);
  const t0 = performance.now();
  const rV095 = v095Plan(guests, avoid, 6, 4, 42);
  const msV095 = performance.now() - t0;
  h2hInstances.push({
    n, size: 6, rounds: 4,
    guests,
    avoid_idx: avoidIdx,
    v095: {
      ms: +msV095.toFixed(3),
      unique_pairs: rV095.metrics.uniquePairs,
      repeat_pairs: rV095.metrics.repeatPairs,
      upper_bound: rV095.metrics.upperBound,
      min_contacts: rV095.metrics.minContacts,
      sem_anchors: rV095.metrics.semanticAnchors,
      sem_affinity: rV095.metrics.semanticAffinity
    }
  });
}

writeFileSync('/working_dir/c_fd1a21bd3b4c52d2/workspace/oago_research/results/exported_instances.json',
  JSON.stringify({ cpsatInstances, h2hInstances }));
console.log('Exported CP-SAT and H2H instances successfully.');
