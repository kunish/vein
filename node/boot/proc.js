// Other programs, and signals.
const { sys, C, UV } = N;
const signals = N.bind('constants').os.signals, nameOf = {}; for (const k in signals) nameOf[signals[k]] ??= k; nameOf[6] = 'SIGABRT'; nameOf[29] = 'SIGIO';
N.signalName = (n) => nameOf[n];
const pipe2 = sys('pipe2'), fork = sys('fork'), dup2 = sys('dup2'), dup3 = sys('dup3'), fcntl = sys('fcntl'), open = sys('open'), waitpid = sys('waitpid'), socketpair = sys('socketpair'), die = C('_exit'), kill = sys('kill'), procmask = C('sigprocmask');
const blocked = N.view(128), none = N.view(128), counts = new Map(); let sigfd = -1;
const maskOf = (n) => { const b = N.view(128); b[(n - 1) >> 3] |= 1 << ((n - 1) & 7); return b };
N.block = (n) => procmask(0, maskOf(n), null); N.unblock = (n) => procmask(1, maskOf(n), null);
const deaf = () => { C('signal')(13, 1); C('signal')(25, 1) }; deaf(); N.onRevive(() => { deaf(); sigfd = -1; counts.clear(); active.clear(); own.clear() }); // SIGPIPE and SIGXFSZ are ignored: writes tell of it instead.
const strings = (l) => { const keep = l.map((s) => { const b = N.bytes(String(s)), z = new Uint8Array(b.length + 1); z.set(b); return z }), t = new BigUint64Array(l.length + 1); keep.forEach((b, i) => { t[i] = BigInt(N.addr(b)) }); t.keep = keep; return t };
// Starts a program. `fds[i]` is what its descriptor i is to be: a descriptor of ours, or -1 for nothing.
N.spawn = (o, fds) => {
  const p = N.view(8); let r = pipe2(p, 0x80000); if (r < 0) return r;
  const [rd, wr] = [p.dv.getInt32(0, true), p.dv.getInt32(4, true)];
  const args = strings(o.args?.length ? o.args : [o.file]), env = o.envPairs ? strings(o.envPairs) : null, err = N.view(4); N.lent = env;
  const environ = N.sym('environ'), slot = N.view(8); if (env) slot.dv.setBigUint64(0, BigInt(N.addr(env)), true);
  const file = N.path(String(o.file)), cwd = o.cwd != null ? N.path(o.cwd) : null;
  const pid = fork();
  if (pid === 0) {
    const bad = (e) => { err.dv.setInt32(0, e, true); N.write(wr, err, 4); die(127) };
    if (o.detached) C('setsid')();
    for (let i = 0; i < fds.length; i++) if (fds[i] >= 0 && fds[i] < i) { const n = fcntl(fds[i], 1030, fds.length); if (n < 0) bad(n); fds[i] = n }
    for (let i = 0; i < fds.length; i++) {
      let from = fds[i], own = false;
      if (from < 0) { if (i >= 3) continue; from = open('/dev/null', i === 0 ? 0 : 2, 0); own = true; if (from < 0) bad(from) }
      if (from === i) { const f = fcntl(i, 1, 0); fcntl(i, 2, f & ~1) } else { const e = dup2(from, i); if (e < 0) bad(e) }
      if (i <= 2 && !own) { const f = fcntl(i, 3, 0); if (f & 0x800) fcntl(i, 4, f & ~0x800) }
      if (own && from > 2) N.close(from);
    }
    if (cwd) { const e = sys('chdir')(cwd); if (e < 0) bad(e) }
    if ((o.uid != null || o.gid != null) && C('getuid')() === 0) sys('setgroups')(0, null);
    if (o.gid != null) { const e = sys('setgid')(o.gid); if (e < 0) bad(e) } if (o.uid != null) { const e = sys('setuid')(o.uid); if (e < 0) bad(e) }
    if (env) C('memcpy')(environ, slot, 8);
    for (let i = 1; i < 32; i++) if (i !== 9 && i !== 19) C('signal')(i, 0);
    procmask(2, none, null);
    bad(sys('execvp')(file, args));
  }
  N.close(wr); if (pid < 0) { N.close(rd); return pid }
  r = N.read(rd, err, 4); N.close(rd);
  if (r === 4) { waitpid(pid, null, 0); return err.dv.getInt32(0, true) }
  return pid;
};
N.pair = () => { const b = N.view(8), r = socketpair(1, 0x80801, 0, b); return r < 0 ? r : [b.dv.getInt32(0, true), b.dv.getInt32(4, true)] };
const status = N.view(4);
const ended = (pid, flags) => { const r = waitpid(pid, status, flags); if (r <= 0) return r === 0 ? null : [0, 0]; const s = status.dv.getInt32(0, true), sig = s & 127; return [sig ? 0 : s >> 8 & 255, sig] };

