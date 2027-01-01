// `process` as the C++ side leaves it, and its methods.
const { C, sys, spec, UV } = N;
const env = { __proto__: null };
// A worker gets all of it from the thread that starts it.
const at = %%worker(), given = N.worker = at ? (() => { const p = (o) => %%peek(at + o, 8), n = p(56), b = new Uint8Array(n); C('memcpy')(b, p(48), n); C('free')(p(48)); return { ...JSON.parse(N.text(b, 0, n)), box: p(32), at } })() : null;
const environment = () => { const l = %%env(); if (Array.isArray(l)) for (const [k, v] of l) env[k] = v; else for (const k in l) env[k] = l[k] };
if (given) Object.assign(env, given.env); else environment();
N.env = env;
// Copies: the title goes where the arguments are.
const words = () => { const l = %%argv().map((s) => %%bufText(new Uint8Array(%%bufBytes(s, 1)), 0, undefined, 1)); if (!%%fuse().endsWith('1')) return l; N.need('sea'); return N.sea.args(l) }, argv = given ? given.argv : words();
N.execPath = argv[0];
// What the program was started as, whatever it is.
const argv0 = () => { if (given) return argv[0]; const fd = N.sys('open')('/proc/self/cmdline', 0x80000, 0), b = new Uint8Array(4097), n = N.sys('read')(fd, b, 4096); N.sys('close')(fd); return n > 0 ? N.text(b, 0, b.indexOf(0), 1) || argv[0] : argv[0] };
const setenv = C('setenv'), unsetenv = C('unsetenv');
const complain = (v) => { if (typeof v !== 'string' && typeof v !== 'number' && typeof v !== 'boolean' && N.option('--pending-deprecation') && !complain.done) { complain.done = true; N.process.emitWarning('Assigning any value other than a string, number, or boolean to a process.env property is deprecated. Please make sure to convert the value to a string before setting process.env with it.', 'DeprecationWarning', 'DEP0104') } };
// Threads that share an environment have it as a text with a version in memory all of them see.
const share = { at: 0, version: 0, real: true }, r8 = (o) => %%peek(share.at + o, 8);
const fresh = (t) => { if (t !== env || !share.at) return; const n = r8(0); if (n === share.version) return; %%lock(true); let s; try { share.version = r8(0); s = N.text(N.peek(r8(8), r8(16)), 0, r8(16)) } finally { %%lock(false) } const o = JSON.parse(s); for (const k in t) if (!(k in o)) delete t[k]; Object.assign(t, o) };
const spread = (t) => { if (t !== env || !share.at) return; const b = N.bytes(JSON.stringify({ ...t })), p = C('malloc')(b.length + 1); C('memcpy')(p, b, b.length); %%lock(true); try { const was = r8(8); %%poke(share.at + 8, 8, p); %%poke(share.at + 16, 8, b.length); share.version = r8(0) + 1; %%poke(share.at, 8, share.version); if (was) C('free')(was) } finally { %%lock(false) } };
N.shareEnv = () => { if (!share.at) { share.at = C('calloc')(1, 32); %%poke(share.at + 24, 8, given && !given.realEnv ? 0 : 1); spread(env) } return share.at };
if (given?.shared) { share.at = given.shared; fresh(env) }
const envs = new WeakSet(); N.isEnv = (v) => envs.has(v);
N.makeEnv = (env, real) => { const p = envProxy(env, real); envs.add(p); return p };
N.zoneChanged = () => { C('tzset')(); %%zoneGone() };
const envProxy = (env, real, above = Object.create(Object.prototype)) => new Proxy(env, {
  getPrototypeOf: () => above, setPrototypeOf(t, p) { above = p; return true },
  get(t, k) { if (typeof k === 'symbol') return above?.[k]; fresh(t); if (N.traceEnv) N.traceEnv(`get "${k}"`); return k in t ? t[k] : above?.[k] },
  set(t, k, v) { if (typeof k === 'symbol' || typeof v === 'symbol') throw new TypeError('Cannot convert a Symbol value to a string'); complain(v); v = String(v); if (k === '') return true; fresh(t); if (real) { setenv(k, v, 1); if (k === 'TZ') N.zoneChanged?.() } t[k] = v; spread(t); N.traceEnv?.(`set "${k}"`); return true },
  has: (t, k) => (fresh(t), typeof k === 'string' && N.traceEnv?.(`query "${k}"`), typeof k === 'string' && k in t || above !== null && k in above),
  deleteProperty(t, k) { if (typeof k === 'string') { N.traceEnv?.(`delete "${k}"`); fresh(t); delete t[k]; spread(t); if (real) { unsetenv(k); if (k === 'TZ') N.zoneChanged() } } return true },
  ownKeys: (t) => (fresh(t), N.traceEnv?.('enumerate environment variables'), Object.keys(t)),
  getOwnPropertyDescriptor: (t, k) => !fresh(t) && (typeof k !== 'string' || !N.traceEnv?.(`query "${k}"`)) && typeof k === 'string' && k in t ? { value: t[k], writable: true, enumerable: true, configurable: true } : undefined,
  defineProperty(t, k, d) {
    if ('value' in d) { if (!d.configurable || !d.writable || !d.enumerable) throw N.codeError(TypeError, 'ERR_INVALID_OBJECT_DEFINE_PROPERTY', "'process.env' only accepts a configurable, writable, and enumerable data descriptor"); this.set(t, k, d.value); return true }
    if ('get' in d || 'set' in d) throw N.codeError(TypeError, 'ERR_INVALID_OBJECT_DEFINE_PROPERTY', "'process.env' does not accept an accessor(getter/setter) descriptor");
    throw N.codeError(TypeError, 'ERR_INVALID_OBJECT_DEFINE_PROPERTY', "'process.env' only accepts a configurable, writable, and enumerable data descriptor");
  },
});
// What a file with settings says, as `node_dotenv.cc` reads it.
N.parseEnv = (text) => {
  const o = {}; let s = String(text).replace(/\r\n?/g, '\n');
  const lines = /^[ \t]*(?:export[ \t]+)?([^=\n#]+?)[ \t]*=[ \t]*(?:"((?:[^"])*)"[^\n]*|'([^']*)'[^\n]*|`([^`]*)`[^\n]*|([^\n]*))$/gm;
  let m; while ((m = lines.exec(s))) {
    let v; if (m[2] !== undefined) v = m[2].replace(/\\n/g, '\n'); else if (m[3] !== undefined) v = m[3]; else if (m[4] !== undefined) v = m[4]; else { v = m[5]; const h = v.indexOf('#'); if (h >= 0) v = v.slice(0, h); v = v.trim() }
    o[m[1].trim()] = v;
  }
  return o;
};
// Files named on the command line that give variables of the environment.
const readEnvFiles = (args, errors) => {
  const all = { __proto__: null };
  for (let i = 0; i < args.length; i++) {
    const m = /^--env-file(-if-exists)?(?:=([^]*))?$/.exec(args[i]); if (args[i] === '--') break; if (!m) continue;
    let path = m[2]; if (path === undefined) { path = args[i + 1]; if (path === undefined) break }
    let text; try { text = %%readFile(path, true) } catch { if (m[1]) N.stderr(`${path} not found. Continuing without it.\n`); else errors.push(`${path}: not found`); continue }
    Object.assign(all, N.parseEnv(text));
  }
  return all;
};
// The file of `--experimental-config-file`, as `node_config_file.cc` reads it: options, written out.
const readConfig = (args, errors) => {
  let path, usual = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--experimental-config-file' && i + 1 < args.length) { path = args[i + 1]; break }
    if (args[i].startsWith('--experimental-config-file=')) { path = args[i].slice(27); break }
    if (args[i].startsWith('--experimental-default-config-file')) usual = true;
  }
  if (path === undefined) { if (!usual) return []; path = 'node.config.json' }
  const bad = (said) => { N.stderr(said + '\n'); errors.push(`${path}: invalid content`); return [] }, out = [];
  let text; const fd = N.sys('open')(path, 0x80000, 0); if (fd < 0) { N.stderr(`Cannot read configuration from ${path}: ${N.errors.get(fd)?.[1]}\n`); errors.push(`${path}: not found`); return [] } N.sys('close')(fd);
  try { text = JSON.parse(%%readFile(path, true)) } catch { return bad(`Can't parse ${path}`) }
  const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
  if (!isObject(text)) return bad(`Root value unexpected not an object for ${path}\n`);
  const given = text.nodeOptions; if (given === undefined) return out; if (!isObject(given)) return bad(`"nodeOptions" value unexpected for ${path}\n`);
  // A name may be there twice, and each counts: the text is gone through with the names made different.
  const rows = [];
  { let depth = 0, at = -1; const raw = %%readFile(path, true), re = /"(?:[^"\\]|\\.)*"|[{}[\]]/g; let m, n = 0, cut = 0, marked = '';
    while ((m = re.exec(raw))) { const c = m[0]; if (c === '{' || c === '[') { depth++; continue } if (c === '}' || c === ']') { if (depth-- === at) at = -1; continue } if (!/^\s*:/.test(raw.slice(re.lastIndex))) continue; if (depth === 1) { at = JSON.parse(c) === 'nodeOptions' ? 2 : -1; continue } if (depth === 2 && at === 2) { marked += raw.slice(cut, m.index) + `"${n++} ${c.slice(1)}`; cut = re.lastIndex } }
    const o = JSON.parse(marked + raw.slice(cut)).nodeOptions; for (const k of Object.keys(o)) rows.push([k.slice(k.indexOf(' ') + 1), o[k]]) }
  for (const [key, v] of rows) {
    const name = '--' + key, info = N.optionInfo(name), no = () => bad(`Invalid value for ${name}`);
    if (!info || info.envVarSettings !== 0) return bad(`Unknown or not allowed option ${key}`);
    switch (info.type) {
      case 0: return bad(`No-op flag ${name} is currently not supported`);
      case 1: return bad(`V8 flag ${name} is currently not supported`);
      case 2: if (typeof v !== 'boolean') return no(); if (v) out.push(name); break;
      case 3: if (!Number.isInteger(v)) return no(); out.push(`${name}=${v}`); break;
      case 4: case 6: if (!Number.isInteger(v) || v < 0) return no(); out.push(`${name}=${v}`); break;
      case 5: if (typeof v !== 'string') return no(); out.push(`${name}=${v}`); break;
      case 7: for (const x of Array.isArray(v) ? v : [v]) { if (typeof x !== 'string') return no(); out.push(`${name}=${x}`) }
    }
  }
  return out;
};
// Reading the command line.
if (given) { Object.assign(N.options, given.options); N.v8flags.push(...given.v8flags); N.execArgv = given.execArgv; N.rest = []; N.dashdash = given.dashdash }
const command = () => {
  const rest = argv.slice(1), errors = [];
  const fail = (code) => { for (const e of errors) N.stderr(`${N.execPath}: ${e}\n`); N.exitWith(code) };
  const extra = readEnvFiles(argv, errors), config = readConfig(argv, errors), broken = 'invalid value for NODE_OPTIONS (unterminated string)';
  let wanted = extra.NODE_OPTIONS ?? '';
  if (config.length) { const text = config.map((s) => ' ' + s).join(''), l = N.splitOptions(text); if (!l) errors.push(broken); if (l?.length !== config.length) errors.push("The number of NODE_OPTIONS doesn't match the number of flags in the config file"); wanted += text }
  if (errors.length) fail(9);
  wanted = env.NODE_OPTIONS ?? wanted;
  if (N.sea?.active() && N.sea.open().extension !== 'env' || N.job()?.noOptions) wanted = '';
  if (wanted) { const l = N.splitOptions(wanted); if (!l) { errors.push('invalid value for NODE_OPTIONS (unterminated string)'); fail(9) } N.parseOptions(l, true, errors); if (errors.length) fail(9) }
  N.execArgv = N.parseOptions(rest, false, errors);
  if (!errors.length) N.checkOptions(errors, rest);
  if (!errors.length && N.option('--build-snapshot') && !N.option('--build-snapshot-config') && !rest.length) { N.stderr('--build-snapshot must be used with an entry point script.\nUsage: node --build-snapshot /path/to/entry.js\n'); N.exitWith(9) }
  if (errors.length) fail(9);
  N.rest = rest;
if (env.NODE_USE_SYSTEM_CA === '1' && !N.given?.has('--use-system-ca')) N.options['--use-system-ca'] = true;
if (env.NODE_PENDING_DEPRECATION === '1' && !N.given?.has('--pending-deprecation')) N.options['--pending-deprecation'] = true;
if (env.NODE_NO_WARNINGS === '1') N.options['--warnings'] = false;
if (env.NODE_PRESERVE_SYMLINKS === '1' && !N.given?.has('--preserve-symlinks')) N.options['--preserve-symlinks'] = true;
if (env.NODE_PRESERVE_SYMLINKS_MAIN === '1' && !N.given?.has('--preserve-symlinks-main')) N.options['--preserve-symlinks-main'] = true;
if (env.NODE_REDIRECT_WARNINGS && !N.options['--redirect-warnings']) N.options['--redirect-warnings'] = env.NODE_REDIRECT_WARNINGS;
if (env.NODE_USE_ENV_PROXY === '1' && !N.given?.has('--use-env-proxy')) N.options['--use-env-proxy'] = true;
  // Whoever watches leaves the files of `--env-file` to those it starts, which may find something else there.
  if (!N.option('--watch')) for (const k in extra) if (!(k in env)) { env[k] = extra[k]; setenv(k, extra[k], 1) }
};
if (!given) command();
N.onRevive(N.readCommand = () => { for (const k in env) delete env[k]; environment(); argv.splice(0, argv.length, ...words()); N.execPath = argv[0]; N.forgetOptions(); command(); room = undefined; naming(); process.exitCode = undefined });
N.onStill(() => { N.start0 = 0; for (const k in env) delete env[k]; N.view(16) });

