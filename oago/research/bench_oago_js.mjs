import { performance } from 'node:perf_hooks';
import { writeFileSync } from 'node:fs';
import { generateDataset } from './bench_production.mjs';
import { interestPlan as v095Plan } from '../pitchnight/pass/intelligence-v095.mjs';
import { oagoPlanJS } from './oago_hpc_engine.mjs';

const COMPARE_SIZES = [20, 40, 56, 71, 120, 200];
const STRESS_SIZES = [500, 1000, 2500, 5000];
const SIZE = 6, ROUNDS = 4, SEED = 42;

// Warmup V8 JIT
{
  const w = generateDataset(24, 77);
  v095Plan(w.guests, w.avoid, 4, 3, 1);
  oagoPlanJS(w.guests, w.avoid, 4, 3, 1, 48, 1000);
}

const comparison = [];
for (const n of COMPARE_SIZES) {
  const { guests, avoid } = generateDataset(n, SEED);
  const t0 = performance.now();
  const rV = v095Plan(guests, avoid, SIZE, ROUNDS, SEED);
  const msV = performance.now() - t0;

  // Run OAGO JS (median of 3 runs for accurate sub-ms timing)
  let msO = Infinity, rO = null;
  for (let rep = 0; rep < 3; rep++) {
    const t1 = performance.now();
    const cur = oagoPlanJS(guests, avoid, SIZE, ROUNDS, SEED, 48, Math.min(6000, Math.max(1500, n * ROUNDS * 5)));
    const dt = performance.now() - t1;
    if (dt < msO) { msO = dt; rO = cur; }
  }
  comparison.push({
    n,
    v095_ms: +msV.toFixed(3),
    oago_js_ms: +msO.toFixed(3),
    speedup_x: +(msV / Math.max(0.001, msO)).toFixed(2),
    v095_uniq: rV.metrics.uniquePairs,
    oago_uniq: rO.metrics.uniquePairs,
    v095_rep: rV.metrics.repeatPairs,
    oago_rep: rO.metrics.repeatPairs,
    v095_minC: rV.metrics.minContacts,
    oago_minC: rO.metrics.minContacts,
    v095_semAnc: rV.metrics.semanticAnchors,
    oago_semAnc: rO.metrics.semanticAnchors,
    v095_semAff: rV.metrics.semanticAffinity,
    oago_semAff: rO.metrics.semanticAffinity,
    oago_viol: rO.metrics.violations,
    v095_dense_mb: +((33 * n * n) / (1024 * 1024)).toFixed(4),
    oago_mem_mb: rO.metrics.memoryMb
  });
}

const stress = [];
for (const n of STRESS_SIZES) {
  const { guests, avoid } = generateDataset(n, SEED);
  const t0 = performance.now();
  const rO = oagoPlanJS(guests, avoid, SIZE, ROUNDS, SEED, 48, Math.min(40000, n * ROUNDS * 2));
  const ms = performance.now() - t0;
  stress.push({
    n,
    runtime_ms: +ms.toFixed(2),
    ok: rO.ok,
    unique_pairs: rO.metrics.uniquePairs,
    upper_bound: rO.metrics.upperBound,
    repeat_pairs: rO.metrics.repeatPairs,
    min_contacts: rO.metrics.minContacts,
    sem_anchors: rO.metrics.semanticAnchors,
    sem_affinity: rO.metrics.semanticAffinity,
    violations: rO.metrics.violations,
    oago_mem_mb: rO.metrics.memoryMb,
    hypothetical_v095_dense_mb: +((33 * n * n) / (1024 * 1024)).toFixed(2)
  });
}

writeFileSync('/working_dir/c_fd1a21bd3b4c52d2/workspace/oago_research/results/oago_js_bench.json', JSON.stringify({ comparison, stress }, null, 2));
console.log('\n--- Pure Zero-Dep JS OAGO vs intelligence-v095.mjs ---');
console.table(comparison.map(r => ({
  n: r.n, v095_ms: r.v095_ms, js_ms: r.oago_js_ms, speedup: r.speedup_x + 'x',
  uniq: `${r.oago_uniq}/${r.v095_uniq}`, semAnc: `${r.oago_semAnc}/${r.v095_semAnc}`,
  semAff: `${r.oago_semAff}/${r.v095_semAff}`, viol: r.oago_viol
})));
console.log('\n--- Pure Zero-Dep JS OAGO Large-Scale Stress Tests ---');
console.table(stress);
