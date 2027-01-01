// Writes node/spec.json: the constants, option tables and shapes that Node's own bindings have, read from a real Node.
//   node --expose-internals --no-warnings tools/node_spec.mjs
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
const require = createRequire(import.meta.url), { internalBinding } = require('internal/test/binding')
const names = 'async_context_frame async_wrap blob block_list buffer builtins cares_wrap config constants contextify credentials crypto encoding_binding errors fs fs_dir fs_event_wrap heap_utils http2 http_parser icu inspector internal_only_v8 js_stream js_udp_wrap messaging mksnapshot module_wrap modules options os performance permission pipe_wrap process_methods process_wrap profiler report sea serdes signal_wrap spawn_sync sqlite stream_pipe stream_wrap string_decoder symbols task_queue tcp_wrap timers tls_wrap trace_events tty_wrap types udp_wrap url util uv v8 wasi wasm_web_api watchdog webstorage worker zlib'.split(' ')
const { isMap } = require('node:util').types
const plain = (v, d = 0) => {
  if (v === null || ['number', 'string', 'boolean'].includes(typeof v)) return Object.is(v, -0) ? 0 : v
  if (typeof v === 'undefined') return { $: 'undefined' }
  if (typeof v === 'bigint') return { $: 'bigint', v: String(v) }
  if (typeof v === 'symbol') return { $: 'symbol', v: v.description }
  if (typeof v === 'function') { const m = v.prototype ? Object.getOwnPropertyNames(v.prototype).filter((k) => k !== 'constructor') : [], own = Object.getOwnPropertyNames(v).filter((k) => !['length', 'name', 'prototype', 'arguments', 'caller'].includes(k)); return m.length || own.length ? { $: 'class', m, own, p: v.prototype && Object.getPrototypeOf(v.prototype)?.constructor?.name } : { $: 'fn' } }
  if (ArrayBuffer.isView(v)) return { $: v.constructor.name, n: v.length }
  if (Object.prototype.toString.call(v) === '[object Map]' || isMap(v)) return { $: 'map', v: [...Map.prototype.entries.call(v)].map(([k, x]) => [plain(k, d + 1), plain(x, d + 1)]) }
  if (Array.isArray(v)) return v.length > 2000 ? { $: 'array' } : v.map((x) => plain(x, d + 1))
  if (d > 6) return { $: 'deep' }
  const o = {}; for (const k of Reflect.ownKeys(v)) if (typeof k === 'string') try { o[k] = plain(v[k], d + 1) } catch (e) { o[k] = { $: 'throws' } } return o
}
const out = {}
for (const n of names) { try { const b = internalBinding(n); if (n === 'builtins') out[n] = { builtinIds: b.builtinIds, config: b.config }; else out[n] = plain(b) } catch (e) { out[n] = { $: 'missing', why: e.message } } }
out.options.info = plain(internalBinding('options').getCLIOptionsInfo()); out.options.values = plain(internalBinding('options').getCLIOptionsValues()); out.options.embedder = plain(internalBinding('options').getEmbedderOptions()); try { out.options.envTypes = plain(internalBinding('options').getEnvOptionsInputType()) } catch {}
out.uv.errmap = plain(internalBinding('uv').getErrorMap?.()); out.process = { versions: process.versions, version: process.version, release: process.release, arch: process.arch, keys: Object.getOwnPropertyNames(process), features: Object.fromEntries(Object.entries(process.features)) }
out.private = Reflect.ownKeys(internalBinding('util').privateSymbols)
writeFileSync(new URL('../node/spec.json', import.meta.url), JSON.stringify(out))
// What each switch turns on besides itself, learned by trying.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
const file = new URL('../node/spec.json', import.meta.url), all = JSON.parse(readFileSync(file)), implies = {}
const ask = `const v=require('internal/test/binding').internalBinding('options').getCLIOptionsValues();process.stdout.write(JSON.stringify(v))`
const values = (flags) => { const r = spawnSync(process.execPath, ['--expose-internals', '--no-warnings', ...flags, '-e', ask], { encoding: 'utf8', timeout: 10000 }); try { return JSON.parse(r.stdout) } catch { return null } }
const base = values([])
for (const [name, o] of all.options.info.options.v) {
  if (o.type !== 2 || /inspect|watch|test$|build-snap|prof|interactive|check|help|version|run$|sea|permission|completion|v8-options|expose-internals|warnings/.test(name)) continue
  for (const f of [name, name.replace('--', '--no-')]) { const v = values([f]); if (!v) continue; const d = {}; for (const k in v) if (JSON.stringify(v[k]) !== JSON.stringify(base[k]) && k !== name && k !== name.replace('--', '--no-')) d[k] = v[k]; if (Object.keys(d).length) implies[f] = d }
}
all.options.implies = implies
all.options.v8 = spawnSync(process.execPath, ['--v8-options'], { encoding: 'utf8' }).stdout.split('\n').map((l) => /^\s+(--[\w-]+)/.exec(l)?.[1]).filter(Boolean)
all.help = {}; for (const f of ['--help', '--v8-options', '--completion-bash']) all.help[f] = spawnSync(process.execPath, [f], { encoding: 'utf8' }).stdout
writeFileSync(file, JSON.stringify(all))
