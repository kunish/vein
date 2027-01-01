const inspect: any = %%inspectFn
const kind = (v: any) => %%kind(v)
export { inspect }
export const format = (...a: any[]) => %%format(...a)
export const promisify: any = (f: any) => { if (typeof f !== "function") throw %%coded(new TypeError(`The "original" argument must be of type function. Received ${%%inspect(f)}`), "ERR_INVALID_ARG_TYPE"); if (f[promisify.custom]) return f[promisify.custom]; const g = function (this: any, ...a: any[]) { return new Promise((yes, no) => { f.call(this, ...a, (e: any, v: any) => e ? no(e) : yes(v)) }) }; Object.setPrototypeOf(g, Object.getPrototypeOf(f)); return Object.defineProperties(g, Object.getOwnPropertyDescriptors(f)) }
promisify.custom = Symbol.for("nodejs.util.promisify.custom")
export const callbackify = (f: any) => (...a: any[]) => { const done = a.pop(); f(...a).then((v: any) => process.nextTick(done, null, v), (e: any) => process.nextTick(done, e)) }
export const inherits = (C: any, S: any) => { Object.defineProperty(C, "super_", { value: S, writable: true, configurable: true }); Object.setPrototypeOf(C.prototype, S.prototype) }
export const deprecate = (f: any, msg: string) => { let told = false; return function (this: any, ...a: any[]) { if (!told) { told = true; process.emitWarning({ name: "DeprecationWarning", message: msg }) } return f.apply(this, a) } }
export const stripVTControlCharacters = (s: string) => s.replace(/\x1b\[[0-9;]*[A-Za-z]/g, "")
export const styleText = (f: any, s: string) => { const c: any = { bold: [1, 22], dim: [2, 22], italic: [3, 23], underline: [4, 24], red: [31, 39], green: [32, 39], yellow: [33, 39], blue: [34, 39], magenta: [35, 39], cyan: [36, 39], white: [37, 39], gray: [90, 39], black: [30, 39], inverse: [7, 27] }; for (const k of [f].flat().reverse()) s = `\x1b[${c[k][0]}m${s}\x1b[${c[k][1]}m`; return s }
export const types = {
  isPromise: (v: any) => kind(v) === "Promise", isRegExp: (v: any) => kind(v) === "RegExp", isDate: (v: any) => kind(v) === "Date", isMap: (v: any) => kind(v) === "Map", isSet: (v: any) => kind(v) === "Set", isNativeError: (v: any) => kind(v) === "Error", isWeakMap: (v: any) => kind(v) === "WeakMap", isWeakSet: (v: any) => kind(v) === "WeakSet", isProxy: (v: any) => kind(v) === "Proxy", isArrayBuffer: (v: any) => kind(v) === "ArrayBuffer", isAnyArrayBuffer: (v: any) => kind(v) === "ArrayBuffer", isTypedArray: (v: any) => kind(v) === "Typed", isUint8Array: (v: any) => kind(v) === "Typed" && %%typedInfo(v)[0] === 1, isBoxedPrimitive: (v: any) => kind(v) === "Boxed", isGeneratorObject: (v: any) => kind(v) === "Generator", isAsyncFunction: (v: any) => typeof v === "function" && %%funInfo(v)[1], isGeneratorFunction: (v: any) => typeof v === "function" && %%funInfo(v)[2], isModuleNamespaceObject: (v: any) => kind(v) === "Module", isArgumentsObject: (v: any) => kind(v) === "Arguments",
}
const same = (a: any, b: any, strict: boolean) => strict ? Object.is(a, b) : a == b || (a !== a && b !== b)
const enumerable = (o: any) => [...Object.keys(o), ...Object.getOwnPropertySymbols(o).filter((s) => Object.prototype.propertyIsEnumerable.call(o, s))]
/// Structural equality, as assert.deepEqual and deepStrictEqual have it.
export const equal = (a: any, b: any, strict: boolean, seen: [any, any][] = []): boolean => {
  if (a === b) return a !== 0 || !strict || Object.is(a, b)
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return (typeof a !== "object" && typeof b !== "object" && typeof a !== "function" && typeof b !== "function" || a === null || b === null) && same(a, b, strict)
  if (strict && Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false
  const k = kind(a)
  if (k !== kind(b)) return false
  if (seen.some(([x, y]) => x === a && y === b)) return true
  seen = [...seen, [a, b]]
  if (k === "Array" && a.length !== b.length) return false
  if (k === "Date" && !Object.is(a.getTime(), b.getTime())) return false
  if (k === "RegExp" && (a.source !== b.source || a.flags !== b.flags || a.lastIndex !== b.lastIndex)) return false
  if (k === "Boxed" && !Object.is(a.valueOf(), b.valueOf())) return false
  if (k === "Error" && (a.message !== b.message || a.name !== b.name)) return false
  if (k === "Error" && !equal(a.cause, b.cause, strict, seen)) return false
  if (k === "Typed") { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (!same(a[i], b[i], strict)) return false; return true }
  if (k === "ArrayBuffer") return equal(new Uint8Array(a), new Uint8Array(b), strict, seen)
  if (k === "Set") { if (a.size !== b.size) return false; const rest = new Set(b); for (const x of a) { if (rest.delete(x)) continue; let hit = false; for (const y of rest) if (equal(x, y, strict, seen)) { rest.delete(y); hit = true; break } if (!hit) return false } }
  if (k === "Map") { if (a.size !== b.size) return false; const rest = new Map(b); for (const [x, v] of a) { if (rest.has(x) && equal(v, rest.get(x), strict, seen)) { rest.delete(x); continue } let hit = false; for (const [y, w] of rest) if (equal(x, y, strict, seen) && equal(v, w, strict, seen)) { rest.delete(y); hit = true; break } if (!hit) return false } }
  if (["Promise", "WeakMap", "WeakSet"].includes(k)) return false
  const ka = strict ? enumerable(a) : Object.keys(a), kb = strict ? enumerable(b) : Object.keys(b)
  return ka.length === kb.length && ka.every((x) => Object.hasOwn(b, x)) && ka.every((x) => equal(a[x], b[x], strict, seen))
}
export const isDeepStrictEqual = (a: any, b: any) => equal(a, b, true)
export const isArray = Array.isArray, TextEncoder = globalThis.TextEncoder, TextDecoder = globalThis.TextDecoder
export const parseArgs = (c: any = {}) => {
  const args = c.args ?? process.argv.slice(2), opts = c.options ?? {}, values: any = Object.create(null), positionals: string[] = [], strict = c.strict ?? true
  const set = (name: string, v: any) => { if (opts[name]?.multiple) (values[name] ??= []).push(v); else values[name] = v }
  const bad = (msg: string, code: string) => %%coded(new TypeError(msg), code)
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === "--") { positionals.push(...args.slice(i + 1)); break }
    if (a.startsWith("--")) {
      let k = a.slice(2), v: any; const e = k.indexOf("="); if (e >= 0) { v = k.slice(e + 1); k = k.slice(0, e) }
      if (!(k in opts) && c.allowNegative && k.startsWith("no-") && opts[k.slice(3)]?.type === "boolean") { set(k.slice(3), false); continue }
      if (!(k in opts) && strict) throw bad(`Unknown option '--${k}'`, "ERR_PARSE_ARGS_UNKNOWN_OPTION")
      if (opts[k]?.type === "string") { if (v === undefined) v = args[++i]; if (v === undefined) throw bad(`Option '--${k} <value>' argument missing`, "ERR_PARSE_ARGS_INVALID_OPTION_VALUE"); set(k, v) } else set(k, v ?? true)
    } else if (a.startsWith("-") && a.length > 1) {
      for (let j = 1; j < a.length; j++) { const k = Object.keys(opts).find((x) => opts[x].short === a[j]); if (!k) { if (strict) throw bad(`Unknown option '-${a[j]}'`, "ERR_PARSE_ARGS_UNKNOWN_OPTION"); set(a[j], true); continue } if (opts[k].type === "string") { set(k, j + 1 < a.length ? a.slice(j + 1) : args[++i]); break } set(k, true) }
    } else { if (strict && !c.allowPositionals) throw bad(`Unexpected argument '${a}'. This command does not take positional arguments`, "ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL"); positionals.push(a) }
  }
  for (const k of Object.keys(opts)) if (opts[k].default !== undefined && !(k in values)) values[k] = opts[k].default
  return { values, positionals }
}
export default { inspect, format, promisify, callbackify, inherits, deprecate, stripVTControlCharacters, styleText, types, isDeepStrictEqual, isArray, TextEncoder, TextDecoder, parseArgs }
