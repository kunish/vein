#!/bin/bash
# Makes the same random library calls in vein and Node, once per seed, and shows the calls whose results differ.
#   tools/fuzz.sh 1 2 3
cd "$(dirname "$0")"; V=${V:-$PWD/../vein}; T=$(mktemp -d)
one() { timeout 60 "$V" fuzz.ts $1 > $T/v$1 2>&1; node --experimental-strip-types --no-warnings fuzz.ts $1 > $T/n$1 2>&1; diff $T/v$1 $T/n$1 > $T/d$1; }
for s in ${@:-1 2 3 4}; do one $s & done; wait
cat $T/d* | grep '^[<>]' | cut -c1-300; echo "calls: $(cat $T/n* | wc -l), different: $(cat $T/d* | grep -c '^<')"; rm -rf "$T"
