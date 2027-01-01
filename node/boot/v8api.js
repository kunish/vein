// V8's C++ interface, for modules made for that: what the functions in `native/v8.cc` do.
// A value goes to C++ as a number: sixteen times its place in a list, and its type; small integers have their value there. For other
// numbers the value itself goes along. C++ counts who has it, and writes down in `drops` what is not needed any more.
N.need('napi');
const { C } = N, LIB = 'libveinv8.so', T = N.bind('types'), S = N.privateSymbols;
const UNDEF = 0, NIL = 1, YES = 2, NO = 3, HOLE = 4, SMI = 5, STR = 6, NUM = 7, SYM = 8, BIG = 9, OBJ = 10, FUN = 11, DATA = 12, CTX = 13, EXT = 14, FAIL = 15, LOOSE = 2 ** 52, ROOM = 4096;
const lib = (name) => N.CB(name, LIB), plain = (name) => N.C(name, LIB), memcpy = C('memcpy');
const num = new Float64Array(8), drops = new Float64Array(ROOM + 8), bits = new BigUint64Array(num.buffer);
const values = [undefined], spare = [], ids = new WeakMap(), weak = new Map();
const { defineProperty, getOwnPropertyDescriptor, getPrototypeOf, setPrototypeOf } = Object;

const forgotten = ({ id, fields }) => { flush(); if (!weak.has(id)) return; weak.delete(id); const p = fields?.p ?? []; lib('vein_v8_dead')(id, p[0] ?? 0, p[1] ?? 0); flush() }; forgotten.quiet = true;
const watching = new FinalizationRegistry(forgotten);
const loosen = (id, k) => { const v = values[k]; values[k] = undefined; const x = { ref: new WeakRef(v), id, k }; weak.set(id, x); watching.register(v, { id, fields: fields.get(v) }, x) };
const tighten = (x, v) => { weak.delete(x.id); watching.unregister(x); values[x.k] = v };
const flush = () => {
  const n = drops[0]; if (!n) return; drops[0] = 0;
  for (let i = 1; i <= n; i++) {
    let c = drops[i]; if (c >= LOOSE) { c -= LOOSE; const k = Math.floor(c / 16); if (values[k] !== undefined) loosen(c, k); continue }
    const k = Math.floor(c / 16), v = values[k]; if (typeof v === 'object' && v !== null || typeof v === 'function') ids.delete(v); const x = weak.get(c); if (x) { weak.delete(c); watching.unregister(x); const w = x.ref.deref(); if (w) ids.delete(w) }
    values[k] = undefined; spare.push(k);
  }
};
const place = (v, t) => { const k = spare.length ? spare.pop() : values.length; values[k] = v; return k * 16 + t };
class Context { constructor(global, own) { this.global = global; this.own = own } }
const main = new Context(globalThis, false);
const give = (v) => {
  switch (typeof v) {
    case 'undefined': return UNDEF;
    case 'boolean': return v ? YES : NO;
    case 'number': if ((v | 0) === v && (v !== 0 || 1 / v > 0)) return (v + 2147483648) * 16 + SMI; num[0] = v; return place(v, NUM);
    case 'string': return place(v, STR);
    case 'symbol': return place(v, SYM);
    case 'bigint': return place(v, BIG);
  }
  if (v === null) return NIL;
  const had = ids.get(v); if (had !== undefined) { if (weak.size) { const x = weak.get(had); if (x) tighten(x, v) } return had }
  const c = place(v, typeof v === 'function' ? FUN : v instanceof Kept ? DATA : v instanceof Context ? CTX : T.isExternal(v) ? EXT : OBJ); ids.set(v, c); return c;
};
const val = (c) => { const t = c % 16; if (t === SMI) return Math.floor(c / 16) - 2147483648; if (t > SMI) return t === FAIL ? undefined : values[Math.floor(c / 16)]; return t === NIL ? null : t === YES ? true : t === NO ? false : undefined };
const list = (n, at) => { const l = []; if (n) { const b = new BigUint64Array(N.peek(at, 8 * n).buffer); for (let i = 0; i < n; i++) l.push(val(Number(b[i]))) } return l };

