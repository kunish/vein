// Runs the tests of the Node repository with an engine, the way its tools/test.py does.
//   node tools/node_tests.mjs <engine> <node repository> [suite/filter ...] [--out file] [--jobs n] [--only file]
// A test that skips itself is counted as skipped, never as passed.
import { spawn } from 'node:child_process'
import { openSync, closeSync, readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync, rmSync, realpathSync } from 'node:fs'
import { join, resolve, basename } from 'node:path'
import { availableParallelism, tmpdir } from 'node:os'

const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf(n); return i < 0 ? d : args.splice(i, 2)[1] }
const outFile = opt('--out'), jobs = +opt('--jobs', availableParallelism()), only = opt('--only'), limit = +opt('--timeout', 30) * 1000, sample = +opt('--sample', 1)
const engine = realpathSync(args.shift()), root = resolve(args.shift()), filters = args.length ? args : ['parallel/', 'sequential/', 'es-module/', 'async-hooks/', 'module-hooks/', 'known_issues/', 'pummel/', 'pseudo-tty/', 'message/', 'abort/', 'report/', 'wasi/', 'client-proxy/', 'tick-processor/', 'v8-updates/', 'node-api/', 'js-native-api/', 'addons/', 'message/', 'wpt/', 'sea/', 'doctool/', 'benchmark/', 'internet/', 'sqlite/', 'system-ca/', 'test426/', 'wasm-allocation/', 'embedding/']
const skipsIn = (suite) => { const f = join(root, 'test', suite, suite + '.status'), out = new Set(); if (!existsSync(f)) return out; let on = true
  for (const l of readFileSync(f, 'utf8').split('\n')) { const s = /^\[(.*)\]/.exec(l); if (s) on = s[1] === 'true' || s[1] === '$system==linux' || s[1] === '$arch==x64'; else { const m = /^([\w.-]+)\s*:\s*(.*)/.exec(l); if (on && m && /\bSKIP\b/.test(m[2])) out.add(m[1]) } } return out }
