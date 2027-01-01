const d = ms => new Promise(r => setTimeout(r, ms)); async function boom() { await d(1); throw new Error('x') }
const all = ps => new Promise((a, b) => Promise.all(ps).then(a, b)); async function viaNew() { await all([boom()]) }
const P2 = class SafePromise extends Promise { constructor(e) { super(e) } }; const all2 = ps => new Promise((a, b) => P2.all(ps).then(a, b)); async function viaSub() { await all2([boom()]) }
async function hot(n) { for (let i = 0; i < n; i++) await new Promise((a, b) => Promise.resolve(1).then(a, b)) }
const show = async f => { try { await f() } catch (e) { console.log(f.name, e.stack.split('\n').slice(1).map(l => l.replace(/\(?file.*|\/.*/, '').trim()).join(' | ')) } }
for (let r = 0; r < 2; r++) { await show(viaNew); await show(viaSub); await hot(500); const many = []; for (let i = 0; i < 300; i++) many.push(viaNew().catch(() => 1), viaSub().catch(() => 1)); await Promise.all(many) }
