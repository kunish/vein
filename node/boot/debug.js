// Debugging: what V8's inspector and Node's agent around it do (`src/inspector_agent.cc`, `inspector_socket_server.cc`).
// The machine stops where it is told (`%%debug…`); everything else, the protocol above all, is here.
const { C, sys } = N, A = N.agent = { __proto__: null }, json = JSON.stringify, reading = JSON.parse;
const sessions = new Set(), warn = (s) => N.stderr(s + '\n');
const own = (o, k) => Reflect.getOwnPropertyDescriptor(o, k), kindOf = (v) => %%kind(v);
const quiet = (f, other) => { try { return f() } catch (e) { if (%%exiting()) throw e; return other } };
const fail = (message, code = -32000, data) => { throw { failure: { code, message, ...data !== undefined && { data } } } };

// Contexts. The first is the program's own.
const contexts = new Map(); let lastContext = 0;
const unique = () => { const a = new BigInt64Array(2); C('getrandom')(a, 16, 0); return `${a[0]}.${a[1]}` };
const addContext = (rec, name, origin, main) => { const weak = rec && new WeakRef(rec), c = { id: ++lastContext, get rec() { return weak?.deref() }, realm: rec?.realm, info: { id: lastContext, origin: origin ?? '', name: name ?? '', uniqueId: unique(), auxData: { isDefault: main } } }; contexts.set(c.id, c); if (rec) ended.register(rec, c.id); return c };
// A context ends when it is collected.
const endOf = (id) => { const c = contexts.get(id); contexts.delete(id); for (const s of sessions) if (s.runtime) A.run(() => s.say('Runtime.executionContextDestroyed', { executionContextId: id, executionContextUniqueId: c.info.uniqueId })) }; endOf.quiet = true;
const ended = new FinalizationRegistry(endOf);
const label = () => N.worker ? `[worker ${N.worker.threadId}]${N.worker.name ? ' ' + N.worker.name : ''}` : `${N.execPath}[${N.process.pid}]`;
const mainContext = addContext(undefined, label(), '', true);
for (const ref of N.madeContexts ?? []) { const rec = ref.deref?.(); if (rec) addContext(rec, rec.info?.name, rec.info?.origin, false) }
A.contextMade = (rec, name, origin) => { const c = addContext(rec, name, origin, false); for (const s of sessions) if (s.runtime) s.say('Runtime.executionContextCreated', { context: c.info }) };
const contextOf = (id) => { if (id === undefined) return mainContext; return contexts.get(id) ?? fail('Cannot find context with specified id') };
const inContext = (c, f, ...a) => c.realm === undefined ? f(...a) : %%inRealm(c.realm, f, ...a);
const globalOf = (c) => c.realm === undefined ? globalThis : c.rec.proxy ?? c.rec.global;

