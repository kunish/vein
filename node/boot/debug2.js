// The rest of what a debugger can ask: Node's own domains (`src/inspector/`), profiles and counts.
const A = N.agent, { methods, fail, need, quiet, sessions, scripts } = A, { sys } = N, json = JSON.stringify, reading = JSON.parse;
const list = () => ({ __proto__: null });
const bytesOf = (v) => new Uint8Array(v.buffer, v.byteOffset, v.byteLength), base64 = (b) => { let s = ''; for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode(...b.subarray(i, i + 4096)); return btoa(s) };
const joined = (l) => { const b = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of l) { b.set(x, at); at += x.length } return b };

// Threads. The main one knows all of them; each has a line to it.
const other = (link, s, id, hear) => { link.connect(id, hear) };
const watchers = new Set();
const attachTo = (s, link, waiting) => {
  const id = String(++s.workerIds); let l;
  l = link.connect((m) => s.say('NodeWorker.receivedMessageFromWorker', { sessionId: id, message: m }), () => { if (s.workers.delete(id)) s.say('NodeWorker.detachedFromWorker', { sessionId: id }) }); s.workers.set(id, l);
  s.say('NodeWorker.attachedToWorker', { sessionId: id, workerInfo: { workerId: id, type: 'worker', title: link.info.title, url: link.info.url }, waitingForDebugger: waiting });
};
A.workerStarted = (link, waiting) => { for (const s of [...sessions]) { if (s.workersOn) attachTo(s, link, waiting); if (A.targets) target(s, link) } };
const waits = () => { const w = [...sessions].some((s) => s.workersWait); if (w !== !!N.waitWorkers) { N.waitWorkers = w; for (const l of N.links ?? []) l.send('wait', w) } };
const stopWorkers = (s) => { s.workersOn = s.workersWait = false; waits() };
methods['NodeWorker.enable'] = (p, s) => { need(p, ['waitForDebuggerOnStart', 'boolean']); s.workers ??= new Map(); s.workerIds ??= 0; s.workersWait = p.waitForDebuggerOnStart; waits(); if (!s.workersOn) { s.workersOn = true; for (const l of N.links ?? []) if (l.started) attachTo(s, l, false) } return {} };
methods['NodeWorker.disable'] = (p, s) => { stopWorkers(s); return {} };
methods['NodeWorker.sendMessageToWorker'] = (p, s) => { need(p, ['message', 'string'], ['sessionId', 'string']); s.workers?.get(p.sessionId)?.dispatch(p.message); return {} };
methods['NodeWorker.detach'] = (p, s) => { need(p, ['sessionId', 'string']); const l = s.workers?.get(p.sessionId); if (l) { s.workers.delete(p.sessionId); l.end(); s.say('NodeWorker.detachedFromWorker', { sessionId: p.sessionId }) } return {} };
A.ends.push((s) => { stopWorkers(s); for (const l of s.workers?.values() ?? []) l.end(); s.workers?.clear(); for (const t of s.targets ?? []) t.line?.end(); s.tracing?.(); s.tracing = null; if (s.network) { s.network = false; tracked() } });

let lastTarget = 0;
const attachTarget = (s, t) => { const sessionId = String(++lastTarget); t.attached = true; (s.targetLines ??= new Map()).set(sessionId, t); t.line = t.link.connect((m) => { const o = reading(m); o.sessionId = sessionId; s.send(json(o)) }, () => {}, true); s.say('Target.attachedToTarget', { sessionId, targetInfo: t.info, waitingForDebugger: true }) };
const target = (s, link) => { s.targets ??= []; const t = { link, attached: false, info: { targetId: String(s.targets.length + 1), type: 'node_worker', title: link.info.title, url: link.info.url, attached: false, canAccessOpener: true } }; s.targets.push(t); s.say('Target.targetCreated', { targetInfo: t.info }); if (s.autoAttach) attachTarget(s, t) };
if (N.option('--experimental-worker-inspection')) { A.targets = true; methods['Target.setAutoAttach'] = (p, s) => { need(p, ['autoAttach', 'boolean'], ['waitForDebuggerOnStart', 'boolean']); s.autoAttach = p.autoAttach; if (p.autoAttach) for (const t of s.targets ?? []) if (!t.attached) attachTarget(s, t); return {} } }

