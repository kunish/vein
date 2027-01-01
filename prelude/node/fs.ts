const place = (p: any) => typeof p === "string" ? p : p instanceof URL ? decodeURIComponent(p.pathname) : Buffer.isBuffer(p) ? p.toString() : (() => { throw %%coded(new TypeError(`The "path" argument must be of type string or an instance of Buffer or URL. Received ${p === undefined ? "undefined" : %%inspect(p)}`), "ERR_INVALID_ARG_TYPE") })()
const coding = (o: any) => typeof o === "string" ? o : o?.encoding
export class Stats { size; mtimeMs; #dir; #link; constructor(s: any) { this.size = s[1]; this.mtimeMs = s[2]; this.#dir = s[0]; this.#link = s[3] } isDirectory() { return this.#dir } isFile() { return !this.#dir } isSymbolicLink() { return this.#link } get mtime() { return new Date(this.mtimeMs) } }
export class Dirent { name; parentPath; #dir; constructor(name: string, dir: boolean, at: string) { this.name = name; this.#dir = dir; this.parentPath = at } isDirectory() { return this.#dir } isFile() { return !this.#dir } isSymbolicLink() { return false } }
export const readFileSync = (path: any, o?: any): any => { const e = coding(o); if (e && /^utf-?8$/i.test(e)) return %%readFile(path === 0 ? "/dev/stdin" : place(path), true); const b = Buffer.from(%%readFile(path === 0 ? "/dev/stdin" : place(path))); return e ? b.toString(e) : b }
const data = (v: any, o?: any) => typeof v === "string" ? (coding(o) && !/^utf-?8$/i.test(coding(o)) ? Buffer.from(v, coding(o)) : v) : ArrayBuffer.isView(v) ? new Uint8Array(v.buffer, v.byteOffset, v.byteLength) : (() => { throw %%coded(new TypeError(`The "data" argument must be of type string or an instance of Buffer, TypedArray, or DataView. Received ${%%inspect(v)}`), "ERR_INVALID_ARG_TYPE") })()
export const writeFileSync = (path: any, v: any, o?: any) => { %%writeFile(place(path), data(v, o), o?.flag === "a") }
export const appendFileSync = (path: any, v: any, o?: any) => { %%writeFile(place(path), data(v, o), true) }
export const existsSync = (path: any) => { try { %%stat(place(path)); return true } catch { return false } }
export const statSync = (path: any, o?: any): any => { try { return new Stats(%%stat(place(path))) } catch (e: any) { if (o?.throwIfNoEntry === false && e.code === "ENOENT") return undefined; throw e } }
export const lstatSync = statSync
export const accessSync = (path: any) => { %%stat(place(path)) }
export const readdirSync = (path: any, o?: any): any => { const at = place(path), out: any[] = []; const go = (dir: string, pre: string) => { for (const [n, d] of %%readDir(dir).sort((a: any, b: any) => a[0] < b[0] ? -1 : 1)) { out.push(o?.withFileTypes ? new Dirent(n, d, dir) : pre + n); if (d && o?.recursive) go(dir + "/" + n, pre + n + "/") } }; go(at, ""); return out }
export const mkdirSync = (path: any, o?: any): any => { const all = !!o?.recursive; if (all && existsSync(path)) return undefined; %%mkdir(place(path), all); return all ? place(path) : undefined }
export const rmSync = (path: any, o?: any) => { if (o?.force && !existsSync(path)) return; %%remove(place(path), !!o?.recursive) }
export const unlinkSync = (path: any) => { %%remove(place(path), false) }
export const rmdirSync = (path: any) => { %%remove(place(path), true) }
export const renameSync = (a: any, b: any) => { %%rename(place(a), place(b)) }
export const copyFileSync = (a: any, b: any) => { writeFileSync(b, readFileSync(a)) }
export const realpathSync = (path: any) => %%realPath(place(path))
export const mkdtempSync = (pre: string) => { const p = pre + Math.random().toString(36).slice(2, 8).padEnd(6, "x"); mkdirSync(p); return p }
const later = (f: any): any => async (...a: any[]) => f(...a)
export const promises = { readFile: later(readFileSync), writeFile: later(writeFileSync), appendFile: later(appendFileSync), stat: later(statSync), lstat: later(statSync), access: later(accessSync), readdir: later(readdirSync), mkdir: later(mkdirSync), rm: later(rmSync), unlink: later(unlinkSync), rmdir: later(rmdirSync), rename: later(renameSync), copyFile: later(copyFileSync), realpath: later(realpathSync), mkdtemp: later(mkdtempSync) }
const called = (f: any): any => (...a: any[]) => { const done = a.pop(); if (typeof done !== "function") throw %%coded(new TypeError(`The "cb" argument must be of type function. Received ${%%inspect(done)}`), "ERR_INVALID_ARG_TYPE"); let e: any = null, v: any; try { v = f(...a) } catch (x) { e = x } setImmediate(() => e ? done(e) : done(null, v)) }
export const readFile = called(readFileSync), writeFile = called(writeFileSync), appendFile = called(appendFileSync), stat = called(statSync), lstat = called(statSync), access = called(accessSync), readdir = called(readdirSync), mkdir = called(mkdirSync), rm = called(rmSync), unlink = called(unlinkSync), rmdir = called(rmdirSync), rename = called(renameSync), copyFile = called(copyFileSync), realpath = called(realpathSync), exists = (p: any, f: any) => setImmediate(() => f(existsSync(p)))
export const constants = { F_OK: 0, R_OK: 4, W_OK: 2, X_OK: 1 }
export default { Stats, Dirent, readFileSync, writeFileSync, appendFileSync, existsSync, statSync, lstatSync, accessSync, readdirSync, mkdirSync, rmSync, unlinkSync, rmdirSync, renameSync, copyFileSync, realpathSync, mkdtempSync, promises, readFile, writeFile, appendFile, stat, lstat, access, readdir, mkdir, rm, unlink, rmdir, rename, copyFile, realpath, exists, constants }
