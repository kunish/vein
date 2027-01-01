// Strings meeting regular expressions.
const ownExec: any = RegExp.prototype.exec
const within = String.prototype.includes
const exec = (r: any, s: string) => { const f = r.exec; if (f === ownExec) return f.call(r, s); if (typeof f === "function") { const m = f.call(r, s); if (m !== null && !isObject(m)) throw new TypeError("RegExp exec method returned something other than an Object or null"); return m } return ownExec.call(r, s) }
// A text with something else for every match that `%%matches` lists.
const woven = (l: any[], by: any, s: string, f: boolean) => {
  const each = l[0], n = l.length; if (n === 1) return s
  if (f && each === 3) for (let j = 1; j < n; j += 3) { const t = by(l[j + 2], l[j], s); l[j + 2] = typeof t === "string" ? t : `${t}` }
  else for (let j = 1; j < n; j += each) { const m = l.slice(j + 2, j + each); l[j + 2] = f ? `${by(...m, l[j], s)}` : expand(by, m[0], s, l[j], m) }
  return %%weave(s, l)
}
const advance = (s: string, i: number, u: boolean) => u ? i + (s.codePointAt(i)! > 0xffff ? 2 : 1) : i + 1
const parts = (r: any, name: string) => { const p = %%regexParts(r); if (p === U) { if (r === RegExp.prototype) return name === "source" ? ["(?:)", ""] : U; throw new TypeError(`RegExp.prototype.${name} getter called on non-RegExp object`) } return p }
%%def(RegExp.prototype, {
  get source() { return parts(this, "source")[0] },
  get flags() { const q = %%regexFlags(this); if (q !== U) return q; if (!isObject(this)) throw new TypeError("RegExp.prototype.flags getter called on non-object " + %%short(this)); return (this.hasIndices ? "d" : "") + (this.global ? "g" : "") + (this.ignoreCase ? "i" : "") + (this.multiline ? "m" : "") + (this.dotAll ? "s" : "") + (this.unicode ? "u" : "") + (this.unicodeSets ? "v" : "") + (this.sticky ? "y" : "") },
  test(s) { s = String(s); return %%tries(this, s) ?? exec(this, s) !== null },
  toString() { return `/${this.source}/${this.flags}` },
  compile() { return this },
  [Symbol.match](str) {
    const s = String(str), q = %%regexFirst(this, s, false)
    if (q !== U) return q
    const flags = String(this.flags)
    if (!within.call(flags, "g")) return exec(this, s)
    const l = %%matches(this, s, 1); if (l !== U) return l
    const u = within.call(flags, "u") || within.call(flags, "v"), out = []
    this.lastIndex = 0
    for (let m; (m = exec(this, s)) !== null;) { const t = String(m[0]); out.push(t); if (t === "") this.lastIndex = advance(s, this.lastIndex, u) }
    return out.length ? out : null
  },
  [Symbol.replace](str, by) {
    const s = String(str), f = typeof by === "function"; if (!f) by = String(by)
    const plain = !f && !by.includes("$"), l = %%matches(this, s, plain ? 2 : 0, by)
    if (l !== U) {
      return plain ? l : woven(l, by, s, f)
    }
    const flags = String(this.flags), all = within.call(flags, "g"), u = within.call(flags, "u") || within.call(flags, "v")
    if (all) this.lastIndex = 0
    let out = "", at = 0
    for (;;) {
      const m = exec(this, s)
      if (m === null) break
      const t = String(m[0]), i = Math.max(Math.min(toInt(m.index), s.length), 0)
      if (all && t === "") this.lastIndex = advance(s, toLength(this.lastIndex), u)
      if (i >= at) {
        out += s.slice(at, i)
        if (plain) out += by
        else if (f) { const args = []; for (let k = 0; k < m.length; k++) args.push(m[k]); args.push(i, s); if (m.groups !== U) args.push(m.groups); out += `${by(...args)}` }
        else out += expand(by, t, s, i, m, m.groups)
        at = i + t.length
      }
      if (!all) break
    }
    return at === 0 && out === "" ? s : out + s.slice(at)
  },
  [Symbol.search](str) { if (typeof str === "string") { const q = %%regexFirst(this, str, true); if (q !== U) return q } const was = this.lastIndex; if (!Object.is(was, 0)) this.lastIndex = 0; const m = exec(this, String(str)); if (!Object.is(this.lastIndex, was)) this.lastIndex = was; return m === null ? -1 : m.index },
  [Symbol.split](str, limit) {
    if (typeof str === "string" && (limit === U || typeof limit === "number")) { const q = %%matches(this, str, 4, limit === U ? 4294967295 : limit); if (q !== U) return q }
    const s = String(str), C = speciesOf(this, RegExp), flags = String(this.flags), u = within.call(flags, "u") || within.call(flags, "v")
    const lim = limit === U ? 4294967295 : limit >>> 0, out: any[] = []
    if (lim === 0) return out
    const r = new C(this, within.call(flags, "y") ? flags : flags + "y")
    if (s === "") { if (exec(r, s) === null) out.push(s); return out }
    // A sticky search tries every position; a global one jumps straight to the next match.
    if (C === RegExp && r.exec === ownExec) {
      const g = new RegExp(this.source, flags.split("g").join("").split("y").join("") + "g"), l = %%matches(g, s, 3, lim); let p = 0
      if (l !== U) return l
      for (;;) {
        const m = g.exec(s)
        if (m === null || m.index >= s.length) break
        const e = m.index + m[0].length
        if (e === p) { g.lastIndex = advance(s, e, u); continue }
        out.push(s.slice(p, m.index)); if (out.length === lim) return out
        for (let k = 1; k < m.length; k++) { out.push(m[k]); if (out.length === lim) return out }
        p = e
      }
      out.push(s.slice(p)); return out
    }
    let p = 0, q = 0
    while (q < s.length) {
      r.lastIndex = q
      const m = exec(r, s); let e
      if (m === null || (e = Math.min(toLength(r.lastIndex), s.length)) === p) q = advance(s, q, u)
      else { out.push(s.slice(p, q)); if (out.length === lim) return out; for (let k = 1; k < m.length; k++) { out.push(m[k]); if (out.length === lim) return out } q = p = e }
    }
    out.push(s.slice(p)); return out
  },
})
for (const [name, c] of [["hasIndices", "d"], ["global", "g"], ["ignoreCase", "i"], ["multiline", "m"], ["dotAll", "s"], ["unicode", "u"], ["unicodeSets", "v"], ["sticky", "y"]])
  Object.defineProperty(RegExp.prototype, name, { get: { ["get " + name]() { return %%regexHas(this, c) ?? parts(this, name)?.[1].includes(c) } }["get " + name], enumerable: false, configurable: true })
