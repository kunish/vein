// Properties whose names are symbols, read, written and defined where the names and the layouts change
const A = Symbol("a"), B = Symbol("b"), C = Symbol.for("c"), keys: any[] = [A, B, C, "s", 3, "3"]
const out: any[] = []
const read = (o: any, k: any) => o[k]
const write = (o: any, k: any, v: any) => { o[k] = v; return o }
const made = (k: any, v: any, l: any) => ({ x: 1, [k]: v, y: 2, [l]: v + 1 })
class Up { get [A]() { return "got" } set [B](v: any) { (this as any).was = v } [C]() { return 7 } }
class Down extends Up { [A2: symbol]: any; n = 0 }
const shapes = [() => ({}), () => ({ q: 1 }), () => new Down(), () => [1, 2, 3, 4], () => Object.freeze({ [A]: 1 }), () => Object.create({ [A]: 5, [B]: 6 }),
  () => new Proxy({ [A]: 9 }, { get: (t: any, k) => k === A ? "proxied" : t[k] }), () => function f() {}, () => new Map([[1, 2]]), () => new Uint8Array(5), () => Object.create(null),
  () => Object.preventExtensions({ [B]: 2 }), () => { const o: any = {}; for (let i = 0; i < 80; i++) o["k" + i] = i; delete o.k3; return o }]
let sum = 0
for (let round = 0; round < 3000; round++) {
  const o: any = shapes[round < 1500 ? round % 2 : round % shapes.length](), k = keys[round < 1500 ? round % 3 : round % 5], j = keys[(round * 7) % 6]
  const line: any[] = []
  for (const step of [() => read(o, k), () => { write(o, k, round) }, () => read(o, k), () => { write(o, j, "j") }, () => read(o, j), () => { delete o[k] }, () => read(o, k)]) {
    try { const v = step(); line.push(typeof v === "function" ? "fn" : v) } catch (e: any) { line.push(e.constructor.name) }
  }
  const m: any = made(k, round, j)
  line.push(Reflect.ownKeys(m).map(String).join(), m[k], m[j])
  if (round > 2900 || round % 500 < 2) out.push(line.map(String).join(" "))
  sum += line.length + (typeof m[k] === "number" ? m[k] : 0)
}
console.log(out.join("\n"), sum)
// a setter that appears on the prototype later, and an accessor in place of a value
const base: any = {}, kids = Array.from({ length: 200 }, () => Object.create(base)); let seen = 0
for (let i = 0; i < 200; i++) { if (i === 120) Object.defineProperty(base, A, { set(v) { seen += v }, get() { return -1 }, configurable: true }); write(kids[i], A, i) }
console.log(seen, read(kids[5], A), read(kids[150], A), Object.getOwnPropertySymbols(kids[150]).length)
const box: any = { [A]: 1 }; let t = 0
for (let i = 0; i < 500; i++) { if (i === 400) Object.defineProperty(box, A, { get: () => 100 }); t += read(box, A) }
console.log(t)
// keys that are turned into names once
let calls = 0; const odd = { toString() { calls++; return "odd" } }
for (let i = 0; i < 300; i++) { const o: any = { [odd as any]: i }; if (o.odd !== i) console.log("wrong", i); o[odd as any] += 1 }
console.log(calls)
// lists of names that loops share
const pair = () => ({ p: 1, q: 2 } as any); let text = ""
for (let i = 0; i < 300; i++) { const a = pair(); for (const k in a) { if (k === "p") delete a.q; else text += "!"; for (const l in a) if (i < 2) text += k + l + " " } }
function* names() { for (const k in pair()) yield k }
const g = names(), h = names(); g.next(); text += h.next().value + g.next().value + h.next().value + g.next().done
console.log(text)
export {}
