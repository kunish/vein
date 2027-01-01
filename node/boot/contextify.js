// Scripts, functions and contexts of `vm`. A context is a realm whose global object looks through to a sandbox.
const P = N.privateSymbols, S = N.symbols, kHost = P.host_defined_option_symbol, kCtx = P.contextify_context_private_symbol;
const contexts = N.contexts = new WeakMap(); N.contextRecord = (c) => c !== null && typeof c === 'object' ? contexts.get(c) : undefined;
N.realmFor = (sandbox) => sandbox === undefined || sandbox === null ? undefined : contexts.get(sandbox)?.realm ?? contexts.get(sandbox[kCtx])?.realm;
const inRealm = N.inRealm = (realm, f, ...a) => realm === undefined ? f(...a) : %%inRealm(realm, f, ...a);
// The last comment of the form `//# <name>=...`, looked for from the end, and whether nothing comes after it.
const magic = (code, name) => {
  for (let at = code.length; at > 0 && (at = code.lastIndexOf(name, at - 1)) >= 3;) {
    const c = code[at - 2]; if (code[at - 1] !== ' ' || c !== '#' && c !== '@' || code[at - 3] !== '/' || code[at - 4] !== '/') continue;
    const end = code.indexOf('\n', at), m = /^([^\s'"]*)\s*$/.exec(code.slice(at + name.length, end < 0 ? code.length : end)); if (m === null) continue;
    let k = end; if (k >= 0) while (k < code.length && code.charCodeAt(k) <= 32) k++;
    return { url: m[1], at: at - 4, over: end < 0 || k === code.length };
  }
};
const sourceMap = N.sourceMapOf = (code) => {
  const last = magic(code, 'sourceMappingURL='); if (last === undefined) return undefined;
  // It may be inside of a text, unless that is where the program ends.
  if (!last.over && code.includes('`') && %%inToken(code, N.bytes(code.slice(0, last.at)).length)) return undefined;
  return last.url;
};
const named = (code, name) => magic(code, 'sourceURL=')?.url || name;
const sources = N.sourcesOf = new Map();
N.sourceOf = (file) => sources.get(file) ?? (file.startsWith('node:') ? N.source(file.slice(5)) : %%readFile(file.startsWith('file://') ? decodeURIComponent(file.slice(7)) : file, true));
// Compiles, and has a syntax error point at its place the way V8's does.
const compile = N.compile = (realm, ...rest) => { const was = N.fileRealm; N.fileRealm = realm; try { return compiled(realm, ...rest) } finally { N.fileRealm = was } };
// V8 checks modules marked `use asm`, and says so when one turns out not to be asm.js. Of its rules this knows the one about
// what a function may return: a number, or something marked `+x`, `x|0` or `fround(x)`.
const checkAsm = (code, name, line = 0) => {
  if (!/['"]use asm['"]/.test(code) || N.building?.()) return;
  const at = code.search(/['"]use asm['"]/), plain = code.replace(/\/\*[^]*?\*\/|\/\/[^\n]*/g, (s) => s.replace(/[^\n]/g, ' ')), re = /\breturn\b([^;{}\n]*);/g; re.lastIndex = at;
  for (let m; (m = re.exec(plain));) {
    const e = m[1].trim(); if (e === '' || /^-?[\d.]/.test(e) && !/[^\d.eExXa-fA-F+-]/.test(e) || /\|\s*0$/.test(e) || /^\+/.test(e) || /^\w+$/.test(e) || /^\w*fround\s*\(.*\)$/.test(e)) continue;
    const n = plain.slice(0, m.index).split('\n').length + line; setImmediate(() => N.process.emitWarning(`${name}:${n} Invalid asm.js: Invalid return type`, 'V8')); return;
  }
};
const compiled = (realm, code, name, params, line, col, host) => {
  name = String(name); sources.set(name, code);
  let f;
  try { f = realm === undefined ? %%compile(code, name, params, line, col, false) : %%inRealm(realm, %%compile, code, name, params, line, col, false) } catch (e) { N.decorate(e); throw e }
  if (code.includes('use asm')) checkAsm(code, name, line);
  %%hostOf(f, host); return f;
};
N.point = (e) => { if (e === null || typeof e !== 'object' || e[P.arrow_message_private_symbol]) return; const a = %%arrow(e); if (a) e[P.arrow_message_private_symbol] = a };
N.decorate = (e) => { if (e === null || typeof e !== 'object' || e[P.arrow_message_private_symbol]) return; const a = %%arrow(e); if (a) { e[P.arrow_message_private_symbol] = a; stacked(e, a) } };
// Puts the source line above the stack, once.
const stacked = (e, a) => { if (e[P.decorated_private_symbol]) return; let s; try { s = e.stack } catch { return } if (typeof s !== 'string') return; e.stack = `${a}\n${s}`; e[P.decorated_private_symbol] = true };

const VM = 'node,node.vm,node.vm.script';
class ContextifyScript {
  #f; #code; #name; #line; #col; #id; #realms = new Map();
  constructor(code, filename, line = 0, col = 0, cached, produce, parsing, id) {
    code = String(code); filename = named(code, filename);
    const realm = N.realmFor(parsing);
    this.#code = code; this.#name = filename; this.#line = line; this.#col = col; this.#id = typeof id === 'symbol' ? id : Symbol(filename);
    const make = () => this.#realms.set(realm, compile(realm, code, filename, undefined, line, col, this.#id));
    if (N.traceOn?.(VM)) { N.trace('B', VM, 'ContextifyScript::New', undefined, { filename }); try { make() } finally { N.trace('E', VM, 'ContextifyScript::New') } } else make();
    this[kHost] = this.#id;
    if (cached !== undefined) this.cachedDataRejected = !good(cached, code);
    if (produce) { this.cachedDataProduced = true; this.cachedData = cache(code) }
    this.sourceMapURL = sourceMap(code);
  }
  createCachedData() { return cache(this.#code) }
  runInContext(sandbox, timeout, displayErrors, breakOnSigint, breakOnFirstLine) {
    const realm = N.realmFor(sandbox);
    let f = this.#realms.get(realm); if (!f) this.#realms.set(realm, f = compile(realm, this.#code, this.#name, undefined, this.#line, this.#col, this.#id));
    if (breakOnFirstLine) N.agent?.pauseNext('Break on start');
    try { const go = realm !== undefined && N.contextRecord(sandbox)?.own ? () => { try { return inRealm(realm, f) } finally { if (!%%exiting()) %%drain(realm) } } : () => inRealm(realm, f); return N.limited(timeout, breakOnSigint, N.traceOn?.(VM) ? () => N.traced(VM, 'RunInContext', go) : go) } catch (e) { if (%%exiting()) throw e; if (displayErrors) N.decorateRun(e); throw e }
  }
}
// The same for an error that was thrown a while ago: where its stack begins.
N.pointAt = (e) => { if (e === null || typeof e !== 'object' || !%%isError(e) || e[P.arrow_message_private_symbol]) return; const s = %%sites(e)?.[0]; if (s?.[2] && N.sourceMaps && N.sourceMapSource) { const text = N.sourceMapSource(s[2], s[3], s[4] - 1); if (text !== undefined) { e[P.arrow_message_private_symbol] = text; return } } if (s?.[2]) { const text = N.sourceLine(s[2], s[3]); if (text !== undefined) e[P.arrow_message_private_symbol] = `${s[2]}:${s[3]}\n${text}\n${text.slice(0, s[4] - 1).replace(/[^\t]/g, ' ')}^\n` } };
N.decorateRun = (e) => { if (e === null || typeof e !== 'object' || !%%isError(e) || e[P.arrow_message_private_symbol]) return; const at = %%thrown(); if (at) { const f = %%offsetOf(at[0]); if (f && at[1] === f[0]) at[2] -= f[1] } if (at) e[P.arrow_message_private_symbol] = `${at[0]}:${at[1]}\n${at[3]}\n${at[3].slice(0, at[2] - 1).replace(/[^\t]/g, ' ')}^\n`; stacked(e, e[P.arrow_message_private_symbol]) };
const fnv = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0 };
const cache = (code) => { const b = N.buffer(new Uint8Array(Math.max(64, code.length >> 2))); const d = new DataView(b.buffer, b.byteOffset); d.setUint32(0, 0xC0DE0688, true); d.setUint32(4, fnv(code), true); d.setUint32(8, code.length, true); return b };
const good = (b, code) => { b = N.bytes(b); if (b.length < 12) return false; const d = new DataView(b.buffer, b.byteOffset, b.byteLength); return d.getUint32(0, true) === 0xC0DE0688 && d.getUint32(8, true) === code.length && d.getUint32(4, true) === fnv(code) };
N.cacheOf = cache; N.goodCache = good;

// Runs with a limit on time, or until Ctrl+C.
N.limited = (timeout, sigint, f) => {
  if (!(timeout > 0) && !sigint) return f();
  const outer = limit, end = timeout > 0 ? N.hr() + timeout * 1e6 : Infinity; limit = { end: Math.min(end, outer?.end ?? Infinity), sigint: !!sigint || !!outer?.sigint }; arm();
  // What is over is over for the calls further out too, unless it was only this one's time.
  const me = limit, back = () => { limit = outer; arm() };
  try { return f() } catch (e) { const how = me.hit ?? (%%expired() ? %%expired(true) : 0); if (how && !(how === 2 ? sigint : N.hr() >= end)) { if (outer) outer.hit = how } else if (how) { throw how === 2 ? N.codeError(Error, 'ERR_SCRIPT_EXECUTION_INTERRUPTED', 'Script execution was interrupted by `SIGINT`') : N.codeError(Error, 'ERR_SCRIPT_EXECUTION_TIMEOUT', `Script execution timed out after ${timeout}ms`) } throw e } finally { back() }
};
let limit;
const arm = () => { if (!limit) { %%deadline(-1); return } const left = limit.end === Infinity ? 0 : Math.max(1, (limit.end - N.hr()) / 1e6); if (left) %%deadline(left); if (limit.sigint) %%deadline(left, true) };

// The console of a context: it only speaks to debuggers.
const QUIET = `(() => { const c = Object.create({}); for (const k in { debug:1,error:1,info:1,log:1,warn:1,dir:1,dirxml:1,table:1,trace:1,group:1,groupCollapsed:1,groupEnd:1,clear:1,count:1,countReset:1,assert:1,profile:1,profileEnd:1,time:1,timeLog:1,timeEnd:1,timeStamp:1,context:1 }) c[k] = { [k]() {} }[k];
  c.createTask = { createTask(name) { return { run: (f) => f() } } }.createTask; Object.defineProperty(c, Symbol.toStringTag, { value: 'console', configurable: true }); return c })()`;
const makeContext = (sandbox, name, origin, strings, wasm, ownQueue, id) => {
  const realm = %%realm(), g = %%realmGlobal(realm), plain = sandbox === S.vm_context_no_contextify;
  const rec = { realm, own: ownQueue, global: g };
  if (ownQueue) %%drain(realm); N.errorHomes.set(g.Error.prototype, rec);
  const info = { name, origin, strings, wasm }; rec.info = info;
  if (!strings) %%inRealm(realm, %%setHidden, 'noStrings', true); if (!wasm) %%inRealm(realm, %%setHidden, 'noWasm', true);
  N.intlFor(g, realm); N.trim(g); Object.defineProperty(g, 'console', { value: %%inRealm(realm, %%compile(QUIET, 'node:console', undefined, 0, 0, true)), writable: true, enumerable: false, configurable: true });
  if (N.exposeGc) N.giveGc(g); N.restrict(g);
  (N.madeContexts ??= []).push(new WeakRef(rec)); if (N.agent) N.agent.contextMade(rec, name, origin);
  if (plain) { contexts.set(g, rec); Object.defineProperty(g, kHost, { value: id, configurable: true, writable: true }); g[kCtx] = g; return g }
  const own = (t, k) => Reflect.getOwnPropertyDescriptor(t, k), inG = (k) => own(g, k);
  // Names that live in the context itself, beneath the sandbox.
  const declared = new Set();
  const proxy = new Proxy(g, {
    get(t, k) { if (k in sandbox) { const v = Reflect.get(sandbox, k); return v === sandbox ? proxy : v } return Reflect.get(t, k) },
    has: (t, k) => own(sandbox, k) !== undefined || k in t,
    set(t, k, v) {
      const d = own(sandbox, k), dg = inG(k);
      const readOnly = d ? !d.writable && !d.get && !d.set : dg ? !dg.writable && !dg.get && !dg.set && !(k in sandbox) : false;
      if (readOnly) { %%refused(!declared.has(k)); return false }
      if (v === proxy) v = sandbox;
      if (d?.set) { d.set.call(sandbox, v); return true } if (d?.get) { %%refused(true); return false }
      if (Reflect.has(sandbox, k) || true) { if (dg && !dg.configurable && dg.writable) t[k] = v; return Reflect.set(sandbox, k, v) }
    },
    deleteProperty(t, k) { if (own(sandbox, k) && !Reflect.deleteProperty(sandbox, k)) return false; const d = own(t, k); return d ? d.configurable && Reflect.deleteProperty(t, k) : true },
    defineProperty(t, k, d) {
      const now = own(sandbox, k); if (now && !now.configurable && 'value' in d && !now.writable && !('get' in now && now.get)) return Object.is(now.value, d.value);
      if (d.value === proxy) d = { ...d, value: sandbox };
      const ok = Reflect.defineProperty(sandbox, k, d); if (ok) declared.add(k); if (ok && !d.configurable) try { Object.defineProperty(t, k, d) } catch {} return ok;
    },
    getOwnPropertyDescriptor(t, k) {
      const d = own(sandbox, k); if (!d) return inG(k);
      if (d.value === sandbox) d.value = proxy; return d;
    },
    ownKeys(t) { const l = Reflect.ownKeys(sandbox), m = new Set(l); for (const k of Reflect.ownKeys(t)) if (!m.has(k)) { const d = inG(k); if (!d.configurable) l.push(k); else l.push(k) } return l },
    getPrototypeOf: (t) => Reflect.getPrototypeOf(t), 
  });
  rec.proxy = proxy;
  Object.defineProperty(g, 'globalThis', { value: proxy, writable: true, enumerable: false, configurable: true });
  %%realmGlobal(realm, proxy);
  contexts.set(sandbox, rec); contexts.set(proxy, rec); (N.hostOfRealm ??= new Map()).set(realm, id);
  Object.defineProperty(sandbox, kCtx, { value: sandbox, configurable: true, writable: true }); Object.defineProperty(sandbox, kHost, { value: id, configurable: true, writable: true });
  return undefined;
};
N.isContext = (o) => contexts.has(o) && contexts.get(o) !== undefined;

const wrapParams = ['exports', 'require', 'module', '__filename', '__dirname'];
const asModule = (code, name) => { try { %%moduleKeep(%%module(name, code, 0, 0)); return true } catch { return false } };
const onlyModule = /Cannot use import statement outside a module|Unexpected token 'export'|Cannot use 'import\.meta' outside a module/;
const notInFunction = /Identifier '(module|exports|require|__filename|__dirname)' has already been declared|await is only valid in async functions and the top level bodies of modules|missing \) after argument list|^Unexpected/;
// Whether what does not compile as CommonJS because of this message is a module.
const retried = (message, code, name) => onlyModule.test(message) || notInFunction.test(message) && asModule(code, name);
let toldOfRequire = false;
return {
  ContextifyScript, makeContext(sandbox, ...a) { const g = makeContext(sandbox, ...a); return g ?? sandbox },
  compileFunction(code, filename, line = 0, col = 0, cached, produce, parsing, extensions, params, id) {
    filename = named(code, filename); const realm = N.realmFor(parsing); id = typeof id === 'symbol' ? id : Symbol(filename);
    let f;
    if (extensions?.length) {
      // Objects whose properties are in scope.
      const at = extensions.map((_, i) => `__scope${i}__`);
      f = compile(realm, `${at.map((k) => `with(${k})`).join('')}return function(${(params ?? []).join(',')}) {${code}\n}`, filename, at, line, col, id)(...extensions);
    } else f = compile(realm, code, filename, params ?? [], line, col, id);
    Object.defineProperty(f, 'name', { value: '', configurable: true }); f[kHost] = id;
    const r = { __proto__: null, function: f, sourceMapURL: sourceMap(code) };
    if (cached !== undefined) r.cachedDataRejected = !good(cached, code); if (produce) { r.cachedDataProduced = true; r.cachedData = cache(code) }
    return r;
  },
  compileFunctionForCJSLoader(code, filename, isSea, retry) {
    N.begun = true;
    let f, esm = false; const host = S.vm_dynamic_import_default_internal;
    code = String(code); const src = code.startsWith('#!') ? '//' + code.slice(2) : code; if (isSea) filename = N.sea.open().path;
    const kept = N.cached?.(code, String(filename), 0);
    try { f = %%compile(src, filename, wrapParams, 0, 0, false); %%hostOf(f, host); kept?.(); if (src.includes('use asm')) checkAsm(src, filename) } catch (e) { N.decorate(e); esm = retried(e.message, src, N.require('internal/url').pathToFileURL(filename).href); if (!esm) throw e; if (!retry) { if (!toldOfRequire) { toldOfRequire = true; N.require('internal/process/warning').emitWarningSync(`Failed to load the ES module: ${filename}. Make sure to set "type": "module" in the nearest package.json file or use the .mjs extension.`) } throw e } }
    sources.set(filename, code);
    return { __proto__: null, cachedDataRejected: isSea && N.sea.open().cache !== undefined ? !N.sea.cacheOk() : false, sourceMapURL: sourceMap(code), canParseAsESM: esm, function: f };
  },
  containsModuleSyntax(code, filename, resourceName, cjsVar) { code = String(code); try { %%compile(code, filename ?? '[eval1]', typeof cjsVar === 'string' ? [] : wrapParams, 0, 0, false); return false } catch (e) { return retried(e.message, code, resourceName ?? filename ?? '[eval1]') } },
  startSigintWatchdog() { %%deadline(0, true); return true }, stopSigintWatchdog() { const hit = %%expired(true) === 2; %%deadline(-1); return hit }, watchdogHasPendingSigint: () => %%expired(true) === 2,
  measureMemory: (mode, execution) => { const n = N.rss?.() ?? 5e7, g = () => ({ jsMemoryEstimate: n, jsMemoryRange: [n, n] }); return Promise.resolve(mode === 1 ? { total: g(), current: g(), other: (N.madeContexts ?? []).filter((r) => r.deref()).map(g) } : { total: g(), WebAssembly: { code: 0, metadata: 0 } }) },
};
