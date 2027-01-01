const { sys, C, UV } = N;
const read = (p) => { try { return %%readFile(p, true) } catch { return '' } };
const uts = () => { const at = C('calloc')(390, 1); C('uname')(at); const l = [0, 1, 2, 3, 4].map((i) => N.cstr(at + i * 65)); C('free')(at); return l };
const bad = (ctx, r, syscall) => { if (!ctx) return; ctx.errno = r; ctx.code = N.errName(r); ctx.message = N.errors.get(r)?.[1]; ctx.syscall = syscall };
const mem = (k) => { const m = new RegExp(`^${k}:\\s+(\\d+)`, 'm').exec(read('/proc/meminfo')); return m ? +m[1] * 1024 : 0 };
const user = (uid) => { const buf = N.view(16384), rec = N.view(64), out = N.view(8), r = C('getpwuid_r')(uid, rec, buf, 16384, out); if (!out.dv.getBigUint64(0, true)) return null; const s = (o) => N.peek(Number(rec.dv.getBigUint64(o, true)), C('strlen')(Number(rec.dv.getBigUint64(o, true)))); return { username: s(0), uid: rec.dv.getUint32(16, true), gid: rec.dv.getUint32(20, true), homedir: s(32), shell: s(40) } };
return {
  getHostname: () => uts()[1], getOSInformation: () => { const u = uts(); return [u[0], u[3], u[2], u[4]] },
  getHomeDirectory: (ctx) => { const h = N.env.HOME; if (h) return h; const u = user(C('getuid')()); if (!u) { bad(ctx, UV.ENOENT, 'uv_os_homedir'); return undefined } return N.text(u.homedir) },
  getUptime: () => parseFloat(read('/proc/uptime')), getTotalMem: () => mem('MemTotal'), getFreeMem: () => mem('MemAvailable'),
  getCPUs: () => { const info = read('/proc/cpuinfo'), models = [...info.matchAll(/^model name\s*:\s*(.*)$/gm)].map((m) => m[1]), mhz = [...info.matchAll(/^cpu MHz\s*:\s*(.*)$/gm)].map((m) => Math.floor(+m[1])), out = []; let i = 0; for (const m of read('/proc/stat').matchAll(/^cpu\d+ (\d+) (\d+) (\d+) (\d+) (\d+) (\d+)/gm)) { out.push(models[i] ?? 'unknown', mhz[i] ?? 0, m[1] * 10, m[2] * 10, m[3] * 10, m[4] * 10, m[6] * 10); i++ } return out },
  getInterfaceAddresses() {
    const p = N.view(8), out = []; if (C('getifaddrs')(p) !== 0) return out; const head = Number(p.dv.getBigUint64(0, true)), macs = {}, list = [];
    for (let at = head; at;) { const e = N.view(56); C('memcpy')(e, at, 56); const q = (o) => Number(e.dv.getBigUint64(o, true)); const name = N.cstr(q(8)), flags = e.dv.getUint32(16, true), a = q(24), m = q(32); if (a && flags & 0x41) { const s = N.peek(a, 28), f = s[0] | s[1] << 8; if (f === 17) { const l = N.peek(a, 20); macs[name] = [...l.subarray(12, 18)].map((x) => x.toString(16).padStart(2, '0')).join(':') } else if (f === 2 || f === 10) { const six = f === 10, mask = m ? N.peek(m, 28) : new Uint8Array(28); list.push([name, N.showIP(s, six ? 8 : 4, six), N.showIP(mask, six ? 8 : 4, six), six ? 'IPv6' : 'IPv4', flags & 8 ? true : false, six ? new DataView(s.buffer).getUint32(24, true) : -1]) } } at = q(0) }
    C('freeifaddrs')(head); for (const [n, a, m, f, i, s] of list) out.push(n, a, m, f, macs[n] ?? '00:00:00:00:00:00', i, s); return out;
  },
  getUserInfo(o, ctx) { const u = user(C('getuid')()); if (!u) { bad(ctx, UV.ENOENT, 'uv_os_get_passwd'); return undefined } const e = o?.encoding, t = (b) => N.encoded(b, e === undefined ? 'utf8' : String(e)); return { __proto__: null, uid: u.uid, gid: u.gid, username: t(u.username), homedir: t(u.homedir), shell: u.shell.length ? t(u.shell) : null } },
  getPriority(pid, ctx) { const r = C('getpriority')(0, pid), e = N.errno(); if (r === -1 && e) { bad(ctx, -e, 'uv_os_getpriority'); return undefined } return r }, setPriority(pid, p, ctx) { const r = sys('setpriority')(0, pid, p); if (r < 0) bad(ctx, r, 'uv_os_setpriority'); return r },
  getLoadAvg(a) { read('/proc/loadavg').split(' ').slice(0, 3).forEach((x, i) => { a[i] = +x }) },
  getAvailableParallelism() { const b = new Uint8Array(128), n = C('sched_getaffinity')(0, 128, b); let c = 0; for (const x of b) for (let i = 0; i < 8; i++) c += x >> i & 1; return c || 1 },
};
