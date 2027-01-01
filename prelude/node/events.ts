const EventEmitter: any = %%EventEmitter
const once = (e: any, name: any, o: any = {}) => new Promise((yes, no) => {
  if (o.signal?.aborted) return no(o.signal.reason)
  const good = (...a: any[]) => { e.off?.("error", bad); yes(a) }, bad = (x: any) => { e.off?.(name, good); no(x) }
  if (e.on) { e.once(name, good); if (name !== "error") e.once("error", bad) } else e.addEventListener(name, (x: any) => yes([x]), { once: true })
})
const on = (e: any, name: any) => { const ready: any[] = [], waiting: any[] = []; let err: any; const f = (...a: any[]) => { if (waiting.length) waiting.shift()[0]({ value: a, done: false }); else ready.push(a) }, g = (x: any) => { if (waiting.length) waiting.shift()[1](x); else err = x }; e.on(name, f); e.on("error", g); return { next() { if (ready.length) return Promise.resolve({ value: ready.shift(), done: false }); if (err) { const x = err; err = undefined; return Promise.reject(x) } return new Promise((a, b) => waiting.push([a, b])) }, return() { e.off(name, f); e.off("error", g); for (const w of waiting) w[0]({ value: undefined, done: true }); return Promise.resolve({ value: undefined, done: true }) }, [Symbol.asyncIterator]() { return this } } }
EventEmitter.once = once; EventEmitter.on = on; EventEmitter.EventEmitter = EventEmitter
export { EventEmitter, once, on }
export const listenerCount = (e: any, k: any) => e.listenerCount(k), defaultMaxListeners = 10
export default EventEmitter
