#!/bin/zsh
# Capture every site in sites.json in batches of 12, then split into fixtures.
cd "$(dirname "$0")/.."
n=$(node -e "console.log(require('./test/sites.json').length)")
for ((i=0; i<n; i+=12)); do
  node test/capture.mjs $i $((i+12)) > /tmp/wk-cap-$i.js
  ardia browse script --timeout 10m --out test/fixtures/batch-$i.json < /tmp/wk-cap-$i.js > /tmp/wk-cap-$i.log 2>&1
  node test/capture.mjs --split test/fixtures/batch-$i.json
done
echo DONE
