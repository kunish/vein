// What `bind` gives, for functions like the last one and for others.
const show = (f: any) => `${f.name}|${f.length}|${Object.getOwnPropertyNames(f)}|${Object.getPrototypeOf(f) === Function.prototype}|${JSON.stringify(Object.getOwnPropertyDescriptors(f))}`
const a = function (this: any, x: number, y: number, z: number) { return [this?.k, x, y, z].join() }
for (let i = 0; i < 4; i++) console.log(show(a.bind({ k: i })), a.bind({ k: i }, 1)(2, 3), show(a.bind(null, 1, 2, 3, 4, 5)), a.bind({ k: i }, 1, 2, 3, 4)(5 as never))
const like = [0, 1, 2].map(n => Object.defineProperty((x: number) => x + n, 'name', { value: 'n' + n })); for (const f of like) console.log(show(f.bind(0)), show(f.bind(0, 1)), f.bind(0)(1))
for (const f of like) { Object.defineProperty(f, 'length', { value: 5 + f(0) }); console.log(show(f.bind(0)), show(f.bind(0, 1, 2))) }
class A { static m(a: unknown, b: unknown) { return this } } class B extends A { static name = 'mine' as never }
console.log(show(A.m.bind(1)), Object.getPrototypeOf(B.bind(0)) === A, B.bind(0).name, new (A.bind(0) as any)() instanceof A, (a.bind(1).bind(2) as any).name)
const odd: any = function () {}; Object.defineProperty(odd, 'name', { get() { return 'got' } }); Object.defineProperty(odd, 'length', { value: 'x' }); console.log(show(odd.bind()), show(odd.bind()))
delete odd.name; console.log(show(odd.bind()), show(Math.max.bind(0)), show(Math.min.bind(0)), show(new Proxy(a, {}).bind(0)))
Object.defineProperty(odd, 'length', { value: Infinity }); console.log(odd.bind(0, 1).length); Object.defineProperty(odd, 'length', { value: 2.7 }); console.log(odd.bind(0, 1).length)
for (const l of [-3, NaN, -Infinity, 0.5, 1e300]) { Object.defineProperty(odd, 'length', { value: l }); console.log(odd.bind(0).length, odd.bind(0, 1).length) }
const heir = function () {}; delete (heir as any).length; Object.setPrototypeOf(heir, a); console.log(heir.length, heir.bind(0).length)
const asked: string[] = []; new Proxy(a, { getPrototypeOf(t) { asked.push('proto'); return A.prototype }, get(t, k, r) { asked.push(String(k)); return Reflect.get(t, k, r) }, getOwnPropertyDescriptor(t, k) { asked.push('own ' + String(k)); return Reflect.getOwnPropertyDescriptor(t, k) } }).bind(1); console.log(asked.join())
const all: any[] = []; for (let i = 0; i < 20000; i++) { const b: any = a.bind({ k: i }, i); if (i % 4000 === 0) { b.extra = i; all.push(b) } } console.log(all.map(b => show(b) + b(1, 2)).join('\n'))
