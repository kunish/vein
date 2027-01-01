// One class expression, many classes: what is made for the first of them, and then for all, must know for whom `new` is.
function A(this: any, t: string) { this.t = t; if (new.target === undefined || typeof this.r !== 'function') throw new Error('A') }
A.prototype.r = function () { return 'a' + this.t }
function B(this: any, t: string) { this.t = t; if (new.target === undefined || typeof this.r !== 'function') throw new Error('B') }
B.prototype.r = function () { return 'b' + this.t }
class N { t: string; k = new.target; constructor(t: string) { this.t = t } r() { return 'n' + this.t } }
const mix = (base: any): any => class extends base { get kind() { return this.constructor.name } }
const set = (base: any): any => class extends base { n: number; constructor(t: string, ...more: number[]) { super(t); this.n = more.length } }
function run(wrap: (b: any) => any, from: number) {
  const M = [A, B, N].map(wrap)
  class X extends M[0] {} class Y extends M[1] {} class Z extends M[2] {}
  const seen: Record<string, number> = {}
  const say = (k: any) => { let s; try { const o = new k('1', 2, 3); s = `${k.name} ${o.r()} ${o instanceof k} ${Object.getPrototypeOf(o) === k.prototype} ${o.kind} ${o.n}` } catch (e) { s = `${k.name} ${(e as Error).message}` } seen[s] = (seen[s] ?? 0) + 1 }
  for (let i = 0; i < 12000; i++) { say(X); if (i >= from) { say(Y); if (i % 3 === 0) say(Z) } }
  return seen
}
for (const from of [0, 1000, 3000, 7000]) { console.log(run(mix, from)); console.log(run(set, from)) }
