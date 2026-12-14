// OAGO HPC Zero-Dependency ES Module (Team Delta)
// Eliminates O(n^2) dense matrices and O(R*n*s + n^2) full re-evaluation tax.
// Uses Sparse CSR top-K affinity graph + flat Int32 open-addressed edge hash tables + O(s) incremental deltas.

const FAMILIES = [
  ['finance', 'accounting', 'investment banking', 'actuarial science', 'economics', 'financial planning'],
  ['music', 'songwriting', 'music production', 'singing', 'djing'],
  ['design', 'graphic design', 'typography', 'illustration', 'brand identity'],
  ['technology', 'software engineering', 'coding', 'web development', 'programming'],
  ['sports', 'football', 'basketball', 'running', 'fitness'],
  ['food', 'cooking', 'baking', 'culinary arts'],
  ['books', 'reading', 'fiction', 'literature'],
  ['business', 'entrepreneurship', 'startups', 'small business'],
  ['travel', 'tourism', 'hospitality', 'sightseeing'],
  ['movies', 'filmmaking', 'cinema', 'screenwriting'],
  ['fashion', 'clothing design', 'streetwear', 'styling'],
  ['photography', 'portrait photography', 'photo editing', 'photojournalism'],
  ['board games', 'chess', 'strategy games', 'tabletop games']
];
const TOPIC_FAM = new Map(FAMILIES.flatMap((f, i) => f.map(t => [t, i])));
const ALIAS = new Map([['ui ux', 'design'], ['ui/ux', 'design'], ['film', 'movies'], ['soccer', 'football'], ['start-ups', 'startups']]);
const normTag = x => {
  const t = String(x).normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
  return ALIAS.get(t) || t;
};

// V8-friendly flat open-addressed hash table for unordered pairs (a < b), zero string allocations!
class PairHashTable {
  constructor(minCap) {
    let cap = 64;
    while (cap < minCap) cap <<= 1;
    this.cap = cap;
    this.mask = cap - 1;
    this.kLo = new Int32Array(cap).fill(-1);
    this.kHi = new Int32Array(cap);
    this.val = new Int32Array(cap);
  }
  _hash(lo, hi) {
    let h = Math.imul(lo ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(hi ^ 0xc2b2ae35, 0x27d4eb2d);
    h ^= h >>> 15;
    return h & this.mask;
  }
  get(a, b) {
    const lo = a < b ? a : b, hi = a < b ? b : a;
    let idx = this._hash(lo, hi);
    const kLo = this.kLo, kHi = this.kHi, mask = this.mask;
    while (true) {
      const c = kLo[idx];
      if (c === -1) return 0;
      if (c === lo && kHi[idx] === hi) return this.val[idx];
      idx = (idx + 1) & mask;
    }
  }
  add(a, b, delta) {
    const lo = a < b ? a : b, hi = a < b ? b : a;
    let idx = this._hash(lo, hi);
    const kLo = this.kLo, kHi = this.kHi, val = this.val, mask = this.mask;
    while (true) {
      const c = kLo[idx];
      if (c === -1) {
        kLo[idx] = lo;
        kHi[idx] = hi;
        val[idx] = delta;
        return delta;
      }
      if (c === lo && kHi[idx] === hi) {
        const nv = val[idx] + delta;
        val[idx] = nv;
        return nv;
      }
      idx = (idx + 1) & mask;
    }
  }
  byteLength() {
    return this.kLo.byteLength + this.kHi.byteLength + this.val.byteLength;
  }
}

// Sparse CSR Top-K Affinity Graph Builder (Zero O(n^2) memory!)
// Uses inverted tag + topic-family index with bounded posting-list sampling for O(n * K) scaling.
export function buildSparseCSR(guests, K = 48, seed = 42) {
  const n = guests.length;
  const tagMap = new Map();
  const guestTags = new Array(n);
  const guestFams = new Array(n);
  const tagFreq = [];

  for (let i = 0; i < n; i++) {
    const g = guests[i];
    if (!g.optIn && !g.consent) {
      guestTags[i] = [];
      guestFams[i] = [];
      continue;
    }
    const seen = new Set();
    const tIds = [];
    const fIds = [];
    const seenF = new Set();
    const raw = Array.isArray(g.interests) ? g.interests : [];
    for (let k = 0; k < raw.length && tIds.length < 12; k++) {
      if (typeof raw[k] !== 'string' || raw[k].length > 40) continue;
      const t = normTag(raw[k]);
      if (!t || seen.has(t)) continue;
      seen.add(t);
      let tid = tagMap.get(t);
      if (tid === undefined) {
        tid = tagMap.size;
        tagMap.set(t, tid);
        tagFreq.push(0);
      }
      tagFreq[tid]++;
      tIds.push(tid);
      const fid = TOPIC_FAM.get(t);
      if (fid !== undefined && !seenF.has(fid)) {
        seenF.add(fid);
        fIds.push(fid);
      }
    }
    guestTags[i] = tIds;
    guestFams[i] = fIds;
  }

  const numTags = tagFreq.length;
  const tagWeight = new Float32Array(numTags);
  for (let t = 0; t < numTags; t++) {
    tagWeight[t] = 1 + Math.log((n + 1) / (tagFreq[t] + 1));
  }
  const guestWeightSum = new Float32Array(n);
  const tagToFam = new Int16Array(numTags).fill(-1);
  for (const [tag, tid] of tagMap.entries()) {
    const f = TOPIC_FAM.get(tag);
    if (f !== undefined) tagToFam[tid] = f;
  }
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (const tid of guestTags[i]) s += tagWeight[tid];
    guestWeightSum[i] = s;
  }

