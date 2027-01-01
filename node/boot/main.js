// Starts Node: stands in for the C++ side (`src/node.cc`, `src/env.cc`) around Node's own `lib/`.
// `home` is the directory that holds `boot/` and `lib/`. `%%name` is a function of the machine's own.
// The library may lie in memory, for all threads: when the program carries it itself, or else once there was a worker. There: a text
// that says where in it each file is, the files, this file.
let keptFiles;
const kept = (file) => {
  const at = %%peek(%%hub() + 184, 8); if (!at) return;
  const memcpy = %%fn('', 'memcpy'), text = (from, n) => { const b = new Uint8Array(n); %%cc(memcpy, b, from, n); return %%bufText(b, 0, undefined, 1) }, n = %%peek(at + 16, 8);
  keptFiles ??= JSON.parse(text(at + 24, n));
  const f = keptFiles[file]; return f && text(at + 24 + n + f[0], f[1]);
};
const file = (name) => kept(name) ?? %%readFile(`${home}/${name}`, true);
const spec = JSON.parse(file('spec.json'));
const N = { __proto__: null, home, spec, hidden: {}, file };
const G = globalThis;

// C functions. `C('open')` finds one once and gives a function that calls it.
const found = { __proto__: null };
// The libraries Node carries itself are in `libs/`; without one there, the system's is used.
const mine = { __proto__: null };
N.lib = (lib) => mine[lib] ??= exists(`${home}/libs/${lib}`) ? `${home}/libs/${lib}` : lib;
N.sym = (name, lib) => { const key = lib ? lib + ':' + name : name; if (lib === 'libssl.so.3' && !mine['libcrypto.so.3']) N.sym('OPENSSL_init_crypto', 'libcrypto.so.3'); return found[key] ??= %%sym(lib && N.lib(lib), name) };
// A number that stands for a C function, also in a process that goes on from a snapshot of this one.
const numbers = { __proto__: null };
N.fn = (name, lib) => { if (lib === 'libssl.so.3' && !mine['libcrypto.so.3']) N.fn('OPENSSL_init_crypto', 'libcrypto.so.3'); return numbers[lib ? lib + ':' + name : name] ??= %%fn(lib && N.lib(lib), name) };
// What is to be made anew when the machine goes on in another process, in this order.
const again = [], still = []; N.onRevive = (f, first) => { if (first) again.unshift(f); else again.push(f) };
// And what tells one process from another: put away for a snapshot that is to be the same each time.
N.onStill = (f) => { still.push(f) }; N.calm = () => { for (const f of still) f() }; N.onRevive(() => { keptFiles = undefined; for (const k in found) delete found[k] });
// With names for what is given, not a list: this is called more than anything else. Twelve is the most there can be.
N.C = (name, lib) => {
  let at = 0;
  return (a, b, c, d, e, f, g, h, i, j, k, l) => {
    at ||= N.fn(name, lib); if (!at) throw new Error('no C function ' + name);
    if (g === undefined && h === undefined && i === undefined && j === undefined && k === undefined && l === undefined) return d === undefined && e === undefined && f === undefined ? %%cc(at, a, b, c) : %%cc(at, a, b, c, d, e, f);
    return %%cc(at, a, b, c, d, e, f, g, h, i, j, k, l);
  };
};
N.errno = () => %%errno();
// Nothing else than the variable it is in keeps alive what lies there, and that only for as long as it is read later on. What is given to the system by
// its address alone is put into `N.lent` before, or read once more afterwards.
N.addr = (b) => %%addr(b); N.lent = null;