// The network, as Node's own library reports it.
const MOST = 104857600; A.resources = N.resources ??= new Map();
const requests = new Map(), tracked = A.tracked = () => { const on = [...sessions].some((s) => s.network); if (on !== !!A.trackingOn && N.tracking) { A.trackingOn = on; quiet(N.tracking[on ? 0 : 1]) } };
methods['Network.enable'] = (p, s) => { s.network = true; s.requests = new Map(); s.most = p?.maxResourceBufferSize ?? 5 * 1048576; tracked(); return {} };
methods['Network.disable'] = (p, s) => { s.network = false; tracked(); return {} };
const entry = (s, p) => { need(p, ['requestId', 'string']); return s.requests?.get(p.requestId) ?? fail('Request not found', -32602) };
methods['Network.getRequestPostData'] = (p, s) => { const r = entry(s, p); if (!r.sent) fail('Request data is not finished yet', -32602); if (!r.text) fail('Unable to serialize binary request body'); const b = joined(r.up); return { postData: N.text(b, 0, b.length, 1) } };
methods['Network.getResponseBody'] = (p, s) => { const r = entry(s, p); if (r.streaming) fail('Response body of the request is been streamed', -32602); if (!r.done) fail('Response data is not finished yet', -32602); const b = joined(r.down); s.requests.delete(p.requestId); return r.plain ? { body: N.text(b, 0, b.length, 1), base64Encoded: false } : { body: base64(b), base64Encoded: true } };
methods['Network.streamResourceContent'] = (p, s) => { const r = entry(s, p); r.streaming = true; const b = joined(r.down); r.down = []; if (r.done) s.requests.delete(p.requestId); return { bufferedData: base64(b) } };
methods['Network.loadNetworkResource'] = (p) => { need(p, ['url', 'string']); if (!N.option('--experimental-inspector-network-resource')) fail('Network resource loading is not enabled. This feature is experimental and requires --experimental-inspector-network-resource flag to be set.'); return { resource: A.resourceAt(p.url) ? { success: true, stream: p.url } : { success: false } } };
A.resourceAt = (url) => A.resources.get(url) || N.line?.resource?.(url) || '';
if (N.option('--experimental-inspector-network-resource')) {
  methods['IO.read'] = (p, s) => { need(p, ['handle', 'string']); const at = s.offsets ??= new Map(), b = N.bytes(A.resourceAt(p.handle)), from = p.offset ?? at.get(p.handle) ?? 0, n = p.size ?? 1048576; if (from >= b.length) return { data: '', eof: true }; if (p.offset === undefined) at.set(p.handle, from + n); return { data: N.text(b, from, Math.min(b.length, from + n), 1), eof: false } };
  methods['IO.close'] = (p) => { need(p, ['handle', 'string']); A.resources.delete(p.handle); return {} };
}
const str = (o, k) => typeof o?.[k] === 'string', num = (o, k) => typeof o?.[k] === 'number', headersOf = (h) => { if (h === null || typeof h !== 'object') return null; const o = {}; for (const k of Object.keys(h)) { if (typeof h[k] !== 'string') return null; o[k] = h[k] } return o };
const room = (s, r, b) => r.size + b.length <= s.most && (r.size += b.length, true);
const network = {
  __proto__: null,
  requestWillBeSent(s, p) { if (!num(p, 'timestamp') || !num(p, 'wallTime')) return; const q = p.request, headers = headersOf(q?.headers); if (!headers || !str(q, 'url') || !str(q, 'method') || s.requests.has(p.requestId)) return; const hasPostData = q.hasPostData === true; s.requests.set(p.requestId, { text: p.charset === 'utf-8', sent: !hasPostData, up: [], down: [], size: 0 }); s.say('Network.requestWillBeSent', { requestId: p.requestId, request: { url: q.url, method: q.method, headers, hasPostData }, initiator: { type: 'script', stack: { callFrames: A.callsOf(null, true).filter((f) => !f.url.startsWith('node:boot')) } }, timestamp: p.timestamp, wallTime: p.wallTime }) },
  responseReceived(s, p) { const q = p.response, headers = headersOf(q?.headers); if (!num(p, 'timestamp') || !str(p, 'type') || !headers || !str(q, 'url') || !num(q, 'status') || !str(q, 'statusText')) return; const r = s.requests.get(p.requestId); if (!r) return; const charset = str(q, 'charset') ? q.charset : ''; r.plain = charset === 'utf-8'; s.say('Network.responseReceived', { requestId: p.requestId, timestamp: p.timestamp, type: p.type, response: { url: q.url, status: q.status, statusText: q.statusText, headers, mimeType: str(q, 'mimeType') ? q.mimeType : '', charset } }) },
  loadingFailed(s, p) { if (!num(p, 'timestamp') || !str(p, 'type') || !str(p, 'errorText')) return; s.say('Network.loadingFailed', { requestId: p.requestId, timestamp: p.timestamp, type: p.type, errorText: p.errorText }); s.requests.delete(p.requestId) },
  loadingFinished(s, p) { if (!num(p, 'timestamp')) return; s.say('Network.loadingFinished', { requestId: p.requestId, timestamp: p.timestamp }); const r = s.requests.get(p.requestId); if (!r) return; if (r.streaming) s.requests.delete(p.requestId); else r.done = true },
  dataSent(s, p) { const r = s.requests.get(p.requestId); if (!r) return; if (p.finished === true) { r.sent = true; return } if (!num(p, 'timestamp') || !num(p, 'dataLength') || !(p.data instanceof Uint8Array)) return; const b = bytesOf(p.data).slice(); if (room(s, r, b)) r.up.push(b) },
  dataReceived(s, p) { if (!num(p, 'timestamp') || !num(p, 'dataLength') || !num(p, 'encodedDataLength') || !(p.data instanceof Uint8Array)) return; const r = s.requests.get(p.requestId); if (!r) return; const b = bytesOf(p.data).slice(); if (r.streaming) s.say('Network.dataReceived', { requestId: p.requestId, timestamp: p.timestamp, dataLength: p.dataLength, encodedDataLength: p.encodedDataLength, data: base64(b) }); else if (room(s, r, b)) r.down.push(b) },
};
A.emitted = (name, p) => { const [d, event] = name.split('.'), f = d === 'Network' && network[event]; if (!f || !str(p, 'requestId')) return; for (const s of [...sessions]) if (s.network) f(s, p) };

