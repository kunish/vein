// Maps and sets from which the first ones go again and again, with iterators under way, kept ones, and entries put back in.
const out: unknown[] = []
const lru = (cap: number, n: number, span: number) => { const m = new Map<number, number>(); let hits = 0; for (let i = 0; i < n; i++) { const k = (i * 7919) % span, v = m.get(k); if (v !== undefined) { m.delete(k); m.set(k, v + 1); hits++ } else { m.set(k, i); if (m.size > cap) m.delete(m.keys().next().value!) } } let s = 0; for (const [k, v] of m) s = (s * 31 + k * 7 + v) | 0; return [hits, m.size, s, [...m.keys()].slice(0, 3), [...m.values()].length] }
out.push(lru(200, 20000, 300), lru(5, 5000, 9), lru(40, 9000, 41), lru(1000, 30000, 5000))
const s = new Set<number>(); for (let i = 0; i < 100; i++) s.add(i); const its = [s.values(), s.values(), s.values()]; its[1].next(); for (let i = 0; i < 50; i++) its[2].next()
for (let i = 0; i < 97; i++) { s.delete(i); if (i === 30) out.push(its[1].next().value) } out.push(its.map((x) => x.next().value), s.size); for (const x of [...s]) s.delete(x); out.push([...s], s.values().next().done); s.add(-1); s.add(5); out.push([...s], its.map((x) => [x.next().value, x.next().value, x.next().done]))
// Gone while it is gone through; the first put in again at the end.
const q = new Set([0]); let steps = 0; for (const x of q) { q.delete(x); if (++steps < 3000) q.add(x + 1) } out.push(steps, q.size)
const w = new Map([[1, 'a'], [2, 'b'], [3, 'c']]); w.delete(1); w.set(1, 'z'); w.delete(2); out.push([...w], [...w.entries()].length, [...new Map(w)], JSON.stringify([...structuredClone(w)])); w.forEach((v, k) => { out.push(k + v) }); w.clear(); w.set(9, 'n'); out.push([...w])
// Many iterators that nobody finishes, and then deletions.
const many = new Map<number, number>(); const kept: any[] = []; for (let i = 0; i < 400; i++) many.set(i, i); for (let i = 0; i < 30000; i++) { const it = many.keys(); it.next(); if (i % 3000 === 0) { for (let k = 0; k < i / 300; k++) it.next(); kept.push(it) } } for (let i = 0; i < 390; i++) if (i % 50) many.delete(i); for (let i = 400; i < 500; i++) { many.set(i, i); many.delete(i - 5) } out.push(kept.map((x) => [x.next().value, [...x].length]), many.size)
console.log(JSON.stringify(out))
