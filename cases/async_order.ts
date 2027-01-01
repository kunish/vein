// In which order things happen that wait for each other, whatever way the engine takes: machine code, or straight on when nothing else is waiting.
const log: string[] = []
const say = (x: any) => { log.push(String(x)) }
const flush = (name: string) => { console.log(name + ": " + log.join(" ")); log.length = 0 }
const ticks = async (n: number) => { for (let i = 0; i < n; i++) { await null; say(i) } }
const turn = () => new Promise<void>((r) => setImmediate(r))
const hot = <T>(f: () => T): T => { let r!: T; for (let i = 0; i < 400; i++) r = f(); return r }

const plain = async (x: any) => x
const waits = async (x: any) => { await null; return x }
const fails = async (x: any) => { throw x }
const later = async (x: any) => { await null; throw x }

// Values that live across an `await`: loop variables, temporaries, doubles, strings.
{
  const l: number[] = []; let t = ""
  const f = async (k: number) => { let d = 0.5; for (let i = 0; i < k; i++) { l.push(i); d += await plain(i) * 1.5; t += await waits(String.fromCharCode(97 + i % 26)); if (l[l.length - 1] !== i) throw new Error("lost") } return d }
  console.log(await f(500), l.length, l[499], t.length, t.slice(-5))
  const g = async (k: number) => { let n = 0; for (let i = 0; i < k; i++) n = (i, n + (await i) + (i & 1 ? await Promise.resolve(1) : await waits(2))); return n }
  console.log(await g(1000))
}

// The same with others writing where the temporaries were while it waits.
{
  const lines = async (f: (say: (v: any) => void) => Promise<void>, from: number) => { const l: any[] = []; const run = f((v) => l.push(v)); for (let i = from; i < from + 16; i++) { l.push(i); await null } await run; return l }
  let first: any, lost = 0, odd = 0
  for (let k = 0; k < 300; k++) {
    const r = (await lines(async (out) => { async function* g() { yield* [1, plain(2)] as any; out("d") } for await (const x of g()) out("v" + x); out("end") }, 0)).join(" "); first ??= r; if (r !== first) odd++
    let j = 100; for (const v of await lines(async () => { async function* g() { yield* [1, 2] } for await (const x of g()); }, 100)) if (v !== j++) { lost++; break }
  }
  console.log(first, odd, lost)
}

// Each kind of thing to wait for, next to somebody who counts.
class Sub<T> extends Promise<T> {}
const own: any = Promise.resolve("own"); own.extra = 1
const kinds: [string, () => any][] = [
  ["number", () => 1], ["undefined", () => undefined], ["object", () => ({})], ["done", () => Promise.resolve("p")], ["pending", () => new Promise((r) => queueMicrotask(() => r("q")))],
  ["plain async", () => plain("a")], ["waiting async", () => waits("w")], ["promise in async", () => plain(Promise.resolve("in"))], ["thenable", () => ({ then(f: any) { say("then"); f("t") } })],
  ["subclass", () => Sub.resolve("s")], ["with property", () => own], ["function", () => () => 1],
]
for (const [name, make] of kinds) {
  const f = async () => { const v = await make(); say(typeof v === "object" ? "obj" : typeof v === "function" ? "fun" : v); await null; say("end") }
  f(); ticks(6); await turn(); flush(name)
}
for (const [name, make] of [["rejected", () => Promise.reject("r")], ["fails", () => fails("f")], ["fails later", () => later("l")], ["bad thenable", () => ({ then() { throw "b" } })], ["bad getter", () => ({ get then() { throw "g" } })]] as [string, () => any][]) {
  const f = async () => { try { await make(); say("no") } catch (e) { say("caught " + e) } finally { await null; say("finally") } return "done" }
  f().then(say); ticks(6); await turn(); flush(name)
}

// Several at once, and the queue seen from within.
{
  const run = async (name: string, k: number) => { for (let i = 0; i < k; i++) { say(name + i); await (i % 2 ? null : plain(i)) } say(name + "!") }
  run("a", 4); run("b", 3); queueMicrotask(() => { say("m"); run("c", 2) }); process.nextTick(() => say("tick")); await turn(); flush("three")
  const deep = async (n: number): Promise<number> => n === 0 ? 0 : 1 + await deep(n - 1)
  console.log(await deep(200))
}