// Traces.
const CATEGORIES = ['node', 'node.async_hooks', 'node.bootstrap', 'node.console', 'node.dns.native', 'node.environment', 'node.fs.async', 'node.fs.sync', 'node.fs_dir.async', 'node.fs_dir.sync', 'node.http', 'node.net.native', 'node.perf', 'node.perf.timerify', 'node.perf.usertiming', 'node.promises.rejections', 'node.threadpoolwork.async', 'node.threadpoolwork.sync', 'node.vm.script', 'v8'];
methods['NodeTracing.getCategories'] = () => ({ categories: CATEGORIES });
methods['NodeTracing.start'] = (p, s) => { need(p, ['traceConfig', 'object']); if (s.tracing) fail('Call NodeTracing::end to stop tracing before updating the config', -32600); if (N.worker) fail('Tracing properties can only be changed through main thread sessions', -32600); const c = p.traceConfig.includedCategories ?? []; if (!c.length) fail('At least one category should be enabled', -32600); N.bind('trace_events'); s.tracing = N.traceTo(c, (value) => s.say('NodeTracing.dataCollected', { value })); return {} };
methods['NodeTracing.stop'] = (p, s) => { s.tracing?.(); s.tracing = null; s.say('NodeTracing.tracingComplete', {}); return {} };

