import { equal as same, inspect } from "node:util"
export class AssertionError extends Error {
  generatedMessage; code = "ERR_ASSERTION"; actual; expected; operator
  constructor(o: any) { super(o.message ?? `${inspect(o.actual)} ${o.operator} ${inspect(o.expected)}`); this.generatedMessage = !o.message; this.actual = o.actual; this.expected = o.expected; this.operator = o.operator; Object.defineProperty(this, "name", { value: "AssertionError", configurable: true, writable: true, enumerable: false }); Object.defineProperty(this, "stack", { value: String(this.stack).replace(/^Error/, "AssertionError [ERR_ASSERTION]"), configurable: true, writable: true, enumerable: false }) }
}
const lines = (v: any) => inspect(v, { depth: 1000, maxArrayLength: Infinity, breakLength: 1, compact: false, sorted: true }).split("\n")
/// A line diff by longest common subsequence.
const diff = (a: any, b: any) => { const x = lines(a), y = lines(b), t = Array.from({ length: x.length + 1 }, () => new Array(y.length + 1).fill(0)); for (let i = x.length - 1; i >= 0; i--) for (let k = y.length - 1; k >= 0; k--) t[i][k] = x[i] === y[k] ? t[i + 1][k + 1] + 1 : Math.max(t[i + 1][k], t[i][k + 1]); const out = []; let i = 0, k = 0; while (i < x.length || k < y.length) { if (i < x.length && k < y.length && x[i] === y[k]) { out.push("  " + x[i++]); k++ } else if (i < x.length && (k >= y.length || t[i + 1][k] >= t[i][k + 1])) out.push("+ " + x[i++]); else out.push("- " + y[k++]) } return out.join("\n") }
const fail_ = (actual: any, expected: any, message: any, operator: string, text: string) => { if (message instanceof Error) throw message; const e = new AssertionError({ message: message ?? text, actual, expected, operator }); e.generatedMessage = message === undefined; throw e }
const brief = (a: any, b: any, head: string) => { const x = inspect(a), y = inspect(b); return (typeof a !== "object" || a === null) && (typeof b !== "object" || b === null) && !x.includes("\n") && !y.includes("\n") && x.length + y.length < 60 ? `${head}\n\n${x} !== ${y}\n` : `${head}\n+ actual - expected\n\n${diff(a, b)}\n` }
export const ok = (v?: any, m?: any) => { if (!v) fail_(v, true, m, "==", "The expression evaluated to a falsy value") }
export const equal = (a: any, b: any, m?: any) => { if (!(a == b || (a !== a && b !== b))) fail_(a, b, m, "==", `${inspect(a)} == ${inspect(b)}`) }
export const notEqual = (a: any, b: any, m?: any) => { if (a == b || (a !== a && b !== b)) fail_(a, b, m, "!=", `${inspect(a)} != ${inspect(b)}`) }
export const strictEqual = (a: any, b: any, m?: any) => { if (!Object.is(a, b)) fail_(a, b, m, "strictEqual", brief(a, b, "Expected values to be strictly equal:")) }
export const notStrictEqual = (a: any, b: any, m?: any) => { if (Object.is(a, b)) fail_(a, b, m, "notStrictEqual", `Expected "actual" to be strictly unequal to: ${inspect(b)}`) }
export const deepEqual = (a: any, b: any, m?: any) => { if (!same(a, b, false)) fail_(a, b, m, "deepEqual", `Expected values to be loosely deep-equal:\n\n${inspect(a)}\n\nshould loosely deep-equal\n\n${inspect(b)}`) }
export const deepStrictEqual = (a: any, b: any, m?: any) => { if (!same(a, b, true)) fail_(a, b, m, "deepStrictEqual", brief(a, b, "Expected values to be strictly deep-equal:")) }
export const notDeepStrictEqual = (a: any, b: any, m?: any) => { if (same(a, b, true)) fail_(a, b, m, "notDeepStrictEqual", `Expected "actual" not to be strictly deep-equal to: ${inspect(b)}`) }
export const notDeepEqual = (a: any, b: any, m?: any) => { if (same(a, b, false)) fail_(a, b, m, "notDeepEqual", `Expected "actual" not to be loosely deep-equal to: ${inspect(b)}`) }
export const fail = (m: any = "Failed") => { if (m instanceof Error) throw m; const e = new AssertionError({ message: m, operator: "fail" }); throw e }
export const match = (s: any, r: RegExp, m?: any) => { if (typeof s !== "string" || !r.test(s)) fail_(s, r, m, "match", `The input did not match the regular expression ${inspect(r)}. Input:\n\n${inspect(s)}\n`) }
export const doesNotMatch = (s: any, r: RegExp, m?: any) => { if (typeof s === "string" && r.test(s)) fail_(s, r, m, "doesNotMatch", `The input was expected to not match the regular expression ${inspect(r)}. Input:\n\n${inspect(s)}\n`) }
export const ifError = (v: any) => { if (v !== null && v !== undefined) fail_(v, null, undefined, "ifError", `ifError got unwanted exception: ${v?.message ?? inspect(v)}`) }
const fits = (e: any, want: any, m: any, op: string) => {
  if (want === undefined || typeof want === "string") return
  if (want instanceof RegExp) { if (!want.test(String(e))) fail_(e, want, m, op, `The input did not match the regular expression ${inspect(want)}. Input:\n\n${inspect(String(e))}\n`); return }
  if (typeof want === "function") { if (want.prototype !== undefined && e instanceof want) return; if (Error.isPrototypeOf(want) || want === Error) { if (e instanceof Error || true) fail_(e, want, m, op, `The error is expected to be an instance of "${want.name}". Received "${e?.constructor?.name}"\n\nError message:\n\n${e?.message}`) } if (want.call({}, e) !== true) fail_(e, want, m, op, `The ${want.name ? `"${want.name}" ` : ""}validation function is expected to return "true". Received ${inspect(want.call({}, e))}`); return }
  for (const k of want instanceof Error ? ["name", "message", ...Object.keys(want)] : Object.keys(want)) if (!(typeof e?.[k] === "string" && want[k] instanceof RegExp && want[k].test(e[k])) && !(k in Object(e) && same(e[k], want[k], true))) fail_(e, want, m, op, brief(e?.[k], want[k], "Expected values to be strictly deep-equal:"))
}
const missing = (want: any, m: any, op: string, what: string) => { const text = typeof want === "string" ? want : m; fail_(undefined, want, undefined, op, `Missing expected ${what}${typeof want === "function" && want.name ? ` (${want.name})` : ""}${text ? `: ${text}` : "."}`) }
export const throws = (f: any, want?: any, m?: any) => { try { f() } catch (e) { fits(e, want, m, "throws"); return } missing(want, m, "throws", "exception") }
export const doesNotThrow = (f: any, m?: any) => { try { f() } catch (e: any) { fail_(e, undefined, typeof m === "string" ? `Got unwanted exception: ${m}\nActual message: "${e?.message}"` : undefined, "doesNotThrow", `Got unwanted exception.\nActual message: "${e?.message}"`) } }
export const rejects = async (f: any, want?: any, m?: any) => { try { await (typeof f === "function" ? f() : f) } catch (e) { fits(e, want, m, "rejects"); return } missing(want, m, "rejects", "rejection") }
export const doesNotReject = async (f: any) => { try { await (typeof f === "function" ? f() : f) } catch (e: any) { fail_(e, undefined, undefined, "doesNotReject", `Got unwanted rejection.\nActual message: "${e?.message}"`) } }
const assert: any = Object.assign((v?: any, m?: any) => ok(v, m), { AssertionError, ok, equal, notEqual, strictEqual, notStrictEqual, deepEqual, deepStrictEqual, notDeepEqual, notDeepStrictEqual, fail, match, doesNotMatch, ifError, throws, doesNotThrow, rejects, doesNotReject })
export const strict: any = Object.assign((v?: any, m?: any) => ok(v, m), assert, { equal: strictEqual, notEqual: notStrictEqual, deepEqual: deepStrictEqual, notDeepEqual: notDeepStrictEqual })
strict.strict = strict; assert.strict = strict
export default assert
