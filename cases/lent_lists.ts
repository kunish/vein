// The list of a rest parameter may be used again by the next call, but only when nobody else has it.
import { EventEmitter } from 'node:events'
import { inspect } from 'node:util'

const kept: any[] = []
const say = (name: string, x: unknown) => console.log(name, inspect(x, { depth: 4, breakLength: 200 }))
const times = (n: number, f: (i: number) => void) => { for (let i = 0; i < n; i++) f(i) }

// Every way to get hold of it.
const ways: Record<string, (...args: any[]) => any> = {
  returned: (...args) => args,
  stored: (...args) => { kept.push(args); return args.length },
  inList: (...args) => [args],
  inObject: (...args) => ({ args }),
  closed: (...args) => () => args,
  passed: (...args) => keep(args),
  method: (...args) => args.concat([1]).length + args.map((_, _i, l) => (kept.push(l), 0)).length,
  self: (...args) => args.sort(),
  chosen: (...args) => args.length > 1 ? args : null,
  thrown: (...args) => { try { throw args } catch (e) { return e } },
  aliased: (...args) => { const other = args; return other },
  either: (...args) => null ?? args,
  template: (...args) => tag`${args}`,
  awaited: async (...args) => args,
  finallyThere: (...args) => { try { return args.length } finally { kept.push(args) } },
  evaluated: function (...args) { return eval('args') },
  changed: (...args) => { args = [args.length, ...args]; return args },
  pushed: (...args) => { args.push('more'); return args },
  set: (...args) => { args[0] = 'set'; return args },
  frozen: (...args) => Object.freeze(args),
  iterated: (...args) => args[Symbol.iterator](),
  spreadLast: (...args) => { const copy = [...args]; return [copy, args] },
}
function keep(l: any) { kept.push(l); return l }
function tag(_: TemplateStringsArray, ...parts: any[]) { return parts[0] }
for (const [name, f] of Object.entries(ways)) {
  kept.length = 0
  const all: any[] = []
  times(400, i => { all.push(f(i, 'x' + i)) })
  const last = await all[399]
  say(name, [await all[0], await all[200], typeof last === 'function' ? last() : last?.next ? [...last] : last, kept.length, kept[0], kept[kept.length - 1]])
}

// Only passed on: each call has to see its own, however deep.
function forward(this: any, f: Function, ...args: any[]) { return f.apply(this, args) }
function forward2(f: Function, ...args: any[]) { return f(...args) }
function forward3(f: Function, ...args: any[]) { return Reflect.apply(f, null, args) }
function first(...args: any[]) { return args[0] }
function count(...args: any[]) { return args.length }
const deep = (n: number, ...args: any[]): string => n === 0 ? args.join() : deep(n - 1, ...args, n) + args.length
let sum = 0
times(3000, i => {
  sum += forward((a: number, b: number) => a + b, i, 1) + forward2((a: number, b: number) => a * b, i, 2) + forward3((a: number) => a, i)
  sum += first(i, 2, 3) + count() + count(i) + count(i, i)
  if (first() !== undefined) throw new Error('something in nothing')
})
say('sum', sum)
for (let i = 0; i < 200; i++) deep(5, i)
say('deep', deep(5, 'a', 'b'))
say('inside', forward((...inner: any[]) => { const x = forward(count, 1, 2, 3); return [inner, x] }, 'p', 'q'))

// An `apply` that is another one gets to have it.
const odd = { apply(_: any, list: any[]) { kept.push(list); return list.length } }
kept.length = 0
function toAny(f: any, ...args: any[]) { return f.apply(null, args) }
times(500, i => { toAny(count, i, i); if (i % 5 === 0) toAny(odd, i, 'odd') })
say('odd apply', [kept.length, kept[0], kept[50], kept[99], new Set(kept).size])
kept.length = 0
function byName(o: any, name: string, ...args: any[]) { return o[name](name, args) }
times(500, i => byName({ take: (_: string, l: any[]) => keep(l) }, 'take', i))
say('by name', [kept[0], kept[499], new Set(kept).size])
const proxy = new Proxy(count, { apply(_t, _this, list) { kept.push(list); return list.length } })
kept.length = 0
times(300, i => { forward(proxy, i, 1); forward2(proxy, i); forward3(proxy, i) })
say('proxy', [kept[0], kept[899], new Set(kept).size])
const bound = count.bind(null, 'one')
say('bound', [forward(bound, 1), forward2(bound), forward3(bound, 1, 2)])
say('native', [forward(Math.max, 3, 9, 4), forward2(Math.min, 3, 9, 4), forward3(String.fromCharCode, 65, 66)])

// Who asks for more than there is may be asked back by an accessor.
const proto: any = Array.prototype
function third(...args: any[]) { return args[1000] }
function named(k: any, ...args: any[]) { return args[k] }
times(300, i => third(i))
kept.length = 0
Object.defineProperty(proto, 1000, { get() { kept.push(this); return 'up' }, configurable: true })
times(300, i => { third(i, 1); third(i, 1, 'other') })
delete proto[1000]
say('accessor', [kept.length, kept[0], kept[299], new Set(kept).size])
kept.length = 0
Object.defineProperty(proto, 'mine', { get() { kept.push(this); return this.length }, configurable: true })
times(300, i => named('mine', i))
delete proto.mine
say('named accessor', [kept.length, kept[0], kept[299], new Set(kept).size])

// Nor is spreading always harmless.
const usual = proto[Symbol.iterator]
kept.length = 0
proto[Symbol.iterator] = function () { kept.push(this); return usual.call(this) }
times(200, i => { forward2(count, i, 'spread'); ((...args: any[]) => [0, ...args])(i, 'list') })
proto[Symbol.iterator] = usual
const seen = kept.filter(l => l[1] === 'spread' || l[1] === 'list')
say('spread', [seen.length, seen[0], seen[seen.length - 1], new Set(seen).size])

// With collections in between, and values that are new.
let live = 0
function hold(f: Function, ...args: any[]) { const waste = []; for (let k = 0; k < 40; k++) waste.push({ k, l: [k] }); return f(...args) + waste.length }
times(20000, i => { live += hold((o: any, p: any) => o.i + p[0], { i }, [1]) })
say('live', live)
const errors: string[] = []
function fails(...args: any[]) { if (args.length === 2) throw new Error('two ' + args[0]); return args.length }
times(400, i => { try { fails(i, ...(i % 3 ? [] : [1])) } catch (e) { errors.push((e as Error).message) } })
say('errors', [errors.length, errors[0], errors[133]])

// What it is for.
const bus = new EventEmitter()
const got: any[] = []
bus.on('a', (...args) => { got.push(args) })
bus.on('a', function (this: any, x) { if (x % 100 === 0) this.emit('b', x, 'inner') })
bus.on('b', (...args) => { got.push(args); bus.emit('c') })
bus.on('c', (...args) => { got.push(args) })
times(300, i => bus.emit('a', i, 'outer'))
say('events', [got.length, got[0], got[1], got[2], got[299], new Set(got).size])
bus.once('d', (...args) => got.push(args)); bus.emit('d', 1); bus.emit('d', 2)
say('once', got.length)
try { new EventEmitter().emit('error', { some: 'thing' }) } catch (e: any) { say('unhandled', [e.code, e.context]) }
