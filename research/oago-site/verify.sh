#!/usr/bin/env bash
# Run from this directory. Set OAGO_ENTRY to an absolute private package entry for shadow mode.
set -euo pipefail
sha=2bc8c5cfa855de878c091ca510bbfe042cd9b548
git cat-file -e "$sha^{commit}" 2>/dev/null || git fetch --depth 1 origin "$sha"
tmp=$(mktemp -d)
echo "Disposable release in $tmp"
git -C ../.. archive "$sha" pass connection | tar -C "$tmp" -xf -
sed -i "s|import {createPassWorker} from '../worker.mjs';|import bundle from '../releases/v2.4.2-worker.mjs';const createPassWorker=()=>bundle;|" "$tmp/pass/tests/api.e2e.mjs"
node "$tmp/pass/tests/api.e2e.mjs"
node routes.mjs
node --test bridge.test.mjs
pids=()
for j in {0..5};do
  node lifecycle.mjs "$tmp/pass" "$j" 500 6 > "$tmp/run$j" &
  pids+=($!)
done
for pid in "${pids[@]}";do wait "$pid";done
python3 merge.py "$tmp/run" > "$tmp/results.jsonl"
reference=site.jsonl
if [[ -n "${OAGO_ENTRY:-}" ]];then reference=linked.jsonl;fi
cmp "$reference" "$tmp/results.jsonl"
echo '500 event records reproduced'