const getter = (o, k, v) => Object.defineProperty(o, k, { value: v, writable: false, enumerable: true, configurable: true });
const p = spec.process;
getter(process, 'version', p.version);
{ const v = {}; for (const k in p.versions) getter(v, k, p.versions[k]); getter(process, 'versions', v) }
getter(process, 'arch', p.arch); getter(process, 'platform', 'linux');
getter(process, 'release', (() => { const r = {}; for (const k in p.release) getter(r, k, p.release[k]); return r })());
const priv = N.privateSymbols;
process[priv.exit_info_private_symbol] = new Int32Array(3);
N.start0 = N.hr();

let title = 'node', mask;
const umask = C('umask');
const cwd = () => { const b = N.view(4097); const r = C('getcwd')(b, 4096); if (!r) throw N.uvError(-N.errno(), 'uv_cwd'); return N.cstr(r) };
N.cwd = cwd;
const ru = N.view(144);
const usage = (who) => { C('getrusage')(who, ru); return ru.dv };
const long = (dv, i) => Number(dv.getBigInt64(i * 8, true));
// What this thread has used, without what the workers before this one did on the same thread.
const thread0 = [0, 0]; N.threadTimes = () => { const d = usage(1); return [long(d, 0) * 1e6 + long(d, 1) - thread0[0], long(d, 2) * 1e6 + long(d, 3) - thread0[1]] };
if (N.worker) { const [u, s] = N.threadTimes(); thread0[0] = u; thread0[1] = s }
N.shareOfMemory = () => { let m = 0; try { const s = %%readFile('/sys/fs/cgroup/memory.max', true).trim(); if (s !== 'max') m = +s } catch {} return Math.floor(Math.floor((m || N.bind('os').getTotalMem()) / 1048576) * N.option('--max-old-space-size-percentage') / 100) };
const statb = new Uint8Array(200), statm = () => { const fd = N.sys('open')('/proc/self/statm', 0x80000, 0); if (fd < 0) return 0; const n = N.sys('read')(fd, statb, 199); N.sys('close')(fd); return +N.text(statb, 0, n, 1).split(' ')[1] * 4096 };
const hr = N.bind('process_methods').hrtimeBuffer;
const hrBig = new BigInt64Array(hr.buffer, 0, 1);
const ppid = () => C('getppid')();
const wrapNames = { __proto__: null, Pipe: 'PipeWrap', TTY: 'TTYWrap', UDP: 'UDPWrap', Process: 'ProcessWrap', Signal: 'SignalWrap', FSEvent: 'FSEventWrap' };
// What Node has as work or as a query is no request to it.
const asked = () => [...N.requests].filter((r) => !/^(Zlib|Brotli|Zstd|QueryReqWrap)|Job$/.test(r.constructor.name));
const names = () => { const l = []; for (const h of new Set([...N.wraps, ...N.handles])) if (h.isRef()) l.push(h.resourceName ?? wrapNames[h.constructor.name] ?? h.constructor.name); return l };
N.define('process_methods', {
  hrtime() { const t = N.hr(), s = Math.floor(t / 1e9); hr[0] = Math.floor(s / 0x100000000); hr[1] = s >>> 0; hr[2] = t % 1e9 },
  hrtimeBigInt() { hrBig[0] = BigInt(N.hr()) },
  _debugProcess(pid) { const r = sys('kill')(pid, 10); if (r < 0) throw N.uvError(r, 'kill') }, _debugEnd() { N.agent?.stop() }, abort() { C('abort')() }, causeSegfault() { C('raise')(11) },
  chdir(d) { N.permit('FileSystemRead', String(d)); const r = sys('chdir')(d); if (r < 0) throw N.uvError(r, 'chdir', undefined, cwd(), d) }, cwd,
  umask(m) { if (m === undefined) { const old = umask(0); umask(old); return old } return umask(m) },
  // What starting up left behind is not the program's.
  memoryUsage(f) { if (%%collections() === 0 || N.v8flags.includes('--predictable-gc-schedule')) N.collect(); const [used] = %%memory(); f[0] = statm(); f[1] = used * 1.5; f[2] = used; f[3] = 1e6 + %%bufferBytes(); f[4] = %%bufferBytes(); }, rss: statm,
  constrainedMemory: () => { try { const s = %%readFile('/sys/fs/cgroup/memory.max', true).trim(); return s === 'max' ? 0 : +s } catch { return 0 } },
  availableMemory: () => { try { return +/MemAvailable:\s+(\d+)/.exec(%%readFile('/proc/meminfo', true))[1] * 1024 } catch { return 0 } },
  cpuUsage(f) { const d = usage(0); f[0] = long(d, 0) * 1e6 + long(d, 1); f[1] = long(d, 2) * 1e6 + long(d, 3) },
  threadCpuUsage(f) { const [u, s] = N.threadTimes(); f[0] = u; f[1] = s },
  resourceUsage(f) { const d = usage(0); f[0] = long(d, 0) * 1e6 + long(d, 1); f[1] = long(d, 2) * 1e6 + long(d, 3); for (let i = 0; i < 14; i++) f[i + 2] = long(d, i + 4) },
  _getActiveRequests: asked, _getActiveHandles: () => [...new Set([...N.wraps, ...N.handles])].filter((h) => h.isRef()).map((h) => h[N.owner] ?? h),
  getActiveResourcesInfo: () => [...asked().map((r) => r.resourceName ?? r.constructor.name), ...names(), ...Array(N.bind('timers').timeoutInfo[0]).fill('Timeout'), ...Array(N.bind('timers').immediateInfo[1]).fill('Immediate')],
  _kill: (pid, sig) => { const me = N.C('getpid')(); if (sig > 0 && (pid === 0 || pid === -1 || pid === me || pid === -me)) { if (N.hears?.(sig)) N.sentSelf(sig); else N.atExit?.() } return sys('kill')(pid, sig) }, _rawDebug(s) { N.stderr(s + '\n') },
  reallyExit(code) { N.traceExit(code); N.exit(code ?? N.exitCode()) },
  uptime: () => (N.bind('performance'), (N.hr() - N.t0) / 1e9),
  execve(path, args, envs) { N.permit('ChildProcess', path); N.execve(path, args, envs) },
  // The system's loader says what is wrong with a file. One it takes was made for V8, or for the interface to it: `v8api.js` and `napi.js`.
  dlopen(module, name, flags) {
    if (N.option('--addons') === false) throw N.codeError(Error, 'ERR_DLOPEN_DISABLED', 'Cannot load native addon because loading addons is disabled.');
    if (arguments.length < 2) throw N.codeError(TypeError, 'ERR_MISSING_ARGS', 'process.dlopen needs at least 2 arguments'); const { exports } = Object(module); if (exports === undefined || exports === null) throw new TypeError('Cannot convert undefined or null to object');
    N.shim(); N.uvLoop(); N.C('dlerror')(); const b = N.view(32), fail = (m) => { throw N.codeError(Error, 'ERR_DLOPEN_FAILED', m) };
    if (N.C('vein_open', 'libvein.so')(String(name), flags === undefined ? 1 : flags | 0, b)) fail(N.cstr(N.C('dlerror')()) ?? `${name}: cannot open shared object file`);
    const [handle, made, kind, fresh] = [0, 8, 16, 24].map((i) => N.get64(b.dv, i)), kept = (N.addons ??= []).push(handle), find = (s) => N.C('dlsym')(handle, s);
    const abi = +process.versions.modules, ours = () => { const f = find(`node_register_module_v${abi}`); if (f) N.need('v8api'), N.startV8(f, module, exports, 0, false); return !!f };
    if (kind === 2 && fresh && !%%peek(made + 32, 8) && N.option('--force-context-aware')) { N.C('dlclose')(handle); throw N.codeError(Error, 'ERR_NON_CONTEXT_AWARE_DISABLED', 'Loading non context-aware native addons has been disabled') }
    if (!fresh && ours()) return;
    if (kind === 2 && (fresh || %%peek(made + 32, 8))) {
      const version = %%peek(made, 4) | 0;
      if (version !== abi && version !== -1) { if (ours()) return; N.C('dlclose')(handle); fail(`The module '${name}'\nwas compiled against a different Node.js version using\nNODE_MODULE_VERSION ${version}. This version of Node.js requires\nNODE_MODULE_VERSION ${abi}. Please try re-compiling or re-installing\nthe module (for instance, using \`npm rebuild\` or \`npm install\`).`) }
      const f = %%peek(made + 32, 8), old = %%peek(made + 24, 8); if (!f && !old) { N.C('dlclose')(handle); fail('Module has no declared entry point.') }
      return N.need('v8api'), N.startV8(f || old, module, exports, %%peek(made + 48, 8), !f);
    }
    if (kind === 1) return N.need('napi'), N.startNapi(%%peek(made + 16, 8), module, exports, 8);
    const init = find('napi_register_module_v1'), version = init && find('node_api_module_get_api_version_v1');
    if (init) return N.need('napi'), N.startNapi(init, module, exports, version ? N.callAt(version, []) : 8);
    N.C('dlclose')(handle); fail(`Module did not self-register: '${name}'.`);
  },
  loadEnvFile(path = '.env') { N.permit('FileSystemRead', path); const { parseEnv } = N.bind('util'); let text; try { text = %%readFile(path, true) } catch { throw N.uvError(UV.ENOENT, 'open', undefined, path) } const o = parseEnv(text); for (const k in o) if (!(k in env)) process.env[k] = o[k] },
  setEmitWarningSync(f) { N.emitWarningSync = f }, resetStdioForTesting() {},
  patchProcessObject(process) {
    Object.defineProperty(process, 'title', { get: () => title, set: N.worker ? () => {} : (v) => { title = N.retitle(String(v)); N.titled?.(title) }, enumerable: true, configurable: true });
    process.argv = [argv0(), ...N.rest]; process.execArgv = N.execArgv.slice();
    process.versions; process.env = N.processEnv;
    Object.defineProperty(process, 'pid', { value: C('getpid')(), writable: false, enumerable: true, configurable: true });
    Object.defineProperty(process, 'ppid', { get: ppid, enumerable: true, configurable: false });
    process.execPath = N.execPath;
    let port = N.actualPort ?? N.option('--inspect-port')?.port ?? 9229;
    Object.defineProperty(process, 'debugPort', { get: () => port, set(v) { if (N.worker) return; const n = v | 0; if (n !== 0 && n < 1024 || n > 65535) throw N.codeError(RangeError, 'ERR_OUT_OF_RANGE', 'process.debugPort must be 0 or in range 1024 to 65535'); port = n }, enumerable: true, configurable: true }); N.debugPort = (n) => { port = n };
  },
});
N.processEnv = N.makeEnv(env, !given || !!given.shared && r8(24) === 1);
process.env = N.processEnv;
N.title = () => title;
// Other programs see the title where the arguments were, as far as there is room.
let room;
N.retitle = (t) => {
  if (!room) { let s = ''; try { s = %%readFile('/proc/self/stat', true) } catch {} const f = s.slice(s.lastIndexOf(')') + 2).split(' '); room = [+f[45] || 0, (+f[46] || 0) - (+f[45] || 0)] }
  let b = N.bytes(t); const [at, size] = room; if (b.length >= size) b = b.slice(0, Math.max(0, size - 1));
  if (size > 0) { const all = new Uint8Array(size); all.set(b); C('memcpy')(at, all, size) }
  const s = N.text(b); C('prctl')(15, s.slice(0, 15)); return s;
};
const naming = () => { if (!given) title = argv0(); if (N.option('--title')) title = N.retitle(N.option('--title')) }; naming();
N.execve = (path, args, envs) => {
  const list = (l) => { const keep = l.map((s) => { const b = N.bytes(s), z = new Uint8Array(b.length + 1); z.set(b); return z }), t = new BigUint64Array(l.length + 1); keep.forEach((b, i) => { t[i] = BigInt(N.addr(b)) }); t.keep = keep; return t };
  for (const fd of [0, 1, 2]) C('fcntl')(fd, 2, 0);
  const r = sys('execve')(path, list(args), list(envs)); N.stderr(`process.execve failed with error code ${N.errName(r)}\n${new Error().stack.split('\n').slice(1).join('\n')}\n`); C('abort')();
};

