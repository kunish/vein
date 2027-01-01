import { setTimeout as sleep } from "node:timers/promises"
const log = (...a: any[]) => console.log(...a)
log("start"); setTimeout(() => log("timeout 0"), 0); setImmediate(() => log("immediate")); Promise.resolve().then(() => log("micro 1")).then(() => log("micro 2")); queueMicrotask(() => log("queued")); process.nextTick(() => log("tick"))
async function a() { log("a1"); await null; log("a2"); await b(); log("a3"); return 5 } async function b() { log("b1"); await 0; log("b2") }
const r = a(); log("sync end"); log(await r)
try { await Promise.reject(new Error("nope")) } catch (e: any) { log("caught", e.message) }
log(await Promise.all([1, Promise.resolve(2), sleep(5, 3)]), await Promise.race([sleep(20, "slow"), sleep(1, "fast")]), await Promise.allSettled([1, Promise.reject(2)]), await Promise.any([Promise.reject(1), 3]))
async function* gen() { try { for (let i = 0; i < 3; i++) { await sleep(1); yield i } } finally { log("gen done") } } for await (const x of gen()) { log(x); if (x === 1) break }
for await (const x of [Promise.resolve(1), 2]) log(x)
const p = Promise.reject(new TypeError("t")); p.catch(() => {}); log(Promise.resolve(4), new Promise(() => {}))
await Promise.any([Promise.reject(1)]).catch((e) => log(e.constructor.name, e.errors, e.message))
class Thenable { then(f: any) { f("thenable") } } log(await new Thenable())
Promise.resolve(1).finally(() => log("fin")).then(log)
const { promise, resolve } = Promise.withResolvers<number>(); setTimeout(resolve, 2, 77); log(await promise)
let n = 0; const iv = setInterval(() => { log("iv", ++n); if (n === 3) clearInterval(iv) }, 1); await sleep(20)
const order: string[] = []; await Promise.all(["x", "y"].map(async (k) => { order.push(k + 1); await null; order.push(k + 2); await null; order.push(k + 3) })); log(order)
const g = gen(); log(await Promise.all([g.next(), g.next(), g.return(9 as any), g.next()]))
async function thrower() { await sleep(1); throw new RangeError("deep") } await thrower().catch((e) => log(`${e}`))
log("end")
