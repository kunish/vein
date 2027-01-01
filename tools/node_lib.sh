#!/bin/bash
# Copies Node's own library to node/lib, with the packages it carries where its build puts them.
#   node_lib.sh <node repository, at the tag v22.24.0>
set -e; repo=$(realpath "$1"); cd "$(dirname "$0")/../node"; rm -rf lib; cp -r "$repo/lib" lib; d=lib/internal/deps
put() { mkdir -p "$(dirname "$d/$2")"; cp "$repo/deps/$1" "$d/$2"; }
for f in cjs-module-lexer/dist/lexer.js acorn/acorn/dist/acorn.js acorn/acorn-walk/dist/walk.js minimatch/index.js amaro/dist/index.js undici/undici.js; do put $f $f; done
put cjs-module-lexer/src/lexer.js cjs-module-lexer/lexer.js
for f in tickprocessor-driver profile_view tickprocessor consarray profile splaytree codemap logreader sourcemap csvparser arguments; do put v8/tools/$f.mjs v8/tools/$f.js; done
