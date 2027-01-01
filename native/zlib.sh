#!/bin/bash
# Builds zlib from the source Node carries (Chromium's, which uses SIMD), set up as Node sets it up for x64: zlib.sh <node repository> <empty working directory>
set -e; out="$(cd "$(dirname "$0")/.." && pwd)/node/libs/libz.so.1"; repo=$(realpath "$1"); mkdir -p "$2"; cd "$2"
[ -d deps/zlib ] || git -C "$repo" archive HEAD deps/zlib | tar x; z=$PWD/deps/zlib; mkdir -p o
# Node leaves CRC32_SIMD_SSE42_PCLMUL out: https://github.com/nodejs/node/issues/45268
F="-O3 -fPIC -w -DNDEBUG -DHAVE_HIDDEN -DADLER32_SIMD_SSSE3 -DX86_NOT_WINDOWS -DINFLATE_CHUNK_SIMD_SSE2 -DINFLATE_CHUNK_READ_64LE -DDEFLATE_SLIDE_HASH_SSE2 -I$z"
for f in adler32 compress cpu_features crc32 deflate gzclose gzlib gzread gzwrite infback inffast inftrees trees uncompr zutil contrib/optimizations/inffast_chunk contrib/optimizations/inflate; do gcc $F -c $z/$f.c -o o/$(basename $f).o & done; wait
gcc $F -mssse3 -c $z/adler32_simd.c -o o/adler32_simd.o
gcc -shared -Wl,-soname,libz.so.1 -Wl,-Bsymbolic -o "$out" o/*.o -lpthread; strip --strip-unneeded "$out"; ls -la "$out"
