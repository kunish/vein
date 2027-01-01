// Files, on libc. Work that Node hands to its threads is done at once and told later.
const { C, sys, UV } = N;
const kPromise = N.symbols.fs_use_promises_symbol;
const P = N.path;
class FSReqCallback extends N.AsyncWrap { constructor(bigint) { super(N.providers.FSREQCALLBACK); this.bigint = bigint } }
class FSReqPromise extends N.AsyncWrap { constructor() { super(N.providers.FSREQPROMISE) } }
N.FSReqCallback = FSReqCallback;
Object.defineProperty(FSReqCallback.prototype, 'resourceName', { value: 'FSReqCallback' }); Object.defineProperty(FSReqPromise.prototype, 'resourceName', { value: 'FSReqPromise' });
const fail = (r, syscall, path, dest, message) => N.uvError(r, syscall, message, path, dest);
// Wraps `f`, which throws or answers, for its three ways of being called: `at` is where the request goes.
N.fsCall = (req, f) => {
  if (req === kPromise) {
    const wrap = new FSReqPromise(); let ok, bad; const p = new Promise((a, b) => { ok = a; bad = b });
    N.requests.add(wrap);
    const end = (g, v) => N.work(() => { N.requests.delete(wrap); N.inside(wrap[N.kId], N.trigger(), wrap, () => g(v)); N.gone(wrap) });
    f((e, v) => e ? end(bad, e) : end(ok, v)); return p;
  }
  N.requests.add(req);
  f((e, v) => N.work(() => { N.requests.delete(req); if (e) N.callback(req, 'oncomplete', e); else if (v === undefined) N.callback(req, 'oncomplete', null); else N.callback(req, 'oncomplete', null, v); N.gone(req) }));
};
const isReq = (v) => v === kPromise || v !== null && typeof v === 'object' && (v instanceof FSReqCallback || 'oncomplete' in v);
const out = {};
// What the traces call each of them, when it is something else.
const traces = { readBuffers: 'read', writeBuffer: 'write', writeBuffers: 'write', writeString: 'write', copyFile: 'copyfile', existsSync: 'access' };
const soon = { ...traces, readdir: 'scandir', utimes: 'utime', futimes: 'futime', lutimes: 'lutime' };
const FS = 'node,node.fs,node.fs.sync', FA = 'node,node.fs,node.fs.async';
const def = (name, at, f) => { const long = { [name](...a) { const req = a[at]; if (!isReq(req) && N.warnSync) N.stderr(`(node:${C('getpid')()}) WARNING: Detected use of sync API\n${N.callsText()}\n`); if (!isReq(req)) return N.traceOn && N.traceOn(FS) ? N.traced(FS, 'fs.sync.' + (traces[name] ?? name), () => f(...a)) : f(...a); const over = N.traceOn?.(FA) && N.traceLong(FA, soon[name] ?? name, {}); return N.fsCall(req, (done) => { if (over) { const was = done; done = (...x) => { over({}); was(...x) } } let v; a[at] = undefined; try { v = f.apply({ async: true, req }, a) } catch (e) { if (%%exiting()) throw e; return done(e) } done(null, v) }) } }[name];
  // Most calls want the answer at once and nobody looks on.
  out[name] = at > 5 || f.length > 7 ? long : { [name](a, b, c, d, e, g, h) { const req = at === 0 ? a : at === 1 ? b : at === 2 ? c : at === 3 ? d : at === 4 ? e : g; return isReq(req) || N.warnSync || N.traceOn && N.traceOn(FS) ? long.call(this, a, b, c, d, e, g, h) : f(a, b, c, d, e, g, h) } }[name] };
const ok = (r, syscall, path, dest) => { if (r < 0) throw fail(r, syscall, path, dest); return r };
const plain = (cname, syscall = cname) => { const f = sys(cname); return (p) => { ok(f(P(p)), syscall, p) } };

