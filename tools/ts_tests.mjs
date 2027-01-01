// Runs TypeScript's own tests with an engine: its own workers (src/testRunner/parallel/worker.ts), one file or unit suite at a time.
//   node tools/ts_tests.mjs <engine> <TypeScript repository> --out file [--jobs n] [--only file] [--runner name] [--every n] [--timeout seconds]
// First, in that repository: `npm ci`, `npx hereby tests --no-typecheck dts`, and one `npx hereby runtests-parallel` with Node: the list
// of tasks comes from the times that leaves behind (`.parallelperf.json`). A worker that dies or hangs costs the task it was at.
import { fork } from 'node:child_process'
import { readFileSync, writeFileSync, appendFileSync, mkdtempSync, rmSync, realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'

const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf(n); return i < 0 ? d : args.splice(i, 2)[1] }
const out = resolve(opt('--out')), jobs = +opt('--jobs', 4), only = opt('--only'), runner = opt('--runner'), every = +opt('--every', 1), timeout = +opt('--timeout', 40) * 1000
const engine = realpathSync(args[0]), root = resolve(args[1]), dir = mkdtempSync(join(tmpdir(), 'tst'))
const times = JSON.parse(readFileSync(join(root, '.parallelperf.json'), 'utf8')), wanted = only && new Set(readFileSync(only, 'utf8').split('\n').filter(Boolean))
const tasks = Object.entries(times).map(([key, ms]) => { const [, r, file] = /^tsrunner-(.*?):\/\/([^]*)$/.exec(key); return { runner: r, file, size: ms, key: r + ' ' + file } })
  .sort((a, b) => a.size - b.size || (a.key < b.key ? -1 : 1)).filter((t, i) => (!wanted || wanted.has(t.key)) && (!runner || t.runner === runner) && i % every === 0)
writeFileSync(out, ''); const total = tasks.length, sum = { files: 0, passing: 0, failing: 0, lost: 0 }, t0 = Date.now(); let peak = 0
const env = { ...process.env, NODE_ENV: 'development' }; for (const k of ['NODE_OPTIONS', 'NODE_EXTRA_CA_CERTS', 'FORCE_COLOR']) delete env[k]
const config = join(dir, 'config.json'); writeFileSync(config, JSON.stringify({ light: false, listenForWork: true, runUnitTests: true, timeout }))
const note = (o) => { appendFileSync(out, JSON.stringify(o) + '\n'); sum.files++; sum.passing += o.passes.length; sum.failing += o.errors.length; if (o.lost) sum.lost++
  if (sum.files % 500 === 0) console.log(((Date.now() - t0) / 1000).toFixed(0) + ' s', `${sum.files}/${total}`, JSON.stringify(sum)) }
const lane = () => new Promise((done) => {
  let child, now, timer, said = ''
  const start = () => {
    const me = child = fork(join(root, 'built/local/run.js'), [`--config=${config}`], { execPath: engine, cwd: root, env, execArgv: [], stdio: ['ignore', 'pipe', 'pipe', 'ipc'] }); said = ''
    for (const s of [me.stdout, me.stderr]) s.on('data', (d) => { said = (said + d).slice(-4000) })
    const lose = (why) => { clearTimeout(timer); if (child !== me) return; child = null; if (now) note({ ...now, passes: [], errors: [], lost: why, said }); now = null; try { me.kill('SIGKILL') } catch {} ; next() }
    me.on('exit', (code, signal) => lose(`exit ${signal ?? code}`)); me.on('error', (e) => lose(String(e)))
    me.on('message', (m) => {
      if (child !== me) return
      if (m.type === 'error') return lose('error ' + m.payload.error + '\n' + m.payload.stack)
      if (m.type === 'timeout') { clearTimeout(timer); if (m.payload.duration !== 'reset') timer = setTimeout(lose, m.payload.duration, 'timeout'); return }
      const { passes, errors, duration } = m.payload; note({ ...now, ms: duration, passes: passes.map((p) => p.name.join(' › ')), errors: errors.map((e) => ({ name: e.name.join(' › '), error: String(e.error).slice(0, 2000), stack: String(e.stack).slice(0, 3000) })) }); now = null
      try { const mb = +/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${me.pid}/status`, 'utf8'))[1] / 1024; peak = Math.max(peak, mb); if (mb > 3000) { child = null; me.kill('SIGKILL') } } catch {}
      next()
    })
  }
  const next = () => { now = tasks.pop(); if (!now) { const c = child; child = null; c?.kill(); return done() } if (!child) start(); child.send({ type: 'test', payload: now }) }
  next()
})
await Promise.all(Array.from({ length: jobs }, lane)); rmSync(dir, { recursive: true, force: true })
console.log(JSON.stringify(sum), `${((Date.now() - t0) / 1000).toFixed(0)} s, largest worker ${peak.toFixed(0)} MB`)
