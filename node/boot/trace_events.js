// Trace events: categories switched on and off, and a log written when the program ends.
const on = new Map(), buffers = new Map(), log = [];
let handler, out = null;
const enabled = (c) => c.split(',').some((x) => primordials.MapPrototypeGet(on, x) > 0);
const update = () => { N.tracesWraps = enabled('node,node.async_hooks');  for (const [c, b] of buffers) b[0] = enabled(c) ? 1 : 0; handler?.(enabled('node.async_hooks')) };
class CategorySet { #l; #on = false; constructor(l) { this.#l = [...l] } enable() { if (this.#on) return; if (this.#l.length) N.permit('FileSystemWrite', file()); this.#on = true; for (const c of this.#l) on.set(c, (on.get(c) ?? 0) + 1); start(); update() } disable() { if (!this.#on) return; this.#on = false; for (const c of this.#l) { const n = on.get(c) - 1; if (n) on.set(c, n); else on.delete(c) } update() } }
const file = () => { const p = (N.option('--trace-event-file-pattern') || 'node_trace.${rotation}.log').replaceAll('${rotation}', 1).replaceAll('${pid}', N.C('getpid')()); return p[0] === '/' ? p : `${%%cwd()}/${p}` };
const base = {}, stamp = (o) => ({ pid: base.pid, tid: base.tid, ts: 0, tts: 0, ph: 'M', cat: '__metadata', name: '', dur: 0, tdur: 0, ...o });
// In a worker the log goes to the main thread, which has the file.
const start = () => { if (out !== null) return; out = N.worker ? '' : file(); if (N.worker) log.push(stamp({ name: 'thread_name', args: { name: `[worker ${N.worker.threadId}]${N.worker.name ? ' ' + N.worker.name : ''}` } })); else log.push(stamp({ name: 'process_name', args: { name: N.title?.() ?? 'node' } })) };
N.titled = (t) => { if (out) log.push(stamp({ name: 'process_name', args: { name: t } })) };
const now = () => Math.round(Number(N.hr()) / 1000); let began;
const facts = () => [stamp({ name: 'version', args: { node: N.process.version.slice(1) } }), stamp({ name: 'thread_name', args: { name: 'JavaScriptMainThread' } }), stamp({ name: 'thread_name', tid: base.tid + 1, args: { name: 'PlatformWorkerThread' } }), stamp({ name: 'node', args: { process: { versions: N.process.versions, arch: 'x64', platform: 'linux', release: N.process.release } } })];
N.trace = (ph, cat, name, id, args, more) => { if (!enabled(cat)) return; const e = { pid: base.pid, tid: base.tid, ts: now(), tts: 0, ph, cat, name, dur: 0, tdur: 0, args: args ?? {}, ...more }; if (id !== undefined && id !== 0) e.id = '0x' + Number(id).toString(16); if (out !== null) log.push(e); for (const c of clients) if (cat.split(',').some((x) => c.on.has(x))) c.add(e) };
const clients = new Set();
N.traceTo = (cats, hear) => {
  let l = [{ pid: base.pid, tid: base.tid, ts: 0, tts: 0, ph: 'M', cat: '__metadata', name: 'thread_name', dur: 0, tdur: 0, args: { name: 'JavaScriptMainThread' } }];
  const flush = () => { if (l.length) { const x = l; l = []; hear(x) } }, c = { on: new Set(cats), add(e) { l.push(e); if (l.length >= 100) flush() } }; clients.add(c); for (const x of c.on) on.set(x, (on.get(x) ?? 0) + 1); update();
  return () => { clients.delete(c); for (const x of c.on) { const n = on.get(x) - 1; if (n) on.set(x, n); else on.delete(x) } update(); flush() };
};
N.traceOn = (c) => on.size > 0 && enabled(c);
N.takeTrace = (l) => { log.push(...l) };
N.writeTrace = () => {
  if (out === null) return; const l = log.splice(0);
  if (N.worker) { N.line?.send('trace', l); return }
  for (const x of N.links ?? []) N.takeNow(x.box);
  if (enabled('v8')) l.push(stamp({ ts: began, ph: 'X', cat: 'v8', name: 'V8.Execute', dur: now() - began, args: {} })); if (enabled('node,node.environment')) l.unshift(stamp({ ph: 'b', cat: 'node,node.environment', name: 'Environment', id: '0x1' }), stamp({ ts: now(), ph: 'e', cat: 'node,node.environment', name: 'Environment', id: '0x1' })); const all = [...facts(), ...l, ...log]; try { %%writeFile(out, `{"traceEvents":[${all.map(row).join(',\n')}]}\n`) } catch {}
};
// A name goes out as it is: the library has escaped what needs it.
const row = (e) => { const s = JSON.stringify(e); if (!e.name.includes('\\')) return s; const raw = s.replace(JSON.stringify(e.name), () => `"${e.name}"`); try { JSON.parse(raw); return raw } catch { return s } };
const begin = () => { base.pid = N.C('getpid')(); base.tid = N.C('gettid')(); began = now(); const boot = N.option('--trace-event-categories'); if (boot) { for (const c of boot.split(',')) on.set(c.trim(), 1); start(); update() } };
begin(); N.onStill(() => { base.pid = base.tid = began = 0 }); N.onRevive(() => { on.clear(); out = null; begin() });
// Something that begins and ends within one call; one that begins now and ends whenever.
N.traced = (cat, name, f) => { if (!N.traceOn(cat)) return f(); N.trace('B', cat, name); try { return f() } finally { N.trace('E', cat, name) } };
let ids = 0;
N.traceLong = (cat, name, args) => { if (!N.traceOn(cat)) return; const id = ++ids; N.trace('b', cat, name, id, args); return (more) => N.trace('e', cat, name, id, more) };
// Work that Node gives to its threads.
N.traceWork = (name) => { const over = N.traceLong('node,node.threadpoolwork,node.threadpoolwork.async', name, {}), sync = 'node,node.threadpoolwork,node.threadpoolwork.sync'; return over || N.traceOn(sync) ? (f) => { try { return N.traced(sync, name, f) } finally { over?.({ result: 0 }) } } : undefined };
const phase = { 66: 'B', 69: 'E', 98: 'b', 101: 'e', 110: 'n', 67: 'C', 73: 'I', 105: 'i' };
return {
  CategorySet, getEnabledCategories: () => on.size ? [...on.keys()].join(',') : undefined, setTraceCategoryStateUpdateHandler(f) { handler = f },
  getCategoryEnabledBuffer(c) { let b = buffers.get(c); if (!b) { buffers.set(c, b = new Uint8Array(1)); b[0] = enabled(c) ? 1 : 0 } return b }, isTraceCategoryEnabled: enabled,
  trace(ph, cat, name, id, data) { if (enabled(cat)) N.trace(phase[ph] ?? String.fromCharCode(ph), cat, name, id, data === undefined ? {} : { data }) },
};