// stat
const statx = sys('statx'), sx = N.view(256), makedev = (a, b) => (b & 0xff) + ((a & 0xfff) << 8) + ((b & ~0xff) << 12 >>> 0);
const fill = (bigint, a) => {
  if (!bigint && %%statFill(sx, a)) return a;
  const d = sx.dv, u = (o) => d.getUint32(o, true), q = (o) => bigint ? d.getBigInt64(o, true) : Number(d.getBigInt64(o, true)), n = bigint ? BigInt : (x) => x;
  a[0] = n(makedev(u(136), u(140))); a[1] = n(d.getUint16(28, true)); a[2] = n(u(16)); a[3] = n(u(20)); a[4] = n(u(24)); a[5] = n(makedev(u(128), u(132))); a[6] = n(u(4)); a[7] = q(32); a[8] = q(40); a[9] = q(48);
  a[10] = q(64); a[11] = n(u(72)); a[12] = q(112); a[13] = n(u(120)); a[14] = q(96); a[15] = n(u(104)); a[16] = q(80); a[17] = n(u(88));
  return a;
};
const arr = (bigint) => bigint ? new BigInt64Array(36) : new Float64Array(36);
const AT = -100, NOFOLLOW = 0x100, EMPTY = 0x1000;
const rawStat = (fd, p, flags) => statx(fd, p, flags, 0xfff, sx);
N.fstat = (fd) => rawStat(fd, '', EMPTY) < 0 ? undefined : fill(false, arr(false));
N.statPath = (p) => rawStat(AT, P(p), 0) < 0 ? undefined : fill(false, arr(false));
const kept = (a) => { (typeof a[0] === 'bigint' ? out.bigintStatValues : out.statValues).set(a); return a };
def('stat', 2, function(p, bigint, _, quiet) { const r = rawStat(AT, P(p), 0); if (r < 0) { if (quiet === false && (r === -2 || r === -20)) return undefined; throw fail(r, 'stat', p) } return kept(fill(bigint, arr(bigint))) });
def('lstat', 2, function(p, bigint, _, quiet) { const r = rawStat(AT, P(p), NOFOLLOW); if (r < 0) { if (quiet === false && (r === -2 || r === -20)) return undefined; throw fail(r, 'lstat', p) } return kept(fill(bigint, arr(bigint))) });
def('fstat', 2, function(fd, bigint, _, quiet) { const r = rawStat(fd, '', EMPTY); if (r < 0) { if (quiet) return undefined; throw fail(r, 'fstat') } return kept(fill(bigint, arr(bigint))) });
const sf = N.view(128), sfs = sys('statfs');
def('statfs', 2, (p, bigint) => { ok(sfs(P(p), sf), 'statfs', p); const a = bigint ? new BigInt64Array(7) : new Float64Array(7); [0, 8, 16, 24, 32, 40, 48].forEach((o, i) => { const v = sf.dv.getBigInt64(o, true); a[i] = bigint ? v : Number(v) }); return a });