  // Build inverted lists for tags & families
  const tagPostings = Array.from({ length: numTags }, () => []);
  const famPostings = Array.from({ length: FAMILIES.length }, () => []);
  for (let i = 0; i < n; i++) {
    for (const tid of guestTags[i]) tagPostings[tid].push(i);
    for (const fid of guestFams[i]) famPostings[fid].push(i);
  }

  // Exact compatibility score between i and j (matching compatibility.mjs greedy max-weight matching)
  function exactSemantic(i, j) {
    const A = guestTags[i], B = guestTags[j];
    if (!A.length || !B.length) return 0;
    // Fast exact match + family match
    let common = 0;
    let usedA = 0, usedB = 0;
    // Exact matches first (r = 1.0)
    for (let a = 0; a < A.length; a++) {
      const ta = A[a];
      for (let b = 0; b < B.length; b++) {
        if ((usedB & (1 << b)) === 0 && B[b] === ta) {
          usedA |= (1 << a);
          usedB |= (1 << b);
          common += tagWeight[ta];
          break;
        }
      }
    }
    // Same-family matches (r = 0.6)
    for (let a = 0; a < A.length; a++) {
      if (usedA & (1 << a)) continue;
      const fa = tagToFam[A[a]];
      if (fa < 0) continue;
      let bestB = -1, bestW = 0;
      const wa = tagWeight[A[a]];
      for (let b = 0; b < B.length; b++) {
        if (usedB & (1 << b)) continue;
        if (tagToFam[B[b]] === fa) {
          const w = Math.min(wa, tagWeight[B[b]]) * 0.6;
          if (w > bestW) { bestW = w; bestB = b; }
        }
      }
      if (bestB >= 0) {
        usedA |= (1 << a);
        usedB |= (1 << bestB);
        common += bestW;
      }
    }
    const total = guestWeightSum[i] + guestWeightSum[j] - common;
    return total > 0 ? common / total : 0;
  }

  // Accumulate top-K candidates per guest using bounded posting scan (O(n * K) work!)
  const indptr = new Int32Array(n + 1);
  const allIdx = [];
  const allW = [];
  const mark = new Int32Array(n);
  const candBuf = new Int32Array(Math.min(n, K * 6));
  const scoreBuf = new Float32Array(Math.min(n, K * 6));
  let stamp = 0;
  let rngState = (seed ^ 0x517cc1b7) >>> 0;
  const rand = m => {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    return Math.floor((rngState / 4294967296) * m);
  };

  const maxScanPerList = Math.max(K * 2, 64);