let tests = []
const wanted = only && new Set(readFileSync(only, 'utf8').split(/\s+/).filter(Boolean))
for (const suite of new Set(filters.map((f) => f.split('/')[0]))) {
  const skip = skipsIn(suite), dir = join(root, 'test', suite)
  const walk = (d, rel) => { for (const e of readdirSync(d, { withFileTypes: true })) if (e.isDirectory() && /^(addons|node-api|js-native-api|sqlite)$/.test(suite) && !rel) walk(join(d, e.name), e.name + '/'); else if (suite === 'message' ? /\.m?js$/.test(e.name) : suite === 'pseudo-tty' ? /\.js$/.test(e.name) : rel ? /\.js$/.test(e.name) : /^test-.*\.m?js$/.test(e.name)) { const name = `${suite}/${rel}${e.name}`; if (filters.some((f) => name.startsWith(f) || (f.includes('*') && new RegExp('^' + f.replace(/\*/g, '.*') + '$').test(name))) && (!wanted || wanted.has(name))) tests.push({ name, file: join(d, e.name), off: skip.has(e.name.replace(/\.m?js$/, '')) }) } }
  walk(dir, '')
}
tests.sort((a, b) => a.name < b.name ? -1 : 1); if (sample > 1) tests = tests.filter((_, i) => i % sample === 0)
const base = join(tmpdir(), 'nt' + process.pid); mkdirSync(base, { recursive: true })
// The tests of messages say in a file of their own what has to come out; `*` there stands for anything.
const differs = (t, text) => {
  const lines = (s) => s.split('\n').map((l) => l.trimEnd()).filter((l) => l.trim()), want = lines(readFileSync(t.file.replace(/\.m?js$/, '.out'), 'utf8')), got = lines(text).filter((l) => !/^(==|\*\*)/.test(l))
  for (let i = 0; i < Math.max(want.length, got.length); i++) if (want[i] === undefined || got[i] === undefined || !new RegExp('^' + want[i].replaceAll('%(basename)s', basename(t.file)).replaceAll('%%', '%').replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*') + '$').test(got[i])) return `line ${i + 1}: expected ${want[i] ?? 'nothing'}, got ${got[i] ?? 'nothing'}`
}
const results = [], alone = (t) => /^(sequential|pummel|internet|benchmark|embedding|known_issues|tick-processor|wpt|addons|node-api|js-native-api|sqlite|abort|wasm-allocation)\//.test(t.name)
const run = (t, slot) => new Promise((done) => {
  if (t.off) return done({ name: t.name, result: 'skip', why: 'marked SKIP in the status file' })
  const src = readFileSync(t.file, 'utf8'), flags = /\/\/\s+Flags:(.*)/.exec(src)?.[1].trim().split(/\s+/) ?? [], dir = join(base, 'd' + slot); mkdirSync(dir, { recursive: true })
  const env = { ...process.env, TEST_THREAD_ID: String(slot), TEST_SERIAL_ID: String(slot), TEST_PARALLEL: alone(t) ? '0' : '1', NODE_TEST_DIR: dir, NODE_SKIP_FLAG_CHECK: '', NO_COLOR: undefined, FORCE_COLOR: undefined, NODE_OPTIONS: undefined }
  delete env.NODE_SKIP_FLAG_CHECK
  // A proxy this machine goes through is no part of the tests, but for those that have to get out.
  if (!/^internet\/|versions/.test(t.name)) for (const k in env) if (/proxy/i.test(k) || /^(SSL_CERT_FILE|NODE_EXTRA_CA_CERTS|NODE_PATH)$/.test(k)) delete env[k]
  // Its certificates are to be in the system's store; here they are in a directory of their own instead.
  if (t.name.startsWith('system-ca/') && process.env.SYSTEM_CA_DIR) env.SSL_CERT_DIR = process.env.SYSTEM_CA_DIR
  for (const [, k, v] of (/^\/\/\s+Env:(.*)/m.exec(src)?.[1] ?? '').matchAll(/(\w+)=(\S*)/g)) env[k] = v
  // As with Node's own runner, what a test writes goes to files: a pipe would be one more open thing for it to see.
  const outName = join(base, 'out' + slot), errName = join(base, 'err' + slot), sinks = [outName, errName].map((f) => openSync(f, 'w'))
  const start = Date.now(), tty = t.name.startsWith('pseudo-tty/'), told = tty || t.name.startsWith('message/'), input = tty && t.file.replace(/\.js$/, '.in'), whole = [engine, ...flags, t.file], line = tty ? ['python3', join(root, 'tools/pseudo-tty.py'), ...whole] : t.name.startsWith('wasm-allocation/') ? ['sh', '-c', 'ulimit -v 5242880; exec "$@"', 'sh', ...whole] : whole, child = spawn(line[0], line.slice(1), { env, cwd: root, detached: true, stdio: [input && existsSync(input) ? openSync(input, 'r') : 'ignore', ...sinks] }); for (const f of sinks) closeSync(f); let late = false
  const kill = () => { try { process.kill(-child.pid, 'SIGKILL') } catch {} }
  // The same leave as Node's own runner gives (`GetTimeout` in tools/test.py).
  const timer = setTimeout(() => { late = true; kill() }, limit * (/^(pummel|benchmark)\//.test(t.name) ? 6 : t.name.startsWith('wpt/') ? 12 : 1)); let over = false
  const end = (code, signal) => { if (over) return; over = true; clearTimeout(timer); kill()
    const ms = Date.now() - start, [out, err] = [outName, errName].map((f) => readFileSync(f, 'utf8').slice(0, 40000)), skipped = /^1\.\.0 # Skipped: (.*)/m.exec(out) ?? /^1\.\.0 # Skipped: (.*)/m.exec(err)
    let result = late ? 'timeout' : signal ? 'crash' : code === 0 ? (skipped ? 'skip' : 'pass') : 'fail'
    const wrong = told && !late && differs(t, out + err); if (told && !late) result = wrong ? 'fail' : skipped ? 'skip' : 'pass'
    // A known issue is a test that has to fail.
    if (t.name.startsWith('known_issues/') && result !== 'skip' && !late) result = result === 'pass' ? 'fail' : 'pass'
    const why = skipped?.[1] ?? (result === 'pass' ? '' : wrong ? wrong.slice(0, 300) : (/^(?:\w*(?:Error|Exception)\b.*|vein: .*|.*\bfatal\b.*|not ok .*)$/mi.exec(err + '\n' + out)?.[0] ?? (err || out).trim().split('\n').at(-1) ?? '').slice(0, 300))
    done({ name: t.name, result, code: signal ?? code, ms, why }) }
  child.on('error', (e) => end(127, null)); child.on('exit', (c, s) => setTimeout(() => end(c, s), 5)); child.on('close', end)
})
const lanes = async (list, n) => { let k = 0; await Promise.all(Array.from({ length: n }, async (_, slot) => { while (k < list.length) { const r = await run(list[k++], slot + 1); results.push(r); if (outFile && results.length % 100 === 0) save() } })) }
const save = () => writeFileSync(outFile, results.toSorted((a, b) => a.name < b.name ? -1 : 1).map((r) => JSON.stringify(r)).join('\n') + '\n')
const t0 = Date.now(); await lanes(tests.filter((t) => !alone(t)), jobs); await lanes(tests.filter(alone), 1)
if (outFile) save(); rmSync(base, { recursive: true, force: true })
const table = {}; for (const r of results) { const s = table[r.name.split('/')[0]] ??= { pass: 0, skip: 0, fail: 0, timeout: 0, crash: 0, all: 0 }; s[r.result]++; s.all++ }
const sum = Object.values(table).reduce((a, b) => { for (const k in b) a[k] = (a[k] ?? 0) + b[k]; return a }, {}); if (Object.keys(table).length > 1) table.total = sum
console.table(table); console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`)
