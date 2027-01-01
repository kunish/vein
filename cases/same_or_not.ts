// Comparisons where one side is known when the machine code is made: the zeros, NaN, equal but separate texts, null and undefined, booleans.
const out: string[] = [];
const a: any[] = [0, -0, 1, NaN, '', '0', 'a', 'ab', null, undefined, true, false, 1n, 0n, {}, [], [0], Symbol.for('x'), () => 1, new Date(0), 'a' + String.fromCharCode(98)];
const tests: ((x: any) => any)[] = [
  x => x === 0, x => x === -0, x => x === NaN, x => x === '', x => x === 'ab', x => x === null, x => x === undefined, x => x === true, x => x === false, x => x == null, x => x == undefined, x => x != null, x => x == 0, x => x == '', x => x == true, x => x == false, x => x == 'ab', x => x !== 'ab', x => x !== 0,
  x => !x, x => !!x, x => x ? 1 : 2, x => x ?? 'none', x => x || 'or', x => x && 'and', x => typeof x === 'string' && x === 'ab', x => typeof x === 'number' && x === 0, x => typeof x === 'number' ? 1 / x : 0, x => x === x, x => Object.is(x, -0),
  x => { let y = 0; if (x === true) y = 1; else if (x === false) y = 2; return y === 1 ? 'yes' : y === 2 ? 'no' : 'other' }, x => { const k = null; return k === x }, x => { const k = undefined; return k == x }, x => { const s = 'a' + 'b'; return s === x },
];
for (let round = 0; round < 40; round++) for (const f of tests) { let s = ''; for (const x of a) { let r; try { r = f(x) } catch (e: any) { r = e.name } s += typeof r === 'object' && r || typeof r === 'function' ? 'o' : String(r); s += ' ' } if (round % 13 === 0) out.push(s) }
// One kind for a long time, then all the others.
for (const f of tests) { let n = 0; for (let i = 0; i < 3000; i++) n += f(i % 3) ? 1 : 0; for (const x of a) n += f(x) ? 100000 : 0; out.push(String(n)) }
console.log(out.join('\n'));
