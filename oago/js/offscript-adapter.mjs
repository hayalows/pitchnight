// Offscript Drop-In Shadow-Mode & Feature-Flag Adapter for OAGO
// Wraps oago.mjs with the exact function signatures of:
//   - connection/engine.mjs (plan, connections, recommend, execute)
//   - pass/intelligence-v095.mjs (interestPlan, suggest)
//   - pass/seating-engine.mjs (optimizeSeats, seatNeighborPairs)
//   - pass/adaptive-planner.mjs (timetable, propose, pressure)
// Includes atomic snapshot rollback metadata & shadow-mode diffing.

import oago, {
  isEligible,
  planGroups,
  planSeats,
  recommend as oagoRecommend,
  mutualConnections,
  adaptLive,
  timetable as oagoTimetable
} from './oago.mjs';

function fnv1aHex(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

// Normalizes legacy guest records where only optIn was provided, while ALWAYS
// respecting explicit consent: false, revoked: true, withdrawn: true, active: false.
function normalizeGuestForAdapter(g, withdrawnSet = null) {
  if (!g) return g;
  const withdrawn = Boolean(g.withdrawn || (withdrawnSet && withdrawnSet.has(g.id)));
  const consent = g.consent !== undefined ? g.consent === true : g.optIn === true;
  return { ...g, consent, revoked: Boolean(g.revoked), withdrawn };
}

export function attachRollbackMeta(result, { engine = 'oago', revision = 0, previousSnapshot = null } = {}) {
  const payload = JSON.stringify(result);
  const checksum = fnv1aHex(payload);
  const timestamp = new Date().toISOString();
  const snapshotId = `oago_snap_${revision}_${checksum}`;
  const rollbackToken = `rb_${revision}_${checksum}`;
  return {
    ...result,
    _meta: {
      engine,
      revision,
      snapshotId,
      rollbackToken,
      checksum,
      timestamp,
      canRollback: previousSnapshot !== null,
      previousSnapshotId: previousSnapshot?._meta?.snapshotId ?? null
    }
  };
}

// ============================================================================
// 1. connection/engine.mjs drop-in signatures
// ============================================================================

export function plan(input) {
  if (!input || typeof input !== 'object' || !Array.isArray(input.guests) || input.guests.length < 2) {
    return { ok: false, error: 'Use at least 2 guests' };
  }
  const withdrawn = new Set(input.withdrawn || []);
  const guests = input.guests
    .filter(g => !withdrawn.has(g.id) && !g.revoked && !g.withdrawn && g.active !== false)
    .map(g => normalizeGuestForAdapter(g, withdrawn));
  if (guests.length < 2) return { ok: false, error: 'Not enough active guests' };
  const res = planGroups({
    guests,
    avoid: input.avoid || [],
    size: input.size ?? 6,
    rounds: input.rounds ?? 4,
    seed: input.seed ?? 42,
    bounded: Boolean(input.bounded)
  });
  return attachRollbackMeta(res, { engine: 'oago', revision: input.revision ?? 0 });
}

export function connections(input) {
  const withdrawn = new Set(input?.withdrawn || []);
  const guests = (input?.guests || []).map(g => normalizeGuestForAdapter(g, withdrawn));
  return mutualConnections({
    guests,
    avoid: input?.avoid || [],
    signals: input?.signals || [],
    declined: input?.declined || []
  });
}

export function recommend(input) {
  const withdrawn = new Set(input?.withdrawn || []);
  const guests = (input?.guests || []).map(g => normalizeGuestForAdapter(g, withdrawn));
  const actor = guests.find(g => g.id === input?.actor);
  if (!actor || !isEligible(actor)) {
    return { ok: false, error: 'Active opted-in participant required', recommendations: [] };
  }
  return oagoRecommend({
    actor: input.actor,
    guests,
    avoid: input.avoid || [],
    signals: input.signals || [],
    declined: input.declined || [],
    limit: input.limit ?? 8,
    seed: input.seed ?? 42
  });
}

export function execute(input) {
  try {
    if (!input || typeof input !== 'object') throw Error('Invalid input');
    if (input.action === 'plan') return plan(input);
    if (input.action === 'connections') return connections(input);
    if (input.action === 'recommend') return recommend(input);
    throw Error('Unknown action');
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

// ============================================================================
// 2. pass/intelligence-v095.mjs drop-in signatures
// ============================================================================

export function interestPlan(
  guests,
  avoid = [],
  size = 6,
  rounds = 4,
  seed = 42,
  history = [],
  draft = [],
  seatPairs = [],
  bounded = false
) {
  const normGuests = (guests || []).map(g => normalizeGuestForAdapter(g));
  const res = planGroups({
    guests: normGuests,
    avoid,
    size,
    rounds,
    seed,
    history,
    draft,
    seatPairs,
    bounded
  });
  return attachRollbackMeta(res, { engine: 'oago' });
}

export function suggest(actor, guests, blocks = [], signals = [], encounters = new Set()) {
  if (!actor || !isEligible(actor) || actor.checkedIn === false) return [];
  const eligibleGuests = (guests || []).filter(g => g && g.checkedIn !== false);
  const hasActor = eligibleGuests.some(g => g.id === actor.id);
  const pool = hasActor ? eligibleGuests : [actor, ...eligibleGuests];
  const res = oagoRecommend({
    actor: actor.id,
    guests: pool,
    blocks,
    signals,
    encounters,
    limit: 8,
    seed: 42
  });
  return res.recommendations.map(({ id, alias, shared, reason, requested }) => ({
    id, alias, shared, reason, requested
  }));
}

// ============================================================================
// 3. pass/seating-engine.mjs drop-in signatures
// ============================================================================

export function optimizeSeats(people, blocks = [], rows = 4, perRow = 6, previous = null, seed = 42) {
  const normPeople = (people || []).map(p => normalizeGuestForAdapter(p));
  const res = planSeats({
    people: normPeople,
    blocks,
    topology: 'rows',
    rows,
    perRow,
    previous,
    seed
  });
  return attachRollbackMeta(res, { engine: 'oago', previousSnapshot: previous });
}

export function seatNeighborPairs(seating, eligible) {
  const out = [];
  if (!seating?.published || !Array.isArray(seating.slots)) return out;
  const ids = new Set((eligible || []).filter(isEligible).map(t => t.id));
  const perRow = seating.perRow || 1;
  for (let i = 0; i < seating.slots.length; i++) {
    const a = seating.slots[i], b = seating.slots[i + 1];
    if (i % perRow < perRow - 1 && a && b && ids.has(a) && ids.has(b)) {
      out.push([a, b]);
    }
  }
  return out;
}

// ============================================================================
// 4. pass/adaptive-planner.mjs drop-in signatures
// ============================================================================

export function timetable({ now, end, activities }) {
  return oagoTimetable({ now, end, activities });
}

export function propose(snapshot) {
  const res = adaptLive(snapshot);
  return attachRollbackMeta(res, { engine: 'oago', revision: snapshot?.revision ?? 0 });
}

export function pressure(worlds) {
  if (!Array.isArray(worlds) || worlds.length === 0 || worlds.length > 100) {
    throw Error('scenarios');
  }
  let total = 0, hold = 0;
  const warnings = new Map();
  for (const { weight, snapshot } of worlds) {
    if (!Number.isFinite(weight) || weight <= 0) throw Error('scenario weight');
    const p = propose(snapshot);
    total += weight;
    if (p.status === 'hold') hold += weight;
    for (const warning of new Set(p.actions || [])) {
      warnings.set(warning, (warnings.get(warning) ?? 0) + weight);
    }
  }
  return {
    holdShare: hold / total,
    actions: [...warnings].map(([action, w]) => ({ action, share: w / total }))
      .sort((a, b) => b.share - a.share)
  };
}

// ============================================================================
// 5. Shadow-Mode & Feature-Flag Router + Atomic Snapshot Rollback Store
// ============================================================================

export function createOffscriptAdapter({
  mode = 'oago', // 'oago' | 'shadow' | 'legacy'
  flags = { grouping: true, seating: true, connection: true, adaptive: true },
  legacy = {},
  onShadowDiff = null,
  onTelemetry = null
} = {}) {
  const snapshots = new Map();
  let latestToken = null;

  function recordSnapshot(res) {
    if (res && res._meta?.rollbackToken) {
      snapshots.set(res._meta.rollbackToken, res);
      latestToken = res._meta.rollbackToken;
    }
    return res;
  }

  function route(subsystem, oagoFn, legacyFn, args) {
    const useOago = mode === 'oago' && flags[subsystem] !== false;
    if (mode === 'legacy' || (!useOago && mode !== 'shadow')) {
      return legacyFn ? legacyFn(...args) : oagoFn(...args);
    }
    if (mode === 'shadow' && legacyFn) {
      const t0 = performance.now();
      const legacyRes = legacyFn(...args);
      const legacyMs = +(performance.now() - t0).toFixed(3);
      const t1 = performance.now();
      const oagoRes = oagoFn(...args);
      const oagoMs = +(performance.now() - t1).toFixed(3);
      const _cb = typeof onShadowDiff === 'function' ? onShadowDiff : (typeof onTelemetry === 'function' ? onTelemetry : null); if (_cb) {
        _cb({
          subsystem,
          legacyMs,
          oagoMs,
          speedupX: +(legacyMs / Math.max(0.001, oagoMs)).toFixed(2),
          legacyOk: Boolean(legacyRes?.ok ?? legacyRes?.status === 'review'),
          oagoOk: Boolean(oagoRes?.ok ?? oagoRes?.status === 'review'),
          legacyMetrics: legacyRes?.metrics ?? null,
          oagoMetrics: oagoRes?.metrics ?? null
        });
      }
      return legacyRes;
    }
    return recordSnapshot(oagoFn(...args));
  }

  return {
    mode,
    flags,
    oago,
    plan: input => route('grouping', plan, legacy.plan, [input]),
    connections: input => route('connection', connections, legacy.connections, [input]),
    recommend: input => route('connection', recommend, legacy.recommend, [input]),
    execute: input => route('connection', execute, legacy.execute, [input]),
    interestPlan: (...args) => route('grouping', interestPlan, legacy.interestPlan, args),
    suggest: (...args) => route('connection', suggest, legacy.suggest, args),
    optimizeSeats: (...args) => route('seating', optimizeSeats, legacy.optimizeSeats, args),
    seatNeighborPairs: (...args) => seatNeighborPairs(...args),
    timetable: (...args) => timetable(...args),
    propose: (...args) => route('adaptive', propose, legacy.propose, args),
    pressure: (...args) => route('adaptive', pressure, legacy.pressure, args),
    rollback(token = latestToken) {
      const snap = snapshots.get(token);
      if (!snap) return { ok: false, error: 'Snapshot token not found' };
      return { ok: true, restored: snap, rollbackToken: token };
    },
    listSnapshots: () => [...snapshots.keys()]
  };
}
