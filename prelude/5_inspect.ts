// util.inspect as Node prints it.
const plainKey = /^[a-zA-Z_][a-zA-Z_0-9]*$/
const escapeChar = (c: string) => ({ "\b": "\\b", "\t": "\\t", "\n": "\\n", "\f": "\\f", "\r": "\\r", "\\": "\\\\" } as any)[c] ?? (c.length === 1 && c < "\x80" || c < "\xa0" ? "\\x" + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0") : "\\u" + c.charCodeAt(0).toString(16).toUpperCase())
const quoted = (s: string) => {
  const q = !s.includes("'") ? "'" : !s.includes('"') ? '"' : !s.includes("`") && !s.includes("${") ? "`" : "'"
  let t = /[\x00-\x1f\x27\x5c\x7f-\x9f\ud800-\udfff]/.test(s) ? s.replace(/[\x00-\x1f\x5c\x7f-\x9f]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, escapeChar) : s
  if (q === "'") t = t.replace(/'/g, "\\'")
  return q + t + q
}
const COLORS: any = { special: [36, 39], number: [33, 39], bigint: [33, 39], boolean: [33, 39], undefined: [90, 39], null: [1, 22], string: [32, 39], symbol: [32, 39], date: [35, 39], regexp: [31, 39], module: [4, 24] }
const paint = (ctx: any, s: string, style: string) => ctx.colors && COLORS[style] ? `\x1b[${COLORS[style][0]}m${s}\x1b[${COLORS[style][1]}m` : s
const visible = (s: string) => s.replace(/\x1b\[\d+m/g, "")
const numberText = (ctx: any, x: number) => paint(ctx, Object.is(x, -0) ? "-0" : ctx.numericSeparator ? grouped(String(x)).replaceAll(",", "_") : String(x), "number")
const ownDesc = Object.getOwnPropertyDescriptor
const classOf = (o: any) => { for (let p = o; p !== null && p !== U; p = Object.getPrototypeOf(p)) { const d = ownDesc(p, "constructor"); if (d !== U && typeof d.value === "function" && d.value.name !== "" && (d.value.prototype === p || isInstance(o, d.value))) return d.value.name } return null }
const isInstance = (o: any, C: any) => { try { return o instanceof C } catch { return false } }
const nullProto = (o: any, fallback: string, size = "") => { const d = o; return `[${fallback}${size}: null prototype] ` }
const prefix = (name: any, tagged: string, fallback: string, size = "") => {
  if (name === null) return tagged !== "" && fallback !== tagged ? `[${fallback}${size}: null prototype] [${tagged}] ` : `[${fallback}${size}: null prototype] `
  return tagged !== "" && name !== tagged ? `${name}${size} [${tagged}] ` : `${name}${size} `
}
const custom = Symbol.for("nodejs.util.inspect.custom")
const defaults = { showHidden: false, depth: 2, colors: false, customInspect: true, showProxy: false, maxArrayLength: 100, maxStringLength: 10000, breakLength: 80, compact: 3, sorted: false, getters: false, numericSeparator: false }
const inspect: any = (v: any, opts?: any, depth?: any, colors?: any) => {
  const ctx: any = { budget: {}, indent: 0, seen: [], now: 0, stylize: (s: string) => s, ...defaults }
  if (typeof opts === "boolean") { ctx.showHidden = opts; if (depth !== U) ctx.depth = depth; if (colors !== U) ctx.colors = colors }
  else if (opts) for (const k of Object.keys(opts)) if (k in defaults || k === "stylize") ctx[k] = opts[k]
  if (ctx.depth === null) ctx.depth = Infinity
  if (ctx.maxArrayLength === null) ctx.maxArrayLength = Infinity
  if (ctx.maxStringLength === null) ctx.maxStringLength = Infinity
  if (ctx.colors) ctx.stylize = (s: string, style: string) => paint(ctx, s, style)
  return show(ctx, v, 0)
}
inspect.custom = custom; inspect.defaultOptions = defaults; inspect.colors = {}; inspect.styles = {}
%%inspect = (v: any) => inspect(v)
%%inspectFn = inspect

const primitive = (ctx: any, v: any, typed = true): string => {
  switch (typeof v) {
    case "string": {
      let more = ""
      if (v.length > ctx.maxStringLength) { const n = v.length - ctx.maxStringLength; v = v.slice(0, ctx.maxStringLength); more = `... ${n} more character${n > 1 ? "s" : ""}` }
      if (ctx.compact !== true && v.length > 16 && v.length > ctx.breakLength - ctx.indent - 4 && v.includes("\n")) return v.split(/(?<=\n)/).map((l: string) => paint(ctx, quoted(l), "string")).join(` +\n${" ".repeat(ctx.indent + 2)}`) + more
      return paint(ctx, quoted(v), "string") + more
    }
    case "number": return numberText(ctx, v)
    case "bigint": return paint(ctx, `${v}n`, "bigint")
    case "boolean": return paint(ctx, String(v), "boolean")
    case "undefined": return paint(ctx, "undefined", "undefined")
    default: return paint(ctx, v.toString(), "symbol")
  }
}
const show = (ctx: any, v: any, depth: number, typed = false): string => {
  if (typeof v !== "object" && typeof v !== "function") return primitive(ctx, v)
  if (v === null) return paint(ctx, "null", "null")
  if (%%kind(v) === "Proxy") {
    if (ctx.showProxy) { const [t, h] = %%proxyParts(v); if (depth > ctx.depth) return paint(ctx, "Proxy [Array]", "special"); ctx.indent += 2; const out = [show(ctx, t, depth + 1), show(ctx, h, depth + 1)]; ctx.indent -= 2; return fit(ctx, out, "", ["Proxy [", "]"], 1, depth, v) }
    let t = v; while (%%kind(t) === "Proxy") t = %%proxyParts(t)[0]
    if (t === null) return paint(ctx, "<Revoked Proxy>", "special")
    v = t
  }
  if (ctx.customInspect) {
    const f = v[custom]
    if (typeof f === "function" && f !== inspect && !(v.constructor && v.constructor.prototype === v)) {
      const left = ctx.depth === null ? null : ctx.depth - depth
      const opts: any = {}; for (const k of Object.keys(defaults)) opts[k] = ctx[k]
      opts.stylize = ctx.stylize; opts.depth = left
      const r = f.call(v, left, opts, inspect)
      if (r !== v) return typeof r !== "object" || r === null && false ? typeof r === "string" ? r.replaceAll("\n", `\n${" ".repeat(ctx.indent)}`) : show(ctx, r, depth) : show(ctx, r, depth).replaceAll("\n", `\n${" ".repeat(ctx.indent)}`)
    }
  }
  if (ctx.seen.includes(v)) {
    if (!ctx.circular) ctx.circular = new Map()
    let i = ctx.circular.get(v); if (i === U) ctx.circular.set(v, i = ctx.circular.size + 1)
    return paint(ctx, `[Circular *${i}]`, "special")
  }
  return raw(ctx, v, depth, typed)
}
const keysOf = (ctx: any, v: any) => {
  if (ctx.showHidden) return %%ownKeys(v).filter((k: any) => true)
  const out: any[] = Object.keys(v)
  for (const s of Object.getOwnPropertySymbols(v)) if (ownDesc(v, s)?.enumerable) out.push(s)
  return out
}
const isIndex = (k: any) => typeof k === "string" && /^(0|[1-9]\d{0,9})$/.test(k) && +k < 4294967295
const raw = (ctx: any, v: any, depth: number, typed: boolean): string => {
  const kind = %%kind(v), name = classOf(v)
  let tagged = v[Symbol.toStringTag]
  if (typeof tagged !== "string" || (tagged !== "" && (ctx.showHidden ? Object.hasOwn(v, Symbol.toStringTag) : Object.prototype.propertyIsEnumerable.call(v, Symbol.toStringTag)))) tagged = ""
  let keys: any[] = [], base = "", braces = ["{", "}"], form: any = () => [], extras = 0, tail = false
  const n = (k: number) => `(${k})`
  if (kind === "Array") {
    keys = keysOf(ctx, v).filter((k) => !isIndex(k))
    const p = name !== "Array" || tagged !== "" ? prefix(name, tagged, "Array", n(v.length)) : ""
    braces = [`${p}[`, "]"]; if (v.length === 0 && keys.length === 0) return `${braces[0]}]`
    extras = 2; form = showArray
  } else if (kind === "Set" || kind === "Map") {
    keys = keysOf(ctx, v); const p = prefix(name, tagged, kind, n(v.size))
    form = kind === "Set" ? showSet : showMap
    if (v.size === 0 && keys.length === 0) return `${p}{}`
    braces = [`${p}{`, "}"]
  } else if (kind === "Typed") {
    keys = keysOf(ctx, v).filter((k) => !isIndex(k)); const len = typedProto.__lookupGetter__("length").call(v), fallback = TYPES[%%typedInfo(v)[0]]
    braces = [`${prefix(name, tagged, fallback, n(len))}[`, "]"]; if (len === 0 && !ctx.showHidden && keys.length === 0) return `${braces[0]}]`
    extras = 2; form = (c: any, v: any) => { const m = Math.min(ctx.maxArrayLength, len), out = []; for (let i = 0; i < m; i++) out.push(typeof v[0] === "bigint" ? primitive(c, v[i]) : numberText(c, v[i])); if (len > m) out.push(more(len - m)); return out }
  } else if (kind === "MapIterator" || kind === "SetIterator") {
    keys = keysOf(ctx, v); braces = [`[${tagged || kind.replace("I", " I")}] {`, "}"]
    form = () => { const [items, pairs] = %%iterParts(v); if (pairs) braces[0] = braces[0].replace(" Iterator]", " Entries]"); return showIterator(ctx, items, depth, pairs) }
  } else tail = true
  if (tail) {
    keys = keysOf(ctx, v)
    if (kind === "Arguments") { braces[0] = "[Arguments] {"; if (keys.length === 0) return "[Arguments] {}" }
    else if (kind === "Function") { base = functionBase(ctx, v, name, tagged); if (keys.length === 0) return paint(ctx, base, "special") }
    else if (kind === "RegExp") { base = RegExp.prototype.toString.call(v); const p = prefix(name, tagged, "RegExp"); if (p !== "RegExp ") base = p + base; if (keys.length === 0 || depth > ctx.depth) return paint(ctx, base, "regexp") }
    else if (kind === "Date") { const t = %%dateIs(v); base = t !== t ? "Invalid Date" : Date.prototype.toISOString.call(v); const p = prefix(name, tagged, "Date"); if (p !== "Date ") base = p + base; if (keys.length === 0) return paint(ctx, base, "date") }
    else if (kind === "Error") { base = showError(ctx, v, name, tagged, keys); if (keys.length === 0) return base }
    else if (kind === "Boxed") {
      const p = Object.prototype.toString.call(v).slice(8, -1), x = v.valueOf(), t = typeof x, T = t === "bigint" ? "BigInt" : t[0].toUpperCase() + t.slice(1)
      base = `[${T}${name !== T ? name === null ? " (null prototype)" : ` (${name})` : ""}: ${primitive({ ...ctx, colors: false }, x)}]`
      if (tagged !== "" && tagged !== name) base += ` [${tagged}]`
      if (t === "string") keys = keys.filter((k) => !isIndex(k)); if (keys.length === 0) return paint(ctx, base, t)
    }
    else if (kind === "ArrayBuffer") { braces[0] = `${prefix(name, tagged, "ArrayBuffer")}{`; if (keys.length === 0 || true) form = () => { const b = new Uint8Array(v), hex = Array.from(b.slice(0, Math.max(0, Math.min(ctx.maxArrayLength, b.length))), (x: any) => pad16(x)).join(" "), rest = b.length - ctx.maxArrayLength; return [`${paint(ctx, "[Uint8Contents]", "special")}: <${hex}${rest > 0 ? ` ... ${rest} more byte${rest > 1 ? "s" : ""}` : ""}>`, `[byteLength]: ${numberText(ctx, b.length)}`] } }
    else if (%%kind(v) === "DataView") { braces[0] = `${prefix(name, tagged, "DataView")}{`; form = () => ["byteLength", "byteOffset", "buffer"].map((k) => { ctx.indent += 2; const s = show(ctx, v[k], depth + 1); ctx.indent -= 2; return `${k}: ${s}` }) }
    else if (kind === "Promise") { braces[0] = `${prefix(name, tagged, "Promise")}{`; form = () => { const [st, x] = %%promiseState(v); if (st === 0) return [paint(ctx, "<pending>", "special")]; ctx.indent += 2; const s = show(ctx, x, depth + 1); ctx.indent -= 2; return [st === 2 ? `${paint(ctx, "<rejected>", "special")} ${s}` : s] } }
    else if (kind === "WeakSet" || kind === "WeakMap") { braces[0] = `${prefix(name, tagged, kind)}{`; form = () => [paint(ctx, "<items unknown>", "special")] }
    else if (kind === "Generator") { braces[0] = `Object [${tagged || "Generator"}] {`; if (keys.length === 0) return braces[0] + "}" }
    else if (kind === "ArrayIterator") { braces[0] = `Object [${tagged || "Array Iterator"}] {`; if (keys.length === 0) return braces[0] + "}" }
    else if (kind === "Module") { braces[0] = `[${name === null ? "Module" : name}: null prototype] {`; form = (c: any, v: any) => { const out = []; for (const k of keys) out.push(property(c, v, k, depth, 0)); keys = []; return out } }
    else {
      if (keys.length === 0 && name === "Object" && tagged === "") return "{}"
      if (name !== "Object" || tagged !== "") braces[0] = `${prefix(name, tagged, "Object")}{`
      if (keys.length === 0) return `${braces[0]}}`
    }
  }
  if (depth > ctx.depth && ctx.depth !== null) { const label = (kind === "Array" ? prefix(name, tagged, "Array").slice(0, -1) : prefix(name, tagged, "Object").slice(0, -1)); return paint(ctx, name !== null || kind === "Array" ? `[${label}]` : `[${label}]`, "special") }
  ctx.seen.push(v); ctx.now = depth
  let out: string[]
  out = form(ctx, v, depth)
  for (const k of keys) out.push(property(ctx, v, k, depth, extras))
  if (ctx.circular) { const i = ctx.circular.get(v); if (i !== U) { const ref = paint(ctx, `<ref *${i}>`, "special"); if (ctx.compact !== true) base = base === "" ? ref : `${ref} ${base}`; else braces[0] = `${ref} ${braces[0]}` } }
  ctx.seen.pop()
  if (ctx.sorted) { const cmp = ctx.sorted === true ? U : ctx.sorted; if (extras !== 2) out.sort(cmp); else if (keys.length > 1) out.splice(out.length - keys.length, keys.length, ...out.slice(out.length - keys.length).sort(cmp)) }
  return fit(ctx, out, base, braces, extras, depth, v)
}
const pad16 = (x: number) => (x < 16 ? "0" : "") + x.toString(16)
const more = (n: number) => `... ${n} more item${n > 1 ? "s" : ""}`
const showIterator = (ctx: any, items: any[], depth: number, pairs: boolean) => {
  ctx.indent += 2; const out = []
  if (pairs) for (let i = 0; i < items.length; i += 2) out.push(`[ ${show(ctx, items[i], depth)}, ${show(ctx, items[i + 1], depth)} ]`); else for (const v of items) out.push(show(ctx, v, depth))
  ctx.indent -= 2; return out
}
const showArray = (ctx: any, v: any, depth: number) => {
  const len = v.length, max = Math.min(Math.max(0, ctx.maxArrayLength), len), out: string[] = []; let i = 0
  while (i < len && out.length < max) {
    if (!Object.hasOwn(v, i)) { let k = i; while (k < len && !Object.hasOwn(v, k)) k++; const gone = k - i; out.push(paint(ctx, `<${gone} empty item${gone > 1 ? "s" : ""}>`, "undefined")); i = k; continue }
    out.push(property(ctx, v, String(i), depth, 1)); i++
  }
  if (i < len) out.push(more(len - i))
  return out
}
const showSet = (ctx: any, v: any, depth: number) => { const out = [], max = Math.min(ctx.maxArrayLength, v.size); let i = 0; ctx.indent += 2; for (const x of Set.prototype.values.call(v)) { if (i++ >= max) break; out.push(show(ctx, x, depth + 1)) } if (v.size > max) out.push(more(v.size - max)); ctx.indent -= 2; return out }
const showMap = (ctx: any, v: any, depth: number) => { const out = [], max = Math.min(ctx.maxArrayLength, v.size); let i = 0; ctx.indent += 2; for (const [k, x] of Map.prototype.entries.call(v)) { if (i++ >= max) break; out.push(`${show(ctx, k, depth + 1)} => ${show(ctx, x, depth + 1)}`) } if (v.size > max) out.push(more(v.size - max)); ctx.indent -= 2; return out }
const functionBase = (ctx: any, f: any, name: any, tagged: string) => {
  const [isClass, isAsync, isGen] = %%funInfo(f)
  if (isClass) { let s = `[class ${Object.hasOwn(f, "name") && f.name ? f.name : "(anonymous)"}`; if (name !== "Function" && name !== null) s += ` [${name}]`; if (tagged !== "" && name !== tagged) s += ` [${tagged}]`; if (name !== null) { const up = Object.getPrototypeOf(f)?.name; if (up) s += ` extends ${up}` } else s += " extends null"; return s + "]" }
  const type = `${isAsync ? "Async" : ""}${isGen ? "Generator" : ""}Function`
  let s = `[${type}`; if (name === null) s += " (null prototype)"; s += f.name === "" || f.name === U ? " (anonymous)" : `: ${f.name}`; s += "]"
  if (name !== type && name !== null && name !== "Function") s += ` ${name}`
  if (tagged !== "" && name !== tagged) s += ` [${tagged}]`
  return s
}
const showError = (ctx: any, e: any, name: any, tagged: string, keys: any[]) => {
  const own = e.name != null ? String(e.name) : "Error"
  let s = typeof e.stack === "string" && e.stack !== "" ? e.stack : Error.prototype.toString.call(e)
  // Properties already visible in the stack are not repeated.
  for (const k of ["name", "message", "stack"]) { const i = keys.indexOf(k); if (i >= 0 && (typeof e[k] !== "string" || s.includes(e[k]))) keys.splice(i, 1) }
  if (Object.hasOwn(e, "cause") && !keys.includes("cause")) keys.push("cause")
  if (Array.isArray(e.errors) && Object.hasOwn(e, "errors") && !keys.includes("errors")) keys.push("errors")
  if (name === null || (own.endsWith("Error") && s.startsWith(own) && (s.length === own.length || s[own.length] === ":" || s[own.length] === "\n"))) {
    const fallback = "Error"
    if (name === null) { const m = /^([A-Z][a-z_ A-Z0-9[\]()-]+)(?::|\n\s+at)/.exec(s) || /^([a-z_A-Z0-9-]*Error)$/.exec(s); const f = (m && m[1]) || ""; s = `${prefix(name, tagged, fallback).slice(0, -1)}${s.slice(f.length)}` }
    else if (!name.includes(own) ? true : false) s = `${name}${tagged && tagged !== name ? ` [${tagged}]` : ""}${own !== name ? ` [${own}]` : ""}${s.slice(own.length)}`
    else if (name !== own && own.length && name.includes(own)) s = `${name}${s.slice(own.length)}`
  }
  let at = (e.message && s.indexOf(e.message)) || -1; if (at !== -1) at += e.message.length
  const lines = s.indexOf("\n    at", at)
  if (lines === -1) s = `[${s}]`
  if (ctx.indent !== 0) { const pad = " ".repeat(ctx.indent); s = s.replaceAll("\n", `\n${pad}`) }
  return s
}
const property = (ctx: any, v: any, k: any, depth: number, kind: number): string => {
  const d = ownDesc(v, k) || { value: v[k], configurable: true, enumerable: true }; let s, extra = " "
  if ("value" in d) { const diff = ctx.compact !== true || kind !== 0 ? 2 : 3; ctx.indent += diff; s = show(ctx, d.value, depth + 1); if (diff === 3 && visible(s).length > ctx.breakLength) extra = `\n${" ".repeat(ctx.indent)}`; ctx.indent -= diff }
  else if (d.get !== U) {
    const label = d.set !== U ? "Getter/Setter" : "Getter"
    if (ctx.getters && (ctx.getters === true || (ctx.getters === "get" && d.set === U) || (ctx.getters === "set" && d.set !== U))) { try { const x = d.get.call(v); ctx.indent += 2; s = typeof x !== "object" || x === null ? `[${label}: ${x === null ? "null" : primitive(ctx, x)}]` : `[${label}] ${show(ctx, x, depth + 1)}`; ctx.indent -= 2 } catch (e: any) { s = `[${label}: <Inspection threw (${e.message})>]` } }
    else s = paint(ctx, `[${label}]`, "special")
  } else s = d.set !== U ? paint(ctx, "[Setter]", "special") : paint(ctx, "undefined", "undefined")
  if (kind === 1) return s
  let name
  if (typeof k === "symbol") name = `[${paint(ctx, k.toString(), "symbol")}]`
  else if (k === "__proto__") name = "['__proto__']"
  else if (d.enumerable === false) name = `[${k}]`
  else name = plainKey.test(k) ? k : paint(ctx, quoted(k), "string")
  return `${name}:${extra}${s}`
}
const fit = (ctx: any, out: string[], base: string, braces: string[], extras: number, depth: number, v: any): string => {
  if (ctx.compact !== true) {
    if (typeof ctx.compact === "number" && ctx.compact >= 1) {
      const n = out.length
      if (extras === 2 && n > 6) out = columns(ctx, out, v)
      if (ctx.now - depth < ctx.compact && n === out.length) {
        const start = out.length + ctx.indent + braces[0].length + base.length + 10
        if (narrow(ctx, out, start, base)) { const s = out.join(", "); if (!s.includes("\n")) return `${base ? `${base} ` : ""}${braces[0]} ${s} ${braces[1]}` }
      }
    }
    const pad = `\n${" ".repeat(ctx.indent)}`
    return `${base ? `${base} ` : ""}${braces[0]}${pad}  ${out.join(`,${pad}  `)}${pad}${braces[1]}`
  }
  if (narrow(ctx, out, 0, base)) return `${braces[0]}${base ? ` ${base}` : ""} ${out.join(", ")} ${braces[1]}`
  const pad = " ".repeat(ctx.indent)
  return `${base === "" && braces[0].length === 1 ? `${braces[0]} ` : `${braces[0]}${base ? ` ${base}` : ""}\n${pad}  `}${out.join(`,\n${pad}  `)} ${braces[1]}`
}
const narrow = (ctx: any, out: string[], start: number, base: string) => { let n = out.length + start; if (n + out.length > ctx.breakLength) return false; for (const s of out) { n += ctx.colors ? visible(s).length : s.length; if (n > ctx.breakLength) return false } return base === "" || !base.includes("\n") }
const wideChar = (c: number) => c >= 0x1100 && (c <= 0x115f || (c >= 0x2e80 && c <= 0x3247 && c !== 0x303f) || (c >= 0x3250 && c <= 0x4dbf) || (c >= 0x4e00 && c <= 0xa4c6) || (c >= 0xa960 && c <= 0xa97c) || (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xf900 && c <= 0xfaff) || (c >= 0xfe30 && c <= 0xfe6b) || (c >= 0xff01 && c <= 0xff60) || (c >= 0xffe0 && c <= 0xffe6) || (c >= 0x1f300 && c <= 0x1f64f) || (c >= 0x1f900 && c <= 0x1f9ff) || (c >= 0x20000 && c <= 0x3fffd))
const width = (s: string, colors = false) => { if (colors) s = visible(s); if (!/[^\x20-\x7e]/.test(s)) return s.length; let n = 0; for (const c of s.normalize("NFC")) { const p = c.codePointAt(0)!; if (wideChar(p)) n += 2; else if (!(p <= 0x1f || (p >= 0x7f && p <= 0x9f) || (p >= 0x300 && p <= 0x36f) || (p >= 0x200b && p <= 0x200f) || (p >= 0x20d0 && p <= 0x20ff) || (p >= 0xfe00 && p <= 0xfe0f) || (p >= 0xfe20 && p <= 0xfe2f))) n++ } return n }
const columns = (ctx: any, out: string[], v: any) => {
  let total = 0, most = 0, i = 0, n = out.length
  if (ctx.maxArrayLength < out.length) n--
  const gap = 2, lens: number[] = new Array(n)
  for (; i < n; i++) { const w = ctx.colors ? visible(out[i]).length : out[i].length; lens[i] = w; total += w + gap; if (most < w) most = w }
  const full = most + gap
  if (full * 3 + ctx.indent < ctx.breakLength && (total / full > 5 || most <= 6)) {
    const bias = Math.sqrt(full - total / out.length), biased = Math.max(full - 3 - bias, 1)
    const cols = Math.min(Math.round(Math.sqrt(2.5 * biased * n) / biased), Math.floor((ctx.breakLength - ctx.indent) / full), ctx.compact * 4, 15)
    if (cols <= 1) return out
    const rows: string[] = [], widths: number[] = []
    for (let c = 0; c < cols; c++) { let w = 0; for (let k = c; k < n; k += cols) if (lens[k] > w) w = lens[k]; widths.push(w + gap) }
    let right = String.prototype.padStart
    if (v !== U) for (let k = 0; k < n; k++) if (typeof v[k] !== "number" && typeof v[k] !== "bigint") { right = String.prototype.padEnd; break }
    for (let k = 0; k < n; k += cols) {
      const max = Math.min(k + cols, n); let s = "", j = k
      for (; j < max - 1; j++) { const w = widths[j - k] + out[j].length - lens[j]; s += right.call(`${out[j]}, `, w, " ") }
      if (right === String.prototype.padStart) s += out[j].padStart(widths[j - k] + out[j].length - lens[j] - gap, " "); else s += out[j]
      rows.push(s)
    }
    if (ctx.maxArrayLength < out.length) rows.push(out[n])
    out = rows
  }
  return out
}

/// console.log's formatting, `%s` and friends included.
const formatWith = (opts: any, args: any[]): string => {
  if (args.length === 0) return ""
  const first = args[0]
  if (args.length === 1) return typeof first === "string" ? first : inspect(first, { ...opts })
  let s = "", i = 0
  if (typeof first === "string") {
    let at = 0; i = 1
    for (let k = 0; k < first.length - 1; k++) {
      if (first[k] !== "%") continue
      const c = first[++k]
      if (c === "%") { s += first.slice(at, k); at = k + 1; continue }
      if (i >= args.length && c !== "%") continue
      let t: string
      switch (c) {
        case "s": { const a = args[i++]; t = typeof a === "number" ? (Object.is(a, -0) ? "-0" : String(a)) : typeof a === "bigint" ? `${a}n` : typeof a !== "object" || a === null || !plainObject(a) ? String(a) : inspect(a, { ...opts, depth: 0, colors: false, compact: 3 }); break }
        case "j": { const a = args[i++]; try { t = JSON.stringify(a) } catch (e: any) { if (e.name === "TypeError" && e.message.includes("circular")) t = "[Circular]"; else throw e } break }
        case "d": { const a = args[i++]; t = typeof a === "bigint" ? `${a}n` : typeof a === "symbol" ? "NaN" : numberText({}, Number(a)); break }
        case "i": { const a = args[i++]; t = typeof a === "bigint" ? `${a}n` : typeof a === "symbol" ? "NaN" : numberText({}, parseInt(a)); break }
        case "f": { const a = args[i++]; t = typeof a === "symbol" ? "NaN" : numberText({}, parseFloat(a)); break }
        case "O": t = inspect(args[i++], { ...opts }); break
        case "o": t = inspect(args[i++], { ...opts, showHidden: true, showProxy: true, depth: 4 }); break
        case "c": i++; t = ""; break
        default: continue
      }
      s += first.slice(at, k - 1) + t; at = k + 1
    }
    s += first.slice(at)
  }
  for (; i < args.length; i++) { const v = args[i]; if (i > 0) s += " "; s += typeof v === "string" ? v : inspect(v, { ...opts }) }
  return s
}
// Whether `%s` should inspect an object instead of calling its own toString.
const plainObject = (o: any) => { if (%%kind(o) === "Error") return false; if (typeof o.toString !== "function") return true; let p = o; do p = Object.getPrototypeOf(p); while (p !== null && !Object.hasOwn(p, "toString") && !Object.hasOwn(o, "toString")); if (Object.hasOwn(o, "toString")) return false; const d = p && ownDesc(p, "constructor"); return d !== U && typeof d?.value === "function" && builtins.has(d.value.name) }
const builtins = new Set(["Object", "Array", "Map", "Set", "Date", "RegExp", "Promise", "Function", "WeakMap", "WeakSet", "ArrayBuffer", "DataView", "TypedArray", "Number", "String", "Boolean", "Symbol", "BigInt"])
%%format = (...args: any[]) => formatWith({}, args)

// console.
let groupIndent = ""
const counts = new Map(), clocks = new Map()
const say = (fd: number, args: any[]) => { let s = formatWith(groupIndent ? { breakLength: Math.max(80 - groupIndent.length, 20) } : {}, args); if (groupIndent) s = groupIndent + s.replaceAll("\n", "\n" + groupIndent); %%write(fd, s + "\n") }
const span = (ms: number) => { if (ms >= 1000) { const s = ms / 1000; if (s >= 60) { const m = s / 60; if (m >= 60) { const h = Math.floor(m / 60); return `${h}:${pad(Math.floor(m % 60))}:${pad(Math.floor(s % 60))} (h:mm:ss)` } return `${Math.floor(m)}:${(s % 60).toFixed(3).padStart(6, "0")} (m:ss.mmm)` } return `${s.toFixed(3)}s` } return `${Number(ms.toFixed(3))}ms` }
const drawTable = (head: string[], rows: string[][]) => {
  const w = head.map((h, i) => Math.max(width(h), ...rows.map((r) => width(r[i] ?? ""))) + 2)
  const line = (cells: string[]) => "│" + cells.map((c, i) => " " + c + " ".repeat(w[i] - width(c) - 1)).join("│") + "│"
  const bar = (a: string, b: string, c: string) => a + w.map((n) => "─".repeat(n)).join(b) + c
  return [bar("┌", "┬", "┐"), line(head), bar("├", "┼", "┤"), ...rows.map((r) => line(head.map((_, i) => r[i] ?? ""))), bar("└", "┴", "┘")].join("\n")
}
const consoleMethods: any = {
  log(...a) { say(1, a) }, warn(...a) { say(2, a) },
  dir(v, o) { say(1, [inspect(v, { customInspect: false, ...o })]) }, dirxml(...a) { say(1, a) },
  time(l = "default") { l = `${l}`; if (clocks.has(l)) { say(2, [`(node:${%%pid()}) Warning: Label '${l}' already exists for console.time()`]); return } clocks.set(l, %%clock()) },
  timeEnd(l = "default") { l = `${l}`; const t = clocks.get(l); if (t === U) { say(2, [`(node:${%%pid()}) Warning: No such label '${l}' for console.timeEnd()`]); return } say(1, [`${l}: ${span(%%clock() - t)}`]); clocks.delete(l) },
  timeLog(l = "default", ...a) { l = `${l}`; const t = clocks.get(l); if (t === U) return; say(1, [`${l}: ${span(%%clock() - t)}`, ...a]) },
  trace(...a) { const e: any = { name: "Trace", message: a.length ? %%format(...a) : "" }; Error.captureStackTrace(e, consoleMethods.trace); say(2, [e.stack]) },
  assert(ok, ...a) { if (ok) return; if (typeof a[0] === "string") a[0] = `Assertion failed: ${a[0]}`; else a.unshift("Assertion failed"); say(2, a) },
  clear() {}, count(l = "default") { l = `${l}`; const n = (counts.get(l) ?? 0) + 1; counts.set(l, n); say(1, [`${l}: ${n}`]) }, countReset(l = "default") { counts.delete(`${l}`) },
  group(...a) { if (a.length) say(1, a); groupIndent += "  " }, groupEnd() { groupIndent = groupIndent.slice(0, -2) },
  table(data, only) {
    if (data === null || typeof data !== "object") return say(1, [data])
    const cell = (v: any) => inspect(v, { maxArrayLength: 3, breakLength: Infinity, depth: v !== null && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length > 2 ? -1 : 0 })
    const isMap = data instanceof Map, isSet = data instanceof Set, head = isMap ? ["(iteration index)", "Key"] : [isSet ? "(iteration index)" : "(index)"], cols: string[] = []; let values = false
    const items: any[] = isMap ? [...data].map(([k, v], i) => [[String(i), cell(k)], v]) : isSet ? [...data].map((v, i) => [[String(i)], v]) : Object.keys(data).map((k) => [[k], data[k]])
    for (const [, v] of items) if (v !== null && typeof v === "object" && !(isMap || isSet)) { for (const k of only ?? Object.keys(v)) if (!cols.includes(k)) cols.push(k) } else values = true
    const rows = items.map(([lead, v]) => { const obj = v !== null && typeof v === "object" && !(isMap || isSet); return [...lead, ...cols.map((k) => obj && Object.hasOwn(v, k) ? cell(v[k]) : ""), ...(values ? [obj ? "" : cell(v)] : [])] })
    say(1, [drawTable([...head, ...cols, ...(values ? ["Values"] : [])], rows)])
  },
}
consoleMethods.debug = { debug(...a) { say(1, a) } }.debug; consoleMethods.info = { info(...a) { say(1, a) } }.info; consoleMethods.error = { error(...a) { say(2, a) } }.error
consoleMethods.groupCollapsed = consoleMethods.group
{ const c: any = {}; for (const k of ["log", "info", "debug", "error", "warn", "dir", "dirxml", "time", "timeEnd", "timeLog", "trace", "assert", "clear", "count", "countReset", "group", "groupCollapsed", "groupEnd", "table"]) c[k] = consoleMethods[k]; Object.defineProperty(c, Symbol.toStringTag, { value: "console", configurable: true }); hidden(global, "console", c) }