// Scripts, by the number the machine gives each file.
const scripts = new Map();
const urlOf = (path) => path.startsWith('/') ? 'file://' + path.split('/').map((s) => encodeURIComponent(s).replace(/%(3A|40|24|26|2B|2C|3B|3D|21|27|28|29|2A)/g, (_, h) => String.fromCharCode(parseInt(h, 16)))).join('/') : path;
class Script {
  url = '';
  constructor([file, path, line, col, module, shown]) { this.file = file; this.id = String(file); this.path = path; this.line = line; this.col = col; this.module = module; this.shown = shown; this.url = path.startsWith('eval at ') || path === '' ? '' : urlOf(path); if (!path.startsWith('node:')) { const m = [...this.source.matchAll(/^\/\/[#@] sourceURL=[ \t]*(\S+)[ \t]*$/gm)].at(-1); this.named = !!m; if (m) this.url = m[1] } else this.named = false; this.context = mainContext.id }
  get source() { return this._source ??= %%debugSource(this.file) }
  get bytes() { return this._bytes ??= N.bytes(this.source) }
  get plain() { return this._plain ??= this.bytes.length === this.source.length }
  get starts() { if (!this._starts) { const l = [0], b = this.bytes; for (let i = 0; i < b.length; i++) if (b[i] === 10) l.push(i + 1); this._starts = l } return this._starts }
  // Line and column, both from 0, of a place in the source.
  at(pos) {
    const s = this.starts; let lo = 0, hi = s.length; while (lo + 1 < hi) { const m = (lo + hi) >> 1; if (s[m] <= pos) lo = m; else hi = m }
    const col = this.plain ? pos - s[lo] : N.text(this.bytes, s[lo], pos, 1).length; return { lineNumber: lo + this.line, columnNumber: lo ? col : col + this.col };
  }
  place(pos) { return { scriptId: this.id, ...this.at(pos) } }
  // The places to stop, in order: [instruction, line, column].
  get stops() { if (!this._stops) { const m = %%debugMarks(this.file), l = []; for (let i = 0; i < m.length; i += 4) l.push([m[i], m[i + 1], m[i + 2], m[i + 3]]); l.sort((a, b) => a[1] - b[1] || a[0] - b[0]); this._stops = l.map(([pc, pos, from, to]) => { const p = this.at(pos); return [pc, p.lineNumber, p.columnNumber, from, to, pos] }) } return this._stops }
  // The first at or after a place. Near the end of a function it is the last one in there.
  find(line, col = 0) {
    const l = this.stops, next = l.find((s) => s[1] > line || s[1] === line && s[2] >= col), before = l.filter((s) => s[1] < line || s[1] === line && s[2] < col); let last;
    for (const s of before) { const e = this.at(s[4] - 1); if (e.lineNumber > line || e.lineNumber === line && e.columnNumber >= col) if (!last || s[3] >= last[3]) last = s }
    if (last && last[3] !== 0 && !(next && next[5] < last[4])) return last; return next;
  }
  get parsed() {
    const e = this.at(this.bytes.length), h = N.sha256Hex(this.source);
    const map = N.sourceMapOf?.(this.source);
    return { scriptId: this.id, url: this.url, startLine: this.line, startColumn: this.col, endLine: e.lineNumber, endColumn: e.columnNumber, executionContextId: this.context, hash: h, buildId: '', executionContextAuxData: contexts.get(this.context)?.info.auxData ?? { isDefault: true }, isLiveEdit: false, sourceMapURL: map ?? '', hasSourceURL: this.named, isModule: this.module, length: this.source.length, scriptLanguage: 'JavaScript', embedderName: this.url };
  }
}
N.sha256Hex ??= (text) => { const b = N.bytes(text), out = new Uint8Array(32); N.C('SHA256', 'libcrypto.so.3')(b, b.length, out); let s = ''; for (const x of out) s += x.toString(16).padStart(2, '0'); return s };
let known = 0;
const learn = (row) => { const s = new Script(row); scripts.set(s.id, s); return s };
// `known`: up to where nothing is missing. What is told of one by one does not count, there may be older ones nobody asked for yet.
const catchUp = () => { for (const row of %%debugFiles(known)) { if (!scripts.has(String(row[0]))) learn(row); known = Math.max(known, row[0] + 1) } };
const scriptNamed = (shown) => { let found; for (const s of scripts.values()) if (s.path === shown || s.url === shown || s.shown === shown) found = s; return found };

// Objects a client can ask more about.
const held = new Map(); let lastHeld = 0;
const hold = (v, ctx, group) => { const id = `${mainContext.info.uniqueId.split('.')[0]}.${ctx}.${++lastHeld}`; held.set(id, { v, ctx, group }); return id };
const heldAt = (id) => held.get(id) ?? fail(typeof id === 'string' && /^-?\d+\.\d+\.\d+$/.test(id) ? 'Could not find object with given id' : 'Invalid remote object id');
const className = (v) => { for (let o = v, n = 0; o !== null && n < 100; o = Object.getPrototypeOf(o), n++) { const d = own(o, 'constructor'); if (d && typeof d.value === 'function') { const m = own(d.value, 'name'); if (typeof m?.value === 'string' && m.value) return m.value; return 'Object' } } return 'Object' };
const isView = ArrayBuffer.isView, sizeOf = (p, v) => own(p, 'size').get.call(v);
const typedName = (v) => own(Object.getPrototypeOf(Uint8Array.prototype), Symbol.toStringTag).get.call(v);
// What V8 calls it, and how it shows it in a line.
const describe = (v) => {
  const k = kindOf(v);
  if (k === 'Proxy' && v !== N.process?.env) { let t = v; while (kindOf(t) === 'Proxy') t = %%proxyParts(t)?.[0]; return ['proxy', 'Proxy', `Proxy(${t === null || t === undefined ? 'null' : className(t)})`] }
  const name = quiet(() => className(v), 'Object');
  if (Array.isArray(v)) return ['array', name, `${name}(${v.length})`];
  if (%%isError(v)) return ['error', name, quiet(() => { const s = v.stack; return typeof s === 'string' && s ? s : String(v) }, name)];
  switch (k) {
    case 'RegExp': return ['regexp', name, quiet(() => RegExp.prototype.toString.call(v), '/(?:)/')];
    case 'Date': return ['date', name, Date.prototype.toString.call(v)];
    case 'Map': return ['map', name, `${name}(${sizeOf(Map.prototype, v)})`];
    case 'Set': return ['set', name, `${name}(${sizeOf(Set.prototype, v)})`];
    case 'WeakMap': return ['weakmap', name, name]; case 'WeakSet': return ['weakset', name, name];
    case 'MapIterator': case 'SetIterator': return ['iterator', k === 'MapIterator' ? 'Map Iterator' : 'Set Iterator', k === 'MapIterator' ? 'Map Iterator' : 'Set Iterator'];
    case 'Promise': return ['promise', name, name]; case 'Generator': return ['generator', name, name];
    case 'DataView': return ['dataview', name, `DataView(${v.byteLength})`]; case 'ArrayBuffer': case 'SharedArrayBuffer': return ['arraybuffer', name, `${name}(${quiet(() => v.byteLength, 0)})`];
  }
  if (isView(v)) { const t = typedName(v); if (t) return ['typedarray', name, `${name}(${v.length})`]; return ['dataview', name, `DataView(${v.byteLength})`] }
  return [undefined, name, name];
};
const plainNumber = (v) => Object.is(v, -0) ? '-0' : Number.isFinite(v) ? null : String(v);
const short = (s, n = 100) => s.length > n ? s.slice(0, n - 1 - (n >> 1)) + '\u2026' + s.slice(-(n >> 1)) : s;
const cell = (v) => {
  switch (typeof v) {
    case 'undefined': return { type: 'undefined', value: 'undefined' }; case 'string': return { type: 'string', value: short(v) };
    case 'number': return { type: 'number', value: Object.is(v, -0) ? '-0' : String(v) }; case 'bigint': return { type: 'bigint', value: `${v}n` }; case 'boolean': return { type: 'boolean', value: String(v) };
    case 'symbol': return { type: 'symbol', value: %%symbolText(v) }; case 'function': return { type: 'function', value: '' };
  }
  if (v === null) return { type: 'object', subtype: 'null', value: 'null' };
  const [subtype, , text] = describe(v); return { type: 'object', ...subtype && { subtype }, value: subtype === 'error' ? short(text.split('\n')[0]) : short(text) };
};
const previewOf = (v, table, inner) => {
  const [subtype, , description] = typeof v === 'function' ? [undefined, , Function.prototype.toString.call(v)] : describe(v);
  const p = { type: typeof v, ...subtype && { subtype }, description, overflow: false, properties: [] };
  if (subtype === 'proxy') return p;
  const isList = subtype === 'array' || subtype === 'typedarray', most = isList ? 100 : 5; let named = 0, indexed = 0;
  for (const k of Reflect.ownKeys(v)) {
    if (typeof k === 'symbol') continue; const index = isList && /^\d+$/.test(k);
    const d = own(v, k); if (!d || !d.enumerable && !index || isList && k === 'length') continue;
    if (index ? ++indexed > 100 : ++named > most) { p.overflow = true; if (!index) break; continue }
    if ('value' in d) p.properties.push({ name: k, ...cell(d.value), ...table && d.value !== null && typeof d.value === 'object' && { valuePreview: previewOf(d.value) } }); else p.properties.push({ name: k, type: 'accessor' });
  }
  if (['map', 'set', 'weakmap', 'weakset', 'iterator'].includes(subtype)) {
    const l = entriesOf(v); if (l?.length && inner) p.overflow = true; else if (l?.length) { p.entries = l.slice(0, 5).map((e) => { const x = {}; if (e.length > 1) x.key = shape(e[0]); x.value = shape(e.at(-1)); return x }); if (l.length > 5) p.overflow = true }
  }
  return p;
};
const shape = (v) => v !== null && (typeof v === 'object' || typeof v === 'function') ? previewOf(v, undefined, true) : (({ type, subtype, value }) => ({ type, ...subtype && { subtype }, description: value, overflow: false, properties: [] }))(cell(v));
const entriesOf = (v) => { switch (kindOf(v)) { case 'Map': return [...Map.prototype.entries.call(v)]; case 'Set': return [...Set.prototype.values.call(v)].map((x) => [x]); case 'WeakMap': { const l = %%weakList(v), r = []; for (let i = 0; i < l.length; i += 2) r.push([l[i], l[i + 1]]); return r } case 'WeakSet': return %%weakList(v).map((x) => [x]); case 'MapIterator': case 'SetIterator': return %%iterParts(v)[0].map((x) => Array.isArray(x) ? x : [x]) } };
// The value itself, as far as JSON has one.
const byValue = (v, depth = 0) => {
  if (depth > 1000) fail('Object reference chain is too long');
  if (v === null || typeof v === 'boolean' || typeof v === 'string') return v; if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'symbol') fail("Object couldn't be returned by value"); if (typeof v !== 'object' && typeof v !== 'function') return undefined;
  if (Array.isArray(v)) { const l = []; for (let i = 0; i < v.length; i++) l.push(byValue(v[i], depth + 1) ?? null); return l }
  const o = {}; for (const k of Object.keys(v)) { const x = byValue(v[k], depth + 1); if (x !== undefined) o[k] = x } return o;
};
const wrap = (v, ctx = 1, { group, value, preview, table } = {}) => {
  switch (typeof v) {
    case 'undefined': return { type: 'undefined' }; case 'boolean': return { type: 'boolean', value: v }; case 'string': return { type: 'string', value: v };
    case 'number': { const s = plainNumber(v); return s ? { type: 'number', unserializableValue: s, description: s } : { type: 'number', value: v, description: String(v) } }
    case 'bigint': return { type: 'bigint', unserializableValue: `${v}n`, description: `${v}n` };
    case 'symbol': if (value) fail("Object couldn't be returned by value"); return { type: 'symbol', description: %%symbolText(v), objectId: hold(v, ctx, group) };
    case 'function': if (value) return { type: 'function', value: byValue(v) }; return { type: 'function', className: quiet(() => className(v), 'Function'), description: quiet(() => Function.prototype.toString.call(v), 'function () { [native code] }'), objectId: hold(v, ctx, group) };
  }
  if (v === null) return { type: 'object', subtype: 'null', value: null };
  if (value) return { type: 'object', ...Array.isArray(v) && { subtype: 'array' }, value: byValue(v) };
  const [subtype, name, description] = describe(v);
  return { type: 'object', ...subtype && { subtype }, className: name, description, objectId: hold(v, ctx, group), ...preview && { preview: previewOf(v, table) } };
};

// Calls in progress, as the protocol shows them.
const frameOf = (c, raw) => { const s = scriptNamed(c[2]); return { functionName: c[0] ?? '', scriptId: s?.id ?? '0', url: (raw === true ? c[2] : s?.url) ?? c[2] ?? '', lineNumber: (c[3] || 1) - 1, columnNumber: (c[4] || 1) - 1 } };
let most = 200;
const callsOf = (e, raw) => { catchUp(); const l = %%sites(e) ?? []; return l.filter((c) => c[2]).slice(0, most).map((c) => frameOf(c, raw)) };
const tasks = new Map(), running = []; let depthWanted = 0;
const withParent = (t, n = depthWanted) => { const p = running.at(-1); if (p && n > 0) t.parent = trimmed(p, n); return t };
const trimmed = (p, n) => ({ description: p.description, callFrames: p.callFrames, ...p.parent && n > 1 && { parent: trimmed(p.parent, n - 1) } });
const here = (skip = 0) => withParent({ callFrames: callsOf(null).slice(skip) });
A.taskScheduled = (name, id, again) => { if (!depthWanted) return; const t = here(); t.description = name; t.again = again; tasks.set(id, t) };
A.taskCanceled = (id) => { tasks.delete(id) };
A.taskStarted = (id) => { if (!depthWanted) return; running.push(tasks.get(id) ?? null) };
A.taskFinished = (id) => { if (!depthWanted) return; running.pop(); const t = tasks.get(id); if (t && !t.again) tasks.delete(id) };
const reactions = new WeakMap();
const promised = [
  (p, from) => {
    if (!from) return; const l = %%sites(null) ?? []; let i = 0, how; for (; i < l.length && !(l[i][2] && l[i][2] !== 'native'); i++) if (/^Promise\.(then|catch|finally)$/.test(l[i][0])) how = l[i][0];
    const t = here(how ? 0 : 1); t.description = how ?? 'await'; reactions.set(p, t);
  },
  (p) => { running.push(reactions.get(p) ?? null) }, () => { running.pop() },
];
const deepen = () => {
  let n = 0; for (const s of sessions) n = Math.max(n, s.asyncDepth); if (n === depthWanted) return; const was = depthWanted; depthWanted = n;
  if (!n) { tasks.clear(); running.length = 0 } if (!was !== !n) { A.hooksWanted(!!n); N.debugPromises = n ? promised : undefined; N.hookPromises() }
};
A.hooksWanted = (on) => { A.wantHooks = on; if (A.asyncHooks) quiet(A.asyncHooks[on ? 0 : 1]) };

const thrownDetails = (e, ctx, opts, text = 'Uncaught') => {
  const calls = callsOf(e !== null && typeof e === 'object' && %%isError(e) ? e : null), at = quiet(() => %%whereOf(e)), f = calls[0];
  const d = { exceptionId: ++A.exceptions, text, lineNumber: at ? at[1] - 1 : f?.lineNumber ?? 0, columnNumber: at ? at[2] - 1 : f?.columnNumber ?? 0 };
  if (f) { d.scriptId = f.scriptId; if (f.url) d.url = f.url; d.stackTrace = { callFrames: calls } } d.exception = wrap(e, ctx, opts); if (ctx) d.executionContextId = ctx; return d;
};
A.exceptions = 0;

// The console's messages. Without a client they are kept for the next one.
const kept = [], KEEP = 1000;
const typed = { log: 'log', debug: 'debug', info: 'info', error: 'error', warn: 'warning', dir: 'dir', dirxml: 'dirxml', table: 'table', trace: 'trace', group: 'startGroup', groupCollapsed: 'startGroupCollapsed', groupEnd: 'endGroup', clear: 'clear' };
const tell = (type, args, ctx = 1) => {
  const m = { type, args, ctx, timestamp: Date.now() + (%%clock() % 1), stackTrace: here(0) }; m.stackTrace.callFrames = m.stackTrace.callFrames.filter((f) => !f.url.startsWith('node:internal/util/inspector')); if (type === 'clear') kept.length = 0; kept.push(m); if (kept.length > KEEP) kept.shift();
  for (const s of sessions) { if (s.runtime) s.console(m); if (s.consoleOn) s.old(m) }
};
const counts = new Map(), timers = new Map(), textOf = (v) => v === undefined ? 'default' : String(v);
A.console = {
  __proto__: null, count(l) { l = textOf(l); const n = (counts.get(l) ?? 0) + 1; counts.set(l, n); tell('count', [`${l}: ${n}`]) }, countReset(l) { counts.delete(textOf(l)) },
  assert(ok, ...a) { if (!ok) { if (!a.length) a = ['console.assert']; tell('assert', a); A.asserted?.() } },
  time(l) { l = textOf(l); if (!timers.has(l)) timers.set(l, %%clock()) }, timeLog(l, ...a) { l = textOf(l); const t = timers.get(l); if (t !== undefined) tell('log', [`${l}: ${%%clock() - t} ms`, ...a]) },
  timeEnd(l) { l = textOf(l); const t = timers.get(l); if (t !== undefined) { timers.delete(l); tell('timeEnd', [`${l}: ${%%clock() - t} ms`]) } },
  profile(title) { A.profile?.(true, title) }, profileEnd(title) { A.profile?.(false, title) }, timeStamp() {}, context() { return {} },
  createTask() { const name = arguments[0]; if (typeof name !== 'string' || !name) throw new Error('First argument must be a non-empty string.'); return { run(f) { if (typeof f !== 'function') throw new Error('First argument must be a function.'); return f() } } },
};
for (const k in typed) A.console[k] = { [k](...a) { if (!a.length && ['log', 'debug', 'info', 'error', 'warn', 'dir', 'dirxml', 'table'].includes(k)) return; if (!a.length) a = [`console.${k}`]; tell(typed[k], k === 'dir' ? [a[0]] : a) } }[k];

// Stopping. `waiting` says what a nested loop runs for.
let paused = null, startReason = null, skipAll = false; const allPoints = function* () { for (const s of sessions) for (const e of s.points) yield [s, ...e] };
const stepping = { resume: 0, into: 1, over: 2, out: 3 };
const debugging = () => { for (const s of sessions) if (s.debugger) return true; return false };
const hook = (why, x, y) => {
  // Commands wait while the library starts up, which with V8 takes no time to speak of.
  if (why === 5) return N.begun ? A.tick() : undefined;
  if (why === 4) { for (const row of %%debugFiles(x, x + 1)) { const s = learn(row); s.context = [...contexts.values()].find((c) => c.realm === N.fileRealm)?.id ?? 1; for (const q of sessions) if (q.debugger) q.newScript(s) } return }
  if (skipAll || !debugging()) return;
  catchUp();
  let reason = 'other', data; const hits = new Map(), hit = (s, id) => { if (hits.has(s)) hits.get(s).push(id); else hits.set(s, [id]) };
  if (why === 1) {
    for (const [s, id, p] of [...allPoints()]) if (s.active && p.at.includes(x)) { if (p.condition) { const top = %%debugFrames()[0]; if (!top || !quiet(() => %%debugEval(top[0], p.condition), false)) continue } if (p.once) { drop(s, id); hit(s) } else if (p.command) { reason = 'debugCommand'; hit(s) } else hit(s, id) }
    if (!hits.size && !startReason && y === 0) return;
  } else if (why === 3) { reason = kindOf(y) === 'Promise' ? 'promiseRejection' : 'exception'; data = (s) => ({ ...wrap(y, 1, { group: 'backtrace' }), uncaught: true }) }
  if (why === 2 && ![...sessions].some((s) => s.debugger && s.active)) return;
  if (startReason && why !== 3) { reason = startReason; startReason = null }
  if (why === 0 && y && reason === 'other' && !A.asked) reason = 'step'; if (why === 2 && y && !A.asked && reason === 'other') { reason = 'ambiguous'; data = () => ({ reasons: [{ reason: 'step' }, { reason: 'other' }] }) } A.asked = false;
  stop(reason, data, hits);
};
const frames = (group = 'backtrace') => {
  const rows = %%debugFrames();
  return rows.map(([i, , file, pos, me, start, name]) => {
    const s = scripts.get(String(file)); if (!s) return null;
    const vars = %%debugScope(i), depths = new Set(); for (let k = 0; k < vars.length; k += 3) depths.add(vars[k]);
    const chain = [...depths].filter((d) => d > 1).sort((a, b) => b - a).map((d) => ['block', d]); chain.push([s.module && name === '' ? 'module' : 'local', 1]); if (depths.has(0)) chain.push(['closure', 0]);
    const fname = typeof me === 'function' ? quiet(() => { const d = own(me, 'name'); return typeof d?.value === 'string' ? d.value : name }, name) : name;
    const scopeChain = chain.map(([type, d]) => ({ type, object: { type: 'object', className: 'Object', description: 'Object', objectId: hold(new Scope(i, d), 1, group) }, ...type === 'local' && fname && { name: fname } }));
    scopeChain.push({ type: 'global', object: { ...wrap(globalThis, 1, { group }), description: 'global', className: 'global' } });
    return { callFrameId: `${mainContext.info.uniqueId.split('.')[0]}.1.${i}`, functionName: fname, functionLocation: s.place(start), location: s.place(pos), url: '', scopeChain, this: quiet(() => wrap(%%debugEval(i, 'this'), 1, { group }), { type: 'undefined' }), canBeRestarted: false };
  }).filter(Boolean);
};
class Scope { constructor(frame, depth) { this.frame = frame; this.depth = depth } vars() { const v = %%debugScope(this.frame), o = { __proto__: null }; for (let k = 0; k < v.length; k += 3) if (v[k] === this.depth) o[v[k + 1]] = v[k + 2]; return o } }
const stop = (reason, data, hits) => {
  const p = paused = { go: false, mode: 0, asked: null };
  const calls = frames(), parent = running.at(-1);
  for (const s of [...sessions]) if (s.debugger) s.say('Debugger.paused', { callFrames: calls, reason, ...data && { data: data(s) }, hitBreakpoints: (hits.get(s) ?? []).filter((x) => x), ...parent && depthWanted && { asyncStackTrace: trimmed(parent, depthWanted) } });
  A.nest(() => !p.go && hasClients());
  paused = null; release('backtrace');
  for (const s of [...sessions]) if (s.debugger) s.say('Debugger.resumed', {});
  if (sessions.size) %%debugStep(p.mode, true); if (p.after) p.after();
};
const release = (group) => { for (const [id, h] of held) if (h.group === group) held.delete(id) };
const go = (mode) => { if (!paused) fail('Can only perform operation while paused.'); paused.mode = mode; paused.go = true };
const drop = (s, id) => { const p = s.points.get(id); if (!p) return; s.points.delete(id); for (const at of p.at) if (![...allPoints()].some(([, , q]) => q.at.includes(at))) %%debugPoint(at, false) };
// Puts a breakpoint into a script, if it reaches so far.
const place = (p, s) => { const m = s.find(p.line, p.col); if (!m) return; %%debugArm(s.file); if (!p.at.includes(m[0])) { p.at.push(m[0]); %%debugPoint(m[0], true) } return { scriptId: s.id, lineNumber: m[1], columnNumber: m[2] } };
const matches = (p, s) => p.url !== undefined ? s.url === p.url || s.path === p.url : p.regex ? p.regex.test(s.url) : p.hash ? s.parsed.hash === p.hash : p.script === s.id;
A.pauseNext = (why, deep) => { if (debugging()) { startReason = why; %%debugStep(1, deep) } };
A.pauseOnStart = (f, self, args) => { A.pauseNext('Break on start'); return Reflect.apply(f, self, args) };

// What a client's code may call besides: made once for each client and context.
const commands = (session, c) => {
  let api = (session.apis ??= new Map()).get(c.id); if (api) return api; session.apis.set(c.id, api = {}); quiet(() => A.installer?.(api));
  for (const k of ['dir', 'dirxml', 'profile', 'profileEnd', 'clear', 'table']) api[k] = (...a) => A.console[k](...a); api.keys = Object.keys; api.values = Object.values;
  const watch = (f, kind, condition) => {
    const w = typeof f === 'function' ? %%debugWhere(f) : undefined; if (!w || !session.debugger) return; catchUp(); const s = scripts.get(String(w[0])), id = `${kind}:${w[0]}:${w[1]}`; if (!s || session.points.has(id)) return;
    const m = s.stops.find((x) => x[3] === w[1]); if (!m) return; const q = { command: true, script: null, condition, at: [m[0]] }; session.points.set(id, q); %%debugArm(s.file); %%debugPoint(m[0], true);
  }, unwatch = (f, kind) => { const w = typeof f === 'function' ? %%debugWhere(f) : undefined; if (w) drop(session, `${kind}:${w[0]}:${w[1]}`) };
  api.debug = (f) => { watch(f, 'debug') }; api.undebug = (f) => { unwatch(f, 'debug') };
  api.monitor = (f) => { watch(f, 'monitor', `console.log(${json(`function ${f?.name || '(anonymous function)'} called`)} + (typeof arguments !== "undefined" && arguments.length > 0 ? " with arguments: " + Array.prototype.join.call(arguments, ", ") : "")) && false`) }; api.unmonitor = (f) => { unwatch(f, 'monitor') };
  api.inspect = (o) => { session.say('Runtime.inspectRequested', { object: wrap(o, c.id), hints: {}, executionContextId: c.id }); return o }; api.copy = (o) => { session.say('Runtime.inspectRequested', { object: wrap(o, c.id), hints: { copyToClipboard: true }, executionContextId: c.id }) };
  api.queryObjects = (o) => { session.say('Runtime.inspectRequested', { object: wrap(o, c.id), hints: { queryObjects: true }, executionContextId: c.id }) };
  return api;
};
// Runs code for a client.
const evaluate = (session, c, p, run) => {
  const opts = { group: p.objectGroup, value: p.returnByValue, preview: p.generatePreview }, g = globalOf(c), added = [];
  if (p.includeCommandLineAPI) {
    const api = commands(session, c); if (A.lastResult !== undefined) api.$_ = A.lastResult;
    for (const k of Object.keys(api)) if (!(k in g)) { Object.defineProperty(g, k, { value: api[k], configurable: true, writable: true, enumerable: false }); added.push(k) }
  }
  let v, thrown, bad = false;
  const body = p.throwOnSideEffect ? () => pure(() => p.timeout !== undefined ? limited(run, p.timeout) : run()) : p.timeout !== undefined ? () => limited(run, p.timeout) : run; try { v = body() } catch (e) { if (%%exiting()) throw e; if (e?.failure) throw e; bad = true; thrown = e } finally { for (const k of added) delete g[k] }
  if (bad) return { result: wrap(thrown, c.id, { ...opts, value: false }), exceptionDetails: thrownDetails(thrown, c.id, { ...opts, value: false }) };
  if (p.objectGroup === 'console') A.lastResult = v;
  if (p.awaitPromise && kindOf(v) === 'Promise') return later((yes) => settle(v, c, opts, yes));
  return { result: wrap(v, c.id, opts) };
};
const limited = (f, ms) => { %%deadline(Math.max(ms, 1)); try { return f() } catch (e) { if (%%expired()) { %%deadline(-1); fail('Execution was terminated') } throw e } finally { %%deadline(-1) } };
const settle = (v, c, opts, yes) => { Promise.prototype.then.call(v, (r) => yes({ result: wrap(r, c.id, opts) }), (e) => yes({ result: wrap(e, c.id, { ...opts, value: false }), exceptionDetails: thrownDetails(e, c.id, { ...opts, value: false }, 'Uncaught (in promise)') })) };
class Later { constructor(f) { this.f = f } } const later = (f) => new Later(f);
const pure = (f) => { let hit = false, v; %%pure(true); try { v = f() } catch (e) { hit = %%pure(false); if (!hit) throw e } finally { if (!hit) %%pure(false) } if (hit) { %%deadline(-1); throw new EvalError('Possible side-effect in debug-evaluate') } return v };
const runText = (c, text, name = '') => { const f = inContext(c, %%compile, text, name, undefined, 0, 0, false); return inContext(c, f) };
const argOf = (a) => 'objectId' in a ? heldAt(a.objectId).v : 'unserializableValue' in a ? a.unserializableValue.endsWith('n') ? BigInt(a.unserializableValue.slice(0, -1)) : a.unserializableValue === '-0' ? -0 : Number(a.unserializableValue) : a.value;

const DOMAINS = ['Runtime', 'Debugger', 'Profiler', 'HeapProfiler', 'Schema', 'Console'];
const need = (p, ...names) => { for (const [k, t] of names) { if (p?.[k] === undefined) fail('Invalid parameters', -32602, `Failed to deserialize params.${k} - BINDINGS: mandatory field missing at position ${Math.max(1, json(p ?? {}).length)}`); if (t && typeof p[k] !== t) fail('Invalid parameters', -32602, `Failed to deserialize params.${k} - BINDINGS: ${t === 'number' ? 'int32' : t} value expected`) } };
const mustDebug = (s) => { if (!s.debugger) fail('Debugger agent is not enabled') };
const methods = {
  __proto__: null,
  'Schema.getDomains': () => ({ domains: DOMAINS.map((name) => ({ name, version: '1.3' })) }),
  'Runtime.enable'(p, s) { if (s.runtime) return {}; s.runtime = true; A.watchContexts?.(); for (const c of contexts.values()) s.say('Runtime.executionContextCreated', { context: c.info }); for (const m of kept.slice()) s.console(m); return {} },
  'Runtime.disable'(p, s) { s.runtime = false; return {} },
  'Runtime.runIfWaitingForDebugger'(p, s) { A.waiting = false; for (const x of sessions) x.waits = false; return {} },
  'Runtime.evaluate'(p, s) { need(p, ['expression', 'string']); const c = p.uniqueContextId ? [...contexts.values()].find((c) => c.info.uniqueId === p.uniqueContextId) ?? fail('uniqueContextId not found') : contextOf(p.contextId); return evaluate(s, c, p, () => runText(c, p.expression)) },
  'Runtime.callFunctionOn'(p, s) {
    need(p, ['functionDeclaration', 'string']); if (p.objectId === undefined && p.executionContextId === undefined && p.uniqueContextId === undefined) fail('Either objectId or executionContextId or uniqueContextId must be specified');
    const h = p.objectId !== undefined ? heldAt(p.objectId) : null, c = contextOf(h ? h.ctx : p.executionContextId), args = (p.arguments ?? []).map(argOf), self = h ? h.v instanceof Scope ? h.v.vars() : h.v : undefined;
    return evaluate(s, c, { ...p, objectGroup: p.objectGroup ?? h?.group }, () => { const f = runText(c, `(${p.functionDeclaration})`); if (typeof f !== 'function') fail('Given expression does not evaluate to a function'); return Reflect.apply(f, h ? self : globalOf(c), args) });
  },
  'Runtime.getProperties'(p) {
    need(p, ['objectId', 'string']); const h = heldAt(p.objectId), opts = { group: h.group, preview: p.generatePreview }, out = [], inner = [], seen = new Set(); let v = h.v; const isScope = v instanceof Scope; if (isScope) v = v.vars(); else if (typeof v === 'symbol') v = Object(v);
    for (let o = v; o !== null; o = Object.getPrototypeOf(o)) {
      for (const k of quiet(() => Reflect.ownKeys(o), [])) {
        if (seen.has(k)) continue; seen.add(k); const d = quiet(() => own(o, k)); if (!d || p.accessorPropertiesOnly && 'value' in d) continue; if (p.nonIndexedPropertiesOnly && typeof k === 'string' && /^\d+$/.test(k)) continue;
        const e = { name: typeof k === 'symbol' ? %%symbolText(k) : k }; if ('value' in d) { e.value = wrap(d.value, h.ctx, opts); e.writable = d.writable } else { e.get = wrap(d.get, h.ctx, opts); e.set = wrap(d.set, h.ctx, opts) }
        e.configurable = d.configurable; e.enumerable = d.enumerable; if (o === v) e.isOwn = true; else e.isOwn = false; if (typeof k === 'symbol') e.symbol = wrap(k, h.ctx, opts); out.push(e);
      }
      if (p.ownProperties || kindOf(v) === 'Proxy') break;
    }
    if (isScope || p.accessorPropertiesOnly) return { result: out };
    const add = (name, x) => inner.push({ name, value: wrap(x, h.ctx, opts) }), k = kindOf(v);
    if (k === 'Promise') { const [st, r] = %%promiseState(v); add('[[PromiseState]]', ['pending', 'fulfilled', 'rejected'][st]); add('[[PromiseResult]]', r) }
    if (k === 'Proxy') { const [t, hd] = %%proxyParts(v); add('[[Handler]]', hd); add('[[Target]]', t); add('[[IsRevoked]]', hd === null) } else if (kindOf(v) !== 'Proxy') inner.unshift({ name: '[[Prototype]]', value: wrap(Object.getPrototypeOf(v), h.ctx, opts) });
    const l = entriesOf(v); if (l) add('[[Entries]]', l.map((e) => e.length > 1 ? { key: e[0], value: e[1] } : { value: e[0] }));
    return { result: out, internalProperties: inner };
  },
  'Runtime.releaseObject'(p) { need(p, ['objectId', 'string']); held.delete(p.objectId); return {} }, 'Runtime.releaseObjectGroup'(p) { need(p, ['objectGroup', 'string']); release(p.objectGroup); return {} },
  'Runtime.awaitPromise'(p) { need(p, ['promiseObjectId', 'string']); const h = heldAt(p.promiseObjectId); if (kindOf(h.v) !== 'Promise') fail('Could not find promise with given id'); return later((yes) => settle(h.v, contextOf(h.ctx), { group: h.group, value: p.returnByValue, preview: p.generatePreview }, yes)) },
  'Runtime.compileScript'(p, s) { need(p, ['expression', 'string'], ['sourceURL', 'string'], ['persistScript', 'boolean']); const c = contextOf(p.executionContextId); let f; try { f = inContext(c, %%compile, p.expression, p.sourceURL, undefined, 0, 0, false) } catch (e) { return { exceptionDetails: thrownDetails(e, c.id, {}) } } if (!p.persistScript) return {}; catchUp(); const id = [...scripts.keys()].at(-1); (A.compiled ??= new Map()).set(id, [c, f]); return { scriptId: id } },
  'Runtime.runScript'(p, s) { need(p, ['scriptId', 'string']); const x = A.compiled?.get(p.scriptId) ?? fail('No script with given id'); return evaluate(s, x[0], p, () => inContext(x[0], x[1])) },
  'Runtime.discardConsoleEntries'() { kept.length = 0; return {} }, 'Runtime.getIsolateId': () => ({ id: mainContext.info.uniqueId.replace(/[-.]/g, '') }), 'Runtime.getHeapUsage'() { const m = N.process.memoryUsage(); return { usedSize: m.heapUsed, totalSize: m.heapTotal, embedderHeapUsedSize: 0, backingStorageSize: m.arrayBuffers } },
  'Runtime.globalLexicalScopeNames': (p) => ({ names: quiet(() => inContext(contextOf(p?.executionContextId), %%lexNames), []) }), 'Runtime.setAsyncCallStackDepth'(p, s) { need(p, ['maxDepth', 'number']); s.asyncDepth = p.maxDepth; deepen(); return {} }, 'Runtime.setMaxCallStackSizeToCapture'(p) { most = p.size; return {} },
  'Runtime.setCustomObjectFormatterEnabled': () => ({}), 'Runtime.terminateExecution'() { A.terminate = true; return {} },
  'Runtime.addBinding'(p, s) { need(p, ['name', 'string']); const { name } = p; for (const c of p.executionContextId !== undefined ? [contextOf(p.executionContextId)] : contexts.values()) Object.defineProperty(globalOf(c), name, { value: { [name](x) { if (arguments.length !== 1 || typeof x !== 'string') throw new TypeError('Invalid arguments: should be exactly one string.'); for (const q of sessions) if (q.bindings.has(name)) q.say('Runtime.bindingCalled', { name, payload: x, executionContextId: c.id }) } }[name], configurable: true, writable: true, enumerable: true }); s.bindings.add(name); return {} }, 'Runtime.removeBinding'(p, s) { need(p, ['name', 'string']); s.bindings.delete(p.name); return {} },
  'Runtime.queryObjects'(p) { need(p, ['prototypeObjectId', 'string']); const { v } = heldAt(p.prototypeObjectId); return { objects: wrap(quiet(() => %%heapOf(v), []), 1, { group: p.objectGroup }) } },
  'Runtime.getExceptionDetails'(p) { need(p, ['errorObjectId', 'string']); const h = heldAt(p.errorObjectId); if (!%%isError(h.v)) fail('errorObjectId is not a JS error object'); return { exceptionDetails: thrownDetails(h.v, h.ctx, { group: h.group }) } },
  'Console.enable'(p, s) { s.consoleOn = true; for (const m of kept) s.old(m); return {} }, 'Console.disable'(p, s) { s.consoleOn = false; return {} }, 'Console.clearMessages': () => ({}),

  'Debugger.enable'(p, s) { if (!s.debugger) { s.debugger = true; %%debugHook(hook); s.say = s.say; catchUp(); for (const x of scripts.values()) s.newScript(x) } return { debuggerId: mainContext.info.uniqueId } },
  'Debugger.disable'(p, s) { s.quit(); return {} },
  'Debugger.setBreakpointByUrl'(p, s) {
    need(p, ['lineNumber', 'number']); if ([p.url, p.urlRegex, p.scriptHash].filter((x) => x !== undefined).length !== 1) fail('Either url or urlRegex or scriptHash must be specified.'); if (p.columnNumber < 0) fail('Invalid column number'); mustDebug(s);
    const id = `${p.url !== undefined ? 1 : p.urlRegex !== undefined ? 2 : 3}:${p.lineNumber}:${p.columnNumber ?? 0}:${p.url ?? p.urlRegex ?? p.scriptHash}`; if (s.points.has(id)) fail('Breakpoint at specified location already exists.');
    const q = { line: p.lineNumber, col: p.columnNumber ?? 0, url: p.url, regex: p.urlRegex !== undefined ? new RegExp(p.urlRegex) : undefined, hash: p.scriptHash, condition: p.condition, at: [] }; s.points.set(id, q); catchUp();
    const locations = []; for (const x of scripts.values()) if (matches(q, x)) { const l = place(q, x); if (l) locations.push(l) } return { breakpointId: id, locations };
  },
  'Debugger.setBreakpoint'(p, s) { need(p, ['location', 'object']); mustDebug(s); const l = p.location, x = scripts.get(l.scriptId) ?? fail('Could not resolve breakpoint'), id = `4:${l.lineNumber}:${l.columnNumber ?? 0}:${l.scriptId}`; if (s.points.has(id)) fail('Breakpoint at specified location already exists.'); const q = { line: l.lineNumber, col: l.columnNumber ?? 0, script: x.id, condition: p.condition, at: [] }, actualLocation = place(q, x) ?? fail('Could not resolve breakpoint'); s.points.set(id, q); return { breakpointId: id, actualLocation } },
  'Debugger.setInstrumentationBreakpoint'(p, s) { return { breakpointId: `5:${p.instrumentation}` } },
  'Debugger.removeBreakpoint'(p, s) { need(p, ['breakpointId', 'string']); mustDebug(s); drop(s, p.breakpointId); return {} },
  'Debugger.setBreakpointsActive'(p, s) { need(p, ['active', 'boolean']); mustDebug(s); s.active = p.active; return {} }, 'Debugger.setSkipAllPauses'(p) { need(p, ['skip', 'boolean']); skipAll = p.skip; return {} },
  'Debugger.getPossibleBreakpoints'(p) { need(p, ['start', 'object']); const x = scripts.get(p.start.scriptId) ?? fail('Script not found'), a = p.start, b = p.end; return { locations: x.stops.filter((m) => (m[1] > a.lineNumber || m[1] === a.lineNumber && m[2] >= (a.columnNumber ?? 0)) && (!b || m[1] < b.lineNumber || m[1] === b.lineNumber && m[2] < (b.columnNumber ?? 0))).map((m) => ({ scriptId: x.id, lineNumber: m[1], columnNumber: m[2] })) } },
  'Debugger.continueToLocation'(p, s) { need(p, ['location', 'object']); if (!paused) fail('Can only perform operation while paused.'); const x = scripts.get(p.location.scriptId) ?? fail('Cannot continue to specified location'), q = { line: p.location.lineNumber, col: p.location.columnNumber ?? 0, script: x.id, once: true, at: [] }; place(q, x) ?? fail('Cannot continue to specified location'); s.points.set('continue', q); go(0); return {} },
  'Debugger.resume'(p, s) { go(0); return {} }, 'Debugger.stepOver'(p, s) { go(2); return {} }, 'Debugger.stepInto'(p, s) { go(1); return {} }, 'Debugger.stepOut'(p, s) { go(3); return {} },
  'Debugger.pause'(p, s) { mustDebug(s); if (!paused) { A.asked = true; %%debugStep(1) } return {} },
  'Debugger.setPauseOnExceptions'(p, s) { need(p, ['state', 'string']); mustDebug(s); if (!['none', 'caught', 'uncaught', 'all'].includes(p.state)) fail(`Unknown pause on exceptions mode: ${p.state}`); s.errors = p.state === 'all' || p.state === 'caught' ? 2 : p.state === 'uncaught' ? 1 : 0; %%debugErrors(Math.max(...[...sessions].map((x) => x.errors))); return {} },
  'Debugger.setAsyncCallStackDepth'(p, s) { need(p, ['maxDepth', 'number']); mustDebug(s); s.asyncDepth = p.maxDepth; deepen(); return {} }, 'Debugger.setBlackboxPatterns': () => ({}), 'Debugger.setBlackboxedRanges': () => ({}), 'Debugger.setBlackboxExecutionContexts': () => ({}), 'Debugger.setVariableValue'(p) { need(p, ['variableName', 'string'], ['newValue', 'object'], ['callFrameId', 'string']); if (!paused) fail('Can only perform operation while paused.'); %%debugEval(+p.callFrameId.split('.')[2], `(x) => { ${p.variableName} = x }`)(argOf(p.newValue)); return {} },
  'Debugger.getScriptSource'(p) { need(p, ['scriptId', 'string']); catchUp(); const s = scripts.get(p.scriptId) ?? fail(`No script for id: ${p.scriptId}`); return { scriptSource: s.source } }, 'Debugger.setScriptSource'(p) { need(p, ['scriptId', 'string'], ['scriptSource', 'string']); const s = scripts.get(p.scriptId) ?? fail('No script with given id found'); return { status: s.source === p.scriptSource ? 'Ok' : 'BlockedByActiveFunction' } },
  'Debugger.searchInContent'(p) { need(p, ['scriptId', 'string'], ['query', 'string']); const s = scripts.get(p.scriptId) ?? fail(`No script for id: ${p.scriptId}`), re = p.isRegex ? new RegExp(p.query, p.caseSensitive ? '' : 'i') : null; return { result: s.source.split('\n').map((lineContent, lineNumber) => ({ lineNumber, lineContent })).filter(({ lineContent: l }) => re ? re.test(l) : p.caseSensitive ? l.includes(p.query) : l.toLowerCase().includes(p.query.toLowerCase())) } },
  'Debugger.evaluateOnCallFrame'(p, s) { need(p, ['callFrameId', 'string'], ['expression', 'string']); if (!paused) fail('Can only perform operation while paused.'); const i = +p.callFrameId.split('.')[2]; if (!Number.isInteger(i)) fail('Invalid call frame id'); return evaluate(s, mainContext, p, () => { try { return %%debugEval(i, p.expression) } catch (e) { const m = %%isError(e) && /^Cannot access '(.+)' before initialization$/.exec(quiet(() => e.message, '')); if (!m) throw e; throw new ReferenceError(`${m[1]} is not defined`) } }) },
  'Debugger.getStackTrace': () => fail('Stack trace with given id is not found'), 'Debugger.restartFrame': () => fail('Restarting frame failed'),

  'NodeRuntime.enable'(p, s) { s.nodeRuntime = true; if (s.waits) s.say('NodeRuntime.waitingForDebugger', {}); return {} }, 'NodeRuntime.disable'(p, s) { s.nodeRuntime = false; return {} }, 'NodeRuntime.notifyWhenWaitingForDisconnect'(p, s) { need(p, ['enabled', 'boolean']); s.tellEnd = p.enabled; return {} },
};
A.methods = methods; Object.assign(A, { fail, need, later, wrap, sessions, scripts, catchUp, callsOf, here, contexts, quiet, scriptNamed });

class Session {
  runtime = false; debugger = false; consoleOn = false; asyncDepth = 0; errors = 0; bindings = new Set(); points = new Map(); active = true; waits = false; off = false;
  constructor(send, holds) { this.send = send; this.holds = holds; this.waits = A.waiting; sessions.add(this) }
  say(method, params) { if (!this.off) this.send(json({ method, params })) }
  console(m) { this.say('Runtime.consoleAPICalled', { type: m.type, args: m.args.map((a, i) => wrap(a, m.ctx, { group: 'console', preview: true, table: m.type === 'table' })), executionContextId: m.ctx, timestamp: m.timestamp, stackTrace: m.stackTrace }) }
  old(m) { const f = m.stackTrace.callFrames[0]; this.say('Console.messageAdded', { message: { source: 'console-api', level: { warning: 'warning', error: 'error', assert: 'error', debug: 'debug', info: 'info' }[m.type] ?? 'log', text: m.args.map((a) => quiet(() => String(a), '')).join(' '), url: f?.url ?? '', line: (f?.lineNumber ?? 0) + 1, column: (f?.columnNumber ?? 0) + 1 } }) }
  newScript(s) { this.say('Debugger.scriptParsed', s.parsed); for (const [id, p] of this.points) if (matches(p, s)) { const location = place(p, s); if (location) this.say('Debugger.breakpointResolved', { breakpointId: id, location }) } }
  quit() { if (!this.debugger) return; this.debugger = false; this.errors = 0; this.asyncDepth = 0; deepen(); for (const id of [...this.points.keys()]) drop(this, id); this.active = true; if (!debugging()) { skipAll = false; startReason = null; if (paused) paused.go = true; %%debugErrors(0); %%debugStep(0); if (!A.polling) %%debugHook(undefined) } }
  dispatch(text) {
    let m; try { m = reading(text) } catch { return this.send(json({ error: { code: -32700, message: 'JSON: unprocessed input remains at position 0' } })) }
    const { id, method, params } = m, answer = (r) => { if (!this.off) this.send(json({ id, ...r, ...m.sessionId !== undefined && { sessionId: m.sessionId } })) };
    if (typeof id !== 'number') return this.send(json({ error: { code: -32600, message: "Message must have integer 'id' property" } })); if (typeof method !== 'string') return answer({ error: { code: -32600, message: "Message must have string 'method' property" } });
    const there = m.sessionId !== undefined && this.targetLines?.get(m.sessionId); if (there) return there.line.dispatch(text);
    const f = methods[method]; if (!f) return answer({ error: { code: -32601, message: `'${method}' wasn't found` } });
    let r; try { r = f(params ?? undefined, this, m) } catch (e) { if (%%exiting()) throw e; if (e?.failure) return answer({ error: e.failure }); return answer({ error: { code: -32000, message: `Internal error: ${e?.stack ?? e}` } }) }
    if (r instanceof Later) r.f((result) => answer({ result })); else answer({ result: r ?? {} });
    r?.[A.then]?.();
  }
  end() { if (this.off) return; this.quit(); this.asyncDepth = 0; deepen(); this.off = true; sessions.delete(this); this.onend?.(); for (const f of A.ends) f(this); if (paused && !hasClients()) paused.go = true; if (A.ending && this.tellEnd) A.destroyed() }
}
A.then = Symbol('then'); A.ends = [];
A.Session = Session;
const hasClients = A.hasClients = () => { for (const s of sessions) if (s.holds) return true; return false };

// The server.
let ep = 0, listening = [], uid = '', stopped = false, address; const links = new Set(), found = new Uint8Array(12 * 64), fv = new DataView(found.buffer);
const uuid = () => { const b = new Uint8Array(16); C('getrandom')(b, 16, 0); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128; const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join(''); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}` };
const change = (op, fd, events) => { const e = N.view(16); e.dv.setUint32(0, events, true); e.dv.setInt32(4, fd, true); return sys('epoll_ctl')(ep, op, fd, e) };
const pump = A.pump = (wait) => {
  if (!ep) { if (wait) C('usleep')(wait * 1000); return }
  const n = C('epoll_wait')(ep, found, 64, wait), l = []; for (let i = 0; i < n; i++) l.push([fv.getUint32(i * 12, true), fv.getInt32(i * 12 + 4, true)]);
  for (const [what, fd] of l) { const s = listening.find((x) => x.fd === fd); if (s) accept(s); else { const k = [...links].find((x) => x.fd === fd); if (k) k.ready(what) } }
};
// Keeps answering clients while the program stands still.
let depth = 0;
A.nest = (more) => { depth++; try { while (more()) { pump(A.boxes?.() ? 2 : 50); A.takeBoxes?.() } } finally { depth-- } };
let ticking = false;
A.tick = () => { if (ticking) return; ticking = true; try { A.onTick?.(); if (A.polling) pump(0); A.takeBoxes?.() } finally { ticking = false } if (A.terminate) { A.terminate = false; throw new Error('Execution was terminated') } };
const accept = (s) => { for (;;) { const fd = sys('accept4')(s.fd, null, null, 0x80800); if (fd < 0) return; new Link(fd, s) } };
const HOST = /^(?:\d{1,3}(?:\.\d{1,3}){3}|\[?[0-9a-fA-F:.]*:[0-9a-fA-F:.]*\]?|localhost|localhost6)$/i;
const NO = 'HTTP/1.0 400 Bad Request\r\nContent-Type: text/html; charset=UTF-8\r\n\r\nWebSockets request was expected\r\n';
class Link {
  constructor(fd, server) { this.fd = fd; this.server = server; this.got = new Uint8Array(0); this.out = []; this.ws = false; this.session = null; links.add(this); change(1, fd, 1); C('setsockopt')(fd, 6, 1, new Uint8Array([1, 0, 0, 0]), 4) }
  ready(what) {
    if (what & 4) this.flush(); if (!(what & (1 | 8 | 16))) return;
    const b = new Uint8Array(65536); let end = false;
    for (;;) { const n = sys('read')(this.fd, b, b.length); if (n > 0) { const g = new Uint8Array(this.got.length + n); g.set(this.got); g.set(b.subarray(0, n), this.got.length); this.got = g; continue } if (n === 0 || n !== -11) end = true; break }
    if (this.ws) this.framesIn(); else this.request(); if (end && this.fd >= 0) this.close();
  }
  write(data) { if (this.fd < 0) return; this.out.push(typeof data === 'string' ? N.bytes(data) : data); this.flush() }
  flush() { while (this.out.length && this.fd >= 0) { const b = this.out[0], n = sys('send')(this.fd, b, b.length, 0x4000); if (n === -11) { change(3, this.fd, 5); return } if (n < 0) return this.close(); if (n < b.length) this.out[0] = b.subarray(n); else this.out.shift() } if (this.fd >= 0) { change(3, this.fd, 1); if (this.last) this.close() } }
  close() {
    if (this.fd < 0) return; const fd = this.fd; this.fd = -1; change(2, fd, 0); sys('close')(fd); links.delete(this);
    if (this.session) { const s = this.session; this.session = null; s.end(); if (![...links].some((l) => l.session) && listening.length && !stopped) say('ending') }
  }
  refuse() { this.last = true; this.write(NO) }
  answer(body, code = 200) { this.write(`HTTP/1.0 ${code} OK\r\nContent-Type: application/json; charset=UTF-8\r\nCache-Control: no-cache\r\nContent-Length: ${N.bytes(body).length}\r\n\r\n`); this.last = true; this.write(body) }
  request() {
    const text = N.text(this.got, 0, this.got.length, 1), end = text.indexOf('\r\n\r\n'); if (end < 0) { if (this.got.length > 65536 || this.got.length && !/^[A-Z]/.test(text)) this.refuse(); return }
    this.got = this.got.slice(N.bytes(text.slice(0, end + 4)).length); const [first, ...rest] = text.slice(0, end).split('\r\n'), [verb, path] = first.split(' '), h = {}; for (const l of rest) { const i = l.indexOf(':'); if (i > 0) h[l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim() }
    const host = (h.host ?? '').replace(/:\d*$/, ''); if (verb !== 'GET' || host && !HOST.test(host)) return this.refuse();
    if (/^websocket$/i.test(h.upgrade ?? '') ) {
      if (path.slice(1) !== uid || !h['sec-websocket-key'] || stopped) return this.refuse();
      const key = N.bytes(h['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'), d = new Uint8Array(20); N.C('SHA1', 'libcrypto.so.3')(key, key.length, d);
      this.ws = true; this.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${btoa(String.fromCharCode(...d))}\r\n\r\n`); warn('Debugger attached.');
      this.session = new Session((m) => this.frame(m), true); this.framesIn(); return;
    }
    const at = path.toLowerCase().replace(/\/$/, ''); if (!A.publish.http) return this.answer('', 404);
    const row = (o) => `{\n${Object.keys(o).sort().map((k) => `  "${k}": "${o[k]}"`).join(',\n')}\n} `;
    if (at === '/json' || at === '/json/list') {
      const full = h.host || `${hostText(address)}:${this.server.port}`, ws = `${full}/${uid}`, url = N.rest[0] && N.rest[0] !== '-' ? urlOf(N.realMain?.() ?? (N.rest[0].startsWith('/') ? N.rest[0] : %%cwd() + '/' + N.rest[0].replace(/^\.\//, ''))) : 'file://', clean = (s) => s.replace(/["\\]/g, '_');
      return this.answer(`[ ${row({ description: 'node.js instance', faviconUrl: 'https://nodejs.org/static/images/favicons/favicon.ico', id: uid, title: clean(N.rest[0] || label()), type: 'node', url: clean(url), devtoolsFrontendUrl: `devtools://devtools/bundled/js_app.html?experiments=true&v8only=true&ws=${ws}`, devtoolsFrontendUrlCompat: `devtools://devtools/bundled/inspector.html?experiments=true&v8only=true&ws=${ws}`, webSocketDebuggerUrl: `ws://${ws}` })}]\n\n`);
    }
    if (at === '/json/version') return this.answer(row({ Browser: 'node.js/' + N.process.version, 'Protocol-Version': '1.1' }));
    if (at === '/json/protocol') return this.answer(A.protocol());
    this.refuse();
  }
  frame(text) { const b = N.bytes(text), n = b.length, h = n < 126 ? [0x81, n] : n < 65536 ? [0x81, 126, n >> 8, n & 255] : [0x81, 127, 0, 0, 0, 0, n >>> 24, n >> 16 & 255, n >> 8 & 255, n & 255], f = new Uint8Array(h.length + n); f.set(h); f.set(b, h.length); this.write(f) }
  framesIn() {
    while (this.fd >= 0) {
      const b = this.got; if (b.length < 2) return; let n = b[1] & 127, at = 2; if (n === 126) { if (b.length < 4) return; n = b[2] << 8 | b[3]; at = 4 } else if (n === 127) { if (b.length < 10) return; n = (b[6] << 24 | b[7] << 16 | b[8] << 8 | b[9]) >>> 0; at = 10 }
      const masked = b[1] & 128, whole = at + (masked ? 4 : 0) + n; if (b.length < whole) return; const d = b.slice(whole - n, whole); if (masked) for (let i = 0; i < n; i++) d[i] ^= b[at + (i & 3)]; this.got = b.slice(whole);
      const op = b[0] & 15; if (op === 8) { this.last = true; return this.write(new Uint8Array([0x88, 0])) } if (op > 2 || !masked) return this.close();
      this.part = this.part ? (() => { const j = new Uint8Array(this.part.length + n); j.set(this.part); j.set(d, this.part.length); return j })() : d; if (!(b[0] & 128)) continue; const text = N.text(this.part, 0, this.part.length, 1); this.part = null; const s = this.session; if (s) A.run(() => s.dispatch(text));
    }
  }
}
const hostText = (h) => h.includes(':') ? `[${h}]` : h, say = (verb) => { if (!A.publish.stderr) return; for (const s of listening) warn(`Debugger ${verb} on ws://${hostText(address)}:${s.port}/${uid}`); warn('For help, see: https://nodejs.org/learn/getting-started/debugging') };
A.publish = (() => { const l = String(N.option('--inspect-publish-uid') || 'stderr,http').split(','); return { stderr: l.includes('stderr'), http: l.includes('http') } })();
A.listening = () => listening.length > 0;
A.url = () => listening.length ? `ws://${hostText(address)}:${listening[0].port}/${uid}` : undefined;
A.start = (host, port) => {
  if (listening.length) return true; address = host || '127.0.0.1'; if (!ep) { ep = sys('epoll_create1')(0x80000); N.watch({ fd: ep, events: 1, call: () => pump(0) }) }
  const six = address.includes(':'), any = address === 'localhost' ? '127.0.0.1' : address, sa = N.view(28); let r;
  if (six) { sa.dv.setUint16(0, 10, true); sa.dv.setUint16(2, port); r = C('inet_pton')(10, any, N.addr(sa) + 8) === 1 ? 0 : -1 } else { sa.dv.setUint16(0, 2, true); sa.dv.setUint16(2, port); r = C('inet_pton')(2, any, N.addr(sa) + 4) === 1 ? 0 : -1; if (r) { const ip = N.lookupNow?.(any); if (ip) r = C('inet_pton')(2, ip, N.addr(sa) + 4) === 1 ? 0 : -1 } }
  if (r) { warn(`Unable to resolve "${address}": unknown node or service`); return false }
  const fd = sys('socket')(six ? 10 : 2, 0x80801, 0); C('setsockopt')(fd, 1, 2, new Uint8Array([1, 0, 0, 0]), 4); r = sys('bind')(fd, sa, six ? 28 : 16); if (r >= 0) r = sys('listen')(fd, 511);
  if (r < 0) { sys('close')(fd); warn(`Starting inspector on ${address}:${port} failed: ${N.errors.get(r)?.[1] ?? r}`); return false }
  const len = new Uint8Array([28, 0, 0, 0]); C('getsockname')(fd, sa, len); uid = uuid(); stopped = false; listening = [{ fd, port: sa.dv.getUint16(2) }]; change(1, fd, 1); poll(true); say('listening'); N.actualPort = listening[0].port; N.debugPort?.(listening[0].port);
  if (N.booted) N.callback(N.process, 'emit', 'internalMessage', { __proto__: null, cmd: 'NODE_DEBUG_ENABLED' }); return true;
};
A.sync = () => { const want = listening.length > 0 || links.size > 0 || [...N.links ?? []].some((l) => l.out.size || l.served.size); if (want !== !!A.polling) poll(want) };
A.takeBoxes = () => { for (const l of N.links ?? []) N.takeNow(l.box) }; A.boxes = () => N.links?.size > 0;
// What is heard in the middle of something else may leave promises to go on with, and that something may be the loop itself: it looks before it sleeps.
A.run = (f) => N.guard(() => { if (paused || depth || ticking) { N.owed = true; f() } else N.inside(0, 0, {}, f) });
A.toMain = (hear) => N.line.connect(hear);
const poll = (on) => { A.polling = on; if (on) { %%debugHook(hook); %%debugTick(true) } else { %%debugTick(!!A.onTick); if (!debugging()) %%debugHook(A.onTick ? hook : undefined) } };
A.sampling = (f) => { A.onTick = f; if (f) { %%debugHook(hook); %%debugTick(true) } else if (!A.polling) { %%debugTick(false); if (!debugging()) %%debugHook(undefined) } };
const deafen = () => { for (const s of listening) { change(2, s.fd, 0); sys('close')(s.fd) } listening = [] };
A.stop = () => { if (!listening.length && !links.size) return; for (const l of [...links]) l.close(); stopped = true; deafen(); A.sync() };
A.wait = () => { A.waiting = true; for (const s of sessions) { s.waits = true; if (s.nodeRuntime) s.say('NodeRuntime.waitingForDebugger', {}) } A.nest(() => A.waiting) };
A.active = () => listening.length > 0 || sessions.size > 0;
A.destroyed = () => { for (const s of sessions) if (s.runtime) s.say('Runtime.executionContextDestroyed', { executionContextId: 1, executionContextUniqueId: mainContext.info.uniqueId }) };
// The program is over; whoever still looks may go on until they leave.
let over = false;
A.finish = () => {
  if (over || !A.active()) return; over = true; A.ending = true; const clients = hasClients(); if (clients && !N.worker) warn('Waiting for the debugger to disconnect...');
  let told = false; for (const s of [...sessions]) if (s.tellEnd) { told = true; s.say('NodeRuntime.waitingForDisconnect', {}) } if (!told) A.destroyed();
  if (listening.length || links.size) { stopped = true; deafen(); A.nest(hasClients) } else if (N.worker && told) { A.nest(() => [...sessions].some((s) => s.tellEnd)); A.destroyed() }
};
N.atExit = ((was) => () => { was?.(); A.finish() })(N.atExit);
A.uncaught = (e) => { if (!listening.length && !links.size) return; const d = thrownDetails(e, 1, {}); d.text = 'Uncaught'; d.exceptionId = ++A.exceptions; for (const s of sessions) if (s.runtime) s.say('Runtime.exceptionThrown', { timestamp: Date.now(), exceptionDetails: d }); A.finish() };
A.protocol = () => N.file('protocol.json');
N.need('debug2');
