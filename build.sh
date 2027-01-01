#!/bin/bash
# Generates the packed prelude and the table of natives, then builds ./vein. `build.sh web` builds web/vein.wasm.
set -e; cd "$(dirname "$0")"; python3 tools/prelude.py; python3 tools/pack.py; python3 tools/natives.py
if [ "$1" = web ]; then BLOOD_WASM_LD=$PWD/web/ld.sh blood build . --emit cdylib --target wasm32-unknown-unknown --opt s -o web/vein.wasm; else
  # Tools that put a program into the executable do not know the packed kind of relocations.
  # What pgo.sh wrote down, if it was run.
  if [ -f tools/vein.profdata ]; then P=--pgo=use=$PWD/tools/vein.profdata; fi
  BLOOD_NO_RELR=1 blood build vein.main $P -o vein-bare; cp vein-bare vein; python3 tools/image.py vein
  # It would work without machine code, too, and nobody would notice but by the time it takes.
  if [ "$(uname -sm)" = "Linux x86_64" ]; then for v in ./vein-bare ./vein; do $v --machine-code || { echo "$v makes no machine code"; exit 1; }; done; fi; fi
