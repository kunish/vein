// Typed arrays, over bytes the machine holds.
// What BigInt.asIntN makes of a value first, which is stricter than BigInt(): no numbers.
const toBig = ((f) => (v: any) => f(9007199254740991, v))(BigInt.asIntN)
const TYPES = ["Int8Array", "Uint8Array", "Uint8ClampedArray", "Int16Array", "Uint16Array", "Int32Array", "Uint32Array", "Float32Array", "Float64Array", "BigInt64Array", "BigUint64Array", "Float16Array"]
const SIZES = [1, 1, 1, 2, 2, 4, 4, 4, 8, 8, 8, 2], big = (t: number) => t === 9 || t === 10
const moved = (b: any, n: any, keep: boolean) => {
  const size = b.byteLength, want = n === U ? size : toInt(n), what = `ArrayBuffer.prototype.transfer${keep ? "" : "ToFixedLength"}`
  if (%%bufferMode(b) === 1) throw new TypeError(`Method ${what} called on incompatible receiver ` + %%short(b))
  if (%%bufferMode(b) === 2) throw new TypeError(`Cannot perform ${what} on a detached ArrayBuffer`)
  if (%%wasmOwned(b)) throw new TypeError("ArrayBuffer is not detachable and could not be cloned.")
  const max = keep ? %%bufferMax(b) : U, part = %%bufferSlice(b, 0, Math.min(size, want)); if (max === U && want <= size) { %%detach(b); return part }
  const out = max === U ? new ArrayBuffer(want) : new ArrayBuffer(want, { maxByteLength: max }); new Uint8Array(out).set(new Uint8Array(part)); %%detach(b); return out
}
%%def(ArrayBuffer, { isView(v) { return %%typedInfo(v) !== U || %%viewParts(v) !== U } })
%%def(ArrayBuffer.prototype, {
  get byteLength() { const n = %%bufferSize(this); if (n === U) throw new TypeError("Method ArrayBuffer.prototype.byteLength called on incompatible receiver " + %%short(this)); return n },
  get maxByteLength() { const n = %%bufferSize(this); if (n === U || %%bufferMode(this) === 1) throw new TypeError("Method ArrayBuffer.prototype.maxByteLength called on incompatible receiver " + %%short(this)); return %%bufferMode(this) === 2 ? 0 : %%bufferMax(this) ?? n }, get resizable() { return %%bufferMax(this) !== U }, get detached() { return %%bufferMode(this) === 2 },
  resize(n) { const max = %%bufferMax(this); if (max === U || %%bufferMode(this) === 1) throw new TypeError("Method ArrayBuffer.prototype.resize called on incompatible receiver " + %%short(this)); n = toInt(n); if (%%bufferMode(this) === 2) throw new TypeError("Cannot perform ArrayBuffer.prototype.resize on a detached ArrayBuffer"); if (n < 0 || n > max) throw new RangeError("ArrayBuffer.prototype.resize: Invalid length parameter"); %%bufferResize(this, n) },
  transfer(n) { return moved(this, n, true) },
  transferToFixedLength(n) { return moved(this, n, false) },
  slice(from, to) { if (%%bufferMode(this) === 2) throw new TypeError("Cannot perform ArrayBuffer.prototype.slice on a detached ArrayBuffer"); return %%bufferSlice(this, from, to) },
})
const TypedArray: any = { TypedArray: function () { throw new TypeError("Abstract class TypedArray not directly constructable") } }.TypedArray
Object.defineProperty(TypedArray, "prototype", { value: %%protoOf(28), writable: false }); hidden(%%protoOf(28), "constructor", TypedArray)
const NAMED = new Set(["at", "join", "slice", "sort", "subarray", "toLocaleString", "toReversed", "toSorted"])
const info = (o: any, name = "") => { const i = %%typedInfo(o); if (i === U) throw new TypeError(NAMED.has(name) ? `Method %TypedArray%.prototype.${name} called on incompatible receiver ${%%short(o)}` : "this is not a typed array."); return i }
const PARTS = ["", "%TypedArray%.prototype.buffer", "TypedArray.prototype.byteOffset", "TypedArray.prototype.length", "TypedArray.prototype.byteLength"]
const part = (o: any, k: number) => { const v = %%typedPart(o, k); if (v === U) throw new TypeError(`Method get ${PARTS[k]} called on incompatible receiver ${%%short(o)}`); return v }
// For what goes over the elements: there must still be some to go over.
const live = (o: any, name: string) => { const i = info(o, name); if (i[3] === 0 && %%bufferMode(i[1]) === 2) throw new TypeError(`Cannot perform %TypedArray%.prototype.${name} on a detached ArrayBuffer`); return i }
const make = (t: number, n: number) => new (global as any)[TYPES[t]](n)
const typed = (r: any, name: string) => { const i = %%typedInfo(r); if (i === U) throw new TypeError(`Method %TypedArray%.prototype.${name} called on incompatible receiver ${%%short(r)}`); return i }
const similar = (o: any, n: number, name: string, C?: any) => { const t = info(o)[0], D = global[TYPES[t]]; C ??= speciesOf(o, D); const r = new C(n); if (C === D) return r
  const i = typed(r, name); if (i[3] < n) throw new TypeError("Derived TypedArray constructor created an array which was too small"); if (name === "slice" && big(t) !== big(i[0])) throw new TypeError("Cannot mix BigInt and other types, use explicit conversions"); return r }