// Where the time goes: a look at the calls every so often.
class Profile {
  constructor() { this.nodes = [{ id: 1, callFrame: { functionName: '(root)', scriptId: '0', url: '', lineNumber: -1, columnNumber: -1 }, hitCount: 0, children: [] }]; this.kids = [new Map()]; this.samples = []; this.deltas = []; this.start = this.last = now(); this.idle = N.idle ?? 0 }
  child(at, key, make) { const m = this.kids[at - 1]; let id = m.get(key); if (!id) { id = this.nodes.push({ id: this.nodes.length + 1, callFrame: make(), hitCount: 0, children: [] }); this.kids.push(new Map()); m.set(key, id); this.nodes[at - 1].children.push(id) } return id }
  hit(id, t = now()) { this.nodes[id - 1].hitCount++; this.samples.push(id); this.deltas.push(t - this.last); this.last = t }
  special(name) { return this.child(1, name, () => ({ functionName: name, scriptId: '0', url: '', lineNumber: -1, columnNumber: -1 })) }
  rest() { const i = N.idle ?? 0; if (i - this.idle > 1e6) this.hit(this.special('(idle)')); this.idle = i }
  look() { this.rest(); let at = 1; const l = %%debugFrames(true); for (let i = l.length; i--;) { const [, fun, file, , , start, name] = l[i], s = scripts.get(String(file)); if (!s) continue; at = this.child(at, fun, () => { const p = s.at(start); return { functionName: name, scriptId: s.id, url: s.url, lineNumber: p.lineNumber, columnNumber: p.columnNumber } }) } this.hit(at === 1 ? this.special('(program)') : at) }
  end() { this.rest(); if (this.nodes.length === 1) this.hit(this.special('(program)')); return { nodes: this.nodes.map(({ children, ...n }) => children.length ? { ...n, children } : n), startTime: this.start, endTime: now(), samples: this.samples, timeDeltas: this.deltas } }
}
// The log that `--prof` writes, as V8's tools read it. Functions get addresses here when they are first seen, since code for a
// machine that is only imagined has none; time spent with no function of the program running is at no address.
class Log {
  constructor(say) {
    this.say = say; this.known = new Map(); this.next = 0x10000000; this.start = now(); const [, a, b, c, d, e = ''] = /^(\d+)\.(\d+)\.(\d+)(?:\.(\d+))?(-.*)?$/.exec(N.process.versions.v8) ?? [0, 0, 0, 0, 0];
    say(`v8-version,${a},${b},${c},${d ?? 0},${e},0\nv8-platform,linux,linux\n`);
    try { for (const l of %%readFile('/proc/self/maps').split('\n')) { const m = /^([0-9a-f]+)-([0-9a-f]+) r.xp \S+ \S+ \S+ +(\/.*)$/.exec(l); if (m) say(`shared-library,${m[3]},0x${m[1]},0x${m[2]},0\n`) } } catch {}
    say('shared-library-end\nprofiler,begin,1000\n');
  }
  time() { return now() - this.start }
  at(row) {
    const [, fun, file, pos, , start, name] = row; let a = this.known.get(fun); if (a !== undefined) return a + 1 + Math.max(0, pos - start) % 0xffff;
    const s = scripts.get(String(file)); if (!s) return 0; const p = s.at(start); a = this.next; this.next += 0x10000; this.known.set(fun, a);
    this.say(`code-creation,${start === 0 && !name ? 'Script' : 'JS'},9,${this.time()},0x${a.toString(16)},65536,${name.replace(/[\\,\n]/g, (c) => c === ',' ? '\\x2C' : c === '\n' ? '\\n' : '\\\\')} ${s.url.replace(/^file:\/\//, '').replace(/,/g, '\\x2C')}:${p.lineNumber + 1}:${p.columnNumber + 1},0x${(a + 8).toString(16)},~\n`); return a + 1;
  }
  look() { const l = %%debugFrames(true).map((r) => this.at(r)).filter(Boolean); this.say(`tick,0x${(l[0] ?? 0).toString(16)},${this.time()},0,0x0,${l.length ? 0 : 5}${l.slice(1).map((a) => ',0x' + a.toString(16)).join('')}\n`) }
}
const now = () => Math.round(%%clock() * 1000), profiles = new Set(), allocations = new Set();
const sampling = () => A.sampling(profiles.size || allocations.size ? () => { A.catchUp(); for (const p of profiles) p.look(); for (const p of allocations) p.look() } : undefined);
const begin = () => { A.catchUp(); const p = new Profile(); profiles.add(p); p.look(); sampling(); return p }, finish = (p) => { p.look(); profiles.delete(p); sampling(); return p.end() };
methods['Profiler.enable'] = (p, s) => { s.profiler = true; return {} };
methods['Profiler.disable'] = (p, s) => { s.profiler = false; if (s.profile) { finish(s.profile); s.profile = null } if (s.counting) { s.counting = null } return {} };
methods['Profiler.setSamplingInterval'] = (p, s) => { need(p, ['interval', 'number']); if (s.profile) fail('Cannot change sampling interval when profiling.'); return {} };
methods['Profiler.start'] = (p, s) => { if (s.profile) return {}; if (!s.profiler) fail('Profiler is not enabled'); s.profile = begin(); return {} };
methods['Profiler.stop'] = (p, s) => { if (!s.profile) fail('No recording profiles found'); const r = finish(s.profile); s.profile = null; return { profile: r } };
const named = [];
A.profile = (on, title) => { title = title === undefined ? '' : String(title); if (on) { const l = [...sessions].filter((s) => s.profiler); if (!l.length) return; const id = String(named.length + 1); named.push({ id, title, p: begin() }); for (const s of l) s.say('Profiler.consoleProfileStarted', { id, location: { scriptId: '0', lineNumber: 0 }, title }) } else { let i = named.findLastIndex((x) => x && (!title || x.title === title)); if (i < 0) return; const x = named[i]; named[i] = null; const profile = finish(x.p); for (const s of sessions) if (s.profiler) s.say('Profiler.consoleProfileFinished', { id: x.id, location: { scriptId: '0', lineNumber: 0 }, profile, title: x.title }) } };
const byId = new Map(); let lastProfile = 0; N.startProfile = () => { byId.set(++lastProfile, begin()); return lastProfile }; N.stopProfile = (id) => { const p = byId.get(id); if (!p) return '{}'; byId.delete(id); return json(finish(p)) };

