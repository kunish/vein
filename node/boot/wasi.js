// The `wasi` binding: `wasi_snapshot_preview1` over system calls. What a program may reach are the directories it
// was given, and a path may not lead out of them.
const { C, sys } = N, NAMES = 'SUCCESS 2BIG ACCES ADDRINUSE ADDRNOTAVAIL AFNOSUPPORT AGAIN ALREADY BADF BADMSG BUSY CANCELED CHILD CONNABORTED CONNREFUSED CONNRESET DEADLK DESTADDRREQ DOM DQUOT EXIST FAULT FBIG HOSTUNREACH IDRM ILSEQ INPROGRESS INTR INVAL IO ISCONN ISDIR LOOP MFILE MLINK MSGSIZE MULTIHOP NAMETOOLONG NETDOWN NETRESET NETUNREACH NFILE NOBUFS NODEV NOENT NOEXEC NOLCK NOLINK NOMEM NOMSG NOPROTOOPT NOSPC NOSYS NOTCONN NOTDIR NOTEMPTY NOTRECOVERABLE NOTSOCK NOTSUP NOTTY NXIO OVERFLOW OWNERDEAD PERM PIPE PROTO PROTONOSUPPORT PROTOTYPE RANGE ROFS SPIPE SRCH STALE TIMEDOUT TXTBSY XDEV NOTCAPABLE'.split(' ');
const E = {}; NAMES.forEach((n, i) => { E[n] = i });
const LINUX = { 1: 'PERM', 2: 'NOENT', 3: 'SRCH', 4: 'INTR', 5: 'IO', 6: 'NXIO', 7: '2BIG', 8: 'NOEXEC', 9: 'BADF', 10: 'CHILD', 11: 'AGAIN', 12: 'NOMEM', 13: 'ACCES', 14: 'FAULT', 16: 'BUSY', 17: 'EXIST', 18: 'XDEV', 19: 'NODEV', 20: 'NOTDIR', 21: 'ISDIR', 22: 'INVAL', 23: 'NFILE', 24: 'MFILE', 25: 'NOTTY', 26: 'TXTBSY', 27: 'FBIG', 28: 'NOSPC', 29: 'SPIPE', 30: 'ROFS', 31: 'MLINK', 32: 'PIPE', 33: 'DOM', 34: 'RANGE', 36: 'NAMETOOLONG', 38: 'NOSYS', 39: 'NOTEMPTY', 40: 'LOOP', 75: 'OVERFLOW', 88: 'NOTSOCK', 95: 'NOTSUP', 104: 'CONNRESET', 107: 'NOTCONN', 110: 'TIMEDOUT', 111: 'CONNREFUSED' };
const wrong = (r) => r < 0 ? E[LINUX[-r] ?? 'IO'] : 0;
class Bad { constructor(code) { this.code = code } }
const need = (r) => { if (r < 0) throw new Bad(wrong(r)); return r }, fail = (name) => { throw new Bad(E[name]) };
const [READ, SEEK, FLAGS, SYNC, TELL, WRITE] = [1n, 2n, 3n, 4n, 5n, 6n].map((n) => 1n << n), bit = (n) => 1n << BigInt(n), ALL = (1n << 30n) - 1n;
const DATASYNC = bit(0), REGULAR = 0x8e001ffn, DIR = 0x7bffe98n | bit(27), TTY = READ | FLAGS | WRITE | bit(21) | bit(27);
const statBuf = N.view(144), fdBuf = N.view(16), text = (b) => N.text(b, 0, b.length, 1);
const stat = () => { const d = statBuf.dv, m = d.getUint32(24, true) & 0xf000; return { dev: d.getBigUint64(0, true), ino: d.getBigUint64(8, true), nlink: d.getBigUint64(16, true), type: { 0x4000: 3, 0x8000: 4, 0xa000: 7, 0x2000: 2, 0x6000: 1, 0xc000: 6 }[m] ?? 0, size: d.getBigUint64(48, true), times: [72, 88, 104].map((k) => d.getBigInt64(k, true) * 1000000000n + d.getBigInt64(k + 8, true)) } };
const fstat = (fd) => { need(sys('fstat')(fd, statBuf)); return stat() }, open = sys('open');
const normal = (p) => { const out = [], abs = p[0] === '/'; for (const s of p.split('/')) { if (!s || s === '.') continue; if (s === '..' && out.length && out.at(-1) !== '..') out.pop(); else if (s !== '..' || !abs) out.push(s) } return (abs ? '/' : '') + out.join('/') };
// Where a path that a program names really is: `follow` looks through links at its end.
const locate = (dir, path, follow) => {
  const base = normal(dir.name) || '.', inside = (p) => {
    const n = p[0] === '/' ? normal(p) : normal((base === '.' ? '' : base + '/') + p), top = base === '/' ? '/' : base + '/';
    if (base === '.') { if (n === '..' || n.startsWith('../') || n[0] === '/') fail('NOTCAPABLE'); return n }
    if (n === base) return ''; if (!n.startsWith(top)) fail('NOTCAPABLE'); return n.slice(top.length);
  };
  if (path.includes('\0')) fail('INVAL');
  const end = path.endsWith('/') ? '/' : ''; let rest = inside(path);
  for (let n = 0; ; n++) {
    const real = dir.real + (rest ? '/' + rest : ''); if (!follow) return real + (rest ? end : '');
    const b = new Uint8Array(4096), r = sys('readlink')(real, b, 4096); if (r < 0) { if (r !== -22 && r !== -2) throw new Bad(wrong(r)); return real + (rest ? end : '') }
    if (n >= 32) fail('LOOP'); const to = N.text(b, 0, r, 1), k = rest.lastIndexOf('/');
    rest = inside(to[0] === '/' ? to : (k < 0 ? '' : rest.slice(0, k + 1)) + to);
  }
};
const states = new WeakMap();
const made = (code) => { const name = 'UVWASI_E' + NAMES[code]; return Object.assign(new Error(name + ', uvwasi_init'), { errno: code, code: name, syscall: 'uvwasi_init' }) };
class WASI {
  constructor(args, env, preopens, stdio) {
    N.permit('WASI');
    const s = { args: args.map((a) => N.bytes(a + '\0')), env: env.map((a) => N.bytes(a + '\0')), fds: [], memory: null }; states.set(this, s);
    for (const fd of stdio) {
      const r = sys('fstat')(fd, statBuf); if (r < 0) throw made(wrong(r)); const { type } = stat(), tty = C('isatty')(fd) === 1;
      s.fds.push({ fd, type, base: type === 4 ? REGULAR : type === 3 ? DIR : type === 6 ? ALL : tty ? TTY : ALL, inh: type === 4 || tty ? 0n : ALL, kept: true });
    }
    for (let i = 0; i < preopens.length; i += 2) {
      const p = new Uint8Array(4097), at = C('realpath')(preopens[i + 1], p); if (!at) throw made(wrong(-N.errno())); const real = N.cstr(p), fd = open(real, 0x90000); if (fd < 0) throw made(wrong(fd));
      s.fds.push({ fd, type: 3, base: DIR, inh: DIR | REGULAR, real: real === '/' ? '' : real, name: preopens[i], open: true });
    }
  }
}
const need32 = (v) => typeof v === 'number' && Number.isInteger(v) && v >= -2147483648 && v <= 4294967295;
const def = (name, types, f) => {
  const g = { [name](...a) {
    if (a.length !== types.length) return E.INVAL; for (let i = 0; i < types.length; i++) { if (types[i] === 'i' ? !need32(a[i]) : typeof a[i] !== 'bigint') return E.INVAL; a[i] = types[i] === 'i' ? a[i] >>> 0 : types[i] === 's' ? BigInt.asIntN(64, a[i]) : BigInt.asUintN(64, a[i]) }
    const s = states.get(this); if (!s?.memory) throw N.codeError(Error, 'ERR_WASI_NOT_STARTED', 'wasi.start() has not been called');
    const buffer = s.memory.buffer, m = new DataView(buffer); m.bytes = (at, n) => { if (at + n > buffer.byteLength) fail('OVERFLOW'); return new Uint8Array(buffer, at, n) }; m.text = (at, n) => text(m.bytes(at, n).slice());
    try { return f(s, m, ...a) ?? 0 } catch (e) { if (e instanceof Bad) return e.code; throw e }
  } }[name];
  Object.defineProperty(g, 'length', { value: types.length, configurable: true }); WASI.prototype[name] = g; Object.defineProperty(WASI.prototype, name, { enumerable: true });
};
const at = (s, fd, base = 0n, inh = 0n) => { const f = s.fds[fd]; if (!f) fail('BADF'); if ((f.base & base) !== base || (f.inh & inh) !== inh) fail('NOTCAPABLE'); return f };
const u32 = (m, p, v) => { m.bytes(p, 4); m.setUint32(p, v, true) }, u64 = (m, p, v) => { m.bytes(p, 8); m.setBigUint64(p, BigInt.asUintN(64, BigInt(v)), true) };
const strings = (list) => [(s, m, p, q) => { m.bytes(q, s[list].reduce((n, b) => n + b.length, 0)); m.bytes(p, s[list].length * 4); for (const b of s[list]) { u32(m, p, q); p += 4; m.bytes(q, b.length).set(b); q += b.length } }, (s, m, p, q) => { m.bytes(p, 4); m.bytes(q, 4); u32(m, p, s[list].length); u32(m, q, s[list].reduce((n, b) => n + b.length, 0)) }];
def('args_get', 'ii', strings('args')[0]); def('args_sizes_get', 'ii', strings('args')[1]); def('environ_get', 'ii', strings('env')[0]); def('environ_sizes_get', 'ii', strings('env')[1]);
const clock = (which, id) => { if (id > 3) fail('INVAL'); need(sys(which)(id, fdBuf)); return fdBuf.dv.getBigInt64(0, true) * 1000000000n + fdBuf.dv.getBigInt64(8, true) };
def('clock_res_get', 'ii', (s, m, id, p) => { m.bytes(p, 8); u64(m, p, clock('clock_getres', id)) });
def('clock_time_get', 'ili', (s, m, id, _, p) => { m.bytes(p, 8); u64(m, p, clock('clock_gettime', id)) });
def('fd_advise', 'illi', (s, m, fd, from, n, how) => { const f = at(s, fd, bit(7)); if (how > 5) fail('INVAL'); if (f.type === 3) fail('BADF'); need(-C('posix_fadvise')(f.fd, from, n, [0, 2, 1, 3, 4, 5][how])) });
def('fd_allocate', 'ill', (s, m, fd, from, n) => { const f = at(s, fd, bit(8)), { size } = fstat(f.fd); if (size < from + n) need(sys('ftruncate')(f.fd, from + n)) });
def('fd_close', 'i', (s, m, fd) => { const f = at(s, fd); s.fds[fd] = undefined; if (!f.kept) need(sys('close')(f.fd)) });
def('fd_datasync', 'i', (s, m, fd) => { need(sys('fdatasync')(at(s, fd, DATASYNC).fd)) }); def('fd_sync', 'i', (s, m, fd) => { need(sys('fsync')(at(s, fd, SYNC).fd)) });
def('fd_fdstat_get', 'ii', (s, m, fd, p) => { m.bytes(p, 24).fill(0); const f = at(s, fd), r = need(sys('fcntl')(f.fd, 3)); m.setUint8(p, f.type); m.setUint16(p + 2, (r & 0x400 ? 1 : 0) | (r & 0x1000 ? 2 : 0) | (r & 0x800 ? 4 : 0) | ((r & 0x101000) === 0x101000 ? 24 : 0), true); u64(m, p + 8, f.base); u64(m, p + 16, f.inh) });
const nativeFlags = (n) => (n & 1 ? 0x400 : 0) | (n & 2 ? 0x1000 : 0) | (n & 4 ? 0x800 : 0) | (n & 24 ? 0x101000 : 0);
def('fd_fdstat_set_flags', 'ii', (s, m, fd, flags) => { const f = at(s, fd, FLAGS); need(sys('fcntl')(f.fd, 4, nativeFlags(flags))) });
def('fd_fdstat_set_rights', 'ill', (s, m, fd, base, inh) => { const f = at(s, fd); if ((f.base | base) !== f.base || (f.inh | inh) !== f.inh) fail('NOTCAPABLE'); f.base = base; f.inh = inh });
const filestat = (m, p, x) => { m.bytes(p, 64).fill(0); u64(m, p, x.dev); u64(m, p + 8, x.ino); m.setUint8(p + 16, x.type); u64(m, p + 24, x.nlink); u64(m, p + 32, x.size); x.times.forEach((t, i) => u64(m, p + 40 + i * 8, t)) };
def('fd_filestat_get', 'ii', (s, m, fd, p) => { m.bytes(p, 64); filestat(m, p, fstat(at(s, fd, bit(21)).fd)) });
def('fd_filestat_set_size', 'il', (s, m, fd, n) => { need(sys('ftruncate')(at(s, fd, bit(22)).fd, n)) });
const times = (a, b, flags) => { if (flags & ~15 || (flags & 3) === 3 || (flags & 12) === 12) fail('INVAL'); const t = N.view(32); [[a, 1, 2], [b, 4, 8]].forEach(([v, set, now], i) => { t.dv.setBigInt64(i * 16, flags & set ? v / 1000000000n : 0n, true); t.dv.setBigInt64(i * 16 + 8, flags & set ? v % 1000000000n : flags & now ? 0x3fffffffn : 0x3ffffffen, true) }); return t };
def('fd_filestat_set_times', 'illi', (s, m, fd, a, b, flags) => { need(sys('futimens')(at(s, fd, bit(23)).fd, times(a, b, flags))) });
// Reads or writes the pieces of memory a table names.
const pieces = (m, p, n, f) => { m.bytes(p, n * 8); const l = []; for (let i = 0; i < n; i++) l.push(m.bytes(m.getUint32(p + i * 8, true), m.getUint32(p + i * 8 + 4, true))); let done = 0; for (const b of l) { if (!b.length) continue; const r = f(b, done); if (r < 0) { if (done) break; need(r) } done += r; if (r < b.length) break } return done };
const io = (name, call, right, placed) => def(name, placed ? 'iiili' : 'iiii', (s, m, fd, p, n, a, b) => { const out = placed ? b : a; m.bytes(p, n * 8); m.bytes(out, 4); const f = at(s, fd, placed ? right | SEEK : right), g = sys(call); u32(m, out, pieces(m, p, n, placed ? (b, k) => g(f.fd, b, b.length, a + BigInt(k)) : (b) => g(f.fd, b, b.length))) });
io('fd_read', 'read', READ); io('fd_write', 'write', WRITE); io('fd_pread', 'pread', READ, true); io('fd_pwrite', 'pwrite', WRITE, true);
def('fd_prestat_get', 'ii', (s, m, fd, p) => { m.bytes(p, 8); const f = at(s, fd); if (!f.open) fail('INVAL'); u32(m, p, 0); u32(m, p + 4, N.bytes(f.name).length) });
def('fd_prestat_dir_name', 'iii', (s, m, fd, p, n) => { const b = m.bytes(p, n), f = at(s, fd); if (!f.open) fail('BADF'); const name = N.bytes(f.name); if (name.length > n) fail('NOBUFS'); b.set(name) });
def('fd_readdir', 'iiili', (s, m, fd, p, n, cookie, out) => {
  const b = m.bytes(p, n); m.bytes(out, 4); const f = at(s, fd, bit(14));
  if (cookie === 0n || !f.list) { const d = C('opendir')(f.real || '/'); if (!d) need(-N.errno()); f.list = []; for (let e; e = C('readdir')(d);) { const at = e + 19, name = N.peek(at, C('strlen')(at)), t = N.text(name, 0, name.length, 1); if (t !== '.' && t !== '..') f.list.push([name, %%peek(e, 8), { 4: 3, 8: 4, 10: 7, 2: 2, 6: 1, 12: 6 }[%%peek(e + 18, 1)] ?? 0]) } C('closedir')(d) }
  let used = 0; for (let i = Number(cookie); i < f.list.length && used < n; i++) {
    const [name, ino, type] = f.list[i], row = N.view(24 + name.length); row.dv.setBigUint64(0, BigInt(i + 1), true); row.dv.setBigUint64(8, BigInt(ino), true); row.dv.setUint32(16, name.length, true); row.dv.setUint8(20, type); row.set(name, 24); const k = Math.min(row.length, n - used); b.set(row.subarray(0, k), used); used += k;
  }
  u32(m, out, used);
});
def('fd_renumber', 'ii', (s, m, a, b) => { const f = at(s, a), g = at(s, b); if (a === b) return; if (!g.kept) sys('close')(g.fd); s.fds[b] = f; s.fds[a] = undefined });
def('fd_seek', 'isii', (s, m, fd, by, how, out) => { m.bytes(out, 8); const f = at(s, fd, by === 0n && how === 1 ? TELL : SEEK | TELL); if (how > 2) fail('INVAL'); u64(m, out, need(sys('lseek')(f.fd, by, how))) });
def('fd_tell', 'ii', (s, m, fd, out) => { m.bytes(out, 8); u64(m, out, need(sys('lseek')(at(s, fd, TELL).fd, 0, 1))) });
def('path_create_directory', 'iii', (s, m, fd, p, n) => { const t = m.text(p, n); need(sys('mkdir')(locate(at(s, fd, bit(9)), t), 0o777)) });
def('path_filestat_get', 'iiiii', (s, m, fd, flags, p, n, out) => { const t = m.text(p, n); m.bytes(out, 64); need(sys('lstat')(locate(at(s, fd, bit(18)), t, flags & 1), statBuf)); filestat(m, out, stat()) });
def('path_filestat_set_times', 'iiiilli', (s, m, fd, flags, p, n, a, b, set) => { const t = m.text(p, n); need(sys('utimensat')(-100, locate(at(s, fd, bit(20)), t, flags & 1), times(a, b, set), 0x100)) });
def('path_link', 'iiiiiii', (s, m, fd, flags, p, n, fd2, p2, n2) => { const a = m.text(p, n), b = m.text(p2, n2); need(sys('link')(locate(at(s, fd, bit(11)), a, flags & 1), locate(at(s, fd2, bit(12)), b))) });
def('path_open', 'iiiiillii', (s, m, fd, look, p, n, how, base, inh, flags, out) => {
  const t = m.text(p, n); m.bytes(out, 4); let want = 0n, wantInh = base | inh; const read = (base & (READ | bit(14))) !== 0n, write = (base & (DATASYNC | WRITE | bit(8) | bit(22))) !== 0n; let f = write ? read ? 2 : 1 : 0; want |= bit(13);
  if (how & 1) { f |= 0x40; want |= bit(10) } if (how & 2) f |= 0x10000; if (how & 4) f |= 0x80; if (how & 8) { f |= 0x200; want |= bit(19) } f |= nativeFlags(flags); if (flags & 2) wantInh |= DATASYNC; if (flags & 24) wantInh |= SYNC; if (write && !(flags & 1) && !(how & 8)) wantInh |= SEEK;
  const dir = at(s, fd, want, wantInh), real = locate(dir, t, look & 1), r = need(open(real, f | 0x80000 | (look & 1 ? 0 : 0x20000), 0o666)); let x; try { x = fstat(r) } catch (e) { sys('close')(r); throw e }
  if (how & 2 && x.type !== 3) { sys('close')(r); fail('NOTDIR') } const tty = C('isatty')(r) === 1, [mb, mi] = x.type === 4 ? [REGULAR, 0n] : x.type === 3 ? [DIR, DIR | REGULAR] : tty ? [TTY, 0n] : [ALL, ALL];
  let k = s.fds.findIndex((e) => !e); if (k < 0) k = s.fds.length; s.fds[k] = { fd: r, type: x.type, base: base & mb, inh: inh & mi, real, name: normal(t[0] === '/' ? t : dir.name + '/' + t) }; u32(m, out, k);
});
def('path_readlink', 'iiiiii', (s, m, fd, p, n, q, size, out) => { const t = m.text(p, n), b = m.bytes(q, size); m.bytes(out, 4); u32(m, out, need(sys('readlink')(locate(at(s, fd, bit(15)), t), b, size))) });
def('path_remove_directory', 'iii', (s, m, fd, p, n) => { const t = m.text(p, n); need(sys('rmdir')(locate(at(s, fd, bit(25)), t))) });
def('path_rename', 'iiiiii', (s, m, fd, p, n, fd2, p2, n2) => { const a = m.text(p, n), b = m.text(p2, n2); need(sys('rename')(locate(at(s, fd, bit(16)), a), locate(at(s, fd2, bit(17)), b))) });
def('path_symlink', 'iiiii', (s, m, p, n, fd, p2, n2) => { const a = m.text(p, n), b = m.text(p2, n2), dir = at(s, fd, bit(24)); if (a[0] === '/') locate(dir, a); need(sys('symlink')(a, locate(dir, b))) });
def('path_unlink_file', 'iii', (s, m, fd, p, n) => { const t = m.text(p, n); need(sys('unlink')(locate(at(s, fd, bit(26)), t))) });
def('poll_oneoff', 'iiii', (s, m, p, out, n, count) => {
  m.bytes(p, n * 48); m.bytes(out, n * 32); m.bytes(count, 4); if (!n) fail('INVAL'); const list = [], polls = []; let end = null;
  for (let i = 0; i < n; i++) {
    const q = p + i * 48, x = { user: m.getBigUint64(q, true), tag: m.getUint8(q + 8), error: 0, on: false }; list.push(x);
    if (x.tag === 0) { let t = m.getBigUint64(q + 24, true); const id = m.getUint32(q + 16, true), now = clock('clock_gettime', 1); if (m.getUint16(q + 40, true) & 1) { t -= clock('clock_gettime', id); if (t < 0n) t = 0n } x.end = now + t; if (end === null || x.end < end) end = x.end } else if (x.tag < 3) { const f = s.fds[m.getUint32(q + 16, true)]; if (!f) { x.error = E.BADF; x.on = true } else if (!(f.base & bit(27))) { x.error = E.NOTCAPABLE; x.on = true } else { x.at = polls.length; polls.push([f.fd, x.tag === 1 ? 0x2001 : 4]) } } else fail('INVAL');
  }
  const b = N.view(polls.length * 8 || 8); polls.forEach(([fd, ev], i) => { b.dv.setInt32(i * 8, fd, true); b.dv.setInt16(i * 8 + 4, ev, true) });
  for (;;) {
    const now = clock('clock_gettime', 1), wait = list.some((x) => x.on) ? 0 : end === null ? -1 : end <= now ? 0 : Number((end - now + 999999n) / 1000000n), r = need(sys('poll')(b, polls.length, wait < 0 ? 100 : Math.min(wait, 100))); let any = list.some((x) => x.on); const t = clock('clock_gettime', 1);
    for (const x of list) { if (x.at !== undefined) { const e = b.dv.getInt16(x.at * 8 + 6, true); if (e) { x.on = any = true; x.flags = e & 0x2010 ? 1 : 0; if (e & 0x20) x.error = E.BADF; else if (e & 8) x.error = E.IO } } else if (x.end !== undefined && x.end <= t) x.due = true }
    if (!any && list.some((x) => x.due)) { any = true; for (const x of list) if (x.due) x.on = true } if (any) break;
  }
  let k = 0; for (const x of list) { if (!x.on) continue; const q = out + k++ * 32; m.bytes(q, 32).fill(0); u64(m, q, x.user); m.setUint16(q + 8, x.error, true); m.setUint8(q + 10, x.tag); if (x.at !== undefined) m.setUint16(q + 24, x.flags ?? 0, true) } u32(m, count, k);
});
def('proc_exit', 'i', (s, m, code) => { process.reallyExit(code | 0) });
def('proc_raise', 'i', (s, m, n) => { const x = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 29, 30, 31][n]; if (x === undefined) fail('NOSYS'); need(sys('raise')(x)) });
def('random_get', 'ii', (s, m, p, n) => { const b = m.bytes(p, n); for (let k = 0; k < n;) k += need(sys('getrandom')(b.subarray(k), Math.min(n - k, 1 << 20), 0)) });
def('sched_yield', '', () => { C('sched_yield')() });
const socket = (s, fd, right) => { const f = at(s, fd, right); if (f.type !== 6) fail('NOTSOCK'); return f };
def('sock_accept', 'iii', (s, m, fd, flags, out) => { m.bytes(out, 4); const f = socket(s, fd, bit(29)), r = need(sys('accept4')(f.fd, null, null, 0x80000 | (flags & 4 ? 0x800 : 0))); let k = s.fds.findIndex((e) => !e); if (k < 0) k = s.fds.length; s.fds[k] = { fd: r, type: 6, base: ALL, inh: ALL }; u32(m, out, k) });
def('sock_recv', 'iiiiii', (s, m, fd, p, n, flags, got, how) => { m.bytes(got, 4); m.bytes(how, 4); const f = socket(s, fd, READ); u32(m, got, pieces(m, p, n, (b) => sys('recv')(f.fd, b, b.length, flags & 1 ? 2 : 0))); m.setUint16(how, 0, true) });
def('sock_send', 'iiiii', (s, m, fd, p, n, flags, out) => { m.bytes(out, 4); const f = socket(s, fd, WRITE); u32(m, out, pieces(m, p, n, (b) => sys('send')(f.fd, b, b.length, 0x4000))) });
def('sock_shutdown', 'ii', (s, m, fd, how) => { const f = socket(s, fd, bit(28)); if (how < 1 || how > 3) fail('INVAL'); need(sys('shutdown')(f.fd, how - 1)) });
WASI.prototype._setMemory = function _setMemory(v) { if (%%wasmParcel(v)?.kind !== 'Memory') throw N.codeError(TypeError, 'ERR_INVALID_ARG_TYPE', '"instance.exports.memory" property must be a WebAssembly.Memory object'); states.get(this).memory = v };
N.define('wasi', { WASI });