// Bindings, each made when it is first asked for by `boot/<name>.js` from the constants in the specification.
// Our own files see `Object` as it was at the start, not what a program has made of it.
const ownObject = (() => { const real = Object, f = function Object(v) { return new.target ? {} : real(v) }; real.defineProperties(f, real.getOwnPropertyDescriptors(real)); return f })();
// A program may replace these, or what is in them.
const ownMath = Object.create(null, Object.getOwnPropertyDescriptors(Math));
const load = (name, params, args) => %%compile(file(name), `node:${name.replace(/\.js$/, '')}`, [...params, 'Object', 'Math'], 0, 0, true).apply(undefined, [...args, ownObject, ownMath]);
const revive = (v) => {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(revive);
  if ('$' in v) switch (v.$) {
    case 'undefined': return undefined;
    case 'bigint': return BigInt(v.v);
    case 'symbol': return Symbol(v.v);
    case 'map': return new Map(v.v.map(([k, x]) => [k, revive(x)]));
    case 'Uint8Array': return new Uint8Array(v.n);
    case 'Int32Array': return new Int32Array(v.n);
    case 'Uint32Array': return new Uint32Array(v.n);
    case 'Float64Array': return new Float64Array(v.n);
    case 'BigInt64Array': return new BigInt64Array(v.n);
    case 'array': return [];
    default: return undefined;
  }
  const o = {}; for (const k in v) o[k] = revive(v[k]); return o;
};
N.revive = revive;
const exists = (f) => { try { return !!%%stat(f) } catch { return false } };
N.exists = exists;
const made = { __proto__: null };
const homes = { tcp_wrap: 'net', pipe_wrap: 'net', udp_wrap: 'net', process_wrap: 'proc', spawn_sync: 'proc', signal_wrap: 'proc', watchdog: 'proc', tls_wrap: 'tls' }, loaded = new Set();
N.need = (file) => { if (!loaded.has(file)) { loaded.add(file); load(`boot/${file}.js`, ['N'], [N]) } };
// Nobody can change a constant.
const fixed = (o) => { for (const k in o) if (o[k] !== null && typeof o[k] === 'object') fixed(o[k]); else Object.defineProperty(o, k, { writable: false, configurable: false }) };
N.bind = (name) => {
  if (homes[name]) N.need(homes[name]);
  if (made[name]) return made[name];
  if ((!(name in spec) || spec[name].$ === 'missing') && name !== 'internal_only_v8') { const e = new Error(`No such binding: ${name}`); e.code = 'ERR_INVALID_MODULE'; throw e }
  const base = made[name] = {}, from = spec[name].$ === 'missing' ? {} : spec[name];
  for (const k in from) {
    const t = from[k]?.$;
    if (t === 'fn' || t === 'class') base[k] = missing(name, k, t === 'class'); else if (t !== 'throws') base[k] = revive(from[k]);
  }
  if (name !== 'options' && exists(`${home}/boot/${name}.js`)) { const more = load(`boot/${name}.js`, ['N', 'B', 'process', 'primordials'], [N, base, N.process, N.primordials]); if (more) Object.defineProperties(base, Object.getOwnPropertyDescriptors(more)) }
  if (name === 'constants') { const bare = (o) => { Object.setPrototypeOf(o, null); for (const k in o) if (o[k] !== null && typeof o[k] === 'object') bare(o[k]) }; bare(base); base.zlib.Z_MAX_CHUNK = Infinity; fixed(base) }
  if (name === 'uv') for (const k in base) if (k.startsWith('UV_')) Object.defineProperty(base, k, { writable: false, configurable: false });
  return base;
};
// Whatever is not there yet says so by name when it is used.
const missing = (name, k, isClass) => {
  const f = function() { throw new Error(`vein: ${name}.${k} is not implemented`) };
  Object.defineProperty(f, 'name', { value: k, configurable: true });
  if (isClass) { for (const s of spec[name][k].own) f[s] = revive(spec[name][k][s]); for (const m of spec[name][k].m) Object.defineProperty(f.prototype, m, { value: f, configurable: true, writable: true }) }
  return f;
};
N.define = (name, props) => Object.defineProperties(N.bind(name), Object.getOwnPropertyDescriptors(props));

load('boot/base.js', ['N'], [N]);
load('boot/options.js', ['N'], [N]);
load('boot/loop.js', ['N'], [N]);
N.shared = { channels: new Map() };

// The library.
const ids = [];
const walk = (dir, at) => { for (const [n, isDir] of %%readDir(dir)) { if (isDir) walk(`${dir}/${n}`, `${at}${n}/`); else if (n.endsWith('.js')) ids.push(at + n.slice(0, -3)) } };
const known = spec.builtins.builtinIds;
const sources = { __proto__: null };
N.source = (id) => sources[id] ??= file(`lib/${id}.js`); const used = new Set(); N.loaded = () => [...used];
const wrap = (id) => id.startsWith('internal/bootstrap/realm') ? ['process', 'getLinkedBinding', 'getInternalBinding', 'primordials'] :
  id.startsWith('internal/per_context/') ? ['exports', 'primordials', 'privateSymbols', 'perIsolateSymbols'] :
    id.startsWith('internal/main/') || id.startsWith('internal/bootstrap/') ? ['process', 'require', 'internalBinding', 'primordials'] :
      ['exports', 'require', 'module', 'process', 'internalBinding', 'primordials'];
