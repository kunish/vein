#!/bin/sh
# The default stack of a WebAssembly module is far too small for calls that go through native code.
exec "$(command -v wasm-ld || command -v wasm-ld-18)" "$@" -z stack-size=33554432
