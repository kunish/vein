// The part of the standard library that is easier to say in TypeScript. `%%name` is a function of the machine's own.
const U = undefined
%%call = Function.prototype.call; %%push = Array.prototype.push; %%plainOrder = false
const noFunction = (what: any) => { throw new TypeError(`${%%short(what)} is not a function`) }
const callable = (f: any, what = f) => { if (typeof f !== "function") noFunction(what); return f }
const isObject = (v: any) => (typeof v === "object" && v !== null) || typeof v === "function"
const hidden = (o: any, k: any, value: any) => Object.defineProperty(o, k, { value, writable: true, configurable: true, enumerable: false })
const tag = (o: any, value: string) => Object.defineProperty(o, Symbol.toStringTag, { value, writable: false, configurable: true, enumerable: false })
const { trunc, min: least, max: most } = Math
// Mostly it is a small number already, which is known much sooner than anything else.
const wholeOf = (v: any) => { const n = trunc(+v); return n !== n ? 0 : n }
const toInt = (v: any) => typeof v === "number" && (v | 0) === v ? v | 0 : wholeOf(v)
const lengthOf = (v: any) => { const n = wholeOf(v); return n <= 0 ? 0 : n > 9007199254740991 ? 9007199254740991 : n }
const toLength = (v: any) => typeof v === "number" && (v | 0) === v && v >= 0 ? v | 0 : lengthOf(v)
const relative = (v: any, n: number, d: number) => { if (v === U) return d; const i = toInt(v); return i < 0 ? most(0, n + i) : least(i, n) }
const { get: getOf } = { get: (o: any, k: any) => Object.getOwnPropertyDescriptor(o, k)?.get }
const global = %%global()

%%short = (v: any): string => {
  if (typeof v === "string") return JSON.stringify(v)
  if (typeof v === "function") return v.name ? `${%%funInfo(v)[0] ? "class" : "function"} ${v.name}` : "function"
  if (typeof v === "object" && v !== null) return Array.isArray(v) ? "[object Array]" : `#<${v.constructor?.name || "Object"}>`
  return typeof v === "symbol" ? v.toString() : typeof v === "bigint" ? String(v) : String(v)
}

%%suppressed = (error: any, old: any) => new SuppressedError(error, old, "An error was suppressed during disposal")

for (const name of ["iterator", "asyncIterator", "hasInstance", "toPrimitive", "toStringTag", "species", "match", "matchAll", "replace", "search", "split", "isConcatSpreadable", "unscopables", "dispose", "asyncDispose"])
  Object.defineProperty(Symbol, name, { value: %%symbol(name), writable: false, enumerable: false, configurable: false })

for (const c of [Array, Map, Set, RegExp, ArrayBuffer]) Object.defineProperty(c, Symbol.species, { get: { "get [Symbol.species]"() { return this } }["get [Symbol.species]"], enumerable: false, configurable: true })
%%arraySpecies = Object.getOwnPropertyDescriptor(Array, Symbol.species)!.get

// What strict code finds in place of a function's caller. A sloppy one is said to have none.
{
  const poison = { f(this: any) { if (typeof this === "function" && %%funInfo(this)[3]) return null; throw new TypeError("'caller', 'callee', and 'arguments' properties may not be accessed on strict mode functions or the arguments objects for calls to them") } }.f
  Object.defineProperty(poison, "name", { value: "", configurable: false, writable: false }); Object.defineProperty(poison, "length", { value: 0, configurable: false, writable: false }); Object.freeze(poison)
  for (const k of ["arguments", "caller"]) Object.defineProperty(Function.prototype, k, { get: poison, set: poison, enumerable: false, configurable: true })
}

// Puts what is in a list, and in the lists in it, into another from place `k` on; gives the next place.
const flatten = (out: any, a: any, n: number, d: number, k: number, quick: boolean): number => {
  // Nobody hears of it when all are usual lists.
  if (quick) { for (let i = 0; i < n; i++) { const v = a[i]; if (d > 0 && isObject(v) && Array.isArray(v)) k = flatten(out, v, %%long(v), d - 1, k, %%fast(v)); else if (v !== U || i in a) put(out, k++, v) } return k }
  for (let i = 0; i < n; i++) if (i in a) { const v = a[i]; if (d > 0 && Array.isArray(v)) k = flatten(out, v, %%long(v), d - 1, k, %%fast(v)); else put(out, k++, v) }
  return k
}

%%def(Object, {
  fromEntries(entries) {
    if (entries == null) throw new TypeError("undefined is not iterable")
    const all = %%fromList(entries); if (all !== U) return all
    const o: any = {}
    for (const e of entries) { if (!isObject(e)) throw new TypeError(`Iterator value ${String(e)} is not an entry object`); const k = e[0]; put(o, k, e[1]) }
    return o
  },
  getOwnPropertyDescriptors(o) {
    const out: any = {}
    for (const k of %%ownKeys(Object(o))) { const d = Object.getOwnPropertyDescriptor(o, k); if (d) %%define(out, k, { value: d, writable: true, enumerable: true, configurable: true }) }
    return out
  },
  defineProperties(o, props) {
    if (!isObject(o)) throw new TypeError("Object.defineProperties called on non-object")
    const list = []
    for (const k of %%ownKeys(Object(props))) if (Object.getOwnPropertyDescriptor(props, k)?.enumerable) list.push([k, %%desc(props[k])])
    for (const [k, d] of list) if (!%%define(o, k, d)) throw new TypeError("Cannot redefine property: " + String(k))
    return o
  },
  groupBy(items, f) {
    callable(f)
    const out = Object.create(null); let i = 0
    for (const v of items) { const k = f(v, i++); const key = typeof k === "symbol" ? k : String(k); if (key in out) out[key].push(v); else out[key] = [v] }
    return out
  },
})
%%def(Object.prototype, {
  toLocaleString() { return this.toString() },
  get __proto__() { return Object.getPrototypeOf(this) },
  set __proto__(v) { if (isObject(v) || v === null) Object.setPrototypeOf(this, v) },
  __defineGetter__(k, f) { Object.defineProperty(this, k, { get: callable(f), enumerable: true, configurable: true }) },
  __defineSetter__(k, f) { Object.defineProperty(this, k, { set: callable(f), enumerable: true, configurable: true }) },
  __lookupGetter__(k) { for (let o = %%obj(this); o; o = Object.getPrototypeOf(o)) { const d = Object.getOwnPropertyDescriptor(o, k); if (d) return d.get } },
  __lookupSetter__(k) { for (let o = %%obj(this); o; o = Object.getPrototypeOf(o)) { const d = Object.getOwnPropertyDescriptor(o, k); if (d) return d.set } },
})

