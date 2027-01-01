// Numbers kept in machine registers while rounding, and what regular expressions make of a group that matched nothing.
const less = (x, y) => x < y ? x : y - 1
const f = (b, k) => { let c = -1, d = 2.5, e = k + 0.25; const r = Math.round(b) + Math.trunc(b * 3) + Math.floor(e) + Math.ceil(d); return [less(c, b), c, d, e, r].join() }
let last = ''
for (let i = 0; i < 2000; i++) { last = f(4.5, i % 7) + ' ' + f(-3.5, 1) + ' ' + f(0.49999999999999994, 2) + ' ' + f(4503599627370495.5, 3) }
console.log(last)
console.log([0.5, -0.5, -0.2, 2.5, -2.5, 1e300, NaN, -0].map((x) => { let r; for (let i = 0; i < 300; i++) r = Math.round(x); return Object.is(r, -0) ? '-0' : r }).join())
console.log(JSON.stringify([/(a*)?/.exec('b'), /(a*)??b/.exec('b'), /(?:(\w)?x)+/.exec('axx'), /(\1)?$/.exec('q'), /(a|)?b/.exec('b')]))
console.log('K\u017f'.search(/\B/iu), 'aA\u212a'.replace(/a{2,}(?!\B[^a])/iu, '-'), /\bk/iu.test('x\u212a'), /^(\w+)@(\w+)\.com$/.exec('bob@site.com')?.slice(1).join(), 'aaa'.replace(/a+$/, '!'), 'ab1'.match(/\w+\B/)?.[0], 'aab'.match(/(a+)+b/)?.[1])
console.log(Math.hypot(1e6, 2e6), Math.hypot(3, 4), Math.hypot(1e200, 1e200), (1.005).toFixed(2), (1.45).toFixed(1), (0.000001234).toFixed(9), (999.995).toFixed(2), String(1 / 3), String(1e-7), parseFloat('3.25abc'), Number('-.5'))
