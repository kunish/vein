#!/bin/bash
# How many times as long as Node each operation of small.mjs takes, worst first, best of three rounds that take turns: small.sh [part of a name]
cd "$(dirname "$0")"; V=${V:-$PWD/../node/bin/node}; unset NODE_OPTIONS; T=$(mktemp -d)
for r in 1 2 3; do node small.mjs "$1" >> "$T/node"; "$V" small.mjs "$1" >> "$T/vein"; done
awk -F'\t' 'FNR==NR{if(!($1 in n)||$2<n[$1])n[$1]=$2;next}!($1 in v)||$2<v[$1]{v[$1]=$2}END{for(k in v)printf "%7.2f %-26s %10.1f %10.1f\n",v[k]/(n[k]>0?n[k]:0.1),k,v[k],n[k]}' "$T/node" "$T/vein" | sort -nr > "$T/all"
printf '%7s %-26s %10s %10s\n' times "" vein node; cat "$T/all"; awk '{v[NR]=$1; if($1<=1)w++}END{printf "%d operations, median %.2f, %d not slower than Node\n",NR,v[int((NR+1)/2)],w}' "$T/all"; rm -r "$T"
