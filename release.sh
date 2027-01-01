#!/bin/bash
# Everything there is of Node: the program with its library inside, the engine as a library for programs that have Node as a part.
#   release.sh [node repository]   with one, also builds its `embedtest`, the program its embedding tests are about
set -e; cd "$(dirname "$0")"; ./dev.sh
BLOOD_NO_RELR=1 blood build vein.main --emit cdylib -o node/libs/libvein-engine.so
if [ -n "$1" ]; then g++ -std=c++20 -w -I"$1/src" -I"$1/tools" -I"${NODE_HEADERS:-/opt/node22/include/node}" -o node/bin/embedtest "$1/test/embedding/embedtest.cc" -Lnode/libs -l:libveinv8.so -l:libuv.so.1 '-Wl,-rpath,$ORIGIN/../libs'; fi
python3 tools/embed.py node/bin/node
