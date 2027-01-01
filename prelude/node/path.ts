const normal = (path: string, up: boolean) => { const out: string[] = []; for (const p of path.split("/")) { if (p === "" || p === ".") continue; if (p === "..") { if (out.length && out[out.length - 1] !== "..") out.pop(); else if (up) out.push("..") } else out.push(p) } return out.join("/") }
const text = (v: any, name = "path") => { if (typeof v !== "string") throw %%coded(new TypeError(`The "${name}" argument must be of type string. Received ${v === null ? "null" : v === undefined ? "undefined" : typeof v === "object" ? `an instance of ${v.constructor?.name}` : `type ${typeof v} (${%%inspect(v)})`}`), "ERR_INVALID_ARG_TYPE"); return v }
export const sep = "/", delimiter = ":"
export const normalize = (path: string) => { text(path); if (path === "") return "."; const root = path[0] === "/", tail = path.endsWith("/"); let s = normal(path, !root); if (s === "") return root ? "/" : tail ? "./" : "."; if (tail) s += "/"; return root ? "/" + s : s }
export const join = (...parts: string[]) => { const s = parts.map((p) => text(p)).filter(Boolean).join("/"); return s === "" ? "." : normalize(s) }
export const isAbsolute = (path: string) => text(path)[0] === "/"
export const resolve = (...parts: string[]) => { let s = ""; for (let i = parts.length - 1; i >= -1 && s[0] !== "/"; i--) { const p = i >= 0 ? text(parts[i], `paths[${i}]`) : %%cwd(); if (p !== "") s = s === "" ? p : p + "/" + s } return "/" + normal(s, false) }
export const relative = (from: string, to: string) => { from = resolve(text(from, "from")); to = resolve(text(to, "to")); if (from === to) return ""; const a = from.split("/").filter(Boolean), b = to.split("/").filter(Boolean); let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return [...a.slice(i).map(() => ".."), ...b.slice(i)].join("/") }
export const dirname = (path: string) => { text(path); if (path === "") return "."; let e = path.length; while (e > 1 && path[e - 1] === "/") e--; const i = path.lastIndexOf("/", e - 1); if (i < 0) return "."; let k = i; while (k > 0 && path[k - 1] === "/") k--; return k === 0 ? "/" : path.slice(0, k) }
export const basename = (path: string, ext?: string) => { text(path); let e = path.length; while (e > 0 && path[e - 1] === "/") e--; const s = path.slice(path.lastIndexOf("/", e - 1) + 1, e); return ext !== undefined && s !== ext && s.endsWith(ext) ? s.slice(0, s.length - ext.length) : s }
export const extname = (path: string) => { const b = basename(path), i = b.lastIndexOf("."); return i <= 0 || b === ".." ? "" : b.slice(i) }
export const parse = (path: string) => { const root = text(path)[0] === "/" ? "/" : "", base = basename(path), ext = extname(path); const d = dirname(path); return { root, dir: d === "." && !path.startsWith(".") && !path.includes("/") ? "" : d === "." && !path.includes("/") ? "" : d, base, ext, name: base.slice(0, base.length - ext.length) } }
export const format = (o: any) => { const dir = o.dir || o.root, base = o.base || `${o.name || ""}${o.ext ? (o.ext[0] === "." ? "" : ".") + o.ext : ""}`; return !dir ? base : dir === o.root ? dir + base : `${dir}/${base}` }
export const toNamespacedPath = (path: string) => path
export const posix: any = { sep, delimiter, normalize, join, isAbsolute, resolve, relative, dirname, basename, extname, parse, format, toNamespacedPath }
posix.posix = posix
export default posix
