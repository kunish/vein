// What a program expects of its host: timers, text, URLs, events, and `process`.
const timers = new Map<number, any>()
class Timeout {
  #id = 0; #f; #ms; #every
  constructor(f: any, ms: any, every: boolean, args: any[]) { this.#f = args.length ? () => f(...args) : () => f(); this.#ms = ms; this.#every = every; this.#start() }
  #start() { this.#id = %%timer(() => { if (!this.#every) timers.delete(this.#id); this.#f.call(this) }, this.#ms, this.#every); timers.set(this.#id, this) }
  ref() { %%clearTimer(this.#id, true); return this }
  unref() { %%clearTimer(this.#id, false); return this }
  hasRef() { return timers.has(this.#id) }
  refresh() { this.close(); this.#start(); return this }
  close() { %%clearTimer(this.#id); timers.delete(this.#id); return this }
  [Symbol.toPrimitive]() { return this.#id }
  [Symbol.dispose]() { this.close() }
}
class Immediate { #id; constructor(f: any, args: any[]) { this.#id = %%timer(() => f(...args), 0, false, true) } ref() { return this } unref() { return this } hasRef() { return true } close() { %%clearTimer(this.#id) } [Symbol.dispose]() { this.close() } }
const badCallback = (f: any) => { if (typeof f !== "function") throw coded(new TypeError(`The "callback" argument must be of type function. Received ${f === null ? "null" : typeof f === "undefined" ? "undefined" : `type ${typeof f} (${inspect(f)})`}`), "ERR_INVALID_ARG_TYPE"); return f }
const coded = (e: any, code: string) => { e.code = code; if (typeof e.stack === "string") e.stack = e.stack.replace(e.name, `${e.name} [${code}]`); hidden(e, "stack", e.stack); return e }
%%coded = coded
const stop = (t: any) => { if (t == null) return; if (typeof t === "object") t.close?.(); else timers.get(+t)?.close() }
%%def(global, {
  setTimeout(f, ms, ...args) { return new Timeout(badCallback(f), ms, false, args) },
  setInterval(f, ms, ...args) { return new Timeout(badCallback(f), ms, true, args) },
  setImmediate(f, ...args) { return new Immediate(badCallback(f), args) },
  clearTimeout(t) { stop(t) }, clearInterval(t) { stop(t) }, clearImmediate(t) { stop(t) },
  queueMicrotask(f) { %%enqueue(badCallback(f), U) },
  structuredClone(v) { return clone(v, new Map()) },
  btoa(s) { s = String(s); const b = []; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (c > 255) throw new DOMException("Invalid character", "InvalidCharacterError"); b.push(c) } return toBase64(b) },
  atob(s) { s = String(s).replace(/[\t\n\f\r ]/g, ""); if (s.length % 4 === 0) s = s.replace(/==?$/, ""); if (s.length % 4 === 1 || /[^A-Za-z0-9+/]/.test(s)) throw new DOMException("The string to be decoded is not correctly encoded.", "InvalidCharacterError"); let out = ""; for (const b of fromBase64(s)) out += String.fromCharCode(b); return out },
})
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
const toBase64 = (b: any, url = false) => { let s = ""; for (let i = 0; i < b.length; i += 3) { const n = b[i] << 16 | (b[i + 1] ?? 0) << 8 | (b[i + 2] ?? 0); s += B64[n >> 18] + B64[n >> 12 & 63] + (i + 1 < b.length ? B64[n >> 6 & 63] : "=") + (i + 2 < b.length ? B64[n & 63] : "=") } return url ? s.replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "") : s }
const fromBase64 = (s: string) => { const out: number[] = []; let n = 0, bits = 0; for (const c of s) { if (c === "=") break; const v = c === "-" ? 62 : c === "_" ? 63 : B64.indexOf(c); if (v < 0) continue; n = n << 6 | v; bits += 6; if (bits >= 8) { bits -= 8; out.push(n >> bits & 255); n &= (1 << bits) - 1 } } return out }
const DOM_CODES: any = { IndexSizeError: 1, NotFoundError: 8, NotSupportedError: 9, InvalidStateError: 11, SyntaxError: 12, InvalidCharacterError: 5, DataCloneError: 25, AbortError: 20, TimeoutError: 23 }
hidden(global, "DOMException", class DOMException extends Error { #name; constructor(message = "", o: any = "Error") { super(message); this.#name = typeof o === "string" ? o : o?.name ?? "Error"; if (o && typeof o === "object" && "cause" in o) hidden(this, "cause", o.cause); hidden(this, "stack", String(this.stack).replace("Error", this.#name === "Error" ? "Error" : `DOMException [${this.#name}]`)) } get name() { return this.#name } get code() { return DOM_CODES[this.#name] ?? 0 } }); tag(global.DOMException.prototype, "DOMException")
const clone = (v: any, seen: Map<any, any>): any => {
  if (typeof v === "function" || typeof v === "symbol") throw new DOMException(`${typeof v === "symbol" ? v.toString() : String(v)} could not be cloned.`, "DataCloneError")
  if (typeof v !== "object" || v === null) return v
  if (seen.has(v)) return seen.get(v)
  const keep = (o: any) => { seen.set(v, o); return o }, kind = %%kind(v)
  switch (kind) {
    case "Array": { const o = keep(new Array(v.length)); for (const k of Object.keys(v)) o[k] = clone(v[k], seen); return o }
    case "Date": return keep(new Date(v.getTime()))
    case "RegExp": return keep(new RegExp(v.source, v.flags))
    case "Boxed": return keep(Object(v.valueOf()))
    case "Map": { const o = keep(new Map()); for (const [k, x] of [...v]) o.set(clone(k, seen), clone(x, seen)); return o }
    case "Set": { const o = keep(new Set()); for (const x of [...v]) o.add(clone(x, seen)); return o }
    case "ArrayBuffer": return keep(v.slice(0))
    case "Typed": { const [t, b, off, n] = %%typedInfo(v); return keep(new global[TYPES[t]](clone(b, seen), off, n)) }
    case "Error": { const n = ["EvalError", "RangeError", "ReferenceError", "SyntaxError", "TypeError", "URIError"].includes(v.name) ? v.name : "Error"; const e = keep(Object.create(global[n].prototype)); const r = new global[n](v.message); if (!Object.hasOwn(v, "message")) delete r.message; hidden(r, "stack", v.stack); if (Object.hasOwn(v, "cause")) hidden(r, "cause", clone(v.cause, seen)); return keep(r) }
    case "Object": case "Arguments": { const o: any = keep({}); for (const k of Object.keys(v)) o[k] = clone(v[k], seen); return o }
  }
  throw new DOMException(`${%%short(v)} could not be cloned.`, "DataCloneError")
}

// Text.
const utf8 = (s: string): any => new Uint8Array(%%utf8(s))
hidden(global, "TextEncoder", class TextEncoder { get encoding() { return "utf-8" } encode(s: any = "") { return utf8(String(s)) } encodeInto(s: any, to: any) { let read = 0, written = 0; for (const c of String(s)) { const b = utf8(c); if (written + b.length > to.length) break; to.set(b, written); written += b.length; read += c.length } return { read, written } } })
const asBytes = (v: any): any => { if (v === U) return new Uint8Array(0); if (%%bufferSize(v) !== U) return new Uint8Array(v); if (ArrayBuffer.isView(v)) return new Uint8Array(v.buffer, v.byteOffset, v.byteLength); throw new TypeError('The "input" argument must be an instance of ArrayBuffer or ArrayBufferView') }
hidden(global, "TextDecoder", class TextDecoder {
  #rest: number[] = []; #start = true; encoding; fatal; ignoreBOM
  constructor(label: any = "utf-8", o: any = {}) { label = String(label).trim().toLowerCase(); if (["utf8", "utf-8", "unicode-1-1-utf-8"].includes(label)) this.encoding = "utf-8"; else if (["utf-16le", "utf-16"].includes(label)) this.encoding = "utf-16le"; else if (["latin1", "ascii", "iso-8859-1", "windows-1252"].includes(label)) this.encoding = "windows-1252"; else throw new RangeError(`The "${label}" encoding is not supported`); this.fatal = !!o.fatal; this.ignoreBOM = !!o.ignoreBOM }
  decode(input?: any, o: any = {}) {
    let b = asBytes(input)
    if (this.encoding === "windows-1252") return Array.from(b, (c: any) => String.fromCharCode(c)).join("")
    if (this.#rest.length) { const j = new Uint8Array(this.#rest.length + b.length); j.set(this.#rest); j.set(b, this.#rest.length); b = j; this.#rest = [] }
    if (this.encoding === "utf-16le") { let s = ""; for (let i = 0; i + 1 < b.length; i += 2) s += String.fromCharCode(b[i] | b[i + 1] << 8); return s }
    if (o.stream) { let k = b.length; for (let i = 1; i <= 3 && i <= b.length; i++) { const c = b[b.length - i]; if ((c & 0xc0) === 0x80) continue; if ((c >= 0xc0 && i < 2) || (c >= 0xe0 && i < 3) || (c >= 0xf0 && i < 4)) k = b.length - i; break } this.#rest = [...b.subarray(k)]; b = b.subarray(0, k) }
    let s = %%utf8Text(b)
    if (this.fatal && s.includes("\ufffd")) { const again = utf8(s); if (again.length !== b.length || again.some((x: any, i: any) => x !== b[i])) throw coded(new TypeError(`The encoded data was not valid for encoding ${this.encoding}`), "ERR_ENCODING_INVALID_ENCODED_DATA") }
    if (this.#start && !this.ignoreBOM && s[0] === "\ufeff") s = s.slice(1)
    this.#start = !o.stream
    return s
  }
})

// Buffer.
const encodings = (e: any) => { const x = String(e ?? "utf8").toLowerCase(); return x === "utf-8" ? "utf8" : x === "binary" ? "latin1" : x === "ucs2" || x === "ucs-2" || x === "utf-16le" ? "utf16le" : x }
const wrap = (u: any) => new Buffer(u.buffer, u.byteOffset, u.byteLength)
// Where something is in a Buffer: the first place from `from` on, or the last one up to there. Counted from the end when negative.
const search = (b: any, v: any, from: any, e: any, first: boolean): number => {
  if (typeof from === "string") { e = from; from = U }
  const wide = typeof v === "string" && encodings(e) === "utf16le", n = wide ? b.length & ~1 : b.length; from = +from; if (from !== from) from = first ? 0 : n; from = Math.trunc(Math.min(Math.max(from, -0x80000000), 0x7fffffff))
  const what = typeof v === "number" ? new Uint8Array([v]) : typeof v === "string" ? Buffer.from(v, e) : v
  if (!ArrayBuffer.isView(what)) throw coded(new TypeError(`The "value" argument must be one of type number or string or an instance of Buffer or Uint8Array.`), "ERR_INVALID_ARG_TYPE")
  const m = what.byteLength; let i = from
  if (i < 0) i = i + n >= 0 ? i + n : first || !m ? 0 : -1; else if (i + m > n) i = !m ? n : first ? -1 : n - 1
  if (!m) return i
  if (i < 0 || !n || m > n || first && i + m > n) return -1
  const step = wide ? 2 : 1; return %%bufFind(b, what, i - (wide && i % 2 ? 1 : 0), first ? n : 0, first ? step : -step)
}
class Buffer extends Uint8Array {
  static from(v: any, a?: any, b?: any): any {
    if (typeof v === "string") {
      const e = encodings(a)
      if (e === "utf8") return wrap(utf8(v))
      const bytes = e === "hex" ? (v.match(/^(?:[0-9a-fA-F]{2})*/)![0].match(/../g) ?? []).map((h) => parseInt(h, 16)) : e === "base64" || e === "base64url" ? fromBase64(v) : e === "utf16le" ? Array.from({ length: v.length * 2 }, (_, i) => v.charCodeAt(i >> 1) >> (i & 1 ? 8 : 0) & 255) : e === "latin1" || e === "ascii" ? Array.from({ length: v.length }, (_, i) => v.charCodeAt(i) & 255) : U
      if (!bytes) throw coded(new TypeError(`Unknown encoding: ${a}`), "ERR_UNKNOWN_ENCODING")
      return wrap(new Uint8Array(bytes))
    }
    if (%%bufferSize(v) !== U) return new Buffer(v, a, b)
    if (v?.type === "Buffer" && Array.isArray(v.data)) v = v.data
    if (!isObject(v)) throw coded(new TypeError(`The first argument must be of type string or an instance of Buffer, ArrayBuffer, or Array or an Array-like Object. Received ${v == null ? v : `type ${typeof v} (${inspect(v)})`}`), "ERR_INVALID_ARG_TYPE")
    return wrap(new Uint8Array(v))
  }
  static alloc(n: number, fill?: any, e?: any) { const b = new Buffer(n); return fill === U ? b : b.fill(fill, e) }
  static allocUnsafe(n: number) { return new Buffer(n) }
  static isBuffer(v: any) { return v instanceof Buffer }
  static isEncoding(e: any) { return ["utf8", "hex", "base64", "base64url", "latin1", "ascii", "utf16le"].includes(encodings(e)) }
  static byteLength(v: any, e?: any) { return typeof v === "string" ? Buffer.from(v, e).length : v.byteLength }
  static concat(list: any[], n = list.reduce((s, b) => s + b.length, 0)) { const out = Buffer.alloc(n); let at = 0; for (const b of list) { if (at >= n) break; out.set(b.length > n - at ? b.subarray(0, n - at) : b, at); at += b.length } return out }
  static compare(a: any, b: any) { return a.compare(b) }
  toString(e?: any, from = 0, to = this.length) {
    const b = from === 0 && to >= this.length ? this : this.subarray(from, to)
    switch (encodings(e)) {
      case "utf8": return %%utf8Text(b)
      case "hex": return Array.from(b, (x: any) => pad16(x)).join("")
      case "base64": return toBase64(b)
      case "base64url": return toBase64(b, true)
      case "utf16le": return new TextDecoder("utf-16le", { ignoreBOM: true }).decode(b)
      case "latin1": return Array.from(b, (x: any) => String.fromCharCode(x)).join("")
      case "ascii": return Array.from(b, (x: any) => String.fromCharCode(x & 127)).join("")
    }
    throw coded(new TypeError(`Unknown encoding: ${e}`), "ERR_UNKNOWN_ENCODING")
  }
  toJSON() { return { type: "Buffer", data: Array.from(this) } }
  equals(b: any) { return this.compare(b) === 0 }
  compare(b: any) { for (let i = 0; i < this.length && i < b.length; i++) if (this[i] !== b[i]) return this[i] < b[i] ? -1 : 1; return Math.sign(this.length - b.length) }
  slice(a?: any, b?: any): any { return this.subarray(a, b) }
  write(s: string, at = 0, n?: any, e?: any) { if (typeof at === "string") { e = at; at = 0 } else if (typeof n === "string") { e = n; n = U } const b = Buffer.from(s, e).subarray(0, Math.min(n ?? Infinity, this.length - (at as number))); this.set(b, at as number); return b.length }
  copy(to: any, at = 0, a = 0, b = this.length) { const s = this.subarray(a, Math.min(b, a + to.length - at)); to.set(s, at); return s.length }
  fill(v: any, a?: any, b?: any, e?: any): any { if (typeof v === "string") { if (typeof a === "string") { e = a; a = U } const src = Buffer.from(v, e); if (src.length) for (let i = a ?? 0, k = 0; i < (b ?? this.length); i++, k++) this[i] = src[k % src.length]; else super.fill(0, a, b); return this } return super.fill(v, a, b) }
  indexOf(v: any, from?: any, e?: any): any { return search(this, v, from, e, true) }
  lastIndexOf(v: any, from?: any, e?: any): any { return search(this, v, from, e, false) }
  includes(v: any, from?: any, e?: any): any { return this.indexOf(v, from, e) !== -1 }
  [custom]() { const n = Math.min(50, this.length); let s = Array.from(this.subarray(0, n), (x: any) => pad16(x)).join(" "); if (this.length > n) s += ` ... ${this.length - n} more byte${this.length - n > 1 ? "s" : ""}`; return `<Buffer${s ? " " + s : ""}>` }
}
{
  const dv = (b: any) => new DataView(b.buffer, b.byteOffset, b.byteLength), names: any = [["UInt8", "Uint8", 1], ["Int8", "Int8", 1], ["UInt16", "Uint16", 2], ["Int16", "Int16", 2], ["UInt32", "Uint32", 4], ["Int32", "Int32", 4], ["Float", "Float32", 4], ["Double", "Float64", 8], ["BigUInt64", "BigUint64", 8], ["BigInt64", "BigInt64", 8]]
  const outside = (b: any, at: number, n: number) => { if (at < 0 || at + n > b.length) throw coded(new RangeError(`The value of "offset" is out of range. It must be >= 0 and <= ${b.length - n}. Received ${at}`), "ERR_OUT_OF_RANGE") }
  for (const [a, b, n] of names) for (const end of n === 1 ? [""] : ["LE", "BE"]) {
    const read = { ["read" + a + end](at = 0) { outside(this, at, n); return dv(this)["get" + b](at, end === "LE") } }, write = { ["write" + a + end](v: any, at = 0) { outside(this, at, n); dv(this)["set" + b](at, v, end === "LE"); return at + n } }
    for (const o of [read, write]) for (const k of Object.keys(o)) { hidden(Buffer.prototype, k, o[k]); hidden(Buffer.prototype, k.replace("UInt", "Uint"), o[k]) }
  }
}
hidden(global, "Buffer", Buffer)

// Events.
hidden(global, "Event", class Event {
  #type; #o; #stop = 0; #prevented = false; target: any = null; currentTarget: any = null; timeStamp = %%clock()
  constructor(type: any, o: any = {}) { this.#type = String(type); this.#o = o ?? {} }
  get type() { return this.#type } get bubbles() { return !!this.#o.bubbles } get cancelable() { return !!this.#o.cancelable } get composed() { return !!this.#o.composed } get defaultPrevented() { return this.#prevented } get stopped() { return this.#stop }
  preventDefault() { if (this.cancelable) this.#prevented = true } stopPropagation() { this.#stop ||= 1 } stopImmediatePropagation() { this.#stop = 2 }
}); tag(global.Event.prototype, "Event")
hidden(global, "CustomEvent", class CustomEvent extends Event { #d; constructor(type: any, o: any = {}) { super(type, o); this.#d = o?.detail ?? null } get detail() { return this.#d } })
hidden(global, "EventTarget", class EventTarget {
  #map = new Map<string, any[]>()
  addEventListener(type: string, f: any, o: any = {}) { if (f == null) return; const once = typeof o === "object" && !!o?.once, capture = typeof o === "boolean" ? o : !!o?.capture; const l = this.#map.get(type) ?? []; if (l.some((x) => x.f === f && x.capture === capture)) return; if (o?.signal?.aborted) return; l.push({ f, once, capture }); this.#map.set(type, l); o?.signal?.addEventListener("abort", () => this.removeEventListener(type, f, o), { once: true }) }
  removeEventListener(type: string, f: any, o: any = {}) { const capture = typeof o === "boolean" ? o : !!o?.capture; const l = this.#map.get(type); if (l) this.#map.set(type, l.filter((x) => x.f !== f || x.capture !== capture)) }
  dispatchEvent(e: any) { e.target = e.currentTarget = this; for (const x of [...this.#map.get(e.type) ?? []]) { if (x.once) this.#map.set(e.type, this.#map.get(e.type)!.filter((y) => y !== x)); try { if (typeof x.f === "function") x.f.call(this, e); else x.f.handleEvent(e) } catch (err) { %%enqueue(() => { throw err }, U) } if (e.stopped === 2) break } return !e.defaultPrevented }
}); tag(global.EventTarget.prototype, "EventTarget")
const abort = new WeakMap()
const signalFor = () => { const s = Object.create(AbortSignal.prototype), t = new EventTarget(); abort.set(s, { t, aborted: false, reason: U }); return s }
const abortNow = (s: any, reason: any) => { const st = abort.get(s); if (st.aborted) return; st.aborted = true; st.reason = reason === U ? new DOMException("This operation was aborted", "AbortError") : reason; const e = new Event("abort"); s.onabort?.(e); st.t.dispatchEvent(e) }
hidden(global, "AbortSignal", class AbortSignal {
  onabort: any
  constructor() { throw new TypeError("Illegal constructor") }
  get aborted() { return abort.get(this).aborted } get reason() { return abort.get(this).reason }
  throwIfAborted() { if (this.aborted) throw this.reason }
  addEventListener(...a: any) { abort.get(this).t.addEventListener(...a) } removeEventListener(...a: any) { abort.get(this).t.removeEventListener(...a) } dispatchEvent(e: any) { return abort.get(this).t.dispatchEvent(e) }
  static abort(r?: any) { const s = signalFor(); abortNow(s, r); return s }
  static timeout(ms: number) { const s = signalFor(); setTimeout(() => abortNow(s, new DOMException("The operation was aborted due to timeout", "TimeoutError")), ms).unref(); return s }
  static any(list: any) { const s = signalFor(); for (const x of list) { if (x.aborted) { abortNow(s, x.reason); break } x.addEventListener("abort", () => abortNow(s, x.reason), { once: true }) } return s }
}); tag(global.AbortSignal.prototype, "AbortSignal")
hidden(global, "AbortController", class AbortController { #s = signalFor(); get signal() { return this.#s } abort(r?: any) { abortNow(this.#s, r) } }); tag(global.AbortController.prototype, "AbortController")

// URLs, by the WHATWG rules that matter for ordinary ones.
const PORTS: any = { "http:": "80", "https:": "443", "ws:": "80", "wss:": "443", "ftp:": "21", "file:": "" }
const escapeWith = (s: string, bad: RegExp) => { let out = ""; for (const c of s) out += c > "~" || c < "!" || bad.test(c) ? (c === "\n" || c === "\t" || c === "\r" ? "" : encodeWith(c, "")) : c; return out }
const invalidUrl = (input: string, base?: any) => { const e: any = coded(new TypeError("Invalid URL"), "ERR_INVALID_URL"); e.input = input; if (base !== U) e.base = base; return e }
const squash = (path: string) => { const out: string[] = [], parts = path.split("/"); parts.shift(); parts.forEach((p, i) => { const last = i === parts.length - 1, q = p.toLowerCase().replaceAll("%2e", "."); if (q === "..") { out.pop(); if (last) out.push("") } else if (q === ".") { if (last) out.push("") } else out.push(p) }); return "/" + out.join("/") }
const parseV6 = (h: string): number[] | null => {
  const v4 = /^(.*:)(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h)
  if (v4) { const p = v4.slice(2).map(Number); if (p.some((x) => x > 255) || v4.slice(2).some((x) => /^0\d/.test(x))) return null; h = v4[1] + (p[0] * 256 + p[1]).toString(16) + ":" + (p[2] * 256 + p[3]).toString(16) }
  const sides = h.split("::"); if (sides.length > 2) return null
  const [a, b] = sides.map((s) => s === "" ? [] : s.split(":")); if ([...a, ...b ?? []].some((x) => !/^[0-9a-f]{1,4}$/i.test(x))) return null
  const n = a.length + (b?.length ?? 0); if (b ? n > 7 : n !== 8) return null
  return [...a, ...Array(8 - n).fill("0"), ...b ?? []].map((x) => parseInt(x, 16))
}
/// The longest run of zeros, if longer than one, is left out.
const showV6 = (p: number[]) => {
  let from = -1, most = 1
  for (let i = 0; i < 8; i++) { let j = i; while (j < 8 && p[j] === 0) j++; if (j - i > most) { most = j - i; from = i } }
  const hex = (l: number[]) => l.map((x) => x.toString(16)).join(":")
  return from < 0 ? hex(p) : hex(p.slice(0, from)) + "::" + hex(p.slice(from + most))
}
const parseHost = (h: string, special: boolean) => {
  if (h.startsWith("[")) { const p = h.endsWith("]") ? parseV6(h.slice(1, -1)) : null; return p && `[${showV6(p)}]` }
  if (!special) return /[\0\t\n\r #/<>?@[\\\]^|]/.test(h) ? null : escapeWith(h, /[]/)
  try { h = decodeURIComponent(h).toLowerCase() } catch { return null }
  if (h === "" || /[\0-\x20"#%/:<>?@[\\\]^`{|}\x7f]/.test(h)) return null
  if (/[^\0-\x7f]/.test(h)) h = h.normalize("NFKC").toLowerCase().split(".").map((l) => /[^\0-\x7f]/.test(l) ? "xn--" + punycode(l) : l).join(".")
  if (/^[\d.xa-f]+$/.test(h) && /(^|\.)(\d+|0x[0-9a-f]*)\.?$/.test(h)) { const p = h.replace(/\.$/, "").split(".").map((x) => x === "" ? NaN : /^0x/.test(x) ? parseInt(x.slice(2) || "0", 16) : /^0\d/.test(x) ? parseInt(x, 8) : /^\d+$/.test(x) ? +x : NaN); if (p.length > 4 || p.some((x) => x !== x) || p.slice(0, -1).some((x) => x > 255) || p[p.length - 1] >= 256 ** (5 - p.length)) return null; let n = p.pop()!; p.forEach((x, i) => { n += x * 256 ** (3 - i) }); return [24, 16, 8, 0].map((s) => Math.floor(n / 2 ** s) % 256).join(".") }
  return h
}
const punycode = (s: string) => { const cps = Array.from(s, (c) => c.codePointAt(0)!), basic = cps.filter((c) => c < 128); let out = String.fromCharCode(...basic), n = 128, delta = 0, bias = 72, h = basic.length; if (h) out += "-"; while (h < cps.length) { const m = Math.min(...cps.filter((c) => c >= n)); delta += (m - n) * (h + 1); n = m; for (const c of cps) { if (c < n) delta++; if (c === n) { let q = delta; for (let k = 36; ; k += 36) { const t = k <= bias ? 1 : k >= bias + 26 ? 26 : k - bias; if (q < t) break; const d = t + (q - t) % (36 - t); out += String.fromCharCode(d < 26 ? d + 97 : d + 22); q = Math.floor((q - t) / (36 - t)) } out += String.fromCharCode(q < 26 ? q + 97 : q + 22); let d = h === basic.length ? Math.floor(delta / 700) : delta >> 1; d += Math.floor(d / (h + 1)); let k = 0; while (d > 455) { d = Math.floor(d / 35); k += 36 } bias = k + Math.floor(36 * d / (d + 38)); delta = 0; h++ } } delta++; n++ } return out }
const parseUrl = (input: string, base: any): any => {
  let s = input.replace(/^[\0-\x20]+|[\0-\x20]+$/g, "").replace(/[\t\n\r]/g, "")
  let hash = "", query: any = null, i = s.indexOf("#"); if (i >= 0) { hash = "#" + escapeWith(s.slice(i + 1), /["<>`]/); s = s.slice(0, i); if (hash === "#") hash = "" }
  const m = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(s)
  let protocol = m ? m[1].toLowerCase() + ":" : ""
  const special = protocol in PORTS
  if (!m || (special && base && protocol === base.protocol && !/^[a-zA-Z][a-zA-Z0-9+.-]*:[/\\]/.test(s))) {
    if (!base) return null
    if (m) s = s.slice(m[0].length)
    if (base.opaque && s !== "") return null
    const sp = base.protocol in PORTS; i = s.indexOf("?"); if (i >= 0) { query = s.slice(i + 1); s = s.slice(0, i) } if (sp) s = s.replaceAll("\\", "/")
    if (s.startsWith("//")) return parseUrl(base.protocol + s + (query !== null ? "?" + query : "") + hash, null)
    const u = { ...base, hash }
    if (s === "" ) { if (query !== null) u.search = query === "" ? "" : "?" + escapeWith(query, sp ? /["#<>']/ : /["#<>]/); return u }
    u.search = query ? "?" + escapeWith(query, sp ? /["#<>']/ : /["#<>]/) : ""
    s = escapeWith(s, /["#<>?`{}^]/)
    u.pathname = squash(s.startsWith("/") ? s : base.pathname.replace(/[^/]*$/, "") + s)
    return u
  }
  s = s.slice(m[0].length); i = s.indexOf("?"); if (i >= 0) { query = s.slice(i + 1); s = s.slice(0, i) }
  const search = query ? "?" + escapeWith(query, special ? /["#<>']/ : /["#<>]/) : ""
  if (special) { s = s.replaceAll("\\", "/"); if (protocol !== "file:") s = "//" + s.replace(/^\/+/, "") }
  const u: any = { protocol, username: "", password: "", hostname: "", port: "", pathname: "", search, hash, opaque: false, host: false }
  if (s.startsWith("//")) {
    u.host = true; let rest = s.slice(2); i = rest.indexOf("/"); let auth = i < 0 ? rest : rest.slice(0, i); const path = i < 0 ? "" : rest.slice(i)
    const at = auth.lastIndexOf("@"); if (at >= 0) { const c = auth.slice(0, at), k = c.indexOf(":"), bad = /["#<>?`{}/:;=@[\\\]^|']/; u.username = escapeWith(k < 0 ? c : c.slice(0, k), bad); u.password = k < 0 ? "" : escapeWith(c.slice(k + 1), bad); auth = auth.slice(at + 1) }
    const p = /:(\d*)$/.exec(auth); if (p) { auth = auth.slice(0, p.index); if (p[1] !== "") { if (+p[1] > 65535) return null; u.port = String(+p[1]); if (u.port === PORTS[protocol]) u.port = "" } } else if (/:[^\]]*$/.test(auth)) return null
    if (auth === "" && (u.port || at >= 0 || (special && protocol !== "file:"))) return null
    if (auth !== "") { const h = parseHost(auth, special); if (h === null) return null; u.hostname = protocol === "file:" && h === "localhost" ? "" : h }
    u.pathname = path === "" && !special ? "" : squash(escapeWith(path || "/", /["#<>?`{}^]/))
  } else if (s.startsWith("/") || special) u.pathname = squash(escapeWith(s.startsWith("/") ? s : "/" + s, /["#<>?`{}^]/))
  else { u.pathname = Array.from(s, (c) => c > "~" || c < " " ? encodeWith(c, "") : c).join(""); u.opaque = true }
  return u
}
const urlText = (u: any) => { const auth = u.username || u.password ? `${u.username}${u.password ? ":" + u.password : ""}@` : ""; return `${u.protocol}${u.host || u.protocol === "file:" ? "//" + auth + u.hostname + (u.port ? ":" + u.port : "") : ""}${u.pathname}${u.search}${u.hash}` }
const formEncode = (s: string) => encodeWith(s.toWellFormed(), "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_.* ").replaceAll(" ", "+")
const formDecode = (s: string) => { s = s.replaceAll("+", " "); if (!s.includes("%")) return s; const b = utf8(s), out = []; for (let i = 0; i < b.length; i++) { const h = b[i] === 37 ? String.fromCharCode(b[i + 1] ?? 0, b[i + 2] ?? 0) : ""; if (/^[0-9a-fA-F]{2}$/.test(h)) { out.push(parseInt(h, 16)); i += 2 } else out.push(b[i]) } return %%utf8Text(new Uint8Array(out)) }
const owners = new WeakMap()
hidden(global, "URLSearchParams", class URLSearchParams {
  #l: [string, string][] = []
  constructor(init?: any) { if (init == null) return; if (typeof init === "object" || typeof init === "function") { if (init[Symbol.iterator]) for (const e of init) { const p = [...e]; if (p.length !== 2) throw coded(new TypeError("Each query pair must be an iterable [name, value] tuple"), "ERR_INVALID_TUPLE"); this.#l.push([String(p[0]), String(p[1])]) } else for (const k of Object.keys(init)) this.#l.push([k, String(init[k])]) } else this.#read(String(init)) }
  #read(s: string) { this.#l = []; for (const p of s.replace(/^\?/, "").split("&")) { if (!p) continue; const i = p.indexOf("="); this.#l.push([formDecode(i < 0 ? p : p.slice(0, i)), i < 0 ? "" : formDecode(p.slice(i + 1))]) } }
  static reset(p: any, s: string) { p.#read(s) }
  #touch() { const u = owners.get(this); if (u) { const s = this.toString(); u.search = s ? "?" + s : "" } }
  get size() { return this.#l.length }
  append(k: any, v: any) { this.#l.push([String(k), String(v)]); this.#touch() }
  delete(k: any, v?: any) { this.#l = this.#l.filter((e) => e[0] !== String(k) || (v !== U && e[1] !== String(v))); this.#touch() }
  get(k: any) { return this.#l.find((e) => e[0] === String(k))?.[1] ?? null }
  getAll(k: any) { return this.#l.filter((e) => e[0] === String(k)).map((e) => e[1]) }
  has(k: any, v?: any) { return this.#l.some((e) => e[0] === String(k) && (v === U || e[1] === String(v))) }
  set(k: any, v: any) { k = String(k); const e = this.#l.find((e) => e[0] === k); if (e) { e[1] = String(v); this.#l = this.#l.filter((x) => x[0] !== k || x === e) } else this.#l.push([k, String(v)]); this.#touch() }
  sort() { this.#l.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0); this.#touch() }
  forEach(f: any, t?: any) { for (const [k, v] of this.#l) f.call(t, v, k, this) }
  *entries() { for (const e of this.#l) yield [e[0], e[1]] } *keys() { for (const e of this.#l) yield e[0] } *values() { for (const e of this.#l) yield e[1] }
  [Symbol.iterator]() { return this.entries() }
  toString() { return this.#l.map(([k, v]) => `${formEncode(k)}=${formEncode(v)}`).join("&") }
  [custom](d: any, o: any, inspect: any) { if (!this.#l.length) return "URLSearchParams {}"; const l = this.#l.map(([k, v]) => `${inspect(k, o)} => ${inspect(v, o)}`); return l.join(", ").length + 2 * l.length <= o.breakLength ? `URLSearchParams { ${l.join(", ")} }` : `URLSearchParams {\n  ${l.join(",\n  ")} }` }
}); tag(global.URLSearchParams.prototype, "URLSearchParams")
const resetParams = URLSearchParams.reset; delete (URLSearchParams as any).reset
hidden(global, "URL", class URL {
  #u; #p: any
  constructor(input: any, base?: any) { input = String(input); let b = null; if (base !== U) { b = parseUrl(String(base), null); if (!b) throw invalidUrl(input, String(base)) } const u = parseUrl(input, b); if (!u) throw invalidUrl(input, base === U ? U : String(base)); this.#u = u }
  static canParse(a: any, b?: any) { try { new URL(a, b); return true } catch { return false } }
  static parse(a: any, b?: any) { try { return new URL(a, b) } catch { return null } }
  get href() { return urlText(this.#u) } set href(v) { const u = parseUrl(String(v), null); if (!u) throw invalidUrl(String(v)); this.#u = u; if (this.#p) { owners.set(this.#p, u); resetParams(this.#p, u.search) } }
  get origin() { return this.#u.protocol in PORTS && this.#u.protocol !== "file:" ? `${this.#u.protocol}//${this.host}` : "null" }
  get protocol() { return this.#u.protocol } set protocol(v) { v = String(v).replace(/:.*$/, "").toLowerCase() + ":"; if (v in PORTS === this.#u.protocol in PORTS) { this.#u.protocol = v; if (this.#u.port === PORTS[v]) this.#u.port = "" } }
  get username() { return this.#u.username } set username(v) { this.#u.username = encodeWith(v, URI_KEEP) } get password() { return this.#u.password } set password(v) { this.#u.password = encodeWith(v, URI_KEEP) }
  get host() { return this.#u.hostname + (this.#u.port ? ":" + this.#u.port : "") } set host(v) { const m = /^(\[[^\]]*\]|[^:/?#]*)(?::(\d+))?/.exec(String(v))!; this.hostname = m[1]; if (m[2]) this.port = m[2] }
  get hostname() { return this.#u.hostname } set hostname(v) { const h = parseHost(String(v), this.#u.protocol in PORTS); if (h && !this.#u.opaque) this.#u.hostname = h }
  get port() { return this.#u.port } set port(v) { v = String(v); if (v === "") this.#u.port = ""; else { const m = /^\d+/.exec(v); if (m && +m[0] < 65536) this.#u.port = String(+m[0]) === PORTS[this.#u.protocol] ? "" : String(+m[0]) } }
  get pathname() { return this.#u.pathname } set pathname(v) { if (this.#u.opaque) return; v = String(v); if (this.#u.protocol in PORTS) v = v.replaceAll("\\", "/"); this.#u.pathname = squash(escapeWith(v.startsWith("/") ? v : "/" + v, /["#<>?`{}^]/)) }
  get search() { return this.#u.search } set search(v) { v = String(v).replace(/^\?/, ""); this.#u.search = v ? "?" + escapeWith(v, /["#<>']/) : ""; if (this.#p) resetParams(this.#p, this.#u.search) }
  get searchParams() { if (!this.#p) { this.#p = new URLSearchParams(this.#u.search); owners.set(this.#p, this.#u) } return this.#p }
  get hash() { return this.#u.hash } set hash(v) { v = String(v).replace(/^#/, ""); this.#u.hash = v ? "#" + escapeWith(v, /["<>`]/) : "" }
  toString() { return this.href } toJSON() { return this.href }
  [custom](d: any, o: any, inspect: any) { const v: any = {}; for (const k of ["href", "origin", "protocol", "username", "password", "host", "hostname", "port", "pathname", "search", "searchParams", "hash"]) v[k] = (this as any)[k]; return `URL ${inspect(v, o)}` }
}); tag(global.URL.prototype, "URL")

hidden(global, "performance", Object.assign(Object.create({ now() { return %%clock() }, toJSON() { return { timeOrigin: this.timeOrigin } }, mark(name: string) { const e = { name, entryType: "mark", startTime: %%clock(), duration: 0 }; marks.push(e); return e }, measure(name: string, a?: any, b?: any) { const at = (k: any) => marks.findLast((e) => e.name === k)?.startTime, s = a ? at(a) : 0, t = b ? at(b) : %%clock(); const e = { name, entryType: "measure", startTime: s, duration: t - s }; marks.push(e); return e }, getEntriesByName(n: string) { return marks.filter((e) => e.name === n) }, getEntries() { return [...marks] }, clearMarks() { marks.length = 0 } }), { timeOrigin: 0 }))
const marks: any[] = []
hidden(global, "navigator", { hardwareConcurrency: 1, language: "en-US", platform: "linux", userAgent: "vein/0.1.0" })
const randomBytes = (n: number) => { const b = new Uint8Array(n); for (let i = 0; i < n; i++) b[i] = Math.random() * 256; return b }

// Event emitters, which `process` is one of. Anything that inherits from one will do, made by its constructor or not.
const emitterGet = function (this: any, k: any): any[] { return ((this._events ?? hidden(this, "_events", new Map())._events) as Map<any, any[]>).get(k) ?? [] }
const emitterPut = function (this: any, k: any, l: any[]) { const m = this._events; if (l.length) m.set(k, l); else m.delete(k) }
const emitterAdd = function (this: any, k: any, f: any, first: boolean, once: boolean) { if (typeof f !== "function") throw coded(new TypeError(`The "listener" argument must be of type function. Received ${f === null ? "null" : typeof f === "undefined" ? "undefined" : inspect(f)}`), "ERR_INVALID_ARG_TYPE"); const l = emitterGet.call(this, k); if (k !== "newListener" && emitterGet.call(this, "newListener").length) this.emit("newListener", k, f); const e = { f, once }; emitterPut.call(this, k, first ? [e, ...l] : [...l, e]); return this }
class EventEmitter {
  static defaultMaxListeners = 10
  declare _events: any
  on(k: any, f: any) { return emitterAdd.call(this, k, f, false, false) } addListener(k: any, f: any) { return emitterAdd.call(this, k, f, false, false) } prependListener(k: any, f: any) { return emitterAdd.call(this, k, f, true, false) }
  once(k: any, f: any) { return emitterAdd.call(this, k, f, false, true) } prependOnceListener(k: any, f: any) { return emitterAdd.call(this, k, f, true, true) }
  off(k: any, f: any) { return this.removeListener(k, f) }
  removeListener(k: any, f: any) { const l = emitterGet.call(this, k), i = l.findLastIndex((e) => e.f === f); if (i >= 0) { emitterPut.call(this, k, l.toSpliced(i, 1)); if (emitterGet.call(this, "removeListener").length) this.emit("removeListener", k, f) } return this }
  removeAllListeners(k?: any) { emitterGet.call(this, k); if (k === U) this._events.clear(); else this._events.delete(k); return this }
  emit(k: any, ...args: any[]) {
    const l = emitterGet.call(this, k)
    if (!l.length) { if (k === "error") { const e = args[0]; if (e instanceof Error) throw e; const x: any = coded(new Error(`Unhandled error. (${typeof e === "string" ? `'${e}'` : inspect(e)})`), "ERR_UNHANDLED_ERROR"); x.context = e; throw x } return false }
    for (const e of l) { if (e.once) emitterPut.call(this, k, emitterGet.call(this, k).filter((x) => x !== e)); e.f.apply(this, args) }
    return true
  }
  listeners(k: any) { return emitterGet.call(this, k).map((e) => e.f) } rawListeners(k: any) { return this.listeners(k) } listenerCount(k: any) { return emitterGet.call(this, k).length } eventNames() { emitterGet.call(this, 0); return [...this._events.keys()] }
  setMaxListeners() { return this } getMaxListeners() { return 10 }
}
%%EventEmitter = EventEmitter
const resident = () => { try { return +%%readFile("/proc/self/statm", true).split(" ")[1] * 4096 } catch { return %%memory()[0] } }
const process: any = Object.create(Object.create(EventEmitter.prototype, { constructor: { value: { process: function () {} }.process, writable: true, configurable: true } }))
tag(process, "process")
Object.assign(process, {
  title: "vein", version: "v22.0.0", versions: { node: "22.0.0", vein: "0.1.0" }, arch: "x64", platform: "linux", release: { name: "node" }, argv: U, execArgv: [], execPath: U, env: U, pid: 0, exitCode: U,
  cwd() { return %%cwd() }, uptime() { return %%clock() / 1000 },
  exit(code?: any) { if (code !== U) this.exitCode = code; leave(); %%exit(Number(this.exitCode ?? 0)) },
  nextTick(f: any, ...args: any[]) { %%tick(badCallback(f), args) },
  hrtime: Object.assign((was?: any) => { const t = %%clock(); let s = Math.floor(t / 1000), n = Math.floor((t % 1000) * 1e6); if (was) { s -= was[0]; n -= was[1]; if (n < 0) { s--; n += 1e9 } } return [s, n] }, { bigint: () => BigInt(Math.round(%%clock() * 1e6)) }),
  memoryUsage: Object.assign(() => { const [n] = %%memory(), rss = resident(); return { rss, heapTotal: n, heapUsed: n, external: 0, arrayBuffers: 0 } }, { rss: () => resident() }),
  emitWarning(w: any) { %%write(2, `(node:${%%pid()}) ${typeof w === "string" ? "Warning: " + w : `${w.name}: ${w.message}`}\n`) },
  stdout: { fd: 1, isTTY: false, columns: 80, writable: true, write(s: any, a?: any, b?: any) { %%write(1, typeof s === "string" ? s : %%utf8Text(s)); const f = typeof a === "function" ? a : b; if (f) %%tick(f, []); return true }, end(s?: any) { if (s !== U) this.write(s) }, on() { return this }, once() { return this }, emit() { return false } },
  stderr: { fd: 2, isTTY: false, columns: 80, writable: true, write(s: any) { %%write(2, typeof s === "string" ? s : %%utf8Text(s)); return true }, end(s?: any) { if (s !== U) this.write(s) }, on() { return this }, once() { return this }, emit() { return false } },
})
hidden(global, "process", process)
// What belongs to this run and not to the library: a program that starts from an image asks for it when it wakes.
%%wake = () => { const argv = %%argv(); Object.assign(process, { argv, execPath: argv[0], env: %%env(), pid: %%pid() }); global.performance.timeOrigin = %%now() - %%clock() }
let left = false
const leave = () => { if (left) return; left = true; process.emit("exit", Number(process.exitCode ?? 0)) }
%%atExit = (code: any) => { if (code !== U && process.exitCode === U) process.exitCode = code; if (code === U && !left) process.emit("beforeExit", Number(process.exitCode ?? 0)); leave(); return code !== U && !process.exitCode ? code : Number(process.exitCode ?? 0) }
%%raise = (e: any, kind: string) => { if (kind === "rejection" && process.listenerCount("unhandledRejection")) { process.emit("unhandledRejection", e, U); return true } if (process.listenerCount("uncaughtException")) { process.emit("uncaughtException", e, kind === "rejection" ? "unhandledRejection" : "uncaughtException"); return true } return false }
Object.defineProperty(global, "crypto", { value: { randomUUID() { const b = randomBytes(16); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128; const h = Array.from(b, (x: any) => pad16(x)).join(""); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}` }, getRandomValues(a: any) { new Uint8Array(a.buffer, a.byteOffset, a.byteLength).set(randomBytes(a.byteLength)); return a } }, enumerable: true, configurable: true })
%%share = { deepParts: 0, isInstance, sortInPlace }