// As V8 sorts typed arrays: halves, turn and turn about between two copies of the items.
const mergeSort = (from: any[], lo: number, hi: number, to: any[], f: any) => {
  const mid = lo + (hi - lo >> 1); if (mid - lo > 1) mergeSort(to, lo, mid, from, f); if (hi - mid > 1) mergeSort(to, mid, hi, from, f)
  for (let i = lo, j = mid, k = lo; k < hi; k++) to[k] = i < mid && (j >= hi || !(+f(from[i], from[j]) > 0)) ? from[i++] : from[j++]
}
const typedProto: any = %%protoOf(28), plainArray = Array.prototype, joinOf = plainArray.join
// What the machine leaves of its own methods: conversions, other classes, mistakes.
const typeds: any = %%typeds = {
  subarray(from, to) { if (%%typedPart(this, 0) === U) info(this, "subarray"); const t = part(this, 0), b = part(this, 1), off = part(this, 2), n = part(this, 3), i = relative(from, n, 0), j = relative(to, n, n); const C = speciesOf(this, global[TYPES[t]]); const r = new C(b, off + i * SIZES[t], Math.max(j - i, 0)); if (C !== global[TYPES[t]]) typed(r, "subarray"); return r },
  set(src, at = 0) { if (%%typedPaste(this, src, at)) return; live(this, "set"); at = toInt(at); if (at < 0) throw new RangeError("offset is out of bounds"); if (src == null) throw new TypeError("Cannot convert undefined or null to object"); const a = Object(src), from = %%typedPart(a, 0); if (from !== U && %%bufferMode(part(a, 1)) === 2) throw new TypeError("Cannot perform %TypedArray%.prototype.set on a detached ArrayBuffer"); const n = from !== U ? part(a, 3) : toLength(a.length); if (at + n > part(this, 3)) throw new RangeError("offset is out of bounds"); if (from !== U && big(from) !== big(part(this, 0))) throw new TypeError("Cannot mix BigInt and other types, use explicit conversions"); if (%%typedInfo(a)?.[1] === this.buffer) { const c = a.slice(); %%typedCopy(this, at, c, 0, n) } else if (%%typedInfo(a) || Array.isArray(a)) %%typedCopy(this, at, a, 0, n); else for (let i = 0; i < n; i++) this[at + i] = a[i] },
  slice(from, to) { const n = live(this, "slice")[3], i = relative(from, n, 0), j = relative(to, n, n), c = Math.max(j - i, 0), D = global[TYPES[part(this, 0)]], C = speciesOf(this, D); if (c && C === D) { const r = %%typedCut(this, i, j, D); if (r !== U) return r } const out = similar(this, c, "slice", C); if (c) { live(this, "slice"); %%typedCopy(out, 0, this, i, i + c) } return out },
  fill(v, from, to) { const [t, , , n] = live(this, "fill"); v = big(t) ? toBig(v) : +v; %%typedFill(this, v, relative(from, n, 0), relative(to, n, n)); return this },
  sort(f) { if (f !== U && typeof f !== "function") throw new TypeError(`The comparison function must be either a function or undefined: ${%%short(f)}`); const n = live(this, "sort")[3], a = Array.from(this); if (f === U) { if (!%%sortNumbers(a, false)) sortInPlace(a, (x: any, y: any) => x < y ? -1 : x > y ? 1 : x !== x ? (y !== y ? 0 : 1) : y !== y ? -1 : Object.is(x, y) ? 0 : Object.is(x, -0) ? -1 : 0) } else if (n > 1) mergeSort(a.slice(), 0, n, a, f); for (let i = 0; i < n; i++) this[i] = a[i]; return this },
}
%%def(typedProto, {
  get length() { return part(this, 3) }, get byteOffset() { return part(this, 2) }, get buffer() { return part(this, 1) }, get byteLength() { return part(this, 4) },
  map(f, t) { const n = live(this, "map")[3], out = similar(this, n, "map"); callable(f); for (let i = 0; i < n; i++) out[i] = f.call(t, this[i], i, this); return out },
  filter(f, t) { const n = live(this, "filter")[3], keep = []; callable(f); for (let i = 0; i < n; i++) { const v = this[i]; if (f.call(t, v, i, this)) keep.push(v) } const out = similar(this, keep.length, "filter"); for (let i = 0; i < keep.length; i++) out[i] = keep[i]; return out },
  reverse() { const n = live(this, "reverse")[3]; for (let i = 0, j = n - 1; i < j; i++, j--) { const v = this[i]; this[i] = this[j]; this[j] = v } return this },
  toReversed() { return make(live(this, "toReversed")[0], 0).constructor.from(this).reverse() },
  toSorted(f) { if (f !== U) callable(f); return make(live(this, "toSorted")[0], 0).constructor.from(this).sort(f) },
  with(i, v) { const n = live(this, "with")[3], k = toInt(i), at = k < 0 ? n + k : k; if (at < 0 || at >= n) throw new RangeError("Invalid typed array index"); const out = make(info(this)[0], 0).constructor.from(this); out[at] = v; return out },
  copyWithin(target, start, end) {
    const n = live(this, "copyWithin")[3], to = relative(target, n, 0), from = relative(start, n, 0), count = Math.min(relative(end, n, n) - from, n - to)
    // The arguments may have changed the buffer while they were turned into numbers.
    if (count > 0) { const now = live(this, "copyWithin")[3], k = Math.min(count, now - from, now - to); if (k > 0) %%typedCopy(this, to, this, from, from + k) }
    return this
  },
  at(i) { live(this, "at"); return plainArray.at.call(this, i) },
  join(sep = ",") { const n = live(this, "join")[3], l: any[] = []; let t = sep; if (typeof sep === "string") { const s = %%typedJoin(this, sep); if (s !== U) return s } else t = `${sep}`; for (let i = 0; i < n; i++) l.push(this[i]); return joinOf.call(l, t) },
})
for (const [k, i] of [["buffer", 1], ["byteOffset", 2], ["length", 3], ["byteLength", 4]] as any) %%lengthGetter(Object.getOwnPropertyDescriptor(typedProto, k).get, 16 + i)
for (const k of ["forEach", "some", "every", "find", "findIndex", "findLast", "findLastIndex", "reduce", "reduceRight", "toLocaleString"]) {
  const f = plainArray[k]; %%def(typedProto, { [k](...args) { live(this, k); return f.apply(this, args) } }); Object.defineProperty(typedProto[k], "length", { value: f.length, configurable: true })
}
for (const k of ["indexOf", "lastIndexOf", "includes", "keys", "values", "entries"]) { const f = plainArray[k]; typeds[k] = { [k](...args) { live(this, k); return f.apply(this, args) } }[k] }
hidden(typedProto, Symbol.iterator, typedProto.values); hidden(typedProto, "toString", plainArray.toString)
Object.defineProperty(typedProto, Symbol.toStringTag, { get: { "get [Symbol.toStringTag]"() { return %%typedTag(this) } }["get [Symbol.toStringTag]"], enumerable: false, configurable: true })
const own = new Set(), ownHas = Set.prototype.has
/// What somebody's constructor gave for `from` and `of`: it has to be a typed array with room for all of it.
const madeFor = (out: any, n: number, name: string) => { if (%%typedInfo(out) === U) throw new TypeError(`Method %TypedArray%.${name} called on incompatible receiver ${%%short(out)}`); if (%%typedPart(out, 3) < n) throw new TypeError("Derived TypedArray constructor created an array which was too small"); return out }
%%def(TypedArray, {
  from(src, f, t) { if (f === U) { const r = %%typedFrom(this, src); if (r !== U) return r } if (!%%isCtor(this)) throw new TypeError(`${%%short(this)} is not a constructor`); if (f === U && ownHas.call(own, this)) { const all = %%itemsOf(src, true); if (all) return new this(all) } if (f !== U) callable(f); if (src != null && src[Symbol.iterator] != null && typeof src[Symbol.iterator] !== "function") throw new TypeError("%TypedArray%.from requires that the property of the first argument, items[Symbol.iterator], when exists, be a function"); if (src == null) throw new TypeError(`${src === null ? "object null" : "undefined"} is not iterable (cannot read property Symbol(Symbol.iterator))`); const a = Array.from(src, f, t), out = madeFor(new this(a.length), a.length, "from"); for (let i = 0; i < a.length; i++) out[i] = a[i]; return out },
  of(...items) { if (!%%isCtor(this)) throw new TypeError(`${%%short(this)} is not a constructor`); const out = madeFor(new this(items.length), items.length, "of"); for (let i = 0; i < items.length; i++) out[i] = items[i]; return out },
})
Object.defineProperty(TypedArray, Symbol.species, { get: getOf(Array, Symbol.species), enumerable: false, configurable: true })
const givenBy = (a: any) => { const f = a[Symbol.iterator]; if (f != null && typeof f !== "function") throw new TypeError("TypedArray's constructor requires that the property of the first argument, items[Symbol.iterator], when exists, be a function"); return f == null ? a : Array.from({ [Symbol.iterator]: () => f.call(a) } as any) }
TYPES.forEach((name, t) => {
  const size = SIZES[t]
  const C: any = { [name]: function (this: any, a, at, n) {
    if (new.target === U) throw new TypeError(`Constructor ${name} requires 'new'`)
    if (!isObject(a)) { const x = a === U ? 0 : toInt(a); if (x < 0 || x * size > 9007199254740991) throw new RangeError(`Invalid typed array length: ${a}`); return %%typedMake(t, x, new.target) ?? %%typedNew(t, new ArrayBuffer(x * size), 0, x, new.target) }
    const quick = %%typedView(t, a, at, n, new.target); if (quick !== U) return quick
    const whole = %%bufferSize(a); %%viewed(a, true)
    if (whole !== U) {
      const off = toInt(at)
      if (off < 0) throw new RangeError(`Start offset ${off} is outside the bounds of the buffer`)
      if (off % size) throw new RangeError(`start offset of ${name} should be a multiple of ${size}`)
      if (n !== U) n = toInt(n)
      if (%%bufferMode(a) === 2) throw new TypeError("Cannot perform Construct on a detached ArrayBuffer")
      if (n === U && %%bufferMax(a) !== U) { if (off > whole) throw new RangeError(`Start offset ${off} is outside the bounds of the buffer`); return %%track(%%typedNew(t, a, off, Math.floor((whole - off) / size), new.target)) }
      if (n === U) { if (whole % size) throw new RangeError(`byte length of ${name} should be a multiple of ${size}`); if (off > whole) throw new RangeError(`Start offset ${off} is outside the bounds of the buffer`); n = (whole - off) / size }
      else { n = toInt(n) + 0; if (n > 0 && off > whole && (off > 9007199254740991)) throw new RangeError(`Start offset ${off} is outside the bounds of the buffer`); if (n < 0 || off + n * size > whole) throw new RangeError(`Invalid typed array length: ${n}`) }
      return %%typedNew(t, a, off, n, new.target)
    }
    const from = %%typedInfo(a)
    if (from !== U && big(from[0]) !== big(t)) throw new TypeError("Cannot mix BigInt and other types, use explicit conversions")
    const src = from !== U ? a : %%itemsOf(a, true) ?? givenBy(a), len = from !== U ? from[3] : toLength(src.length)
    const o = %%typedMake(t, len, new.target) ?? %%typedNew(t, new ArrayBuffer(len * size), 0, len, new.target)
    if (from !== U || Array.isArray(src)) %%typedCopy(o, 0, src, 0, len); else for (let i = 0; i < len; i++) o[i] = src[i]
    return o
  } }[name]
  %%lengthGetter(C, t + 1); own.add(C)
  Object.defineProperty(C, "length", { value: 3, configurable: true })
  Object.setPrototypeOf(C, TypedArray)
  const proto = Object.create(typedProto); Object.defineProperty(C, "prototype", { value: proto, writable: false }); hidden(proto, "constructor", C)
  for (const o of [C, proto]) Object.defineProperty(o, "BYTES_PER_ELEMENT", { value: size })
  hidden(global, name, C)
})
const view = (v: any, name: string, early = false) => { const i = %%viewParts(v); if (i === U) throw new TypeError(`Method ${name} called on incompatible receiver ${%%short(v)}`); if (!early && (i[3] || i[2] === 0 && %%bufferMode(i[0]) === 2)) throw new TypeError(`Cannot perform ${name} on a detached ArrayBuffer`); return i }
hidden(global, "DataView", class DataView {
  constructor(buffer: any, at?: any, n?: any) { const size = %%bufferSize(buffer); if (size === U) throw new TypeError("First argument to DataView constructor must be an ArrayBuffer"); const off = toInt(at) + 0; if (off < 0 || off > size) throw new RangeError(`Start offset ${at} is outside the bounds of the buffer`); if (buffer.detached) throw new TypeError("Cannot perform DataView constructor on a detached ArrayBuffer"); const len = n === U ? size - off : toInt(n); if (len < 0 || off + len > size) throw new RangeError(`Invalid DataView length ${n}`); if (Object.getPrototypeOf(this) === Object.prototype && new.target.prototype !== Object.prototype) Object.setPrototypeOf(this, global.DataView.prototype); %%viewInit(this, buffer, off, len); if (n === U && %%bufferMax(buffer) !== U) %%track(this) }
  get buffer() { return view(this, "get DataView.prototype.buffer", true)[0] } get byteOffset() { return view(this, "get DataView.prototype.byteOffset")[1] } get byteLength() { return view(this, "get DataView.prototype.byteLength")[2] }
})
%%lengthGetter(global.DataView, 13); hidden(global.DataView.prototype, "buffer", U); delete global.DataView.prototype.buffer
%%def(global.DataView.prototype, { get buffer() { return view(this, "get DataView.prototype.buffer", true)[0] } }); tag(global.DataView.prototype, "DataView")
const viewIndex = (i: any) => { const k = toInt(i); if (k < 0 || k > 9007199254740991) throw new RangeError("Offset is outside the bounds of the DataView"); return k }
const viewPlace = (v: any, i: any, t: number, what: string) => { view(v, `DataView.prototype.${what}`, true); const k = viewIndex(i), [b, off, len] = view(v, `DataView.prototype.${what}`); if (k < 0 || k + SIZES[t] > len) throw new RangeError("Offset is outside the bounds of the DataView"); return [b, off + k] }
const viewRead = (v: any, i: any, little: any, t: number, what: string) => { const [b, k] = viewPlace(v, i, t, what); return %%viewGet(b, k, t, !!little, true) }
const viewWrite = (v: any, i: any, x: any, little: any, t: number, what: string) => { if (%%viewSet(v, i, t, little, x)) return; view(v, `DataView.prototype.${what}`, true); viewIndex(i); x = big(t) ? toBig(x) : +x; const [b, k] = viewPlace(v, i, t, what); %%viewSet(b, k, t, !!little, x, true) }
%%def(global.DataView.prototype, {
  getInt8(i) { const r = %%viewAt(this, i, true, 0); return r !== U ? r : viewRead(this, i, true, 0, "getInt8") }, setInt8(i, v) { if (!%%viewPut(this, i, v, true, 0)) viewWrite(this, i, v, true, 0, "setInt8") },
  getUint8(i) { const r = %%viewAt(this, i, true, 1); return r !== U ? r : viewRead(this, i, true, 1, "getUint8") }, setUint8(i, v) { if (!%%viewPut(this, i, v, true, 1)) viewWrite(this, i, v, true, 1, "setUint8") },
  getInt16(i, little = U) { const r = %%viewAt(this, i, little, 3); return r !== U ? r : viewRead(this, i, little, 3, "getInt16") }, setInt16(i, v, little = U) { if (!%%viewPut(this, i, v, little, 3)) viewWrite(this, i, v, little, 3, "setInt16") },
  getUint16(i, little = U) { const r = %%viewAt(this, i, little, 4); return r !== U ? r : viewRead(this, i, little, 4, "getUint16") }, setUint16(i, v, little = U) { if (!%%viewPut(this, i, v, little, 4)) viewWrite(this, i, v, little, 4, "setUint16") },
  getInt32(i, little = U) { const r = %%viewAt(this, i, little, 5); return r !== U ? r : viewRead(this, i, little, 5, "getInt32") }, setInt32(i, v, little = U) { if (!%%viewPut(this, i, v, little, 5)) viewWrite(this, i, v, little, 5, "setInt32") },
  getUint32(i, little = U) { const r = %%viewAt(this, i, little, 6); return r !== U ? r : viewRead(this, i, little, 6, "getUint32") }, setUint32(i, v, little = U) { if (!%%viewPut(this, i, v, little, 6)) viewWrite(this, i, v, little, 6, "setUint32") },
  getFloat32(i, little = U) { const r = %%viewAt(this, i, little, 7); return r !== U ? r : viewRead(this, i, little, 7, "getFloat32") }, setFloat32(i, v, little = U) { if (!%%viewPut(this, i, v, little, 7)) viewWrite(this, i, v, little, 7, "setFloat32") },
  getFloat64(i, little = U) { const r = %%viewAt(this, i, little, 8); return r !== U ? r : viewRead(this, i, little, 8, "getFloat64") }, setFloat64(i, v, little = U) { if (!%%viewPut(this, i, v, little, 8)) viewWrite(this, i, v, little, 8, "setFloat64") },
  getBigInt64(i, little = U) { const r = %%viewGet(this, i, 9, little); return r !== U ? r : viewRead(this, i, little, 9, "getBigInt64") }, setBigInt64(i, v, little = U) { viewWrite(this, i, v, little, 9, "setBigInt64") },
  getBigUint64(i, little = U) { const r = %%viewGet(this, i, 10, little); return r !== U ? r : viewRead(this, i, little, 10, "getBigUint64") }, setBigUint64(i, v, little = U) { viewWrite(this, i, v, little, 10, "setBigUint64") },
  getFloat16(i, little = U) { const r = %%viewGet(this, i, 11, little); return r !== U ? r : viewRead(this, i, little, 11, "getFloat16") }, setFloat16(i, v, little = U) { viewWrite(this, i, v, little, 11, "setFloat16") }
})