// Calls into C++. What it throws waits in `pending` until it is back.
let pending = null, inside = 0;
const entering = (name, f, args, values_) => {
  flush(); const p = new Float64Array(2 * values_.length); for (let i = 0; i < values_.length; i++) { const c = give(values_[i]); p[2 * i] = c; if (c % 16 === NUM) p[2 * i + 1] = values_[i] }
  const was = pending, there = contexts; pending = null; contexts = [main]; inside++; let r;
  try { r = lib(name)(f, p, args) } finally { inside--; contexts = there; flush() }
  const v = val(r); if (r % 16 > SMI) { lib('vein_v8_taken')(r); flush() }
  p[0] = 0; const e = pending; pending = was; if (e) throw e.e; return v;
};
// The same for what is called with nothing to do with values.
const enter = (f, a, b) => { flush(); const was = pending; pending = null; inside++; try { lib('vein_v8_plain')(f, a, b) } finally { inside--; flush() } const e = pending; pending = was; if (e && !N.noMoreJS) throw e.e };

// Templates: how functions and objects are to be made.
class Kept {}
const instances = new WeakMap(), fields = new WeakMap();
class Tpl extends Kept { constructor() { super(); this.props = [] } }
class ObjTpl extends Tpl { constructor(fun) { super(); this.fun = fun; this.count = 0 } }
class FunTpl extends Tpl { constructor(f, data, signature, length, noNew) { super(); Object.assign(this, { f, data, signature, length, noNew, name: '', made: undefined, inst: undefined, proto: undefined, parent: undefined, bare: false }) } }
class Signature extends Kept { constructor(fun) { super(); this.fun = fun } }
class Script extends Kept { constructor(make) { super(); this.make = make } }
const isOf = (o, t) => { for (let x = instances.get(o); x; x = x.parent) if (x === t) return true; return false };
const flags = (a) => ({ writable: !(a & 1), enumerable: !(a & 2), configurable: !(a & 4) });
const accessor = (o, k, g, s, data, a) => {
  const { enumerable, configurable } = flags(a);
  defineProperty(o, k, { get() { return entering('vein_v8_property', g, 0, [this, data, k]) }, set: s ? function(v) { entering('vein_v8_property', s, 1, [this, data, k, v]) } : a & 1 ? undefined : function(v) { defineProperty(this, k, { value: v, writable: true, enumerable, configurable: true }) }, enumerable, configurable });
};
const fill = (o, t) => { for (const p of t.props) if (p.get) accessor(o, p.k, p.get, p.set, p.data, p.a); else if (p.pair) defineProperty(o, p.k, { get: p.pair[0] && build(p.pair[0]), set: p.pair[1] && build(p.pair[1]), enumerable: !(p.a & 2), configurable: !(p.a & 4) }); else defineProperty(o, p.k, { value: p.v instanceof FunTpl ? build(p.v) : p.v instanceof ObjTpl ? make(p.v) : p.v, ...flags(p.a) }) };
const setUp = (o, ft) => {
  instances.set(o, ft); let t = ft.inst; for (let p = ft.parent; !t && p; p = p.parent) t = p.inst;
  if (t) { if (t.count) fields.set(o, { n: t.count, p: [], v: [] }); fill(o, t) }
};
const receive = (t, self) => { if (t.signature && !isOf(self, t.signature.fun)) throw new TypeError('Illegal invocation'); return self };
const run = (t, self, args, target) => { self = self === undefined || self === null ? globalThis : typeof self === 'object' || typeof self === 'function' ? self : Object(self); if (t.signature) receive(t, self); return t.f ? entering('vein_v8_call', t.f, args.length, [t.data, target, self, ...args]) : target ? self : undefined };
const build = (t) => {
  if (t.made) return t.made; let f;
  if (t.noNew || t.bare) f = { f(...args) { return run(t, this, args, undefined) } }.f; else f = function(...args) { if (new.target) setUp(this, t); return run(t, this, args, new.target) };
  t.made = f; defineProperty(f, 'name', { value: t.name, configurable: true }); defineProperty(f, 'length', { value: t.length, configurable: true });
  if (f.prototype) { if (t.proto) fill(f.prototype, t.proto); if (t.parent) setPrototypeOf(f.prototype, build(t.parent).prototype) }
  fill(f, t); return f;
};
const make = (t) => { if (t.fun) return new (build(t.fun))(); const o = {}; if (t.count) fields.set(o, { n: t.count, p: [], v: [] }); fill(o, t); return o };

