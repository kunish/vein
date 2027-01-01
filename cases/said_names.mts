// Texts joined with truth values, undefined, null and others, in every way.
const vals: any[] = [true, false, undefined, null, 0, -5, 1.5, 'q', '', 12n, [1, 2], { toString: () => 'T' }, NaN], out: string[] = []
const fs: ((v: any) => any)[] = [v => 'a' + v, v => v + 'b', v => `<${v}>`, v => `${v}`, v => String(v), v => 'x' + (v === true), v => (v == null) + 'y', v => 'p' + v + 'q' + !v, v => { let s = ''; for (let i = 0; i < 3; i++) s += v; return s }, v => ({ ['k' + v]: 1 }), v => ('' + v).length]
for (let r = 0; r < 800; r++) for (const f of fs) for (const v of vals) { const x = f(v); if (r % 799 === 0) out.push(typeof x === 'object' ? JSON.stringify(x) : x) }
console.log(out.join(' ')); console.log(out.slice(0, out.length / 2).join() === out.slice(out.length / 2).join())
try { (fs[0] as any)(Symbol('s')) } catch (e: any) { console.log(e.message) } try { (fs[2] as any)(Symbol('s')) } catch (e: any) { console.log(e.message) } console.log(String(Symbol('s')))
const keep: string[] = []; for (let i = 0; i < 300000; i++) { const s = 'n' + (i % 3 === 0) + i; if (i % 30000 === 0) keep.push(s) } console.log(keep.join())
