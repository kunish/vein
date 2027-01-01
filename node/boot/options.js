// The command line, read as `src/node_options.cc` does: Node's options before the script, everything else after it.
const { spec } = N, o = spec.options;
const infos = new Map(o.info.options.v), aliases = new Map(o.info.aliases.v), v8 = new Set(o.v8);
const values = N.options = { __proto__: null };
for (const k in o.values) values[k] = N.revive(o.values[k]);
const [BOOL, INT, UINT, STRING, HOST, LIST] = [2, 3, 4, 5, 6, 7];
const node = 'node';
const canon = (s) => s.replace(/_/g, '-');
const set = (name, v) => { values[name] = v; if (typeof v === 'boolean') values[name.startsWith('--no-') ? '--' + name.slice(5) : '--no-' + name.slice(2)] = !v };
for (const k of ["--inspect-brk", "--inspect-wait", "--inspect-brk-node"]) o.implies[k] = { ...o.implies[k], "--inspect": true, "--no-inspect": false, ...k === "--inspect-brk-node" && { "--inspect-brk": true } };
// `Implies` and `ImpliesNot` of the source, for what already is so by itself and shows no difference.
for (const [a, b, v] of [['--inspect-brk', '--inspect', true], ['--inspect-brk-node', '--inspect', true], ['--inspect-wait', '--inspect', true], ['--env-file', '[has_env_file_string]', true], ['--env-file-if-exists', '[has_env_file_string]', true], ['--trace-env-js-stack', '--trace-env', true], ['--trace-env-native-stack', '--trace-env', true], ['--watch-path', '--watch', true], ['--eval', '[has_eval_string]', true], ['--experimental-strip-types', '--experimental-detect-module', true], ['--experimental-transform-types', '--experimental-strip-types', true], ['--experimental-transform-types', '--enable-source-maps', true], ['--report-signal', '--report-on-signal', true], ['--experimental-shadow-realm', '--harmony-shadow-realm', true], ['--harmony-shadow-realm', '--experimental-shadow-realm', true], ['--no-harmony-shadow-realm', '--experimental-shadow-realm', false], ['--build-snapshot-config', '--build-snapshot', true], ['--use-openssl-ca', '[ssl_openssl_cert_store]', true], ['--use-bundled-ca', '[ssl_openssl_cert_store]', false], ['--node-memory-debug', '--debug-arraybuffer-allocations', true], ['--node-memory-debug', '--verify-base-objects', true]]) { const not = b.startsWith('--no-') ? '--' + b.slice(5) : '--no-' + b.slice(2); o.implies[a] = { ...o.implies[a], [b]: v, [not]: !v } }
const imply = (flag) => { const d = o.implies[flag]; if (d) for (const k in d) values[k] = d[k] };
N.v8flags = [];
N.forgetOptions = () => { for (const k in values) delete values[k]; for (const k in o.values) values[k] = N.revive(o.values[k]); N.v8flags.length = 0; N.given = undefined; N.dashdash = N.hasEval = N.evalForced = N.wantPrint = N.exposeGc = false };
const errors = [];
for (const k of ['--debug', '--debug-brk']) { infos.set(k, { ...infos.get('--check'), helpText: '', envVarSettings: 1 }) }
// Options of the process as a whole, which a worker can not have for itself.
const whole = new Set('--expose-gc --completion-bash --debug-arraybuffer-allocations --disable-proto --enable-fips --experimental-sea-config --force-fips --help --icu-data-dir --node-memory-debug --node-snapshot --openssl-config --openssl-legacy-provider --openssl-shared-config --report-compact --report-dir --report-filename --report-on-fatalerror --run --secure-heap --secure-heap-min --security-revert --snapshot-blob --title --tls-cipher-list --trace-event-categories --trace-event-file-pattern --trace-sigint --use-bundled-ca --use-largepages --use-openssl-ca --use-system-ca --v8-options --v8-pool-size --zero-fill-buffers [ssl_openssl_cert_store]'.split(' ')), defaults = { ...values };
N.ownDefaults = () => { for (const k in values) { const yes = k.startsWith('--no-') ? '--' + k.slice(5) : k; if (!whole.has(k) && !whole.has(yes)) { if (k in defaults) values[k] = defaults[k]; else delete values[k] } } };
// With `foreign`, reads options for a worker, and notes there what it can not have.
N.parseOptions = (args, fromEnv, errors, foreign) => {
  // What an alias put in place of an option was not written by anyone.
  const used = []; let made = 0; const take = () => { if (made) { made--; return [args.shift(), false] } return [args.shift(), true] };
  while (args.length) {
    let arg = args[0];
    if (arg.length < 2 || arg[0] !== '-') { if (fromEnv) { errors.push(`${arg} is not allowed in NODE_OPTIONS`); return used } break }
    const [, mine] = take();
    if (arg === '--') { if (fromEnv) { errors.push('-- is not allowed in NODE_OPTIONS'); return used } N.dashdash = true; break }
    const written = arg;
    let name = arg, value;
    const eq = arg.startsWith('--') ? arg.indexOf('=') : -1;
    if (eq > 0) { name = arg.slice(0, eq); value = arg.slice(eq + 1) }
    if (name.startsWith('--')) name = '--' + canon(name.slice(2));
    const original = value === undefined ? name : name + '=';
    // Short names and old names stand for others, maybe several.
    for (let i = 0; i < 10; i++) {
      if ((name === '--debug' || name === '--debug-brk') && value !== undefined) value = undefined; const more = aliases.get(value !== undefined ? name + '=' : name) ?? (value === undefined && args.length && !args[0].startsWith('-') ? aliases.get(name + ' <arg>') : undefined) ?? aliases.get(name);
      if (!more) break;
      const before = name; name = more[0]; if (more.length > 1) { args.unshift(...more.slice(1)); made += more.length - 1 }
      if (more.length > 1 && value !== undefined && more[0] === '--inspect-port') { args.unshift(...[]) ; break }
      if (name === before) break;
    }
    let no = false, info = infos.get(name);
    if (!info && name.startsWith('--no-') && infos.has('--' + name.slice(5))) { no = true; name = '--' + name.slice(5); info = infos.get(name) }
    const bad = () => { errors.push(fromEnv && info ? `${written} is not allowed in NODE_OPTIONS` : `bad option: ${written}`) };
    if (foreign && !(fromEnv && name === '--expose-gc') && (!info && !(fromEnv && /^--(stack-trace-limit|max-|abort-|interpreted|perf-|jitless|huge)/.test(name)) || info && (whole.has(name) || !fromEnv && info.type === 1))) { foreign.push(written); continue }
    if (!info) {
      const plain = name.startsWith('--no-') ? '--' + name.slice(5) : name;
      if (name.startsWith('--') && (v8.has(name) || v8.has(plain) || v8.has('--no-' + name.slice(2)) || /^--no[a-z]/.test(name) && v8.has('--' + name.slice(4)))) { if (fromEnv && !/^--(stack-trace-limit|expose[-_]gc|max-|interpreted|perf-)/.test(name)) { errors.push(`${written} is not allowed in NODE_OPTIONS`); return used } N.v8flags.push(written); if (mine) used.push(written); continue }
      if (fromEnv) errors.push(`${written} is not allowed in NODE_OPTIONS`); else bad();
      return used;
    }
    if (fromEnv && info.envVarSettings === 1) { errors.push(`${written} is not allowed in NODE_OPTIONS`); return used }
    if (no && info.type !== BOOL && info.type !== 0) { if (info.type === 1) { N.v8flags.push(written); if (mine) used.push(written); continue } errors.push(`${written} is an invalid negation because it is not a boolean option`); return used }
    if (mine) used.push(written);
    if (info.type === 0) continue;
    if (info.type === 1) { N.v8flags.push(value === undefined ? name : `${name}=${value}`); set(name, true); continue }
    if (info.type === BOOL) {
      (N.given ??= new Set()).add(name); set(name, !no); imply(no ? '--no-' + name.slice(2) : name); continue;
    }
    if (value === undefined) {
      const optional = false;
      if (!args.length || (args[0].startsWith('-') && args[0].length > 1 && !(args[0][0] === '\\' ))) { if (!optional) { errors.push(`${original} requires an argument`); return used } }
      const [v, real] = take(); value = v; if (real) used.push(value);
      if (value.startsWith('\\-')) value = value.slice(1);
    } else if (value === '') { errors.push(`${original} requires an argument`); return used }
    switch (info.type) {
      case INT: case UINT: values[name] = parseInt(value, 10) || 0; break;
      case STRING: values[name] = value; imply(name); break;
      case LIST: values[name] = [...values[name] ?? [], value]; break;
      case HOST: { const was = values[name] ?? { host: '127.0.0.1', port: 9229 }; const m = /^\[(.*)\](?::(\d+))?$/.exec(value) ?? /^([^:]*)(?::(\d+))?$/.exec(value); let host = m?.[1], port = m?.[2]; if (port === undefined && /^\d+$/.test(host)) { port = host; host = undefined } if (port !== undefined && port !== '0' && (+port < 1024 || +port > 65535)) { errors.push(`must be 0 or in range 1024 to 65535.`); return used } values[name] = { host: host || was.host, port: port === undefined ? was.port : +port }; break }
    }
    (N.given ??= new Set()).add(name);
    if (name === '--eval') { N.hasEval = true; N.evalForced = true } 
    if (name === '--print' ) N.wantPrint = true;
  }
  return used;
};
// NODE_OPTIONS is split at spaces, with quotes and backslashes.
N.splitOptions = (text) => {
  const out = []; let cur = '', inside = false, open = false;
  for (let i = 0; i < text.length; i++) {
    let c = text[i];
    if (c === '\\' && inside) { if (i + 1 === text.length) return null; c = text[++i] } else if (c === ' ' && !inside) { if (open) out.push(cur); cur = ''; open = false; continue } else if (c === '"') { inside = !inside; open = true; continue }
    cur += c; open = true;
  }
  if (inside) return null;
  if (open) out.push(cur);
  return out;
};
N.option = (name) => values[name];
N.optionInfo = (name) => infos.get(name);
// What the options say about each other.
N.checkOptions = (errors, rest) => {
  const v = (n) => values[n], both = (a, b) => errors.push(`either ${a} or ${b} can be used, not both`), power = (n) => (BigInt(n) & BigInt(n) - 1n) !== 0n;
  if (v('--debug') || v('--debug-brk')) errors.push('[DEP0062]: `node --debug` and `node --debug-brk` are invalid. Please use `node --inspect` and `node --inspect-brk` instead.');
  if (v('--use-openssl-ca') && v('--use-bundled-ca')) both('--use-openssl-ca', '--use-bundled-ca');
  if (v('--secure-heap') >= 2) { const n = Number(v('--secure-heap')); if (power(n)) errors.push('--secure-heap must be a power of 2'); const m = values['--secure-heap-min'] = Math.max(2, Math.min(n, Number(v('--secure-heap-min')), 0x7fffffff)); if (power(m)) errors.push('--secure-heap-min must be a power of 2') }
  if (v('--use-largepages') && !['off', 'on', 'silent'].includes(v('--use-largepages'))) errors.push('invalid value for --use-largepages');
  const pct = v('--max-old-space-size-percentage'); if (pct) { const p = /^\s*[-+]?[\d.]+(e[-+]?\d+)?$/i.test(pct) ? Number(pct) : NaN; if (!(p > 0 && p <= 100)) errors.push(`--max-old-space-size-percentage must be greater than 0 and up to 100. Got: ${pct}`) }
  if (v('--input-type') && !['commonjs', 'module', 'commonjs-typescript', 'module-typescript'].includes(v('--input-type'))) errors.push('--input-type must be "module","commonjs", "module-typescript" or "commonjs-typescript"');
  if (v('--experimental-default-type') && !['commonjs', 'module'].includes(v('--experimental-default-type'))) errors.push('--experimental-default-type must be "module" or "commonjs"');
  const check = v('--check'), evals = v('[has_eval_string]'), repl = v('--interactive'), test = v('--test'); if (check && evals) both('--check', '--eval');
  if (v('--unhandled-rejections') && !['warn-with-error-code', 'throw', 'strict', 'warn', 'none'].includes(v('--unhandled-rejections'))) errors.push('invalid value for --unhandled-rejections');
  if (v('--tls-min-v1.3') && v('--tls-max-v1.2')) both('--tls-min-v1.3', '--tls-max-v1.2'); if (v('--heapsnapshot-near-heap-limit') < 0) errors.push('--heapsnapshot-near-heap-limit must not be negative');
  if (v('--trace-require-module') && !['all', 'no-node-modules'].includes(v('--trace-require-module'))) errors.push('invalid value for --trace-require-module');
  if (test) { if (!['none', 'process'].includes(v('--test-isolation') ?? 'process')) errors.push('invalid value for --experimental-test-isolation'); if (check) both('--test', '--check'); if (evals) both('--test', '--eval'); if (repl) both('--test', '--interactive'); if (v('--watch-path')?.length) errors.push('--watch-path cannot be used in combination with --test') }
  if (v('--watch')) { if (check) both('--watch', '--check'); else if (evals) both('--watch', '--eval'); else if (repl) both('--watch', '--interactive'); else if (v('--test-force-exit')) both('--watch', '--test-force-exit'); else if (!test && !rest.length) errors.push('--watch requires specifying a file') }
  for (const [kind, more] of [['cpu-prof', ['name', 'dir', 'interval']], ['heap-prof', ['name', 'dir', 'interval']]]) if (!v(`--${kind}`)) for (const m of more) if (v(`--${kind}-${m}`) !== undefined && v(`--${kind}-${m}`) !== '' && !(m === 'interval' && +v(`--${kind}-${m}`) === (kind === 'cpu-prof' ? 1000 : 524288)) && N.given?.has(`--${kind}-${m}`)) errors.push(`--${kind}-${m} must be used with --${kind}`);
};
const info = () => {
  const options = new Map(infos), a = new Map(aliases);
  Object.setPrototypeOf(options, N.primordials.SafeMap?.prototype ?? Map.prototype);
  return { options, aliases: a };
};
N.define('options', {
  getCLIOptionsValues: () => { const c = { __proto__: null }; for (const k in values) c[k] = values[k]; return c }, getCLIOptionsInfo: info,
  getEmbedderOptions: () => ({ shouldNotRegisterESMLoader: false, noGlobalSearchPaths: false, noBrowserGlobals: false, hasEmbedderPreload: false }),
  getEnvOptionsInputType: () => new Map(o.envTypes.v),
});
const c = N.bind('config'); c.getDefaultLocale = () => 'en-US'; 
