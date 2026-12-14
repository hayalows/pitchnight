# OAGO — Offscript Adaptive Graph Optimizer

**Research Branch:** `research/oago-vercel-frontier`  
**Status:** Independent Parallel Research & Production-Ready Candidate Package (isolated under `oago/`; zero modifications to live production files)

OAGO is a unified, lightweight, CPU-only mathematical intelligence engine for real-life event connection, grouping, seating, live adaptation, team play, and multi-event passport memory across the Offscript ecosystem (`offscriptgh.com`).

## Package Layout

```text
oago/
├── js/
│   ├── oago.mjs                 # Unified zero-dependency ESM kernel (~55 KB, Workers/Vercel/Node)
│   ├── offscript-adapter.mjs    # Drop-in shadow-mode, feature-flag & atomic rollback adapter
│   └── oago.test.mjs            # 12-scenario adversarial suite + v095/seating/n=5000 benchmarks
├── python/
│   └── oago_hpc_core.c          # C99 -O3 sparse incremental core (1.54B edge evals / 100k events)
├── tests/
│   └── independent_falsification.mjs # Independent adversarial & privacy non-interference audit
└── docs/
    └── OAGO_SCIENTIFIC_REPORT.md     # Comprehensive scientific & engineering report
```

## Quick Start

### 1. Run Unified JS Engine Tests & Benchmarks (Zero Dependencies, Node 18+)
```bash
node oago/js/oago.test.mjs
node oago/tests/independent_falsification.mjs
```

### 2. Drop-In Shadow Mode Integration (Zero-Risk Rollout)
```js
import { createOffscriptAdapter } from './oago/js/offscript-adapter.mjs';

const adapter = createOffscriptAdapter({
  mode: 'shadow', // 'legacy' | 'shadow' | 'oago'
  onShadowDiff: (diff) => console.log('OAGO shadow diff:', diff),
});
```
