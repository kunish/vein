#!/bin/bash
# Builds ICU, all its data included, from the source Node carries: icu.sh <node repository> <empty working directory>
set -e; out="$(cd "$(dirname "$0")/.." && pwd)/node/libs/libicu.so.78"; repo=$(realpath "$1"); mkdir -p "$2"; cd "$2"
[ -d deps/icu-small ] || git -C "$repo" archive HEAD deps/icu-small | tar x; s=$PWD/deps/icu-small/source; mkdir -p o
[ -f icudt78l.dat ] || bunzip2 -k -c $s/data/in/icudt78l.dat.bz2 > icudt78l.dat
F="-O2 -fPIC -std=c++17 -w -DNDEBUG -DUCONFIG_NO_SERVICE=1 -DU_ENABLE_DYLOAD=0 -DU_HAVE_STD_STRING=1 -DU_ATTRIBUTE_DEPRECATED= -DDEFAULT_HOME= -ffunction-sections -I$s/common -I$s/i18n"
export F; cc() { o=o/$(basename $1 .cpp).o; [ -s $o ] || { g++ $F $2 -c $1 -o $o.tmp && mv $o.tmp $o; }; }; export -f cc
ls $s/common/*.cpp | xargs -P 4 -I{} bash -c 'cc {} -DU_COMMON_IMPLEMENTATION'; ls $s/i18n/*.cpp | xargs -P 4 -I{} bash -c 'cc {} -DU_I18N_IMPLEMENTATION'
printf '.section .rodata\n.globl icudt78_dat\n.balign 16\n.type icudt78_dat,@object\nicudt78_dat:\n.incbin "icudt78l.dat"\n.section .note.GNU-stack,"",@progbits\n' > data.S; gcc -c data.S -o o/zz_data.o
g++ -shared -Wl,-soname,libicu.so.78 -Wl,-Bsymbolic -o "$out" o/*.o -ldl -lpthread; strip --strip-unneeded "$out"; ls -la "$out"