N.builtin = (id, realm) => (used.add(id), realm === undefined ? taken(id) ?? %%compile(N.source(id), `node:${id}`, wrap(id), 0, 0) : %%inRealm(realm, %%compile, N.source(id), `node:${id}`, wrap(id), 0, 0));
const taken = (id) => { const f = N.codeCache?.[id]; if (f) delete N.codeCache[id]; return f };
let internalBinding, requireBuiltin;
// What was rejected in a domain belongs to it: told before `process.domain` becomes another.
const watchedDomain = (f) => (exports, require, module, process, binding, primordials) => {
  const define = (o, k, d) => { if (o === process && k === 'domain') { const set = d.set; d.set = function(v) { N.tellRejections(); return Reflect.apply(set, this, [v]) } } return Object.defineProperty(o, k, d) };
  return f(exports, require, module, process, binding, { __proto__: primordials, ObjectDefineProperty: define });
};
// What `--disable-proto` and `--disallow-code-generation-from-strings` take away, in each context.
// What this version of Node does not have yet.
N.trim = (g) => {
  if (!N.v8flags.some((f) => /^--js[-_]float16array$/.test(f))) { delete g.Float16Array; delete g.Math.f16round; delete g.DataView.prototype.getFloat16; delete g.DataView.prototype.setFloat16 }
  for (const k of ['SuppressedError', 'DisposableStack', 'AsyncDisposableStack']) delete g[k];
};
N.restrict = (g) => {
  const mode = N.option('--disable-proto'), p = g.Object.prototype;
  if (mode === 'delete') delete p.__proto__;
  else if (mode === 'throw') { const no = () => { throw N.codeError(Error, 'ERR_PROTO_ACCESS', 'Accessing Object.prototype.__proto__ has been disallowed with --disable-proto=throw') }; Object.defineProperty(p, '__proto__', { get: no, set: no, enumerable: false, configurable: true }) }
};
const HARD = ['internal/quic/quic', 'internal/quic/symbols', 'internal/quic/stats', 'internal/quic/state', 'sqlite', 'sys', 'wasi', 'internal/test/binding', 'internal/v8_prof_polyfill', 'internal/v8_prof_processor'];
const easy = (k) => k === 'internal/deps/cjs-module-lexer/lexer' || !HARD.includes(k) && !/^internal\/(bootstrap|per_context|deps|main)\//.test(k);
N.define('builtins', {
  builtinIds: known, natives: new Proxy({ __proto__: null }, { get: (_, id) => known.includes(id) ? N.source(id) : undefined, has: (_, id) => known.includes(id), ownKeys: () => known, getOwnPropertyDescriptor: (_, id) => known.includes(id) ? { value: N.source(id), enumerable: true, configurable: true } : undefined }),
  compileFunction: (id) => id === 'domain' ? watchedDomain(N.builtin(id)) : N.builtin(id), hasCachedBuiltins: () => true,
  setInternalLoaders(a, b) { N.internalBinding = internalBinding = a; N.require = requireBuiltin = b },
  builtinCategories: { get cannotBeRequired() { return known.filter((k) => !easy(k)) }, get canBeRequired() { return known.filter(easy) } },
  getCacheUsage: () => ({ compiledWithoutCache: new Set(), compiledWithCache: new Set(known), compiledInSnapshot: [] }),
});

// What the program Node is a part of wants done: { code } to run, { build } a snapshot of it, { from } one to go on from; the last
// two name files.
N.job = () => { const at = %%peek(%%hub() + 192, 8); return at && !N.worker ? JSON.parse(N.cstr(at)) : undefined };

// The parts each context gets for itself.
N.privateSymbols = {};
N.madeBy = %%private('made by'); %%setHidden('madeBy', N.madeBy);
for (const k of spec.private) N.privateSymbols[k] = %%private(spec.util.privateSymbols[k].v);
N.symbols = revive(spec.symbols);
made.symbols = N.symbols;
N.setUpContext = (realm) => {
  const primordials = {}, exports = {};
  for (const id of ['primordials', 'domexception', 'messageport']) N.builtin('internal/per_context/' + id, realm)(exports, primordials, N.privateSymbols, N.symbols);
  return { primordials, exports };
};
// Each realm gets its `Intl` from ICU when it first asks.
N.intlFor = (g, realm) => {
  let made; const make = () => made ??= (() => { const params = ['N'], f = (...a) => realm === undefined ? %%compile(...a) : %%inRealm(realm, %%compile, ...a); const go = f(file('boot/intl.js'), 'node:boot/intl', params, 0, 0, true); return realm === undefined ? go(N) : %%inRealm(realm, go, N) })();
  if (realm === undefined) %%intl = make; else %%inRealm(realm, %%setHidden, '%intl', make); let set, v;
  Object.defineProperty(g, 'Intl', { configurable: true, enumerable: false, get: () => set ? v : make().Intl, set(x) { set = true; v = x } }); %%lazy(g, 'Intl');
};
N.intlFor(G);
const own = N.setUpContext();
N.primordials = own.primordials;
N.contextExports = own.exports;

