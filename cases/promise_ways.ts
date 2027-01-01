// Callbacks of promises one after the other, of every kind, and what they give.
const out: string[] = [], note = (...x: any[]) => { out.push(x.join(' ')) }
const thenable = { then(f: any) { note('asked'); f('given') } }, bad = { get then() { throw new Error('no then') } }
const run = async (k: number) => {
  const p = Promise.resolve(k)
  const all = [
    p.then((x) => x + 1), p.then((x) => { throw new Error('e' + x) }), p.then(async (x) => { await x; return x * 2 }), p.then(() => Promise.resolve('inner')), p.then(() => thenable), p.then(() => bad as any),
    p.then(() => p), p.then(Math.sqrt as any), p.then(null as any), p.then(function (this: any, x) { return [this === undefined, arguments.length, x].join() }), p.then(function* (x) { yield x } as any).then((g: any) => [...g].length),
    p.then(() => Promise.reject(new TypeError('r'))), p.catch(() => 0), p.finally(() => note('fin', k)), p.then(({ a = 5 }: any) => a), p.then(((x) => x + 3).bind(null)), p.then(class { constructor() {} } as any), p.then(new Proxy((x: any) => x, {})),
    p.then((x) => { note('a', x); queueMicrotask(() => note('m', x)); return x }).then((x) => { note('b', x); return x }), p.then((x) => { let n = 0; for (let i = 0; i < 200; i++) n += i; return n + x }),
  ]
  all.forEach((q, i) => q.then((v) => note(i, 'ok', String(v)), (e) => note(i, 'no', e.name, e.message)))
  return (await Promise.allSettled(all)).map((r) => r.status[0]).join('')
}
let cyc: any; cyc = Promise.resolve().then(() => cyc); cyc.catch((e: any) => note(e.message))
let seen = ''; for (let k = 0; k < 40; k++) { const n = out.length, r = await run(k), t = r + '|' + out.slice(n).join('|').replaceAll(String(k), '#'); if (k < 2 || k === 39) console.log(t); seen = t }
console.log(out.length)
// Deep in others, thrown through, and many at once with garbage between them.
let p: any = Promise.resolve(0); for (let i = 0; i < 60000; i++) p = p.then((x: number) => x + 1); console.log(await p)
p = Promise.reject(1); for (let i = 0; i < 20000; i++) p = i % 3 ? p.then((x: any) => ({ x: typeof x }), (e: any) => { throw { e: e.e === undefined ? 0 : 1 } }) : p.catch((e: any) => [e]); console.log(JSON.stringify(await p))
const many = []; for (let i = 0; i < 30000; i++) many.push(Promise.resolve({ i }).then((o) => ({ s: 'v' + o.i, l: [o] })).then((o) => o.l[0].i + o.s.length)); let sum = 0; for (const x of await Promise.all(many)) sum += x; console.log(sum)
const order: number[] = []; const step = (n: number, id: number): any => n === 0 ? undefined : Promise.resolve().then(() => { order.push(id); return step(n - 1, id) }); await Promise.all([step(4, 1), step(3, 2), step(5, 3)]); console.log(order.join(''))
const err: any = await Promise.resolve().then(function first() { return Promise.resolve().then(function second() { throw new Error('where') }) }).catch((e) => e); console.log(err.stack.split('\n').slice(0, 2).map((l: string) => l.replace(/\(.*/, '').trim()).join(' / '))
class Sub extends Promise<any> { static n = 0; constructor(f: any) { super(f); Sub.n++ } } console.log(await Sub.resolve(1).then((x) => x + 1).finally(() => 7), Sub.n)
process.on('unhandledRejection', (e: any) => console.log('unhandled', e.message)); Promise.resolve().then(() => { throw new Error('u1') }); Promise.resolve().then(() => 1).then(() => { throw new Error('u2') })
