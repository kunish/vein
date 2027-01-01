const { C } = N;
B.privateSymbols = N.privateSymbols;
B.shouldAbortOnUncaughtToggle = N.mayAbort = new Uint32Array([1]);
const kinds = %%kind;
const isIndex = (k) => typeof k === 'string' && String(k >>> 0) === k && (k >>> 0) !== 0xffffffff;
const types = { 1: 'TCP', 2: 'UDP' };
N.guessHandle = (fd) => {
  if (fd < 0) return 'INVALID';
  if (N.isatty(fd)) return 'TTY';
  const st = N.fstat(fd); if (!st) return 'UNKNOWN';
  const mode = st[1] & 0o170000;
  if (mode === 0o100000 || mode === 0o020000) return 'FILE';
  if (mode === 0o010000) return 'PIPE';
  if (mode === 0o140000) { const f = N.sockFamily(fd), t = N.sockType(fd); if (t === 1) return f === 1 ? 'PIPE' : 'TCP'; if (t === 2 && f !== 1) return 'UDP'; return 'UNKNOWN' }
  return 'UNKNOWN';
};
const HANDLES = ['TCP', 'TTY', 'UDP', 'FILE', 'PIPE', 'UNKNOWN', 'INVALID'];
return {
  getPromiseDetails(p) { const s = %%promiseState(p); return !s ? undefined : s[0] ? s : [0] },
  getProxyDetails(v, full = true) { const l = kinds(v) === 'Proxy' && !N.sharedAddress?.(v) ? %%proxyParts(v) : undefined; return l ? full ? [l[0], l[1]] : l[0] : undefined },
  getCallerLocation() { const s = %%sites(null); const c = s?.[1]; return c && c[11] === undefined ? [c[3], c[4], c[2]] : undefined },
  previewEntries(v, isIterator) {
    const k = kinds(v);
    let l = [], pairs = false;
    if (k === 'Map') { l = []; for (const [a, b] of Map.prototype.entries.call(v)) l.push(a, b); pairs = true } else if (k === 'Set') l = [...Set.prototype.values.call(v)];
    else if (k === 'MapIterator' || k === 'SetIterator') { const r = %%iterParts(v); l = r[0] ; pairs = r[1]; if (pairs && l.length && Array.isArray(l[0])) l = l.flat() } else if (k === 'WeakMap' || k === 'WeakSet') { l = %%weakList(v); pairs = k === 'WeakMap' } else return undefined;
    return isIterator ? [l, pairs] : l;
  },
  getOwnNonIndexProperties(o, filter) { const named = %%namedKeys(o, (filter & 2) !== 0, (filter & 16) !== 0); if (named) return named; const l = []; for (const k of Reflect.ownKeys(o)) { if (isIndex(k) || filter & 16 && typeof k === 'symbol') continue; if (filter & 2 && !Object.prototype.propertyIsEnumerable.call(o, k)) continue; l.push(k) } return l },
  getConstructorName(o) { const shared = N.sharedName?.(o); if (shared) return shared; const first = o, own = Object.hasOwn(o, N.madeBy) && o[N.madeBy]; while (o) { const d = Object.getOwnPropertyDescriptor(o, 'constructor'); if (typeof d?.value === 'function' && d.value.name) return d.value.name; o = Object.getPrototypeOf(o) } return typeof own === 'function' && own.name && !(%%funInfo(own)[0] && Object.getPrototypeOf(own) !== Function.prototype) ? own.name : { Array: 'Array', Map: 'Map', Set: 'Set', Arguments: 'Arguments', Generator: 'Generator', Promise: 'Promise', Date: 'Date', RegExp: 'RegExp', Error: 'Error', WeakMap: 'WeakMap', WeakSet: 'WeakSet', Function: 'Function', ArrayBuffer: 'ArrayBuffer', DataView: 'DataView', ArrayIterator: 'Array Iterator', MapIterator: 'Map Iterator', SetIterator: 'Set Iterator' }[%%kind(first)] ?? 'Object' },
  getExternalValue: (v) => N.externalAt(v),
  getCallSites(n) { const s = %%sites(null) ?? []; return s.slice(1, n + 1).map((c) => ({ functionName: c[0], scriptId: '0', scriptName: c[2] ?? '', lineNumber: c[3], columnNumber: c[4], column: c[4] })) },
  sleep(ms) { C('usleep')(ms * 1000) },
  isInsideNodeModules(limit = 10, all = false) { const s = %%sites(null) ?? []; let seen = 0; for (const c of s) { const f = c[2] ?? ''; if (f.startsWith('node:') || !f) continue; const inside = /[\\/]node_modules[\\/]/.test(f); if (inside) return true; if (++seen >= limit) break; return false } return false },
  defineLazyProperties(target, id, keys, enumerable = true) {
    for (const key of keys) {
      let mod;
      const get = { [key]() { mod ??= N.require(id); const v = mod[key]; Object.defineProperty(target, key, { __proto__: null, value: v, writable: true, configurable: true, enumerable }); return v } }[key];
      const set = { [key](v) { Object.defineProperty(target, key, { __proto__: null, value: v, writable: true, configurable: true, enumerable }) } }[key];
      Object.defineProperty(target, key, { __proto__: null, get, set, configurable: true, enumerable }); %%lazy(target, key);
    }
  },
  guessHandleType(fd) { return HANDLES.indexOf(N.guessHandle(fd)) },
  toUSVString: (s) => String(s).toWellFormed(),
  getSystemErrorName: N.errName, getSystemErrorMessage: (n) => N.errors.get(n)?.[1],
  isConstructor: (f) => %%isCtor(f), isArrayBufferDetached: (b) => %%kind(b) === 'ArrayBuffer' && b.detached,
  arrayBufferViewHasBuffer: (v) => %%viewed(v),
  WeakReference: class WeakReference { #v; #n = 0; constructor(v) { this.#v = v } get() { return this.#v } incRef() { this.#n++ } decRef() { this.#n-- } },
  parseEnv: (text) => N.parseEnv(text),
};
