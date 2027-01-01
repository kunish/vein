// What bindings share: memory, system errors, asynchronous resources.
%%setHidden('regexProto', Object.create(Object.prototype, Object.getOwnPropertyDescriptors(RegExp.prototype)));
const { C, spec } = N;

// Memory the C side writes to.
const memcpy = C('memcpy');
N.scratch = new Uint8Array(65536);
N.sdv = new DataView(N.scratch.buffer);
N.view = (n) => { const b = new Uint8Array(n); b.dv = new DataView(b.buffer); return b };
N.peek = (at, n) => { const b = new Uint8Array(n); if (n && at) memcpy(b, at, n); return b };
const strlen = C('strlen');
N.cstr = (at) => at ? %%bufText(N.peek(at, strlen(at)), 0, undefined, 1) : null;
N.latin = (at) => at ? %%bufText(N.peek(at, strlen(at)), 0, undefined, 4) : null;
N.text = (b, from, to, enc = 1) => %%bufText(b, from, to, enc);
// A view of any kind as plain bytes over the same memory.
N.bytes = (v) => {
  if (typeof v === 'string') return new Uint8Array(%%bufBytes(v, 1));
  if (v instanceof Uint8Array && Object.getPrototypeOf(v) === Uint8Array.prototype) return v;
  if (ArrayBuffer.isView(v)) return new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
  return %%bufferMode(v) === 2 ? new Uint8Array(0) : new Uint8Array(v);
};
// A path as C wants it: text goes as it is, bytes get their zero.
N.path = (p) => { if (typeof p === 'string') return p; const b = N.bytes(p), z = new Uint8Array(b.length + 1); z.set(b); return z };
N.enc = { ascii: 0, utf8: 1, 'utf-8': 1, base64: 2, ucs2: 3, 'ucs-2': 3, utf16le: 3, 'utf-16le': 3, latin1: 4, binary: 4, hex: 5, buffer: 6, base64url: 7 };
N.encoded = (b, encoding) => {
  if (encoding === 'buffer' || encoding === 6) return N.buffer(b);
  return %%bufText(b, 0, undefined, typeof encoding === 'number' ? encoding : N.enc[encoding] ?? 1);
};
// Bytes as a Buffer, once there is such a thing.
function BufferLike() {}
N.buffer = (b) => N.bufferProto ? %%typedView(1, b.buffer, b.byteOffset, b.byteLength, BufferLike) ?? Object.setPrototypeOf(new Uint8Array(b.buffer, b.byteOffset, b.byteLength), N.bufferProto) : new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
N.bufferCopy = (b, from, to) => N.bufferProto && %%typedCut(b, from, to, BufferLike) || N.buffer(b.slice(from, to));
N.setBufferPrototype = (p) => { N.quickNumbers?.(p); N.bufferProto = p; BufferLike.prototype = p }; N.warnSync = false;

// System errors, numbered as libuv does: the negated errno.
const errors = N.errors = new Map(spec.uv.errmap.v);
N.UV = {}; for (const [n, [name]] of errors) N.UV[name] = n;
N.uvMessage = (n) => errors.get(n)?.[1] ?? `Unknown system error ${n}`;
N.errName = (n) => errors.get(n)?.[0] ?? `Unknown system error ${n}`;
N.uvError = (n, syscall, message, path, dest) => {
  const name = N.errName(n);
  let text = `${name}: ${message || (errors.get(n)?.[1] ?? `Unknown system error ${n}`)}, ${syscall}`;
  if (path !== undefined) text += ` '${typeof path === 'string' ? path : N.text(N.bytes(path))}'`;
  if (dest !== undefined) text += ` -> '${typeof dest === 'string' ? dest : N.text(N.bytes(dest))}'`;
  const e = new N.realmError(text);
  e.errno = n; e.code = name; e.syscall = syscall;
  if (path !== undefined) e.path = typeof path === 'string' ? path : N.text(N.bytes(path));
  if (dest !== undefined) e.dest = typeof dest === 'string' ? dest : N.text(N.bytes(dest));
  return e;
};
N.realmError = Error;
N.codeError = (Type, code, message) => { const e = new Type(message); e.code = code; return e };
// Calls C and turns -1 into the negated errno.
N.sys = (name) => { const f = C(name); return (a, b, c, d, e, g, h, i) => { let r; do r = f(a, b, c, d, e, g, h, i); while (r === -1 && N.errno() === 4); return r === -1 ? -N.errno() : r } };
N.int = (x) => x | 0;

