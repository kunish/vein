// Node-API, the interface to programs written in C: what each function does, for the ones that `native/shim.c` exports.
// Values are handed out as places in a list, which shrinks again when the scope they were made in ends.
const { C } = N, LIB = 'libvein.so', OK = 0, INVALID = 1, OBJECT = 2, STRING = 3, NAME = 4, FUNCTION = 5, NUMBER = 6, BOOLEAN = 7, ARRAY = 8, FAILURE = 9, PENDING = 10, TWICE = 12, SCOPE = 13, CBSCOPE = 14, BIGINT = 17, DATE = 18, BUFFER = 19, DETACHABLE = 20, CANNOT = 23;
const EXPERIMENTAL = 2147483647, HIGHEST = 10, kind = %%kind, T = N.bind('types'), nothing = Symbol();
N.sym('uv_run', 'libuv.so.1');
const lib = (name) => N.C(name, LIB), poke = (at, v) => { if (at) %%poke(at, 8, v) }, poke4 = (at, v) => { if (at) %%poke(at, 4, v) }, poke1 = (at, v) => { if (at) %%poke(at, 1, v ? 1 : 0) };
const eight = N.view(8), memcpy = C('memcpy');
const number = (at) => { memcpy(eight, at, 8); return eight.dv.getFloat64(0, true) }, big = (at, signed) => { memcpy(eight, at, 8); return signed ? eight.dv.getBigInt64(0, true) : eight.dv.getBigUint64(0, true) };
const pokeNumber = (at, v) => { eight.dv.setFloat64(0, v, true); memcpy(at, eight, 8) }, pokeBig = (at, v) => { eight.dv.setBigUint64(0, BigInt.asUintN(64, v), true); memcpy(at, eight, 8) };
const strlen = C('strlen'), text = (at, n, how = 1) => { if (n < 0) n = strlen(at); return n ? %%bufText(N.peek(at, n), 0, undefined, how) : '' };
const wide = (at, n) => { if (n < 0) for (n = 0; %%peek(at + 2 * n, 2); n++); let s = ''; const b = new Uint16Array(N.peek(at, 2 * n).buffer); for (let i = 0; i < n; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return s };
const latin = (at, n) => { if (n < 0) n = strlen(at); let s = ''; const b = new Uint8Array(N.peek(at, n)); for (let i = 0; i < n; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return s };
const isObject = (v) => v !== null && (typeof v === 'object' || typeof v === 'function'), addr = (b) => N.addr(b);

// Handles. Zero is none.
const H = [nothing]; const give = (v) => H.push(v) - 1, out = (at, v) => { %%poke(at, 8, H.push(v) - 1); return OK };
N.give = give; N.taken = (h) => H[h]; N.handleCount = () => H.length;
N.scoped = (f) => { const n = H.length; try { return f() } finally { H.length = n } };

// An environment is one addon in one thread.
const envs = new Map(); let table, current;
class Env {
  constructor(file, version) { this.version = version; this.at = lib('vein_env')(table, file); this.refs = 1; this.scopes = this.callbacks = 0; this.pending = null; this.first = new Set(); this.rest = new Set(); this.waiting = new Set(); this.data = null; this.memory = 0; envs.set(this.at, this); hooks.add({ run: () => this.unref() }) }
  ref() { this.refs++ }
  unref() { if (--this.refs === 0) this.over() }
  over() { this.ending = true; this.drain(); for (const l of [this.first, this.rest]) while (l.size) { let x; for (x of l); x.finalize() } envs.delete(this.at); if (current === this) current = undefined; lib('vein_env_free')(this.at) }
  // Calls into the module. What is left thrown afterwards goes to `caught`.
  enter(f, caught = (e) => { throw e }) {
    %%poke(this.at + 28, 4, 0);
    const n = H.length, { scopes, callbacks } = this; let r;
    r = f(); if (r !== undefined) r = r ? H[r] : undefined;
    if (this.scopes !== scopes) N.failed('(open_handle_scopes) == (open_handle_scopes_before)'); if (this.callbacks !== callbacks) N.failed('(open_callback_scopes) == (open_callback_scopes_before)');
    H.length = n;
    if (this.pending) { const { e } = this.pending; this.pending = null; if (!N.noMoreJS) caught(e) }
    return r;
  }
  // Runs one of the module's functions for what is over. An error there nobody can catch.
  finalizer(f, data, hint, strict = true) { if (f) this.enter(() => { N.callAt(f, [this.at, data, hint]) }, (e) => this.uncaught(e, strict)) }
  uncaught(e, strict) {
    if (this.version < 10 && !strict && !N.option('--force-node-api-uncaught-exceptions-policy')) { N.process.emitWarning('Uncaught Node-API callback exception detected, please run node with option --force-node-api-uncaught-exceptions-policy=true to handle those exceptions properly.', 'DeprecationWarning', 'DEP0168'); return }
    N.fatal(e);
  }
  // Something was collected: only modules that asked for it are told right then.
  collected(x) {
    if (this.version === EXPERIMENTAL) { const was = this.inGC; this.inGC = true; try { x.finalize() } finally { this.inGC = was } return }
    this.waiting.add(x); if (!this.scheduled && !this.ending) { this.scheduled = true; this.ref(); N.immediate(() => { this.scheduled = false; this.unref(); this.drain() }) }
  }
  drain() { for (const x of this.waiting) { this.waiting.delete(x); x.finalize() } }
}

// References, which let go of what they are to when nobody counts on it.
const refs = new Map(); let lastRef = 0;
const forget = (r) => { r.dead() }; forget.quiet = true; const watching = new FinalizationRegistry(forget);
class Ref {
  constructor(E, v, count, own, fin, data, hint) {
    this.E = E; this.count = count; this.own = own; this.fin = fin; this.data = data; this.hint = hint; this.id = ++lastRef * 16; refs.set(this.id, this); this.list = fin ? E.first : E.rest; this.list.add(this);
    this.can = isObject(v) || typeof v === 'symbol'; if (this.can) try { watching.register(v, this, this); this.weak = new WeakRef(v) } catch (e) { if (%%exiting()) throw e; this.keeps = true }
    this.empty = false; this.value = v; if (!count) this.loosen();
  }
  loosen() { if (this.keeps) return; if (!this.can) this.empty = true; this.value = undefined }
  ref() { if (this.empty) return 0; if (++this.count === 1 && this.can && !this.keeps) this.value = this.weak.deref(); return this.count }
  unref() { if (this.empty || !this.count) return 0; if (--this.count === 0) this.loosen(); return this.count }
  get() { if (this.empty) return nothing; if (this.count || this.keeps) return this.value; const v = this.weak.deref(); return v === undefined ? nothing : v }
  remove() { this.empty = true; this.value = this.weak = undefined; refs.delete(this.id); this.list.delete(this); this.E.waiting.delete(this); watching.unregister(this) }
  dead() { if (this.empty || this.count) return; this.empty = true; this.value = undefined; if (this.fin) this.E.collected(this); else this.finalize() }
  finalize() { this.empty = true; this.value = undefined; this.list.delete(this); this.E.waiting.delete(this); const { fin, data, hint } = this; this.fin = 0; if (!this.own) this.remove(); if (fin) this.E.finalizer(fin, data, hint) }
}
// Something with only an end.
class End { constructor(E, fin, data, hint) { this.E = E; this.fin = fin; this.data = data; this.hint = hint; E.first.add(this) } remove() { this.E.first.delete(this); this.E.waiting.delete(this) } finalize() { this.remove(); this.E.finalizer(this.fin, this.data, this.hint) } }
const wraps = new WeakMap(), tags = new WeakMap(), taken = new WeakMap();

// What the program has to run when it, or the thread, ends; the newest first.
const hooks = new Set(); let waiting = 0;
N.addHook = (h) => { hooks.add(h); return h }; N.dropHook = (h) => hooks.delete(h); N.waitFor = (n) => { waiting += n };
N.cleanup = () => {
  if (N.noMoreJS) return; N.noMoreJS = true;
  do { for (const h of [...hooks].reverse()) if (hooks.delete(h)) h.run(); N.runSoon(); while (waiting > 0) N.uv.run(1) } while (hooks.size || N.soonLeft());
  if (N.worker) for (const at of N.addons ?? []) C('vein_close', LIB)(at);
  N.uvClose?.();
};

// Functions made for C.
let callInfo;
const calls = [nothing];
const invoke = (E, cb, data, self, args, target) => { const i = calls.push({ self, args, data, target }) - 1; try { return E.enter(() => N.callAt(cb, [E.at, i])) } finally { calls.length = i } };
const makeFunction = (E, cb, data, name = '') => { const f = function(...args) { return invoke(E, cb, data, this, args, new.target) }; Object.defineProperty(f, 'name', { value: name, configurable: true }); Object.defineProperty(f, 'length', { value: 0, configurable: true }); return f };
const property = (at) => ({ utf8: %%peek(at, 8), name: %%peek(at + 8, 8), method: %%peek(at + 16, 8), get: %%peek(at + 24, 8), set: %%peek(at + 32, 8), value: %%peek(at + 40, 8), how: %%peek(at + 48, 4), data: %%peek(at + 56, 8) });
const keyOf = (p) => p.utf8 ? text(p.utf8, -1) : H[p.name];
const isName = (v) => typeof v === 'string' || typeof v === 'symbol';
const signed = (f, made) => { const g = function(...a) { if (!isObject(this) || !made(this)) throw new TypeError('Illegal invocation'); return Reflect.apply(f, this, a) }; Object.defineProperty(g, 'name', { value: f.name, configurable: true }); Object.defineProperty(g, 'length', { value: 0, configurable: true }); return g };

const object = (h) => { const v = H[h]; if (!h || v === undefined || v === null) return undefined; return Object(v) };
const failWith = (E, Type, code, message) => { const e = new Type(message); if (code !== undefined) e.code = code; throw e };
const TYPES = ['Int8Array', 'Uint8Array', 'Uint8ClampedArray', 'Int16Array', 'Uint16Array', 'Int32Array', 'Uint32Array', 'Float32Array', 'Float64Array', 'BigInt64Array', 'BigUint64Array'], CTORS = TYPES.map((n) => globalThis[n]);
const { getOwnPropertyDescriptor, defineProperty, getPrototypeOf } = Object;
const tagOf = getOwnPropertyDescriptor(getPrototypeOf(Uint8Array.prototype), Symbol.toStringTag).get, isTyped = (v) => tagOf.call(v) !== undefined;
const isBuffer = (v) => kind(v) === 'ArrayBuffer', dataOf = (b) => b.byteLength || %%bufferMax(b) ? addr(new Uint8Array(b)) : 0;
const FastBuffer = () => N.require('internal/buffer').FastBuffer, bufferOver = (E, ab, from, n) => { const b = new (FastBuffer())(ab, from, n); return b };

// Functions by name. `P`: may run JavaScript, so nothing thrown may be left, and what it throws is kept for the module. `G`: not from within a collection. `Q`: any time.
const P = {}, G = {}, Q = {};
const strings = (f) => (E, at, n, r) => n !== 0 && !at || !r || n > 0x7fffffff ? INVALID : out(r, f(at, n));
const u8 = (at, n) => text(at, n);
G.napi_get_undefined = (E, r) => r ? out(r, undefined) : INVALID; G.napi_get_null = (E, r) => r ? out(r, null) : INVALID; G.napi_get_global = (E, r) => r ? out(r, globalThis) : INVALID;
G.napi_get_boolean = (E, v, r) => r ? out(r, (v & 255) !== 0) : INVALID; G.napi_create_object = (E, r) => r ? out(r, {}) : INVALID; G.napi_create_array = (E, r) => r ? out(r, []) : INVALID;
G.napi_create_array_with_length = (E, n, r) => r ? out(r, new Array(n > 0 && n <= 0x7fffffff ? n : 0)) : INVALID;
G.napi_create_double = (E, at, r) => r ? out(r, number(at)) : INVALID; G.napi_create_int32 = (E, v, r) => r ? out(r, v | 0) : INVALID; G.napi_create_uint32 = (E, v, r) => r ? out(r, v >>> 0) : INVALID; G.napi_create_int64 = (E, at, r) => r ? out(r, Number(big(at, true))) : INVALID;
G.napi_create_string_latin1 = G.node_api_create_property_key_latin1 = strings(latin); G.napi_create_string_utf8 = G.node_api_create_property_key_utf8 = strings(u8); G.napi_create_string_utf16 = G.node_api_create_property_key_utf16 = strings(wide);
// The text given may be reused when the string is gone.
const lentTexts = new Map(); let lastText = 0;
const lent = (f) => (E, at, n, fin, hint, r, rest) => { const s = strings(f)(E, at, n, r); if (s === OK) { poke1(%%peek(rest, 8), false); const id = ++lastText, x = new End(E, fin, at, hint); lentTexts.set(id, x); %%watchText(H[H.length - 1], id) } return s };
G.node_api_create_external_string_latin1 = lent(latin); G.node_api_create_external_string_utf16 = lent(wide);
G.napi_create_symbol = (E, d, r) => { if (!r) return INVALID; if (!d) return out(r, Symbol()); return typeof H[d] === 'string' ? out(r, Symbol(H[d])) : STRING };
G.node_api_symbol_for = (E, at, n, r) => { if (n !== 0 && !at || !r || n > 0x7fffffff) return INVALID; return out(r, Symbol.for(text(at, n))) };
P.napi_create_function = (E, at, n, cb, data, r) => { if (!r || !cb || at && n > 0x7fffffff) return INVALID; return out(r, makeFunction(E, cb, data, at ? text(at, n) : '')) };
const maker = (Type) => (E, code, message, r) => { if (!message || !r) return INVALID; if (typeof H[message] !== 'string') return STRING; const e = new Type(H[message]); if (code) { if (typeof H[code] !== 'string') return STRING; e.code = H[code] } return out(r, e) };
G.napi_create_error = maker(Error); G.napi_create_type_error = maker(TypeError); G.napi_create_range_error = maker(RangeError); G.node_api_create_syntax_error = maker(SyntaxError);
G.napi_typeof = (E, v, r) => { if (!v || !r) return INVALID; const x = H[v], t = typeof x; poke4(r, t === 'number' ? 3 : t === 'bigint' ? 9 : t === 'string' ? 4 : t === 'function' ? 7 : T.isExternal(x) ? 8 : x === null ? 1 : t === 'object' ? 6 : t === 'boolean' ? 2 : t === 'symbol' ? 5 : 0); return OK };
const numeric = (put) => (E, v, r) => { if (!v || !r) return INVALID; const x = H[v]; if (typeof x !== 'number') return NUMBER; put(r, x); return OK };
G.napi_get_value_double = numeric(pokeNumber); G.napi_get_value_int32 = numeric((r, x) => poke4(r, x | 0)); G.napi_get_value_uint32 = numeric((r, x) => poke4(r, x >>> 0));
const MIN = -(2n ** 63n), MAX = 2n ** 63n - 1n; G.napi_get_value_int64 = numeric((r, x) => { if (!Number.isFinite(x)) poke(r, 0); else { x = Math.trunc(x); pokeBig(r, x >= 2 ** 63 ? MAX : x <= -(2 ** 63) ? MIN : BigInt(x)) } });
G.napi_get_value_bool = (E, v, r) => { if (!v || !r) return INVALID; if (typeof H[v] !== 'boolean') return BOOLEAN; poke1(r, H[v]); return OK };
const reader = (size, unit, write) => (E, v, at, n, r) => {
  if (!v) return INVALID; const s = H[v]; if (typeof s !== 'string') return STRING;
  if (!at) { if (!r) return INVALID; poke(r, size(s)) } else if (n !== 0) { const m = n < 0 ? 2 ** 31 : n - 1, b = write(s, m); if (b.byteLength) memcpy(at, b, b.byteLength); %%poke(at + b.byteLength, unit, 0); poke(r, b.byteLength / unit) } else poke(r, 0);
  return OK;
};
const units = (A) => (s, m) => { const n = Math.min(s.length, m), b = new A(n); for (let i = 0; i < n; i++) b[i] = s.charCodeAt(i); return new Uint8Array(b.buffer) };
G.napi_get_value_string_latin1 = reader((s) => s.length, 1, units(Uint8Array)); G.napi_get_value_string_utf16 = reader((s) => s.length, 2, units(Uint16Array));
// Only whole characters, as many as fit.
G.napi_get_value_string_utf8 = reader((s) => N.bytes(s).length, 1, (s, m) => { const b = N.bytes(s); if (b.length <= m) return b; let n = m; while (n > 0 && (b[n] & 0xc0) === 0x80) n--; return b.slice(0, n) });
P.napi_coerce_to_bool = (E, v, r) => !v || !r ? INVALID : out(r, !!H[v]); P.napi_coerce_to_number = (E, v, r) => !v || !r ? INVALID : out(r, +H[v]); P.napi_coerce_to_string = (E, v, r) => !v || !r ? INVALID : out(r, `${H[v]}`);
P.napi_coerce_to_object = (E, v, r) => { if (!v || !r) return INVALID; const o = object(v); return o === undefined ? OBJECT : out(r, o) };
// `f` with the object the handle stands for.
const on = (v, f) => { if (!v) return INVALID; const o = object(v); return o === undefined ? OBJECT : f(o) };
P.napi_get_prototype = (E, v, r) => !r ? INVALID : on(v, (o) => out(r, getPrototypeOf(o)));
const listKeys = (o, chain, filter, texts) => {
  const seen = new Set(), l = []; if (filter & ~31) filter &= 31;
  for (let x = o; x !== null; x = chain ? getPrototypeOf(x) : null) for (const k of Reflect.ownKeys(x)) {
    if (seen.has(k) || filter & 8 && typeof k === 'string' || filter & 16 && typeof k === 'symbol') continue;
    const d = filter & 7 ? Reflect.getOwnPropertyDescriptor(x, k) : undefined; seen.add(k);
    if (filter & 7 && (!d || filter & 1 && d.writable === false || filter & 2 && !d.enumerable || filter & 4 && !d.configurable)) continue;
    l.push(!texts && typeof k === 'string' && String(k >>> 0) === k && k >>> 0 !== 4294967295 ? +k : k);
  }
  return l;
};
P.napi_get_all_property_names = (E, v, mode, filter, convert, r) => !r ? INVALID : on(v, (o) => mode > 1 || convert > 1 ? INVALID : out(r, listKeys(o, mode === 0, filter, convert === 1)));
P.napi_get_property_names = (E, v, r) => P.napi_get_all_property_names(E, v, 0, 2 | 16, 1, r);
P.napi_set_property = (E, v, k, x) => !k || !x ? INVALID : on(v, (o) => { Reflect.set(o, H[k], H[x], o); return OK });
P.napi_has_property = (E, v, k, r) => !r || !k ? INVALID : on(v, (o) => { poke1(r, H[k] in o); return OK });
P.napi_get_property = (E, v, k, r) => !k || !r ? INVALID : on(v, (o) => out(r, o[H[k]]));
P.napi_delete_property = (E, v, k, r) => !k ? INVALID : on(v, (o) => { const done = Reflect.deleteProperty(o, H[k]); poke1(r, done); return OK });
P.napi_has_own_property = (E, v, k, r) => !k || !r ? INVALID : on(v, (o) => { if (!isName(H[k])) return NAME; poke1(r, Object.prototype.hasOwnProperty.call(o, H[k])); return OK });
P.napi_set_named_property = (E, v, name, x) => !x ? INVALID : on(v, (o) => { if (!name) return INVALID; Reflect.set(o, text(name, -1), H[x], o); return OK });
P.napi_has_named_property = (E, v, name, r) => !r ? INVALID : on(v, (o) => { if (!name) return INVALID; poke1(r, text(name, -1) in o); return OK });
P.napi_get_named_property = (E, v, name, r) => !r || !name ? INVALID : on(v, (o) => out(r, o[text(name, -1)]));
P.napi_set_element = (E, v, i, x) => !x ? INVALID : on(v, (o) => { Reflect.set(o, i >>> 0, H[x], o); return OK });
P.napi_has_element = (E, v, i, r) => !r ? INVALID : on(v, (o) => { poke1(r, (i >>> 0) in o); return OK });
P.napi_get_element = (E, v, i, r) => !r ? INVALID : on(v, (o) => out(r, o[i >>> 0]));
P.napi_delete_element = (E, v, i, r) => on(v, (o) => { poke1(r, Reflect.deleteProperty(o, i >>> 0)); return OK });
const define = (E, o, p) => {
  const k = keyOf(p); if (!isName(k)) return NAME; const enumerable = (p.how & 2) !== 0, configurable = (p.how & 4) !== 0, writable = (p.how & 1) !== 0;
  if (p.get || p.set) return Reflect.defineProperty(o, k, { get: p.get ? makeFunction(E, p.get, p.data) : undefined, set: p.set ? makeFunction(E, p.set, p.data) : undefined, enumerable, configurable }) ? OK : INVALID;
  if (p.method) return Reflect.defineProperty(o, k, { value: makeFunction(E, p.method, p.data), writable, enumerable, configurable }) ? OK : FAILURE;
  return Reflect.defineProperty(o, k, { value: H[p.value], writable, enumerable, configurable }) ? OK : INVALID;
};
P.napi_define_properties = (E, v, n, at) => { if (n > 0 && !at) return INVALID; return on(v, (o) => { for (let i = 0; i < n; i++) { const s = define(E, o, property(at + 64 * i)); if (s) return s } return OK }) };
P.napi_object_freeze = (E, v) => on(v, (o) => { Object.freeze(o); return OK }); P.napi_object_seal = (E, v) => on(v, (o) => { Object.seal(o); return OK });
const is = (f) => (E, v, r) => { if (!v || !r) return INVALID; poke1(r, f(H[v])); return OK };
G.napi_is_array = is(Array.isArray); G.napi_is_error = is(T.isNativeError); G.napi_is_arraybuffer = is(T.isArrayBuffer); G.node_api_is_sharedarraybuffer = is(T.isSharedArrayBuffer); G.napi_is_typedarray = is(isTyped); G.napi_is_dataview = is(T.isDataView); G.napi_is_promise = is(T.isPromise); G.napi_is_date = is(T.isDate); G.napi_is_buffer = is((v) => isTyped(v) || T.isDataView(v));
P.napi_get_array_length = (E, v, r) => { if (!v || !r) return INVALID; if (!Array.isArray(H[v])) return ARRAY; poke4(r, H[v].length); return OK };
P.napi_strict_equals = (E, a, b, r) => { if (!a || !b || !r) return INVALID; poke1(r, H[a] === H[b]); return OK };
const list = (n, at) => { const l = []; for (let i = 0; i < n; i++) l.push(H[%%peek(at + 8 * i, 8)]); return l };
P.napi_call_function = (E, self, f, n, at, r) => { if (!self || n > 0 && !at || !f || typeof H[f] !== 'function') return INVALID; const x = N.deep(() => Reflect.apply(H[f], H[self], list(n, at))); return r ? out(r, x) : OK };
P.napi_new_instance = (E, f, n, at, r) => { if (!f || n > 0 && !at || !r || typeof H[f] !== 'function') return INVALID; return out(r, N.deep(() => Reflect.construct(H[f], list(n, at)))) };
P.napi_instanceof = (E, v, f, r) => { if (!v || !r) return INVALID; poke1(r, false); return on(f, (o) => { if (typeof o !== 'function') { E.pending = { e: Object.assign(new TypeError('Constructor must be a function'), { code: 'ERR_NAPI_CONS_FUNCTION' }) }; return FUNCTION } poke1(r, H[v] instanceof o); return OK }) };
G.napi_get_cb_info = (E, i, argc, argv, self, data) => { if (!i) return INVALID; const c = calls[i]; if (argv) { if (!argc) return INVALID; const n = %%peek(argc, 8); for (let k = 0; k < n; k++) %%poke(argv + 8 * k, 8, give(c.args[k])) } poke(argc, c.args.length); if (self) out(self, c.self); poke(data, c.data); return OK };
G.napi_get_new_target = (E, i, r) => { if (!i || !r) return INVALID; const t = calls[i].target; if (t) out(r, t); else poke(r, 0); return OK };
P.napi_define_class = (E, at, n, cb, data, count, rest) => {
  const props = %%peek(rest, 8), r = %%peek(rest + 8, 8); if (!r || !cb || count > 0 && !props || n > 0x7fffffff || !at) return INVALID;
  const made = new WeakSet(), f = function(...args) { if (new.target) made.add(this); return invoke(E, cb, data, this, args, new.target) }, name = text(at, n), proto = f.prototype, fixed = [];
  defineProperty(f, 'name', { value: name, configurable: true }); defineProperty(f, 'length', { value: 0, configurable: true });
  const brand = (o) => made.has(o);
  for (let i = 0; i < count; i++) {
    const p = property(props + 64 * i); if (p.how & 1024) { fixed.push(p); continue }
    const k = keyOf(p); if (!isName(k)) return NAME; const enumerable = (p.how & 2) !== 0, configurable = (p.how & 4) !== 0, writable = (p.how & 1) !== 0;
    if (p.get || p.set) defineProperty(proto, k, { get: p.get ? makeFunction(E, p.get, p.data) : undefined, set: p.set ? makeFunction(E, p.set, p.data) : undefined, enumerable, configurable });
    else if (p.method) defineProperty(proto, k, { value: signed(makeFunction(E, p.method, p.data, typeof k === 'string' ? k : ''), brand), writable, enumerable, configurable });
    else defineProperty(proto, k, { value: H[p.value], writable, enumerable, configurable });
  }
  out(r, f); for (const p of fixed) { const s = define(E, f, p); if (s) return s } return OK;
};
P.napi_wrap = (E, v, native, fin, hint, r) => { if (!v || !isObject(H[v]) || wraps.has(H[v]) || r && !fin) return INVALID; const ref = new Ref(E, H[v], 0, !!r, fin, native, hint); wraps.set(H[v], ref); poke(r, ref.id); return OK };
const unwrap = (remove) => (E, v, r) => { if (!v || !remove && !r) return INVALID; const o = H[v], ref = isObject(o) ? wraps.get(o) : undefined; if (!ref) return INVALID; poke(r, ref.data); if (remove) { wraps.delete(o); if (ref.own) { ref.fin = ref.data = ref.hint = 0 } else ref.remove() } return OK };
P.napi_unwrap = unwrap(false); P.napi_remove_wrap = unwrap(true);
P.napi_create_external = (E, data, fin, hint, r) => { if (!r) return INVALID; const x = N.makeExternal(data); if (fin) new Ref(E, x, 0, false, fin, data, hint); return out(r, x) };
G.napi_get_value_external = (E, v, r) => { if (!v || !r) return INVALID; if (!T.isExternal(H[v])) return INVALID; poke(r, Number(N.externalAt(H[v]))); return OK };
const tagAt = (at) => `${big(at)} ${big(at + 8)}`;
P.napi_type_tag_object = (E, v, at) => { if (!v) return INVALID; const o = object(v); if (o === undefined) return OBJECT; if (!at || tags.has(o)) return INVALID; tags.set(o, tagAt(at)); return OK };
P.napi_check_object_type_tag = (E, v, at, r) => { if (!v) return INVALID; const o = object(v); if (o === undefined) return OBJECT; if (!at || !r) return INVALID; poke1(r, tags.get(o) === tagAt(at)); return OK };
G.napi_create_reference = (E, v, count, r) => { if (!v || !r) return INVALID; const x = H[v]; if (E.version < 10 && !(isObject(x) || typeof x === 'symbol')) return INVALID; poke(r, new Ref(E, x, count >>> 0, true, 0, 0, 0).id); return OK };
Q.napi_delete_reference = (E, id) => { if (!id) return INVALID; refs.get(id)?.remove(); return OK };
G.napi_reference_ref = (E, id, r) => { if (!id) return INVALID; poke4(r, refs.get(id)?.ref() ?? 0); return OK };
G.napi_reference_unref = (E, id, r) => { if (!id) return INVALID; const ref = refs.get(id); if (!ref || !ref.count) return FAILURE; poke4(r, ref.unref()); return OK };
G.napi_get_reference_value = (E, id, r) => { if (!id || !r) return INVALID; const ref = refs.get(id), v = ref ? ref.get() : nothing; poke(r, v === nothing ? 0 : give(v)); return OK };
const open = new Map(); let lastScope = 0;
G.napi_open_handle_scope = (E, r) => { if (!r) return INVALID; const id = ++lastScope * 16; open.set(id, { n: H.length }); E.scopes++; poke(r, id); return OK };
G.napi_open_escapable_handle_scope = (E, r) => { if (!r) return INVALID; const id = ++lastScope * 16, slot = give(undefined); open.set(id, { n: H.length, slot, used: false }); E.scopes++; poke(r, id); return OK };
G.napi_close_handle_scope = G.napi_close_escapable_handle_scope = (E, id) => { if (!id) return INVALID; if (!E.scopes) return SCOPE; E.scopes--; const s = open.get(id); if (s) { open.delete(id); H.length = Math.min(H.length, s.n) } return OK };
G.napi_escape_handle = (E, id, v, r) => { if (!id || !v || !r) return INVALID; const s = open.get(id); if (s.used) return TWICE; s.used = true; H[s.slot] = H[v]; poke(r, s.slot); return OK };
P.napi_throw = (E, v) => { if (!v) return INVALID; E.pending = { e: H[v] }; return OK };
const thrower = (Type) => (E, code, message) => { if (!message) return INVALID; const e = new Type(text(message, -1)); if (code) e.code = text(code, -1); E.pending = { e }; return OK };
P.napi_throw_error = thrower(Error); P.napi_throw_type_error = thrower(TypeError); P.napi_throw_range_error = thrower(RangeError); P.node_api_throw_syntax_error = thrower(SyntaxError);
G.napi_is_exception_pending = (E, r) => { if (!r) return INVALID; poke1(r, E.pending !== null); return OK };
G.napi_get_and_clear_last_exception = (E, r) => { if (!r) return INVALID; const p = E.pending; E.pending = null; return out(r, p ? p.e : undefined) };
P.napi_create_arraybuffer = (E, n, data, r) => { if (!r) return INVALID; const b = new ArrayBuffer(n); poke(data, dataOf(b)); return out(r, b) };
P.node_api_create_sharedarraybuffer = (E, n, data, r) => { if (!r) return INVALID; const b = new SharedArrayBuffer(n); poke(data, dataOf(b)); return out(r, b) };
// Memory of the module's own. It may get it back while something here still ends, so that is told apart from its other ends.
class Lent { constructor(E, fin, data, hint) { this.E = E; this.fin = fin; this.data = data; this.hint = hint; E.ref() } dead() { this.finalize() } finalize() { const { fin, E } = this; this.fin = 0; if (!E) return; this.E = undefined; hooks.delete(this.hook); E.finalizer(fin, this.data, this.hint); E.unref() } }
const empty = () => { const b = new ArrayBuffer(0); %%detach(b); return b };
const lend = (E, at, n, fin, hint) => { const b = at ? %%farBuffer(at, n, false, ArrayBuffer.prototype) : empty(); b[N.privateSymbols.untransferable_object_private_symbol] = true; const l = new Lent(E, fin, at, hint), x = { dead: () => N.immediate(() => l.finalize()) }; watching.register(b, x); l.hook = N.addHook({ run: () => l.finalize() }); return b };
P.napi_create_external_buffer = (E, n, at, fin, hint, r) => { if (!r) return INVALID; const b = bufferOver(E, lend(E, at, n, fin, hint)); return out(r, b) };
P.napi_create_external_arraybuffer = (E, at, n, fin, hint, r) => { if (!r) return INVALID; return out(r, lend(E, at, n, fin, hint)) };
P.node_api_create_external_sharedarraybuffer = (E, at, n, fin, hint, r) => { if (!r) return INVALID; const b = %%farBuffer(at, n, true, SharedArrayBuffer.prototype); if (fin) watching.register(b, { dead: () => { N.callAt(fin, [at, hint]) } }); return out(r, b) };
G.napi_get_arraybuffer_info = (E, v, data, n) => { if (!v) return INVALID; const b = H[v]; if (!isBuffer(b)) return INVALID; poke(data, dataOf(b)); poke(n, b.byteLength); return OK };
P.napi_create_typedarray = (E, type, n, v, from, r) => {
  if (!v || !r) return INVALID; const b = H[v]; if (!isBuffer(b) || type > 10) return INVALID; const A = CTORS[type], size = A.BYTES_PER_ELEMENT;
  const bad = (code, m) => { E.pending = { e: Object.assign(new RangeError(m), { code }) }; return FAILURE };
  if (from % size) return bad('ERR_NAPI_INVALID_TYPEDARRAY_ALIGNMENT', `start offset of ${TYPES[type]} should be a multiple of ${size}`); if (n * size + from > b.byteLength) return bad('ERR_NAPI_INVALID_TYPEDARRAY_LENGTH', 'Invalid typed array length');
  return out(r, new A(b, from, n));
};
G.napi_get_typedarray_info = (E, v, type, n, data, ab, from) => { if (!v) return INVALID; const a = H[v]; if (!isTyped(a)) return INVALID; const t = TYPES.indexOf(tagOf.call(a)); if (t >= 0) poke4(type, t); poke(n, a.length); if (data) poke(data, a.byteLength ? addr(a) : dataOf(a.buffer) && dataOf(a.buffer) + a.byteOffset); if (ab) out(ab, a.buffer); if (from) poke(%%peek(from, 8), a.byteOffset); return OK };
P.napi_create_dataview = (E, n, v, from, r) => { if (!v || !r || !T.isArrayBuffer(H[v])) return INVALID; const b = H[v]; if (n + from > b.byteLength) { E.pending = { e: Object.assign(new RangeError('byte_offset + byte_length should be less than or equal to the size in bytes of the array passed in'), { code: 'ERR_NAPI_INVALID_DATAVIEW_ARGS' }) }; return PENDING } return out(r, new DataView(b, from, n)) };
G.napi_get_dataview_info = (E, v, n, data, ab, from) => { if (!v || !T.isDataView(H[v])) return INVALID; const d = H[v]; poke(n, d.byteLength); if (data) { const at = dataOf(d.buffer); poke(data, at && at + d.byteOffset) } if (ab) out(ab, d.buffer); poke(from, d.byteOffset); return OK };
Q.napi_get_version = (E, r) => { if (!r) return INVALID; poke4(r, HIGHEST); return OK };
const deferred = new Map(); let lastDeferred = 0;
P.napi_create_promise = (E, d, r) => { if (!d || !r) return INVALID; const x = Promise.withResolvers(), id = ++lastDeferred * 16; deferred.set(id, x); poke(d, id); return out(r, x.promise) };
P.napi_resolve_deferred = (E, d, v) => { if (!v) return INVALID; const x = deferred.get(d); deferred.delete(d); x.resolve(H[v]); return OK }; P.napi_reject_deferred = (E, d, v) => { if (!v) return INVALID; const x = deferred.get(d); deferred.delete(d); x.reject(H[v]); return OK };
P.napi_run_script = (E, v, r) => { if (!v || !r) return INVALID; if (typeof H[v] !== 'string') return STRING; return out(r, (0, eval)(H[v])) };
P.napi_create_date = (E, at, r) => !r ? INVALID : out(r, new Date(number(at)));
P.napi_get_date_value = (E, v, r) => { if (!v || !r) return INVALID; if (!T.isDate(H[v])) return DATE; pokeNumber(r, Date.prototype.valueOf.call(H[v])); return OK };
G.napi_add_finalizer = (E, v, data, fin, hint, r) => { if (!v || !fin || !isObject(H[v])) return INVALID; const ref = new Ref(E, H[v], 0, !!r, fin, data, hint); poke(r, ref.id); return OK };
Q.node_api_post_finalizer = (E, fin, data, hint) => { const x = new End(E, fin, data, hint); E.waiting.add(x); if (!E.scheduled && !E.ending) { E.scheduled = true; E.ref(); N.immediate(() => { E.scheduled = false; E.unref(); E.drain() }) } return OK };
G.napi_create_bigint_int64 = (E, at, r) => !r ? INVALID : out(r, big(at, true)); G.napi_create_bigint_uint64 = (E, at, r) => !r ? INVALID : out(r, big(at));
P.napi_create_bigint_words = (E, sign, n, at, r) => { if (!at || !r || n > 0x7fffffff || n < 0) return INVALID; if (n > 2 ** 24) throw new RangeError('Maximum BigInt size exceeded'); let v = 0n; const b = n ? new BigUint64Array(N.peek(at, 8 * n).buffer) : []; for (let i = n; i--;) v = v << 64n | b[i]; return out(r, sign ? -v : v) };
const bigTo = (wrap) => (E, v, r, whole) => { if (!v || !r || !whole) return INVALID; const x = H[v]; if (typeof x !== 'bigint') return BIGINT; pokeBig(r, x); poke1(whole, wrap(64, x) === x); return OK };
G.napi_get_value_bigint_int64 = bigTo(BigInt.asIntN); G.napi_get_value_bigint_uint64 = bigTo(BigInt.asUintN);
G.napi_get_value_bigint_words = (E, v, sign, count, words) => { if (!v || !count) return INVALID; const x = H[v]; if (typeof x !== 'bigint') return BIGINT; const l = []; for (let y = x < 0n ? -x : x; y; y >>= 64n) l.push(y & 0xffffffffffffffffn); if (sign || words) { if (!sign || !words) return INVALID; poke4(sign, x < 0n ? 1 : 0); const n = Math.min(l.length, %%peek(count, 8)); for (let i = 0; i < n; i++) pokeBig(words + 8 * i, l[i]) } poke(count, l.length); return OK };
Q.napi_set_instance_data = (E, data, fin, hint) => { E.data?.remove(); E.data = new End(E, fin, data, hint); return OK }; Q.napi_get_instance_data = (E, r) => { if (!r) return INVALID; poke(r, E.data?.data ?? 0); return OK };
G.napi_detach_arraybuffer = (E, v) => { if (!v) return INVALID; const b = H[v]; if (!T.isArrayBuffer(b)) return BUFFER; if (%%wasmOwned(b)) return DETACHABLE; %%detach(b); return OK };
G.napi_is_detached_arraybuffer = (E, v, r) => { if (!v || !r) return INVALID; poke1(r, T.isArrayBuffer(H[v]) && H[v].detached); return OK };
Q.napi_adjust_external_memory = (E, at, r) => { if (!r) return INVALID; memory += Number(big(at, true)); pokeBig(r, BigInt(memory)); return OK }; let memory = 0;
P.napi_create_buffer = (E, n, data, r) => { if (!r) return INVALID; const b = bufferOver(E, new ArrayBuffer(n)); poke(data, dataOf(b.buffer)); return out(r, b) };
P.napi_create_buffer_copy = (E, n, from, data, r) => { if (!r) return INVALID; const b = bufferOver(E, new ArrayBuffer(n)); if (n) memcpy(b, from, n); poke(data, dataOf(b.buffer)); return out(r, b) };
P.node_api_create_buffer_from_arraybuffer = (E, v, from, n, r) => { if (!v || !r || !T.isArrayBuffer(H[v])) return INVALID; if (from + n > H[v].byteLength) { E.pending = { e: Object.assign(new RangeError('The byte offset + length is out of range'), { code: 'ERR_OUT_OF_RANGE' }) }; return OK } return out(r, bufferOver(E, H[v], from, n)) };
G.napi_get_buffer_info = (E, v, data, n) => { if (!v) return INVALID; const b = H[v]; if (!isTyped(b) && !T.isDataView(b)) return INVALID; if (data) { const at = dataOf(b.buffer); poke(data, at && at + b.byteOffset) } poke(n, b.byteLength); return OK };

// What happens later belongs to a resource, so that hooks can follow it.
class Context { constructor(res, name, weak) { this.id = N.newAsyncId(); this.trig = N.trigger(); this.res = weak ? undefined : res; this.weak = weak && new WeakRef(res); N.emitInit(res, this.id, name, this.trig) } get() { return this.res ?? this.weak?.deref() ?? (this.res = {}) } end() { N.queueDestroy(this.id) } }
const contexts = new Map(); let lastContext = 0;
G.napi_async_init = (E, res, name, r) => { if (!name || !r) return INVALID; let o; if (res) { o = object(res); if (o === undefined) return OBJECT } let s; try { s = String(H[name]) } catch (e) { if (%%exiting()) throw e; return STRING } const id = ++lastContext * 16; contexts.set(id, new Context(o ?? {}, s, !!res)); poke(r, id); return OK };
G.napi_async_destroy = (E, id) => { if (!id) return INVALID; contexts.get(id)?.end(); contexts.delete(id); return OK };
P.napi_make_callback = (E, id, self, f, n, at, rest) => {
  const r = %%peek(rest, 8); if (!self || n > 0 && !at) return INVALID; const o = object(self); if (o === undefined) return OBJECT; if (!f || typeof H[f] !== 'function') return INVALID;
  const c = contexts.get(id), args = list(n, at), res = c?.get() ?? o; let bad; const x = N.inside(c?.id ?? 0, c?.trig ?? 0, res, () => { try { return N.around(c?.id ?? 0, res, o, H[f], args) } catch (e) { if (%%exiting()) throw e; bad = { e } } }, N.trampolined());
  if (bad) throw bad.e; return r ? out(r, x) : OK;
};
const scopes = new Map(); G.napi_open_callback_scope = (E, _, id, r) => { if (!r) return INVALID; const c = contexts.get(id), s = ++lastContext * 16; scopes.set(s, N.openScope(c?.id ?? 0, c?.trig ?? 0, c?.get() ?? {})); E.callbacks++; poke(r, s); return OK };
G.napi_close_callback_scope = (E, s) => { if (!s) return INVALID; if (!E.callbacks) return CBSCOPE; E.callbacks--; const close = scopes.get(s); scopes.delete(s); close(); return OK };
P.napi_fatal_exception = (E, v) => { if (!v) return INVALID; N.fatal(H[v]); return OK };

// Work for other threads, which the loop of libuv brings back.
const works = new Map(); let lastWork = 0;
const resource = (E, res, name) => { let o; if (res) { o = object(res); if (o === undefined) return OBJECT } try { return new Context(o ?? {}, String(H[name]), false) } catch (e) { if (%%exiting()) throw e; return STRING } };
G.napi_create_async_work = (E, res, name, run, done, data, rest) => { const r = %%peek(rest, 8); if (!run || !r || !name) return INVALID; const c = resource(E, res, name); if (typeof c === 'number') return c; const id = ++lastWork, at = lib('vein_work')(E.at, id, run, data); works.set(at, works[id] = { E, c, done, data, at }); poke(r, at); return OK };
G.napi_delete_async_work = (E, at) => { if (!at) return INVALID; const w = works.get(at); if (w) { works.delete(at); w.c.end(); C('free')(at) } return OK };
Q.napi_queue_async_work = (E, at) => { if (!at) return INVALID; N.uvLoop(); N.waitFor(1); lib('vein_queue')(N.uvLoop(), at); return OK };
Q.napi_cancel_async_work = (E, at) => !at ? INVALID : lib('vein_cancel')(at);
Q.workDone = (E, id, status) => { N.waitFor(-1); const w = works[id]; delete works[id]; works[id] = w; if (!w.done) return OK; N.inside(w.c.id, w.c.trig, w.c.get(), () => { E.enter(() => { N.callAt(w.done, [E.at, status, w.data]) }, (e) => E.uncaught(e, true)) }); return OK };
Q.napi_get_uv_event_loop = (E, r) => { if (!r) return INVALID; poke(r, N.uvLoop()); return OK };
Q.napi_add_env_cleanup_hook = (E, f, arg) => { if (!f) return INVALID; N.addHook({ f, arg, run: () => { N.callAt(f, [arg]) } }); return OK };
Q.napi_remove_env_cleanup_hook = (E, f, arg) => { if (!f) return INVALID; for (const h of hooks) if (h.f === f && h.arg === arg) { hooks.delete(h); break } return OK };
const later = new Map(); let lastHook = 0;
Q.napi_add_async_cleanup_hook = (E, f, arg, r) => { if (!f) return INVALID; const id = ++lastHook, at = lib('vein_hook')(E.at, id), h = { run: () => { h.ran = true; N.waitFor(1); N.callAt(f, [at, arg]) } }; E.ref(); later.set(id, N.addHook(h)); poke(r, at); return OK };
Q.removeHook = (E, id) => { const h = later.get(id); later.delete(id); hooks.delete(h); if (h.ran) N.waitFor(-1); N.immediate(() => E.unref()); return OK };
const tsfns = new Map(); let lastTsfn = 0;
G.napi_create_threadsafe_function = (E, f, res, name, most, threads, rest) => {
  const [data, fin, context, call, r] = [0, 1, 2, 3, 4].map((i) => %%peek(rest + 8 * i, 8)); if (!name || !(threads > 0) || !r) return INVALID; if (!f && !call || f && typeof H[f] !== 'function') return INVALID;
  const c = resource(E, res, name); if (typeof c === 'number') return c; const id = ++lastTsfn, p = N.view(48); [most, threads, data, fin, context, call].forEach((v, i) => N.put64(p.dv, 8 * i, v));
  const at = lib('vein_tsfn')(N.uvLoop(), E.at, id, p); if (!at) return FAILURE; E.ref(); const x = { c, f: f ? H[f] : undefined, at }; x.hook = N.addHook({ run: () => { x.waits = true; N.waitFor(1); lib('vein_tsfn_close')(at) } }); tsfns.set(id, x); poke(r, at); return OK;
};
Q.tsfnCall = (E, id, call, context, data) => { const x = tsfns.get(id); N.inside(x.c.id, x.c.trig, x.c.get(), () => { E.enter(() => { const h = x.f ? give(x.f) : 0; if (call) N.callAt(call, [E.at, h, context, data]); else if (x.f) try { N.deep(x.f) } catch (e) { if (%%exiting()) throw e; E.pending = { e } } }, (e) => E.uncaught(e, false)) }); return OK };
Q.tsfnFinal = (E, id, fin, data, context) => { const x = tsfns.get(id); N.inside(x.c.id, x.c.trig, x.c.get(), () => E.finalizer(fin, data, context, false)); return OK };
Q.tsfnGone = (E, id) => { const x = tsfns.get(id); tsfns.delete(id); hooks.delete(x.hook); x.c.end(); if (x.waits) N.waitFor(-1); E.unref(); return OK };
Q.fatal = (E, a, b) => { N.fatalError ? N.fatalError(N.cstr(a), N.cstr(b)) : 0; return OK };

// Who asks, whether they may now, and what is kept when it throws.
const wrap = (f, how) => (at, a, b, c, d, e, rest) => {
  const E = current?.at === at ? current : current = envs.get(at);
  if (how && E.inGC) { if (E.version === EXPERIMENTAL) N.fatalError(null, 'Finalizer is calling a function that may affect GC state.\nThe finalizers are run directly from GC and must not affect GC state.\nUse `node_api_post_finalizer` from inside of the finalizer to work around this issue.\nIt schedules the call as a new task in the event loop.') }
  if (how === 2) {
    if (E.pending) return PENDING; if (N.noMoreJS) return E.version >= 10 ? CANNOT : PENDING;
    try { return f(E, a, b, c, d, e, rest) } catch (x) { if (%%exiting()) throw x; E.pending = { e: x }; return PENDING }
  }
  return f(E, a, b, c, d, e, rest);
};
const begin = () => {
  %%clean();
  // Another thread that finds something wrong has the main one write the report.
  if (!N.worker && N.option('--report-on-fatalerror')) { const at = lib('vein_report')(); N.bell(() => { if (%%peek(at + 8, 8)) N.fatalError(N.cstr(%%peek(at + 8, 8)), N.cstr(%%peek(at + 16, 8))) }) }
  const l = []; for (let i = 0; ; i++) { const at = lib('vein_name')(i); if (!at) break; l.push(N.cstr(at)) }
  table = C('calloc')(l.length, 8); l.forEach((name, i) => { const f = P[name] ?? G[name] ?? Q[name]; if (!f) throw new Error('no ' + name); %%poke(table + 8 * i, 8, N.cb(wrap(f, P[name] ? 2 : G[name] ? 1 : 0), FAILURE)) });
  const [a, b, c] = N.process.versions.node.split('.').map(Number); lib('vein_version')(a, b, c);
};
const nameOf = (module) => { const f = module?.filename; return typeof f === 'string' ? String(N.require('internal/url').pathToFileURL(f)) : '' };
// Other threads ring by writing 1 where this gives; then `f` runs here, also in the middle of a program.
let bellAt = 0; const ringers = []; N.bell = (f) => { ringers.push(f); if (!bellAt) { bellAt = N.worker ? C('calloc')(1, 8) : lib('vein_bell')(); %%ring = () => { for (const f of ringers) f() }; %%bell(bellAt) } return bellAt };
// Begins a module: `init(env, exports)`.
const start = (init, module, exports, version) => {
  if (!init) throw new Error('Module has no declared entry point.');
  if (version < 8) version = 8; else if (version > HIGHEST && version !== EXPERIMENTAL) throw new Error(`${nameOf(module)} requires Node-API version ${version}, but this version of Node.js only supports version ${HIGHEST} add-ons.`);
  if (!table) begin(); const E = new Env(nameOf(module), version); let r;
  E.enter(() => { const h = give(exports); r = N.callAt(init, [E.at, h]); if (r && r !== h) r = { v: H[r] }; else r = undefined }); if (r) module.exports = r.v;
};
N.startNapi = start;
const before = N.collected; N.collected = (...a) => { before?.(...a); for (const id of %%endedTexts()) { const x = lentTexts.get(id); lentTexts.delete(id); if (x.E.at && envs.has(x.E.at)) x.E.collected(x) } };
