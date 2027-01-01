// The event loop: what libuv does for Node. Timers, then what finished, then sockets, then immediates, then closings.
const { C, sys } = N;
let epoll = sys('epoll_create1')(0x80000); if (epoll < 0 && %%worker()) throw new Error('no descriptor left for the loop');
const epoll_ctl = sys('epoll_ctl'), epoll_wait = C('epoll_wait'), origin = () => { const b = N.view(16); C('clock_gettime')(1, b); const t = Number(b.dv.getBigInt64(0, true)) * 1e9 + Number(b.dv.getBigInt64(8, true)); b.fill(0); return t - Math.round(%%clock() * 1e6) }; let zero = origin(); N.fromStart = (ms) => zero + Math.round(ms * 1e6); const clock = () => zero + Math.round(%%clock() * 1e6);
let start = clock();
N.hr = () => clock();
// A worker's thread goes on after it, for another one.
N.endLoop = () => { sys('close')(epoll); epoll = -1 }; %%setHidden('%over', N.endLoop);
let now = 0;
N.onRevive(() => { epoll = sys('epoll_create1')(0x80000); zero = origin(); start = clock(); N.start0 = start; now = 0; watched.clear(); N.handles.clear(); N.wraps.clear(); N.requests.clear(); N.extra = 0; N.idle = 0; timerAt = -1; seen = %%collections() }, true);
N.onStill(() => { zero = start = now = N.idle = 0 });
N.updateNow = () => now = Math.floor((clock() - start) / 1e6);
N.now = () => now;
N.idle = 0;

// Asked for in every round, and mostly not there: what a large object does not have takes longest to look up.
for (const k of ['uv', 'owed', 'beforePoll', 'metrics', 'traceOn', 'framed', 'collected']) N[k] ??= undefined;

// Watching descriptors. Several handles may watch the same one, so the interest is theirs combined.
const watched = new Map(); N.watched = (fd) => watched.has(fd);
const event = N.view(16);
const IN = 1, OUT = 4, ERR = 8, HUP = 16, RDHUP = 0x2000;
const refresh = (fd, w) => {
  let want = 0; for (const h of w.list) want |= h.events;
  if (want === w.want) return 0;
  event.dv.setUint32(0, want, true); event.dv.setInt32(4, fd, true); event.dv.setInt32(8, 0, true);
  let r;
  if (!w.list.length) { r = epoll_ctl(epoll, 2, fd, event); watched.delete(fd) } else { r = epoll_ctl(epoll, w.want < 0 ? 1 : 3, fd, event); if (r === -17) r = epoll_ctl(epoll, 3, fd, event); if (r === -2) r = epoll_ctl(epoll, 1, fd, event) }
  w.want = want;
  return r;
};
// `poll` = { fd, events, ref, call(events) }
N.watch = (h) => { let w = watched.get(h.fd); if (!w) watched.set(h.fd, w = { list: [], want: -1 }); if (!w.list.includes(h)) w.list.push(h); const r = refresh(h.fd, w); if (r < 0) { w.list.splice(w.list.indexOf(h), 1); if (!w.list.length) watched.delete(h.fd) } return r };
N.unwatch = (h) => { const w = watched.get(h.fd), i = w ? w.list.indexOf(h) : -1; if (i >= 0) { w.list.splice(i, 1); refresh(h.fd, w) } };

// Things done but not told yet; `later` keeps the loop alive.
let pending = [], closing = [], due = [], fresh = [], ripe = [];
N.later = (f) => { pending.push(f) };
// What a thread would have done: told in the poll phase of the round after.
N.work = (f) => { fresh.push(f) };
N.closeLater = (f) => { closing.push(f) };
// Timers of handles of our own (not Node's `timers`, which has just one).
N.timer = (ms, f, ref = true) => { const t = { at: now + ms, f, ref, on: true }; due.push(t); return t };
N.stopTimer = (t) => { t.on = false; const i = due.indexOf(t); if (i >= 0) due.splice(i, 1) };