  for (let i = 0; i < n; i++) {
    stamp++;
    let cLen = 0;
    const maxCands = candBuf.length;
    const tList = guestTags[i];
    const fList = guestFams[i];

    // Scan exact tag postings
    for (let p = 0; p < tList.length && cLen < maxCands; p++) {
      const list = tagPostings[tList[p]];
      const L = list.length;
      if (L <= maxScanPerList) {
        for (let q = 0; q < L && cLen < maxCands; q++) {
          const j = list[q];
          if (j !== i && mark[j] !== stamp) { mark[j] = stamp; candBuf[cLen++] = j; }
        }
      } else {
        const stride = Math.max(1, Math.floor(L / maxScanPerList));
        const off = rand(stride);
        for (let q = off; q < L && cLen < maxCands; q += stride) {
          const j = list[q];
          if (j !== i && mark[j] !== stamp) { mark[j] = stamp; candBuf[cLen++] = j; }
        }
      }
    }
    // Scan family postings if still room
    for (let p = 0; p < fList.length && cLen < maxCands; p++) {
      const list = famPostings[fList[p]];
      const L = list.length;
      const step = L <= maxScanPerList ? 1 : Math.max(1, Math.floor(L / maxScanPerList));
      const off = step > 1 ? rand(step) : 0;
      for (let q = off; q < L && cLen < maxCands; q += step) {
        const j = list[q];
        if (j !== i && mark[j] !== stamp) { mark[j] = stamp; candBuf[cLen++] = j; }
      }
    }

    // Score candidates and keep top-K
    let validCount = 0;
    for (let c = 0; c < cLen; c++) {
      const j = candBuf[c];
      const sc = exactSemantic(i, j);
      if (sc > 0) {
        candBuf[validCount] = j;
        scoreBuf[validCount] = sc;
        validCount++;
      }
    }
    const take = Math.min(validCount, K);
    const pairs = new Array(validCount);
    for (let c = 0; c < validCount; c++) pairs[c] = [candBuf[c], scoreBuf[c]];
    if (validCount > K) {
      pairs.sort((a, b) => b[1] - a[1]);
      pairs.length = take;
    }
    // Sort kept neighbors by guest index for O(log K) binary search
    pairs.sort((a, b) => a[0] - b[0]);
    for (let c = 0; c < take; c++) {
      allIdx.push(pairs[c][0]);
      allW.push(pairs[c][1]);
    }
    indptr[i + 1] = allIdx.length;
  }

  const indices = Int32Array.from(allIdx);
  const weights = Float32Array.from(allW);
  const csrBytes = indptr.byteLength + indices.byteLength + weights.byteLength;
  return { indptr, indices, weights, exactSemantic, csrBytes };
}

function csrLookup(indptr, indices, weights, a, b) {
  let lo = indptr[a], hi = indptr[a + 1] - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const v = indices[mid];
    if (v === b) return weights[mid];
    if (v < b) lo = mid + 1;
    else hi = mid - 1;
  }
  return 0;
}