// How often things ran.
const covered = (s) => {
  if (!s.counting) fail('Precise coverage has not been started.');
  A.catchUp(); const out = new Map(), files = new Map();
  for (const [file, name, flags, start, end, ...rest] of %%coverage()) {
    const f = { name, flags, start, end, count: 0, blocks: [] }; for (let i = 0; i < rest.length; i += 3) if (rest[i] === -1) { f.count = rest[i + 2]; if (rest[i + 1] >= 0) f.end = rest[i + 1] } else if (rest[i] === -2) f.start = rest[i + 1]; else f.blocks.push({ start: rest[i], end: rest[i + 1], count: rest[i + 2] });
    if (!files.has(file)) files.set(file, []); files.get(file).push(f);
  }
  for (const [file, l] of files) {
    const x = scripts.get(String(file)); if (!x) continue; l.sort((a, b) => a.start - b.start || b.end - a.end); const nest = [], functions = [];
    for (const f of l) {
      while (nest.length && nest.at(-1).end <= f.start) nest.pop();
      // A function that never ran was never compiled either.
      f.detailed = f.count > 0; if (f.detailed) parts(f); else f.blocks = [];
      if (!(f.count || nest.at(-1)?.count || f.blocks.length) || f.start >= f.end) continue;
      nest.push(f); functions.push({ functionName: f.name, ranges: [f, ...f.blocks].map((b) => ({ startOffset: b.start, endOffset: b.end, count: b.count })), isBlockCoverage: f.detailed });
    }
    if (functions.length) out.set(file, { scriptId: x.id, url: x.url, functions });
  }
  return [...out.values()];
};
// Makes the counts of a function's parts into ranges that say no more than needed: the steps V8 takes, in its order.
const walk = (f, each) => {
  const l = f.blocks, kept = [], nest = [f];
  for (let i = 0; i < l.length; i++) {
    const b = l[i]; while (nest.length > 1 && nest.at(-1).end <= b.start) nest.pop();
    const parent = nest.at(-1), next = l[i + 1]; if (each(b, parent, next && next.start < parent.end ? next : undefined, next, l[i - 1], nest.length === 1)) continue;
    kept.push(b); nest.push(b);
  }
  f.blocks = kept;
};
const parts = (f) => {
  const sort = () => f.blocks.sort((a, b) => a.start - b.start || b.end - a.end), same = () => walk(f, (b, p, s, next) => { if (next && b.start === next.start && b.end === next.end) { next.count = Math.max(b.count, next.count); return true } });
  const join = () => walk(f, (b, p, s) => { if (s && s.start === b.end && s.count === b.count) { s.start = b.start; return true } });
  sort(); same();
  walk(f, (b, p, s, next, before) => before && b.end === -1 && b.start === before.start);
  walk(f, (b, p, s, next, before, top) => { if (b.start >= f.end) return true; if (b.end === -1) b.end = s ? s.start : top ? p.end - 1 : p.end });
  join(); sort(); same(); walk(f, (b, p) => p.count === b.count); join();
  walk(f, (b, p) => b.count === 0 && p.count === 0); walk(f, (b) => b.start === b.end);
};
methods['Profiler.startPreciseCoverage'] = (p, s) => { if (!s.profiler) fail('Profiler is not enabled'); s.counting = { calls: !!p?.callCount, detailed: !!p?.detailed }; %%cover(true); return { timestamp: %%clock() / 1000 } };
methods['Profiler.stopPreciseCoverage'] = (p, s) => { s.counting = null; if (![...sessions].some((x) => x.counting)) %%cover(false); return {} };
methods['Profiler.takePreciseCoverage'] = (p, s) => ({ result: covered(s), timestamp: %%clock() / 1000 });
methods['Profiler.getBestEffortCoverage'] = (p, s) => ({ result: quiet(() => covered({ counting: true }), []) });

