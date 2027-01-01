// Maps and sets that grow, lose things and are gone through at the same time; entries of objects with numbers, getters and hidden names.
const out: any[] = [];
let seed = 3; const r = (n: number) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
for (let k = 0; k < 60; k++) {
  const m = new Map<any, any>(), s = new Set<any>(), o: any = new Map(); let sum = 0;
  for (let i = 0; i < 400; i++) { const x = r(3) ? r(90) : 'k' + r(60); if (r(4)) { m.set(x, i); s.add(x) } else { m.delete(x); s.delete(x) } if (r(150) === 0) m.clear() }
  for (const [x, y] of m) { sum += y; if (r(3) === 0) m.delete(x); if (r(5) === 0 && m.size < 200) m.set('n' + y, y); if (r(40) === 0) m.delete('n' + (y - 1)) }
  for (const x of s) { if (r(2)) s.delete(x); if (r(6) === 0 && s.size < 200) s.add('m' + r(500)) }
  out.push(sum, m.size, s.size, [...m.keys()].join(), [...s].join(), [...m.entries()].flat().length);
  const e = m.entries(), a = e.next().value, b = e.next().value; out.push(a === b, a?.join(), b?.join());
}
const keep: any[] = []; for (const p of new Map([[1, 2], [3, 4], [5, 6]])) keep.push(p); out.push(JSON.stringify(keep));
const m2 = new Map<any, any>([[NaN, 1], [-0, 2], ['', 3], [undefined, 4], [null, 5]]); out.push(m2.get(NaN), m2.get(0), Object.is([...m2.keys()][1], 0), m2.get(''), m2.get(undefined), m2.get(null), m2.get('undefined'));
class H { #p = 1; b = 2; get g() { return 5 } 7 = 'seven'; static s = 1 }
const list: any[] = [{ b: 1, a: 2, 3: 'x', 1: 'y' }, new H, [5, , 6], 'hey', Object.create({ up: 1 }, { shown: { value: 1, enumerable: true }, not: { value: 2 } }), { get late() { return delete (this as any).z, 1 }, z: 3 }, new Proxy({ q: 1 }, {}), Object.assign([1], { x: 2 }), { __proto__: null, k: 1 }, new Uint8Array([1, 2])];
for (let i = 0; i < 300; i++) for (const x of list) { const l = [Object.keys(x), Object.values(x), Object.entries(x)]; if (i % 149 === 0) out.push(JSON.stringify(l)); if (i === 200 && typeof x === 'object' && Object.isExtensible(x) && !(x instanceof Uint8Array)) x['new' + i] = i }
console.log(out.join('\n'));
