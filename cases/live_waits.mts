// What a function that waits, yields or throws in the middle of loops still has afterwards.
const sleep = (x: any) => Promise.resolve(x)
async function sums(n: number) { let out: any[] = [], keep = { k: 0 }; for (let r = 0; r < n; r++) { let s = 0, last: any = null; for (const x of [1, 2.5, "3", r]) { last = x; s += +x } const w = await sleep(s); keep = { k: keep.k + w }; if (r % 500 === 0) out.push([w, last, keep.k]) } return [out, keep] }
function* steps(n: number) { let a: any = 0, b: any = "b"; for (let i = 0; i < n; i++) { let t = 0; for (let j = 0; j < 20; j++) t += j * i; const got: any = yield [t, a, b]; a = got ?? a; if (i % 3 === 0) b = { i } } return [a, b] }
async function* feed(n: number) { let seen = 0; try { for (let i = 0; i < n; i++) { for (let j = 0; j < 10; j++) seen += j; yield [i, seen] } } finally { console.log("fed", seen) } }
async function thrown(n: number) { let bad = 0, text = ""; for (let i = 0; i < n; i++) { let at = -1; try { for (let j = 0; j < 8; j++) { at = j; if (j === i % 11) throw await sleep(new Error("e" + j)) } } catch (e: any) { bad += at; if (i > n - 4) text += e.message + at } finally { bad++ } } return [bad, text] }
class Held { #a = 1; #b: any = null; b: any; run(n: number) { let s = 0; for (let i = 0; i < n; i++) { const t = { i }; this.#b = t; this.#a += i & 3; if (#a in this) s += this.#b.i; const { i: j, ...rest } = { i, x: 1, y: [i] } as any; s += rest.y[0] - j; delete rest.x; if ("x" in rest || /9$/y.test("x")) s = NaN } return [s, this.#a] } }
console.log(JSON.stringify(await sums(3000)), new Held().run(20000), await thrown(4000))
const g = steps(4000); let r = g.next(), n = 0; while (!r.done) { n += (r.value as any)[0] + (typeof (r.value as any)[2] === "object" ? 1 : 0); r = g.next(n % 5 ? undefined : n) } console.log(n, r.value)
let c = 0; for await (const [i, seen] of feed(5000)) { c += seen - i; if (i === 4321) break } console.log(c)