// Memory.
const treeOf = (nodes) => { const make = (i) => { const n = nodes[i - 1]; return { callFrame: n.callFrame, selfSize: n.selfSize ?? 0, id: n.id, children: n.children.map(make) } }; return make(1) };
class Allocated extends Profile { constructor() { super(); this.used = N.process.memoryUsage().heapUsed } hit(id) { const u = N.process.memoryUsage().heapUsed, n = this.nodes[id - 1]; n.selfSize = (n.selfSize ?? 0) + Math.max(16, u - this.used); this.used = u; this.samples.push({ size: n.selfSize, nodeId: id, ordinal: this.samples.length + 1 }) } rest() {} end() { return { head: treeOf(this.nodes), samples: this.samples } } }
methods['HeapProfiler.enable'] = (p, s) => { s.heap = true; return {} }; methods['HeapProfiler.disable'] = (p, s) => { s.heap = false; return {} }; methods['HeapProfiler.collectGarbage'] = () => { %%gc(); return {} };
methods['HeapProfiler.startSampling'] = (p, s) => { const a = s.allocated = new Allocated(); A.catchUp(); allocations.add(a); sampling(); return {} };
const allocated = (s) => s.allocated ?? fail('V8 sampling heap profiler was not started.');
methods['HeapProfiler.getSamplingProfile'] = (p, s) => ({ profile: allocated(s).end() }); methods['HeapProfiler.stopSampling'] = (p, s) => { const a = allocated(s); s.allocated = null; allocations.delete(a); sampling(); return { profile: a.end() } };
const pieces = (s, o) => { N.bind('heap_utils'); const t = N.snapshotText(o); for (let i = 0; i < t.length; i += 102400) s.say('HeapProfiler.addHeapSnapshotChunk', { chunk: t.slice(i, i + 102400) }) };
methods['HeapProfiler.takeHeapSnapshot'] = (p, s) => { if (p?.reportProgress) s.say('HeapProfiler.reportHeapSnapshotProgress', { done: 1, total: 1, finished: true }); pieces(s, []); return {} };
methods['HeapProfiler.startTrackingHeapObjects'] = (p, s) => { s.tracks = true; return {} }; methods['HeapProfiler.stopTrackingHeapObjects'] = (p, s) => { s.tracks = false; pieces(s, []); return {} };
methods['HeapProfiler.getHeapObjectId'] = (p) => { need(p, ['objectId', 'string']); return { heapSnapshotObjectId: '1' } };
methods['HeapProfiler.getObjectByHeapObjectId'] = () => fail('Object is not available'); methods['HeapProfiler.addInspectedHeapObject'] = () => ({});

