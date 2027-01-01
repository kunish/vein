#!/bin/bash
# Compares vein with Node on every case, in parallel: standard output and exit status.
cd "$(dirname "$0")"; V=${V:-$PWD/../vein}; T=$(mktemp -d); export V T
# Under the name `node` it wants to be asked for what is more than leaving out types, as Node does.
export MORE=; [ "$(basename "$V")" != node ] || MORE="--experimental-transform-types --no-warnings"
one() { f=$1; b=$T/$(basename "$f" .ts); timeout 30 node --experimental-strip-types --experimental-transform-types --no-warnings "$f" > "$b.n" 2> "$b.ne"; echo "exit $?" >> "$b.n"; timeout 30 "$V" $MORE "$f" > "$b.v" 2> "$b.ve"; echo "exit $?" >> "$b.v"
  if cmp -s "$b.n" "$b.v"; then echo "same $f"; else echo "DIFF $f"; diff "$b.n" "$b.v" | head -${N:-12} | cut -c1-300; head -c 500 "$b.ve"; fi; }
export -f one; ls ${@:-*.ts *.mts} | xargs -P 4 -I{} bash -c 'one {}' ; rm -rf "$T"