// Arrays. `v !== U || i in a` skips holes without paying for the check on every element.
const MAX = 9007199254740991
const flip = Array.prototype.reverse
const put = (o: any, k: any, value: any) => { if (!%%put(o, k, value) && !%%define(o, k, { value, writable: true, enumerable: true, configurable: true })) throw new TypeError("Cannot redefine property: " + String(k)) }
const rowOf = (n: number) => { if (n > 4294967295) throw new RangeError("Invalid array length"); return new Array(n) }
/// The array `a`'s class makes for results.
const create = (a: any, n: number): any => {
  if (!Array.isArray(a)) return rowOf(n)
  let C: any = a.constructor
  if (isObject(C)) { C = C[Symbol.species]; if (C === null) C = U }
  if (C === U) return rowOf(n)
  if (!%%isCtor(C)) throw new TypeError("object.constructor[Symbol.species] is not a constructor")
  return new C(n)
}
const copyOf = (a: any, n = %%long(a)) => { const out = rowOf(n); for (let i = 0; i < n; i++) out[i] = a[i]; return out }
// The methods the machine has fast versions of, step by step: for subclasses, frozen or sparse arrays and other objects.
%%arrays = {
  push(...v: any[]) {
    const a = %%obj(this); let n = %%long(a)
    if (n + v.length > MAX) throw new TypeError(`Pushing ${v.length} elements on an array-like of length ${n} is disallowed by ECMA-262`)
    for (let i = 0; i < v.length; i++) a[n++] = v[i]
    a.length = n; return n
  },
  pop() { const a = %%obj(this), n = %%long(a); if (n === 0) { a.length = 0; return } const v = a[n - 1]; delete a[n - 1]; a.length = n - 1; return v },
  shift() {
    const a = %%obj(this), n = %%long(a)
    if (n === 0) { a.length = 0; return }
    const v = a[0]
    for (let i = 1; i < n; i++) if (i in a) a[i - 1] = a[i]; else delete a[i - 1]
    delete a[n - 1]; a.length = n - 1; return v
  },
  unshift(...v: any[]) {
    const a = %%obj(this), n = %%long(a), c = v.length
    if (c > 0) {
      if (n + c > MAX) throw new TypeError(`Unshifting ${c} elements on an array-like of length ${n} is disallowed by ECMA-262, as the total surpasses 2**53-1`)
      for (let i = n; i > 0; i--) if (i - 1 in a) a[i - 1 + c] = a[i - 1]; else delete a[i - 1 + c]
      for (let i = 0; i < c; i++) a[i] = v[i]
    }
    a.length = n + c; return n + c
  },
  splice(start: any, count: any, ...items: any[]) {
    const a = %%obj(this), n = %%long(a), from = relative(start, n, 0), c = items.length
    const gone = arguments.length === 0 ? 0 : arguments.length === 1 ? n - from : Math.min(Math.max(toInt(count), 0), n - from)
    if (n + c - gone > MAX) throw new TypeError("Splicing would make an array-like longer than 2**53-1")
    const out = create(a, gone)
    for (let i = 0; i < gone; i++) if (from + i in a) put(out, i, a[from + i])
    out.length = gone
    if (c < gone) {
      for (let i = from; i < n - gone; i++) if (i + gone in a) a[i + c] = a[i + gone]; else delete a[i + c]
      for (let i = n; i > n - gone + c; i--) delete a[i - 1]
    } else if (c > gone) for (let i = n - gone; i > from; i--) if (i + gone - 1 in a) a[i + c - 1] = a[i + gone - 1]; else delete a[i + c - 1]
    for (let i = 0; i < c; i++) a[from + i] = items[i]
    a.length = n - gone + c
    return out
  },
  reverse() {
    const a = %%obj(this), n = %%long(a), half = Math.floor(n / 2)
    for (let i = 0; i < half; i++) {
      const j = n - 1 - i, hasI = i in a, x = hasI ? a[i] : U, hasJ = j in a, y = hasJ ? a[j] : U
      if (hasJ) a[i] = y; else if (hasI) delete a[i]
      if (hasI) a[j] = x; else if (hasJ) delete a[j]
    }
    return a
  },
  fill(v: any, start: any, end: any) { const a = %%obj(this), n = %%long(a), from = relative(start, n, 0), to = relative(end, n, n); for (let i = from; i < to; i++) a[i] = v; return a },
  slice(start: any, end: any) {
    const a = %%obj(this), n = %%long(a), from = relative(start, n, 0), to = relative(end, n, n), out = create(a, Math.max(to - from, 0)); let k = 0
    for (let i = from; i < to; i++, k++) if (i in a) put(out, k, a[i])
    out.length = k; return out
  },
  concat(...items: any[]) {
    const a = %%obj(this), out = create(a, 0); let n = 0
    items.unshift(a)
    for (let j = 0; j < items.length; j++) {
      const v = items[j]; let spread = false
      if (isObject(v)) { const s = v[Symbol.isConcatSpreadable]; spread = s === U ? Array.isArray(v) : !!s }
      if (!spread) { if (n >= MAX) throw new TypeError("Array too long"); put(out, n++, v); continue }
      const m = %%long(v)
      if (n + m > MAX) throw new TypeError("Array too long")
      for (let i = 0; i < m; i++, n++) if (i in v) put(out, n, v[i])
    }
    out.length = n; return out
  },
  indexOf(v: any, from: any) {
    const a = %%obj(this), n = %%long(a)
    if (n === 0) return -1
    for (let i = relative(from, n, 0); i < n; i++) if (i in a && a[i] === v) return i
    return -1
  },
  lastIndexOf(v: any, from: any) {
    const a = %%obj(this), n = %%long(a)
    if (n === 0) return -1
    const k = arguments.length > 1 ? toInt(from) : n - 1
    for (let i = k < 0 ? n + k : Math.min(k, n - 1); i >= 0; i--) if (i in a && a[i] === v) return i
    return -1
  },
  includes(v: any, from: any) {
    const a = %%obj(this), n = %%long(a)
    if (n === 0) return false
    for (let i = relative(from, n, 0); i < n; i++) { const x = a[i]; if (x === v || (x !== x && v !== v)) return true }
    return false
  },
}
// Of what is no ordinary array. Apart from the rest, which is small enough to be put in place then.
const mapOdd = (a: any, n: number, fn: any, t: any) => { const out = create(a, n); for (let i = 0; i < n; i++) if (i in a) put(out, i, fn.call(t, a[i], i, a)); return out }
const filterOdd = (a: any, n: number, fn: any, t: any) => { const out = create(a, 0); let k = 0; for (let i = 0; i < n; i++) if (i in a) { const v = a[i]; if (fn.call(t, v, i, a)) put(out, k++, v) } return out }
const cutOf = Array.prototype.slice
%%def(Array.prototype, {
  slice(start, end) {
    const a = this
    if (!%%fast(a)) return cutOf.call(a, start, end)
    const n = %%long(a); let i = 0, to = n
    if (start !== U) { if (typeof start !== "number" || (i = start | 0) !== start) return cutOf.call(a, start, end); if (i < 0 && (i += n) < 0) i = 0 }
    if (end !== U) { if (typeof end !== "number" || (to = end | 0) !== end) return cutOf.call(a, start, end); if (to < 0) to += n; else if (to > n) to = n }
    return %%cut(a, i, to)
  },
  map(f, t = U) {
    const a = %%obj(this), n = %%long(a), fn = callable(f)
    if (!%%fast(a)) return mapOdd(a, n, fn, t)
    const out: any[] = n < 33 ? [] : %%newList(n, true)
    for (let i = 0; i < n; i++) { const v = a[i]; if (v !== U || i in a) out[i] = t === U ? f(v, i, a) : f.call(t, v, i, a); else out.length = i + 1 }
    return out
  },
  filter(f, t = U) {
    const a = %%obj(this), n = %%long(a), fn = callable(f)
    if (!%%fast(a)) return filterOdd(a, n, fn, t)
    const out: any[] = n < 9 || n > 128 ? [] : %%newList(n)
    for (let i = 0; i < n; i++) { const v = a[i]; if ((v !== U || i in a) && (t === U ? f(v, i, a) : f.call(t, v, i, a))) out.push(v) }
    return out
  },
  forEach(f, t = U) {
    const a = %%obj(this), n = %%long(a); callable(f)
    for (let i = 0; i < n; i++) { const v = a[i]; if (v !== U || i in a) if (t === U) f(v, i, a); else f.call(t, v, i, a) }
  },
  some(f, t = U) {
    const a = %%obj(this), n = %%long(a); callable(f)
    for (let i = 0; i < n; i++) { const v = a[i]; if ((v !== U || i in a) && (t === U ? f(v, i, a) : f.call(t, v, i, a))) return true }
    return false
  },
  every(f, t = U) {
    const a = %%obj(this), n = %%long(a); callable(f)
    for (let i = 0; i < n; i++) { const v = a[i]; if ((v !== U || i in a) && !(t === U ? f(v, i, a) : f.call(t, v, i, a))) return false }
    return true
  },
  find(f, t = U) {
    const a = %%obj(this), n = %%long(a); callable(f)
    for (let i = 0; i < n; i++) { const v = a[i]; if (t === U ? f(v, i, a) : f.call(t, v, i, a)) return v }
  },
  findIndex(f, t = U) {
    const a = %%obj(this), n = %%long(a); callable(f)
    for (let i = 0; i < n; i++) { const v = a[i]; if (t === U ? f(v, i, a) : f.call(t, v, i, a)) return i }
    return -1
  },
  findLast(f, t = U) {
    const a = %%obj(this); callable(f)
    for (let i = %%long(a) - 1; i >= 0; i--) { const v = a[i]; if (t === U ? f(v, i, a) : f.call(t, v, i, a)) return v }
  },
  findLastIndex(f, t = U) {
    const a = %%obj(this); callable(f)
    for (let i = %%long(a) - 1; i >= 0; i--) { const v = a[i]; if (t === U ? f(v, i, a) : f.call(t, v, i, a)) return i }
    return -1
  },
  reduce(f, ...rest) {
    const a = %%obj(this), n = %%long(a); callable(f)
    let i = 0, acc: any
    if (rest.length) acc = rest[0]
    else if (n > 0 && %%fast(a) && (acc = a[0]) !== U) i = 1
    else { while (i < n && !(i in a)) i++; if (i >= n) throw new TypeError("Reduce of empty array with no initial value"); acc = a[i++] }
    for (; i < n; i++) { const v = a[i]; if (v !== U || i in a) acc = f(acc, v, i, a) }
    return acc
  },
  reduceRight(f, ...rest) {
    const a = %%obj(this); callable(f)
    let i = %%long(a) - 1, acc: any
    if (rest.length) acc = rest[0]
    else { while (i >= 0 && !(i in a)) i--; if (i < 0) throw new TypeError("Reduce of empty array with no initial value"); acc = a[i--] }
    for (; i >= 0; i--) { const v = a[i]; if (v !== U || i in a) acc = f(acc, v, i, a) }
    return acc
  },
  flat(depth = U) {
    const a = %%obj(this), n = %%long(a), d = depth === U ? 1 : toInt(depth), quick = %%fast(a), out = quick ? [] : create(a, 0)
    flatten(out, a, n, d, 0, quick)
    return out
  },
  flatMap(f, t = U) {
    const a = %%obj(this), n = %%long(a), fn = callable(f)
    if (%%fast(a)) {
      const out: any[] = []
      for (let i = 0; i < n; i++) {
        const v = a[i]
        if (v === U && !(i in a)) continue
        const r = t === U ? f(v, i, a) : f.call(t, v, i, a)
        if (%%fast(r)) { const m = r.length; for (let j = 0; j < m; j++) { const w = r[j]; if (w !== U || j in r) out.push(w) } }
        else if (Array.isArray(r)) { const m = toLength(r.length); for (let j = 0; j < m; j++) if (j in r) out.push(r[j]) } else out.push(r)
      }
      return out
    }
    const out = create(a, 0); let k = 0
    for (let i = 0; i < n; i++) if (i in a) { const r = fn.call(t, a[i], i, a); if (Array.isArray(r)) { const m = toLength(r.length); for (let j = 0; j < m; j++) if (j in r) put(out, k++, r[j]) } else put(out, k++, r) }
    return out
  },
  at(i) { const o = %%obj(this); let n = o.length, k = i; if (typeof k !== "number" || typeof n !== "number" || n >>> 0 !== n || (k | 0) !== k) { n = toLength(n); k = toInt(k) } if (k < 0) k += n; return k >= 0 && k < n ? o[k] : U },
  sort(f) {
    if (f !== U && typeof f !== "function") throw new TypeError(`The comparison function must be either a function or undefined [${%%short(f)}]`)
    const a = %%obj(this)
    if (%%fast(a)) sortInPlace(a, f)
    else {
      const n = %%long(a), items = []
      for (let i = 0; i < n; i++) if (i in a) items.push(a[i])
      sortInPlace(items, f)
      for (let i = 0; i < n; i++) if (i < items.length) a[i] = items[i]; else delete a[i]
    }
    return a
  },
  copyWithin(target, start, end = U) {
    const a = %%obj(this), n = %%long(a)
    let to = relative(target, n, 0), from = relative(start, n, 0)
    let count = Math.min(relative(end, n, n) - from, n - to), step = 1
    if (from < to && to < from + count) { step = -1; from += count - 1; to += count - 1 }
    for (; count > 0; count--, from += step, to += step) if (from in a) a[to] = a[from]; else delete a[to]
    return a
  },
  toReversed() { const a = %%obj(this), n = %%long(a); if (!%%fast(a)) return flip.call(copyOf(a, n)); const out: any[] = n < 33 ? [] : %%newList(n, true); for (let i = n - 1; i >= 0; i--) out.push(a[i]); return out },
  toSorted(f) {
    if (f !== U && typeof f !== "function") throw new TypeError(`The comparison function must be either a function or undefined [${%%short(f)}]`)
    const a = copyOf(%%obj(this)); sortInPlace(a, f); return a
  },
  toSpliced(start, count, ...items) {
    const a = %%obj(this), n = %%long(a), from = relative(start, n, 0), gone = arguments.length === 0 ? 0 : arguments.length === 1 ? n - from : Math.min(Math.max(toInt(count), 0), n - from), m = n + items.length - gone
    if (m > MAX) throw new TypeError("Array too long")
    const out = rowOf(m); let k = 0
    for (let i = 0; i < from; i++) out[k++] = a[i]
    for (let i = 0; i < items.length; i++) out[k++] = items[i]
    for (let i = from + gone; k < m; i++) out[k++] = a[i]
    return out
  },
  with(i, v) {
    const a = %%obj(this), n = %%long(a), k = toInt(i), at = k < 0 ? n + k : k
    if (at < 0 || at >= n) throw new RangeError("Invalid index : " + i)
    const out = rowOf(n); for (let j = 0; j < n; j++) out[j] = j === at ? v : a[j]; return out
  },
  toString() { const j = this.join; return typeof j === "function" ? j.call(this) : Object.prototype.toString.call(this) },
  toLocaleString() { let s = ""; const n = %%long(this), l = arguments[0], o = arguments[1]; for (let i = 0; i < n; i++) { if (i) s += ","; const v = this[i]; if (v != null) s += v.toLocaleString(l, o) } return s },
})