%%regexGetters = [ownExec, ...["flags", "hasIndices", "global", "ignoreCase", "multiline", "dotAll", "unicode", "unicodeSets", "sticky"].flatMap((k) => [k, Object.getOwnPropertyDescriptor(RegExp.prototype, k)!.get])]
%%regexSpecies = Object.getOwnPropertyDescriptor(RegExp, Symbol.species)!.get
const speciesOf = (o: any, d: any) => { const c = o.constructor; if (c === U) return d; if (!isObject(c)) throw new TypeError("object.constructor is not an object"); const s = c[Symbol.species]; return s == null ? d : s }
// What `matchAll` gives.
%%ownExec = ownExec; tag(%%protoOf(34), "RegExp String Iterator")
%%def(RegExp.prototype, { [Symbol.matchAll](str) {
  const s = String(str), twin = %%regexTwin(this)
  if (twin !== U) return %%matchesOver(twin, s, %%regexHas(twin, "g"), %%regexHas(twin, "u") || %%regexHas(twin, "v"))
  const C = speciesOf(this, RegExp), flags = String(this.flags), r = new C(this, flags); r.lastIndex = toLength(this.lastIndex)
  return %%matchesOver(r, s, within.call(flags, "g"), within.call(flags, "u") || within.call(flags, "v"))
} })
%%ownMatchAll = RegExp.prototype[Symbol.matchAll]
%%ownWays = [RegExp.prototype[Symbol.match], RegExp.prototype[Symbol.search], RegExp.prototype[Symbol.replace], RegExp.prototype[Symbol.split]]
{
  // Of the last match.
  const part = (n: number) => { const l = %%lastMatch(), a = l[n * 2 + 1]; return a === U || a < 0 ? "" : l[0].slice(a, l[n * 2 + 2]) }
  const add = (names: string[], get: () => string) => { for (const n of names) Object.defineProperty(RegExp, n, { get: { ["get " + n]() { return get() } }["get " + n], set: { ["set " + n](_: any) {} }["set " + n], enumerable: false, configurable: true }) }
  add(["input", "$_"], () => %%lastMatch()[0] ?? ""); add(["lastMatch", "$&"], () => part(0)); add(["lastParen", "$+"], () => { const n = (%%lastMatch().length - 1) / 2; return n > 1 ? part(n - 1) : "" })
  add(["leftContext", "$`"], () => { const l = %%lastMatch(); return l[0] === U ? "" : l[0].slice(0, l[1]) }); add(["rightContext", "$'"], () => { const l = %%lastMatch(); return l[0] === U ? "" : l[0].slice(l[2]) })
  for (let i = 1; i < 10; i++) add(["$" + i], () => part(i))
}
%%def(RegExp, { escape(s) { if (typeof s !== "string") throw new TypeError("not a string"); return s.replace(/^[0-9a-zA-Z]/, (c) => "\\x" + c.charCodeAt(0).toString(16)).replace(/[\^$\\.*+?()[\]{}|/]/g, "\\$&").replace(/[,\-=<>#&!%:;@~'`"]/g, (c) => "\\x" + c.charCodeAt(0).toString(16)).replace(/ /g, "\\x20").replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\t/g, "\\t").replace(/\v/g, "\\v").replace(/\f/g, "\\f") } })

/// The `$` patterns of a replacement text.
function expand(by: string, t: string, s: string, i: number, m: any, groups: any = U) {
  let out = "", at = 0
  for (;;) {
    const k = by.indexOf("$", at)
    if (k < 0 || k + 1 >= by.length) return out + by.slice(at)
    out += by.slice(at, k); at = k + 2
    const c = by[k + 1]
    if (c === "$") out += "$"
    else if (c === "&") out += t
    else if (c === "`") out += s.slice(0, i)
    else if (c === "'") out += s.slice(i + t.length)
    else if (c >= "0" && c <= "9") {
      let n = +c, d = by[k + 2]
      if (d >= "0" && d <= "9" && n * 10 + +d < m.length && n * 10 + +d > 0) { n = n * 10 + +d; at++ }
      if (n > 0 && n < m.length) out += m[n] === U ? "" : String(m[n]); else out += by.slice(k, at)
    } else if (c === "<" && groups !== U) {
      const e = by.indexOf(">", at)
      if (e < 0) out += "$<"; else { const v = groups[by.slice(at, e)]; if (v !== U) out += String(v); at = e + 1 }
    } else { out += "$"; at-- }
  }
}
const { toUpperCase: upper, toLowerCase: lower } = String.prototype
/// The language a list of locales asks for first.
const tongue = (at: any) => {
  if (at === U) return ""
  if (at === null) throw new TypeError("Cannot convert undefined or null to object")
  const one = (x: any) => { if (typeof x !== "string" && !isObject(x)) throw new TypeError("Incorrect locale information provided"); x = String(x); if (!/^[a-z]{2,8}(-[a-z0-9]{1,8})*$/i.test(x)) throw new RangeError("Incorrect locale information provided"); return x.split("-")[0].toLowerCase() }
  if (typeof at === "string") return one(at)
  const l = Object(at), n = toLength(l.length); let first = ""; for (let i = 0; i < n; i++) if (i in l) { const t = one(l[i]); first ||= t } return first
}
const viaSymbol = (o: any, sym: symbol) => { if (o == null || !isObject(o)) return U; const f = o[sym]; return f == null ? U : f }
const need = (s: any, name: string) => { if (s == null) throw new TypeError(`String.prototype.${name} called on null or undefined`) }
%%def(String.prototype, {
  match(r) { if (typeof r === "object") { const q = %%direct(this, r, 0); if (q !== U) return q } need(this, "match"); const f = viaSymbol(r, Symbol.match); return f ? f.call(r, this) : new RegExp(r)[Symbol.match](String(this)) },
  matchAll(r) { const all = %%matchList(this, r); if (all !== U) return all; need(this, "matchAll"); if (r != null && isObject(r) && %%regexHas(r, "g") !== U && !within.call(%%regexFlags(r) ?? String(r.flags), "g")) throw new TypeError("String.prototype.matchAll called with a non-global RegExp argument"); const f = viaSymbol(r, Symbol.matchAll); return f ? f.call(r, this) : new RegExp(r, "g")[Symbol.matchAll](String(this)) },
  replace(r, by) {
    if (typeof r === "object") { const q = %%direct(this, r, 2, by); if (typeof q === "string") return q; if (q !== U) return woven(q, by, this, typeof by === "function") }
    need(this, "replace"); const f = viaSymbol(r, Symbol.replace); if (f) return f.call(r, this, by)
    const s = String(this), t = String(r); if (typeof by !== "function") { by = String(by); const all = %%swap(s, t, by, false); if (all !== U) return all }
    const i = s.indexOf(t); if (i < 0) return s
    return s.slice(0, i) + (typeof by === "function" ? String(by(t, i, s)) : expand(by, t, s, i, [t])) + s.slice(i + t.length)
  },
  replaceAll(r, by) {
    need(this, "replaceAll"); if (typeof r === "object" && %%regexHas(r, "g")) { const q = %%direct(this, r, 2, by); if (typeof q === "string") return q; if (q !== U) return woven(q, by, this, typeof by === "function") } if (r != null && isObject(r) && %%regexParts(r) && !within.call(String(r.flags), "g")) throw new TypeError("String.prototype.replaceAll called with a non-global RegExp argument")
    const f = viaSymbol(r, Symbol.replace); if (f) return f.call(r, this, by)
    const s = String(this), t = String(r); if (typeof by !== "function") { by = String(by); const all = %%swap(s, t, by, true); if (all !== U) return all }
    let out = "", at = 0, i = s.indexOf(t)
    while (i >= 0) { out += s.slice(at, i) + (typeof by === "function" ? String(by(t, i, s)) : by.includes("$") ? expand(by, t, s, i, [t]) : by); at = i + t.length; i = t === "" ? (i < s.length ? i + 1 : -1) : s.indexOf(t, at) }
    return out + s.slice(at)
  },
  search(r) { if (typeof r === "object") { const q = %%direct(this, r, 1); if (q !== U) return q } need(this, "search"); const f = viaSymbol(r, Symbol.search); return f ? f.call(r, this) : new RegExp(r)[Symbol.search](String(this)) },
  split(r, limit) {
    if (typeof r === "object") { const q = %%direct(this, r, 3, limit); if (q !== U) return q }
    need(this, "split"); const f = viaSymbol(r, Symbol.split); if (f) return f.call(r, this, limit)
    const s = String(this), n = limit === U ? 4294967295 : limit >>> 0, t = String(r)
    return n === 0 ? [] : r === U ? [s] : %%split(s, t, n)
  },
  toLocaleUpperCase(at) {
    need(this, "toLocaleUpperCase"); const s = String(this); if (%%intl) return %%intl().cased(s, at, true); const l = tongue(at)
    if (l === "tr" || l === "az") return upper.call(s.replace(/i/g, "\u0130"))
    if (l === "lt") return upper.call(s.replace(/([ij\u012f])\u0307/g, "$1"))
    if (l === "el") return upper.call(s.normalize("NFD").replace(/([\u0370-\u03ff])[\u0300\u0301\u0306\u0313\u0314\u0342]+/g, "$1")).normalize("NFC")
    return upper.call(s)
  },
  toLocaleLowerCase(at) {
    need(this, "toLocaleLowerCase"); const s = String(this); if (%%intl) return %%intl().cased(s, at, false); const l = tongue(at)
    if (l === "tr" || l === "az") return lower.call(s.replace(/I\u0307|\u0130/g, "i").replace(/I/g, "\u0131"))
    if (l === "lt") return lower.call(s.replace(/[\u00cc\u00cd\u0128]/g, (c: string) => "i\u0307" + c.normalize("NFD")[1]).replace(/([IJ\u012e])(?=[\u0300\u0301\u0303])/g, "$1\u0307"))
    return lower.call(s)
  },
})
const compareText = String.prototype.localeCompare
%%def(String.prototype, { localeCompare(that, locales = U, options = U) { if (locales === U && options === U && %%plainOrder) { const r = %%compareText(this, that); if (r !== U) return r } need(this, "localeCompare"); const s = String(this), t = String(that); if (%%plainOrder && (locales === U || locales === "en" || locales === "en-US") && options === U) { const r = %%compareText(s, t); if (r !== U) return r } return %%intl ? %%intl().compare(s, t, locales, options) : compareText.call(s, t) } })
hidden(String.prototype, "trimLeft", String.prototype.trimStart); hidden(String.prototype, "trimRight", String.prototype.trimEnd)
for (const [k, t, a] of [["anchor", "a", "name"], ["big", "big"], ["blink", "blink"], ["bold", "b"], ["fixed", "tt"], ["fontcolor", "font", "color"], ["fontsize", "font", "size"], ["italics", "i"], ["link", "a", "href"], ["small", "small"], ["strike", "strike"], ["sub", "sub"], ["sup", "sup"]] as any)
  %%def(String.prototype, { [k](v) { need(this, k); return `<${t}${a ? ` ${a}="${String(v).replaceAll('"', "&quot;")}"` : ""}>${this}</${t}>` } })
%%def(String, { raw(strings, ...values) { const r = strings.raw, n = toLength(r.length); let s = ""; for (let i = 0; i < n; i++) { s += String(r[i]); if (i + 1 < n && i < values.length) s += String(values[i]) } return s } })

// URI escapes.
const URI_KEEP = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_.!~*'()"
const encodeWith = (v: any, keep: string) => {
  const s = String(v); let out = ""
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (keep.includes(c)) { out += c; continue }
    const p = s.codePointAt(i)!
    if (p >= 0xd800 && p < 0xe000) throw new URIError("URI malformed")
    if (p > 0xffff) i++
    const b = p < 0x80 ? [p] : p < 0x800 ? [0xc0 | p >> 6, 0x80 | p & 63] : p < 0x10000 ? [0xe0 | p >> 12, 0x80 | p >> 6 & 63, 0x80 | p & 63] : [0xf0 | p >> 18, 0x80 | p >> 12 & 63, 0x80 | p >> 6 & 63, 0x80 | p & 63]
    for (const x of b) out += "%" + (x < 16 ? "0" : "") + x.toString(16).toUpperCase()
  }
  return out
}
const uri = (s: string | undefined) => { if (s === U) throw new URIError("URI malformed"); return s }
%%def(global, {
  encodeURIComponent(s) { return uri(%%uriEncode(s, false)) },
  encodeURI(s) { return uri(%%uriEncode(s, true)) },
  decodeURIComponent(s) { return uri(%%uriDecode(s, false)) },
  decodeURI(s) { return uri(%%uriDecode(s, true)) },
  escape(v) { let out = ""; for (const c of String(v).split("")) { const x = c.charCodeAt(0); out += /[A-Za-z0-9@*_+\-./]/.test(c) ? c : x < 256 ? "%" + x.toString(16).toUpperCase().padStart(2, "0") : "%u" + x.toString(16).toUpperCase().padStart(4, "0") } return out },
  unescape(v) { return String(v).replace(/%u([0-9a-fA-F]{4})|%([0-9a-fA-F]{2})/g, (_, a, b) => String.fromCharCode(parseInt(a ?? b, 16))) },
  eval(x) { if (typeof x !== "string") return x; allowed(); return %%compile(x, U, null, 0, 0, false).call(%%global()) },
})
%%eval = global.eval
