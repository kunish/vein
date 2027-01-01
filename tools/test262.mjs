// Runs tc39/test262 through vein. Every file is a module to vein, so tests that need sloppy mode are left out.
//   node tools/test262.mjs <vein> <test262 dir> [path filter] [--list out.txt] [--sample n]
import { readFileSync, readdirSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { join, relative } from 'node:path'
import { tmpdir } from 'node:os'
const [bin, root, ...rest] = process.argv.slice(2)
const opt = (k) => { const i = rest.indexOf(k); return i < 0 ? null : rest.splice(i, 2)[1] }
const list = opt('--list'), sample = +(opt('--sample') ?? 1), jobs = +(opt('--jobs') ?? 4), filter = rest[0] ?? ''
const files = []; const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) walk(p); else if (p.endsWith('.js') && !p.includes('_FIXTURE')) files.push(p) } }
walk(join(root, 'test'))
const harness = {}; const inc = (n) => harness[n] ??= readFileSync(join(root, 'harness', n), 'utf8')
const tmp = join(tmpdir(), 't262-' + process.pid); mkdirSync(tmp)
const meta = (s) => { const m = /\/\*---([\s\S]*?)---\*\//.exec(s)?.[1] ?? ''; const l = (k) => { const a = new RegExp(`^${k}:\\s*\\[([^\\]]*)\\]`, 'm').exec(m); if (a) return a[1].split(',').map((x) => x.trim()).filter(Boolean); const b = new RegExp(`^${k}:\\s*\\n((?:\\s+-.*\\n?)+)`, 'm').exec(m); return b ? b[1].split('\n').map((x) => x.replace(/^\s*-\s*/, '').trim()).filter(Boolean) : [] }; const neg = /^negative:\s*\n((?:\s+.*\n?)+)/m.exec(m)?.[1]; return { flags: l('flags'), features: l('features'), includes: l('includes'), negative: neg && { phase: /phase:\s*(\w+)/.exec(neg)?.[1], type: /type:\s*(\w+)/.exec(neg)?.[1] } } }
// What vein says it does not do.
const OFF = new Set(['ShadowRealm', 'Temporal', 'Atomics', 'SharedArrayBuffer', 'resizable-arraybuffer', 'arraybuffer-transfer', 'tail-call-optimization', 'decorators', 'source-phase-imports', 'import-defer', 'cross-realm', 'IsHTMLDDA', 'Float16Array', 'immutable-arraybuffer', 'uint8array-base64', 'json-parse-with-source', 'explicit-resource-management-x', 'import-text', 'import-bytes', 'host-gc-required', 'legacy-regexp', 'nonextensible-applies-to-private', 'await-dictionary', 'joint-iteration', 'iterator-sequencing', 'upsert', 'Math.sumPrecise', 'canonical-tz', 'proposal-x', 'Atomics.waitAsync', 'Atomics.pause', 'Intl.Locale', 'error-stack-accessor', 'iterator-chunking', 'iterator-includes'])
const skipped = {}; const skip = (why) => { skipped[why] = (skipped[why] ?? 0) + 1 }
const queue = []
files.sort(); let k = 0
for (const f of files) {
  const rel = relative(join(root, 'test'), f); if (!rel.includes(filter)) continue
  const s = readFileSync(f, 'utf8'), m = meta(s)
  if (m.flags.includes('noStrict') || m.flags.includes('raw')) { skip('sloppy mode'); continue }
  if (m.features.some((x) => OFF.has(x)) || m.includes.some((x) => /testAtomics|detachArrayBuffer|sm\//.test(x)) || /\$262\./.test(s) || /Atomics/.test(rel) || /SharedArrayBuffer/.test(rel)) { skip('feature left out'); continue }
  if (/\beval\s*\(|\bnew Function\(|[^.\w]Function\(|\beval\b.*\(0/.test(s) || /eval-code/.test(rel)) { skip('eval or new Function'); continue }
  if (k++ % sample) continue
  queue.push({ f, rel, s, m })
}
const tally = {}, fails = []; let done = 0, pass = 0
const run = (t, id) => new Promise((yes) => {
  const isAsync = t.m.flags.includes('async')
  const pre = ['assert.js', 'sta.js', ...(isAsync ? ['doneprintHandle.js'] : []), ...t.m.includes].map(inc).join('\n').replace(/^function (\w+)/gm, 'globalThis.$1 = $1; function $1')
  let file = join(tmp, `w${id}.mjs`), args
  const isModule = t.m.flags.includes('module') || /_FIXTURE/.test(t.s)
  // Other engines' harnesses say nothing about rejections nobody handles, and a module that imports itself must still find the helpers.
  const src = `${pre}\nglobalThis.print = (...a) => console.log(...a);\n${isAsync ? '' : "process.on('unhandledRejection', () => {});\n"}${isModule ? "globalThis.assert = assert; globalThis.Test262Error = Test262Error; if (typeof $DONE !== 'undefined') globalThis.$DONE = $DONE;\n" : ''}${t.s}`
  // A module test imports its neighbours, so it has to live beside them.
  if (isModule) file = join(t.f, '..', `zz_vein_${id}.mjs`)
  writeFileSync(file, src)
  const p = spawn(bin, [file], { stdio: ['ignore', 'pipe', 'pipe'] }); let out = '', err = '', dead = false
  const timer = setTimeout(() => { dead = true; p.kill('SIGKILL') }, 10000)
  p.stdout.on('data', (d) => { if (out.length < 5000) out += d }); p.stderr.on('data', (d) => { if (err.length < 5000) err += d })
  p.on('close', (code) => {
    clearTimeout(timer); if (isModule) rmSync(file)
    let ok, why = ''
    if (dead) why = 'timeout'
    else if (t.m.negative) { ok = code === 1 && (t.m.negative.phase === 'parse' || t.m.negative.phase === 'early' || t.m.negative.phase === 'resolution' ? err.includes('SyntaxError') || err.includes(t.m.negative.type) : err.includes(t.m.negative.type)); if (!ok) why = `expected ${t.m.negative.type}, exit ${code}` }
    else { ok = code === 0 && (!isAsync || out.includes('Test262:AsyncTestComplete')); if (!ok) { const l = (err.trim() || out.trim()).split('\n'), i = l.findIndex((x) => /Error|error|panic|trap/.test(x)); why = i < 0 ? `exit ${code}` : l[i].endsWith('{') ? l[i] + (l.find((x) => /^\s+message:/.test(x)) ?? '') : l[i] } }
    yes([!!ok, why.slice(0, 220)])
  })
})
const t0 = Date.now()
await Promise.all(Array.from({ length: jobs }, async (_, id) => { while (queue.length) { const t = queue.shift(), [ok, why] = await run(t, id); done++; const g = t.rel.split('/').slice(0, t.rel.startsWith('language') ? 2 : 2).join('/'); const c = tally[g] ??= [0, 0]; c[1]++; if (ok) { c[0]++; pass++ } else fails.push(`${t.rel}\t${why}`) } }))
rmSync(tmp, { recursive: true })
for (const [g, [a, b]] of Object.entries(tally).sort()) if (a !== b) console.log(`${g.padEnd(45)} ${a}/${b}`)
console.log(`\npassed ${pass} of ${done} (${(100 * pass / done).toFixed(2)}%) in ${((Date.now() - t0) / 1000).toFixed(0)} s; left out: ${JSON.stringify(skipped)}`)
if (list) writeFileSync(list, fails.sort().join('\n') + '\n')
