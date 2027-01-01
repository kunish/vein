// Methods of numbers in hot code, for other receivers as well, and after the prototype changed.
const log = (...a: any[]) => console.log(...a)
const str = (x: any) => x.toString(), fix = (x: any) => x.toFixed(1), val = (x: any) => x.valueOf(), zz = (x: any) => x.zz
let n = 0; for (let i = 0; i < 20000; i++) n += str(i & 255).length + str(i * .5).length + str(-i).length + fix(i / 3).length + val(i) + (zz(i) === undefined ? 1 : 0)
log(n, str(NaN), str(-0), str(1e21), str(Infinity), str(0.1), str(255), (255).toString(16), (5).toString(undefined))
for (const v of ['text', true, 12n, [1, 2], { toString: () => 'own' }, new Number(4), Symbol('s'), () => 1]) { let r; for (let i = 0; i < 300; i++) r = str(v); log(r) }
for (const v of [null, undefined]) try { str(v) } catch (e: any) { log(e.constructor.name) }
const was = Number.prototype.toString; let s = ''
for (let i = 0; i < 20000; i++) { if (i === 9000) (Number.prototype as any).zz = 7; if (i === 10000) Number.prototype.toString = function (this: any) { return 'N' + was.call(this) }; if (i === 15000) Number.prototype.toString = was; const r = str(i) + zz(i); if (i % 2500 === 1) s += r + ' ' } log(s)
delete (Number.prototype as any).zz; (Object.prototype as any).zz = 8; log(zz(1)); delete (Object.prototype as any).zz; log(zz(1))
let t = 0; for (let i = 0; i < 20000; i++) { const k: any = i % 3 ? i : '' + i; t += k.toString().length } log(t)
