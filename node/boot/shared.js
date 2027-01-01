// `--harmony-struct`: SharedArray and SharedStructType. What they hold lies in memory all threads see, and going to another
// thread they stay what they are. Such an object: its kind (1 an array, 2 a struct), how many places it has, for a struct the
// text of its fields' names (`text` below), then the places: a tag and what goes with it, eight bytes each. The memory is never given back.
const C = N.C, calloc = C('calloc'), memcpy = C('memcpy'), at8 = (at) => %%peek(at, 8), put8 = (at, v) => %%poke(at, 8, v), HEAD = 24;
const text = (s) => { const b = N.bytes(JSON.stringify(s)), at = calloc(1, 8 + b.length); put8(at, b.length); memcpy(at + 8, b, b.length); return at };
const textAt = (at) => { const b = new Uint8Array(at8(at)); memcpy(b, at + 8, b.length); return JSON.parse(N.text(b, 0, b.length)) };
const addresses = new WeakMap(), here = new Map(), bits = new DataView(new ArrayBuffer(8));
const [UNDEF, NIL, YES, NO, NUM, STR, SHARED] = [0, 1, 2, 3, 4, 5, 6];
// A number keeps its bits, as two halves of 32.
const encode = (v) => {
  switch (typeof v) {
    case 'undefined': return [UNDEF, 0]; case 'boolean': return [v ? YES : NO, 0]; case 'string': return [STR, text(v)]; case 'number': return [NUM, v];
    case 'object': if (v === null) return [NIL, 0]; if (addresses.has(v)) return [SHARED, addresses.get(v)];
  }
  const tag = typeof v === 'object' ? Object.prototype.toString.call(v) : ''; throw new TypeError(`${tag === '[object Object]' ? `#<${v.constructor?.name || 'Object'}>` : tag || String(v)} cannot be shared`);
};
const write = (at, v) => { const [tag, x] = encode(v); %%lock(true); try { put8(at, tag); if (tag === NUM) { bits.setFloat64(0, x, true); %%poke(at + 8, 4, bits.getUint32(0, true)); %%poke(at + 12, 4, bits.getUint32(4, true)) } else put8(at + 8, x) } finally { %%lock(false) } };
const read = (at) => {
  let tag, x, lo, hi; %%lock(true); try { tag = at8(at); if (tag === NUM) { lo = %%peek(at + 8, 4); hi = %%peek(at + 12, 4) } else x = at8(at + 8) } finally { %%lock(false) }
  switch (tag) { case NIL: return null; case YES: return true; case NO: return false; case STR: return textAt(x); case SHARED: return from(x); case NUM: bits.setUint32(0, lo, true); bits.setUint32(4, hi, true); return bits.getFloat64(0, true) }
};
// The object this thread has for one of them: always the same as long as anything here holds it.
const from = (at) => {
  const old = here.get(at)?.deref(); if (old) return old;
  const array = at8(at) === 1, n = at8(at + 8), names = array ? null : textAt(at8(at + 16)), target = Object.create(null), places = new Map();
  for (let i = 0; i < n; i++) { const k = array ? String(i) : names[i]; places.set(k, at + HEAD + 16 * i); Object.defineProperty(target, k, { value: undefined, writable: true, enumerable: true, configurable: false }) }
  if (array) Object.defineProperty(target, 'length', { value: n }); Object.preventExtensions(target);
  const p = new Proxy(target, {
    get: (t, k) => places.has(k) ? read(places.get(k)) : t[k],
    set: (t, k, v) => { if (!places.has(k)) return false; write(places.get(k), v); return true },
    getOwnPropertyDescriptor: (t, k) => { const d = Reflect.getOwnPropertyDescriptor(t, k); if (d && places.has(k)) d.value = read(places.get(k)); return d },
    defineProperty: (t, k, d) => { if (!places.has(k) || 'get' in d || 'set' in d || d.writable === false || d.enumerable === false || d.configurable === true) return false; if ('value' in d) write(places.get(k), d.value); return true },
  });
  addresses.set(p, at); here.set(at, new WeakRef(p)); return p;
};
const make = (kind, n, names) => { const at = calloc(1, HEAD + 16 * n); put8(at, kind); put8(at + 8, n); put8(at + 16, names); return from(at) };
N.sharedName = (v) => { const at = addresses.get(v); return at && (at8(at) === 1 ? 'SharedArray' : 'SharedStruct') }; N.sharedAddress = (v) => addresses.get(v); N.sharedFrom = from;
const define = (name, f) => Object.defineProperty(globalThis, name, { value: f, writable: true, enumerable: false, configurable: true });
const isOf = (kind) => (v) => { const at = addresses.get(v); return at !== undefined && at8(at) === kind };
define('SharedArray', function SharedArray(n) {
  if (!new.target) throw new TypeError("Constructor SharedArray requires 'new'"); n = Math.trunc(Number(n)) || 0; if (n < 0 || n > 16382) throw new RangeError('SharedArray length out of range'); return make(1, n, 0);
});
define('SharedStructType', function SharedStructType(fields) {
  if (!new.target) throw new TypeError("Constructor SharedStructType requires 'new'"); if (fields === null || typeof fields !== 'object') throw new TypeError(`${String(fields)} is not an object`);
  const names = Array.from(fields, String); if (names.length > 999) throw new RangeError('Struct field count out of range'); if (new Set(names).size !== names.length) throw new TypeError('Duplicate field name in struct type');
  const at = text(names), Struct = function() { if (!new.target) throw new TypeError('Constructor requires \'new\''); return make(2, names.length, at) }; Object.defineProperty(Struct, 'name', { value: '' }); Object.defineProperty(Struct, Symbol.hasInstance, { value: (v) => isOf(2)(v) && at8(addresses.get(v) + 16) === at }); return Struct;
});
Object.defineProperty(SharedArray, 'isSharedArray', { value: isOf(1), writable: true, configurable: true }); Object.defineProperty(SharedStructType, 'isSharedStruct', { value: isOf(2), writable: true, configurable: true });
