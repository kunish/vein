// ES modules: the records and the algorithm of the language's specification for linking and running them.
const P = N.privateSymbols, S = N.symbols, kHost = P.host_defined_option_symbol;
const [Un, Linking, Linked, Running, Ran, Failed] = [0, 1, 2, 3, 4, 5];
N.bind('contextify');
let importHook, metaHook, order = 0;
const wraps = N.moduleWraps = new Map(), recs = new WeakMap();
const asyncError = (file, parent) => { const { ERR_REQUIRE_ASYNC_MODULE } = N.require('internal/errors').codes; return new ERR_REQUIRE_ASYNC_MODULE(file, parent) };
class ModuleWrap {
  constructor(url, context, a, b, c, d) {
    const r = { wrap: this, url, status: Un, deps: null, error: undefined, tla: false, root: null, order: 0, pending: 0, parents: [], cap: null, realm: N.realmFor(context) };
    recs.set(this, r);
    let id;
    if (Array.isArray(a)) { r.steps = b; r.names = a; r.id = %%moduleOf(url, a); id = Symbol(url) } else {
      const code = String(a); id = typeof d === 'symbol' ? d : Symbol(url);
      const kept = d === N.bind('symbols').source_text_module_default_hdo ? N.cached?.(code, String(url), 1) : undefined;
      try { r.id = %%module(url, code.startsWith('#!') ? '//' + code.slice(2) : code, b ?? 0, c ?? 0); kept?.() } catch (e) { N.point(e); throw e }
      N.sourcesOf.set(url, code); r.tla = %%moduleAwaits(r.id); r.code = code; %%hostOf(r.id, r); 
      this.sourceMapURL = N.sourceMapOf(code);
      if (d !== undefined && typeof d !== 'symbol') { if (!N.goodCache(d, code)) throw N.codeError(Error, 'ERR_VM_MODULE_CACHED_DATA_REJECTED', 'cachedData buffer was rejected') }
    }
    r.keep = %%moduleKeep(r.id); r.own = N.contextRecord(context)?.own ? r.realm : undefined;
    r.symbol = id; this.url = url; this[kHost] = id; this.context = undefined; delete this.context;
    this.synthetic = r.steps !== undefined; delete this.synthetic; if (r.steps && c !== null && typeof c === 'object') this[S.imported_cjs_symbol] = c;
  }
  getModuleRequests() { const r = recs.get(this); return r.requests ??= Object.freeze(r.steps ? [] : %%moduleRequests(r.id).map(([specifier, kv, line, col]) => { const attributes = { __proto__: null }; for (let i = 0; i < kv.length; i += 2) attributes[kv[i]] = kv[i + 1]; return Object.freeze({ __proto__: null, specifier, attributes: Object.freeze(attributes), lineNumber: line, columnNumber: col }) })) }
  link(modules) {
    const r = recs.get(this), q = this.getModuleRequests();
    if (q.length !== modules.length) throw N.codeError(Error, 'ERR_VM_MODULE_LINK_FAILURE', `linking error, expected a valid module request`);
    r.deps = Array.prototype.map.call(modules, (m) => recs.get(m)); 
  }
  instantiate() { const r = recs.get(this); if (!r.steps && !r.deps && r.status === Un) throw N.codeError(Error, 'ERR_VM_MODULE_LINK_FAILURE', 'module is not linked'); link(r) }
  instantiateSync() { const r = recs.get(this); link(r); return isAsync(r) }
  isGraphAsync() { return isAsync(recs.get(this)) }
  hasTopLevelAwait() { return recs.get(this).tla }
  getStatus() { const r = recs.get(this); return r.status === 'async' ? Ran : r.status }
  getError() { return recs.get(this).error }
  getNamespace() { const r = recs.get(this); if (r.status < Linked) throw N.codeError(Error, 'ERR_MODULE_NOT_INSTANTIATED', 'cannot get namespace, module has not been instantiated'); return space(r) }
  evaluate(timeout, sigint) { const r = recs.get(this); return N.limited(timeout, sigint, () => { try { return run(r) } finally { if (r.own && !%%exiting()) %%drain(r.own) } }) }
  evaluateSync(file, parent) {
    const r = recs.get(this), p = run(r), root = r.root ?? r;
    if (r.status === Failed || root.error !== undefined && r.status === Failed) { p.catch(() => {}); N.pointAt(r.error); throw r.error }
    if (isAsync(r)) {
      if (N.option('--experimental-print-required-tla')) {  const seen = new Set(), look = (x) => { if (seen.has(x)) return; seen.add(x); if (x.tla) { const i = x.code.split('\n').findIndex((l) => /\bawait\b/.test(l)); N.stderr(`Error: unexpected top-level await at ${x.url}:${i + 1}\n${x.code.split('\n')[i]}\n${' '.repeat(Math.max(0, x.code.split('\n')[i]?.search(/\bawait\b/) ?? 0))}^\n`) } x.deps?.forEach(look) }; look(r) }
      p.catch(() => {}); throw asyncError(file, parent);
    }
    return space(r);
  }
  getNamespaceSync(file, parent) { const r = recs.get(this); if (r.status < Linked) throw N.codeError(Error, 'ERR_MODULE_NOT_INSTANTIATED', 'cannot get namespace, module has not been instantiated'); if (isAsync(r)) throw asyncError(file, parent); return space(r) }
  setExport(name, value) { const r = recs.get(this); if (!%%moduleSet(r.id, name, value)) { if (r.status < Linked) return; throw new ReferenceError(`Export '${name}' is not defined in module`) } }
  createCachedData() { const r = recs.get(this); return N.cacheOf(r.code) }
}
for (const m of Object.getOwnPropertyNames(ModuleWrap.prototype)) if (m !== 'constructor') { const f = ModuleWrap.prototype[m]; Object.defineProperty(ModuleWrap.prototype, m, { value: f, enumerable: true, configurable: true, writable: true }) }
const space = (r) => { const ns = %%moduleSpace(r.id); if (!r.known) { r.known = true; N.spaces.set(ns, r) } return ns };
N.spaces = new WeakMap();
const isAsync = (r, seen = new Set()) => { if (seen.has(r)) return false; seen.add(r); return r.tla || !!r.deps?.some((d) => isAsync(d, seen)) };
const link = (r) => {
  if (r.status === Failed) throw r.error; if (r.status >= Linked || r.status === 'async') return;
  const all = [], seen = new Set();
  const walk = (x) => {
    if (seen.has(x) || x.status !== Un) return; seen.add(x);
    if (!x.steps && !x.deps) { if (x.wrap.getModuleRequests().length) { const q = x.wrap.getModuleRequests()[0]; throw N.codeError(Error, 'ERR_VM_MODULE_LINK_FAILURE', `request for '${q.specifier}' is not yet fulfilled`) } x.deps = [] }
    x.deps?.forEach((d, i) => { if (!d) throw N.codeError(Error, 'ERR_VM_MODULE_LINK_FAILURE', `request for '${x.wrap.getModuleRequests()[i].specifier}' is not yet fulfilled`); walk(d) }); all.push(x);
  };
  walk(r);
  for (const x of all) if (!x.steps) %%moduleLink(x.id, x.deps.map((d) => d.id));
  try { %%moduleReady(all.map((x) => x.id)) } catch (e) { N.point(e); throw e }
  for (const x of all) { if (!x.steps) N.inRealm(x.realm, %%modulePrepare, x.id); else for (const n of x.names) %%moduleSet(x.id, String(n), undefined); x.status = Linked }
};
const call = (r) => {
  if (r.steps) { r.steps.call(r.wrap, r.wrap); return }
  return N.inRealm(r.realm, %%moduleRun, r.id);
};
const run = (r) => {
  if (r.status === Un) throw N.codeError(Error, 'ERR_MODULE_NOT_INSTANTIATED', 'Module is not instantiated');
  if (r.status === Failed && !r.root?.cap) return Promise.reject(r.error);
  if (r.status === 'async' || r.status === Ran || r.status === Failed) r = r.root ?? r;
  if (r.cap) return r.cap.promise;
  const cap = r.cap = Promise.withResolvers(), stack = [];
  try { visit(r, stack, 0); if (!r.order) cap.resolve(undefined) } catch (e) { if (%%exiting()) throw e; for (const m of stack) { m.status = Failed; m.error = e; m.root = r } r.status = Failed; r.error = e; cap.reject(e) }
  return cap.promise;
};
const visit = (m, stack, index) => {
  if (m.status === 'async' || m.status === Ran) return index;
  if (m.status === Failed) throw m.error;
  if (m.status === Running) return index;
  m.status = Running; m.index = m.low = index++; m.pending = 0; stack.push(m);
  for (let d of m.deps ?? []) {
    index = visit(d, stack, index);
    if (d.status === Running) m.low = Math.min(m.low, d.low); else { d = d.root ?? d; if (d.status === Failed) throw d.error }
    if (d.order && d.status !== Ran) { m.pending++; d.parents.push(m) }
  }
  if (m.pending > 0 || m.tla) { m.order = ++order; if (!m.pending) start(m) } else call(m);
  if (m.low === m.index) for (;;) { const x = stack.pop(); x.status = x.order ? 'async' : Ran; x.root = m; if (x === m) break }
  return index;
};
// Where the modules that wait for something that never comes do so.
N.stalled = (wrap) => {
  const seen = new Set(), out = [], look = (m) => { if (!m || seen.has(m)) return; seen.add(m); if (m.tla && m.waits && !m.pending && m.status !== Ran && m.status !== Failed) { const s = %%awaitSpot(m.waits); if (s) { const text = N.sourceLine(s[0], s[1]) ?? m.code?.split('\n')[s[1] - 1] ?? ''; out.push(`${s[0]}:${s[1]}\n${text}\n${' '.repeat(s[2] - 1)}^\n\n\n`) } } m.deps?.forEach(look) };
  look(recs.get(wrap)); return out;
};
const start = (m) => { const p = m.waits = call(m); p.then(() => done(m), (e) => broke(m, e)) };
const gather = (m, list) => { for (const p of m.parents) if (!list.includes(p) && (p.root ?? p).status !== Failed) { if (--p.pending === 0) { list.push(p); if (!p.tla) gather(p, list) } } };
const done = (m) => {
  if (m.status === Failed) return;
  m.status = Ran; if (m.cap) m.cap.resolve(undefined);
  const list = []; gather(m, list); list.sort((a, b) => a.order - b.order);
  for (const x of list) {
    if (x.status === Failed) continue;
    if (x.tla) { start(x); continue }
    try { call(x) } catch (e) { broke(x, e); continue }
    x.status = Ran; if (x.cap) x.cap.resolve(undefined);
  }
};
const broke = (m, e) => { if (m.status === Failed) return; m.status = Failed; m.error = e; for (const p of m.parents) broke(p, e); if (m.cap) m.cap.reject(e) };