// Timsort, step for step as V8 has it (third_party/v8/builtins/array-sort.tq): what a comparison that contradicts itself leads to, and which
// pairs it is asked about, are the same then.
// Where `key` belongs among `n` sorted items from `b` on, looking from `hint` outwards: before its equals, or behind them.
function gallopLeft(f: any, a: any[], key: any, b: number, n: number, hint: number) {
  let last = 0, at = 1
  if (+f(a[b + hint], key) < 0) {
    const max = n - hint; while (at < max && +f(a[b + hint + at], key) < 0) { last = at; at = at * 2 + 1 }
    if (at > max) at = max; last += hint; at += hint
  } else {
    const max = hint + 1; while (at < max && !(+f(a[b + hint - at], key) < 0)) { last = at; at = at * 2 + 1 }
    if (at > max) at = max; const t = last; last = hint - at; at = hint - t
  }
  last++; while (last < at) { const m = last + (at - last >> 1); if (+f(a[b + m], key) < 0) last = m + 1; else at = m }
  return at
}
function gallopRight(f: any, a: any[], key: any, b: number, n: number, hint: number) {
  let last = 0, at = 1
  if (+f(key, a[b + hint]) < 0) {
    const max = hint + 1; while (at < max && +f(key, a[b + hint - at]) < 0) { last = at; at = at * 2 + 1 }
    if (at > max) at = max; const t = last; last = hint - at; at = hint - t
  } else {
    const max = n - hint; while (at < max && !(+f(key, a[b + hint + at]) < 0)) { last = at; at = at * 2 + 1 }
    if (at > max) at = max; last += hint; at += hint
  }
  last++; while (last < at) { const m = last + (at - last >> 1); if (+f(key, a[b + m]) < 0) at = m; else last = m + 1 }
  return at
}
// The rest of A; or when one item of A is left, which goes last. They give back how long a run has to be to look for its end in larger steps.
function restLow(w: any[], t: any[], to: number, i: number, na: number, minGallop: number) { while (na-- > 0) w[to++] = t[i++]; return minGallop }
function lastLow(w: any[], t: any[], to: number, i: number, j: number, nb: number, minGallop: number) { for (let k = 0; k < nb; k++) w[to++] = w[j++]; w[to] = t[i]; return minGallop }
function restHigh(w: any[], t: any[], to: number, nb: number, minGallop: number) { to -= nb - 1; for (let k = 0; k < nb; k++) w[to + k] = t[k]; return minGallop }
function lastHigh(w: any[], t: any[], to: number, i: number, j: number, na: number, minGallop: number) { for (let k = 0; k < na; k++) w[to--] = w[i--]; w[to] = t[j]; return minGallop }
function mergeLow(f: any, w: any[], ba: number, na: number, bb: number, nb: number, minGallop: number) {
  const t = w.slice(ba, ba + na); let to = ba, i = 0, j = bb
  w[to++] = w[j++]; if (--nb === 0) return restLow(w, t, to, i, na, minGallop); if (na === 1) return lastLow(w, t, to, i, j, nb, minGallop)
  for (;;) {
    let wa = 0, wb = 0
    for (;;) {
      if (+f(w[j], t[i]) < 0) { w[to++] = w[j++]; wb++; nb--; wa = 0; if (nb === 0) return restLow(w, t, to, i, na, minGallop); if (wb >= minGallop) break }
      else { w[to++] = t[i++]; wa++; na--; wb = 0; if (na === 1) return lastLow(w, t, to, i, j, nb, minGallop); if (wa >= minGallop) break }
    }
    minGallop++
    for (let first = true; wa >= 7 || wb >= 7 || first; first = false) {
      minGallop = minGallop > 2 ? minGallop - 1 : 1
      wa = gallopRight(f, t, w[j], i, na, 0)
      if (wa > 0) { for (let k = 0; k < wa; k++) w[to++] = t[i++]; na -= wa; if (na === 1) return lastLow(w, t, to, i, j, nb, minGallop); if (na === 0) return restLow(w, t, to, i, na, minGallop) }
      w[to++] = w[j++]; if (--nb === 0) return restLow(w, t, to, i, na, minGallop)
      wb = gallopLeft(f, w, t[i], j, nb, 0)
      if (wb > 0) { for (let k = 0; k < wb; k++) w[to++] = w[j++]; nb -= wb; if (nb === 0) return restLow(w, t, to, i, na, minGallop) }
      w[to++] = t[i++]; if (--na === 1) return lastLow(w, t, to, i, j, nb, minGallop)
    }
    minGallop++
  }
}
function mergeHigh(f: any, w: any[], ba: number, na: number, bb: number, nb: number, minGallop: number) {
  const t = w.slice(bb, bb + nb); let to = bb + nb - 1, i = ba + na - 1, j = nb - 1
  w[to--] = w[i--]; if (--na === 0) return restHigh(w, t, to, nb, minGallop); if (nb === 1) return lastHigh(w, t, to, i, j, na, minGallop)
  for (;;) {
    let wa = 0, wb = 0
    for (;;) {
      if (+f(t[j], w[i]) < 0) { w[to--] = w[i--]; wa++; na--; wb = 0; if (na === 0) return restHigh(w, t, to, nb, minGallop); if (wa >= minGallop) break }
      else { w[to--] = t[j--]; wb++; nb--; wa = 0; if (nb === 1) return lastHigh(w, t, to, i, j, na, minGallop); if (wb >= minGallop) break }
    }
    minGallop++
    for (let first = true; wa >= 7 || wb >= 7 || first; first = false) {
      minGallop = minGallop > 2 ? minGallop - 1 : 1
      wa = na - gallopRight(f, w, t[j], ba, na, na - 1)
      if (wa > 0) { for (let k = 0; k < wa; k++) w[to--] = w[i--]; na -= wa; if (na === 0) return restHigh(w, t, to, nb, minGallop) }
      w[to--] = t[j--]; if (--nb === 1) return lastHigh(w, t, to, i, j, na, minGallop)
      wb = nb - gallopLeft(f, t, w[i], 0, nb, nb - 1)
      if (wb > 0) { for (let k = 0; k < wb; k++) w[to--] = t[j--]; nb -= wb; if (nb === 1) return lastHigh(w, t, to, i, j, na, minGallop); if (nb === 0) return restHigh(w, t, to, nb, minGallop) }
      w[to--] = w[i--]; if (--na === 0) return restHigh(w, t, to, nb, minGallop)
    }
    minGallop++
  }
}
function mergeAt(f: any, w: any[], base: number[], len: number[], i: number, minGallop: number) {
  let ba = base[i], na = len[i]; const bb = base[i + 1]; let nb = len[i + 1]
  len[i] = na + nb; base.splice(i + 1, 1); len.splice(i + 1, 1)
  const k = gallopRight(f, w, w[bb], ba, na, 0); ba += k; na -= k; if (na === 0) return minGallop
  nb = gallopLeft(f, w, w[ba + na - 1], bb, nb, nb - 1); if (nb === 0) return minGallop
  return na <= nb ? mergeLow(f, w, ba, na, bb, nb, minGallop) : mergeHigh(f, w, ba, na, bb, nb, minGallop)
}
const runHolds = (len: number[], i: number) => i < 2 || len[i - 2] > len[i - 1] + len[i]
function timSort(w: any[], f: any) {
  const n = w.length; if (n < 2) return
  let left = n, odd = 0, low = 0, minGallop = 7; while (left >= 64) { odd |= left & 1; left >>= 1 }
  const least = left + odd, base: number[] = [], len: number[] = []
  for (left = n; left > 0;) {
    // A run that is there already, turned round if it goes down; a short one is filled up by insertion.
    const end = low + left; let run = 1
    if (left > 1) {
      let last = w[low + 1]; const down = +f(last, w[low]) < 0; run = 2
      while (low + run < end) { const v = w[low + run]; if (+f(v, last) < 0 !== down) break; last = v; run++ }
      if (down) for (let i = low, j = low + run - 1; i < j; i++, j--) { const v = w[i]; w[i] = w[j]; w[j] = v }
    }
    if (run < least) {
      const to = left < least ? left : least
      for (let s = low + run; s < low + to; s++) {
        const v = w[s]; let l = low, r = s; while (l < r) { const m = l + (r - l >> 1); if (+f(v, w[m]) < 0) r = m; else l = m + 1 }
        for (let p = s; p > l; p--) w[p] = w[p - 1]; w[l] = v
      }
      run = to
    }
    base.push(low); len.push(run); low += run; left -= run
    while (len.length > 1) {
      let i = len.length - 2
      if (!runHolds(len, i + 1) || !runHolds(len, i)) { if (len[i - 1] < len[i + 1]) i--; minGallop = mergeAt(f, w, base, len, i, minGallop) } else if (len[i] <= len[i + 1]) minGallop = mergeAt(f, w, base, len, i, minGallop); else break
    }
  }
  while (len.length > 1) { let i = len.length - 2; if (i > 0 && len[i - 1] < len[i + 1]) i--; minGallop = mergeAt(f, w, base, len, i, minGallop) }
}

