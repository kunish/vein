# vein as Node

`node/bin/node` runs Node v22.24.0's own library (`lib/`) on vein. What Node writes in C++ (`internalBinding`) is written anew in `node/boot/*.js`, on top of the system's own libraries. V8 is not there; vein has its own compiler to machine code and its own collector (see [README.md](README.md)).

```sh
tools/node_lib.sh <node repository>     # once: Node's own library, from its repository at v22.24.0, to node/lib
./dev.sh                               # builds node/bin/node, the V8 interface for addons and the Intl layer
native/icu.sh <node repository> <dir>  # once: ICU 78 with all its data, from the source Node carries
native/zlib.sh <node repository> <dir> # once: zlib as Node builds it, Chromium's with SIMD
./release.sh <node repository>         # all of it, with the library inside the program
node tools/node_tests.mjs node/bin/node <node repository> [suite ...] --timeout 120
```

A fresh checkout has neither `node/lib` nor `node/libs`. Besides what the scripts make, `node/libs` wants the system's `libuv.so.1`, and `libcrypto.so.3`, `libssl.so.3`, `ossl-modules/legacy.so` (OpenSSL 3.5.10), `libnghttp2.so.14` (1.69.0) and `libsqlite3.so.0`, built as shared libraries; there is no script for those yet. Older ones of a distribution may do, but Node's tests were run with these.

`dev.sh` wants `ICU_SOURCE=<dir>/deps/icu-small/source` when `native/intl.cc` has changed.

| Where | What |
| --- | --- |
| `node/boot/` | The bindings: files, sockets, processes, TLS and crypto (OpenSSL), workers, inspector, SQLite, wasi, Node-API, `Intl` |
| `native/v8.cc` | The part of V8's C++ interface addons and embedders use, over vein's own values |
| `native/intl.cc` | `Intl` over ICU's C++ classes |
| `native/shim.c` | Signals, callbacks and threads |

## Node's own tests

Node v22.24.0's `test/`, all 4,956 tests of the 28 suites `tools/node_tests.mjs` runs, on a four-core Linux machine:

| Result | Tests |
| --- | --- |
| passed in one full run | 4,874 |
| skipped themselves there, passed when run by hand | 11 |
| can not run on this machine | 55 |
| not passed | 16 |

The 11: five want a user other than root, three a terminal, and three are marked `SKIP` in Node's status files.

The 55, which the real Node skips here too: 22 need IPv6, which this kernel does not have. 19 are for Windows or macOS. The other 14 want another build of Node (debug, without inspector, without Intl, FIPS), an old OpenSSL feature, `perf`, a low inotify limit, or are marked `SKIP`.

The 16:

| Tests | Why | Real Node on this machine |
| --- | --- | --- |
| `internet/` × 10 | No free way out to the network | fails too |
| `system-ca/test-native-intermediate-certs` | Expects an error OpenSSL does not give with the certificates its README tells to install | fails too |
| `tick-processor/` × 3 | Out of time (120 s) | out of time too |
| `pummel/test-hash-seed` | Measures V8's string hashes | passes |
| `v8-updates/test-linux-perf-logger` | Reads V8's log of machine code; vein writes none | passes |

So two tests pass with Node and not with vein.

The run had some help: the documents and addons under test were built with the real Node's tools; ESLint, `ab`, `wrk`, `h2load`, `config.gypi`, and next to the program `openssl-cli`, `nop` and `overlapped-checker`, were put in place; `SYSTEM_CA_DIR` names a directory with the certificates for `system-ca`. Not run at all: `cctest` and the fuzzers (C++ inside V8 and Node), the `ffi` fixture, and the tests of Node's Python tools.

A pass says that a test's own checks hold, not that what lies beneath is the same; the list below says where it is not.

## TypeScript's own tests

The tests of [microsoft/TypeScript](https://github.com/microsoft/TypeScript) v6.0.3, run by its own workers with `node/bin/node` in Node's place, on the same machine:

```sh
node tools/ts_tests.mjs node/bin/node <TypeScript repository> --out results.jsonl --jobs 4
```

| | Node | vein |
| --- | --- | --- |
| passed in one full run, within the suite's limit of 40 s a test | 106,367 | 106,367 |
| wrong results, crashes, out of time | 0 | 0 |

All tests together take 2.8 times as long as with Node (2,897 seconds of test time against 1,036; other programs were running for part of that, and runs of earlier builds took between 2,530 and 3,118). The slowest single file, `declarationEmitPrivatePromiseLikeInterface.ts`, takes 29 seconds next to three others, 6 with Node.

`templateLiteralTypes1.ts` compares thousands of small objects that lie far apart in memory. By itself it takes 10.3 seconds, 2.4 with Node; most of that goes into waiting for memory.

## Where it differs from Node

- **Start-up snapshots** have a format of their own. WebAssembly state, ICU converters, keys, TLS contexts and native pointers are not carried over, and `--permission` is not read again when one is resumed.
- **Compile cache and code cache** hold only a stamp, not code. What is said of their use is made up to match.
- **Heap figures**: how the heap divides into spaces, handle addresses and the native stack in reports are not measured. `--prof` addresses are made up.
- **Debugger**: giving a new value to a variable that the program itself never changes, and that an inner function uses, reaches only the function stopped in.
- **Tracing**: the `v8` category has one span. Coverage leaves out Node's internal files.
- **Addons**: V8's C++ interface has no property interceptors, and external strings are copied. “Another environment” inside an addon is a thread with an engine of its own.
- **Machine code** comes from a simple compiler, and a second one for inner loops, for x86-64 Linux only; `asm.js` is checked for one rule only.
- **Versions**: OpenSSL, libuv and SQLite are the ones listed by `process.versions`, not Node's own builds.
- A program that replaces built-ins at the top level (`let Number = 1`) can upset the bindings.
- `js_udp_wrap` (QUIC) and `arguments` tied to parameters in sloppy functions are not there.