const ids = (name) => () => C(name)();
const passwd = (name, group) => { if (typeof name === 'number') return name; const buf = N.view(4096), rec = N.view(64), out = N.view(8); C(group ? 'getgrnam_r' : 'getpwnam_r')(name, rec, buf, 4096, out); return out.dv.getBigUint64(0, true) ? rec.dv.getUint32(16, true) : -1 };
// As `ErrnoException` words it.
N.errnoError = (n, syscall) => { const code = N.errName(-n), e = new Error(`${code}, ${N.cstr(C('strerror')(n))}`); e.errno = n; e.code = code; e.syscall = syscall; return e };
const setter = (name, group) => (v) => { const id = passwd(v, group); if (id === -1) return 1; const r = sys(name)(id); if (r < 0) throw N.errnoError(-r, name); return 0 };
N.define('credentials', {
  safeGetenv: (k) => { N.traceEnv?.(`get "${k}"`); return env[k] }, getTempDir: () => { let d = env.TMPDIR || env.TMP || env.TEMP || '/tmp'; if (d.length > 1 && d.endsWith('/')) d = d.slice(0, -1); return d }, implementsPosixCredentials: true,
  getuid: ids('getuid'), geteuid: ids('geteuid'), getgid: ids('getgid'), getegid: ids('getegid'),
  getgroups() { const b = N.view(4 * 1024), n = C('getgroups')(1024, b), l = []; for (let i = 0; i < n; i++) l.push(b.dv.getUint32(i * 4, true)); const e = C('getegid')(); if (!l.includes(e)) l.push(e); return l },
  initgroups(user, extra) { let name = user; if (typeof user === 'number') { const buf = N.view(4096), rec = N.view(64), out = N.view(8); C('getpwuid_r')(user, rec, buf, 4096, out); if (!out.dv.getBigUint64(0, true)) return 1; name = N.cstr(Number(rec.dv.getBigUint64(0, true))) } const g = passwd(extra, true); if (g === -1) return 2; const r = sys('initgroups')(name, g); if (r < 0) throw N.uvError(r, 'initgroups') },
  setegid: setter('setegid', true), seteuid: setter('seteuid'), setgid: setter('setgid', true), setuid: setter('setuid'),
  setgroups(l) { const b = N.view(4 * l.length || 4); for (let i = 0; i < l.length; i++) { const g = passwd(l[i], true); if (g === -1) return i + 1; b.dv.setUint32(i * 4, g, true) } const r = sys('setgroups')(l.length, b); if (r < 0) throw N.errnoError(-r, 'setgroups'); return 0 },
});

