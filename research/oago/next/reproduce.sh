#!/usr/bin/env bash
# Run inside research/oago/next. No application credentials needed.
set -euo pipefail
test -f engine.mjs
out=$(mktemp -d)
echo "Results under $out/oago/next"
mkdir -p "$out/v242" "$out/oago/next/runs"
sha=d2e28b2de5457fcff4eed1cef406b14406b69593
git cat-file -e "$sha^{commit}" 2>/dev/null || git fetch --depth 1 origin "$sha"
git -C ../../.. archive "$sha" pass connection | tar -x -C "$out/v242"
cp ../*.mjs ../model.json "$out/oago/"
cp *.mjs *.py net.json targets.json "$out/oago/next/"
cd "$out/oago/next"
if [[ "${TRAIN:-0}" == 1 ]]; then
  node examples.mjs | OPENBLAS_NUM_THREADS=1 python train.py
fi
node --test ../engine.test.mjs engine.test.mjs
node compare.mjs > pairs.jsonl
node shifted.mjs | python shifted.py
node design-test.mjs > design.json
node venue-test.mjs > venue.json
node validate.mjs > validation.json
pids=()
for shard in 0 1 2 3; do node stress.mjs "$shard" & pids+=($!); done
for pid in "${pids[@]}"; do wait "$pid"; done
node panel.mjs "$out/v242" > panel.jsonl
python metrics.py panel.jsonl
node seats.mjs > seats.jsonl
node hostile.mjs > hostile.jsonl
