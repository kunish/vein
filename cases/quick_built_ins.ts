// Numbers from text, dates, prototypes, and others of the language's functions that have machine code of their own.
{
const T = ['12.5', '123.456', '0', '-0', '-', '', '.', '.5', '-.5', '5.', '1.2.3', '1e3', ' 12', '123456789012345', '1234567890123456', '0.1', '99999999.9999999', '-12.75', '0x10', '1_0', '00012', '+5', '3.14159265358979', '١']
const V = [5, -0, 0, 1.5, -3, 2 ** 31, -(2 ** 31), 2 ** 40, NaN, Infinity, null, undefined, true, '7px', ...T]
const f = x => Number(x), g = x => parseInt(x), h = x => parseInt(x, 10), k = x => parseInt(x, 16), m = (x) => +x
let out; for (let i = 0; i < 400; i++) { out = V.map(x => [f(x), g(x), h(x), k(x), m(x)].map(y => Object.is(y, -0) ? '-0' : String(y)).join()) } console.log(out.join('\n'))
const P = [{}, [], () => 1, Object.create(null), new Proxy({}, { getPrototypeOf() { return Array.prototype } }), 5, 's', Symbol(), 5n, new (class A extends Map {}), Object.prototype, new Date]
const q = x => Object.getPrototypeOf(x); for (let i = 0; i < 400; i++) out = P.map(x => { const r = q(x); return r === null ? 'null' : r.constructor?.name })
console.log(out.join()); for (let i = 0; i < 300; i++) for (const b of [null, undefined]) try { q(b) } catch (e) { out = e.message } console.log(out)
const D = [new Date(2024, 1, 29, 13, 5, 7, 9), new Date(NaN), new Date(-1), new Date(1e14)]
const r = d => [d.getFullYear(), d.getMonth(), d.getDate(), d.getDay(), d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds(), d.getUTCFullYear(), d.getUTCHours(), d.getUTCDate(), d.getUTCDay()].join()
for (let i = 0; i < 400; i++) out = D.map(r); console.log(out.join('\n')); try { Date.prototype.getFullYear.call({}) } catch (e) { console.log(e.message) }
for (let i = 0; i < 300; i++) { D[0].setFullYear(2000 + i); if (D[0].getFullYear() !== 2000 + i) throw i } console.log(r(D[0]))
}
export {}
