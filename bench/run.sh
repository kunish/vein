#!/bin/bash
# Best of three runs in milliseconds, start-up included: vein, Node without its JIT, and Node.
cd "$(dirname "$0")"; V=${V:-$PWD/../vein}; T=$(mktemp -d)
best() { local m=99999; for i in 1 2 3; do local a=$(date +%s%N); "$@" > /dev/null 2>&1; local b=$(( ($(date +%s%N) - a) / 1000000 )); [ $b -lt $m ] && m=$b; done; echo -n $m; }
printf '%-12s %6s %8s %6s\n' program vein jitless node; : > $T/empty.ts
for f in $T/empty.ts *.ts; do j=$T/$(basename $f .ts).mjs
  node --no-warnings -e "const m = require('module'), fs = require('fs'); fs.writeFileSync('$j', m.stripTypeScriptTypes(fs.readFileSync('$f', 'utf8'), { mode: 'transform' }))"
  [ "$($V $f)" = "$(node $j)" ] || echo "different output: $f"
  printf '%-12s %6s %8s %6s\n' $(basename $f .ts) $(best $V $f) $(best node --jitless $j) $(best node $j); done; rm -rf "$T"
