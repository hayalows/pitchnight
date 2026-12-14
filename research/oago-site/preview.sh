#!/usr/bin/env bash
# Run from research/oago-site in the Offscript checkout. No live endpoints.
set -euo pipefail
root=$(git rev-parse --show-toplevel)
sha=2bc8c5cfa855de878c091ca510bbfe042cd9b548
git cat-file -e "$sha^{commit}" || git fetch --depth 1 origin "$sha"
tmp=$(mktemp -d)
echo "$tmp"
git -C "$root" archive "$sha" pass connection cloudflare | tar -C "$tmp" -xf -
cd "$tmp/pass"
sed -i "s|import {createPassWorker} from '../worker.mjs';|import bundle from '../releases/v2.4.2-worker.mjs';const createPassWorker=()=>bundle;|" tests/api.e2e.mjs
node tests/api.e2e.mjs > api.log 2>&1 || { tail -c 700 api.log;exit 1; }
sed -i "s|import {createPassWorker} from './worker.mjs';|import worker from './releases/v2.4.2-worker.mjs';|;5,6d" local-preview.mjs
node local-preview.mjs >server.log 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
sleep 1
CHROME="${CHROME:-/usr/bin/chromium}" python tests/browser.e2e.py > browser.log 2>&1 || { tail -c 650 browser.log;exit 1; }