// Async generators: who asks waits in line.
{
  async function* gen(k: number) { try { for (let i = 0; i < k; i++) { const got = yield i; if (got !== undefined) say("got " + got) } return "ret" } finally { say("fin") } }
  const all = async () => { for await (const x of gen(3)) say("v" + x); say("after") }
  all(); ticks(12); await turn(); flush("for await")
  const g = gen(2); for (const p of [g.next(), g.next("x"), g.next("y"), g.next("z")]) p.then((r) => say(JSON.stringify(r))); ticks(10); await turn(); flush("in line")
  const h = gen(5); h.next().then((r) => say(r.value)); h.return("early").then((r) => say(JSON.stringify(r))); h.next().then((r) => say(JSON.stringify(r))); ticks(8); await turn(); flush("return")
  const j = gen(5); j.throw(new Error("before")).catch((e) => say(e.message)); j.next().then((r) => say(JSON.stringify(r))); j.return(Promise.reject("bad")).catch((e) => say(e)); await turn(); flush("throw")
  const broken = async () => { for await (const x of gen(9)) { say(x); if (x === 1) break } say("out") }
  broken(); ticks(10); await turn(); flush("break")
  async function* outer() { const r = yield* gen(2); say(r); yield* [7, Promise.resolve(8)] as any; yield Promise.resolve("p") }
  (async () => { for await (const x of outer()) say(x) })(); ticks(16); await turn(); flush("yield*")
  async function* rejects() { yield 1; yield Promise.reject("no"); yield 3 }
  (async () => { try { for await (const x of rejects()) say(x) } catch (e) { say("caught " + e) } })(); await turn(); flush("yield rejected")
  const next = (async function* () {}).constructor.prototype.prototype.next; await next.call({}, 1).catch((e: any) => console.log(e.constructor.name)); console.log(next.name, next.length)
  const many = async (k: number) => { let n = 0; for await (const x of gen(k)) n += x; return n }
  log.length = 0; console.log(await many(2000)); log.length = 0
}

// Promises with properties, before and after they are settled; other prototypes.
{
  const make = (i: number) => { let go!: (v: any) => void; const p: any = new Promise((r) => { go = r }); if (i & 1) p.x = i; p.then((v: any) => { if (v !== i) say("bad") }); if (i & 2) p.y = "y" + i; go(i); if (i & 4) p.z = [i]; return p }
  let ok = 0; for (let i = 0; i < 800; i++) { const p = make(i); if (await p === i && p.x === (i & 1 ? i : undefined) && p.y === (i & 2 ? "y" + i : undefined) && (i & 4 ? p.z[0] === i : p.z === undefined) && Object.keys(p).length === (i & 1) + (i >> 1 & 1) + (i >> 2 & 1)) ok++ }
  console.log(ok); flush("props")
  const p: any = Promise.resolve(5); Object.setPrototypeOf(p, null); const q = (async () => await p)(); console.log(typeof await q)
  const r: any = new Promise((f) => f(6)); r.constructor = 1; r.then = (f: any) => { say("own then"); f("mine") }; console.log(await (async () => await r)()); flush("own then")
}
{
  const then = Promise.prototype.then, f = async (n: number) => { let s = 0; for (let i = 0; i < n; i++) s += await plain(i); return s }
  await f(500); let calls = 0; Promise.prototype.then = function (this: any, ...a: any) { calls++; return (then as any).apply(this, a) } as any
  const r = f(100); then.call(r, (v: any) => say(v)); then.call(plain(Promise.resolve(1)), () => say("one")); await turn(); Promise.prototype.then = then; console.log(calls); flush("patched then")
  Object.defineProperty(Promise.prototype, "constructor", { configurable: true, get() { say("ctor"); return Promise } })
  await f(2); await turn(); Object.defineProperty(Promise.prototype, "constructor", { configurable: true, writable: true, enumerable: false, value: Promise }); flush("patched constructor")
  ;(Object.prototype as any).then = function (f: any) { say("O"); f(3) }
  const t = (async () => ({}))(); const u = (async function* () { yield 1 })().next(); await turn(); delete (Object.prototype as any).then; say(await t); say(JSON.stringify(await u)); flush("then for all")
}

// Errors thrown from machine code in the middle, and who caught them.
{
  const f = async (o: any) => { let n = 0; for (let i = 0; i < 600; i++) { try { n += await (i === 555 ? o.a.b : plain(1)) } catch (e: any) { say(e.constructor.name) } finally { n += 0.5 } } return n }
  say(await f({})); flush("in the middle")
  const trace = async () => { await null; const e = new Error("t"); return e.stack!.split("\n").slice(1).map((l) => /at (?:async )?(\S+)/.exec(l)![0]).filter((l) => !l.includes("file:") && !l.includes("<anonymous>")).join(", ") }
  const calls = async () => { return await trace() }, above = async () => { const r = await calls(); return r }
  hot(() => above()); console.log(await above())
}
const seen: string[] = []
process.on("unhandledRejection", (e) => { seen.push(String(e)) })
fails("nobody"); later("nobody later"); const handled = fails("somebody"); handled.catch(() => {}); await turn(); await turn(); console.log(seen.join(", "))