// Dates: proleptic Gregorian, counted in days.
const DAY = 86400000, NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const daysTo = (y: number, m: number) => { y += Math.floor(m / 12); m = (m % 12 + 12) % 12; const a = m <= 1 ? y - 1 : y, era = Math.floor(a / 400), yoe = a - era * 400, doy = Math.floor((153 * (m + (m > 1 ? -2 : 10)) + 2) / 5); return era * 146097 + yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy - 719468 }
const civil = (days: number) => { const z = days + 719468, era = Math.floor(z / 146097), doe = z - era * 146097, yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365), doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100)), mp = Math.floor((5 * doy + 2) / 153), d = doy - Math.floor((153 * mp + 2) / 5) + 1, m = mp < 10 ? mp + 2 : mp - 10; return [yoe + era * 400 + (m <= 1 ? 1 : 0), m, d] }
const clip = (t: number) => Math.abs(t) <= 8.64e15 ? Math.trunc(t) + 0 : NaN
const makeTime = (y: number, mo: number, d: number, h: number, mi: number, s: number, ms: number) => { const all = y + mo + d + h + mi + s + ms; if (all !== all || Math.abs(all) === Infinity) return NaN; return (daysTo(Math.trunc(y), Math.trunc(mo)) + Math.trunc(d) - 1) * DAY + Math.trunc(h) * 3600000 + Math.trunc(mi) * 60000 + Math.trunc(s) * 1000 + Math.trunc(ms) }
const toLocal = (t: number) => t + %%zone(t) * 60000
const toUTC = (t: number) => %%toUTC(t)
const fields = (t: number) => { const days = Math.floor(t / DAY), r = t - days * DAY, [y, m, d] = civil(days); return [y, m, d, Math.floor(r / 3600000), Math.floor(r / 60000) % 60, Math.floor(r / 1000) % 60, r % 1000, ((days + 4) % 7 + 7) % 7] }
const pad = (n: number, w = 2) => String(n).padStart(w, "0")
const time = (d: any, what?: string) => { const t = %%dateIs(d); if (t === U) throw new TypeError(what === U ? "this is not a Date object." : `Method Date.prototype.${what} called on incompatible receiver ${%%short(d)}`); return t }
const year = (y: any) => { y = +y; const i = Math.trunc(y); return i >= 0 && i <= 99 ? 1900 + i : y }
const parseDate = (s: string): number => {
  const quick = %%dateParse(s); if (quick !== U) return quick
  let m = /^([+-]\d{6}|\d{4})(?:-(\d\d)(?:-(\d\d))?)?(?:[T ](\d\d):(\d\d)(?::(\d\d)(?:[.,](\d+))?)?)?\s*(Z|[+-]\d\d:?\d\d)?$/.exec(s)
  if (m && m[1] !== "-000000") {
    const [, y, mo = "01", d = "01", h, mi = "0", sec = "0", f = "", z] = m
    if (+mo < 1 || +mo > 12 || +d < 1 || +d > 31 || +(h ?? 0) > 24 || +mi > 59 || +sec > 59 || (+(h ?? 0) === 24 && (+mi || +sec || +f))) return NaN
    const t = makeTime(+y, +mo - 1, +d, +(h ?? 0), +mi, +sec, Math.trunc(+("0." + (f || "0")) * 1000 + 1e-7))
    if (z && z !== "Z") { const k = z.replace(":", ""); return clip(t - (k[0] === "-" ? -1 : 1) * (+k.slice(1, 3) * 60 + +k.slice(3)) * 60000) }
    return clip(z || h === U ? t : toUTC(t))
  }
  return looseDate(s)
}
const ZONES: any = { am: ["half", 0], pm: ["half", 12], ut: ["zone", 0], utc: ["zone", 0], gmt: ["zone", 0], z: ["zone", 0], est: ["zone", -5], edt: ["zone", -4], cst: ["zone", -6], cdt: ["zone", -5], mst: ["zone", -7], mdt: ["zone", -6], pst: ["zone", -8], pdt: ["zone", -7] }
/// Every other way to write a date, by the rules V8 has always used: numbers and words in any order.
const looseDate = (s: string): number => {
  const toks: any[] = [], re = /(\d+)|([a-z]+)|(\s+)|([^])/gi
  for (let m; (m = re.exec(s));) toks.push(m[1] ? { n: m[1].replace(/^0+/, "").length > 9 ? NaN : +m[1], len: m[1].length, d: m[1] } : m[2] ? { w: m[2].toLowerCase() } : m[3] ? { gap: true } : { c: m[4] })
  const END: any = {}, peek = () => toks[at] ?? END, symbol = (c: string) => peek().c === c && !!++at
  const day: number[] = [], clock: number[] = []
  let at = 0, month = 0, half: any, sign: any, zh: any, zm: any, seen = false
  const expects = (n: number) => (clock.length === 1 && n < 60) || (clock.length === 2 && n < 60) || (clock.length === 3 && n < 1000)
  const finish = (n: number) => { if (clock.length === 4) return false; clock.push(n); while (clock.length < 4) clock.push(0); return true }
  while (at < toks.length) {
    const t = toks[at++]
    if (t.n !== U) {
      const n = t.n; seen = true
      if (n !== n) return NaN
      if (symbol(":")) {
        if (peek().c === ":") { if (clock.length) return NaN; clock.push(n, 0) }
        else { if (clock.length === 4) return NaN; clock.push(n); if (peek().c === ".") at++ }
      } else if (peek().c === "." && ++at && expects(n)) {
        clock.push(n); if (peek().n === U) return NaN
        if (!finish(+toks[at++].d.slice(0, 3).padEnd(3, "0"))) return NaN
      } else if (zh !== U && zm === U && n < 60) zm = n
      else if (expects(n)) { finish(n); const p = peek(); if (!(p === END || p.gap || p.w === "z" || p.c === "+" || p.c === "-")) return NaN }
      else { if (day.length === 3) return NaN; day.push(n); symbol("-") }
    } else if (t.w) {
      const key = t.w.slice(0, 3), mo = MONTHS.findIndex((x) => x.toLowerCase() === key), z = t.w.length <= 3 && Object.hasOwn(ZONES, t.w) ? ZONES[t.w] : U
      if (z && z[0] === "half" && clock.length) half = z[1]
      else if (mo >= 0) { month = mo + 1; symbol("-") }
      else if (z && z[0] === "zone" && seen) { sign = z[1] < 0 ? -1 : 1; zh = Math.abs(z[1]); zm = 0 }
      else if (seen || peek().n !== U) return NaN
    } else if ((t.c === "+" || t.c === "-") && ((zh === 0 && zm === 0) || clock.length)) {
      sign = t.c === "-" ? -1 : 1; let n = 0, len = 0; seen = true
      if (peek().n !== U) { const x = toks[at++]; n = x.n; len = x.len }
      if (peek().c === ":") { zh = n; zm = U } else if (len === 1 || len === 2) { zh = n; zm = 0 } else if (len === 3 || len === 4) { zh = Math.trunc(n / 100); zm = n % 100 } else return NaN
    } else if ((t.c === "+" || t.c === "-" || t.c === ")") && seen) return NaN
    else if (t.c === "(") { let deep = 1; while (deep && at < toks.length) { const c = toks[at++].c; if (c === "(") deep++; else if (c === ")") deep-- } }
  }
  if (!day.length) return NaN
  while (day.length < 3) day.push(1)
  const isDay = (n: number) => n >= 1 && n <= 31
  let y = 0, d
  if (!month) { if (!isDay(day[0])) [y, month, d] = day; else [month, d, y] = day }
  else if (!isDay(day[0])) { y = day[0]; d = day[1] } else { d = day[0]; y = day[1] }
  if (y < 50) y += 2000; else if (y < 100) y += 1900
  if (month < 1 || month > 12 || !isDay(d)) return NaN
  while (clock.length < 4) clock.push(0)
  let [h, mi, sec, ms] = clock
  if (half !== U) { if (h > 12) return NaN; h = h % 12 + half }
  if ((h > 23 || mi > 59 || sec > 59 || ms > 999) && !(h === 24 && !mi && !sec && !ms)) return NaN
  const t = makeTime(y, month - 1, d, h, mi, sec, ms)
  return clip(sign === U ? toUTC(t) : t - sign * ((zh ?? 0) * 60 + (zm ?? 0)) * 60000)
}
function Date(this: any, y, mo, d, h, mi, s, ms) {
  if (new.target === U) return new Date().toString()
  if (arguments.length === 1 && typeof y === "number") { %%date(this, y); return }
  %%date(this)
  const n = arguments.length; let t
  if (n === 0) t = %%now()
  else if (n === 1) { const was = %%dateIs(y); if (was !== U) t = was; else { const v = isObject(y) ? toPrimitive(y) : y; t = typeof v === "string" ? parseDate(v) : clip(+v) } }
  else if (n > 6 || typeof y !== "number" || (t = %%dateOf(true, year(y), mo, n > 2 ? d : 1, n > 3 ? h : 0, n > 4 ? mi : 0, n > 5 ? s : 0, 0)) === U) t = clip(toUTC(makeTime(year(y), +mo, n > 2 ? +d : 1, n > 3 ? +h : 0, n > 4 ? +mi : 0, n > 5 ? +s : 0, n > 6 ? +ms : 0)))
  %%dateSet(this, t)
}
const toPrimitive = (o: any, hint = "default") => { const f = o[Symbol.toPrimitive]; if (f != null) { const v = callable(f).call(o, hint); if (isObject(v)) throw new TypeError("Cannot convert object to primitive value"); return v } for (const k of hint === "string" ? ["toString", "valueOf"] : ["valueOf", "toString"]) if (typeof o[k] === "function") { const v = o[k](); if (!isObject(v)) return v } throw new TypeError("Cannot convert object to primitive value") }
{ const proto = %%protoOf(26); Object.defineProperty(Date, "prototype", { value: proto, writable: false }); hidden(proto, "constructor", Date); hidden(global, "Date", Date) }
%%def(Date, { now() { return %%now() }, parse(s) { return parseDate(String(s)) }, UTC(y, mo = 0, d = 1, h = 0, mi = 0, s = 0, ms = 0) { return (typeof y === "number" ? %%dateOf(false, year(y), mo, d, h, mi, s, ms) : U) ?? clip(makeTime(year(y), +mo, +d, +h, +mi, +s, +ms)) } })
Object.defineProperty(Date.UTC, "length", { value: 7, configurable: true })
;["FullYear", "Month", "Date", "Hours", "Minutes", "Seconds", "Milliseconds", "Day"].forEach((name, k) => {
  %%def(Date.prototype, { ["get" + name]() { return %%dateGet(this, k, true) ?? time(this) }, ["getUTC" + name]() { return %%dateGet(this, k, false) ?? time(this) } })
  if (k === 7) return
  const most = k < 3 ? 3 - k : 7 - k
  const setter = (local: boolean) => ({ set(this: any, a: any, b: any, c: any, d: any) {
    const n = arguments.length, quick = %%dateWith(this, k, local, n, a, b, c, d); if (quick !== U) return quick
    // No field has more than three behind it.
    const args = [a, b, c, d].slice(0, n); let t = time(this, (local ? "set" : "setUTC") + name); const given = args.slice(0, most).map(Number)
    if (args.length === 0) return %%dateSet(this, NaN)
    if (t !== t) { if (k !== 0) return NaN; t = 0 } else if (local) t = toLocal(t)
    const f = fields(t); for (let i = 0; i < given.length; i++) f[k + i] = given[i]
    const v = makeTime(f[0], f[1], f[2], f[3], f[4], f[5], f[6])
    return %%dateSet(this, clip(local ? toUTC(v) : v))
  } }).set
  for (const [pre, local] of [["set", true], ["setUTC", false]] as any) { const f = setter(local); Object.defineProperty(f, "name", { value: pre + name, configurable: true }); Object.defineProperty(f, "length", { value: most, configurable: true }); hidden(Date.prototype, pre + name, f) }
})
const zoneText = (t: number) => { const z = %%zone(t), a = Math.abs(z); return (z < 0 ? "-" : "+") + pad(Math.floor(a / 60)) + pad(a % 60) }
// What time is called in English: for the usual places by name, and by the offset elsewhere.
const US = ["America", "Eastern:New_York,Detroit,Toronto,Indiana/Indianapolis", "Central:Chicago,Winnipeg,Mexico_City", "Mountain:Denver,Edmonton,Phoenix,Boise", "Pacific:Los_Angeles,Vancouver,Tijuana", "Alaska:Anchorage", "Atlantic:Halifax"]
const EU: any = { "Central European": "Amsterdam,Andorra,Belgrade,Berlin,Bratislava,Brussels,Budapest,Copenhagen,Ljubljana,Luxembourg,Madrid,Malta,Monaco,Oslo,Paris,Prague,Rome,Sarajevo,Stockholm,Tirane,Vienna,Warsaw,Zagreb,Zurich", "Eastern European": "Athens,Bucharest,Chisinau,Helsinki,Kiev,Kyiv,Riga,Sofia,Tallinn,Vilnius" }
const ELSEWHERE: any = { "Europe/London": ["Greenwich Mean Time", "British Summer Time"], "Europe/Dublin": ["Greenwich Mean Time", "Irish Standard Time"], "Europe/Lisbon": ["Western European Standard Time", "Western European Summer Time"], "Europe/Moscow": ["Moscow Standard Time"], "Europe/Istanbul": ["GMT+03:00"], "Asia/Shanghai": ["China Standard Time"], "Asia/Hong_Kong": ["Hong Kong Standard Time"], "Asia/Taipei": ["Taipei Standard Time"], "Asia/Tokyo": ["Japan Standard Time"], "Asia/Seoul": ["Korean Standard Time"], "Asia/Singapore": ["Singapore Standard Time"], "Asia/Kolkata": ["India Standard Time"], "Asia/Calcutta": ["India Standard Time"], "Asia/Dubai": ["Gulf Standard Time"], "Australia/Sydney": ["Australian Eastern Standard Time", "Australian Eastern Daylight Time"], "Australia/Melbourne": ["Australian Eastern Standard Time", "Australian Eastern Daylight Time"], "Australia/Brisbane": ["Australian Eastern Standard Time"], "Australia/Perth": ["Australian Western Standard Time"], "Pacific/Auckland": ["New Zealand Standard Time", "New Zealand Daylight Time"], "Pacific/Honolulu": ["Hawaii-Aleutian Standard Time"], "America/Sao_Paulo": ["Brasilia Standard Time"], "Africa/Cairo": ["Eastern European Standard Time", "Eastern European Summer Time"], "Africa/Johannesburg": ["South Africa Standard Time"] }
for (const row of US.slice(1)) { const [name, places] = row.split(":"); for (const p of places.split(",")) ELSEWHERE["America/" + p] = [name + " Standard Time", name + " Daylight Time"] }
for (const name of Object.keys(EU)) for (const p of EU[name].split(",")) ELSEWHERE["Europe/" + p] = [name + " Standard Time", name + " Summer Time"]
const zoneName = (t: number) => %%zoneNamed(t) ?? (%%zoneNamed(t, nameOfZone(t)), nameOfZone(t))
const nameOfZone = (t: number) => {
  if (%%intl) return %%intl().zone(t)
  const z = %%zone(t), row = Object.hasOwn(ELSEWHERE, %%env().TZ ?? "") ? ELSEWHERE[%%env().TZ] : U
  if (row) { const y = fields(t)[0], a = %%zone(Date.UTC(y, 0, 1)), b = %%zone(Date.UTC(y, 6, 1)); return a !== b && z === Math.max(a, b) ? row[1] ?? row[0] : row[0] }
  return z === 0 ? "Coordinated Universal Time" : "GMT" + zoneText(t).replace(/(?=..$)/, ":")
}
const isoYear = (y: number) => y >= 0 && y <= 9999 ? pad(y, 4) : (y < 0 ? "-" : "+") + pad(Math.abs(y), 6)
const plainYear = (y: number) => y < 0 ? "-" + pad(-y, 4) : pad(y, 4)
const localeParts = (t: number, zone: any) => fields(zone === "UTC" ? t : toLocal(t))
const datePart = (f: any[]) => `${f[1] + 1}/${f[2]}/${f[0] > 0 ? f[0] : 1 - f[0]}`, timePart = (f: any[]) => `${f[3] % 12 || 12}:${pad(f[4])}:${pad(f[5])} ${f[3] < 12 ? "AM" : "PM"}`
const LONG_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], LONG_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
const localeDate = (t: number, o: any = {}, what = "both") => {
  if (t !== t) return "Invalid Date"
  if (o.dateStyle || o.timeStyle) {
    const { dateStyle: D, timeStyle: C, ...rest } = o, a = D && localeDate(t, { ...rest, ...D === "full" ? { weekday: "long", month: "long", day: "numeric", year: "numeric" } : D === "short" ? { month: "numeric", day: "numeric", year: "2-digit" } : { month: D === "long" ? "long" : "short", day: "numeric", year: "numeric" } })
    const b = C && localeDate(t, { ...rest, hour: "numeric", minute: "2-digit", ...C !== "short" && { second: "2-digit" }, ...C === "full" ? { timeZoneName: "long" } : C === "long" && { timeZoneName: "short" } })
    return a && b ? a + (D === "full" || D === "long" ? " at " : ", ") + b : a || b
  }
  if (o.timeZoneName) { const { timeZoneName, ...rest } = o, z = o.timeZone === "UTC", off = z ? 0 : %%zone(t), h = Math.trunc(off / 60), m = Math.abs(off % 60); return localeDate(t, rest, rest.hour || rest.timeStyle || what !== "date" ? what : "date") + " " + (timeZoneName === "long" ? z ? "Coordinated Universal Time" : zoneName(t) : off === 0 ? "UTC" : `GMT${off < 0 ? "-" : "+"}${Math.abs(h)}${m ? ":" + pad(m) : ""}`) }
  const f = localeParts(t, o.timeZone)
  const hasDate = o.weekday || o.year || o.month || o.day, hasTime = o.hour || o.minute || o.second
  if (!hasDate && !hasTime && !o.dateStyle && !o.timeStyle) return what === "date" ? datePart(f) : what === "time" ? timePart(f) : `${datePart(f)}, ${timePart(f)}`
  let day = ""
  const y = o.year === "2-digit" ? pad(f[0] % 100) : o.year ? String(f[0]) : "", d = o.day === "2-digit" ? pad(f[2]) : o.day ? String(f[2]) : "", w = o.weekday === "long" ? LONG_DAYS[f[7]] : o.weekday ? NAMES[f[7]] : ""
  if (o.month === "long" || o.month === "short") { const m = o.month === "long" ? LONG_MONTHS[f[1]] : MONTHS[f[1]]; day = [w, [m, d].filter(Boolean).join(" "), y].filter(Boolean).join(", "); if (!d && y) day = [w, `${m} ${y}`].filter(Boolean).join(", ") }
  else { const m = o.month === "2-digit" ? pad(f[1] + 1) : o.month ? String(f[1] + 1) : ""; day = [w, [m, d, y].filter(Boolean).join("/")].filter(Boolean).join(", ") }
  let clock = ""
  if (hasTime) { const h12 = o.hour12 !== false && o.hourCycle !== "h23", h = h12 ? f[3] % 12 || 12 : f[3]; clock = [o.hour ? (o.hour === "2-digit" || !h12 ? pad(h) : String(h)) : "", o.minute ? pad(f[4]) : "", o.second ? pad(f[5]) : ""].filter(Boolean).join(":") + (h12 && o.hour ? (f[3] < 12 ? " AM" : " PM") : "") }
  return [day, clock].filter(Boolean).join(", ")
}
const shownDate = (d: any, a: any, what: string) => { const t = time(d); return %%intl ? %%intl().date(t, a[0], a[1], what) : localeDate(t, a[1], what) }
%%def(Date.prototype, {
  getTime() { return time(this) }, valueOf() { return time(this) }, getTimezoneOffset() { const t = time(this); return t !== t ? NaN : 0 - Math.trunc(%%zone(t)) },
  setTime(t) { time(this, "setTime"); return %%dateSet(this, clip(+t)) },
  getYear() { const t = time(this, "getYear"); return t !== t ? NaN : fields(toLocal(t))[0] - 1900 }, setYear(y) { time(this, "setYear"); return this.setFullYear(year(y)) },
  toISOString() { const s = %%dateIso(this); if (s !== U) return s; time(this, "toISOString"); throw new RangeError("Invalid time value") },
  toJSON(k) { const o = %%obj(this), v = toPrimitive(o, "number"); return typeof v === "number" && !Number.isFinite(v) ? null : o.toISOString() },
  toString() { const q = %%dateText(this, 3); if (q !== U) return `${q} (${zoneName(%%dateIs(this))})`; const t = time(this, "toString"); if (t !== t) return "Invalid Date"; const f = fields(toLocal(t)); return `${NAMES[f[7]]} ${MONTHS[f[1]]} ${pad(f[2])} ${plainYear(f[0])} ${pad(f[3])}:${pad(f[4])}:${pad(f[5])} GMT${zoneText(t)} (${zoneName(t)})` },
  toDateString() { const q = %%dateText(this, 1); if (q !== U) return q; const t = time(this, "toDateString"); if (t !== t) return "Invalid Date"; const f = fields(toLocal(t)); return `${NAMES[f[7]]} ${MONTHS[f[1]]} ${pad(f[2])} ${plainYear(f[0])}` },
  toTimeString() { const q = %%dateText(this, 2); if (q !== U) return `${q} (${zoneName(%%dateIs(this))})`; const t = time(this, "toTimeString"); if (t !== t) return "Invalid Date"; const f = fields(toLocal(t)); return `${pad(f[3])}:${pad(f[4])}:${pad(f[5])} GMT${zoneText(t)} (${zoneName(t)})` },
  toUTCString() { const q = %%dateText(this, 4); if (q !== U) return q; const t = time(this, "toUTCString"); if (t !== t) return "Invalid Date"; const f = fields(t); return `${NAMES[f[7]]}, ${pad(f[2])} ${MONTHS[f[1]]} ${plainYear(f[0])} ${pad(f[3])}:${pad(f[4])}:${pad(f[5])} GMT` },
  toLocaleString() { return shownDate(this, arguments, "both") }, toLocaleDateString() { return shownDate(this, arguments, "date") }, toLocaleTimeString() { return shownDate(this, arguments, "time") },
})
hidden(Date.prototype, "toGMTString", Date.prototype.toUTCString)
Object.defineProperty(Date.prototype, Symbol.toPrimitive, { value: { "[Symbol.toPrimitive]"(hint) { if (!isObject(this)) throw new TypeError("Date.prototype[Symbol.toPrimitive] called on non-object"); if (hint !== "string" && hint !== "default" && hint !== "number") throw new TypeError("Invalid hint: " + String(hint)); for (const k of hint === "number" ? ["valueOf", "toString"] : ["toString", "valueOf"]) if (typeof this[k] === "function") { const v = this[k](); if (!isObject(v)) return v } throw new TypeError("Cannot convert object to primitive value") } }["[Symbol.toPrimitive]"], enumerable: false, configurable: true })