function sortInPlace(a: any[], f: any) {
  const n = a.length
  if (n < 2) return
  if (f === U) { %%sortPlain(a); return }
  // Holes and undefined go last and are never compared.
  const items: any[] = []; let undefs = 0, holes = 0
  for (let i = 0; i < n; i++) { const v = a[i]; if (v !== U) items.push(v); else if (i in a) undefs++; else holes++ }
  const m = items.length; timSort(items, f)
  for (let i = 0; i < m; i++) a[i] = items[i]
  for (let i = m; i < m + undefs; i++) a[i] = U
  for (let i = m + undefs; i < n; i++) delete a[i]
}

Object.defineProperty(Array.prototype, Symbol.unscopables, { value: Object.assign(Object.create(null), { at: true, copyWithin: true, entries: true, fill: true, find: true, findIndex: true, findLast: true, findLastIndex: true, flat: true, flatMap: true, includes: true, keys: true, toReversed: true, toSorted: true, toSpliced: true, values: true }), writable: false, enumerable: false, configurable: true })

// What an iterator of the program gives, for those who would have to call it once for each: one call of this costs much less.
const addTo = Array.prototype.push
%%listOf = (src: any) => { const out: any[] = []; for (const v of src) addTo.call(out, v); return out }
%%fillWith = function (this: any, src: any, add: any, pairs: boolean) {
  if (!pairs) { for (const v of src) add.call(this, v); return }
  for (const e of src) { if (!isObject(e)) throw new TypeError(`Iterator value ${typeof e === "symbol" ? e.toString() : e} is not an entry object`); add.call(this, e[0], e[1]) }
}
const listValues = Array.prototype[Symbol.iterator]
const makeArray = (C: any, n?: number) => { if (typeof C !== "function" || C === Array || !%%isCtor(C)) return n === U ? [] : n > 4294967295 ? new Array(-1) : []; return n === U ? new C() : new C(n) }
%%def(Array, {
  from(src, f = U, t = U) {
    if (src == null) throw new TypeError(`${%%short(src)} is not iterable`)
    if (f !== U) callable(f)
    const it = src[Symbol.iterator]
    if (it != null) {
      if (typeof it !== "function") throw new TypeError("%Array%.from requires that the property of the first argument, items[Symbol.iterator], when exists, be a function")
      if (f === U && this === Array) { const all = %%itemsOf(src); if (all) return all }
      if (!Array.isArray(src) || it !== listValues) { const o = src; src = { [Symbol.iterator]: () => it.call(o) } }
      const out = makeArray(this); let i = 0
      if (out.constructor === Array) { if (f === U) { for (const v of src) out.push(v) } else for (const v of src) { out.push(t === U ? f(v, i) : f.call(t, v, i)); i++ } return out }
      for (const v of src) { put(out, i, f === U ? v : f.call(t, v, i)); i++ }
      out.length = i
      return out
    }
    const a = Object(src), n = %%long(a), out = makeArray(this, n)
    if (this === Array) { for (let i = 0; i < n; i++) { const v = a[i]; out.push(f === undefined ? v : t === undefined ? f(v, i) : f.call(t, v, i)) } return out }
    for (let i = 0; i < n; i++) put(out, i, f === U ? a[i] : f.call(t, a[i], i))
    out.length = n
    return out
  },
  of(...items) { if (this === Array) return items; const out = makeArray(this, items.length); for (let i = 0; i < items.length; i++) put(out, i, items[i]); out.length = items.length; return out },
  async fromAsync(src, f = U, t = U) {
    const out = makeArray(this); let i = 0
    if (src[Symbol.asyncIterator] != null || src[Symbol.iterator] != null) { for await (const v of src) { put(out, i, f === U ? v : await f.call(t, v, i)); i++ } }
    else for (const n = toLength(src.length); i < n; i++) { const v = await src[i]; put(out, i, f === U ? v : await f.call(t, v, i)) }
    out.length = i
    return out
  },
})