const TYPES = ['Int8Array', 'Uint8Array', 'Uint8ClampedArray', 'Int16Array', 'Uint16Array', 'Int32Array', 'Uint32Array', 'Float32Array', 'Float64Array', 'BigInt64Array', 'BigUint64Array', 'DataView'], CTORS = TYPES.map((n) => globalThis[n]);
const tagOf = getOwnPropertyDescriptor(getPrototypeOf(Uint8Array.prototype), Symbol.toStringTag).get;
const boxed = { __proto__: null, BigIntObject: BigInt, BooleanObject: Boolean, NumberObject: Number, StringObject: String, SymbolObject: Symbol };
const kinds = {
  __proto__: null, Array: Array.isArray, true: (v) => !!v, Constructor: (v) => { try { Reflect.construct(Object, [], v); return true } catch (e) { if (%%exiting()) throw e; return false } }, ArrayBufferView: (v) => ArrayBuffer.isView(v), TypedArray: (v) => tagOf.call(v) !== undefined,
  WeakRef: (v) => v instanceof WeakRef, AsyncFunction: T.isAsyncFunction, GeneratorFunction: T.isGeneratorFunction, GeneratorObject: T.isGeneratorObject,
};
for (const n of TYPES) if (n !== 'DataView') kinds[n] = (v) => tagOf.call(v) === n;
const addressOf = (b) => b.byteLength ? N.addr(new Uint8Array(b)) : 0;
const pointer = (v) => { put(v) }, put = (v) => { bits[0] = BigInt.asUintN(64, BigInt(v)) };
const text = (at, n, how) => { if (!n) return ''; if (how === 0) return %%bufText(N.peek(at, n), 0, undefined, 1); let s = ''; const b = how === 1 ? new Uint8Array(N.peek(at, n)) : new Uint16Array(N.peek(at, 2 * n).buffer); for (let i = 0; i < n; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return s };
let ready;
const keep = (b) => { ready = b; return b.byteLength };
const notHere = () => { throw N.codeError(Error, 'ERR_BUFFER_CONTEXT_NOT_AVAILABLE', 'Buffer is not available for the current Context') };
const bufferOver = (ab, from, n) => { if (current().own) notHere(); return new (N.require('internal/buffer').FastBuffer)(ab, from, n) };
let contexts = [main]; const current = () => contexts[contexts.length - 1];

// Memory lent by the module, and what is to be done when it is not needed any more.
const lent = new Set(), endOfLoan = (l) => { if (lent.delete(l)) lib('vein_v8_unhold')(l.held) }; endOfLoan.quiet = true; const loans = new FinalizationRegistry(endOfLoan);
class Loan { constructor(b, f, at, hint) { this.ref = new WeakRef(b); this.f = f; this.at = at; this.hint = hint; this.hook = N.addHook({ run: () => { const b = this.ref.deref(); if (b && !b.detached) %%detach(b); this.end() } }) } end() { const { f } = this; if (!f) return; this.f = 0; N.dropHook(this.hook); enter(f, this.at, this.hint) } }
const given = (l) => { N.immediate(() => l.end()) }; given.quiet = true; const gifts = new FinalizationRegistry(given);

const hooks = new Map(), later = new Map(), open = new Map(); let last = 0;
const deferred = new WeakMap(), hashes = new WeakMap();
const error = (e) => { if (inside === 0 && pending) { const p = pending; pending = null; N.fatal(p.e) } };
const P = {
  take(verbose) { const { e } = pending; pending = null; if (verbose) N.fatal(e); return give(e) },
  loose() { error(); return 0 },
  raise(c) { pending = { e: val(c) }; return FAIL },
  flush() { return 0 },
  hold(c) { const x = weak.get(c); if (x) { const v = x.ref.deref(); if (v !== undefined) tighten(x, v) } return 0 },
  number(at) { memcpy(num, at, 8); return give(num[0]) },
  string(a, b, how) { return give(how === 3 ? val(a) + val(b) : text(a, b, how)) },
  // Only whole characters, as many as fit.
  utf8(c, room) { const s = val(c); let b = N.bytes(s); room |= 0; num[1] = s.length; if (room >= 0 && b.length > room) { let n = room; while (n > 0 && (b[n] & 0xc0) === 0x80) n--; b = b.slice(0, n); num[1] = %%bufText(b, 0, undefined, 1).length } return keep(b) },
  units(c, how, from, n) {
    const s = val(c); if (how === 0) return s.length; if (how === 1) { for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) > 255) return 0; return 1 }
    n |= 0; const m = Math.min(s.length - from, n < 0 ? Infinity : n), b = new (how === 2 ? Uint8Array : Uint16Array)(m); for (let i = 0; i < m; i++) b[i] = s.charCodeAt(from + i); ready = new Uint8Array(b.buffer); return m;
  },
  copy(at) { if (ready.byteLength) memcpy(at, ready, ready.byteLength); ready = undefined; return 0 },
  is(c, name) { const v = val(c), n = N.cstr(name), f = kinds[n]; if (f) return f(v) ? 1 : 0; const B = boxed[n]; if (B) return typeof v === 'object' && v !== null && T[`is${n}`](v) ? 1 : 0; return T[`is${n}`]?.(v) ? 1 : 0 },
  to(c, how) {
    const v = val(c); switch (how) {
      case 0: return give(`${v}`); case 1: return give(+v); case 2: if (v === undefined || v === null) throw new TypeError('Cannot convert undefined or null to object'); return give(Object(v)); case 3: return give(BigInt(v));
      case 4: return give(typeof v === 'symbol' ? String(v) : typeof v === 'object' && v !== null ? Object.prototype.toString.call(v) : String(v)); case 5: { const n = Math.trunc(+v); return give(n !== n ? 0 : n + 0) } case 6: return give(v | 0); case 7: return give(v >>> 0); case 8: return give(typeof v);
    }
  },
  get: (o, k) => give(val(o)[val(k)]), set(o, k, v) { const x = val(o); Reflect.set(x, val(k), val(v), x); return YES },
  has: (o, k, own) => give(own ? Object.prototype.hasOwnProperty.call(val(o), val(k)) : val(k) in val(o)), del: (o, k) => give(Reflect.deleteProperty(val(o), val(k))),
  define: (o, k, v, a) => give(Reflect.defineProperty(val(o), val(k), { value: val(v), ...flags(a) })),
  keys(o, chain, filter, texts, named) {
    const seen = new Set(), l = []; for (let x = val(o); x; x = chain ? getPrototypeOf(x) : null) for (const k of Reflect.ownKeys(x)) {
      if (seen.has(k) || filter & 8 && typeof k === 'string' || filter & 16 && typeof k === 'symbol') continue; const d = Reflect.getOwnPropertyDescriptor(x, k); seen.add(k);
      if (!d || filter & 1 && d.writable === false || filter & 2 && !d.enumerable || filter & 4 && !d.configurable) continue; const i = typeof k === 'string' && String(k >>> 0) === k && k !== '4294967295'; if (i && named) continue; l.push(i && !texts ? +k : k);
    } return give(l);
  },
  proto: (o) => give(getPrototypeOf(val(o))), setproto: (o, p) => give(Reflect.setPrototypeOf(val(o), val(p))),
  same(a, b, how) { a = val(a); b = val(b); return how === 0 ? a === b ? 1 : 0 : how === 1 ? Object.is(a, b) ? 1 : 0 : how === 2 ? give(a instanceof b) : give(a == b) },
  object: (p) => give(p === FAIL ? {} : { __proto__: val(p) }), array: (n, at) => give(at ? list(n, at) : new Array(n)), length: (a) => val(a).length,
  call: (f, self, n, at) => give(N.deep(() => Reflect.apply(val(f), val(self), list(n, at)))), construct: (f, n, at) => give(N.deep(() => Reflect.construct(val(f), list(n, at)))),
  error(i, m, o) { const E = [Error, TypeError, RangeError, SyntaxError, ReferenceError][i]; return give(o === FAIL || val(o) === undefined ? new E(val(m)) : new E(val(m), val(o))) },
  external: (at) => give(N.makeExternal(at)), at: (c) => Number(N.externalAt(val(c))),
  symbol: (d, how) => give(how === 1 ? Symbol.for(val(d)) : how === 3 ? privates[val(d)] ??= %%private(val(d)) : how === 2 ? %%private(d === FAIL ? '' : val(d)) : d === FAIL ? Symbol() : Symbol(val(d))),
  bigint(at, how, c) { if (how < 2) { memcpy(bits, at, 8); return give(how ? BigInt.asIntN(64, bits[0]) : bits[0]) } const v = val(c); bits[0] = BigInt.asUintN(64, v); memcpy(at, bits, 8); return (how === 2 ? BigInt.asIntN(64, v) : BigInt.asUintN(64, v)) === v ? 1 : 0 },
  date(c, at) { if (at) { memcpy(num, at, 8); return give(new Date(num[0])) } num[0] = Date.prototype.valueOf.call(val(c)); return 0 },
  promise() { const { promise, resolve, reject } = Promise.withResolvers(); deferred.set(promise, [resolve, reject]); return give(promise) }, resolve(p, v, no) { deferred.get(val(p))[no ? 1 : 0](val(v)); return YES }, promised: (p) => p,
  promiseState(p) { const [s, v] = %%promiseState(val(p)); num[1] = give(v); return s },
  fun: (f, data, signature, length, noNew) => give(new FunTpl(f, val(data), signature === FAIL ? undefined : val(signature), length, !!(noNew & 255))), tplfun: (t) => give(build(val(t))), setargs(t, f, data) { t = val(t); t.f = f; t.data = val(data); return 0 },
  inst(t) { t = val(t); return give(t.inst ??= new ObjTpl(t)) }, prototype(t, bare) { t = val(t); if (bare) { t.bare = true; return 0 } return give(t.proto ??= new ObjTpl()) }, classname(t, n) { const v = val(n); if (typeof v === 'number') val(t).length = v; else val(t).name = v; return 0 }, inherit(t, p) { val(t).parent = val(p); return 0 },
  tplset(t, k, v, a) { val(t).props.push({ k: val(k), v: val(v), a }); return 0 }, tplaccessor(t, k, get, set, data, a) { t = val(t); k = val(k); data = val(data); if (t instanceof Tpl) t.props.push({ k, get, set, data, a }); else accessor(t, k, get, set, data, a); return YES },
  tplgetset(t, k, g, s, a) { t = val(t); g = val(g); s = val(s); k = val(k); if (t instanceof Tpl) t.props.push({ k, pair: [g, s], a }); else defineProperty(t, k, { get: g, set: s, enumerable: !(a & 2), configurable: !(a & 4) }); return 0 },
  objtpl: (f) => give(new ObjTpl(f === FAIL ? undefined : val(f))), make: (t) => give(make(val(t))), count(t, n) { t = val(t); n |= 0; if (n < 0) return t.count; t.count = n; return 0 }, instance: (t, v) => { v = val(v); return v !== null && typeof v === 'object' && isOf(v, val(t)) ? 1 : 0 },
  fields: (o) => fields.get(val(o))?.n ?? 0, field: (o, i) => give(slots(o).v[i]), setfield(o, i, v) { slots(o).v[i] = val(v); return 0 }, pointer: (o, i) => slots(o).p[i] ?? 0, setpointer(o, i, p) { slots(o).p[i] = p; return 0 },
  signature: (f) => give(new Signature(val(f))),
  context(t) { const g = N.bind('contextify').makeContext(N.symbols.vm_context_no_contextify, 'VM Context', undefined, true, true, false, Symbol('native')); if (t !== FAIL) fill(g, val(t)); return give(new Context(g, true)) },
  enter(c) { contexts.push(val(c)); return 0 }, leave() { contexts.pop(); return 0 }, current: (ask) => ask ? contexts.length : contexts.length ? give(current()) : FAIL, global: (c) => give(val(c).global), ofnode: (c) => val(c).own ? 0 : 1,
  compile(c, s, name, line, col) { const { ContextifyScript } = N.bind('contextify'), x = val(c); s = val(s); const script = new ContextifyScript(s, name === FAIL ? '' : String(val(name)), line | 0, col | 0, undefined, false, x.own ? x.global : undefined); return give(new Script((x) => script.runInContext(x.own ? x.global : null, -1, false, false, false))) },
  run: (s, c) => give(val(s).make(val(c))),
  store(c) { const b = val(c); put(0); const at = addressOf(b); num[0] = at; num[1] = b.byteLength; return 0 },
  over(at, n, shared, held) { shared &= 1; const b = n && at ? %%farBuffer(at, n, !!shared, shared ? SharedArrayBuffer.prototype : ArrayBuffer.prototype) : shared ? new SharedArrayBuffer(0) : new ArrayBuffer(0), l = { held }; lent.add(l); loans.register(b, l); return give(b) },
  view: (i, b, from, n) => give(i === 100 ? new ArrayBuffer(n) : i === 101 ? new SharedArrayBuffer(n) : new CTORS[i](val(b), from, n)),
  viewinfo(c, how) { const v = val(c); if (!how) return give(v.buffer); num[0] = v.byteOffset; num[1] = v.byteLength; num[2] = v.byteLength ? N.addr(new Uint8Array(v.buffer)) + v.byteOffset : 0; num[3] = v.length ?? 0; return 0 },
  detach(c, how) { const b = val(c); if (how) return give(b.detached); if (!%%wasmOwned(b)) %%detach(b); return YES },
  buffer(at, n) { if (current().own) notHere(); tooLarge(n); const b = new ArrayBuffer(n); if (at && n) memcpy(b, at, n); return give(bufferOver(b)) }, bufcopy: (b, from, n) => give(bufferOver(val(b), from, n)),
  lend(at, n, f, hint) {
    if (current().own) { enter(f, at, hint); notHere() } try { tooLarge(n) } catch (e) { enter(f, at, hint); throw e }
    const b = at ? %%farBuffer(at, n, false, ArrayBuffer.prototype) : new ArrayBuffer(0), r = give(bufferOver(b)); if (!at) %%detach(b); b[S.untransferable_object_private_symbol] = true;
    const l = new Loan(b, f, at, hint); if (at) gifts.register(b, l); else N.immediate(() => l.end()); return r;
  },
  gc(jobs) { if (jobs === 1) N.drain(); else N.collect(); return 0 }, memory(at) { memcpy(num, at, 8); return held += num[0] }, stats() { const m = N.process.memoryUsage(); num[0] = m.heapUsed; num[1] = m.external; return 0 },
  loop: () => N.uvLoop(),
  make_callback(o, f, n, at, catching) {
    num[4] = N.depth(); const id = num[2], trig = num[3], self = val(o); let g = val(f); if (typeof g !== 'function') { g = self[g]; if (typeof g !== 'function') return UNDEF }
    const args = list(n, at); let bad; const r = N.inside(id, trig, self, () => { if (!(catching & 255)) return N.around(id, self, self, g, args); try { return N.around(id, self, self, g, args) } catch (e) { if (%%exiting()) throw e; bad = { e } } }, N.trampolined());
    if (bad) throw bad.e; return give(r);
  },
  asyncinit(o, name) { const id = N.newAsyncId(), t = num[2] === -1 ? N.trigger() : num[2]; N.emitInit(val(o), id, val(name), t); num[0] = id; num[1] = t; return 0 }, asyncdestroy(at) { memcpy(num, at, 8); N.queueDestroy(num[0]); return 0 },
  ids() { const h = N.require('internal/async_hooks'); num[0] = h.executionAsyncId(); num[1] = h.triggerAsyncId(); return 0 },
  open(o) { const id = ++last; open.set(id, N.openScope(num[2], num[3], val(o))); return id }, close(id, failed) { const f = open.get(id); open.delete(id); try { f(!!(failed & 255)) } catch (e) { if (%%exiting()) throw e; N.fatal(e) } return 0 },
  fatal(c, where, what) { if (c === FAIL) { N.fatalError?.(N.cstr(where), N.cstr(what)); return 0 } N.fatal(val(c)); return 0 },
  addhook(f, a) { const h = N.addHook({ f, a, run: () => { hooks.delete(h); enter(f, a, 0) } }); hooks.set(h, h); return 0 }, drophook(f, a) { for (const h of hooks.values()) if (h.f === f && h.a === a) { hooks.delete(h); N.dropHook(h); break } return 0 },
  asynchook(f, a) { const id = ++last, h = { run: () => { h.ran = true; N.waitFor(1); inside++; try { lib('vein_v8_asynchook')(f, a, id) } finally { inside-- } } }; later.set(id, N.addHook(h)); return id },
  dropasync(id) { const h = later.get(id); if (!h || h.ran) return 0; later.delete(id); N.dropHook(h); return 0 }, donehook(id) { later.delete(id); N.waitFor(-1); return 0 },
  errno_(e, call, msg, path) { e |= 0; const name = errnoName(e), p = path ? N.cstr(path) : undefined, x = new Error(`${name}, ${N.cstr(msg)}${p === undefined ? '' : ` '${p}'`}`); x.errno = e; x.code = name; if (p !== undefined) x.path = p; if (call) x.syscall = N.cstr(call); return give(x) },
  uverr(e, call, msg, path, dest) { return give(N.uvError(e | 0, N.cstr(call), msg ? N.cstr(msg) : undefined, path ? N.cstr(path) : undefined, dest ? N.cstr(dest) : undefined)) },
  report(msg, trigger, name, e, whole) { N.bind('report'); N.reportFrom = !(whole & 255) || !contexts.length ? 0 : current().own ? 1 : undefined; let r; try { r = N.writeReport(N.cstr(msg), N.cstr(trigger), N.cstr(name) || undefined, val(e)) } finally { N.reportFrom = undefined } return keep(N.bytes(String(r ?? ''))) },
  encoding(c, d) { const v = val(c); if (typeof v !== 'string') return d; const i = ENCODINGS[v.toLowerCase()]; return i ?? d },
  encode(at, n, how) { if (how >= 100) return give(N.require('buffer').Buffer.from(val(at), NAMES[how - 100])); const b = N.require('buffer').Buffer.from(n ? N.peek(at, n) : []); return give(how === 3 || how === 6 && false ? b : how === 5 ? b : b.toString(NAMES[how])) },
  interrupt() {
    const at = N.bell(answer), uv = (n) => N.C(n, 'libuv.so.1'), wake = C('calloc')(1, uv('uv_handle_size')(1)), loop = N.uvLoop();
    uv('uv_async_init')(loop, wake, N.cb(() => { answer(); return 0 })); uv('uv_unref')(wake); N.addHook({ run: () => { uv('uv_close')(wake, 0) } }); plain('vein_v8_bell')(at, wake); return 0;
  },
  envload(c, at, n) {
    const g = val(c).global, given = {}, { Worker } = N.require('worker_threads'), state = new Int32Array(new SharedArrayBuffer(8)); for (const k of Reflect.ownKeys(g)) if (!plainNames.has(k) && !(k in globalThis)) given[k] = g[k];
    const id = ++last; others.set(id, { state, worker: new Worker(`{ const { state, given, code } = require('worker_threads').workerData; process.once('exit', (c) => { state[1] = c; Atomics.store(state, 0, 1); Atomics.notify(state, 0) }); Object.assign(globalThis, given); require('vm').runInThisContext(code) }`, { eval: true, workerData: { state, given, code: text(at, n, 0) } }) }); return id * 16;
  },
  envnew(id) { const { state } = others.get(id); others.delete(id); Atomics.wait(state, 0, 0); return state[1] },
  snapshot() { return (N.bind('heap_utils'), N.collect(), keep(N.bytes(N.snapshotText()))) },
  cppgc(o, at) { const v = val(o); grown.add(at); follows.register(v, at); return 0 },
  setname(f, s) { defineProperty(val(f), 'name', { value: val(s), configurable: true }); return 0 }, name(o, how) { const v = val(o); return give(how === 0 ? v.name : how === 2 ? Object.prototype.toString.call(v) : v.constructor?.name ?? 'Object') },
  json: (c, how, gap) => give(how ? JSON.stringify(val(c), undefined, val(gap)) : JSON.parse(val(c))), hash(o) { const v = val(o); let h = hashes.get(v); if (!h) hashes.set(v, h = 1 + Math.floor(Math.random() * 0xfffff)); return h }, clone(o) { const v = val(o); return give(Object.assign(Object.create(getPrototypeOf(v)), v)) },
};
const errnoName = (e) => { const l = N.require('os').constants.errno; for (const k in l) if (l[k] === e) return k; return '' };
let held = 0; const privates = { __proto__: null };
const slots = (o) => { const v = val(o); let f = fields.get(v); if (!f) fields.set(v, f = { n: 0, p: [], v: [] }); return f };
const NAMES = ['ascii', 'utf8', 'base64', 'utf16le', 'latin1', 'hex', 'buffer', 'base64url'], ENCODINGS = { __proto__: null, 'utf8': 1, 'utf-8': 1, 'ucs2': 3, 'ucs-2': 3, 'utf16le': 3, 'utf-16le': 3, 'latin1': 4, 'binary': 4, 'buffer': 6, 'base64': 2, 'base64url': 7, 'ascii': 0, 'hex': 5 };
const tooLarge = (n) => { if (n > 2 ** 53 - 1) throw N.codeError(Error, 'ERR_BUFFER_TOO_LARGE', `Cannot create a Buffer larger than 0x${(2 ** 53 - 1).toString(16)} bytes`) };
const grown = new Set(), collectedOne = (at) => { grown.delete(at); lib('vein_v8_collected')(at) }; collectedOne.quiet = true; const follows = new FinalizationRegistry(collectedOne);
const beforeThis = N.collected; N.collected = (...a) => { beforeThis?.(...a); for (const at of grown) lib('vein_v8_follow')(at) };

