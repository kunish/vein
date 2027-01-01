#!/bin/bash
# Writes down which parts of vein are used how often, for build.sh to lay out and optimise the program by: tools/vein.profdata.
#   pgo.sh [program.js [argument]]...   runs what is in cases and bench, and each program given
set -e; cd "$(dirname "$0")"; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; mkdir "$T/raw"
python3 tools/prelude.py; python3 tools/pack.py; python3 tools/natives.py
BLOOD_NO_RELR=1 blood build vein.main --pgo=generate="$T/raw" -o "$T/vein"
# The single operations of bench/small.mjs as well, but for those the bare program has no module for. bench/wide.mjs is left out on purpose:
# what it says about speed is about programs nobody prepared for.
sed "s/import qs from 'node:querystring';/const qs = {};/; s/^const t = (name, f) => {/&try { f(0) } catch { return }; /" bench/small.mjs > "$T/small.mjs"
export T; run() { LLVM_PROFILE_FILE="$T/raw/%p-%m.profraw" timeout 120 "$T/vein" $1 > /dev/null 2>&1 || true; }; export -f run
{ ls cases/*.ts bench/*.ts; echo "$T/small.mjs"; for x in "$@"; do echo "$x"; done; } | xargs -P 4 -I{} bash -c 'run "{}"'
"${LLVM_PROFDATA:-llvm-profdata}" merge -o tools/vein.profdata "$T"/raw/*.profraw; ls -l tools/vein.profdata