// Asynchronous resources.
// Without --permission everything is allowed.
N.permit = () => {}; N.allowed = () => true;
const aw = N.bind('async_wrap');
N.providers = aw.Providers;
const { kExecutionAsyncId, kTriggerAsyncId, kAsyncIdCounter, kDefaultTriggerAsyncId, kInit, kBefore, kAfter, kDestroy, kStackLength, kCheck, kUsesExecutionAsyncResource } = aw.constants;
const fields = aw.async_hook_fields, idf = aw.async_id_fields;
idf[kAsyncIdCounter] = 1; idf[kDefaultTriggerAsyncId] = -1;
N.stack = aw.async_ids_stack;
let resources = aw.execution_async_resources;
N.newAsyncId = () => ++idf[kAsyncIdCounter];
N.push = (id, trigger, resource) => {
  const n = fields[kStackLength];
  if (n * 2 >= aw.async_ids_stack.length) { const more = new Float64Array(aw.async_ids_stack.length * 2); more.set(aw.async_ids_stack); aw.async_ids_stack = more }
  aw.async_ids_stack[2 * n] = idf[kExecutionAsyncId]; aw.async_ids_stack[2 * n + 1] = idf[kTriggerAsyncId];
  aw.execution_async_resources[n] = resource;
  fields[kStackLength] = n + 1; idf[kExecutionAsyncId] = id; idf[kTriggerAsyncId] = trigger;
};
N.pop = (id) => {
  const n = fields[kStackLength];
  if (n === 0) return false;
  if (fields[kCheck] > 0 && idf[kExecutionAsyncId] !== id) { N.stderr(`Error: async hook stack has become corrupted (actual: ${idf[kExecutionAsyncId]}, expected: ${id})\n`); N.exitWith(1) }
  const at = n - 1;
  idf[kExecutionAsyncId] = aw.async_ids_stack[2 * at]; idf[kTriggerAsyncId] = aw.async_ids_stack[2 * at + 1];
  const l = aw.execution_async_resources; if (l.length === n) l.pop(); else l.length = at;
  fields[kStackLength] = at;
  return at > 0;
};
let hooks = null, trampoline;
const destroyed = [];
const lost = ([id, flag]) => { if (!flag || flag.destroyed === undefined || flag.destroyed === false) destroyLater(id) }; lost.quiet = true;
const gone = new FinalizationRegistry(lost); N.gone_ = gone;
const emitDestroyed = () => { while (destroyed.length) { const l = destroyed.splice(0); for (const x of l) try { hooks.destroy(x) } catch (e) { N.fatal(e) } } };
N.emitDestroyed = () => { if (hooks) emitDestroyed() };
const destroyLater = (id) => {
  if (!hooks || !fields[kDestroy]) return;
  if (!destroyed.length) N.unref_immediate(emitDestroyed);
  destroyed.push(id); if (destroyed.length >= 16384) emitDestroyed();
};
const names = []; for (const k in N.providers) names[N.providers[k]] = k;
N.emitInit = (resource, id, provider, trigger) => { if (fields[kInit] && hooks) hooks.init(id, typeof provider === 'number' ? names[provider] : provider, trigger, resource) };
N.define('async_wrap', {
  setupHooks(h) { hooks = h }, setCallbackTrampoline(f) { trampoline = f },
  pushAsyncContext: (a, b, r) => N.push(a, b, r), popAsyncContext: (a) => N.pop(a),
  executionAsyncResource: (i) => aw.execution_async_resources[i], clearAsyncIdStack() { idf[kExecutionAsyncId] = 0; idf[kTriggerAsyncId] = 0; aw.execution_async_resources.length = 0; fields[kStackLength] = 0 },
  queueDestroyAsyncId: destroyLater, registerDestroyHook(object, id, flag) { gone.register(object, [id, flag]) },
  setPromiseHooks(...hooks) { %%hookThrew = (e) => N.fatal(e, false); N.promiseHooks = [hooks[0], hooks[1], hooks[2], hooks[3]]; N.hookPromises() }, getPromiseHooks: () => N.promiseHooks ?? [undefined, undefined, undefined, undefined],
});