// What Node has in itself of other libraries is there for modules, too.
const withLibraries = () => { for (const l of ['libcrypto.so.3', 'libssl.so.3', 'libz.so.1']) C('dlopen')(N.lib(l), 0x102) }; N.withLibraries = withLibraries;
const others = new Map(), plainNames = new Set(['console']);
let answering = false; const answer = () => { if (answering) return; answering = true; inside++; try { lib('vein_v8_answer')() } finally { answering = false; inside-- } };
// Not everything may be done at any time: once the program has ended, or in the middle of it, no more JavaScript.
const running = new Set(['call', 'construct', 'make_callback', 'run', 'make', 'json']), touching = new Set(['get', 'set']);
const mayNot = (name, f) => (a, b, c, d, e, g) => {
  if (N.noMoreJS && running.has(name)) { pending = { e: undefined }; return FAIL }
  if (answering && (running.has(name) || callsOut(val(a), val(b), name))) { N.stderr('\n\n#\n# Fatal error in , line 0\n# Invoke in DisallowJavascriptExecutionScope\n#\n'); C('abort')() }
  return f(a, b, c, d, e, g);
};
const callsOut = (o, k, how) => { for (let x = o; x; x = getPrototypeOf(x)) { const d = getOwnPropertyDescriptor(x, k); if (d) return !!d[how] } return false };
let begun = false;
const begin = () => {
  begun = true; %%clean(); withLibraries(); if (!C('dlopen')(N.lib(LIB), 0x102)) throw new Error(N.cstr(C('dlerror')()));
  const l = []; for (let i = 0; ; i++) { const at = plain('vein_v8_name')(i); if (!at) break; l.push(N.cstr(at)) }
  const table = C('calloc')(l.length, 8);
  l.forEach((name, i) => { let f = P[name] ?? (() => { throw new Error(`V8's ${name} is not available`) }); if (running.has(name) || touching.has(name)) f = mayNot(name, f); %%poke(table + 8 * i, 8, N.cb((a, b, c, d, e, g) => { if (drops[0]) flush(); try { return f(a, b, c, d, e, g) } catch (x) { if (%%exiting()) throw x; pending = { e: x }; return FAIL } }, FAIL)) });
  plain('vein_v8_begin')(table, num, drops, ROOM); lib('vein_v8_ready')(give(''));
  N.addHook({ run: () => { for (const l of lent) lib('vein_v8_unhold')(l.held); lent.clear() } });
};
// Begins a module: `f(exports, module, context, data)`, or without the context when `old`.
N.startV8 = (f, module, exports, data, old) => {
  if (!begun) begin(); flush(); const was = pending; pending = null; inside++;
  try { lib('vein_v8_load')(f, give(exports), give(module), give(main), data, old ? 1 : 0) } finally { inside--; flush() }
  const e = pending; pending = was; if (e) throw e.e;
};