%%hook('import', (host, specifier, options, referrer, realm) => {
  try {
    specifier = `${specifier}`; const attributes = { __proto__: null };
    if (options !== undefined) {
      if (options === null || typeof options !== 'object' && typeof options !== 'function') throw new TypeError('The second argument of import() must be an object');
      const w = options.with;
      if (w !== undefined) { if (w === null || typeof w !== 'object' && typeof w !== 'function') throw new TypeError("The 'with' option must be an object"); for (const k of Object.keys(w)) { const v = w[k]; if (typeof v !== 'string') throw new TypeError('Import attribute value must be a string'); attributes[k] = v } }
    }
    const id = host && typeof host === 'object' ? host.symbol : host ?? N.hostOfRealm?.get(realm) ?? S.vm_dynamic_import_no_callback;
    const hook = N.realmHooks?.get(typeof host === 'object' && host ? host.realm : realm)?.import ?? importHook;
    if (!hook) throw N.codeError(TypeError, 'ERR_VM_DYNAMIC_IMPORT_CALLBACK_MISSING', 'A dynamic import callback was not specified.');
    return Promise.resolve(hook(id, specifier, attributes, referrer));
  } catch (e) { if (%%exiting()) throw e; return Promise.reject(e) }
});
%%hook('meta', (host, meta) => { if (host && typeof host === 'object') (N.realmHooks?.get(host.realm)?.meta ?? metaHook)?.(host.symbol, meta, host.wrap) });
const { kUninstantiated } = B;
return {
  ModuleWrap,
  setImportModuleDynamicallyCallback(f) { importHook = f }, setInitializeImportMetaObjectCallback(f) { metaHook = f },
  createRequiredModuleFacade(wrap) {
    const f = new ModuleWrap('node:internal/require_module_default_facade', undefined, "export * from 'original'; export { default } from 'original'; export const __esModule = true;", 0, 0, S.source_text_module_default_hdo);
    f.link(f.getModuleRequests().map(() => wrap)); f.instantiate(); f.evaluate(-1, false); return f.getNamespace();
  },
  throwIfPromiseRejected(p) { if (!%%isPromise(p)) return; const [state, value] = N.bind('util').getPromiseDetails(p); if (state === 2) throw value },
};
