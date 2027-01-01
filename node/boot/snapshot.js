// Startup snapshots (`src/node_snapshotable.cc`): a program is run to its end, then the whole machine goes into a file, and another
// process goes on from there.
const { sys } = N, B = N.bind('mksnapshot'), building = B.isBuildingSnapshotBuffer;
const MAGIC = 'vein snapshot 1\n', FAILED = 14;
const say = (code, s) => { N.stderr(s); N.exitWith(code) };
// V8 refuses a snapshot made with another language than it is asked for.
const language = () => N.v8flags.filter((f) => /^--(no-)?(harmony|js)[-_]?/.test(f)).map((f) => f.replace(/_/g, '-')).sort().join(' ');
let onSerialize, onDeserialize, main, path, asSource, withCache = true;
N.define('mksnapshot', {
  setSerializeCallback(f) { onSerialize = f }, setDeserializeCallback(f) { onDeserialize = f }, setDeserializeMainFunction(f) { main = f },
  compileSerializeMain: (name, code) => (N.bind('contextify'), N.compile(undefined, code, name, ['require', '__filename', '__dirname'], 0, 0)),
});

const readConfig = (file) => {
  let text; const fd = sys('open')(file, 0x80000, 0);
  if (fd < 0) say(1, `Cannot read snapshot configuration from ${file}: ${N.errors.get(fd)?.[1]}\n`); sys('close')(fd);
  try { text = JSON.parse(%%readFile(file, true)); if (typeof text !== 'object' || text === null) throw 0 } catch { say(1, `Cannot parse JSON from ${file}\n`) }
  if ('builder' in text && (typeof text.builder !== 'string' || !text.builder) || !('builder' in text)) say(1, `"builder" field of ${file} is not a non-empty string\n`);
  if ('withoutCodeCache' in text) { if (typeof text.withoutCodeCache !== 'boolean') say(1, `"withoutCodeCache" field of ${file} is not a boolean\n`); withCache = !text.withoutCodeCache }
  return text.builder;
};
// Before the library starts: whether this process makes a snapshot, or becomes one.
N.snapshotFirst = () => {
  const o = N.option, blob = o('--snapshot-blob');
  if (o('--build-snapshot')) {
    const config = o('--build-snapshot-config'); if (config) N.rest.unshift(readConfig(config));
    building[0] = 1; path = blob || 'snapshot.blob'; const first = N.rest[0];
    if (first === 'node:generate_default_snapshot_source') { asSource = true; path = 'snapshot.cc'; N.noBuilder = true } else if (first === 'node:embedded_snapshot_main' || first === 'node:generate_default_snapshot') N.noBuilder = true;
    else { try { N.builderSource = %%readFile(first, true) } catch { const fd = sys('open')(first, 0x80000, 0); say(1, `Cannot read builder script ${first} for building snapshot. ${N.errName(fd)}: ${N.errors.get(fd)?.[1]}\n`) } }
    return;
  }
  accept(blob); %%restore(blob); N.exitWith(0);
};
// Whether this process can become what is there.
const accept = (blob, from = 0) => {
  const fd = sys('open')(blob, 0x80000, 0); if (fd < 0) say(FAILED, `Cannot open ${blob}`);
  const b = new Uint8Array(4096), n = Number(N.C('pread')(fd, b, 4096, from)), head = N.text(b, 0, Math.max(0, n), 4); sys('close')(fd);
  if (!head.startsWith(MAGIC)) say(FAILED, `Failed to load the startup snapshot because ${blob} is not one\n`);
  const was = JSON.parse(head.slice(MAGIC.length, head.indexOf('\n', MAGIC.length))), now = facts();
  for (const [k, what] of [['version', 'Node.js version'], ['arch', 'architecture'], ['platform', 'platform'], ['engine', 'engine'], ['flags', 'flags']]) if (was[k] !== now[k]) say(FAILED, `Failed to load the startup snapshot because it was built with ${what} ${was[k] || '(none)'} and the current ${what} is ${now[k] || '(none)'}.\n`);
};
N.becomeProgram = () => { const [from, size] = N.sea.open().snapshot, blob = '/proc/self/exe'; accept(blob, from); %%restore(blob, from, size); N.exitWith(0) };
N.snapshotJob = (j) => { if (j.from) { accept(j.from); %%restore(j.from); N.exitWith(0) } building[0] = 1; path = j.build; withCache = !j.withoutCodeCache };
const facts = () => ({ version: N.spec.process.version, arch: N.spec.process.arch, platform: 'linux', engine: `${%%stat(N.home + '/bin/node')?.mtime ?? 0}`, flags: language() });

// The program is over: what it left to be called is called, which may make it go on.
N.hasMain = () => !!main;
// The same for a program that goes into an executable: `before` gives what the snapshot is put behind.
let framed; N.snapshotFor = (o) => { framed = o; building[0] = 1; path = o.path; N.builderSource = o.code };
N.serialize = () => { if (building[0] && onSerialize) { const f = onSerialize; N.inside(0, 0, N.process, () => f()) } };
// The entry points a process that goes on will need, compiled already.
const READY = ['run_main_module', 'eval_string', 'eval_stdin', 'check_syntax', 'print_help', 'repl', 'test_runner', 'watch_mode'].map((s) => 'internal/main/' + s);
N.building = () => building[0] === 1;
N.leave = (code) => {
  if (code) return; building[0] = 0; onSerialize = undefined;
  N.codeCache = { __proto__: null }; let n = 0; if (withCache) for (const id of READY) { N.codeCache[id] = N.builtin(id); n++ }
  N.readied = n; if (asSource) N.calm(); 
  if (framed) { const b = framed.before(), fd = sys('open')(path, 0x80241, 0o644); if (fd < 0) say(1, `Cannot write output to ${path}:${N.errors.get(fd)?.[1]}\n`); sys('write')(fd, b, b.length); sys('close')(fd) }
  %%snapshot(path, JSON.stringify(facts()), asSource ? 1 : 0, !!framed);
};
N.onRevive(() => { N.debug('code_cache')?.(`snapshot contains ${N.readied} code cache`) });
N.runMain = () => { if (!main) return false; const f = main; main = undefined; N.inside(1, 0, {}, f, true); return true };