const access = sys('access'), open = sys('open'), closeFd = sys('close'), read = sys('read'), pread = sys('pread'), write = sys('write'), pwrite = sys('pwrite'), readv = sys('readv'), writev = sys('writev'), preadv = sys('preadv'), pwritev = sys('pwritev');
N.close = closeFd; N.read = read; N.write = write;
const O_CLOEXEC = 0x80000;
def('access', 2, (p, mode) => { ok(access(P(p), mode), 'access', p) });
out.existsSync = (p) => access(P(p), 0) === 0;
const tracked = N.tracked = new Set();
// In a worker: what was opened with a number only, to be closed at its end.
const fds = N.worker?.track ? new Set() : null, opened = (fd) => { if (fds.has(fd)) N.process.emitWarning(`File descriptor ${fd} opened in unmanaged mode twice`); fds.add(fd) };
if (fds) N.closeOwn = () => { for (const fd of fds) closeFd(fd) };
def('open', 3, (p, flags, mode) => { const r = ok(open(P(p), flags | O_CLOEXEC, mode), 'open', p); if (fds) opened(r); return r });
def('close', 1, (fd) => { if (N.handleFds?.has(fd)) N.handleFds.get(fd)(); if (fds && !fds.delete(fd)) N.process.emitWarning(`File descriptor ${fd} closed but not opened in unmanaged mode`); ok(closeFd(fd), 'close') });
const big = (v) => typeof v === 'bigint' && v <= 9007199254740991n ? Number(v) : v;
const slow = (fd) => { const s = N.fstat(fd); return s && (s[1] & 0o170000) !== 0o100000 };
const pfd = N.view(8), poll = C('poll');
N.ready = (fd, events) => { pfd.dv.setInt32(0, fd, true); pfd.dv.setInt16(4, events, true); pfd.dv.setInt16(6, 0, true); return poll(pfd, 1, 0) > 0 };
const readAt = (fd, b, off, len, pos) => { pos = big(pos); const at = N.addr(b) + (off || 0), r = pos === null || pos === undefined || pos < 0 ? read(fd, at, len) : pread(fd, at, len, pos); return b.length < 0 ? 0 : r };
// A read that would block waits its turn in the loop.
const patient = (name, ready, f) => { const was = out[name], at = was.at; out[name] = { [name](...a) { const req = a[at]; if (!isReq(req) || !slow(a[0]) || N.ready(a[0], ready)) return was(...a); return N.fsCall(req, (done) => { const h = { fd: a[0], events: ready === 1 ? 1 : 4, call() { N.unwatch(h); let v; try { v = f(...a) } catch (e) { return done(e) } done(null, v) } }; if (N.watch(h) < 0) h.call() }) } }[name] };
// Opening a named pipe waits for the other end, so a thread of libuv does it.
const opening = new Map(); let toldOpen = 0; N.onRevive(() => { toldOpen = 0 });
const openLater = (p, flags, mode, cb) => {
  flags |= O_CLOEXEC; const path = P(p); if ((flags & 3) === 2 || flags & 0x800 || rawStat(AT, path, 0) < 0 || (sx.dv.getUint16(28, true) & 0o170000) !== 0o010000) return cb(open(path, flags, mode));
  N.shim(); toldOpen ||= N.cb((at, r) => { const cb = opening.get(at); opening.delete(at); cb(r | 0); return 0 });
  const at = N.C('vein_open_file', 'libvein.so')(N.uvLoop(), path, flags, mode, toldOpen); if (!at) return cb(UV.ENOMEM); opening.set(at, cb);
};
{ const was = out.open; out.open = { open(...a) { if (!isReq(a[3])) return was(...a); const [p, flags, mode, req] = a; let slow; try { slow = rawStat(AT, P(p), 0) >= 0 && (sx.dv.getUint16(28, true) & 0o170000) === 0o010000 } catch {} if (!slow) return was(...a); return N.fsCall(req, (done) => openLater(p, flags, mode, (r) => { if (r < 0) done(fail(r, 'open', p)); else { if (fds) opened(r); done(null, r) } })) } }.open }
const doRead = (fd, b, off, len, pos) => ok(readAt(fd, N.bytes(b), off, len, pos), 'read');
def('read', 5, doRead); out.read.at = 5; patient('read', 1, doRead);
const vec = (bufs) => { const v = new BigUint64Array(bufs.length * 2 || 1); bufs.forEach((b, i) => { b = N.bytes(b); v[i * 2] = BigInt(N.addr(b)); v[i * 2 + 1] = BigInt(b.length) }); return v };
const IOV_MAX = 1024;
const doReadv = (fd, bufs, pos) => { pos = big(pos); const v = vec(bufs); return ok(pos !== null && pos !== undefined && pos >= 0 ? preadv(fd, v, Math.min(bufs.length, IOV_MAX), pos) : readv(fd, v, Math.min(bufs.length, IOV_MAX)), 'read') };
def('readBuffers', 3, doReadv); out.readBuffers.at = 3; patient('readBuffers', 1, doReadv);
const wait = (fd) => { pfd.dv.setInt32(0, fd, true); pfd.dv.setInt16(4, 4, true); poll(pfd, 1, -1) };
const writeAt = (fd, at, len, pos) => { pos = big(pos); return typeof pos === 'number' && pos >= 0 ? pwrite(fd, at, len, pos) : write(fd, at, len) };
// Synchronous writes give their error through `ctx`.
const told = (ctx, r) => { if (r < 0) { if (ctx) { ctx.errno = r; ctx.code = N.errName(r); ctx.syscall = 'write'; return 0 } throw fail(r, 'write') } return r };
def('writeBuffer', 5, (fd, b, off, len, pos, _, ctx) => { b = N.bytes(b); const r = writeAt(fd, N.addr(b) + (off || 0), len ?? b.length, pos); return told(ctx, b.length < 0 ? 0 : r) });
// The system takes so many at a time, and not always all of them: goes on until everything is written.
const writeAll = (fd, bufs, pos) => {
  const v = vec(bufs), at = N.addr(v), placed = typeof pos === 'number' && pos >= 0; let i = 0, total = 0;
  while (i < bufs.length) {
    const n = Math.min(bufs.length - i, IOV_MAX); let r = placed ? pwritev(fd, at + i * 16, n, pos + total) : writev(fd, at + i * 16, n);
    if (r === -4) continue; if (r <= 0) return total || r; total += r;
    for (; i < bufs.length; i++) { const len = Number(v[i * 2 + 1]); if (r < len) { v[i * 2] += BigInt(r); v[i * 2 + 1] -= BigInt(r); break } r -= len }
  }
  return total;
};
def('writeBuffers', 3, (fd, bufs, pos) => ok(writeAll(fd, bufs, big(pos)), 'write'));
def('writeString', 4, (fd, s, pos, enc, _, ctx) => { const b = new Uint8Array(%%bufBytes(s, N.enc[enc ?? 'utf8'] ?? 1)); return told(ctx, writeAt(fd, b, b.length, pos)) });
out.readFileUtf8 = (p, flags) => {
  let fd = p; if (typeof p !== 'number') fd = ok(open(P(p), flags | O_CLOEXEC, 0o666), 'open', p);
  try {
    let b = N.scratch, n = 0;
    for (;;) { if (n === b.length) { const m = new Uint8Array(Math.max(n * 2, b === N.scratch && rawStat(fd, '', EMPTY) >= 0 ? Number(sx.dv.getBigInt64(40, true)) + 1 : 0)); m.set(b); b = m } const r = read(fd, N.addr(b) + n, b.length - n); if (r < 0) throw typeof p === 'number' ? fail(r, 'read') : fail(r, 'read'); if (r === 0) break; n += r }
    return %%bufText(b, 0, n, 1);
  } finally { if (typeof p !== 'number') closeFd(fd) }
};
out.writeFileUtf8 = (p, data, flag, mode) => { let fd = p; if (typeof p !== 'number') fd = ok(open(P(p), flag | O_CLOEXEC, mode), 'open', p); try { const b = new Uint8Array(%%bufBytes(data, 1)); let at = 0; while (at < b.length) { const r = write(fd, N.addr(b) + at, b.length - at); if (r === -11) { wait(fd); continue } if (r < 0) throw fail(r, 'write', typeof p === 'number' ? undefined : p); at += r } } finally { if (typeof p !== 'number') closeFd(fd) } };
for (const [name, l] of [['readFileUtf8', ['open', 'read', 'close']], ['writeFileUtf8', ['open', 'write', 'close']], ['existsSync', ['access']]]) {
  const f = out[name]; out[name] = { [name](p, a, b, c) { if (N.traceOn?.(FS)) for (const k of l) if (typeof p !== 'number' || k !== 'open' && k !== 'close') N.traced(FS, 'fs.sync.' + k, () => {}); return f(p, a, b, c) } }[name];
}
const two = (name, syscall = name) => { const f = sys(name); return (a, b) => { ok(f(P(a), P(b)), syscall, a, b) } };
def('rename', 2, two('rename')); def('link', 2, two('link'));
{ const f = sys('symlink'); def('symlink', 3, (target, path) => { ok(f(P(target), P(path)), 'symlink', target, path) }) }
def('unlink', 1, plain('unlink')); def('rmdir', 1, plain('rmdir'));
const onFd = (cname, syscall = cname) => { const f = sys(cname); return (fd) => { ok(f(fd), syscall) } };
def('fsync', 1, onFd('fsync')); def('fdatasync', 1, onFd('fdatasync'));
{ const f = sys('ftruncate'); def('ftruncate', 2, (fd, n) => { ok(f(fd, n), 'ftruncate') }) }
{ const f = sys('chmod'); def('chmod', 2, (p, m) => { ok(f(P(p), m), 'chmod', p) }) } { const f = sys('fchmod'); def('fchmod', 2, (fd, m) => { ok(f(fd, m), 'fchmod') }) }
for (const n of ['chown', 'lchown']) { const f = sys(n); def(n, 3, (p, u, g) => { ok(f(P(p), u, g), n, p) }) } { const f = sys('fchown'); def('fchown', 3, (fd, u, g) => { ok(f(fd, u, g), 'fchown') }) }
const mkdir = sys('mkdir');
const mkdirs = (p, mode) => {
  // Climbs to the first directory there is, then makes the rest on the way down. Answers with the topmost one made.
  let first; const todo = [N.text(N.bytes(p))];
  while (todo.length) {
    const d = todo.pop(), r = mkdir(d, mode);
    if (r === 0) first ??= d; else if (r === -2) { const up = d.replace(/\/+$/, '').replace(/\/[^/]*$/, '') || (d[0] === '/' ? '/' : '.'); if (up === d || up === '.') { if (up === '.' && d !== '.') throw fail(r, 'mkdir', p); throw fail(r, 'mkdir', p) } todo.push(d, up) } else { const s = N.statPath(d); if (s && (s[1] & 0o170000) === 0o040000) continue; if (r === -17 && todo.length) throw fail(-20, 'mkdir', p); throw fail(s && r === -17 ? r : r, 'mkdir', d === todo[0] ? p : p) }
  }
  return first;
};
def('mkdir', 3, (p, mode, recursive) => { if (recursive) return mkdirs(p, mode); ok(mkdir(P(p), mode), 'mkdir', p) });
{ const f = C('mkdtemp'); def('mkdtemp', 2, (prefix, encoding) => { const p = N.bytes(prefix), b = new Uint8Array(p.length + 7); b.set(p); for (let i = 0; i < 6; i++) b[p.length + i] = 88; if (!f(b)) throw fail(-N.errno(), 'mkdtemp', N.text(b, 0, b.length - 1)); return N.encoded(b.subarray(0, b.length - 1), encoding) }) }
const readlink = sys('readlink'), linkbuf = new Uint8Array(4097);
def('readlink', 2, (p, encoding) => { const n = ok(readlink(P(p), linkbuf, 4096), 'readlink', p); return N.encoded(linkbuf.slice(0, n), encoding) });
{ const f = C('realpath'), free = C('free'); def('realpath', 2, (p, encoding) => { const at = f(P(p), null); if (!at) throw fail(-N.errno(), 'realpath', p); const b = N.peek(at, C('strlen')(at)); free(at); return N.encoded(b, encoding) }) }
// Directories. d_ino 0, d_off 8, d_reclen 16, d_type 18, d_name 19.
const getdents = sys('getdents64'), TYPES = { 1: 4, 2: 5, 4: 2, 6: 7, 8: 1, 10: 3, 12: 6 };
const entries = N.entries = (fd, b = new Uint8Array(65536)) => { const n = getdents(fd, b, b.length); if (n < 0) return n; const d = new DataView(b.buffer), l = []; for (let at = 0; at < n;) { const len = d.getUint16(at + 16, true), type = b[at + 18]; let e = at + 19; while (b[e]) e++; if (!(b[at + 19] === 46 && (e === at + 20 || b[at + 20] === 46 && e === at + 21))) l.push([b.slice(at + 19, e), TYPES[type] ?? 0]); at += len } return n ? l : null };
def('readdir', 3, (p, encoding, types) => {
  const fd = ok(open(P(p), 0x90000, 0), 'scandir', p), all = [];
  try { for (;;) { const l = entries(fd); if (typeof l === 'number') throw fail(l, 'scandir', p); if (!l) break; for (const x of l) all.push(x) } } finally { closeFd(fd) }
  const key = (x) => %%bufText(x[0], 0, undefined, 4); const keyed = all.map((x) => [key(x), x]).sort((a, b) => a[0] < b[0] ? -1 : 1).map((x) => x[1]);
  const names = keyed.map((x) => N.encoded(x[0], encoding)); return types ? [names, keyed.map((x) => x[1])] : names;
});
const ts = (list) => { const b = new BigInt64Array(4); list.forEach((t, i) => { if (t === Infinity) { b[i * 2 + 1] = 0x3fffffffn; return } if (t === -Infinity) { b[i * 2 + 1] = 0x3ffffffen; return } const s = Math.floor(t); b[i * 2] = BigInt(s); b[i * 2 + 1] = BigInt(Math.floor((t - s) * 1e6 + 0.0005) * 1000) }); return b };
{ const f = sys('utimensat'), g = sys('futimens');
  def('utimes', 3, (p, a, m) => { ok(f(AT, P(p), ts([a, m]), 0), 'utime', p) }); def('lutimes', 3, (p, a, m) => { ok(f(AT, P(p), ts([a, m]), NOFOLLOW), 'lutime', p) }); def('futimes', 3, (fd, a, m) => { ok(g(fd, ts([a, m])), 'futime') }) }
