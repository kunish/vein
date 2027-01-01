// WebAssembly, over what `nat_wasm` does. Everything it makes is known there by a number, kept in `at`.
{
// All realms share the key it is found under.
const KEY = %%wasmKey(), at = { get: (o: any) => o[KEY], set(o: any, x: any) { Object.defineProperty(o, KEY, { value: x, writable: true, configurable: true }) } }
const WA: any = {}
const wasmErrors: any[] = ["CompileError", "LinkError", "RuntimeError"].map((name) => {
  const C: any = { [name]: function (this: any, message: any, options: any) { return Reflect.construct(Error, message === U ? [] : options === U ? [message] : [message, options], new.target ?? C) } }[name]
  Object.setPrototypeOf(C, Error); Object.defineProperty(C, "length", { value: 1, configurable: true }); Object.defineProperty(C, "prototype", { value: Object.create(Error.prototype), writable: false })
  hidden(C.prototype, "constructor", C); hidden(C.prototype, "name", name); hidden(C.prototype, "message", ""); return C
})
%%wasmError = (kind: number, text: string) => new wasmErrors[kind](text)
%%wasmAt = (f: any) => { const x = typeof f === "function" ? at.get(f) : U; if (x === U) throw new TypeError("WebAssembly objects are opaque: function-typed object must be null (if nullable) or a Wasm function object"); return x }
%%wasmMany = (v: any, n: number) => { if (v === null || typeof v !== "object" || typeof v[Symbol.iterator] !== "function") throw new TypeError("multi-return value must be iterable"); const l = [...v]; if (l.length !== n) throw new TypeError("multi-return length mismatch"); return l }
%%wasmFn = (where: number, index: number, n: number) => {
  const name = String(index), f = { [name]: (...args: any[]) => %%wasmCall(where, args) }[name]; Object.defineProperty(f, "length", { value: n, configurable: true }); at.set(f, where); return f
}
%%wasmEntry(%%wasmFn(0, 0, 0))
const ofKind = (o: any, C: any, who: string, what = "Receiver") => { const x = o !== null && typeof o === "object" ? at.get(o) : U; if (x === U || x.kind !== C) throw new TypeError(`${who}: ${what} is not a WebAssembly.${C}`); return x }
const wrap = (C: any, x: any) => { const o = Object.create(C.prototype); at.set(o, x); return o }
const REFS: any = { funcref: 0x70, anyfunc: 0x70, externref: 0x6f }, TYPES_: any = { i32: 0x7f, i64: 0x7e, f32: 0x7d, f64: 0x7c, v128: 0x7b, ...REFS }
const KINDS = ["function", "table", "memory", "global", "tag"]
const bytesFrom = (v: any, who: string, text = "Argument 0 must be a buffer source") => {
  if (v === null || typeof v !== "object" || !ArrayBuffer.isView(v) && %%bufferSize(v) === U) throw new TypeError(`${who}: ${text}`)
  const n = (v as any).byteLength; if (n === 0) throw new wasmErrors[0](`${who}: BufferSource argument is empty`); return v
}
const noCode = (who: string) => { if (%%hiddenHook("noWasm")) throw new wasmErrors[0](`${who}: Wasm code generation disallowed by embedder`) }
// What a compiled module is: its number, its parts, and the builtins it is given.
const JS_STRING: any = {
  cast(s: any) { if (typeof s !== "string") throw new wasmErrors[2]("illegal cast"); return s }, test: (s: any) => typeof s === "string" ? 1 : 0, length: (s: any) => str(s).length, concat: (a: any, b: any) => str(a) + str(b),
  charCodeAt(s: any, i: any) { str(s); if (i >>> 0 >= s.length) throw new wasmErrors[2]("string offset out of bounds"); return s.charCodeAt(i >>> 0) }, codePointAt(s: any, i: any) { str(s); if (i >>> 0 >= s.length) throw new wasmErrors[2]("string offset out of bounds"); return s.codePointAt(i >>> 0) },
  substring(s: any, a: any, b: any) { str(s); a >>>= 0; b >>>= 0; return a > b || a > s.length ? "" : s.substring(a, b) }, equals: (a: any, b: any) => { if (a !== null) str(a); if (b !== null) str(b); return a === b ? 1 : 0 }, compare: (a: any, b: any) => { str(a); str(b); return a < b ? -1 : a > b ? 1 : 0 },
  fromCharCode: (c: any) => String.fromCharCode(c), fromCodePoint(c: any) { if (c >>> 0 > 0x10ffff) throw new wasmErrors[2]("invalid code point"); return String.fromCodePoint(c) },
}
const str = (s: any) => { if (typeof s !== "string") throw new wasmErrors[2]("illegal cast"); return s }
const compiled = (bytes: any, who: string, options?: any) => {
  noCode(who); const r = %%wasmModule(bytes); if (typeof r !== "number") throw new wasmErrors[0](`${who}: ${r[0]} @+${r[1]}`)
  const [imports, exports, customs] = %%wasmParts(r); let strings, given = false
  if (options !== null && typeof options === "object") { const b = options.builtins; if (b !== null && typeof b === "object" && b[Symbol.iterator]) given = [...b].includes("js-string"); const c = options.importedStringConstants; if (typeof c === "string") strings = c }
  return { kind: "Module", id: r, imports, exports, customs, given, strings }
}
const isGiven = (m: any, i: any[]) => m.given && i[0] === "wasm:js-string" || m.strings !== U && i[0] === m.strings && i[2] === 3
const instantiated = (m: any, given: any, who: string) => {
  const l = m.imports, places: number[] = []
  if (given !== U && (given === null || typeof given !== "object" && typeof given !== "function")) throw new TypeError(`${who}: Argument 1 must be an object`)
  if (given === U && l.some((i: any) => !isGiven(m, i))) throw new TypeError(`${who}: Imports argument must be present and must be an object`)
  l.forEach((i: any, n: number) => {
    const [module, name, kind] = i, head = `${who}: Import #${n} ${text(module)}`
    let v
    if (m.given && module === "wasm:js-string") { v = JS_STRING[name]; if (!v) throw new wasmErrors[1](`${head}: unknown builtin`) } else if (isGiven(m, i)) { places.push(%%wasmGlobal(i[3], name)); return } else {
      const from = given[module]; if (from === null || typeof from !== "object" && typeof from !== "function") throw new TypeError(`${head}: module is not an object or function`)
      v = from[name]
    }
    const bad = (what: string) => { throw new wasmErrors[1](`${head} ${KINDS[kind]}=${quoted(name)}: ${what}`) }
    if (kind === 0) {
      if (typeof v !== "function") bad("function import requires a callable"); const f = at.get(v)
      if (typeof f === "number") { if (%%wasmSig(f) !== i[3]) bad("imported function does not match the expected type"); places.push(f) } else places.push(%%wasmHost(v, i[3]))
      return
    }
    const x = v !== null && typeof v === "object" ? at.get(v) : U
    if (kind === 1) {
      if (x?.kind !== "Table") bad("table import requires a WebAssembly.Table"); if (x.type !== i[3]) bad("imported table does not match the expected type"); const n = %%wasmTableOf(x.id, x.type, 0)
      if (n < i[4]) bad(`table import has ${n} elements, which is less than the initial ${i[4]}`); if (i[5] >= 0) { if (x.most < 0) bad("table import has no maximum length, expected " + i[5]); if (x.most > i[5]) bad(`table import has a larger maximum size ${x.most.toString(16)} than the module's declared maximum ${i[5]}`) }
    } else if (kind === 2) {
      if (x?.kind !== "Memory") bad("memory import must be a WebAssembly.Memory object"); const [n, most, shared] = %%wasmLimits(x.id)
      if (n < i[3]) bad(`memory import has ${n} pages which is smaller than the declared initial of ${i[3]}`); if (i[4] >= 0) { if (x.most < 0) bad("memory import has no maximum limit, expected at most " + i[4]); if (x.most > i[4]) bad(`memory import has a larger maximum size ${most} than the module's declared maximum ${i[4]}`) }
      if (shared !== !!i[5]) bad(`mismatch in shared state of memory, declared = ${i[5]}, imported = ${+shared}`)
    } else if (kind === 3) {
      const [, , , type, changes] = i
      if (x?.kind === "Global") { if (x.changes !== !!changes) bad("imported global does not match the expected mutability"); if (x.type !== type) bad("imported global does not match the expected type"); places.push(x.id); return }
      if (changes) bad("imported mutable global must be a WebAssembly.Global object")
      if (type === 0x7e ? typeof v !== "bigint" : type >= 0x7c && typeof v !== "number") bad(type === 0x7e ? "global import must be a BigInt" : "global import must be a number, valid Wasm reference, or WebAssembly.Global object")
      if (type === 0x7b) bad("global import of type v128 must be a WebAssembly.Global"); if (type === 0x70 && v !== null && typeof at.get(v) !== "number") bad("imported funcref global must be null or WebAssembly function (type 'funcref') object")
      places.push(%%wasmGlobal(type, v)); return
    } else if (x?.kind !== "Tag") bad("tag import requires a WebAssembly.Tag")
    places.push(x.id)
  })
  const r = %%wasmInstance(m.id, places)
  if (typeof r === "string") throw new wasmErrors[+r[0]](`${who}: ${r.slice(1)}`)
  const out = Object.create(null)
  m.exports.forEach(([name, kind, i, type, changes]: any, n: number) => {
    const id = r[0][n]; let v
    if (kind === 0) v = %%wasmSeen(id); else {
      v = known.get(id)
      if (!v) { v = kind === 1 ? wrap(WA.Table, { kind: "Table", id, type, most: %%wasmTableOf(id, type, 4) >= 1e7 ? -1 : %%wasmTableOf(id, type, 4) }) : kind === 2 ? wrap(WA.Memory, { kind: "Memory", id, most: %%wasmLimits(id)[1] }) : kind === 3 ? wrap(WA.Global, { kind: "Global", id, type, changes }) : wrap(WA.Tag, { kind: "Tag", id }); if (id) known.set(id, v) }
    }
    Object.defineProperty(out, name, { value: v, enumerable: true, writable: false, configurable: false })
  })
  if (r[1]) %%wasmCall(r[1], [])
  return { kind: "Instance", exports: Object.freeze(out) }
}
// The objects that stand for memories, tables and globals, so that each has one.
const known = new Map<number, any>()
const quoted = (s: string) => JSON.stringify(s), text = (s: string) => "module=" + quoted(s)
const descriptor = (v: any, who: string, what: string) => { if (v === null || typeof v !== "object" && typeof v !== "function") throw new TypeError(`${who}: Argument 0 must be a ${what} descriptor`); return v }
const limit = (v: any, who: string, name: string, low: number, high: number) => {
  const n = Number(v); if (!Number.isFinite(n)) throw new TypeError(`${who}: ${name}: value ${String(v)} is ${n === n ? n < 0 ? "below the lower bound" : "above the upper bound" : "not a valid number"}`.replace(/ (below the lower|above the upper) bound$/, " $1 bound"))
  const k = Math.trunc(n); if (k < low) throw new RangeError(`${who}: ${name}: value ${String(v)} is below the lower bound${low ? " " + low : ""}`); if (k > high) throw new RangeError(`${who}: ${name}: value ${String(v)} is above the upper bound${high < 4294967295 ? " " + high : ""}`); return k
}
const limits = (d: any, who: string, high: number) => {
  const { initial, minimum, maximum } = d; const first = initial !== U ? initial : minimum
  if (first === U) throw new TypeError(`${who}: Property 'initial' is required`)
  const min = limit(first, who, "Property 'initial'", 0, high); return [min, maximum === U ? -1 : limit(maximum, who, "Property 'maximum'", min, high === 65536 ? high : 4294967295)]
}
const needNew = (target: any, name: string) => { if (target === U) throw new TypeError(`WebAssembly.${name}(): WebAssembly.${name} must be invoked with 'new'`) }
// Constructors that say themselves what is wrong when called without `new`.
const wasmClass = (name: string, make: (self: any, ...args: any[]) => any) => {
  const C: any = { [name]: function (this: any, a: any, b: any) { needNew(new.target, name); at.set(this, make(this, a, b)) } }[name]
  Object.defineProperty(C, "length", { value: 1, configurable: true }); Object.defineProperty(C, "prototype", { writable: false }); tag(C.prototype, "WebAssembly." + name); return WA[name] = C
}
const enumerable = (o: any, list: any) => { for (const k of Object.keys(list)) { const d: any = Object.getOwnPropertyDescriptor(list, k); d.enumerable = true; Object.defineProperty(o, k, d) } }
wasmClass("Module", (_, bytes, options) => compiled(bytesFrom(bytes, "WebAssembly.Module()"), "WebAssembly.Module()", options))
wasmClass("Instance", (_, m, given) => { const who = "WebAssembly.Instance()"; if (m === null || typeof m !== "object" || at.get(m)?.kind !== "Module") throw new TypeError(`${who}: Argument 0 must be a WebAssembly.Module`); return instantiated(at.get(m), given, who) })
wasmClass("Table", (o, d, init) => {
  const who = "WebAssembly.Table()", type = REFS[String(descriptor(d, who, "table").element)]; if (type === U) throw new TypeError(`${who}: Descriptor property 'element' must be a WebAssembly reference type`)
  const [min, most] = limits(d, who, 10000000); if (type === 0x70 && init !== U && init !== null && typeof at.get(init) !== "number") throw new TypeError(`${who}: Argument 2 must be undefined or a value of type compatible with the type of the new table.`)
  const x = { kind: "Table", id: %%wasmTable(min, most, type, init === U && type === 0x70 ? null : init), type, most }; known.set(x.id, o); return x
})
wasmClass("Memory", (o, d) => {
  const who = "WebAssembly.Memory()", [min, most] = limits(descriptor(d, who, "memory"), who, 65536), shared = !!d.shared
  if (shared && most < 0) throw new TypeError(`${who}: If shared is true, maximum property should be defined.`); const id = %%wasmMemory(min, most, shared); if (!id) throw new RangeError(`${who}: could not allocate memory`); known.set(id, o); return { kind: "Memory", id, most }
})
wasmClass("Global", (o, d, v) => {
  const who = "WebAssembly.Global()"; descriptor(d, who, "global"); const changes = !!d.mutable, type = TYPES_[String(d.value)]; if (type === U) throw new TypeError(`${who}: Descriptor property 'value' must be a WebAssembly type`)
  if (type === 0x7b) throw new TypeError(`${who}: Can't set the value of s128 WebAssembly.Global`); if (type === 0x70 && v !== U && v !== null && typeof at.get(v) !== "number") throw new TypeError(`${who}: The value of funcref globals must be null or an exported function`)
  const x = { kind: "Global", id: %%wasmGlobal(type, v === U ? type === 0x7e ? 0n : type >= 0x7c ? 0 : type === 0x70 ? null : v : v), type, changes }; known.set(x.id, o); return x
})
wasmClass("Tag", (_, d) => { const who = "WebAssembly.Tag()"; if (d === null || typeof d !== "object") throw new TypeError(`${who}: Argument 0 must be a tag type`); const { parameters } = d; if (parameters === null || typeof parameters !== "object" && typeof parameters !== "function") throw new TypeError(`${who}: Argument 0 must be a tag type with 'parameters'`); return { kind: "Tag", id: 0, types: Array.from(parameters, (t: any, i) => { if (TYPES_[t] === U) throw new TypeError(`${who}: Argument 0 parameter type at index #${i} must be a value type`); return t }) } })
WA.JSTag = Object.create(WA.Tag.prototype); at.set(WA.JSTag, { kind: "Tag", id: 0, types: ["externref"] })
wasmClass("Exception", (_, t, values) => { const who = "WebAssembly.Exception()", x = t !== null && typeof t === "object" ? at.get(t) : U; if (x?.kind !== "Tag") throw new TypeError(`${who}: Argument 0 must be a WebAssembly tag`); if (values === null || typeof values !== "object") throw new TypeError(`${who}: Argument 1 must be iterable`); const l = [...values]; if (l.length !== x.types.length) throw new TypeError(`${who}: Number of exception values does not match signature length`); return { kind: "Exception", tag: t, values: l } })
Object.setPrototypeOf(WA.Exception.prototype, Error.prototype)
const rows = (m: any, l: any[], named: (r: any) => any) => l.map(named)
enumerable(WA.Module, {
  imports(m: any) { const x = ofKind(m, "Module", "WebAssembly.Module.imports()", "Argument 0"); return rows(x, x.imports.filter((i: any) => !isGiven(x, i)), ([module, name, kind]) => ({ module, name, kind: KINDS[kind] })) },
  exports(m: any) { const x = ofKind(m, "Module", "WebAssembly.Module.exports()", "Argument 0"); return rows(x, x.exports, ([name, kind]) => ({ name, kind: KINDS[kind] })) },
  customSections(m: any, name: any) { const x = ofKind(m, "Module", "WebAssembly.Module.customSections()", "Argument 0"); if (name === U) throw new TypeError("WebAssembly.Module.customSections(): Argument 1 is required"); name = String(name); return x.customs.filter((c: any) => c[0] === name).map(([, from, n]: any) => %%wasmBytes(x.id, from, n)) },
})
enumerable(WA.Instance.prototype, { get exports() { return ofKind(this, "Instance", "WebAssembly.Instance.exports").exports } })
const place = (x: any, who: string, i: any) => { const n = i === U ? NaN : Number(i); if (n !== n) throw new TypeError(`${who}: Argument 0: value ${String(i)} is not a valid number`); const k = Math.trunc(n), size = %%wasmTableOf(x.id, x.type, 0); if (k < 0 || k > 4294967295) throw new TypeError(`${who}: Argument 0: value ${String(i)} is ${k < 0 ? "below the lower" : "above the upper"} bound`); if (k >= size) throw new RangeError(`${who}: invalid index ${k} into ${x.type === 0x70 ? "funcref" : "externref"} table of size ${size}`); return k }
const entry = (x: any, who: string, given: any[], n: number) => { if (given.length <= n || given[n] === U && x.type === 0x70) return x.type === 0x70 ? null : U; const v = given[n]; if (x.type === 0x70 && v !== null && typeof (typeof v === "function" ? at.get(v) : U) !== "number") throw new TypeError(`${who}: Argument ${n} is invalid for table: function-typed object must be null (if nullable) or a Wasm function object`); return v }
enumerable(WA.Table.prototype, {
  get length() { const x = ofKind(this, "Table", "WebAssembly.Table.length"); return %%wasmTableOf(x.id, x.type, 0) },
  grow(n: any, ...v: any[]) { const who = "WebAssembly.Table.grow()", x = ofKind(this, "Table", who), k = limit(n, who, "Argument 0", 0, 4294967295), r = %%wasmTableOf(x.id, x.type, 3, k, entry(x, who, [n, ...v], 1)); if (r < 0) throw new RangeError(`${who}: failed to grow table by ${k}`); return r },
  set(i: any, ...v: any[]) { const who = "WebAssembly.Table.set()", x = ofKind(this, "Table", who), k = place(x, who, i); %%wasmTableOf(x.id, x.type, 2, k, entry(x, who, [i, ...v], 1)) },
  get(i: any) { const who = "WebAssembly.Table.get()", x = ofKind(this, "Table", who), k = place(x, who, i); return %%wasmTableOf(x.id, x.type, 1, k) },
})
for (const k of ["grow", "set", "get"]) Object.defineProperty(WA.Table.prototype[k], "length", { value: 1, configurable: true })
enumerable(WA.Memory.prototype, {
  grow(n: any) { const who = "WebAssembly.Memory.grow()", x = ofKind(this, "Memory", who), k = limit(n, who, "Argument 0", 0, 4294967295), [had, most] = %%wasmLimits(x.id); if (had + k > most) throw new RangeError(`${who}: Maximum memory size exceeded`); const r = %%wasmGrow(x.id, k); if (r < 0) throw new RangeError(`${who}: Unable to grow instance memory`); return r },
  get buffer() { const x = ofKind(this, "Memory", "WebAssembly.Memory.buffer"), shared = %%wasmLimits(x.id)[2]; const b = %%wasmBuffer(x.id, (shared ? SharedArrayBuffer : ArrayBuffer).prototype); return shared ? Object.freeze(b) : b },
})
const readGlobal = (o: any, who: string) => { const x = ofKind(o, "Global", who); if (x.type === 0x7b) throw new TypeError(`${who}: Can't get the value of s128 WebAssembly.Global`); return %%wasmGlobalOf(x.id, x.type) }
enumerable(WA.Global.prototype, {
  valueOf() { return readGlobal(this, "WebAssembly.Global.valueOf()") },
  get value() { return readGlobal(this, "get WebAssembly.Global.value") },
  set value(v: any) { const who = "set WebAssembly.Global.value", x = ofKind(this, "Global", who); if (!x.changes) throw new TypeError(`${who}: Can't set the value of an immutable global.`); if (x.type === 0x7b) throw new TypeError(`${who}: Can't set the value of s128 WebAssembly.Global`); if (x.type === 0x70 && v !== null && typeof at.get(v) !== "number") throw new TypeError(`${who}: value of an funcref reference must be either null or an exported function`); %%wasmGlobalOf(x.id, x.type, true, v) },
})
enumerable(WA.Exception.prototype, {
  getArg(t: any, i: any) { const x = ofKind(this, "Exception", "WebAssembly.Exception.getArg()"); if (x.tag !== t) throw new TypeError("WebAssembly.Exception.getArg(): First argument does not match the exception tag"); return x.values[limit(i, "WebAssembly.Exception.getArg()", "Index must be convertible to a valid number", 0, x.values.length - 1)] },
  is(t: any) { return ofKind(this, "Exception", "WebAssembly.Exception.is()").tag === t },
})
const soon = (f: (ok: any, bad: any) => void) => new Promise(f), renamed = (e: any, who: string) => e
const instantiateLater = (m: any, given: any, who: string) => wrap(WA.Instance, instantiated(m, given, who))
const streaming = (source: any, who: string) => soon((ok, bad) => {
  const f = %%hiddenHook("wasmStreaming"); if (!f) throw new TypeError(`${who}: Argument 0 must be provided and must be a Response or Response promise`); const parts: any[] = []; let url = ""
  f({ push(b: any) { parts.push(b instanceof Uint8Array ? b.slice() : new Uint8Array(b).slice()) }, finish() { let n = 0; for (const b of parts) n += b.length; const all = new Uint8Array(n); n = 0; for (const b of parts) { all.set(b, n); n += b.length } try { const m = compiled(n ? all : bytesFrom(all, who), who); if (url) %%wasmUrl(m.id, url); ok(wrap(WA.Module, m)) } catch (e) { bad(e) } }, abort: bad, setURL(s: any) { url = String(s) } }, source)
})
const plain = (f: any) => ({ [f.name](a: any, b: any, c: any) { return f(a, b, c) } })[f.name]
const about = (o: any) => { const x = o !== null && typeof o === "object" ? at.get(o) : U; return x?.kind === "Module" ? x : U }
const wasmApi = {
  async compile(bytes: any, options: any) { const who = "WebAssembly.compile()"; const copy = bytesFrom(bytes, who); return wrap(WA.Module, compiled(copy, who, options)) },
  validate(bytes: any, options: any) { const b = bytesFrom0(bytes); if (%%hiddenHook("noWasm")) return false; try { if (b.byteLength === 0) return false; compiled(b, "", options); return true } catch (e) { if (e instanceof wasmErrors[0]) return false; throw e } },
  async instantiate(source: any, given: any, options: any) {
    const who = "WebAssembly.instantiate()", m = about(source); if (m) return instantiateLater(m, given, who)
    if (given !== U && (given === null || typeof given !== "object" && typeof given !== "function")) throw new TypeError(`${who}: Argument 1 must be an object`)
    const module = wrap(WA.Module, compiled(bytesFrom(source, who, "Argument 0 must be a buffer source or a WebAssembly.Module object"), who, options)); return { module, instance: instantiateLater(at.get(module), given, who) }
  },
  compileStreaming(source: any) { return streaming(source, "WebAssembly.compileStreaming()") },
  async instantiateStreaming(source: any, given: any) { const who = "WebAssembly.instantiateStreaming()", module = await streaming(source, who); return { module, instance: instantiateLater(at.get(module as any), given, who) } },
}
const bytesFrom0 = (v: any) => { if (v === null || typeof v !== "object" || !ArrayBuffer.isView(v) && %%bufferSize(v) === U) throw new TypeError("WebAssembly.validate(): Argument 0 must be a buffer source"); return v }
if (%%hub()) {
  const W: any = {}
  enumerable(W, { compile: plain(wasmApi.compile), validate: wasmApi.validate, instantiate: plain(wasmApi.instantiate) }); for (const k of ["Module", "Instance", "Table", "Memory", "Global", "Tag"]) hidden(W, k, WA[k])
  Object.defineProperty(W, "JSTag", { value: WA.JSTag, writable: false, enumerable: false, configurable: true }); hidden(W, "Exception", WA.Exception); for (const C of wasmErrors) hidden(W, C.name, C); enumerable(W, { compileStreaming: wasmApi.compileStreaming, instantiateStreaming: plain(wasmApi.instantiateStreaming) })
  for (const k of ["compile", "validate", "instantiate", "compileStreaming", "instantiateStreaming"]) Object.defineProperty(W[k], "length", { value: 1, configurable: true })
  tag(W, "WebAssembly"); hidden(global, "WebAssembly", W)
}
// For sending modules and shared memories elsewhere.
%%wasmParcel = (o: any) => { const x = o !== null && typeof o === "object" ? at.get(o) : U; return x }
%%wasmUnparcel = (kind: string, d: any) => kind === "Module" ? wrap(WA.Module, compiled(d, "WebAssembly.Module()")) : known.get(d.id) ?? (() => { const o = wrap(WA.Memory, { kind, id: d.id, most: d.most }); known.set(d.id, o); return o })()
}