// `process`, before the library has touched it.
const process = N.process = (() => { function process() {} return new process() })();
load('boot/process.js', ['N', 'process'], [N, process]);
load('boot/handle.js', ['N'], [N]);
load('boot/small.js', ['N'], [N]);
if (!N.worker && N.option('--experimental-sea-config')) { N.need('sea'); N.buildSea(N.option('--experimental-sea-config')) }
else if (N.job()?.build || N.job()?.from) { N.need('snapshot'); N.snapshotJob(N.job()) }
else if (!N.worker && N.sea?.active()) { if (N.sea.open().snapshot) { N.need('snapshot'); N.becomeProgram() } }
else if (!N.worker && (N.option('--build-snapshot') || N.option('--snapshot-blob') && !N.option('--version'))) { N.need('snapshot'); N.snapshotFirst() }
load('boot/ffi.js', ['N'], [N]);

// The room a program gets, and what happens at its end.
let pictures = 0;
const run = (id) => N.builtin(id)(process, requireBuiltin, internalBinding, N.primordials);
const limits = () => {
  const most = N.v8flags.map((f) => /^--max[-_](?:old[-_]space|heap)[-_]size=(\d+)/.exec(f)?.[1]).filter(Boolean).pop(), abort = N.C('abort');
  N.pictures = N.option('--heapsnapshot-near-heap-limit') || 0;
  const share = N.option('--max-old-space-size-percentage') ? N.shareOfMemory() : +most; if (!N.worker && share > 0) %%cap(%%memory()[0] + share * 1048576);
  const debug = (s) => { if (N.debug('diagnostics')) N.stderr(s + '\n') };
  %%nearLimit = (limit) => {
    debug(`Invoked NearHeapLimitCallback, processing=0, current_limit=${limit}, initial_limit=${limit}`);
    if (pictures < N.pictures) {
      let name; const more = () => Math.max(limit, %%memory()[0]) + 16777216;
      // What is not allowed is told later: here it would hit whatever happens to run, the handling of an error too.
      try { name = N.bind('heap_utils').triggerHeapSnapshot(undefined, [1, 1]) } catch (e) { if (e?.code !== 'ERR_ACCESS_DENIED') throw e; N.pictures = 0; N.immediate(() => { throw e }); return more() }
      pictures++;
      debug(`${pictures}/${N.pictures} snapshots taken.`); N.stderr(`Wrote snapshot to ${N.require('path').resolve(name)}\n`);
      %%scrub(); N.collect(); return more();
    }
    if (N.worker) return 0;
    N.stderr('\n<--- Last few GCs --->\n\n\n<--- JS stacktrace --->\n\nFATAL ERROR: Reached heap limit Allocation failed - JavaScript heap out of memory\n'); if (N.option('--report-on-fatalerror')) { N.bind('report'); if (N.report.fatal) N.writeReport('Allocation failed - JavaScript heap out of memory', 'OOMError') } abort();
  };
};