class Process extends N.HandleWrap {
  constructor() { super(N.providers.PROCESSWRAP) }
  spawn(o) {
    N.permit('ChildProcess', o.file);
    const fds = [], opened = []; let bad = 0;
    for (const s of o.stdio ?? []) {
      if (s.type === 'ignore') fds.push(-1);
      else if (s.type === 'pipe' || s.type === 'overlapped') { const p = N.pair(); if (typeof p === 'number') { bad = p; break } s.handle._fd = p[0]; N.hide(s.handle); opened.push(p); fds.push(p[1]) } else if (s.type === 'wrap') fds.push(s.handle._fd); else fds.push(s.fd ?? fds.length);
    }
    const r = bad || N.spawn(o, fds.slice());
    for (const p of opened) N.close(p[1]);
    if (r < 0) return r;
    this.pid = r;
    const pfd = sys('syscall')(434, r, 0); sys('fcntl')(pfd, 2, 1);
    const h = this._poll = { fd: pfd, events: 1, call: () => { const e = ended(r, 1); if (!e) return; this._gone = true; this._drop(); N.callback(this, 'onexit', e[0], e[1] ? nameOf[e[1]] : '') } };
    N.watch(h); this._start(); N.hide(this); return 0;
  }
  _drop() { if (!this._poll) return; N.unwatch(this._poll); N.close(this._poll.fd); this._poll = null; this._stop() } _shut() { this._drop() }
  kill(sig) { if (this._gone || !this.pid) return UV.ESRCH; return kill(this.pid, sig) }
}
N.define('process_wrap', { Process });

const poll = C('poll');
N.define('spawn_sync', { spawn(o) {
  N.permit('ChildProcess', typeof o.file === 'string' ? o.file : '');
  const n = o.stdio.length, fds = [], mine = [], theirs = [], out = Array(n).fill(null); let error = 0, killed = false;
  o.stdio.forEach((s, i) => { if (s.type === 'ignore') fds.push(-1); else if (s.type === 'pipe' || s.type === 'overlapped') { const p = N.pair(); mine.push({ i, fd: p[0], input: s.readable ? N.bytes(s.input ?? '') : null, at: 0, w: !!s.readable, r: !!s.writable, got: [], n: 0 }); theirs.push(p[1]); fds.push(p[1]); if (s.writable) out[i] = 1 } else fds.push(s.type === 'inherit' ? i : s.fd) });
  const pid = N.spawn(o, fds); for (const f of theirs) N.close(f);
  if (pid < 0) { for (const m of mine) N.close(m.fd); return { pid: 0, error: pid, status: null, signal: null, output: null } }
  const end = o.timeout > 0 ? N.hr() + o.timeout * 1e6 : Infinity, sig = o.killSignal || 15;
  let all = 0; const stop = (e) => { if (killed) return; killed = true; error ||= e; const r = kill(pid, sig); if (r < 0 && r !== -3) { error ||= r; kill(pid, 9) } };
  const buf = new Uint8Array(65536), pfd = sys('syscall')(434, pid, 0); let gone = null;
  const live = [...mine], shut = (m) => { N.close(m.fd); live.splice(live.indexOf(m), 1) };
  for (const m of [...live]) if (m.w && !m.input.length) { sys('shutdown')(m.fd, 1); m.w = false; if (!m.r) shut(m) }
  while (live.length || !gone) {
    if (killed && gone) break;
    const p = N.view((live.length + 1) * 8); live.forEach((m, i) => { p.dv.setInt32(i * 8, m.fd, true); p.dv.setInt16(i * 8 + 4, (m.r ? 1 : 0) | (m.w ? 4 : 0), true) }); const k = live.length; p.dv.setInt32(k * 8, gone ? -1 : pfd, true); p.dv.setInt16(k * 8 + 4, 1, true);
    const wait = killed || end === Infinity ? -1 : Math.max(0, Math.ceil((end - N.hr()) / 1e6));
    poll(p, k + 1, wait);
    if (!killed && N.hr() >= end) stop(UV.ETIMEDOUT);
    [...live].forEach((m, i) => {
      const what = p.dv.getInt16(i * 8 + 6, true); if (!what) return;
      if (m.w && what & 4) { const r = N.write(m.fd, m.input.subarray(m.at), m.input.length - m.at); if (r >= 0) m.at += r; if (r < 0 && r !== -11 || m.at >= m.input.length) { if (r < 0 && r !== -11 && r !== -32) error ||= r; m.w = false; sys('shutdown')(m.fd, 1); if (!m.r) { shut(m); return } } }
      if (m.r && what & (1 | 16 | 8)) { const r = N.read(m.fd, buf, 65536); if (r > 0) { m.n += r; m.got.push(buf.slice(0, r)); all += r; if (o.maxBuffer > 0 && all > o.maxBuffer) stop(UV.ENOBUFS) } else if (r !== -11) shut(m) } else if (!m.r && what & (16 | 8)) shut(m);
    });
    if (!gone && p.dv.getInt16(k * 8 + 6, true)) gone = ended(pid, 1);
  }
  for (const m of [...live]) shut(m); N.close(pfd); gone ??= ended(pid, 0);
  for (const m of mine) if (out[m.i]) { const b = new Uint8Array(m.n); let at = 0; for (const x of m.got) { b.set(x, at); at += x.length } out[m.i] = N.buffer(b) }
  const r = { pid, status: gone[1] ? null : gone[0], signal: gone[1] ? nameOf[gone[1]] : null, output: out }; if (error) r.error = error; return r;
} });