// A little of Intl: English, and enough for sorting and plain number and date formats.
hidden(global, "Intl", {
  NumberFormat: class NumberFormat { #o; constructor(l?: any, o: any = {}) { this.#o = o; this.format = (x: any) => localeNumber(typeof x === "bigint" ? x : +x, this.#o) } format; resolvedOptions() { return { locale: "en-US", ...this.#o } } },
  DateTimeFormat: class DateTimeFormat { #o; constructor(l?: any, o: any = {}) { this.#o = o; this.format = (d: any = Date.now()) => localeDate(+d, this.#o, "date") } format; resolvedOptions() { return { locale: "en-US", timeZone: %%env().TZ || "UTC", ...this.#o } } },
  ListFormat: class ListFormat {
    #o; constructor(l?: any, o: any = {}) { this.#o = { type: "conjunction", style: "long", ...o } }
    format(list: any) {
      const l = [...list].map((s) => { if (typeof s !== "string") throw new TypeError("Iterable yielded " + String(s) + " which is not a string"); return s }), { type, style } = this.#o, w = type === "unit" ? "" : type === "disjunction" ? "or" : style === "long" ? "and" : style === "short" ? "&" : ""
      if (l.length < 2) return l[0] ?? ""; const last = l.pop(); if (l.length === 1) return l[0] + (w ? ` ${w} ` : style === "narrow" && type === "unit" ? " " : ", ") + last
      const gap = type === "unit" && style === "narrow" ? " " : ", "; return l.join(gap) + gap + (w ? w + " " : "") + last
    }
    resolvedOptions() { return { locale: "en-US", ...this.#o } }
  },
  PluralRules: class PluralRules {
    #o: any; constructor(l?: any, o: any = {}) { const type = o?.type === U ? "cardinal" : String(o.type); if (type !== "cardinal" && type !== "ordinal") throw new RangeError(`Value ${type} out of range for Intl.PluralRules options property type`); this.#o = { type, minimumIntegerDigits: 1, minimumFractionDigits: 0, maximumFractionDigits: 3, ...o } }
    select(n: any) {
      n = Math.abs(+n); if (this.#o.type === "ordinal") { const t = n % 10, h = n % 100; return t === 1 && h !== 11 ? "one" : t === 2 && h !== 12 ? "two" : t === 3 && h !== 13 ? "few" : "other" }
      return n === 1 && !this.#o.minimumFractionDigits ? "one" : "other"
    }
    selectRange(a: any, b: any) { if (a === U || b === U) throw new TypeError("startRange or endRange is undefined"); if (+a !== +a || +b !== +b) throw new RangeError("Invalid range"); return this.select(b) }
    resolvedOptions() { return { locale: "en-US", ...this.#o, pluralCategories: this.#o.type === "ordinal" ? ["few", "one", "two", "other"] : ["one", "other"], roundingIncrement: 1, roundingMode: "halfExpand", roundingPriority: "auto", trailingZeroDisplay: "auto" } }
  },
  RelativeTimeFormat: class RelativeTimeFormat {
    #o: any; constructor(l?: any, o: any = {}) { this.#o = { style: "long", numeric: "always", ...o } }
    formatToParts(n: any, unit: any) {
      n = +n; unit = String(unit); const one = unit.replace(/s$/, ""), { style, numeric } = this.#o
      if (!["second", "minute", "hour", "day", "week", "month", "quarter", "year"].includes(one)) throw new RangeError(`Invalid unit argument for format() '${unit}'`)
      if (!Number.isFinite(n)) throw new RangeError("Invalid time value")
      if (numeric === "auto") {
        const near = one === "second" ? { 0: "now" } : one === "day" ? { "-1": "yesterday", 0: "today", 1: "tomorrow" } : one === "minute" || one === "hour" ? { 0: `this ${one}` } : ((w) => ({ "-1": `last ${w}`, 0: `this ${w}`, 1: `next ${w}` }))(style === "long" ? one : ({ week: "wk.", month: "mo.", quarter: "qtr.", year: "yr." } as any)[one])
        if ((near as any)[String(n)]) return [{ type: "literal", value: (near as any)[String(n)] }]
      }
      const back = n < 0 || Object.is(n, -0), size = Math.abs(n), many = size !== 1, short: any = { second: "sec.", minute: "min.", hour: "hr.", day: many ? "days" : "day", week: "wk.", month: "mo.", quarter: many ? "qtrs." : "qtr.", year: "yr." }, narrow: any = { second: "s", minute: "m", hour: "h", day: "d", week: "w", month: "mo", quarter: "q", year: "y" }
      const word = style === "short" ? " " + short[one] : style === "narrow" ? narrow[one] : ` ${one}${many ? "s" : ""}`, parts = []
      if (!back) parts.push({ type: "literal", value: "in " })
      const [whole, rest] = localeNumber(size, {}).split("."); whole.split(",").forEach((s: string, i: number) => { if (i) parts.push({ type: "group", value: ",", unit: one }); parts.push({ type: "integer", value: s, unit: one }) })
      if (rest) parts.push({ type: "decimal", value: ".", unit: one }, { type: "fraction", value: rest, unit: one })
      parts.push({ type: "literal", value: word + (back ? " ago" : "") }); return parts
    }
    format(n: any, unit: any) { return this.formatToParts(n, unit).map((x: any) => x.value).join("") }
    resolvedOptions() { return { locale: "en-US", ...this.#o, numberingSystem: "latn" } }
  },
  Collator: class Collator { #o; constructor(l?: any, o: any = {}) { this.#o = o; this.compare = (a: any, b: any) => { a = String(a); b = String(b); if (this.#o.ignorePunctuation) { a = a.replace(/[\s\p{P}]/gu, ""); b = b.replace(/[\s\p{P}]/gu, "") } if (this.#o.sensitivity === "base" || this.#o.sensitivity === "case") { a = a.normalize("NFKD").replace(/\p{M}/gu, ""); b = b.normalize("NFKD").replace(/\p{M}/gu, "") } if (this.#o.sensitivity === "base" || this.#o.sensitivity === "accent") { a = a.toLowerCase(); b = b.toLowerCase() } if (this.#o.numeric) { const x = a.match(/\d+|\D+/g) ?? [], y = b.match(/\d+|\D+/g) ?? []; for (let i = 0; i < Math.min(x.length, y.length); i++) { const c = /^\d/.test(x[i]) && /^\d/.test(y[i]) ? Math.sign(+x[i] - +y[i]) : x[i].localeCompare(y[i]); if (c) return c } return Math.sign(x.length - y.length) } return a.localeCompare(b) } } compare },
}); tag(global.Intl, "Intl")
// All but the newer ones can be called without `new`.
for (const k of ["NumberFormat", "DateTimeFormat", "Collator"]) { const C = global.Intl[k], f: any = { [k]: function (l?: any, o?: any) { return Reflect.construct(C, [l, o], new.target ?? f) } }[k]; f.prototype = C.prototype; hidden(C.prototype, "constructor", f); Object.defineProperty(f, "prototype", { writable: false, enumerable: false }); f.supportedLocalesOf = (l: any) => (typeof l === "string" ? [l] : [...l ?? []]).filter((x: any) => /^en(-|$)/i.test(String(x))); Object.defineProperty(f, "supportedLocalesOf", { enumerable: false }); global.Intl[k] = f }
for (const k of Object.keys(global.Intl)) { tag(global.Intl[k].prototype, "Intl." + k); Object.defineProperty(global.Intl, k, { enumerable: false }) }
// Shared memory: bytes other threads may have too.
hidden(global, "SharedArrayBuffer", class SharedArrayBuffer {
  constructor(n: any, options?: any) { const size = toInt(n), m = isObject(options) ? options.maxByteLength : U, max = m === U ? U : toInt(m); if (size < 0 || size > 2 ** 33) throw new RangeError("Array buffer allocation failed"); if (max !== U && (max < size || max > 2 ** 33)) throw new RangeError("Invalid array buffer max length"); return %%sharedNew(size, new.target.prototype, max) as any }
  slice(from: any, to: any) { const b = %%bufferSlice(this, from, to), out = new global.SharedArrayBuffer(%%bufferSize(b)); new Uint8Array(out).set(new Uint8Array(b)); return out }
})
hidden(global.SharedArrayBuffer, Symbol.species, U); delete global.SharedArrayBuffer[Symbol.species]
Object.defineProperty(global.SharedArrayBuffer, Symbol.species, { get() { return this }, configurable: true })
%%def(global.SharedArrayBuffer.prototype, { get byteLength() { const n = %%bufferSize(this); if (n === U) throw new TypeError("Method SharedArrayBuffer.prototype.byteLength called on incompatible receiver " + %%short(this)); return n }, get growable() { return %%bufferMax(this) !== U }, get maxByteLength() { return %%bufferMax(this) ?? %%bufferSize(this) },
  grow(n) { const max = %%bufferMax(this); if (max === U || %%bufferMode(this) !== 1) throw new TypeError("Method SharedArrayBuffer.prototype.grow called on incompatible receiver " + %%short(this)); n = toInt(n); if (n < %%bufferSize(this) || n > max) throw new RangeError("SharedArrayBuffer.prototype.grow: Invalid length parameter"); %%bufferResize(this, n) } })
tag(global.SharedArrayBuffer.prototype, "SharedArrayBuffer")
{
  const slot = (a: any, i: any, wait?: boolean) => { const t = %%typedInfo(a); if (t === U || t[0] === 2 || t[0] === 7 || t[0] === 8 || (wait && t[0] !== 5 && t[0] !== 9)) throw new TypeError(`${%%short(a)} is not an ${wait ? "int32 or BigInt64" : "integer"} typed array.`); const k = toInt(i); if (k < 0 || k >= t[3]) throw new RangeError("Invalid atomic access index"); return k }
  const value = (a: any, v: any) => big(%%typedInfo(a)[0]) ? toBig(v) : toInt(v)
  const A: any = {}
  const change = (what: number) => (a: any, i: any, v: any) => { const k = slot(a, i); v = value(a, v); slot(a, k); return %%atomic(what, a, k, v) }
  const add = change(2), and = change(3), exchange = change(4), or = change(5), sub = change(6), xor = change(7)
  %%def(A, {
    add(a, i, v) { return add(a, i, v) }, and(a, i, v) { return and(a, i, v) }, compareExchange(a, i, was, v) { const k = slot(a, i); was = value(a, was); v = value(a, v); slot(a, k); return %%atomic(8, a, k, was, v) },
    exchange(a, i, v) { return exchange(a, i, v) }, isLockFree(n) { n = toInt(n); return n === 1 || n === 2 || n === 4 || n === 8 }, load(a, i) { return %%atomic(0, a, slot(a, i)) },
    notify(a, i, n) { const k = slot(a, i, true); const most = n === U ? Infinity : Math.max(0, toInt(n)); return %%hiddenHook("notify") ? %%hiddenHook("notify")(a, k, most) : 0 }, or(a, i, v) { return or(a, i, v) }, store(a, i, v) { const k = slot(a, i); v = value(a, v); slot(a, k); %%atomic(1, a, k, v); return v }, sub(a, i, v) { return sub(a, i, v) },
    wait(a, i, v, ms) { const k = slot(a, i, true); v = big(%%typedInfo(a)[0]) ? toBig(v) : v | 0; let t = ms === U ? Infinity : +ms; if (t !== t) t = Infinity; const said = %%hiddenHook("waits"); said?.(a, k, v, t, "started"); let r = "timed-out"; if (a[k] !== v) r = "not-equal"; else if (%%hiddenHook("wait")) r = %%hiddenHook("wait")(a, k, v, Math.max(0, t)); else %%sleep(Math.max(0, Math.min(t, 1e9))); said?.(a, k, v, t, r); return r },
    waitAsync(a, i, v, ms) { const k = slot(a, i, true); if (a[k] !== v) return { async: false, value: "not-equal" }; if (ms === 0) return { async: false, value: "timed-out" }; return %%hiddenHook("waitAsync") ? %%hiddenHook("waitAsync")(a, k, v, ms) : { async: true, value: new Promise(() => {}) } }, xor(a, i, v) { return xor(a, i, v) },
  })
  tag(A, "Atomics"); hidden(global, "Atomics", A)
}
// What the runtime's own code goes through maps and sets with.
%%ownMapSize = Object.getOwnPropertyDescriptor(Map.prototype, "size")!.get; %%ownSetSize = Object.getOwnPropertyDescriptor(Set.prototype, "size")!.get; %%mapEntries = Map.prototype.entries; %%setValues = Set.prototype.values; %%mapNext = Object.getPrototypeOf(new Map().entries()).next; %%setNext = Object.getPrototypeOf(new Set().values()).next
