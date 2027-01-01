const xs = Array.from({ length: 20000 }, (_, i) => i); let s = 0
for (let r = 0; r < 25; r++) s += xs.map((x) => x * 2).filter((x) => x % 3 === 0).reduce((a, b) => a + b, r)
function* gen(n: number) { for (let i = 0; i < n; i++) yield i }
for (const x of gen(300000)) s += x
const f = async (n: number) => { let t = 0; for (let i = 0; i < n; i++) t += await i; return t }
s += await f(60000)
console.log(s, xs.toSorted((a, b) => b - a)[0])