const trigger = () => { const t = idf[kDefaultTriggerAsyncId]; return t < 0 ? idf[kExecutionAsyncId] : t };
N.trigger = trigger;
const kFrame = %%private('frame'), kId = %%private('id'), kTrig = %%private('trigger'), kProv = %%private('provider');
N.kId = kId;
const HOOKS = 'node,node.async_hooks'; N.providerName = (p) => names[p] ?? 'NONE';
class AsyncWrap {
  constructor(provider, quiet) { this[kProv] = provider; if (!quiet) this.asyncReset() }
  getAsyncId() { return this[kId] ?? -1 }
  getProviderType() { return this[kProv] }
  asyncReset(resource) {
    if (this[kId] > 0) destroyLater(this[kId]);
    this[kId] = N.newAsyncId(); this[kTrig] = trigger();
    if (N.framed) this[kFrame] = %%frame();
    if (resource !== null && typeof resource === 'object' && resource !== this) this[N.symbols.resource_symbol] = resource;
    if (N.tracesWraps) N.trace('b', HOOKS, N.providerName(this[kProv]), this[kId], { data: { executionAsyncId: idf[kExecutionAsyncId], triggerAsyncId: this[kTrig] } });
    N.emitInit(resource ?? this, this[kId], this[kProv], this[kTrig]);
  }
}
N.AsyncWrap = AsyncWrap;
N.setProvider = (w, p) => { w[kProv] = p };
N.gone = (w) => { if (w[kId] > 0) { if (N.tracesWraps) N.trace('e', HOOKS, N.providerName(w[kProv]), w[kId], {}); destroyLater(w[kId]); w[kId] = -1 } };
// A request: plain object whose class name the hooks see as `provider`.
N.request = (name, provider) => ({ [name]: class extends AsyncWrap { constructor() { super(provider, true) } } })[name];
// A request has an id only from when it is on its way, and was caused by `owner`.
N.arm = (req, owner) => { if (!(req instanceof AsyncWrap) || req[kId] > 0) return; N.causedBy(owner, () => req.asyncReset()) };
N.causedBy = (owner, f) => { const was = idf[kDefaultTriggerAsyncId]; if (owner) idf[kDefaultTriggerAsyncId] = owner[kId]; try { return f() } finally { idf[kDefaultTriggerAsyncId] = was } };