// Profiles that a flag or the environment asks for, written at the end.
const folder = (dir, what) => { let at = dir[0] === '/' ? '' : %%cwd(); for (const part of dir.split('/')) { if (!part) continue; at += '/' + part; const r = sys('mkdir')(at, 0o777); if (r < 0 && r !== -17) { N.stderr(`${N.errors.get(r)?.[1] ?? r}: Failed to create ${what} profile directory ${dir}\n`); return false } } return true };
const write = (path, text) => { try { %%writeFile(path, text); return true } catch (e) { N.stderr(`${e.code ?? 'error'}: Failed to write file ${path}\n`) } };
let last = 0;
N.fileName = (prefix, ext) => { const t = new Date(), d = (n) => String(n).padStart(2, '0'); return `${prefix}.${t.getFullYear()}${d(t.getMonth() + 1)}${d(t.getDate())}.${d(t.getHours())}${d(t.getMinutes())}${d(t.getSeconds())}.${N.C("getpid")()}.${N.worker?.threadId ?? 0}.${String(++last).padStart(3, '0')}.${ext}` };
const atEnd = [], o = N.option;
const connection = () => { const answers = new Map(); let id = 0; const s = new A.Session((m) => { const x = reading(m); if (x.id) answers.set(x.id, x) }, false); return (method, params) => { s.dispatch(json({ id: ++id, method, params })); const r = answers.get(id); answers.delete(id); return r?.result } };
A.begin = () => {
  // A test runner that leaves the tests to other processes has nothing of its own to count.
  if ((N.env.NODE_V8_COVERAGE || o('--experimental-test-coverage')) && !(o('--test') && (o('--test-isolation') ?? 'process') === 'process')) {
    const ask = connection(); ask('Profiler.enable'); ask('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
    A.take = () => { const r = ask('Profiler.takePreciseCoverage'); if (!r || !N.mapCache) return; const maps = quiet(() => N.mapCache()), dir = N.coverageDir; if (!dir || !folder(dir, 'coverage')) return; if (maps !== undefined) r['source-map-cache'] = maps; write(`${dir}/coverage-${N.C("getpid")()}-${Date.now()}-${N.worker?.threadId ?? 0}.json`, json(r)) };
    A.leave = () => ask('Profiler.stopPreciseCoverage'); atEnd.push(A.take);
  }
  if (o('--cpu-prof')) { const ask = connection(), dir = o('--cpu-prof-dir') || o('--diagnostic-dir') || %%cwd(), name = (o('--cpu-prof-name') || N.fileName('CPU', 'cpuprofile')).replaceAll("${pid}", N.C("getpid")()); ask('Profiler.enable'); ask('Profiler.setSamplingInterval', { interval: +o('--cpu-prof-interval') }); ask('Profiler.start'); atEnd.push(() => { const r = ask('Profiler.stop'); if (r && folder(dir, 'CPU')) write(`${dir}/${name}`, json(r.profile)) }) }
  if (N.v8flags.some((f) => f === '--prof')) {
    const last = (r) => { let v; for (const f of N.v8flags) { const m = r.exec(f); if (m) v = m } return v }, given = last(/^--logfile=(.*)$/)?.[1] || 'v8.log', apart = !last(/^--(no)?[-_]?logfile[-_]per[-_]isolate$/)?.[1], P = N.require('path');
    const pid = N.C('getpid')(), name = apart && given !== '-' ? P.join(P.dirname(given), `isolate-0x${(0x1000000 * ((N.worker?.threadId ?? 0) + 1)).toString(16)}-${pid}-${P.basename(given)}`) : given.replaceAll('%p', pid), C = N.C;
    const fd = given === '-' ? 1 : C('open')(N.cstr(name), 0x241, 0o644); let text = [], long = 0, when = 0;
    const flush = () => { const b = N.bytes(text.join('')); text = []; long = 0; for (let i = 0; i < b.length;) { const n = C('write')(fd, b.subarray(i), b.length - i); if (n <= 0) break; i += n } };
    const log = new Log((s) => { text.push(s); long += s.length; const t = now(); if (long > 8192 || t - when > 20000) { when = t; flush() } }); flush(); profiles.add(log); sampling();
    atEnd.push(() => { profiles.delete(log); sampling(); log.say('profiler,end\n'); flush() });
  }
  if (o('--heap-prof')) { const ask = connection(), dir = o('--heap-prof-dir') || o('--diagnostic-dir') || %%cwd(), name = o('--heap-prof-name') || N.fileName('Heap', 'heapprofile'); ask('HeapProfiler.enable'); ask('HeapProfiler.startSampling'); atEnd.push(() => { const r = ask('HeapProfiler.stopSampling'); if (r && folder(dir, 'heap')) write(`${dir}/${name}`, json(r.profile)) }) }
  const was = N.atExit; N.writeProfiles = () => { for (const f of atEnd.splice(0)) f() }; N.atExit = () => { N.writeProfiles(); was?.() };
};
