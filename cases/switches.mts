// Values compared with one constant after the other: numbers, texts, and those that turn out to be something else.
const sum = (n: number, f: (k: number) => any): string => { const seen: Record<string, number> = {}; for (let k = 0; k < n; k++) { const r = String(f(k)); seen[r] = (seen[r] ?? 0) + 1 } return JSON.stringify(seen) }
const num = (x: any): any => { switch (x) { case 0: return "zero"; case 1: return "one"; case 2.5: return "half"; case -3: return "minus"; case Infinity: return "inf"; case NaN: return "never"; case 1e300: return "big"; default: return "other" } }
const ns = [0, -0, 1, 2.5, -3, Infinity, -Infinity, NaN, 1e300, 7, 0.1]
console.log(sum(22000, (k) => num(ns[k % ns.length])))
const odd: any[] = [0, "0", 1, "1", null, undefined, true, 1n, {}, 2.5, [0], NaN, -0]
console.log(sum(26000, (k) => num(k < 13000 ? ns[k % ns.length] : odd[k % odd.length])))
const half = ["a", "b", "ab", "abc", "", "constructor", "a longer name of something", "z", "é", "日本"]
const made = (s: string): string => { let r = ""; for (const c of s) r += c; return r }
const text = (x: any): any => { switch (x) { case "a": return 1; case "ab": return 2; case "": return 3; case "a longer name of something": return 4; case "constructor": return 5; case "é": return 6; case "日本": return 7; case "a" + "bc": return 8; default: return 9 } }
console.log(sum(20000, (k) => text(half[k % half.length])))
console.log(sum(20000, (k) => text(made(half[k % half.length]))))
console.log(sum(20000, (k) => text(half[k % half.length].slice(0, 1 + (k & 1)))))
const any: any[] = [...half, 1, null, undefined, {}, ["a"], new String("a"), Symbol.iterator]
console.log(sum(34000, (k) => text(k < 9000 ? half[k % half.length] : any[k % any.length])))
// As values, turned round, and negated.
const flags = (x: any): number => (x === "a" ? 1 : 0) | (("b" === x) as any) << 1 | (x !== "ab" ? 4 : 0) | ((x === 1) as any) << 3 | (x !== 0 ? 16 : 0) | ((0 === x) as any) << 5
console.log(sum(20000, (k) => flags(any[k % any.length])), sum(20000, (k) => flags(ns[k % ns.length])))
let st = "a", n = 0
for (let i = 0; i < 50000; i++) { switch (st) { case "a": st = "b"; break; case "b": st = i % 3 ? "c" : "a"; break; case "c": st = i % 5 ? "a" : "long one"; n++; break; case "long one": st = "a"; n += 2 } }
console.log(st, n)
const kinds = (x: any): string => { switch (typeof x) { case "string": return "s"; case "number": return "n"; case "object": return x === null ? "0" : "o"; case "undefined": return "u"; case "symbol": return "y"; case "bigint": return "i"; case "boolean": return "b"; default: return "f" } }
console.log(sum(30000, (k) => kinds([...any, ...odd, () => 1][k % 30])))
const t = { kind: 3 as any }
let hits = 0
for (let i = 0; i < 30000; i++) { if (i === 15000) t.kind = "3"; if (i === 20000) t.kind = undefined; if (t.kind === 3 || t.kind === 4 || t.kind === 5) hits++; else if (t.kind === "3") hits += 2 }
console.log(hits)
