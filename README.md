# vein

A TypeScript runtime written in [Blood](https://github.com/anomalyco/blood). `vein file.ts` runs the file as it is: no build step, and no other JavaScript engine underneath. The lexer, parser, compiler, register machine, garbage collector, regular expressions, Unicode tables, number printing, module loader and event loop are all here.

```sh
./build.sh                 # needs Blood 0.0.26 and Python 3; makes ./vein
./vein file.ts one two     # runs a program with arguments
./vein -e 'console.log(1)' # runs a line of code
./vein --check src/*.ts    # only looks for syntax errors
./build.sh web             # makes web/vein.wasm; see web.blood for its one function
```

Types are removed, not checked. Enums, namespaces and parameter properties are compiled.

## How it is put together

| Files | What they do |
| --- | --- |
| `lex`, `number`, `parse`, `parse_stmt`, `check`, `ast` | Text to a tree. Types are read and dropped here, and early errors are found. |
| `code`, `compile`, `compile_stmt`, `compile_expr` | Tree to instructions for a machine with registers. |
| `loop`, `exec`, `ops`, `vm` | The machine: the instruction loop, calls, generators, operators, errors. Property access is cached per instruction. |
| `jit`, `jit_code`, `asm` | Functions that run often are turned into x86-64 machine code. See below. |
| `best`, `best_steps`, `best_code` | The second compiler, for the inner loops of those functions. See below. |
| `heap`, `gc` | Objects with shared shapes that hold their first three properties themselves and the next four in a second list at the same place, strings joined lazily, and a collector with two generations. |
| `nat_*`, `regex`, `unicode` | Built-ins that need speed or access to the inside. |
| `prelude/*.ts`, `prelude/node/*.ts` | The other built-ins and the `node:` modules, in TypeScript. |
| `run`, `package_json`, `setup` | Modules with live bindings, package lookup, timers, exit. |
| `host`, `sys`, `stage` | The outside world as a service. `sys` is a real system; `stage` is held in memory, for tests and the browser. |

Files ending in `_gen.blood` are made by the scripts in `tools/`.

## Machine code

On x86-64 Linux a function is compiled to machine code when it is called for the 40th time, or when a loop in it has gone round often. The code works on the same registers, frames and objects as the interpreter. What it does not handle itself it leaves to the interpreter, which carries out that one instruction and lets the machine code go on behind it. So errors, generators, the debugger and the collector need not know about it. A small function or constructor that is always the same one at a call has its instructions put right there, without a call. So has a getter that a class or prototype has; one that an object has itself is still called by the interpreter. If a place in the program meets objects of two to four layouts, what it does there (looking up a property, or a method together with its call) is written down once for each of them and once for all others. Where things are in memory is found out by trying when the program starts; if anything is not as expected, there is no machine code and everything still runs. `vein --jitless file.ts` turns it off. So does `--expose-gc`, for `gc()` to find exactly what is still in use; cases that need machine code must do without it. There is none on other systems or in the browser.

Innermost loops go through a second compiler. It takes the whole loop at once and brings it into a form in which every value is made in one place (SSA). It works out which values are whole numbers, floats, objects or lists, going by what the program has met so far, moves out of the loop what is the same every time round, does the same work only once, leaves out checks that the loop's own condition makes needless, and keeps values in the processor's registers. What it has assumed is checked where it matters. If a check fails, the loop goes on in the code of the first compiler, at the same instruction. Checks that fail are counted, and if the loop is left that way again and again after a short time in it, the function is compiled anew without that assumption, eight times at most.

A loop is only taken if everything in it can be: arithmetic, comparisons, properties whose place is known, elements of arrays and typed arrays, characters of strings, `for…of` over arrays, `push` and `pop`, `Math`, built-in functions with their object bound to the first argument (`StringPrototypeCharCodeAt(s, i)`, as Node's library writes it), calls short enough to be put in place, and making objects, lists, closures, copies (`{...o}`) and instances of small classes. A loop that calls other functions or meets objects of more than four layouts at one place stays with the first compiler.

For what a loop makes, the compiler follows who can get hold of it. As long as nobody else can, it knows what is in it: a property that is read is the value that was written, a variable of a closure is a value like any other, and `f(...list)` is a call with so many arguments. If in the end nothing needs the object, it is not made at all. Otherwise it is made in one go, with all its properties, in the next free place.

The collector mostly looks only at what was made since the last time. An object counts as old when it has outlived two collections, or one when more than 32 MB are in use; if it is changed after that, it is written down, to be looked at again. Now and then the collector looks at everything. Free places are kept as stretches, so a new object takes the next place of the running one, and what was there before is only cleared where it left something behind. How much is made between two collections, up to 32 MB in a small heap, goes by how much of it was still in use at the end, the last few times. Where next to nothing is, as with small lists that are thrown away at once, half a megabyte can be enough: the next ones then lie where the processor still has the last ones at hand. What the collector has to look through then, and how long it took, decide how small that may get. A dead list leaves its room where it is, empty, and the next list of that size moves in. Modules that nothing was written to since are not looked at again.

A regular expression that is used often is compiled to machine code as well, once for texts of ASCII and once for others. It keeps a list of places to go back to only where what follows could also begin where it stands; looks for the first character sixteen at a time; and, without regard to case, has every letter that counts as the same written out beforehand. If the list outgrows its 8 MB, or a pattern has something the code can not do (lookbehind with a repetition, more than 32 groups, the flags `u` and `v` on texts beyond ASCII), it is interpreted, with the same result. Common functions of strings (`slice`, `trim`, `toUpperCase`, `indexOf` and others), comparing strings and putting numbers into them are machine code too, as long as the texts are short and ASCII.

## Checks

```sh
blood test .                                      # whole programs in a world held in memory
cases/run.sh                                      # longer programs, compared with Node
tools/fuzz.sh 1 2 3 4                             # random library calls, compared with Node
tools/fuzz_kinds.sh 1 200                          # random operators on mixed kinds of values, compared with Node
node tools/test262.mjs ./vein <test262 folder>    # the standard's own tests
bench/run.sh                                      # times against Node, start-up included
bench/wide.sh                                     # 46 other programs, start-up left out
bench/small.sh                                    # 249 single operations
```

test262:

| Folder | Passed | Of | Share |
| --- | --- | --- | --- |
| `language` | 20744 | 21180 | 97.94% |
| `built-ins` | 16285 | 16815 | 96.85% |

These are shares of the tests that were run. Another 2,807 language tests and 7,193 built-in tests were left out: 1,774 need sloppy mode, 843 need `eval` or `new Function`, and 7,383 need a feature vein does not have. `Temporal` alone is 4,628 of those; the rest are mostly resizable and transferable buffers, `Atomics`, `SharedArrayBuffer`, `Float16Array`, decorators and newer proposals (the list is `OFF` in `tools/test262.mjs`). `annexB`, `intl402` and `staging` were not run.

Best of three in milliseconds, start-up included, on a four-core Linux machine with Node 22:

| | vein | Node without JIT | Node |
| --- | --- | --- | --- |
| empty file | 5 | 30 | 24 |
| closures | 35 | 81 | 52 |
| fib | 38 | 202 | 50 |
| nbody | 18 | 172 | 65 |
| objects | 64 | 131 | 52 |
| sieve | 26 | 229 | 48 |
| strings | 44 | 82 | 64 |

These programs are short, and about 20 ms of each difference is start-up. The build of the release was tuned with a profile of these very programs, those in `cases`, the TypeScript compiler, and small programs with async functions, promises, strings and regular expressions (`pgo.sh`).

`bench/wide.sh` runs 46 others of many kinds, which the profile has not seen except for the matrices, async functions, promises and single string operations, within one process, so without start-up. There Node is ahead:

| | first run | best of six |
| --- | --- | --- |
| times as long as Node, in the middle | 1.24 | 1.10 |
| programs faster than Node | 17 of 46 | 19 of 46 |

The ones far ahead are copying with `...`, closures, going through the characters of a string and exceptions; async functions, sorting numbers, small buffers, `map` with `filter` and `reduce`, writing JSON, operations on maps and sets, generators and `for…in` are ahead too. The first two take next to no time because their objects are never needed, so none are made; a program that keeps what it makes gains much less. The furthest behind are events (2.7 times), paths and hashing (2.3), promises and `test` of a regular expression (2.2), templates and sorting objects (2.1). The version before took 1.13 times as long as Node in its first run and 1.10 at its best, measured in turns with this one, five times each, and 19 and 20 programs were faster than Node: whole programs did not get faster this time. From one series to the next these numbers change by up to a tenth. These programs spend their time in the library, in many small calls and short loops, where the second compiler has little to say.

`bench/small.sh` measures 249 single operations of the language and of Node's library. In the middle they take 1.60 times as long as in Node, the version before 1.66 times when measured in turns with this one (1.49 and 1.62 as the geometric mean); 55 are not slower than Node, 42 were. 59 got faster by more than 7 in a hundred and 16 slower, the most `setTimeout` with `clearTimeout` (1.5 times, though not when run by itself) and `Promise.resolve` (1.3). The worst are `queueMicrotask` (5.3 times), reading through a `Proxy` (5.2), formatting with `Intl.NumberFormat` (5.2), `compare` of buffers (5.0), `URLSearchParams` (4.5) and `apply` (4.4). These numbers come from `bench/steady.py`: the processor of this machine changes between speeds that lie a third apart, so each time is set off against a loop that depends on nothing else, and the middle of five rounds taken in turns is what counts. Numbers of earlier versions, the least of three runs, were at the mercy of that. What this version changed is how lists are made and where they lie. In nanoseconds:

| | before | now | Node |
| --- | --- | --- | --- |
| `Array.of` | 139 | 16 | 58 |
| `Array.from` with a function | 914 | 261 | 484 |
| `[...list]` | 86 | 29 | 43 |
| `concat` | 149 | 87 | 121 |
| `slice` | 69 | 34 | 25 |
| `new Map` of a list | 249 | 115 | 40 |
| `Object.entries` | 146 | 92 | 43 |
| `split` at commas | 84 | 52 | 20 |

An element still takes 16 bytes, a mark for what it is and the value, where Node has 8 or 4. So going through a long list with `forEach`, `find` or `some` still takes about three times as long as in Node.

In nanoseconds, what the versions before changed:

| | before | now | Node |
| --- | --- | --- | --- |
| `Object.hasOwn` | 27 | 7.0 | 7.5 |
| `Object.getOwnPropertyNames` | 65 | 31 | 15 |
| `Object.keys` | 49 | 25 | 14 |
| `reverse` of a list | 90 | 40 | 38 |
| `setMonth` of a date | 246 | 109 | 59 |
| `new URL` | 784 | 263 | 125 |
| `flat` of a list | 328 | 192 | 128 |
| `URLSearchParams` | 500 | 315 | 63 |
| `querystring.stringify` | 332 | 215 | 81 |
| `performance.now` | 97 | 75 | 45 |
| `toLocaleString` of a number | 1935 | 66 | 218 |
| `toPrecision` | 328 | 153 | 66 |
| `BigInt` to text | 174 | 123 | 38 |
| `new Uint8Array(32)` | 85 | 57 | 25 |
| `toSorted` | 5369 | 4018 | 1987 |
| `sort` of a copy | 2316 | 1907 | 2297 |
| `assert.ok` | 35 | 6.2 | 4.7 |
| adding `BigInt`s | 40 | 10.1 | 10.5 |
| `String` of a whole number | 28 | 13.4 | 10.2 |
| `{ ...o }` | 37 | 16 | 18 |
| `indexOf` of a list | 140 | 45 | 52 |
| `Object.assign` | 135 | 54 | 49 |
| `search` of a string | 95 | 48 | 23 |
| `match` of a string | 175 | 103 | 47 |
| `new Uint8Array` of a list | 384 | 120 | 110 |
| `concat` of lists | 290 | 138 | 124 |
| `split` with a regular expression | 469 | 215 | 155 |
| `Uint8Array.from` | 591 | 231 | 100 |
| `JSON.stringify` of a small object | 617 | 253 | 261 |
| `join` of a list | 895 | 500 | 708 |
| `map` of a `Float64Array` | 1,473 | 983 | 895 |

Earlier versions won most where the library copied its data: `structuredClone` of a small object takes 382 ns (Node 1,000), `[...bytes]` 390 (1,200), `new URL` 763 (134), `encodeURIComponent` about 120 (88).

Calling a method of objects of three classes in turn used to be among the slow ones: 8.2 ms before, 2.3 now, 2.0 in Node. So did strings and regular expressions. In milliseconds, best of six:

| | before | now | Node |
| --- | --- | --- | --- |
| string methods | 27.1 | 8.5 | 6.2 |
| `test` of a regular expression | 17.3 | 8.0 | 3.8 |
| `match` with a regular expression | 9.5 | 4.2 | 3.0 |
| `replace` with a regular expression | 54 | 40 | 24 |
| templates with numbers in them | 45 | 24 | 13 |
| putting strings together | 62 | 16 | 19 |

Getters used to be called by the interpreter, and Node's library is full of them. In nanoseconds for each round of a loop, and for the last two in milliseconds:

| | before | now | Node |
| --- | --- | --- | --- |
| getter of a class | 28.8 | 0.5 | 0.6 |
| getter of the object itself | 28.7 | 0.7 | 6.7 |
| `size` of a map | 44 | 4.1 | 0.6 |
| `lastIndexOf` of a string | 37 | 21 | 11 |
| `join` of a short list | 85 | 57 | 36 |
| timers | 64 | 35 | 15 |
| paths | 72 | 54 | 21 |

What the second compiler does used to be for functions alone. It takes the code of modules outside of any function, and async functions, too: a loop at the top of a file that makes small objects takes 4.6 ns a round instead of 10.8 (Node: 2.5). Global names that Node defines by a getter, like `Buffer`, no longer leave machine code. In nanoseconds, measured side by side:

| | before | now | Node |
| --- | --- | --- | --- |
| reading `Buffer` | 26.6 | 0.7 | 7.9 |
| reading `process.argv` | 27.2 | 1.1 | 10.9 |
| `url.parse` | 5127 | 1979 | 442 |
| `at` of a string | 29 | 6.8 | 7.1 |
| `equals` of a buffer | 28 | 8.4 | 4.5 |
| `filter` of 50 items | 385 | 171 | 89 |
| `Buffer.from` a string | 202 | 133 | 28 |
| `Buffer.allocUnsafe` | 114 | 71 | 23 |
| `Buffer.concat` of two | 367 | 239 | 47 |
| `await p.finally(f)` | 952 | 387 | 132 |

Calling `exec` still takes 2.8 times as long as in Node, mostly for making its result.

Emitting an event makes a list of the arguments, hands it to `apply`, and copies the list of listeners first. A list of arguments that only its function looked at, or gave to `apply` or a call with `...`, is used again for the next call, and so is an array that a function made for whoever called it, if that one only read from it. In nanoseconds for each call:

| | before | now | Node |
| --- | --- | --- | --- |
| `emit` with nobody listening | 21.7 | 12.9 | 4.9 |
| `emit` with one listener | 28.7 | 22.2 | 12.5 |
| `emit` with two listeners | 62.5 | 43.6 | 26.2 |
| `emit` with four listeners | 95.1 | 71.4 | 53.8 |
| `(...args) => f.apply(this, args)` | 20.9 | 11.7 | 7.2 |
| `(...args) => f(...args)` | 18.2 | 9.6 | 6.2 |

Calling an async function, returning from it, and `await` for something known already when no other job is waiting are done in machine code. When a function really has to wait, its registers move to an object and back, and the next one that was waiting goes on without leaving the interpreter's loop. In nanoseconds for each round of a loop, on the same machine:

| | before | now | Node |
| --- | --- | --- | --- |
| `await` an async function that returns at once | 168 | 23 | 37 |
| `await` a number | 60 | 2 | 43 |
| `await Promise.resolve(i)` | 153 | 36 | 39 |
| `await` an async function that returns an object | 197 | 44 | 46 |
| `await new Promise(…)` | 213 | 104 | 63 |
| `await` an async function that waits itself | 275 | 152 | 91 |
| two functions taking turns | 406 | 153 | 81 |
| `for await` over an async generator | 1580 | 236 | 100 |

The TypeScript compiler checking its own source takes about 20 seconds and 1.6 GB, with Node 7.6 seconds and 0.6 GB. Allocating in stretches made this 1 to 3% slower than it was, not faster, probably because its heap is large and the free places in it lie scattered.

## As Node

vein can also stand in for Node itself: see [NODE.md](NODE.md), also for how it does with Node's and TypeScript's own tests. The list below is about `vein` on its own.

## Not supported

- Sloppy mode. Every file is a module.
- `eval` and `new Function`.
- Decorators, `export =`, `import x = require()`, computed enum member names.
- `Temporal`, `SharedArrayBuffer`, `Atomics`, `Float16Array`, resizable and transferable buffers.
- `fetch`, `node:http`, `node:crypto`, `node:vm`, `node:worker_threads`. Of the `node:` modules, only those in `prelude/node` exist.
- `WeakRef` keeps its target alive.
- The private characters U+10D800 to U+10DFFF written into a program as they are, or as `\u{…}`, and as names of properties: within the engine they stand for halves of surrogate pairs. In texts made or read while a program runs they are like any other.
- In regular expressions: properties of strings, `\q{}`, and one name on several groups.
- Private methods are found by class, not by each evaluation of the class.
- `Intl`, `localeCompare` and the `toLocale…` methods know English only (as Node, see below, they have all of ICU).
- Calls that go through native code, such as a `toString` that calls itself, stop at 500 deep.
