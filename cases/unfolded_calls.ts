// super, call, bind and arguments, unfolded where they are called.
{
'use strict'
let G = 1, N = 0, LOG = 0; const KEEP = [], D = [];
class A { x = 3; y = 4; m(a, b) { LOG += ([b, b][0] > a ? (() => a)() : a); return N - ((this.x + b) < [this.y, this.x][0] ? ((q, r) => q + this.x)(G, 1) : (this.y !== a ? b : a)) }
  n(a, b) { LOG += ((q, r) => q + a)((b | a), 1); return [this.x, this.x][0] + G }
  p(a, b) { LOG += a; return ((this.x * N) + (() => a)()) } }
class B extends A { m(a, b) { LOG += b; const f = () => { N++; return [N, N][0] }; if (a % 97 === 5) KEEP.push(f); G = f(); return super.p(a, b) }
  n(a, b) { if (a === 290) throw new RangeError('at ' + a); const f = () => { N++; return ((() => a)() + G) }; if (a % 97 === 5) KEEP.push(f); G = f(); return (super.p(a, b), this.y) }
  p(a, b) { return G }
  get g() { return super.n.name + G } }
class C extends B { n(a, b) { return this.y }
  p(a, b) { LOG += (a * (b - a)); this.y = this.x; return [b, this.y][1] - super.n(a, b) } }
const c = new C, d = new B, z = { __proto__: C.prototype, x: 1.5, y: 'q', w: 0 };
const bm = c.p.bind(z), bn = d.n.bind(d), bb = (function (a, b) { return [this === undefined, a, b, arguments.length].join() }).bind(c), b2 = c.m.bind(c, 7);
const O = [c, d];
function f0(i, j) { const r = c.m(i, j); return r + '' + z.n.call(z, i, j) }
D.push(f0)
function f1(i, j) { const r = c.m.apply(c, [i, j]); return r + '' + c.p.apply(c, [i, j]) }
D.push(f1)
function f2(i, j) { return c.n(i, 2.5) }
D.push(f2)
function f3(i, j) { return O[i & 1].m(i, j) }
D.push(f3)
function f4(i, j) { let r = 0; for (let q = 0; q < 3; q++) { const t = c.p.call(z); r = typeof t === 'number' && t === t && t < 1e9 && t > -1e9 ? r + t : t } return r }
D.push(f4)
function f5(i, j) { let r = 0; for (let q = 0; q < 3; q++) { const t = bb(i); r = typeof t === 'number' && t === t && t < 1e9 && t > -1e9 ? r + t : t } return r }
D.push(f5)
const CH = [() => { Object.defineProperty(B.prototype, 'n', { get() { return () => 5 }, configurable: true }) }, () => { Object.defineProperty(B.prototype, 'n', { get() { return () => 5 }, configurable: true }) }, () => { G = 0.5 }]
let h = ''; for (const f of D) { h += '\n' + f.name; for (let i = 0; i < 2600; i++) { let r; try { r = f(i % 450, (i * 7) % 31) } catch (e) { r = e.name + e.message + (i % 5 ? '' : (e.stack || '').split('\n').slice(1, 4).map(x => x.trim().replace(/\(.*[/]/, '(')).join('|')) } if (i % 41 === 0) h += ' ' + String(r); if (i % 1300 === 0) { G = i ? 3 : 1; LOG = 0 } } }
for (const g of CH) { try { g() } catch (e) { h += e.message } for (const f of D) { h += '\n' + f.name; for (let i = 0; i < 700; i++) { let r; try { r = f(i % 450, i % 31) } catch (e) { r = e.name + e.message } if (i % 41 === 0) h += ' ' + String(r) } LOG = 0; G = 2 } }
console.log(h, N, KEEP.length, KEEP.slice(0, 20).map(f => { try { return String(f()) } catch (e) { return e.message } }).join())
}
{
'use strict'
let G = 1, N = 0, LOG = 0; const KEEP = [], D = [];
class A { x = 3; y = 4; m(a, b) { LOG += [b, b][0]; return (() => [N, this.y][1])() }
  n(a, b) { if (a === 194) throw new RangeError('at ' + a); return ((q, r) => q + a)(this.y, 1) }
  p(a, b) { return (function () { return arguments.length + G })((this.x * G), a) } }
class B extends A { m(a, b) { return ((N | b) * (this.x * a)) }
  n(a, b) { if (a === 306) throw new RangeError('at ' + a); const f = () => { return a }; if (a % 97 === 5) KEEP.push(f); G = f(); return G } }
class C extends B {  }
const c = new C, d = new B, z = { __proto__: C.prototype, x: 1.5, y: 'q', w: 0 };
const bm = c.n.bind(d), bn = d.m.bind(d), bb = (function (a, b) { return [this === undefined, a, b, arguments.length].join() }).bind(null), b2 = c.m.bind(c, 7);
const O = [c, d];
function f0(i, j) { let r = 0; for (let q = 0; q < 3; q++) { const t = c.n.apply(c, [i, j]); r = typeof t === 'number' && t === t && t < 1e9 && t > -1e9 ? r + t : t } return r }
D.push(f0)
function f1(i, j) { return bm(i, j) }
D.push(f1)
function f2(i, j) { let r = 0; for (let q = 0; q < 3; q++) { const t = c.n.call(z); r = typeof t === 'number' && t === t && t < 1e9 && t > -1e9 ? r + t : t } return r }
D.push(f2)
function f3(i, j) { return bn(j, i) }
D.push(f3)
function f4(i, j) { let r = 0; for (let q = 0; q < 3; q++) { const t = bn(j, i); r = typeof t === 'number' && t === t && t < 1e9 && t > -1e9 ? r + t : t } return r }
D.push(f4)
function f5(i, j) { const r = z.n.call(z, i, j); return r + '' + bn(j, i) }
D.push(f5)
const CH = [() => { C.prototype.p = function (a, b) { return a - b } }, () => { c.x = 'text' }, () => { C.prototype.p = function (a, b) { return a - b } }]
let h = ''; for (const f of D) { h += '\n' + f.name; for (let i = 0; i < 2600; i++) { let r; try { r = f(i % 450, (i * 7) % 31) } catch (e) { r = e.name + e.message + (i % 5 ? '' : (e.stack || '').split('\n').slice(1, 4).map(x => x.trim().replace(/\(.*[/]/, '(')).join('|')) } if (i % 41 === 0) h += ' ' + String(r); if (i % 1300 === 0) { G = i ? 3 : 1; LOG = 0 } } }
for (const g of CH) { try { g() } catch (e) { h += e.message } for (const f of D) { h += '\n' + f.name; for (let i = 0; i < 700; i++) { let r; try { r = f(i % 450, i % 31) } catch (e) { r = e.name + e.message } if (i % 41 === 0) h += ' ' + String(r) } LOG = 0; G = 2 } }
console.log(h, N, KEEP.length, KEEP.slice(0, 20).map(f => { try { return String(f()) } catch (e) { return e.message } }).join())
}
{
'use strict'
let G = 1, N = 0, LOG = 0; const KEEP = [], D = [];
class A { x = 3; y = 4; m(a, b) { LOG += (function () { return arguments.length + b })((function () { return arguments.length + b })(a, a), a); return (((() => this.x)() | (G !== a ? N : b)), G) }
  n(a, b) { LOG += (b !== (b - a) ? (() => a)() : [b, b][1]); return [N, G][0] + (G * (b - this.x)) }
  p(a, b) { LOG += a; this.y = (() => (() => b)())(); return (() => b)() } }
class B extends A { m(a, b) { LOG += a; return super.m() + (() => this.x)() }
  n(a, b) { this.y = (() => a)(); return super.n() } }
class C extends B { n(a, b) { this.y = this.y; return super.n(b) + [N, N][1] } }
const c = new C, d = new B, z = { __proto__: C.prototype, x: 1.5, y: 'q', w: 0 };
const bm = c.m.bind(c), bn = d.p.bind(d), bb = (function (a, b) { return [this === undefined, a, b, arguments.length].join() }).bind(null), b2 = c.m.bind(c, 7);
const O = [c, c];
function f0(i, j) { let r = 0; for (let q = 0; q < 3; q++) { const t = bm(i, j); r = typeof t === 'number' && t === t && t < 1e9 && t > -1e9 ? r + t : t } return r }
D.push(f0)
function f1(i, j) { let r = 0; for (let q = 0; q < 3; q++) { const t = c.n.call(z); r = typeof t === 'number' && t === t && t < 1e9 && t > -1e9 ? r + t : t } return r }
D.push(f1)
function f2(i, j) { return d.p.call(z, i, j) }
D.push(f2)
function f3(i, j) { let r = 0; for (let q = 0; q < 3; q++) { const t = c.p.apply(c, [i, j]); r = typeof t === 'number' && t === t && t < 1e9 && t > -1e9 ? r + t : t } return r }
D.push(f3)
function f4(i, j) { let r = 0; for (let q = 0; q < 3; q++) { const t = c.m.call(c); r = typeof t === 'number' && t === t && t < 1e9 && t > -1e9 ? r + t : t } return r }
D.push(f4)
function f5(i, j) { return bm(i, j) }
D.push(f5)
const CH = [() => { Object.defineProperty(B.prototype, 'm', { get() { return () => 5 }, configurable: true }) }, () => { C.prototype.m = function (a, b) { return a - b } }, () => { C.prototype.m = function (a, b) { return a - b } }]
let h = ''; for (const f of D) { h += '\n' + f.name; for (let i = 0; i < 2600; i++) { let r; try { r = f(i % 450, (i * 7) % 31) } catch (e) { r = e.name + e.message + (i % 5 ? '' : (e.stack || '').split('\n').slice(1, 4).map(x => x.trim().replace(/\(.*[/]/, '(')).join('|')) } if (i % 41 === 0) h += ' ' + String(r); if (i % 1300 === 0) { G = i ? 3 : 1; LOG = 0 } } }
for (const g of CH) { try { g() } catch (e) { h += e.message } for (const f of D) { h += '\n' + f.name; for (let i = 0; i < 700; i++) { let r; try { r = f(i % 450, i % 31) } catch (e) { r = e.name + e.message } if (i % 41 === 0) h += ' ' + String(r) } LOG = 0; G = 2 } }
console.log(h, N, KEEP.length, KEEP.slice(0, 20).map(f => { try { return String(f()) } catch (e) { return e.message } }).join())
}
export {}