// Iterators.
const IteratorPrototype = %%protoOf(15), GeneratorPrototype = %%protoOf(18), AsyncGeneratorPrototype = %%protoOf(19)
const AsyncIteratorPrototype = { [Symbol.asyncIterator]() { return this } }
%%hide(AsyncIteratorPrototype); Object.setPrototypeOf(AsyncGeneratorPrototype, AsyncIteratorPrototype)
%%def(IteratorPrototype, { [Symbol.iterator]() { return this } }); %%itself = IteratorPrototype[Symbol.iterator]
for (const [i, name] of [[16, "Array Iterator"], [17, "Map Iterator"], [32, "Set Iterator"], [33, "String Iterator"], [18, "Generator"], [19, "AsyncGenerator"], [29, "AsyncFunction"], [30, "GeneratorFunction"], [31, "AsyncGeneratorFunction"], [6, "Symbol"], [7, "BigInt"], [20, "Promise"], [21, "Map"], [22, "Set"], [23, "WeakMap"], [24, "WeakSet"], [27, "ArrayBuffer"]] as any) tag(%%protoOf(i), name)
for (const [i, proto] of [[30, GeneratorPrototype], [31, AsyncGeneratorPrototype]] as any) {
  Object.defineProperty(%%protoOf(i), "prototype", { value: proto, configurable: true })
  Object.defineProperty(proto, "constructor", { value: %%protoOf(i), configurable: true })
}
// Code from strings.
const allowed = () => { if (%%hiddenHook("noStrings")) throw new EvalError("Code generation from strings disallowed for this context") }
%%code = (kind: string, args: any, target: any) => {
  allowed(); const list = Array.from(args, String), body = list.length ? list.pop() : "", params = list.join(","), text = `(${kind} anonymous(${params}\n) {\n${body}\n})`
  if (body.includes("}")) %%compile(`(${kind} anonymous(\n) {\n${body}\n})`, U, U, -2, 0, false); if (/[/)`'"]/.test(params)) %%compile(`(${kind} anonymous(${params}\n) {\n})`, U, U, -2, 0, false)
  const f = %%compile(text, U, U, -2, 0, false)(); if (target !== U && target !== f.constructor && isObject(target.prototype)) Object.setPrototypeOf(f, target.prototype); return f
}
for (const i of [29, 30, 31]) { const F = { [%%protoOf(i)[Symbol.toStringTag]]: function () { return %%code(i === 29 ? "async function" : i === 30 ? "function*" : "async function*", arguments, new.target) } }[%%protoOf(i)[Symbol.toStringTag]]; Object.defineProperty(F, "prototype", { value: %%protoOf(i), writable: false }); Object.defineProperty(%%protoOf(i), "constructor", { value: F, configurable: true }) }
tag(Math, "Math"); tag(JSON, "JSON")
hidden(global, "Iterator", function Iterator() { if (new.target === U || new.target === global.Iterator) throw new TypeError("Abstract class Iterator not directly constructable") })
%%def(global.Iterator, {
  from(o) {
    if (!isObject(o) && typeof o !== "string") throw new TypeError("Iterator.from called on non-object")
    const f = o[Symbol.iterator], it = f != null ? f.call(o) : o
    if (!isObject(it)) throw new TypeError("Iterator.from called on non-object")
    if (it instanceof global.Iterator) return it
    const next = it.next
    return new Wrapped(it, next)
  },
})
const Wrapped = class { #it: any; #next: any; constructor(it: any, next: any) { this.#it = it; this.#next = next } next() { return this.#next.call(this.#it) } return() { const it = this.#it, r = it.return; return r === U ? { value: U, done: true } : r.call(it) } } as any
delete Wrapped.prototype.constructor; Object.setPrototypeOf(Wrapped.prototype, IteratorPrototype)
Object.defineProperty(global.Iterator, "prototype", { value: IteratorPrototype, writable: false, enumerable: false, configurable: false })
// Setting these on what inherits them makes a property there; on this object it fails.
for (const [key, value] of [["constructor", global.Iterator], [Symbol.toStringTag, "Iterator"]]) {
  const label = typeof key === "string" ? key : "[Symbol.toStringTag]"
  Object.defineProperty(IteratorPrototype, key, { enumerable: false, configurable: true,
    get: { ["get " + label]() { return value } }["get " + label],
    set: { ["set " + label](v: any) { if (!isObject(this)) throw new TypeError("set Iterator.prototype." + label + " called on non-object"); if (this === IteratorPrototype) throw new TypeError(`Cannot assign to read only property '${label}' of object '[object Object]'`); if (Object.hasOwn(this, key)) this[key] = v; else %%define(this, key, { value: v, writable: true, enumerable: true, configurable: true }) } }["set " + label] })
}
const HelperPrototype = Object.create(IteratorPrototype); tag(HelperPrototype, "Iterator Helper")
;[%%stackGet, %%stackSet] = [function () { return %%stackOf(this) }, function (v) { %%stackPut(this, v) }];
// A helper is a generator of one of these, with what it draws from for its `this`.
const genReturn = GeneratorPrototype.return
hidden(HelperPrototype, "next", %%helperNext(HelperPrototype, GeneratorPrototype.next))
%%def(HelperPrototype, {
  return() {
    const src = %%helperSource(this), r = genReturn.call(this)
    // One that nobody has asked yet must still close what it draws from.
    if (src !== U) shut(src)
    return r
  },
})
const shut = (it: any) => { const f = it.return; if (f != null && !isObject(f.call(it))) throw new TypeError("return called on non-object") }
// What `flatMap` goes through: an iterator will do as well as what gives one.
const flat = (r: any) => {
  if (!isObject(r)) throw new TypeError("Iterator.prototype.flatMap called on non-object")
  const f = r[Symbol.iterator]
  if (f == null) return r
  const it = f.call(r)
  if (!isObject(it)) throw new TypeError("Result of the Symbol.iterator method is not an object")
  return it
}
const helpers = {
  *map(this: any, next: any, f: any) { let i = 0; for (const v of %%steps(this, next)) yield f(v, i++) },
  *filter(this: any, next: any, f: any) { let i = 0; for (const v of %%steps(this, next)) if (f(v, i++)) yield v },
  *take(this: any, next: any, left: any) { if (left === 0) { shut(this); return } for (const v of %%steps(this, next)) { yield v; if (--left === 0) return } },
  *drop(this: any, next: any, left: any) {
    // Nobody looks at the values that go.
    while (left > 0) { left--; const r = next.call(this); if (!isObject(r)) throw new TypeError(`Iterator result ${%%short(r)} is not an object`); if (r.done) return }
    for (const v of %%steps(this, next)) yield v
  },
  *flatMap(this: any, next: any, f: any) { let i = 0; for (const v of %%steps(this, next)) { const it = flat(f(v, i++)); for (const w of %%steps(it, it.next)) yield w } },
}
for (const k in helpers) helpers[k].prototype = HelperPrototype
const { map: mapOver, filter: filterOver, take: takeOf, drop: dropOf, flatMap: flatOver } = helpers
// What the methods are given is looked at before the iterator is, and if it is no good the iterator is closed.
const close = (it: any) => { try { it.return?.() } catch {} }
const over = (it: any, what: string, f: any) => {
  if (!isObject(it)) throw new TypeError(`Iterator.prototype.${what} called on non-object`)
  if (typeof f !== "function") { close(it); callable(f) }
  return it.next
}
const count = (it: any, what: string, n: any) => {
  if (!isObject(it)) throw new TypeError(`Iterator.prototype.${what} called on non-object`)
  let x: any
  try { x = +n } catch (e) { close(it); throw e }
  if (x !== x || Math.trunc(x) < 0) { close(it); throw new RangeError(`${n} must be positive`) }
  return Math.trunc(x)
}
%%def(IteratorPrototype, {
  map(f) { const next = over(this, "map", f); return mapOver.call(this, next, f) },
  filter(f) { const next = over(this, "filter", f); return filterOver.call(this, next, f) },
  take(n) { const left = count(this, "take", n); return takeOf.call(this, this.next, left) },
  drop(n) { const left = count(this, "drop", n); return dropOf.call(this, this.next, left) },
  flatMap(f) { const next = over(this, "flatMap", f); return flatOver.call(this, next, f) },
  forEach(f) { const next = over(this, "forEach", f); let i = 0; for (const v of %%steps(this, next)) f(v, i++) },
  some(f) { const next = over(this, "some", f); let i = 0; for (const v of %%steps(this, next)) if (f(v, i++)) return true; return false },
  every(f) { const next = over(this, "every", f); let i = 0; for (const v of %%steps(this, next)) if (!f(v, i++)) return false; return true },
  find(f) { const next = over(this, "find", f); let i = 0; for (const v of %%steps(this, next)) if (f(v, i++)) return v },
  reduce(f, ...rest) { const next = over(this, "reduce", f); let acc = rest[0], some = rest.length > 0, i = 0; for (const v of %%steps(this, next)) { if (some) acc = f(acc, v, i); else { acc = v; some = true } i++ } if (!some) throw new TypeError("Reduce of a done iterator with no initial value"); return acc },
  toArray() { const next = over(this, "toArray", callable), out = []; for (const v of %%steps(this, next)) addTo.call(out, v); return out },
})

// Maps and sets.
const { get: mapGet, set: mapSet, entries: mapEntries } = Map.prototype, mapNext = mapEntries.call(new Map()).next
%%def(Map.prototype, {
  get size() { return %%mapSize(this) },
  forEach(f, t = U) {
    if (%%kind(this) !== "Map") throw new TypeError(`Method Map.prototype.forEach called on incompatible receiver ${%%short(this)}`)
    callable(f)
    if (t === U) for (const [k, v] of %%steps(mapEntries.call(this), mapNext)) f(v, k, this)
    else for (const [k, v] of %%steps(mapEntries.call(this), mapNext)) f.call(t, v, k, this)
  },
})
%%def(Map, { groupBy(items, f) { callable(f); const out = new Map(); let i = 0; for (const v of items) { const k = f(v, i++), l = mapGet.call(out, k); if (l) addTo.call(l, v); else mapSet.call(out, k, [v]) } return out } })
hidden(Set.prototype, "keys", Set.prototype.values)
const { has: setHas, values: setValues, add: setAdd, delete: setDelete } = Set.prototype, setNext = setValues.call(new Set()).next
const mySet = (s: any, name: string) => { if (%%kind(s) !== "Set") throw new TypeError(`Method Set.prototype.${name} called on incompatible receiver ${%%short(s)}`); return s }
const fn = (f: any, name: string) => { if (typeof f !== "function") throw new TypeError(`string "${name}" is not a function`); return f }
const setLike = (o: any, name: string) => {
  if (!isObject(o)) throw new TypeError(`Set.prototype.${name} argument must be an object`)
  const size = +o.size
  if (size !== size) throw new TypeError("The .size property is NaN")
  const n = toInt(size)
  if (n < 0) throw new RangeError(`'${n}' is an invalid size`)
  const has = fn(o.has, "has"), keys = fn(o.keys, "keys")
  return { size: n, has: (v: any) => !!has.call(o, v), keys: () => { const it = keys.call(o); if (!isObject(it)) throw new TypeError("Result of the keys method is not an object"); const next = fn(it.next, "next"); return { [Symbol.iterator]() { return this }, next: () => next.call(it), return: () => { const f = it.return; return f == null ? {} : f.call(it) } } } }
}
const sizeOf = (s: any) => %%tableSize(s)
const copySet = (s: any) => { const out = new Set(); for (const v of %%steps(setValues.call(s), setNext)) setAdd.call(out, v); return out }
%%def(Set.prototype, {
  get size() { return %%setSize(this) },
  forEach(f, t = U) {
    if (%%kind(this) !== "Set") throw new TypeError(`Method Set.prototype.forEach called on incompatible receiver ${%%short(this)}`)
    callable(f)
    if (t === U) for (const v of %%steps(setValues.call(this), setNext)) f(v, v, this)
    else for (const v of %%steps(setValues.call(this), setNext)) f.call(t, v, v, this)
  },
  // With a set or a map as they all are, all of it at once.
  union(o) { mySet(this, "union"); const done = %%setOp(this, o, 0); if (done !== U) return done; const b = setLike(o, "union"), keys = b.keys(), out = copySet(this); for (const v of keys) setAdd.call(out, v); return out },
  intersection(o) { mySet(this, "intersection"); const done = %%setOp(this, o, 1); if (done !== U) return done; const b = setLike(o, "intersection"), out = new Set(); if (sizeOf(this) <= b.size) { for (const v of %%steps(setValues.call(this), setNext)) if (b.has(v)) setAdd.call(out, v) } else for (const v of b.keys()) if (setHas.call(this, v)) setAdd.call(out, v); return out },
  difference(o) { mySet(this, "difference"); const done = %%setOp(this, o, 2); if (done !== U) return done; const b = setLike(o, "difference"), out = copySet(this); if (sizeOf(this) <= b.size) { for (const v of %%steps(setValues.call(this), setNext)) if (b.has(v)) setDelete.call(out, v) } else for (const v of b.keys()) setDelete.call(out, v); return out },
  symmetricDifference(o) { mySet(this, "symmetricDifference"); const done = %%setOp(this, o, 3); if (done !== U) return done; const b = setLike(o, "symmetricDifference"), keys = b.keys(), out = copySet(this); for (const v of keys) if (setHas.call(this, v)) setDelete.call(out, v); else setAdd.call(out, v); return out },
  isSubsetOf(o) { mySet(this, "isSubsetOf"); const done = %%setOp(this, o, 4); if (done !== U) return done; const b = setLike(o, "isSubsetOf"); if (sizeOf(this) > b.size) return false; for (const v of %%steps(setValues.call(this), setNext)) if (!b.has(v)) return false; return true },
  isSupersetOf(o) { mySet(this, "isSupersetOf"); const done = %%setOp(this, o, 5); if (done !== U) return done; const b = setLike(o, "isSupersetOf"); if (sizeOf(this) < b.size) return false; for (const v of b.keys()) if (!setHas.call(this, v)) return false; return true },
  isDisjointFrom(o) { mySet(this, "isDisjointFrom"); const done = %%setOp(this, o, 6); if (done !== U) return done; const b = setLike(o, "isDisjointFrom"); if (sizeOf(this) <= b.size) { for (const v of %%steps(setValues.call(this), setNext)) if (b.has(v)) return false } else for (const v of b.keys()) if (setHas.call(this, v)) return false; return true },
})

// Numbers, booleans, symbols, functions.
for (const [k, value] of Object.entries({ MAX_SAFE_INTEGER: 9007199254740991, MIN_SAFE_INTEGER: -9007199254740991, MAX_VALUE: 1.7976931348623157e308, MIN_VALUE: 5e-324, EPSILON: 2 ** -52, POSITIVE_INFINITY: Infinity, NEGATIVE_INFINITY: -Infinity, NaN: NaN })) Object.defineProperty(Number, k, { value })
hidden(Number, "parseInt", parseInt); hidden(Number, "parseFloat", parseFloat)
for (const [k, value] of Object.entries({ PI: 3.141592653589793, E: 2.718281828459045, LN2: 0.6931471805599453, LN10: 2.302585092994046, LOG2E: 1.4426950408889634, LOG10E: 0.4342944819032518, SQRT2: 1.4142135623730951, SQRT1_2: 0.7071067811865476 })) Object.defineProperty(Math, k, { value })
Object.defineProperty(Symbol.prototype, "description", { get: { "get description"() { return %%symbolText(this) } }["get description"], enumerable: false, configurable: true })
Object.defineProperty(Symbol.prototype, Symbol.toPrimitive, { value: { "[Symbol.toPrimitive]"(hint) { return Symbol.prototype.valueOf.call(this) } }["[Symbol.toPrimitive]"], enumerable: false, configurable: true })
const grouped = (digits: string) => { let s = ""; for (let i = 0; i < digits.length; i++) { if (i && (digits.length - i) % 3 === 0) s += ","; s += digits[i] } return s }
const localeNumber = (x: any, o: any = {}) => {
  if (typeof x === "bigint") return (x < 0n ? "-" : "") + grouped(String(x < 0n ? -x : x))
  if (x !== x) return "NaN"
  const percent = o.style === "percent"; if (percent) x *= 100
  if (x === Infinity || x === -Infinity) return x < 0 ? "-∞" : "∞"
  const cur = o.style === "currency"
  const min = o.minimumFractionDigits ?? (cur ? 2 : 0), max = o.maximumFractionDigits ?? Math.max(min, cur ? 2 : percent ? 0 : 3)
  let s = Math.abs(x).toFixed(max)
  if (o.maximumSignificantDigits) s = String(+Math.abs(x).toPrecision(o.maximumSignificantDigits))
  let [a, b = ""] = s.split(".")
  while (b.length > min && b.endsWith("0")) b = b.slice(0, -1)
  if (o.minimumIntegerDigits) a = a.padStart(o.minimumIntegerDigits, "0")
  const sym = cur ? ({ USD: "$", EUR: "€", GBP: "£", JPY: "¥", CNY: "CN¥" } as any)[o.currency] ?? o.currency + " " : ""
  return (x < 0 || Object.is(x, -0) ? "-" : "") + sym + (o.useGrouping === false ? a : grouped(a)) + (b ? "." + b : "") + (percent ? "%" : "")
}
%%localeNumber = localeNumber
// With ICU at hand (`node/boot/intl.js`) this gives what it has for these.
%%intl = U
const numberValue = Number.prototype.valueOf, bigValue = BigInt.prototype.valueOf
// Groups of three, where nobody asked for anything else and no more than three digits are behind the point; otherwise null. What the language
// of the machine does with numbers is looked at once.
let usualGroups: boolean | undefined
const quickLocale = (x: number) => {
  if (!(x < 1e15 && x > -1e15) || x === 0) return null
  if (usualGroups === U) usualGroups = !%%intl || %%intl().number(-1234567.891, U, U) === "-1,234,567.891" && %%intl().number(1234, U, U) === "1,234"
  const s = `${x}`; let end = s.length
  if ((x | 0) !== x) { const p = s.indexOf("."); if (p >= 0) { if (end - p > 4) return null; end = p } else if (x < 1 && x > -1) return null }
  if (!usualGroups) return null
  let k = x < 0 ? 1 : 0; if (end - k < 4) return s
  let from = 0, out = ""; k += (end - k - 1) % 3 + 1
  for (; k < end; k += 3) { out += s.slice(from, k) + ","; from = k }
  return out + s.slice(from)
}
%%def(Number.prototype, { toLocaleString(l = U, o = U) { const x = numberValue.call(this); if (l === U && o === U) { const t = quickLocale(x); if (t !== null) return t } return %%intl ? %%intl().number(x, l, o) : localeNumber(x, o) } })
%%def(BigInt.prototype, { toLocaleString() { const x = bigValue.call(this); return %%intl ? %%intl().number(x, arguments[0], arguments[1]) : localeNumber(x) } })

// Errors.
Object.defineProperty(Error, "stackTraceLimit", { value: 10, writable: true, enumerable: true, configurable: true })
const defineError = (name: string, C: any) => { Object.defineProperty(C.prototype, "name", { value: name, writable: true, configurable: true }); Object.defineProperty(C.prototype, "message", { value: "", writable: true, configurable: true }); hidden(global, name, C) }
defineError("AggregateError", function AggregateError(errors, message, options) {
  const e = %%construct(Error, message === U ? [U, options] : [message, options], new.target || AggregateError); hidden(e, "errors", [...errors]); return e
})
defineError("SuppressedError", function SuppressedError(error, suppressed, message) {
  const e = %%construct(Error, [message], new.target || SuppressedError); hidden(e, "error", error); hidden(e, "suppressed", suppressed); return e
})
for (const C of [global.AggregateError, global.SuppressedError]) { Object.setPrototypeOf(C, Error); Object.setPrototypeOf(C.prototype, Error.prototype) }

// Reflect, Proxy.revocable, JSON.parse.
const mustObject = (o: any, name: string) => { if (!isObject(o)) throw new TypeError(`Reflect.${name} called on non-object`); return o }
hidden(global, "Reflect", %%def(global.Reflect, {
  construct(C, args, nt = C) { if (!%%isCtor(C)) throw new TypeError(`${%%short(C)} is not a constructor`); if (!%%isCtor(nt)) throw new TypeError(`${%%short(nt)} is not a constructor`); return %%construct(C, args, nt) },
  defineProperty(o, k, d) { return %%define(mustObject(o, "defineProperty"), k, d) },
  deleteProperty(o, k) { return %%delete(o, k) },
  get(o, k, r = o) { mustObject(o, "get"); return r === o ? o[k] : %%getAs(o, k, r) },
  getOwnPropertyDescriptor(o, k) { return Object.getOwnPropertyDescriptor(mustObject(o, "getOwnPropertyDescriptor"), k) },
  getPrototypeOf(o) { return Object.getPrototypeOf(mustObject(o, "getPrototypeOf")) },
  has(o, k) { return %%has(o, k) },
  isExtensible(o) { return Object.isExtensible(mustObject(o, "isExtensible")) },
  ownKeys(o) { return %%ownKeys(o) },
  preventExtensions(o) { return %%prevent(mustObject(o, "preventExtensions")) },
  set(o, k, v, r = o) { return %%setAs(mustObject(o, "set"), k, v, r) },
  setPrototypeOf(o, p) { return %%setProtoOf(mustObject(o, "setPrototypeOf"), p) },
}))
tag(global.Reflect, "Reflect")
%%def(Proxy, { revocable(t, h) { const proxy = new Proxy(t, h); return { proxy, revoke: [() => { %%proxyParts(proxy, true) }][0] } } })
%%def(JSON, {
  parse(text, f) {
    const v = %%jsonParse(text)
    if (typeof f !== "function") return v
    const walk = (o: any, k: string): any => {
      const v = o[k]
      if (isObject(v)) for (const i of Array.isArray(v) ? Array.from({ length: %%long(v) }, (_, i) => String(i)) : Object.keys(v)) { const r = walk(v, i); if (r === U) %%delete(v, i); else %%define(v, i, { value: r, writable: true, enumerable: true, configurable: true }) }
      return f.call(o, k, v)
    }
    return walk({ "": v }, "")
  },
})

// Weak references are weak tables of one entry.
const weakAdd = WeakSet.prototype.add, only = (o: any) => { const s = new WeakSet; weakAdd.call(s, o); return s }, entry = (w: any) => %%weakList(w)
const weakly = (v: any) => isObject(v) || (typeof v === "symbol" && Symbol.keyFor(v) === U)
%%def(Error, { isError(v) { return %%isError(v) } })
hidden(global, "WeakRef", class WeakRef { #to: any; constructor(o: any) { if (!weakly(o)) throw new TypeError("WeakRef: invalid target"); this.#to = %%weakCell(o) } deref() { if (!(isObject(this) && #to in this)) throw new TypeError(`Method WeakRef.prototype.deref called on incompatible receiver ${%%short(this)}`); return %%weakTo(this.#to) } }); tag(global.WeakRef.prototype, "WeakRef")
// With what each one is to tell of. The collector knows this table: one that nobody refers to stays until it has told, if it can.
const registries = new WeakMap(); %%weakList(registries, true)
hidden(global, "FinalizationRegistry", class FinalizationRegistry {
  #f: any; #cells: any[] = []
  constructor(f: any) { if (typeof f !== "function") throw new TypeError("FinalizationRegistry: cleanup must be callable"); this.#f = f }
  register(o: any, held: any, ...rest: any[]) { const cells = this.#cells; if (!weakly(o)) throw new TypeError("FinalizationRegistry.prototype.register: invalid target"); if (Object.is(o, held)) throw new TypeError("FinalizationRegistry.prototype.register: target and holdings must not be same"); const t = rest[0]; if (!weakly(t) && t !== U) throw new TypeError(`Invalid unregisterToken ('${String(t)}')`); cells.push([only(o), held, t === U ? U : t === o ? 0 : only(t)]); if (cells.length === 1) registries.set(this, cells) }
  #keep(l: any[]) { this.#cells = l; if (l.length) registries.set(this, l); else registries.delete(this) }
  unregister(t: any) { const cells = this.#cells; if (!weakly(t)) throw new TypeError(`Invalid unregisterToken ('${String(t)}')`); this.#keep(cells.filter((c) => c[2] === U || entry(c[2] === 0 ? c[0] : c[2])[0] !== t)); return this.#cells.length !== cells.length }
  // The callbacks that are due, with what they are to be told.
  static { %%finalize = () => { const due: any[] = []; const all = entry(registries); for (let i = 0; i < all.length; i += 2) { const r = all[i], gone = r.#cells.filter((c) => entry(c[0]).length === 0); if (!gone.length) continue; r.#keep(r.#cells.filter((c) => entry(c[0]).length !== 0)); for (const c of gone) due.push([r.#f, c[1]]) } return due }; %%finish = () => { for (const [f, held] of %%finalize()) f(held) } }
}); tag(global.FinalizationRegistry.prototype, "FinalizationRegistry")