const copyRange = sys('sendfile');
def('copyFile', 3, (a, b, mode) => {
  const from = open(P(a), O_CLOEXEC, 0); if (from < 0) throw fail(from, 'copyfile', a, b);
  let to = -1, r = 0;
  try {
    const s = N.fstat(from); if ((s[1] & 0o170000) === 0o040000) throw fail(-21, 'copyfile', a, b);
    if (mode & 4) throw fail(-95, 'copyfile', a, b);
    to = open(P(b), 0x80041 | (mode & 1 ? 0x80 : 0), s[1] & 0o7777); if (to < 0) throw fail(to, 'copyfile', a, b);
    const t = N.fstat(to); if (t[0] === s[0] && t[7] === s[7]) return;
    ok(sys('ftruncate')(to, 0), 'copyfile', a, b); ok(sys('fchmod')(to, s[1] & 0o7777), 'copyfile', a, b);
    for (;;) { r = copyRange(to, from, null, 0x7ffff000); if (r === -22 || r === -38) { const buf = new Uint8Array(65536); while ((r = read(from, buf, 65536)) > 0) { let at = 0; while (at < r) at += ok(write(to, N.addr(buf) + at, r - at), 'copyfile', a, b) } } if (r <= 0) break }
    if (r < 0) throw fail(r, 'copyfile', a, b);
  } finally { closeFd(from); if (to >= 0) closeFd(to) }
});
const kindOf = (p) => { const s = N.statPath(p); return s ? (s[1] & 0o170000) === 0o040000 ? 1 : 0 : -2 };
out.internalModuleStat = (a, b) => kindOf(typeof a === 'string' ? a : b);
out.getFormatOfExtensionlessFile = (p) => { const fd = open(P(p), O_CLOEXEC, 0); if (fd < 0) return 0; const b = new Uint8Array(4), n = read(fd, b, 4); closeFd(fd); return n === 4 && b[0] === 0 && b[1] === 0x61 && b[2] === 0x73 && b[3] === 0x6d ? 1 : 0 };
out.legacyMainResolve = (dir, main, base) => {
  const { resolve } = N.require('path');
  const isFile = (p) => { N.permit('FileSystemRead', p); return kindOf(p) === 0 };
  if (main) { const l = ['', '.js', '.json', '.node', '/index.js', '/index.json', '/index.node']; for (let i = 0; i < l.length; i++) if (isFile(resolve(dir, main) + l[i])) return i }
  const l = ['index.js', 'index.json', 'index.node']; for (let i = 0; i < 3; i++) if (isFile(resolve(dir, l[i]))) return 7 + i;
  const first = resolve(dir, main || './index.js');
  if (typeof base !== 'string') throw N.codeError(TypeError, 'ERR_INVALID_ARG_TYPE', 'The "base" argument must be of type string or an instance of URL.');
  if (!URL.canParse(base)) throw N.codeError(TypeError, 'ERR_INVALID_URL', 'Invalid URL');
  throw N.codeError(Error, 'ERR_MODULE_NOT_FOUND', `Cannot find package '${first}' imported from ${N.require('internal/url').fileURLToPath(base)}`);
};
// `fs.cp`.
out.cpSyncCheckPaths = (src, dest, dereference, recursive) => {
  const { resolve, dirname } = N.require('path'), code = (c, m, extra) => { const e = N.codeError(Error, c, m); return e };
  src = N.text(N.bytes(src)); dest = N.text(N.bytes(dest));
  const look = (p) => rawStat(AT, p, dereference ? 0 : NOFOLLOW) < 0 ? undefined : fill(false, arr(false)), S = (s) => s && s[1] & 0o170000, a = look(src), b = look(dest);
  if (!a) throw fail(rawStat(AT, src, dereference ? 0 : NOFOLLOW), dereference ? 'stat' : 'lstat', src);
  const aDir = S(a) === 0o040000, bDir = S(b) === 0o040000;
  const bad = (c, m) => { throw code(c, m) };
  if (b) { if (a[0] === b[0] && a[7] === b[7]) bad('ERR_FS_CP_EINVAL', 'Invalid src or dest: cp src and dest cannot be the same'); if (aDir && !bDir) bad('ERR_FS_CP_DIR_TO_NON_DIR', `Cannot overwrite non-directory ${dest} with directory ${src}`); if (!aDir && bDir) bad('ERR_FS_CP_NON_DIR_TO_DIR', `Cannot overwrite directory ${dest} with non-directory ${src}`) }
  if (aDir && (resolve(dest) + '/').startsWith(resolve(src) + '/')) bad('ERR_FS_CP_EINVAL', `Cannot copy ${src} to a subdirectory of self ${dest}`);
  let up = dirname(resolve(dest)); for (;;) { const s = N.statPath(up); if (s && s[0] === a[0] && s[7] === a[7]) bad('ERR_FS_CP_EINVAL', `Cannot copy ${src} to a subdirectory of self ${dest}`); const n = dirname(up); if (n === up) break; up = n }
  if (aDir && !recursive) bad('ERR_FS_EISDIR', `Recursive option not enabled, cannot copy a directory: ${src}`);
  if (S(a) === 0o140000) bad('ERR_FS_CP_SOCKET', `Cannot copy a socket file: ${dest}`); if (S(a) === 0o010000) bad('ERR_FS_CP_FIFO_PIPE', `Cannot copy a FIFO pipe: ${dest}`);
  const d = dirname(resolve(dest)); if (!N.statPath(d)) mkdirs(d, 0o777);
};
out.cpSyncOverrideFile = (src, dest, mode, keepTimes) => { ok(sys('unlink')(P(dest)), 'unlink', dest); out.copyFile(src, dest, mode); if (keepTimes) { const s = N.statPath(src); out.utimes(dest, s[10] + s[11] / 1e9, s[12] + s[13] / 1e9) } };
out.cpSyncCopyDir = (src, dest, force, dereference, errorOnExist, verbatim, keepTimes) => {
  const path = N.require('path'); if (kindOf(dest) !== 1) mkdirs(dest, 0o777);
  const [names, types] = out.readdir(src, 'utf8', true);
  names.forEach((n, i) => {
    const a = path.join(src, n), b = path.join(dest, n); let t = types[i]; if (dereference && t === 3) t = kindOf(a) === 1 ? 2 : 1;
    if (t === 2) return out.cpSyncCopyDir(a, b, force, dereference, errorOnExist, verbatim, keepTimes);
    if (t === 3) { let to = out.readlink(a, 'utf8'); if (!verbatim) to = path.resolve(path.dirname(a), to); try { const old = out.readlink(b, 'utf8'); if ((path.resolve(old) + '/').startsWith(path.resolve(to) + '/') && !dereference && kindOf(to) === 1) throw N.codeError(Error, 'ERR_FS_CP_EINVAL', `Cannot copy ${to} to a subdirectory of self ${old}`); if ((path.resolve(to) + '/').startsWith(path.resolve(old) + '/') && kindOf(a) === 1 && path.resolve(old) !== path.resolve(to)) throw N.codeError(Error, 'ERR_FS_CP_SYMLINK_TO_SUBDIRECTORY', `cannot overwrite ${old} with ${to}`); out.unlink(b) } catch (e) { if (e.code?.startsWith('ERR_')) throw e } return out.symlink(to, b, 0) }
    if (out.existsSync(b)) { if (!force) { if (errorOnExist) throw N.codeError(Error, 'ERR_FS_CP_EEXIST', `[ERR_FS_CP_EEXIST]: Target already exists: cp returned EEXIST (${b} already exists) ${b}`); return } out.unlink(b) }
    out.copyFile(a, b, 0); if (keepTimes) { const s = N.statPath(a); out.utimes(b, s[10] + s[11] / 1e9, s[12] + s[13] / 1e9) }
  });
};
out.statValues = new Float64Array(36); out.bigintStatValues = new BigInt64Array(36);
out.FSReqCallback = FSReqCallback; out.kUsePromises = kPromise;