// What the options ask of a room.
const flags = () => {
  for (let f of N.v8flags) { f = f.replace(/_/g, '-');  if (f === '--expose-gc') N.exposeGc = true; else if (/^--random-seed=\d+$/.test(f)) %%seed(+f.slice(14)); else if (f === '--allow-natives-syntax') { N.natives = true; %%natives(true) } else if (f === '--jitless' || f === '--no-expose-wasm') { delete G.WebAssembly; if (f === '--jitless') %%jit(false) } }
  if (N.option('--experimental-shadow-realm')) { N.need('shadow_realm'); N.giveShadow(G) }
  if (N.exposeGc) N.giveGc(G);
  if (N.v8flags.some((f) => /^--trace[-_]gc$/.test(f))) %%traceGc(%%pid());
  if (N.v8flags.some((f) => /^--harmony[-_]struct$/.test(f))) N.need('shared');
  if (N.v8flags.some((f) => /^--use[-_]strict$/.test(f))) %%strictAll();
  N.restrict(G); if (N.v8flags.some((f) => /^--disallow[-_]code[-_]generation[-_]from[-_]strings$/.test(f))) %%setHidden('noStrings', true);
  if (N.v8flags.some((f) => /^--expose[-_]externalize[-_]string$/.test(f))) Object.assign(G, { createExternalizableString: (s) => String(s), externalizeString() {}, isOneByteString: (s) => !/[^\0-\xff]/.test(s) });
  if (!N.worker && (N.option('--enable-fips') || N.option('--force-fips'))) {
    N.bind('crypto'); const X = N.ossl, load = X.OSSL_PROVIDER_load(null, N.zstr('fips'));
    if (!load || X.EVP_default_properties_enable_fips(null, 1) !== 1) { N.stderr(`${N.process.argv0 ?? 'node'}: OpenSSL error when trying to enable FIPS:\n${N.sslErrors()}\n`); N.exitWith(1) }
  }
  if (!N.worker && (N.option('--openssl-config') || N.env.OPENSSL_CONF)) { N.bind('crypto'); if (N.ossl.RAND_status() !== 1) { N.stderr(' #  Assertion failed: ncrypto::CSPRNG(nullptr, 0)\n'); N.C('abort')() } }
  if (N.option('--experimental-fetch') === false) for (const k of ['compileStreaming', 'instantiateStreaming']) delete G.WebAssembly?.[k];
  N.booted = true; N.stackLimit = N.option('--stack-trace-limit') ?? 10; if (N.given?.has('--stack-trace-limit')) Error.stackTraceLimit = N.stackLimit;
  if (N.option('--trace-atomics-wait')) N.process.emitWarning('The flag --trace-atomics-wait is deprecated.', 'DeprecationWarning', 'DEP0165');
  if (N.option('--trace-env') || N.option('--trace-env-js-stack')) {
    N.traceEnv = (s) => { if (N.option('--trace-env')) N.stderr(`[--trace-env] ${s}\n`); if (N.option('--trace-env-js-stack')) N.showCalls() };
    if (!N.worker) for (const k of ['NODE_ICU_DATA', 'OPENSSL_CONF', 'NODE_EXTRA_CA_CERTS', 'NODE_DEBUG_NATIVE', 'NODE_COMPILE_CACHE']) if (N.option('--trace-env')) N.stderr(`[--trace-env] get "${k}"\n`);
  }
  limits();
  if (N.env.NODE_COMPILE_CACHE) { N.need('compile_cache'); N.compileCache.enable(N.env.NODE_COMPILE_CACHE) }
  if (N.worker) N.bind('worker').begin();
};
// Goes on in another process: from a snapshot, or from the picture the program carries of the machine as it is once the library has
// been loaded. `at`: where the library lies now. That picture is of no use for what changes the beginning.
const unfit = () => N.option('--permission') || N.option('--inspect-brk') || N.option('--inspect-brk-node') || N.option('--inspect') || N.option('--openssl-legacy-provider') || N.option('--secure-heap') >= 2 || N.option('--experimental-sea-config') || N.option('--build-snapshot') || N.option('--snapshot-blob') || N.option('--node-snapshot') === false || N.sea?.active() || N.v8flags.some((f) => /^--(no-)?(harmony|js)[-_]?/.test(f));
%%revive = (at) => {
  if (at !== undefined) { N.home = home = at; for (const k in mine) delete mine[k] }
  try { for (const f of again) { f(); if (f === N.readCommand && at !== undefined && unfit()) { N.endLoop(); return false } } flags(); N.start(run) } catch (e) { if (%%exiting()) throw e; N.fatal(e) }
  N.loop();
};

try {
  N.builtin('internal/bootstrap/realm')(process, (name) => { const e = new Error(`No such binding: ${name}`); e.code = 'ERR_INVALID_MODULE'; throw e }, N.bind, N.primordials);
  run('internal/bootstrap/node');
  run('internal/bootstrap/web/exposed-wildcard');
  run('internal/bootstrap/web/exposed-window-or-worker');
  run(`internal/bootstrap/switches/is_${N.worker ? 'not_' : ''}main_thread`);
  run(`internal/bootstrap/switches/${N.worker ? 'does_not' : 'does'}_own_process_state`);
  { const { Module } = requireBuiltin('internal/modules/cjs/loader'); %%madeBy(Module.prototype, Module) }
  N.trim(G);
  if (picture) { N.calm(); N.bind('contextify'); N.codeCache = { __proto__: null }; const own = [...used]; for (const id of known) if (!/^internal\/(deps|test|quic)\b|^internal\/v8_prof/.test(id)) N.codeCache[id] = N.builtin(id); used.clear(); for (const id of own) used.add(id); return }
  flags();
  N.start(run);
} catch (e) {
  if (%%exiting()) throw e;
  // The one who started a worker is told that it did not come to be.
  if (!N.booted && N.worker?.at) { if (!%%peek(N.worker.at, 4)) %%poke(N.worker.at + 24, 4, 2); %%exit(1) }
  if (!N.booted) { %%write(true, 'vein: could not start Node\n' + (e?.stack ?? e) + '\n'); %%exit(10) }
  N.fatal(e);
}
N.loop();