// What `NODE_DEBUG_NATIVE` asks to see goes to standard error.
let wanted;
N.onRevive(() => { wanted = undefined });
N.debug = (...names) => (wanted ??= (N.env.NODE_DEBUG_NATIVE ?? '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean)).some((w) => names.some((n) => n.toLowerCase() === w)) ? (s) => N.stderr(s + '\n') : undefined;

// Calling into the program from outside it: async ids, hooks, then ticks and promise jobs once at the bottom.
let depth = 0;
N.depth = () => depth;
// Runs `f` as part of something bigger: what it throws comes out here.
N.deep = (f) => { const was = depth; depth++; try { return f() } finally { depth = was } };
// Those of the library, and the debugger's when it follows what caused what.
N.hookPromises = () => {
  const l = N.promiseHooks ?? [], d = N.debugPromises, both = (f, g) => typeof f === 'function' ? (...a) => { g(...a); f(...a) } : g;
  if (d) %%promiseHooks(both(l[0], d[0]), both(l[1], d[1]), typeof l[2] === 'function' ? (...a) => { l[2](...a); d[2](...a) } : d[2], l[3]); else %%promiseHooks(l[0], l[1], l[2], l[3]);
};
N.inside = (id, trig, resource, f, quiet = false) => {
  const was = depth; depth = was + 1; N.push(id, trig, resource);
  let ok = false, r; const framed = N.framed, frame = framed && %%frame(resource?.[kFrame]);
  try {
    if (!quiet && id !== 0 && fields[kBefore] && hooks) hooks.before(id);
    r = f(); ok = true;
    if (!quiet && id !== 0 && fields[kAfter] && hooks) hooks.after(id);
  } catch (e) { if (was) { depth = was; throw e } N.lastCaught = e; N.fatal(e, false); depth = 0; return } finally { if (framed) %%frame(frame); if (ok) { N.pop(id); depth = was } }
  if (depth === 0) N.tick();
  return r;
};
N.callback = (wrap, f, ...args) => {
  if (typeof f !== 'function') { f = wrap[f]; if (typeof f !== 'function') return }
  if (N.tracesWraps && wrap[kProv] !== undefined) { const g = f, name = N.providerName(wrap[kProv]) + '_CALLBACK', id = wrap[kId]; f = function(...a) { N.trace('b', HOOKS, name, id, {}); try { return g.apply(this, a) } finally { N.trace('e', HOOKS, name, id, {}) } } }
  return N.inside(wrap[kId] ?? 0, wrap[kTrig] ?? 0, wrap, () => trampoline && (fields[kBefore] || fields[kAfter] || fields[kUsesExecutionAsyncResource]) ? trampoline.call(wrap, wrap[kId] ?? 0, wrap, f, ...args) : f.apply(wrap, args), !!trampoline);
};
// `f` for a resource that is not one of our handles, by way of the library's own function for that when it has one.
N.around = (id, resource, self, f, args) => trampoline && (fields[kBefore] || fields[kAfter] || fields[kUsesExecutionAsyncResource]) ? trampoline.call(self, id, resource, f, ...args) : Reflect.apply(f, self, args);
N.trampolined = () => !!trampoline;
// The same from within a C function: what is thrown is dealt with here.
// A part of the program begins, and ends when what this gives is called.
N.openScope = (id, trig, resource) => {
  const was = depth; depth++; N.push(id, trig, resource); if (id !== 0 && fields[kBefore] && hooks) hooks.before(id);
  return () => { if (id !== 0 && fields[kAfter] && hooks) hooks.after(id); N.pop(id); depth = was; if (depth === 0) N.tick() };
};
N.queueDestroy = destroyLater;
N.safely = (wrap, f, ...args) => { const was = depth; try { return N.callback(wrap, f, ...args) } catch (e) { if (%%exiting()) throw e; N.fatal(e); depth = was } };
const tq = N.bind('task_queue');
let tickCallback, rejected;
N.define('task_queue', {
  enqueueMicrotask(f) { %%enqueue(f) }, setTickCallback(f) { tickCallback = f }, runMicrotasks() { N.drain() },
  setPromiseRejectCallback(f) { rejected = f; %%hook('promise', true); %%tellRejections = report; %%setHidden('settledAgain', (type, promise, value) => { rejected(type, promise, value) }) },
});
const report = N.tellRejections = () => { const l = %%promiseEvents(); if (l) for (let i = 0; i < l.length; i += 4) if (l[i] === 8) N.stderr(`Exception in PromiseRejectCallback:\n${(N.arrowOf(l[i + 2]) || '').replace(/\n$/, '')}\nRangeError: Maximum call stack size exceeded\n\n`); else { const was = N.framed && %%frame(l[i + 3]); rejected?.(l[i], l[i + 1], l[i] === 0 ? l[i + 2] : undefined); if (N.framed) %%frame(was) } return !!l };
N.drain = () => { for (;;) { try { %%drain(); report(); return } catch (e) { if (%%exiting()) throw e; report(); N.fatal(e, false) } } };
N.tick = () => {
  const info = tq.tickInfo;
  depth++;
  try { if (!info[0]) N.drain(); else report() } finally { depth-- }
  if (idf[kAsyncIdCounter] === -1) return;
  if (!info[0] && !info[1]) return;
  depth++;
  try { tickCallback.call(N.process) } catch (e) { if (%%exiting()) { depth--; throw e } const was = depth - 1; N.fatal(e, false); depth = was; return }
  depth--;
};

// Errors nobody caught. True when the program dealt with it.
N.fatal = (e, fromPromise = false) => {
  if (%%exiting()) throw e;
  const process = N.process, keep = depth;
  let handled;
  N.thrown = fromPromise ? %%whereOf(e) ?? %%thrown() : %%thrown();
  if (typeof process._fatalException !== 'function') { N.printError(e); N.exit(6) }
  if (!N.worker && N.option('--abort-on-uncaught-exception') && (fromPromise || N.mayAbort?.[0] !== 0)) { N.printError(e); C('abort')() }
  try { handled = process._fatalException(e, fromPromise) } catch (e2) { if (%%exiting()) throw e2; N.printError(e2); if (!N.worker && N.option('--abort-on-uncaught-exception') && N.mayAbort?.[0] !== 0) C('abort')(); N.exit(7) }
  if (handled !== false) { depth = 0; return true }
  N.agent?.uncaught(e);
  N.printError(e);
  if (N.report ? N.report.uncaught : N.option('--report-uncaught-exception')) {
    N.bind('report'); let event = 'Exception';
    try { if (e !== null && typeof e === 'object' && e.stack === undefined && e.message !== undefined && e.name !== undefined) event = String(e.message) } catch (x) { if (%%exiting()) throw x }
    N.writeReport(event, 'Exception', '', e);
  }
  const f = process[N.privateSymbols.exit_info_private_symbol];
  N.exit(f[2] ? f[1] : 1);
};
// Methods of what stands for a C++ class do not work on anything else.
N.branded = (C, check = (o) => { if (!(o instanceof C)) throw new TypeError('Illegal invocation') }) => {
  const p = C.prototype;
  for (const k of Object.getOwnPropertyNames(p)) { if (k === 'constructor' || k[0] === '_') continue; const d = Object.getOwnPropertyDescriptor(p, k), f = d.value; if (typeof f !== 'function') continue; d.value = { [k](...a) { check(this); return Reflect.apply(f, this, a) } }[k]; Object.defineProperty(p, k, d) }
};
// A condition that Node checks with `CHECK`: nothing goes on after it.
N.fatalError = (where, what) => { N.stderr(`FATAL ERROR: ${where ?? ''} ${what}\n`); if (N.option?.('--report-on-fatalerror')) { N.bind('report'); if (N.report.fatal) N.writeReport(what, 'FatalError') } C('abort')() };
N.failed = (what) => { N.stderr(`\n  #  ${N.execPath}: Assertion failed: ${what}\n\n`); C('abort')() };
%%v8 = (name, ...a) => { switch (name) { case 'IsSmi': return typeof a[0] === 'number' && (a[0] | 0) === a[0] && !Object.is(a[0], -0); case 'HaveSameMap': return %%sameShape(a[0], a[1]); case 'GetUndetectable': return %%undetectable(); case 'HeapOf': return %%heapOf(a[0]); case 'WhoHolds': return %%whoHolds(a[0] instanceof WeakRef ? a[0].deref() : a[0]); case 'CollectGarbage': %%gc(); return undefined; case 'Sites': return (%%sites(null) ?? []).slice(1, 6).map((s) => s[0] + '@' + String(s[2]).split('/').pop() + ':' + s[3]).join(' < ') } };
N.stderr = (s) => { const b = N.bytes(s); let at = 0; while (at < b.length) { const n = write(2, b.subarray(at), b.length - at); if (n <= 0) break; at += n } };
const write = C('write');
let enhance;
N.define('errors', {
  setPrepareStackTraceCallback(f) { N.prepare = f; %%hook('stack', N.stackHook) }, setGetSourceMapErrorSource(f) { N.sourceMapSource = f }, setSourceMapsEnabled(v) { N.sourceMaps = v }, setMaybeCacheGeneratedSourceMap(f) { %%evaluated = (code) => { if (N.sourceMaps && code.includes('//# source')) try { f(code) } catch (e) { if (%%exiting()) throw e } }; N.cacheSourceMap = f },
  setEnhanceStackForFatalException(a, b) { enhance = [a, b] },
  noSideEffectsToString: (v) => { try { if (typeof v !== 'object' || v === null || %%kind(v) === 'Error') return String(v); const c = v.constructor; return v.toString === Object.prototype.toString && typeof c === 'function' && c.name ? `#<${c.name}>` : Object.prototype.toString.call(v) } catch { return '<error>' } },
  triggerUncaughtException(e, fromPromise) { N.fatal(e, fromPromise) },
  getErrorSourcePositions(e) { const s = %%sites(e)?.[0]; return s ? { sourceLine: s[10] === undefined ? N.sourceLine(s[2], s[3]) : %%whereOf(s[10])?.[3], scriptResourceName: s[2], lineNumber: s[3], startColumn: s[4] - 1 } : {} },
});
N.traceExit = (code) => { if (N.option?.('--trace-exit')) { N.stderr(`(node:${N.process?.pid}${N.worker ? `, thread:${N.worker.threadId}` : ''}) WARNING: Exited the environment with code ${code | 0}\n`); N.stderr(N.callsText(N.stackLimit) + '\n') } };
// The calls running now, as `DumpJavaScriptBacktrace` writes them.
N.showCalls = () => { const l = (%%sites(null) ?? []).filter((s) => !s[2]?.startsWith('node:boot/')); if (l.length) N.stderr(`\n----- JavaScript stack trace -----\n\n${l.map((s, i) => `${i + 1}: ${s[0] ? `${s[0]} (${s[2]}:${s[3]}:${s[4]})` : `${s[2]}:${s[3]}:${s[4]}`}\n`).join('')}\n\n`) };
N.callsText = (limit = 10) => { const was = Error.stackTraceLimit, p = Error.prepareStackTrace, o = {}; try { Error.prepareStackTrace = undefined; Error.stackTraceLimit = limit; Error.captureStackTrace(o, N.callsText); return o.stack.split('\n').slice(1).join('\n') } finally { Error.stackTraceLimit = was; Error.prepareStackTrace = p } };
N.exitWith = (code) => { %%exit(code | 0); throw new Error('exit') };
N.exit = (code) => { if (N.traceOn?.('node,node.environment')) for (const k of ['RunCleanup', 'AtExit']) N.traced('node,node.environment', k, () => {}); N.atExit?.(); N.stopWorkers?.(); if (!N.worker) N.writeTrace?.(); N.exitWith(code) };
N.arrowOf = (e) => {
  const kArrow = N.privateSymbols.arrow_message_private_symbol, kDone = N.privateSymbols.decorated_private_symbol;
  if (e !== null && (typeof e === 'object' || typeof e === 'function')) { if (e[kDone]) return ''; if (e[kArrow]) return e[kArrow] }
  const own = %%arrow(e); if (own) return own.replace(/^eval at .*/, '<anonymous_script>:' + /:(\d+)\n/.exec(own)?.[1]);
  const at = N.thrown; if (!at || at[3].includes('node-do-not-add-exception-line')) return '';
  if (N.sourceMaps && N.sourceMapSource) { let text; try { text = N.sourceMapSource(at[0], at[1], at[2] - 1) } catch (x) { if (%%exiting()) throw x } if (text !== undefined) return text }
  return `${at[0].startsWith('eval at ') ? '<anonymous_script>' : at[0]}:${at[1]}\n${at[3]}\n${at[3].slice(0, at[2] - 1).replace(/[^\t]/g, ' ')}^\n`;
};
N.printError = (e) => {
  const opt = N.option, isObject = e !== null && (typeof e === 'object' || typeof e === 'function');
  let out = '', stack;
  let arrow = N.arrowOf(e); if (arrow && %%kind(e) !== 'Error') { out = '\n' + arrow; arrow = '' }
  if (isObject) { try { stack = enhance ? enhance[0](e) ?? e.stack : e.stack; if (enhance) { const s = enhance[1](e); if (typeof s === 'string') stack = s } } catch (x) { if (%%exiting()) throw x; try { stack = e.stack } catch {} } }
  if (typeof stack === 'string' && stack.length) out += (arrow ? arrow + '\n' : '') + stack + '\n';
  else {
    let name, message; if (isObject) try { name = e.name; message = e.message } catch {}
    if (name === undefined || message === undefined) { let s; try { s = typeof e === 'symbol' ? '' : String(e) } catch { s = '<toString() threw exception>' } out += `${s}\n` } else out += (arrow ? arrow + '\n' : '') + `${name}: ${message}\n`;
    if (!opt('--trace-uncaught')) out += '(Use `' + (/([^/]*?)(\.[^./]*)?$/.exec(N.process.argv0 || 'node')[1] || 'node') + ' --trace-uncaught ...` to show where the exception was thrown)\n';
  }
  if (opt('--trace-uncaught') && N.thrown) out += `Thrown at:\n    at ${N.thrown[0]}:${N.thrown[1]}:${N.thrown[2]}\n`;
  if (opt('--extra-info-on-fatal-exception') !== false) out += `\nNode.js ${N.process.version}\n`;
  N.stderr(out);
};
N.sourceLine = (file, line) => { try { return N.sourceOf(file).split('\n')[line - 1] ?? '' } catch { return '' } };

// Stack traces as V8 hands them to `Error.prepareStackTrace`.
const typed = (name, type) => name.startsWith(type) && (name.length === type.length || name[type.length] === '.');
const kSite = %%private('site');
const made = (s) => s[kSite][11] !== undefined;
class CallSite {
  constructor(s) { Object.defineProperty(this, kSite, { value: s }) }
  getThis() { return this[kSite][5] & 4 ? this[kSite][6] : undefined }
  getTypeName() { return this[kSite][1] || null }
  getFunction() { return this[kSite][5] & 4 ? this[kSite][7] : undefined }
  getFunctionName() { return this[kSite][0] || null }
  getMethodName() { return this[kSite][5] & 16 ? null : this[kSite][8] || null }
  getFileName() { return made(this) ? undefined : this[kSite][2] ?? null }
  getLineNumber() { return this[kSite][3] || null }
  getColumnNumber() { return this[kSite][4] || null }
  getEvalOrigin() { const f = this[kSite][11]; return f === undefined || f !== this[kSite][2] ? f && this[kSite][2] : f.slice(0, -13) }
  isToplevel() { return !this[kSite][1] }
  isEval() { return made(this) && this[kSite][0] === 'eval' }
  isNative() { return false }
  isConstructor() { return !!(this[kSite][5] & 1) }
  isAsync() { return !!(this[kSite][5] & 2) }
  isPromiseAll() { return (this[kSite][5] & 16) !== 0 && this[kSite][0] === 'Promise.all' }
  getPromiseIndex() { return this[kSite][5] & 16 ? this[kSite][8] : null }
  getScriptNameOrSourceURL() { const f = this[kSite][2]; return made(this) && f === this[kSite][11] ? undefined : f ?? null }
  getScriptHash() { return '' }
  getEnclosingLineNumber() { return %%funAt(this[kSite][10])?.[0] ?? null }
  getEnclosingColumnNumber() { return %%funAt(this[kSite][10])?.[1] ?? null }
  getPosition() { return this[kSite][10] % 4294967296 || 0 }
  toString() {
    let [name, type, file, line, col, flags] = this[kSite]; if (this[kSite][9]) type = this[kSite][9]; if (/^[gs]et /.test(name) || (name.includes('.') && !typed(name, type))) type = '\0';
    if (flags & 16) return `async ${name} (index ${this[kSite][8]})`;
    if (flags & 32) return name ? `${name} (${this[kSite][8]})` : this[kSite][8];
    if (flags & 8) return `${name} (<anonymous>)`;
    if (/^[[#<]/.test(name)) type = '';
    const place = `${file || '<anonymous>'}:${line}:${col}`, f = name || '<anonymous>', method = this[kSite][8];
    const what = flags & 1 ? `new ${f}` : !type ? name : !name ? `${type}.${method || f}` : (type === '\0' || typed(name, type) ? name : `${type}.${name}`) + (!method || name === method || name.endsWith('.' + method) || name.endsWith(' ' + method) ? '' : ` [as ${method}]`);
    const lead = flags & 2 ? 'async ' : '';
    return what ? `${lead}${what} (${place})` : lead + place;
  }
}
N.CallSite = CallSite;
N.stackHook = (error, head, sites) => {
  // While a snapshot is made V8 writes stacks by itself, without asking Node.
  if (N.building?.()) return head + sites.map((s) => new CallSite(s)).map((s) => { const f = s.getFunctionName(), at = `${s.getScriptNameOrSourceURL() ?? s.getFileName()}:${s.getLineNumber()}:${s.getColumnNumber()}`; return `\n    at ${f ? `${f} (${at})` : at}` }).join('');
  const list = sites.map((s) => { return new CallSite(s) });
  if (!N.prepare) return head + list.map((s) => `\n    at ${s}`).join('');
  return N.prepare(homeOf(error), error, list);
};
// The global object of the realm an error was made in: that realm's `Error` has a say.
N.errorHomes = new WeakMap();
const homeOf = (e) => { if (!N.contexts || e === null || typeof e !== 'object' || %%kind(e) === 'Proxy') return G; for (let p = Object.getPrototypeOf(e); p; p = Object.getPrototypeOf(p)) { if (p === ERROR) return G; const r = N.errorHomes.get(p); if (r) return r.proxy ?? r.global } return G };
const ERROR = Error.prototype;
const G = globalThis;