// Which of Node's entry points runs.
N.start = (run) => {
  const o = N.option, rest = N.rest, first = rest[0];
  if (N.env.NODE_V8_COVERAGE || o('--experimental-test-coverage') || o('--cpu-prof') || o('--heap-prof') || N.v8flags.includes('--prof')) N.inspector().begin();
  if (N.worker && N.line) {
    const wait = N.waitWorkers; N.line.send('started', wait);
    if (wait) o('--inspect-brk') || (N.options['--inspect-brk'] = true);
    if (wait || o('--inspect-brk') || o('--inspect-wait')) N.inspector().wait();
  }
  if (N.worker) return N.inside(1, 0, {}, () => run('internal/main/worker_thread'), true);
  // The one that only starts others leaves the debugger to them.
  const alone = !o('--watch') && (!o('--test') || o('--test-isolation') === 'none');
  if (!N.worker) { if (alone && o('--inspect') && first !== 'inspect' && !N.permits) { N.inspector().start(N.inspectPort.host, N.inspectPort.port) } if (o('--inspect-brk') || o('--inspect-wait') || o('--inspect-brk-node')) if (N.agent?.listening()) N.agent.wait(); if (!o('--disable-sigusr1') && !N.permits) { N.need('proc'); N.onDebugSignal(() => { if (alone) N.inspector().start(N.inspectPort.host, N.inspectPort.port) }) } }
  if (N.permits && (o('--inspect-brk') || o('--inspect-wait'))) N.guard(() => N.permit('Inspector', 'WaitForConnect'));
  if (o('--inspect-brk-node')) N.agent?.pauseNext('Break at bootstrap', true);
  const go = (id) => { N.inside(1, 0, {}, () => run('internal/main/' + id), true) };
  if (o('--security-revert')?.length) { N.stderr(`${N.execPath}: Error: Attempt to revert an unknown CVE [${o('--security-revert')[0]}]\n`); N.exitWith(12) }
  if (o('--version')) { N.out(process.version + '\n'); N.exitWith(0) }
  if (o('--v8-options')) { N.out(spec.help['--v8-options']); N.exitWith(0) }
  if (o('--completion-bash')) { N.out(spec.help['--completion-bash']); N.exitWith(0) }
  const bad = (m) => { N.stderr(`${N.execPath}: ${m}\n`); N.exitWith(9) };
  if (o('--check') && (N.hasEval || o('--force-repl'))) bad('either --check or --eval can be used, not both');
  if (o('--print') && N.wantPrint && !N.hasEval && rest.length) { N.options['--eval'] = rest.shift(); N.hasEval = true }
  if (N.hasEval && o('--test')) bad('either --test or --eval can be used, not both');
  if (N.runMain?.()) return; const job = N.job(); if (job?.from) return;
  if (job) return N.inside(1, 0, {}, () => { const [,, start] = run('internal/main/embedding'); if (!job.build) return start(job.code); try { start(job.code) } catch (e) { if (%%exiting()) throw e; N.fatal(e) } }, true);
  if (N.sea?.active()) return N.inside(1, 0, {}, () => { const [,, start] = run('internal/main/embedding'); const { code } = N.sea.open(); if (N.option('--inspect-brk')) N.bind('inspector').callAndPauseOnStart(start, undefined, code); else start(code) }, true);
  if (o('--build-snapshot') && N.noBuilder) return;
  if (first === 'inspect' && !o('--test')) return go('inspect');
  if (o('--help')) return go('print_help');
  if (o('--prof-process')) return go('prof_process');
  if (N.hasEval && !o('--interactive')) return go('eval_string');
  if (o('--build-snapshot')) return N.inside(1, 0, {}, () => { const cjs = run('internal/main/mksnapshot')[2]; try { cjs(N.builderSource) } catch (e) { if (%%exiting()) throw e; N.thrown = %%thrown(); const a = N.arrowOf(e)?.replace(/\n$/, ""); N.stderr(`${a ? a + '\n' : ''}${e?.stack ?? String(e)}\n`); N.exit(1) } }, true);
  if (o('--check')) return go('check_syntax');
  if (o('--run')) { N.need('task_runner'); return N.runScript(o('--run'), N.dashdash ? rest : []) }
  if (o('--test')) return go('test_runner');
  if (o('--watch') || o('--watch-path').length) return go('watch_mode');
  if (rest[0] && rest[0] !== '-') return go('run_main_module');
  if (o('--interactive') || N.isatty(0)) return go('repl');
  go('eval_stdin');
};
N.isatty = (fd) => C('isatty')(fd) === 1;
N.out = (s) => { const b = N.bytes(s); let at = 0; while (at < b.length) { const n = C('write')(1, b.subarray(at), b.length - at); if (n <= 0) break; at += n } };
