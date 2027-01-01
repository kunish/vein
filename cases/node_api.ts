import fs, { readFileSync, writeFileSync } from "node:fs"
import * as path from "path"
import { join, basename } from "node:path"
import { EventEmitter } from "node:events"
import assert from "node:assert/strict"
import util, { inspect, format, promisify } from "node:util"
import os from "node:os"
import { fileURLToPath } from "node:url"
import type { Stats } from "node:fs"
const dir = fs.mkdtempSync(join(os.tmpdir(), "vein-")); const f = join(dir, "a.txt"); writeFileSync(f, "hello\n"); fs.appendFileSync(f, "wörld"); console.log(readFileSync(f, "utf8"), readFileSync(f), fs.statSync(f).size, fs.existsSync(f + "x"), fs.readdirSync(dir)); const st: Stats = fs.statSync(dir); console.log(st.isDirectory())
await fs.promises.mkdir(join(dir, "x/y"), { recursive: true }); console.log(fs.readdirSync(dir, { withFileTypes: true }).map((d) => [d.name, d.isDirectory()])); try { readFileSync(join(dir, "none")) } catch (e: any) { console.log(e.code, e.syscall, e.message.replace(dir, "D")) } fs.rmSync(dir, { recursive: true }); console.log(fs.existsSync(dir))
console.log(path.resolve("/a/b", "../c", "./d"), path.relative("/a/b/c", "/a/d"), path.extname("x.tar.gz"), path.parse("/home/u/f.txt"), path.normalize("/a//b/../c/."), path.dirname("/a/b"), basename("/a/b.html", ".html"), path.join("a", "..", ".."), path.isAbsolute("a"), path.format({ dir: "/x", base: "y" }))
const em = new EventEmitter(); em.on("x", (...a) => console.log("on", a)); em.once("x", () => console.log("once")); console.log(em.emit("x", 1, 2), em.emit("x"), em.emit("y"), em.listenerCount("x")); try { em.emit("error", new Error("boom")) } catch (e: any) { console.log(e.message) }
assert.equal(1, 1); assert.deepEqual({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] }); assert.throws(() => { throw new TypeError("zz") }, TypeError); assert.throws(() => { throw new Error("abc") }, /abc/); try { assert.equal(1, 2) } catch (e: any) { console.log(e.name, e.code, e.message) } await assert.rejects(async () => { throw new Error("r") }); try { assert(false, "msg") } catch (e: any) { console.log(e.message) }
console.log(inspect({ a: { b: { c: {} } } }, { depth: 0 }), inspect("x"), format("%s-%d", "a", 5), inspect(new Map([[{ a: 1 }, new Set([1])]]), { compact: false }), util.isDeepStrictEqual([1], [1]), inspect({ a: 1, b: "x" }, { colors: true }), util.types.isPromise(Promise.resolve())); class Pt { x = 1; [inspect.custom]() { return "Pt<1>" } } console.log(new Pt(), [new Pt()])
console.log(await promisify((a: number, cb: any) => setTimeout(() => cb(null, a * 2), 1))(21)); const { values, positionals } = util.parseArgs({ args: ["-v", "--name", "bob", "file"], options: { v: { type: "boolean", short: "v" }, name: { type: "string" } }, allowPositionals: true }); console.log(values, positionals)
console.log(process.argv.length, typeof process.pid, process.platform, typeof process.env.PATH, process.cwd() === path.resolve("."), basename(fileURLToPath(import.meta.url)), typeof process.hrtime.bigint(), process.uptime() > 0, typeof performance.now(), import.meta.filename === fileURLToPath(import.meta.url), basename(import.meta.dirname))
const ac = new AbortController(); ac.signal.addEventListener("abort", () => console.log("aborted", ac.signal.reason.name)); ac.abort(); console.log(ac.signal.aborted); const et = new EventTarget(); et.addEventListener("hi", (e: any) => console.log(e.type, e.detail)); et.dispatchEvent(new CustomEvent("hi", { detail: 5 })); console.log(new TextDecoder().decode(new TextEncoder().encode("ünï")), atob(btoa("hey")), crypto.randomUUID().length)