// Signals are blocked and read from a descriptor instead, so that they come when the loop is ready.
const active = new Set();
// How often this process sent itself one that it listens for: the system would make several waiting ones into one.
const own = new Map(); N.hears = (n) => { for (const h of active) if (h._num === n) return true; return false }; N.sentSelf = (n) => own.set(n, (own.get(n) ?? 0) + 1);
// One batch a round: a signal that comes while these are told is for the next one.
const update = () => { const m = N.view(128); for (const k of counts.keys()) m[(k - 1) >> 3] |= 1 << ((k - 1) & 7); if (sigfd < 0) { sigfd = sys('signalfd')(-1, m, 0x80800); N.watch({ fd: sigfd, events: 1, call() { const b = N.view(32 * 128), l = N.read(sigfd, b, 32 * 128); for (let i = 0; i + 128 <= l; i += 128) { const n = b.dv.getUint32(i, true); if (n === 10 && wake) N.guard(wake); if (n === 17) N.childGone?.(); let times = own.get(n) || 1; own.delete(n); while (times--) for (const h of [...active]) if (h._num === n && active.has(h)) N.guard(() => h._told ? h._told(false) : N.callback(h, 'onsignal', n)) } } }) } else sys('signalfd')(sigfd, m, 0x80800) };
let wake; N.onDebugSignal = (f) => { wake = f; N.onSignal(10) };
N.onSignal = (n) => { counts.set(n, (counts.get(n) ?? 0) + 1); N.block(n); update() }; N.offSignal = (n) => { const c = counts.get(n) - 1; if (c) counts.set(n, c); else { counts.delete(n); update(); N.unblock(n) } };
class Signal extends N.HandleWrap {
  constructor() { super(N.providers.SIGNALWRAP) }
  start(n) { if (n === 27 && N.agent?.listening()) N.process.emitWarning('process.on(SIGPROF) is reserved while debugging'); if (n <= 0 || n > 64 || n === 9 || n === 19 || n === 32 || n === 33) return UV.EINVAL; if (this._num) { if (this._num === n) return 0; this.stop() } this._num = n; N.hide(this); active.add(this); N.onSignal(n); this._start(); return 0 }
  stop() { if (this._num) { active.delete(this); N.offSignal(this._num); this._num = 0; this._stop() } return 0 } _shut() { this.stop() }
}
N.branded(Signal);
N.define('signal_wrap', { Signal });
{ const was = N.bind('contextify'), take = () => { const b = N.view(128), t = N.view(16); return C('sigtimedwait')(maskOf(2), b, t) === 2 };
  const plain = N.limited; N.limited = (timeout, sigint, f) => { if (!sigint) return plain(timeout, sigint, f); N.block(2); try { return plain(timeout, sigint, f) } finally { take(); if (!counts.has(2)) N.unblock(2) } };
  let deep = 0; const waits = () => { const m = N.view(128); C('sigpending')(m); return !!(m[0] & 2) };
  was.watchdogHasPendingSigint = waits; was.startSigintWatchdog = () => { N.block(2); deep++; return true }; was.stopSigintWatchdog = () => { deep--; const hit = take(); if (!deep && !counts.has(2)) N.unblock(2); return hit } }
// What `--trace-sigint` does: say where the program was, then let the signal end it.
class TraceSigintWatchdog extends N.HandleWrap {
  constructor() { super(N.providers.SIGINTWATCHDOG ?? 0) }
  start() {
    if (this._on) return; N.hide(this); this._on = true; Object.defineProperty(this, '_on', { enumerable: false });
    this._told = (busy) => {
      N.stderr('KEYBOARD_INTERRUPT: Script execution was interrupted by `SIGINT`\n');
      if (busy) for (const c of (%%sites(null) ?? []).filter((c) => c[2] && !/^(native|node:vein)/.test(c[2])).slice(0, 10)) { const at = `${c[2]}:${c[3]}:${c[4]}`; N.stderr(c[0] ? `    at ${c[0]} (${at})\n` : `    at ${at}\n`) }
      this.stop(); C('raise')(2);
    }; Object.defineProperty(this, '_told', { enumerable: false });
    this._num = 2; Object.defineProperty(this, '_num', { enumerable: false }); this._gone = false; active.add(this); N.onSignal(2); %%trap(() => this._told(true));
  }
  stop() { if (!this._on) return; this._on = false; %%trap(undefined); active.delete(this); N.offSignal(2) }
}
N.define('watchdog', { TraceSigintWatchdog });