// A descriptor that promises to close itself.
N.need('handle');
class ReadReq extends N.AsyncWrap { constructor() { super(N.providers.FSREQCALLBACK) } }
const idle = [];   // Read requests to use again, each time as a new resource.
class ShutReq extends N.AsyncWrap { constructor() { super(N.providers.FILEHANDLECLOSEREQ) } }
// Handles nobody closed are closed when they are collected, and the program hears of it.
let warnOfHandles = true;
const forgotten = new FinalizationRegistry(({ fd }) => {
  if (!tracked.delete(fd)) return; const r = closeFd(fd); if (r < 0) throw fail(r, 'close', `Closing file descriptor ${fd} on garbage collection failed`);
  N.process.emitWarning(`Closing file descriptor ${fd} on garbage collection`);
  if (warnOfHandles) { warnOfHandles = false; N.process.emitWarning('Closing a FileHandle object on garbage collection is deprecated. Please close FileHandle objects explicitly using FileHandle.prototype.close(). In the future, an error will be thrown if a file descriptor is closed during garbage collection.', 'DeprecationWarning', 'DEP0137') }
});
class FileHandle extends N.StreamBase(N.AsyncWrap) {
  #fd; #closing; #at; #left; #reading = false; #busy = false; #waits;
  constructor(fd, offset, length) { super(N.providers.FILEHANDLE); N.hide(this); this.#fd = fd; this.#at = typeof offset === 'number' ? offset : -1; this.#left = typeof length === 'number' ? length : -1; tracked.add(fd); forgotten.register(this, { fd }, this) }
  // As a stream: reads run one after the other while someone wants them.
  readStart() {
    if (this.#fd < 0 || this.#closing) return UV.EOF; this.#reading = true; if (this.#busy) return 0; if (this.#left === 0) { this._got(UV.EOF); return 0 }
    let w = idle.pop(); N.causedBy(this, () => { if (w) w.asyncReset({ handle: w }); else w = new ReadReq() }); const b = new Uint8Array(this.#left >= 0 ? Math.min(this.#left, 65536) : 65536); this.#busy = true; N.requests.add(w);
    const told = () => {
      N.requests.delete(w); N.gone(w); if (idle.length < 100) idle.push(w); this.#busy = false; const r = this.#fd < 0 ? UV.ECANCELED : readAt(this.#fd, b, 0, b.length, this.#at);
      if (r > 0) { if (this.#left >= 0) this.#left -= r; if (this.#at >= 0) this.#at += r }
      this._got(r === 0 ? UV.EOF : r < 0 ? r : r === b.length ? b : b.slice(0, r)); if (this.#reading) this.readStart();
    };
    // What has nothing to read yet, a pipe or a terminal, is read when it has: the one who writes may be this very thread.
    N.work(() => {
      const fd = this.#fd; if (fd < 0 || !slow(fd) || N.ready(fd, 1)) return told();
      const h = { fd, events: 1, call: () => { N.unwatch(h); this.#waits = undefined; told() } }; if (N.watch(h) < 0) told(); else this.#waits = h;
    });
    return 0;
  }
  // Nobody waits for a file that is being closed.
  #wake() { const h = this.#waits; if (h) { this.#waits = undefined; N.unwatch(h); N.work(h.call) } }
  readStop() { this.#reading = false; return 0 }
  _push() { return UV.ENOSYS }
  _end(req) { const fd = this.#fd; if (fd < 0 || this.#closing) { this._told(req, 0); return 0 } this.#fd = -1; tracked.delete(fd); forgotten.unregister(this); this.#closing = Promise.resolve(); const w = new ShutReq(), r = (this.#wake(), closeFd(fd)); N.requests.add(w); N.work(() => { N.requests.delete(w); N.gone(w); this._told(req, r < 0 ? r : 0) }); return 0 }
  getAsyncId() { return this[N.kId] }
  get fd() { return this.#fd }
  isRef() { return false }
  close() {
    if (this.#closing) return this.#closing;
    const fd = this.#fd; this.#fd = -1; tracked.delete(fd); forgotten.unregister(this); let ok, bad; const p = this.#closing = new Promise((a, b) => { ok = a; bad = b });
    const wrap = new ShutReq(); N.requests.add(wrap); this.#wake();
    const r = fd < 0 ? 0 : closeFd(fd); N.work(() => { N.requests.delete(wrap); N.inside(wrap[N.kId], 0, wrap, () => r < 0 ? bad(fail(r, 'close')) : ok()) }); return p;
  }
  static free(h) { return h.#fd >= 0 && !h.#closing && !h.#reading && !h.#busy }
  releaseFD() { const fd = this.#fd; this.#fd = -1; tracked.delete(fd); forgotten.unregister(this); return fd }
}
N.counters(FileHandle.prototype);
out.FileHandle = N.FileHandle = FileHandle; Object.defineProperty(FileHandle, 'free', { enumerable: false });
out.openFileHandle = (p, flags, mode, req) => { if (!isReq(req)) return new FileHandle(ok(open(P(p), flags | O_CLOEXEC, mode), 'open', p)); return N.fsCall(req, (done) => openLater(p, flags, mode, (r) => { if (r < 0) done(fail(r, 'open', p)); else done(null, new FileHandle(r)) })) };
class StatWatcher extends N.AsyncWrap {
  #timer; #was; #ref = true; #on = false; #big; #path; #every;
  constructor(bigint) { super(N.providers.STATWATCHER); this.#big = bigint }
  start(path, interval) { N.permit('FileSystemRead', String(path)); this.#path = path; Object.defineProperty(this, '_watches', { value: String(path), configurable: true }); this.#every = interval; this.#on = true; N.handles.add(this); this.#was = this.#look(); if (!this.#was) { const z = arr(this.#big); N.work(() => { if (this.#on) this.#tell(-2, z, z) }) } this.#arm(); return 0 }
  #look() { return rawStat(AT, P(this.#path), 0) < 0 ? undefined : fill(this.#big, arr(this.#big)) }
  #arm() { this.#timer = N.timer(this.#every, () => { if (!this.#on) return; const now = this.#look(), was = this.#was; this.#was = now; if (!was !== !now || was && now.some((v, i) => i !== 10 && i !== 11 && i < 18 && v !== was[i])) { const z = arr(this.#big); this.#tell(now ? 0 : -2, now ?? z, was ?? z) } if (this.#on) this.#arm() }, false) }
  #tell(status, now, was) { const both = arr(this.#big); both.set(now.subarray(0, 18)); both.set(was.subarray(0, 18), 18); N.callback(this, 'onchange', status, both) }
  close() { if (!this.#on) return; this.#on = false; N.stopTimer(this.#timer); N.handles.delete(this) }
  ref() { this.#ref = true } unref() { this.#ref = false } hasRef() { return this.#ref } isRef() { return this.#ref && this.#on }
}
out.StatWatcher = StatWatcher;
// Descriptors and modes are checked here, as they are in Node, rather than in `lib`.
const goodFd = (fd) => {
  if (typeof fd === 'number' && fd >= 0 && fd <= 2147483647 && (fd | 0) === fd) return;
  if (typeof fd !== 'number') { const { determineSpecificType } = N.require('internal/errors'); throw N.codeError(TypeError, 'ERR_INVALID_ARG_TYPE', `The "fd" argument must be of type number. Received ${determineSpecificType(fd)}`) }
  throw N.codeError(RangeError, 'ERR_OUT_OF_RANGE', `The value of "fd" is out of range. ${(fd < 0 || fd > 2147483647) && Math.abs(fd) !== Infinity ? 'It must be >= 0 && <= 2147483647' : 'It must be an integer'}. Received ${Object.is(fd, -0) ? '-0' : fd}`);
};
const goodMode = (m) => {
  if (m === undefined || m === null) return;
  if (typeof m !== 'number') throw N.codeError(TypeError, 'ERR_INVALID_ARG_TYPE', 'mode must be int32 or null/undefined');
  if (m !== m || Math.abs(m) === Infinity) throw N.codeError(RangeError, 'ERR_OUT_OF_RANGE', 'mode is out of range');
  if ((m | 0) < 0 || (m | 0) > 7) throw N.codeError(RangeError, 'ERR_OUT_OF_RANGE', 'mode is out of range: >= 0 && <= 7');
};
const checked = (name, check, i) => { const was = out[name]; if (was) out[name] = Object.assign({ [name](...a) { check(a[i]); return was.apply(this, a) } }[name], { at: was.at }) };
for (const n of ['close', 'fsync', 'fdatasync', 'ftruncate', 'fchmod', 'fchown', 'futimes', 'fstat', 'read', 'readBuffers', 'writeBuffer', 'writeBuffers', 'writeString']) checked(n, goodFd, 0);
checked('access', goodMode, 1); checked('copyFile', goodMode, 2);
if (N.option('--permission')) { N.bind('permission'); N.guardFiles(out) }
return out;
