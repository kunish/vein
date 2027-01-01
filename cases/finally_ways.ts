// What `finally` gives and in which order, whatever its function does.
const log: string[] = [], note = (s: any) => { log.push(String(s)) }
const tick = (name: string, n: number) => { let p = Promise.resolve(); for (let i = 0; i < n; i++) p = p.then(() => note(name + i)) }
const show = async (name: string, make: () => Promise<any>) => {
  log.length = 0; tick('t', 9)
  try { note('=' + JSON.stringify(await make())) } catch (e: any) { note('!' + (e?.message ?? e)) }
  await new Promise((r) => setTimeout(r)); console.log(name, log.join(' '))
}
for (let k = 0; k < 3; k++) {
  const good = () => Promise.resolve(k), bad = () => Promise.reject(new Error('b' + k)), obj = () => Promise.resolve({ k })
  for (const [n, from] of [['good', good], ['bad', bad], ['obj', obj]] as any) {
    await show(n + ' plain', () => from().finally(() => note('f'))); await show(n + ' value', () => from().finally(() => 5)); await show(n + ' args', () => from().finally(function (this: any, ...a: any) { note(a.length + typeof this) }))
    await show(n + ' promise', () => from().finally(() => Promise.resolve(3))); await show(n + ' later', () => from().finally(() => new Promise((r) => queueMicrotask(() => r(1))))); await show(n + ' async', () => from().finally(async () => { await 1; note('done') }))
    await show(n + ' throws', () => from().finally(() => { throw new Error('t') })); await show(n + ' rejects', () => from().finally(() => Promise.reject(new Error('r')))); await show(n + ' thenable', () => from().finally(() => ({ then(f: any) { note('asked'); f() } })))
    await show(n + ' none', () => from().finally()); await show(n + ' chain', () => from().finally(() => note('x')).finally(() => note('y')).then((v: any) => { note('z'); return v })); await show(n + ' object', () => from().finally(() => ({})))
  }
}
const late = async () => { let go: any; const p = new Promise((r) => { go = r }), q = p.finally(() => note('late')); await 0; go(7); return q }; await show('late', late)
class Mine extends Promise<any> { } const m = Mine.resolve(1).finally(() => 2); console.log(m instanceof Mine, await m)
const old = Promise.prototype.then; let n = 0; Promise.prototype.then = function (...a: any) { n++; return (old as any).apply(this, a) }; await show('changed', () => Promise.resolve(1).finally(() => 1)); console.log(n); Promise.prototype.then = old
try { Promise.prototype.finally.call(1 as any, () => 1) } catch (e: any) { console.log(e.constructor.name) }
const odd = { then(...a: any) { return a.length + typeof a[0] }, constructor: Promise }; console.log(Promise.prototype.finally.call(odd as any, () => 1))
let sum = 0; for (let i = 0; i < 20000; i++) await Promise.resolve([i]).finally(() => { sum += i }); console.log(sum)
const f = function named(a: any, b: any, c: any) {}; for (let i = 0; i < 3; i++) console.log(f.bind(null).name, f.bind(null, 1).length, (() => {}).bind(null).name + '|', (class Q {}).bind(null).name); let g: any = f; for (let i = 0; i < 3; i++) g = g.bind(1); console.log(g.name)
process.on('unhandledRejection', (e: any) => console.log('unhandled', e.message)); Promise.reject(new Error('a')).finally(() => {}); Promise.resolve(1).finally(() => { throw new Error('b') })
