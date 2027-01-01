let total = 0
for (let r = 0; r < 4; r++) { const n = 1000000, a = new Uint8Array(n + 1); for (let i = 2; i * i <= n; i++) if (!a[i]) for (let j = i * i; j <= n; j += i) a[j] = 1; let c = 0; for (let i = 2; i <= n; i++) if (!a[i]) c++; total += c }
console.log(total)
