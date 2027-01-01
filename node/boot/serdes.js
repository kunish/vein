// The format V8 writes values in, version 15.
const say = (Type, m) => new Type(m), t = (c) => c.charCodeAt(0);
const VIEWS = { Int8Array: 'b', Uint8Array: 'B', Uint8ClampedArray: 'C', Int16Array: 'w', Uint16Array: 'W', Int32Array: 'd', Uint32Array: 'D', Float32Array: 'f', Float64Array: 'F', BigInt64Array: 'q', BigUint64Array: 'Q', Float16Array: 'h', DataView: '?' };
const ERRORS = { EvalError: 'E', RangeError: 'R', ReferenceError: 'F', SyntaxError: 'S', TypeError: 'T', URIError: 'U' }, FLAGS = { g: 1, i: 2, m: 4, y: 8, u: 16, s: 32, l: 64, d: 128, v: 256 };
const swap = (o) => Object.fromEntries(Object.entries(o).map(([a, b]) => [b, a])), VIEW_OF = swap(VIEWS), ERROR_OF = swap(ERRORS);
const f64 = new Float64Array(1), f8 = new Uint8Array(f64.buffer);
const short = (o) => typeof o === 'function' ? Function.prototype.toString.call(o) : typeof o === 'symbol' ? String(o) : Array.isArray(o) ? '[object Array]' : `#<${o?.constructor?.name || 'Object'}>`;
const boxed = (o) => { for (const T of [Number, String, Boolean, BigInt, Symbol]) try { T.prototype.valueOf.call(o); return T.name } catch {} };
const copy = (b) => { const c = new Uint8Array(b.length); c.set(b); return c };
const isHost = (o) => o instanceof N.AsyncWrap || o[N.kBlob] !== undefined || N.isExternal(o);
class Writer {
  b = new Uint8Array(64); n = 0; ids = new Map(); transfers = new Map(); asHost = false;
  constructor(owner) { this.owner = owner }
  room(k) { if (this.n + k > this.b.length) { const b = new Uint8Array(Math.max(this.b.length * 2, this.n + k)); b.set(this.b); this.b = b } }
  byte(x) { this.room(1); this.b[this.n++] = x } raw(x) { this.room(x.length); this.b.set(x, this.n); this.n += x.length }
  varint(x) { while (x >= 128) { this.byte(x % 128 | 128); x = Math.floor(x / 128) } this.byte(x) }
  double(x) { f64[0] = x; this.raw(f8) }
  text(s) { if (/^[\0-\xff]*$/.test(s)) { this.byte(t('"')); this.varint(s.length); this.raw(new Uint8Array(%%bufBytes(s, 4))) } else { const n = s.length * 2; let w = 1; for (let k = n; k >= 128; k = Math.floor(k / 128)) w++; if (this.n + 1 + w & 1) this.byte(0); this.byte(t('c')); this.varint(n); this.raw(new Uint8Array(%%bufBytes(s, 3))) } }
  big(x) { const neg = x < 0n; if (neg) x = -x; const d = []; while (x) { for (let i = 0; i < 8; i++) { d.push(Number(x & 255n)); x >>= 8n } } this.varint(d.length * 2 + (neg ? 1 : 0)); this.raw(d) }
  fail(o) { throw this.owner._getDataCloneError(`${short(o)} could not be cloned.`) }
  value(v) {
    switch (typeof v) {
      case 'undefined': return this.byte(t('_')); case 'boolean': return this.byte(t(v ? 'T' : 'F'));
      case 'number': if ((v | 0) === v && !Object.is(v, -0)) { this.byte(t('I')); return this.varint(v < 0 ? -v * 2 - 1 : v * 2) } this.byte(t('N')); return this.double(v);
      case 'bigint': this.byte(t('Z')); return this.big(v); case 'string': return this.text(v); case 'object': return v === null ? this.byte(t('0')) : this.object(v); default: this.fail(v);
    }
  }
  props(o, keys) { let n = 0; for (const k of keys) { if (!Object.prototype.propertyIsEnumerable.call(o, k)) continue; const i = +k; this.value(String(i) === k && (i | 0) === i && i >= 0 ? i : k); this.value(o[k]); n++ } return n }
  object(o) {
    const view = ArrayBuffer.isView(o); if (view && !this.asHost && !this.ids.has(o) && !this.ids.has(o.buffer)) this.value(o.buffer);
    const seen = this.ids.get(o); if (seen !== undefined) { this.byte(t('^')); return this.varint(seen) } this.ids.set(o, this.ids.size);
    let kind = %%kind(o); if (kind === 'Boxed') kind = boxed(o);
    if (view) { if (this.asHost) return this.host(o); this.byte(t('V')); this.byte(t(VIEWS[kind === 'DataView' ? kind : o[Symbol.toStringTag]])); this.varint(o.byteOffset); this.varint(o.byteLength); return this.varint(0) }
    switch (kind) {
      case 'Array': {
        const n = o.length; let dense = true; for (let i = 0; i < n; i++) if (!(i in o) || !Object.hasOwn(o, i)) { dense = false; break }
        if (dense) { this.byte(t('A')); this.varint(n); for (let i = 0; i < n; i++) this.value(o[i]); const k = this.props(o, Object.keys(o).slice(n)); this.byte(t('$')); this.varint(k); return this.varint(n) }
        this.byte(t('a')); this.varint(n); const k = this.props(o, Object.keys(o)); this.byte(t('@')); this.varint(k); return this.varint(n);
      }
      case 'Date': this.byte(t('D')); return this.double(o.valueOf());
      case 'Number': this.byte(t('n')); return this.double(Number.prototype.valueOf.call(o)); case 'Boolean': return this.byte(t(Boolean.prototype.valueOf.call(o) ? 'y' : 'x')); case 'BigInt': this.byte(t('z')); return this.big(BigInt.prototype.valueOf.call(o)); case 'String': this.byte(t('s')); return this.text(String.prototype.valueOf.call(o)); case 'Symbol': return this.fail(o);
      case 'RegExp': { this.byte(t('R')); this.text(o.source); let f = 0; for (const c of o.flags) f |= FLAGS[c]; return this.varint(f) }
      case 'Map': { const l = []; Map.prototype.forEach.call(o, (v, k) => l.push(k, v)); this.byte(t(';')); for (const x of l) this.value(x); this.byte(t(':')); return this.varint(l.length) }
      case 'Set': { const l = []; Set.prototype.forEach.call(o, (v) => l.push(v)); this.byte(t('\'')); for (const x of l) this.value(x); this.byte(t(',')); return this.varint(l.length) }
      case 'SharedArrayBuffer': { const f = this.owner._getSharedArrayBufferId; if (typeof f !== 'function') throw this.owner._getDataCloneError('#<SharedArrayBuffer> could not be cloned.'); const id = f.call(this.owner, o); this.byte(t('u')); return this.varint(id >>> 0) }
      case 'ArrayBuffer': { if (%%isShared(o)) { const f = this.owner._getSharedArrayBufferId; if (typeof f !== 'function') throw this.owner._getDataCloneError('#<SharedArrayBuffer> could not be cloned.'); const id = f.call(this.owner, o); this.byte(t('u')); return this.varint(id >>> 0) }
        const tid = this.transfers.get(o); if (tid !== undefined) { this.byte(t('t')); return this.varint(tid) } if (o.detached) throw this.owner._getDataCloneError('An ArrayBuffer is detached and could not be cloned.'); this.byte(t(o.resizable ? '~' : 'B')); this.varint(o.byteLength); if (o.resizable) this.varint(o.maxByteLength); return this.raw(new Uint8Array(o)) }
      case 'Function': case 'Native': case 'Bound': case 'Promise': case 'WeakMap': case 'WeakSet': case 'Generator': case 'Proxy': return this.fail(o);
    }
    if (typeof o === 'function') return this.fail(o);
    if (%%isError(o)) { this.byte(t('r')); const n = ERRORS[o.name]; if (n) this.byte(t(n)); const m = Object.getOwnPropertyDescriptor(o, 'message'); if (m && 'value' in m) { this.byte(t('m')); this.text(String(m.value)) } const c = Object.getOwnPropertyDescriptor(o, 'cause'); if (c && 'value' in c) { this.byte(t('c')); this.value(c.value) } const s = o.stack; if (typeof s === 'string') { this.byte(t('s')); this.text(s) } return this.byte(t('.')) }
    if (isHost(o)) return this.host(o);
    this.byte(t('o')); const n = this.props(o, Object.keys(o)); this.byte(t('{')); this.varint(n);
  }
  host(o) { this.byte(t('\\')); const f = this.owner._writeHostObject; if (typeof f !== 'function') this.fail(o); f.call(this.owner, o) }
}
const bad = () => say(Error, 'Unable to deserialize cloned data.');
class Reader {
  at = 0; version = 0; made = []; buffers = new Map(); constructor(owner, b) { this.owner = owner; this.b = b; this.dv = new DataView(b.buffer, b.byteOffset, b.byteLength) }
  byte() { if (this.at >= this.b.length) throw bad(); return this.b[this.at++] } tag() { let c; do c = this.byte(); while (c === 0); return String.fromCharCode(c) }
  peek() { let i = this.at; while (this.b[i] === 0) i++; return i < this.b.length ? String.fromCharCode(this.b[i]) : '' }
  varint() { let r = 0, s = 1; for (;;) { const x = this.byte(); r += (x & 127) * s; s *= 128; if (x < 128) return r % 4294967296 } }
  double() { if (this.at + 8 > this.b.length) throw bad(); const x = this.dv.getFloat64(this.at, true); this.at += 8; return x }
  take(n) { if (n > this.b.length - this.at) throw bad(); const x = this.b.subarray(this.at, this.at + n); this.at += n; return x }
  keep(o) { this.made.push(o); return o }
  big() { const h = this.varint(), d = this.take(h >>> 1); let x = 0n; for (let i = d.length - 1; i >= 0; i--) x = x << 8n | BigInt(d[i]); return h & 1 ? -x : x }
  text(c = this.tag()) { const n = this.varint(), d = this.take(n); if (c === '"') return N.text(d, 0, n, 4); if (c === 'c') return N.text(d, 0, n, 3); if (c === 'S') return N.text(d, 0, n, 1); throw bad() }
  props(o, end) { let n = 0; for (;;) { if (this.peek() === end) { this.tag(); return n } const k = this.value(); if (typeof k !== 'string' && typeof k !== 'number') throw bad(); const v = this.value(); Object.defineProperty(o, k, { value: v, writable: true, enumerable: true, configurable: true }); n++ } }
  value() { const v = this.one(); if ((v instanceof ArrayBuffer || v instanceof SharedArrayBuffer) && this.peek() === 'V') { this.tag(); return this.view(v) } return v }
  view(b) { const name = VIEW_OF[String.fromCharCode(this.byte())], at = this.varint(), n = this.varint(); if (this.version >= 14) this.varint(); if (!name || at > b.byteLength || n > b.byteLength - at) throw bad(); const C = globalThis[name], w = name === 'DataView' ? 1 : C.BYTES_PER_ELEMENT; if (at % w || n % w) throw bad(); return this.keep(new C(b, at, n / w)) }
  one() {
    const c = this.tag();
    switch (c) {
      case '_': return undefined; case '0': return null; case 'T': return true; case 'F': return false; case 'I': { const x = this.varint(); return x & 1 ? -((x + 1) / 2) : x / 2 } case 'U': return this.varint(); case 'N': return this.double(); case 'Z': return this.big(); case '"': case 'c': case 'S': return this.text(c);
      case '?': this.varint(); return this.one(); case '^': { const i = this.varint(); if (i >= this.made.length) throw bad(); const o = this.made[i]; return o }
      case 'o': { const o = this.keep({}), n = this.props(o, '{'); if (this.varint() !== n) throw bad(); return o }
      case 'A': { const n = this.varint(); if (n > this.b.length - this.at) throw bad(); const a = this.keep([]); a.length = n; for (let i = 0; i < n; i++) { if (this.peek() === '-') { this.tag(); continue } const v = this.value(); if (this.version < 11 && v === undefined) continue; a[i] = v } const k = this.props(a, '$'); if (this.varint() !== k || this.varint() !== n) throw bad(); return a }
      case 'a': { const n = this.varint(), a = this.keep([]); a.length = n; const k = this.props(a, '@'); if (this.varint() !== k || this.varint() !== n) throw bad(); return a }
      case 'D': return this.keep(new Date(this.double())); case 'y': return this.keep(new Boolean(true)); case 'x': return this.keep(new Boolean(false)); case 'n': return this.keep(new Number(this.double())); case 'z': return this.keep(Object(this.big())); case 's': return this.keep(new String(this.text()));
      case 'R': { const s = this.text(), f = this.varint(); let fl = ''; for (const k in FLAGS) if (f & FLAGS[k]) fl += k; return this.keep(new RegExp(s, fl)) }
      case ';': { const m = this.keep(new Map()); let n = 0; while (this.peek() !== ':') { const k = this.value(); Map.prototype.set.call(m, k, this.value()); n += 2 } this.tag(); if (this.varint() !== n) throw bad(); return m }
      case '\'': { const m = this.keep(new Set()); let n = 0; while (this.peek() !== ',') { Set.prototype.add.call(m, this.value()); n++ } this.tag(); if (this.varint() !== n) throw bad(); return m }
      case 'B': { const n = this.varint(); return this.keep(copy(this.take(n)).buffer) } case '~': { const n = this.varint(), max = this.varint(); if (n > max) throw bad(); const b = new ArrayBuffer(n, { maxByteLength: max }); new Uint8Array(b).set(this.take(n)); return this.keep(b) }
      case 't': case 'u': { const b = this.buffers.get(this.varint()); if (!b) throw bad(); return this.keep(b) }
      case 'r': { let C = Error, m, cause, has = false, stack; const e = Object.create(Error.prototype); const at = this.made.length; this.keep(e); for (;;) { const k = String.fromCharCode(this.varint()); if (k === '.') break; if (k === 'm') m = this.text(); else if (k === 's') stack = this.text(); else if (k === 'c') { has = true; cause = this.value() } else if (ERROR_OF[k]) C = globalThis[ERROR_OF[k]]; else throw bad() } const x = new C(m, has ? { cause } : undefined); Object.defineProperty(x, 'stack', { value: stack, writable: true, configurable: true, enumerable: false }); return this.made[at] = x }
      case '\\': { const at = this.made.length; this.keep(undefined); const f = this.owner._readHostObject; if (typeof f !== 'function') throw bad(); const o = f.call(this.owner); if (o === null || typeof o !== 'object' && typeof o !== 'function') throw new TypeError('readHostObject must return an object'); return this.made[at] = o }
    }
    throw bad();
  }
}
const w = new WeakMap(), of = (o) => { const x = w.get(o); if (!x) throw new TypeError('Illegal invocation'); return x };
const need = (C, name) => { if (!C) throw N.codeError(TypeError, 'ERR_CONSTRUCT_CALL_REQUIRED', `Class constructor ${name} cannot be invoked without 'new'`) };
const num = (v) => +v >>> 0;
function Serializer() { need(new.target, 'Serializer'); w.set(this, new Writer(this)) }
function Deserializer(buffer) { need(new.target, 'Deserializer'); if (!ArrayBuffer.isView(buffer)) throw N.codeError(TypeError, 'ERR_INVALID_ARG_TYPE', 'buffer must be a TypedArray or a DataView'); this.buffer = buffer; w.set(this, new Reader(this, N.bytes(buffer))) }
const wrong = 'arrayBuffer must be an ArrayBuffer';
Object.assign(Serializer.prototype, {
  writeHeader() { const x = of(this); x.byte(255); x.byte(15) }, writeValue(v) { of(this).value(v); return true }, releaseBuffer() { const x = of(this), b = x.b.slice(0, x.n); x.b = new Uint8Array(64); x.n = 0; return N.buffer(b) },
  transferArrayBuffer(id, b) { id = num(id); if (!(b instanceof ArrayBuffer) || %%isShared(b)) throw N.codeError(TypeError, 'ERR_INVALID_ARG_TYPE', wrong); of(this).transfers.set(b, id) },
  writeUint32(v) { of(this).varint(num(v)) }, writeUint64(hi, lo) { const x = of(this); let v = BigInt(num(hi)) << 32n | BigInt(num(lo)); while (v >= 128n) { x.byte(Number(v & 127n) | 128); v >>= 7n } x.byte(Number(v)) }, writeDouble(v) { of(this).double(+v) },
  writeRawBytes(b) { if (!ArrayBuffer.isView(b)) throw N.codeError(TypeError, 'ERR_INVALID_ARG_TYPE', 'source must be a TypedArray or a DataView'); of(this).raw(N.bytes(b)) }, _setTreatArrayBufferViewsAsHostObjects(v) { of(this).asHost = !!v },
});
const failing = (name, f) => { try { return f() } catch { throw new Error(`${name}() failed`) } };
Object.assign(Deserializer.prototype, {
  readHeader() { const x = of(this); if (x.b[x.at] === 255) { x.at++; x.version = x.varint(); if (x.version > 15) throw new Error('Unable to deserialize cloned data due to invalid or unsupported version.') } return true },
  readValue() { return of(this).value() }, getWireFormatVersion() { return of(this).version },
  transferArrayBuffer(id, b) { id = num(id); if (!(b instanceof ArrayBuffer || b instanceof SharedArrayBuffer)) throw N.codeError(TypeError, 'ERR_INVALID_ARG_TYPE', wrong + ' or SharedArrayBuffer'); of(this).buffers.set(id, b) },
  readUint32() { return failing('ReadUint32', () => of(this).varint()) }, readUint64() { return failing('ReadUint64', () => { const x = of(this); let v = 0n, s = 0n; for (;;) { const c = x.byte(); v |= BigInt(c & 127) << s; s += 7n; if (c < 128) break } return [Number(v >> 32n & 0xffffffffn), Number(v & 0xffffffffn)] }) },
  readDouble() { return failing('ReadDouble', () => of(this).double()) }, _readRawBytes(n) { return failing('ReadRawBytes', () => { const x = of(this), at = x.at; x.take(Number(n)); return at }) },
});
for (const C of [Serializer, Deserializer]) Object.defineProperty(C, 'prototype', { writable: false });
return { Serializer, Deserializer };