const tm = N.bind('timers'), { immediateInfo, timeoutInfo } = tm;
let processImmediate, processTimers, timerAt = -1, timerRef = false, immediateRef = false;
N.define('timers', {
  setupTimers(a, b) { processImmediate = a; processTimers = b },
  getLibuvNow: () => N.updateNow(), scheduleTimer(ms) { timerAt = now + Math.max(1, ms) }, toggleTimerRef(v) { timerRef = v }, toggleImmediateRef(v) { immediateRef = v },
});
N.nextTimer = () => [timerAt, timerRef];
const unref = [];
N.unref_immediate = (f) => { unref.push(f) };
let soon = [];
N.immediate = (f) => { soon.push(f) };   // The same, but the loop waits for it.
N.wraps = new Set();     // Handles that are not closed yet.
N.handles = new Set();   // Handles that are active, for keeping alive and for `_getActiveHandles`.
N.requests = new Set();  // Requests on their way.
N.extra = 0;             // Whatever else must finish.

N.runSoon = () => { const u = soon; soon = []; runAll(u); unref.splice(0).forEach((f) => N.guard(f)) }; N.soonLeft = () => soon.length > 0;
N.onRevive(() => { shim = false; if (uv) { N.unwatch(uvWatch); uv = 0; N.uv = undefined } });
// The loop of libuv, for addons: it takes a turn whenever ours does.
let uv = 0, shim = false, uvWatch;
N.shim = () => { if (shim) return; shim = true; for (const l of ['libuv.so.1', 'libvein.so', ...N.exists(`${N.home}/libs/libveinv8.so`) ? ['libveinv8.so'] : []]) if (!C('dlopen')(N.lib(l), 0x102)) throw new Error(N.cstr(C('dlerror')())) };
N.uvLoop = () => {
  if (uv) return uv; if (!C('dlopen')(N.lib('libuv.so.1'), 0x102)) throw new Error(N.cstr(C('dlerror')()));
  const L = (name) => N.C(name, 'libuv.so.1'), run = N.CB('uv_run', 'libuv.so.1'), alive = L('uv_loop_alive'), timeout = L('uv_backend_timeout');
  if (N.worker) { uv = C('calloc')(1, L('uv_loop_size')()); L('uv_loop_init')(uv) } else uv = L('uv_default_loop')();
  if (N.worker && N.exists(`${N.home}/libs/libveinv8.so`)) N.uvClose = () => N.CB('vein_loop_close', 'libveinv8.so')(uv);
  // It does not even look at its handles when none of them keeps it alive. Ours may be alive all the same, so one of our own does
  // that for as long as it is asked.
  const keep = C('calloc')(1, L('uv_handle_size')(1)), ref = L('uv_ref'), unref = L('uv_unref'); L('uv_async_init')(uv, keep, null); unref(keep);
  const kept = (f) => { ref(keep); try { return f() } finally { unref(keep) } };
  N.uv = { run: (how) => how === 2 ? kept(() => run(uv, how)) : run(uv, how), alive: () => alive(uv) !== 0, timeout: () => kept(() => timeout(uv)) };
  if (N.uvClose) { const close = N.uvClose; N.uvClose = () => { L('uv_close')(keep, null); close() } }
  uvWatch = { fd: L('uv_backend_fd')(uv), events: IN, call() {} }; N.watch(uvWatch);
  return uv;
};
N.alive = () => {
  if (N.owed) return true;
  if (N.uv?.alive()) return true;
  if (N.requests.size || N.extra || soon.length || pending.length || closing.length || fresh.length || ripe.length || immediateRef && immediateInfo[0] || timerAt >= 0 && timerRef) return true;
  for (const t of due) if (t.ref) return true;
  for (const h of N.handles) if (h.isRef()) return true;
  return false;
};
const events = new Uint8Array(12 * 256), ev = new DataView(events.buffer);
N.poll = (wait) => {
  // Nobody to hear from, and no time to wait.
  if (!wait && watched.size === 0) { N.updateNow(); return 0 }
  let n;
  const t = wait ? clock() : 0;
  if (N.worker && wait) %%poke(N.worker.at + 80, 8, t);
  n = epoll_wait(epoll, events, 256, wait);
  if (wait) N.idle += clock() - t;
  if (N.worker && wait) { %%poke(N.worker.at + 72, 8, N.idle); %%poke(N.worker.at + 80, 8, 0) }
  N.updateNow();
  if (n > 0 && N.metrics) { N.metrics.events += n; if (!wait) N.metrics.eventsWaiting += n }
  if (n <= 0) return n;
  const list = [];
  for (let i = 0; i < n; i++) list.push([ev.getUint32(i * 12, true), ev.getInt32(i * 12 + 4, true)]);
  for (const [what, fd] of list) { const w = watched.get(fd); if (w) for (const h of w.list.slice()) if (w.list.includes(h) && (what & (h.events | ERR | HUP))) N.guard(() => h.call(what)) }
  return n;
};
N.guard = (f) => { try { f() } catch (e) { if (%%exiting()) throw e; N.fatal(e) } };
const ENV = 'node,node.environment';
const traced = (name) => { if (!N.traceOn?.(ENV)) return; N.trace('B', ENV, name); return () => N.trace('E', ENV, name) };
const runTimers = () => {
  if (timerAt >= 0 && timerAt <= now) {
    const over = traced('RunTimers');
    timerAt = -1;
    // Gives the time of the next one; negative when only timers without a ref are left. What is waiting to run after may ask for an earlier one.
    N.inside(0, 0, N.process, () => { let r; do { try { r = processTimers.call(N.process, now); break } catch (e) { if (%%exiting()) throw e; N.fatal(e) } } while (true); if (r) { N.updateNow(); timerAt = Math.max(Math.abs(r), now + 1); timerRef = r > 0 } });
    over?.();
  }
  if (due.size ?? due.length) for (const t of due.filter((t) => t.at <= now).sort((a, b) => a.at - b.at)) if (t.on) { N.stopTimer(t); N.guard(t.f) }
};
// What a collection leaves to do: the callbacks of FinalizationRegistry.
let seen = %%collections();
let told = [], forced = false;
const sweep = () => { const n = %%collections(); if (n === seen) return; seen = n; N.collected?.(%%collections(true), forced); for (const x of %%finalize()) if (x[0].quiet) x[0](x[1]); else told.push(x) };
N.afterCollecting = () => { sweep(); if (told.length) { const l = told; told = []; for (const [f, held] of l) N.guard(() => N.inside(0, 0, N.process, () => f(held))) } };
N.collect = () => { const n = %%collections(); %%gc(); for (let i = 0; i < 100 && %%collections() === n; i++) ({ i }); if (%%collections() === n) %%enqueue(sweep); sweep() };
// What an explicit collection frees goes back to the system.
const trimmed = N.C('malloc_trim');
N.giveGc = (g) => { %%clean(); const f = { gc(o) { %%scrub(); forced = true; N.collect(); forced = false; trimmed(0); if (o !== null && typeof o === 'object' && o.execution === 'async') return Promise.resolve() } }.gc; Object.defineProperty(g, 'gc', { value: f, writable: true, enumerable: false, configurable: true }) };
// Runs each one, and holds on to none that has run.
const runAll = (l) => { for (let i = 0; i < l.length; i++) { const f = l[i]; l[i] = undefined; N.guard(f) } };
// How long there is nothing to do but wait.
const idle = (block, list) => {
  if (!block || list.length || ripe.length || fresh.length || pending.length || closing.length || immediateInfo[0] || unref.length || soon.length || told.length || N.owed || !N.alive()) return 0;
  let wait = timerAt >= 0 ? Math.max(0, timerAt - now) : -1; for (const t of due) { const d = Math.max(0, t.at - now); if (wait < 0 || d < wait) wait = d } return wait;
};
const immediates = () => processImmediate.call(N.process);
N.turn = (block) => {
  if (N.owed) { N.owed = false; N.guard(() => N.tick()) }
  N.afterCollecting();
  let l;
  if (pending.length) { l = pending; pending = []; runAll(l) }
  const list = ripe;
  if (list.length || fresh.length) { ripe = fresh; fresh = [] }
  // What libuv calls back may bring something, so it is asked again after that.
  let wait = idle(block, list), polled = false;
  // It has to have had a turn before anyone sleeps: only then does it hear of its threads. When that brings something to do, this was
  // the round's look around: what has been begun just now is not to be seen to end before the immediates.
  if (N.uv && wait) { N.guard(() => N.uv.run(2)); wait = idle(block, list); if (!wait) polled = true; else { const t = N.uv.timeout(); if (t >= 0 && (wait < 0 || t < wait)) wait = t } }
  N.beforePoll?.();
  if (N.metrics) N.metrics.loopCount++;
  if (!polled) { N.poll(Math.min(wait, 0x7fffffff)); if (N.uv) N.guard(() => N.uv.run(2)) }
  // What is to be told without waiting for the next round, such as how a write went: a few times over, so that no one starves.
  for (let i = 0; i < 8 && pending.length; i++) { l = pending; pending = []; runAll(l) }
  runAll(list);
  if (soon.length) { const u = soon; soon = []; runAll(u) }
  if (unref.length) runAll(unref.splice(0));
  if (N.traceOn?.(ENV)) for (const k of ['CheckImmediate', 'RunAndClearNativeImmediates']) traced(k)();
  if (immediateInfo[0] || immediateInfo[2]) { do { N.inside(0, 0, N.process, immediates) } while (immediateInfo[2] && N.process) }
  if (closing.length) { l = closing; closing = []; runAll(l) }
  N.afterCollecting();
  // Once a round, here: one that has just been told and set again waits until the round after has had its turn.
  if (timerAt >= 0 || due.length) { N.updateNow(); runTimers() }
};
const beforeExit = () => { N.emitDestroyed(); const over = traced('BeforeExit'); N.inside(0, 0, N.process, () => N.process.emit('beforeExit', N.exitCode())); over?.() };
N.exitCode = () => { const f = N.process[N.privateSymbols.exit_info_private_symbol]; return f[2] ? f[1] : 0 };
N.loop = () => {
  N.guard(() => N.tick()); N.begun = true; N.milestone?.('LOOP_START'); N.warnSync = !!N.option('--trace-sync-io'); if (N.worker) %%poke(N.worker.at + 64, 8, N.hr());
  for (;;) {
    N.afterCollecting(); if (N.alive()) { N.updateNow(); runTimers(); do N.turn(true); while (N.alive()) }
    beforeExit(); N.serialize?.();
    if (!N.alive()) break;
  }
  N.finish();
};
N.finish = () => {
  N.milestone?.('LOOP_EXIT');
  const { process } = N, f = process[N.privateSymbols.exit_info_private_symbol];
  if (!f[2]) {
    const p = globalThis[N.privateSymbols.entry_point_promise_private_symbol], m = globalThis[N.privateSymbols.entry_point_module_private_symbol];
    if (%%isPromise(p) && %%promiseState(p)[0] === 0 && m) {
      const at = N.stalled(m); if (at.length) { if (N.option('--warnings') !== false) for (const x of at) N.stderr(`Warning: Detected unsettled top-level await at ${x}\n`); f[1] = 13; f[2] = 1 }
    }
  }
  const code = N.exitCode(); f[0] = 1;
  try { process.emit('exit', code) } catch (e) { if (%%exiting()) throw e; N.fatal(e) }
  if (N.building?.()) { const c = N.exitCode(); if (c === 0) f.fill(0); N.leave(c); N.exit(c) }
  N.cleanup?.(); N.exit(N.exitCode());
};
