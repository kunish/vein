#!/bin/bash
# Random programs whose operators see numbers, big integers, texts and objects in turn, compared with Node: fuzz_kinds.sh [first seed] [how many]
# V names the engine. Programs with a difference stay in the directory named at the end.
cd "$(dirname "$0")"; export V=${V:-$PWD/../vein} T=$(mktemp -d)
one() { node fuzz_kinds.js "$1" > "$T/$1.js"; timeout 30 node "$T/$1.js" > "$T/$1.node" 2>&1; timeout 60 "$V" "$T/$1.js" > "$T/$1.vein" 2>&1
  if cmp -s "$T/$1.node" "$T/$1.vein"; then rm "$T/$1".*; else echo "DIFF $T/$1.js"; fi; }
export -f one; seq "${1:-1}" $((${1:-1} + ${2:-100} - 1)) | xargs -P "${JOBS:-4}" -I{} bash -c 'one {}'
rmdir "$T" 2>/dev/null && echo "no difference" || echo "differences in $T"
