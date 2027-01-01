#!/bin/bash
# Builds vein and puts a copy under the name `node` next to Node's library.
set -e; set -o pipefail; cd "$(dirname "$0")"; ./build.sh; cp vein-bare node/bin/node.new; python3 tools/image.py node/bin/node.new "$(realpath node)"
# A copy of the program put elsewhere still finds the library: its path, and the length of that, stand at the end.
python3 -c 'import os,struct,sys; h=os.path.realpath("node").encode(); open("node/bin/node.new","ab").write(b"vein-home:"+h+struct.pack("<I",len(h)))'
if [ native/shim.c -nt node/libs/libvein.so ]; then gcc -O2 -fPIC -shared -fvisibility=hidden -I"${NODE_HEADERS:-/opt/node22/include/node}" "-Wl,-rpath,\$ORIGIN" -o node/libs/libvein.so native/shim.c -Lnode/libs -l:libuv.so.1 -ldl -lpthread; fi
if [ native/v8.cc -nt node/libs/libveinv8.so ]; then g++ -std=c++20 -O2 -fPIC -shared -fno-access-control -fno-rtti -fno-exceptions -w -I"${NODE_HEADERS:-/opt/node22/include/node}" "-Wl,-rpath,\$ORIGIN" -o node/libs/libveinv8.so native/v8.cc -Lnode/libs -l:libuv.so.1 -l:libvein.so -ldl -lpthread; fi
if [ native/intl.cc -nt node/libs/libveinintl.so ]; then g++ -std=c++17 -O2 -fPIC -shared -w -I"${ICU_SOURCE:?the source of ICU, see native/icu.sh}/common" -I"$ICU_SOURCE/i18n" '-Wl,-rpath,$ORIGIN' -o node/libs/libveinintl.so native/intl.cc -Lnode/libs -l:libicu.so.78; fi
mv node/bin/node.new node/bin/node
