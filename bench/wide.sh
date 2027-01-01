#!/bin/bash
# How many times as long as Node each program of wide.mjs takes, the first time and at best, worst first: wide.sh [names]
cd "$(dirname "$0")"; V=${V:-$PWD/../node/bin/node}; unset NODE_OPTIONS
rows=$(for n in ${@:-$(node wide.mjs)}; do a=($(node wide.mjs $n)); b=($("$V" wide.mjs $n 2>&1 | tail -1)); [ "${a[2]}" == "${b[2]}" ] || echo "different result: $n" >&2
  awk "BEGIN{printf \"%-16s %8.1f %8.1f %8.1f %8.1f %6.2f %6.2f\n\", \"$n\", ${a[0]}, ${b[0]}, ${a[1]}, ${b[1]}, ${b[0]}/${a[0]}, ${b[1]}/${a[1]}}"; done | sort -k7 -nr)
middle() { echo "$rows" | awk "{print \$$1}" | sort -n | awk '{v[NR]=$1}END{print v[int((NR+1)/2)]}'; }
printf '%-16s %8s %8s %8s %8s %6s %6s\n' "" node vein node vein first best; echo "$rows"; printf '%-16s %42s %6s\n' median "$(middle 6)" "$(middle 7)"