export function oagoPlanJS(guests, avoid, size, rounds, seed = 42, K = 48, maxSwaps = null) {
  const n = guests.length;
  const ids = guests.map(g => g.id);
  const idToIdx = new Map(ids.map((id, i) => [id, i]));
  const numGroups = Math.ceil(n / size);
  const groupSizes = new Int32Array(numGroups);
  const groupOffsets = new Int32Array(numGroups + 1);
  for (let g = 0; g < numGroups; g++) {
    groupSizes[g] = Math.floor(n / numGroups) + (g < n % numGroups ? 1 : 0);
    groupOffsets[g + 1] = groupOffsets[g] + groupSizes[g];
  }

  // Build Sparse CSR graph (zero O(n^2) memory)
  const { indptr, indices, weights, exactSemantic, csrBytes } = buildSparseCSR(guests, K, seed);

  // Build avoid hash table
  const avoidHT = new PairHashTable(avoid.length * 4 + 64);
  for (let i = 0; i < avoid.length; i++) {
    const a = idToIdx.get(avoid[i][0]), b = idToIdx.get(avoid[i][1]);
    if (a !== undefined && b !== undefined && a !== b) avoidHT.add(a, b, 1);
  }
  const hasAvoid = avoid.length > 0;

  // Pair multiplicity hash table: O(R * n * s) memory
  const multHT = new PairHashTable(rounds * n * size * 3 + 256);
  const sched = new Int32Array(rounds * n);
  const order = new Int32Array(n);
  const gFill = new Int32Array(numGroups);

  let rng = (seed || 42) >>> 0;
  const rand = m => {
    rng ^= rng << 13; rng ^= rng >>> 17; rng ^= rng << 5;
    return (rng >>> 0) % m;
  };

  // Phase 1: Fast Affinity-Guided & Repeat-Avoiding Constructive Placement
  const probeLimit = Math.min(numGroups, 24);
  for (let r = 0; r < rounds; r++) {
    const rOff = r * n;
    gFill.fill(0);
    for (let i = 0; i < n; i++) order[i] = i;
    for (let i = n - 1; i > 0; i--) {
      const j = rand(i + 1);
      const tmp = order[i]; order[i] = order[j]; order[j] = tmp;
    }
    for (let idx = 0; idx < n; idx++) {
      const u = order[idx];
      let bestG = -1, bestScore = -1e18, checked = 0;
      const startG = rand(numGroups);
      for (let step = 0; step < numGroups; step++) {
        const g = (startG + step) % numGroups;
        const fill = gFill[g];
        if (fill >= groupSizes[g]) continue;
        const off = rOff + groupOffsets[g];
        let bad = false, reps = 0, aff = 0;
        for (let m = 0; m < fill; m++) {
          const v = sched[off + m];
          if (hasAvoid && avoidHT.get(u, v) > 0) { bad = true; break; }
          if (r > 0 && multHT.get(u, v) > 0) reps++;
          aff += csrLookup(indptr, indices, weights, u, v);
        }
        if (bad) continue;
        const sc = -1000 * reps + 25 * aff - 1.5 * (fill / groupSizes[g]);
        if (sc > bestScore) { bestScore = sc; bestG = g; }
        checked++;
        if (checked >= probeLimit && bestG >= 0 && reps === 0 && aff > 0) break;
        if (checked >= probeLimit * 2 && bestG >= 0) break;
      }
      if (bestG < 0) {
        for (let g = 0; g < numGroups; g++) if (gFill[g] < groupSizes[g]) { bestG = g; break; }
      }
      sched[rOff + groupOffsets[bestG] + gFill[bestG]] = u;
      gFill[bestG]++;
    }
    for (let g = 0; g < numGroups; g++) {
      const off = rOff + groupOffsets[g], sz = groupSizes[g];
      for (let i = 0; i < sz; i++) {
        const a = sched[off + i];
        for (let j = i + 1; j < sz; j++) multHT.add(a, sched[off + j], 1);
      }
    }
  }

  // Phase 2: O(s) Incremental Delta Local Search
  const swapsBudget = maxSwaps ?? Math.min(25000, Math.max(2000, n * rounds * 4));
  let swapsAcc = 0;
  if (numGroups >= 2) {
    for (let t = 0; t < swapsBudget; t++) {
      const r = rand(rounds);
      const gi = rand(numGroups);
      let gj = rand(numGroups - 1);
      if (gj >= gi) gj++;
      const rOff = r * n;
      const offA = rOff + groupOffsets[gi], szA = groupSizes[gi];
      const offB = rOff + groupOffsets[gj], szB = groupSizes[gj];
      const ia = rand(szA), ib = rand(szB);
      const x = sched[offA + ia], y = sched[offB + ib];

      let violDelta = 0;
      if (hasAvoid) {
        for (let i = 0; i < szA; i++) if (i !== ia) {
          const v = sched[offA + i];
          violDelta += avoidHT.get(y, v) - avoidHT.get(x, v);
        }
        for (let j = 0; j < szB; j++) if (j !== ib) {
          const v = sched[offB + j];
          violDelta += avoidHT.get(x, v) - avoidHT.get(y, v);
        }
        if (violDelta > 0) continue;
      }

      let uniqDelta = 0, affDelta = 0;
      for (let i = 0; i < szA; i++) if (i !== ia) {
        const v = sched[offA + i];
        uniqDelta += (multHT.get(y, v) === 0 ? 1 : 0) - (multHT.get(x, v) === 1 ? 1 : 0);
        affDelta += csrLookup(indptr, indices, weights, y, v) - csrLookup(indptr, indices, weights, x, v);
      }
      for (let j = 0; j < szB; j++) if (j !== ib) {
        const v = sched[offB + j];
        uniqDelta += (multHT.get(x, v) === 0 ? 1 : 0) - (multHT.get(y, v) === 1 ? 1 : 0);
        affDelta += csrLookup(indptr, indices, weights, x, v) - csrLookup(indptr, indices, weights, y, v);
      }
      if (violDelta === 0 && uniqDelta < 0) continue;

      let ancBefore = 0, ancAfter = 0;
      for (let i = 0; i < szA; i++) {
        const a = sched[offA + i];
        for (let j = 0; j < szA; j++) if (i !== j && csrLookup(indptr, indices, weights, a, sched[offA + j]) > 0) { ancBefore++; break; }
      }
      for (let i = 0; i < szB; i++) {
        const a = sched[offB + i];
        for (let j = 0; j < szB; j++) if (i !== j && csrLookup(indptr, indices, weights, a, sched[offB + j]) > 0) { ancBefore++; break; }
      }
      sched[offA + ia] = y; sched[offB + ib] = x;
      for (let i = 0; i < szA; i++) {
        const a = sched[offA + i];
        for (let j = 0; j < szA; j++) if (i !== j && csrLookup(indptr, indices, weights, a, sched[offA + j]) > 0) { ancAfter++; break; }
      }
      for (let i = 0; i < szB; i++) {
        const a = sched[offB + i];
        for (let j = 0; j < szB; j++) if (i !== j && csrLookup(indptr, indices, weights, a, sched[offB + j]) > 0) { ancAfter++; break; }
      }
      const ancDelta = ancAfter - ancBefore;

      const accept = violDelta < 0 || uniqDelta > 0 || (uniqDelta === 0 && (ancDelta > 0 || (ancDelta === 0 && affDelta > 1e-9)));
      if (accept) {
        swapsAcc++;
        for (let i = 0; i < szA; i++) if (i !== ia) {
          const v = sched[offA + i];
          multHT.add(x, v, -1); multHT.add(y, v, 1);
        }
        for (let j = 0; j < szB; j++) if (j !== ib) {
          const v = sched[offB + j];
          multHT.add(y, v, -1); multHT.add(x, v, 1);
        }
      } else {
        sched[offA + ia] = x; sched[offB + ib] = y;
      }
    }
  }

  // Final exact O(R*n*s) metrics verification pass (computes TRUE exact semantic score, not just CSR!)
  const contacts = new Int32Array(n);
  const covCnt = new Int32Array(n);
  let uniquePairs = 0, totalSlots = 0, violations = 0, semAnchors = 0, semAffinity = 0;
  for (let i = 0; i < multHT.cap; i++) {
    if (multHT.kLo[i] !== -1 && multHT.val[i] > 0) {
      uniquePairs++;
      contacts[multHT.kLo[i]]++;
      contacts[multHT.kHi[i]]++;
    }
  }
  for (let r = 0; r < rounds; r++) {
    const rOff = r * n;
    for (let g = 0; g < numGroups; g++) {
      const off = rOff + groupOffsets[g], sz = groupSizes[g];
      const localAnc = new Uint8Array(sz);
      for (let i = 0; i < sz; i++) {
        const a = sched[off + i];
        for (let j = i + 1; j < sz; j++) {
          const b = sched[off + j];
          totalSlots++;
          if (hasAvoid && avoidHT.get(a, b) > 0) violations++;
          const sc = exactSemantic(a, b);
          if (sc > 0) {
            semAffinity += sc;
            localAnc[i] = 1;
            localAnc[j] = 1;
          }
        }
      }
      for (let i = 0; i < sz; i++) {
        if (localAnc[i]) { semAnchors++; covCnt[sched[off + i]]++; }
      }
    }
  }
  let minC = contacts[0], maxC = contacts[0], semCovered = 0;
  for (let i = 0; i < n; i++) {
    if (contacts[i] < minC) minC = contacts[i];
    if (contacts[i] > maxC) maxC = contacts[i];
    if (covCnt[i] > 0) semCovered++;
  }
  const totalBytes = csrBytes + multHT.byteLength() + avoidHT.byteLength() + sched.byteLength;
  return {
    ok: violations === 0,
    metrics: {
      uniquePairs,
      repeatPairs: totalSlots - uniquePairs,
      upperBound: Math.min(totalSlots, (n * (n - 1)) / 2),
      minContacts: minC,
      maxContacts: maxC,
      violations,
      semanticAnchors: semAnchors,
      semanticCoveredGuests: semCovered,
      semanticAffinity: Math.round(semAffinity * 1000) / 1000,
      swapsEval: swapsBudget,
      swapsAccepted: swapsAcc,
      memoryMb: +(totalBytes / (1024 * 1024)).toFixed(4)
    }
  };
}
