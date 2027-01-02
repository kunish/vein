// A place that calls remembers which function that was. Here that one is gone each time, and the next has its number: a big buffer that nobody
// wants lets the collector run, and little else is made, so that the same place is free again. (Not with `gc()`: where there is that, vein
// only interprets. And in a file of its own, as it needs a heap without many holes.)
const makers: any[] = Array.from({ length: 12 }, (_, k) => new Function('k', `return (x) => x * ${k} + k`))
const one: any = new Function('f', 'n', `let s = 0; for (let i = 0; i < n; i++) s = f(i); return s`); let bad = 0, big: any = null
for (let r = 0; r < 20000; r++) one(makers[r % 12](r), 30)
const round = (r: number) => { let f = makers[r % 12](r); if (one(f, 30) !== 29 * (r % 12) + r) bad++; f = null }
for (let r = 0; r < 300; r++) { big = new ArrayBuffer(64 << 20); big = null; for (let i = 0; i < 200; i++) [i]; round(r) }
console.log('wrong', bad)
