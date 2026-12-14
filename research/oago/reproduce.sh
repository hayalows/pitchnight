#!/usr/bin/env bash
# Run from research/oago inside a disposable checkout, with Node 24 & SciPy.
set -euo pipefail
test -f core.mjs
out=$(mktemp -d)
echo "Results in $out"
for entry in v241:706ceac74d230d08e09f68696fee7cecc201bea8 v242:d2e28b2de5457fcff4eed1cef406b14406b69593 adapt:2bc8c5cfa855de878c091ca510bbfe042cd9b548; do
  dir="$out/${entry%:*}"
  sha=${entry#*:}
  mkdir "$dir"
  git cat-file -e "$sha^{commit}" 2>/dev/null || git fetch --depth 1 origin "$sha"
  git -C ../.. archive "$sha" pass connection | tar -x -C "$dir"
done
cp *.mjs *.py model.json initial.jsonl "$out"
cd "$out"
mkdir runs
node --test engine.test.mjs
pids=()
for i in 0 1 2 3; do node stress.mjs "$i" & pids+=($!); done
for pid in "${pids[@]}"; do wait "$pid"; done
node study.mjs | python exact.py
node validate.mjs > validation.json
RESCUE=1 node validate.mjs > repair.json
node joint.mjs > joint.json
GUARD=1 node joint.mjs > guarded.json
node replay.mjs v241 adapt > replay.jsonl
STRUCTURED=1 node replay.mjs v241 adapt > structured.jsonl
STRUCTURED=1 BOUNDED=1 node replay.mjs v242 > bounded.jsonl
python summarize.py > tables.txt
for n in 500 2000 5000; do for w in 6 24; do node scale.mjs "$n" "$w"; done; done > scale.jsonl
