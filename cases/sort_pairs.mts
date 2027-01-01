// The same pairs asked about in the same order as in Node, also when the comparison contradicts itself.
import { createHash } from 'node:crypto'; let s = 5; const rnd: () => number = () => (s = s * 48271 % 2147483647) / 2147483647; const h = createHash('sha1')
for (let r = 0; r < 600; r++) { const n = Math.floor(rnd() * (r % 10 ? 90 : 900)), kind = r % 6; const a = Array.from({ length: n }, (_, i) => kind === 0 ? Math.floor(rnd() * 1000) : kind === 1 ? i : kind === 2 ? -i : kind === 3 ? (i * 7 % 50) + (i > n / 2 ? 1000 : 0) : kind === 4 ? Math.floor(rnd() * 4) : i % 40 + Math.floor(i / 40) * (r % 3))
  let c = 0, m = 0; a.sort((x, y) => { c++; m = (m * 31 + x * 7 + y) | 0; return r % 7 === 3 ? (c % 3) - 1 : r % 11 === 5 ? (x > y) : x - y }); h.update(`${c},${m},${a.join()};`) }
console.log(h.digest('hex'))
