// Built-in functions that the best code does itself: each in a loop that is hot, with everything that can be given to it, and with
// things of another kind once the loop is compiled.
const nums = [0, -0, 1, -1, 0.5, -0.5, 1e10, 2 ** 31, 2 ** 31 - 1, 2 ** 32, 2 ** 53, 2 ** 53 - 1, -(2 ** 53), -(2 ** 53 - 1), 2 ** 63, -(2 ** 63), 1e300, NaN, Infinity, -Infinity, 4503599627370495.5, 255, 256, 65]
const odd: any[] = ["1", null, undefined, true, {}, [], "abc", [1], new Proxy([], {}), new Proxy({}, {}), Object.freeze([1]), new Array(5), new Uint8Array(2), (function () { return arguments })()]
const texts = ["abc", "", "straße", "日本語", "a\u{1F600}b", "x".repeat(300)]
const F: Record<string, (x: any) => any> = {
  clz: x => Math.clz32(x), clzi: x => Math.clz32(x | 0), whole: x => Number.isInteger(x), safe: x => Number.isSafeInteger(x), fin: x => Number.isFinite(x), nan: x => Number.isNaN(x),
  list: x => Array.isArray(x), from: x => String.fromCharCode(x), branch: x => Number.isInteger(x) ? 1 : 2, not: x => !Number.isNaN(x), both: x => Number.isInteger(x) && Number.isSafeInteger(x), count: x => +Number.isInteger(x) + 1,
}
const G: Record<string, (s: any, i: any) => any> = { at: (s, i) => s.charAt(i), cp: (s, i) => s.codePointAt(i), cc: (s, i) => s.charCodeAt(i), plus: (s, i) => s.charAt(i) + "!" }
const tell = (x: any) => Object.is(x, -0) ? "-0" : typeof x === "string" ? JSON.stringify(x) : String(x)
const safe = (f: () => any) => { try { return tell(f()) } catch (e: any) { return e.name } }
for (const [name, f] of Object.entries(F)) {
  // Its own loop for each.
  const run = new Function("f", "list", "n", "let r; for (let i = 0; i < n; i++) r = f(list[i % list.length]); return r") as any
  run(f, [1, 2, 3, 65, 1000], 60000); run(f, [0.5, 2, 1e10, 77], 60000); if (name === "list") run(f, [[], {}, [1], run], 60000)
  const say: string[] = []
  for (const list of [nums, odd]) for (const x of list) say.push(safe(() => run(f, [x], 1)))
  for (const x of [3, 2.5, NaN, "7", []]) say.push(safe(() => run(f, [x], 30000)))
  console.log(name, say.join(" "))
}
for (const [name, g] of Object.entries(G)) {
  const run = new Function("g", "s", "a", "n", "let r; for (let i = 0; i < n; i++) r = g(s, a + i % 3); return r") as any
  run(g, "hello world", 0, 60000)
  const say: string[] = []
  for (const s of texts) for (const i of [0, 1, 2, 5, 299, 300, -1, NaN, 1.5]) say.push(safe(() => run(g, s, i, 1)))
  say.push(safe(() => run(g, "ab" + String(say.length), 0, 30000)), safe(() => run(g, 5, 0, 1)), safe(() => run(g, null, 0, 1)))
  console.log(name, say.join(" "))
}
let sum = 0; for (let i = 0; i < 300000; i++) { const a = i & 1 ? [i] : i & 2 ? { i } : null; if (a && Array.isArray(a)) sum += Math.clz32(a[0]); if (Number.isInteger(i / 2)) sum++; if (Number.isNaN(i % 7 ? i : NaN)) sum += 3; sum += "abcdef".codePointAt(i % 6)! + String.fromCharCode(65 + i % 26).length } console.log(sum)
