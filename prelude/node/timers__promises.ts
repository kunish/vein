const T = globalThis.setTimeout, I = globalThis.setImmediate
const gone = (s: any) => { const e: any = new Error("The operation was aborted", { cause: s.reason }); e.name = "AbortError"; e.code = "ABORT_ERR"; return e }
export const setTimeout = (ms?: number, v?: any, o: any = {}) => new Promise((yes, no) => { if (o.signal?.aborted) return no(gone(o.signal)); const t = T(() => yes(v), ms); if (o.ref === false) t.unref(); o.signal?.addEventListener("abort", () => { clearTimeout(t); no(gone(o.signal)) }, { once: true }) })
export const setImmediate = (v?: any) => new Promise((yes) => I(() => yes(v)))
export async function* setInterval(ms?: number, v?: any) { while (true) { await setTimeout(ms); yield v } }
export const scheduler = { wait: (ms: number) => setTimeout(ms), yield: () => setImmediate() }
export default { setTimeout, setImmediate, setInterval, scheduler }
