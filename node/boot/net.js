// Sockets: TCP, UDP and Unix domain, directly on the system's calls.
const { sys, C, UV } = N;
const socket = sys('socket'), bind = sys('bind'), listen = sys('listen'), accept4 = sys('accept4'), connect = sys('connect'), getsockname = sys('getsockname'), getpeername = sys('getpeername'), setsockopt = sys('setsockopt'), shut = sys('shutdown');
const NET = 'node,node.net,node.net.native', connecting = new Map();
const STREAM = 1, DGRAM = 2, NEW = 0x80800;
// Addresses.
const v4 = (s) => { const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s); if (!m) return null; const b = m.slice(1).map(Number); return b.some((x, i) => x > 255 || m[i + 1].length > 1 && m[i + 1][0] === '0') ? null : b };
const scope = (z) => { if (/^\d+$/.test(z)) return +z; return C('if_nametoindex')(z) };
N.ip4 = v4;
N.ip6 = (s) => { const i = s.indexOf('%'), zone = i < 0 ? 0 : scope(s.slice(i + 1)), w = N.parse6(i < 0 ? s : s.slice(0, i)); if (!w) return null; const b = []; for (const x of w) b.push(x >> 8, x & 255); b.zone = zone; return b };
N.sockaddr = (family, ip, port) => {
  if (family === 1) { const p = N.bytes(ip); if (p.length > 108) return null; const b = N.view(110); b.dv.setUint16(0, 1, true); b.set(p, 2); return b.subarray(0, 2 + p.length + (p[0] === 0 ? 0 : p.length < 108 ? 1 : 0)) }
  if (family === 4) { const a = v4(ip); if (!a) return null; const b = N.view(16); b.dv.setUint16(0, 2, true); b.dv.setUint16(2, port); b.set(a, 4); return b }
  const a = N.ip6(ip); if (!a) return null; const b = N.view(28); b.dv.setUint16(0, 10, true); b.dv.setUint16(2, port); b.set(a, 8); b.dv.setUint32(24, a.zone, true); return b;
};
N.showIP = (b, at, six) => { if (!six) return [...b].slice(at, at + 4).join('.'); const w = []; for (let i = 0; i < 8; i++) w.push(b[at + i * 2] << 8 | b[at + i * 2 + 1]); if (w.slice(0, 5).every((x) => !x) && w[5] === 0xffff) return '::ffff:' + [...b.subarray(at + 12, at + 16)].join('.'); return N.show6(w) };
N.readAddr = (b, n, o = {}) => {
  const f = b[0] | b[1] << 8;
  if (f === 2) { o.address = N.showIP(b, 4, false); o.family = 'IPv4'; o.port = b[2] << 8 | b[3] } else if (f === 10) { o.address = N.showIP(b, 8, true); const z = b[24] | b[25] << 8 | b[26] << 16; if (z && b[8] === 0xfe && (b[9] & 0xc0) === 0x80) { const n2 = N.view(16); o.address += '%' + (C('if_indextoname')(z, n2) ? N.text(n2, 0, n2.indexOf(0)) : z) } o.family = 'IPv6'; o.port = b[2] << 8 | b[3] } else if (f === 1) { let e = 2; if (b[2] === 0 && n > 2) e = n; else while (e < n && b[e]) e++; o.address = N.text(b, 2, e) }
  return o;
};
const room = N.view(128), size = N.view(4);
const nameOf = (f, fd, o) => { size.dv.setUint32(0, 128, true); const r = f(fd, room, size); if (r < 0) return r; N.readAddr(room, size.dv.getUint32(0, true), o); return 0 };
N.keepAlive = (fd, on, delay) => { let r = N.setopt(fd, 1, 9, on ? 1 : 0); if (r < 0 || !on) return r; if (delay < 1) return UV.EINVAL; r = N.setopt(fd, 6, 4, delay); if (r === 0) r = N.setopt(fd, 6, 5, 1); if (r === 0) r = N.setopt(fd, 6, 6, 10); return r };

// What TCP and pipes share: taking connections and making them.
class Conn extends N.LibuvStreamWrap {
  get _peeks() { return true }
  _listening = false; _connecting = null; _delayed = 0;
  constructor(p) { super(p); N.hide(this) }
  listen(backlog) { if (this._delayed) return this._delayed; const t = this._need?.(); if (t < 0) return t; if (this._fd < 0) return UV.EINVAL; let r = listen(this._fd, backlog); if (r < 0) return r; this._listening = true; return this._want() }
  _incoming() {
    for (let i = 0; i < 1000 && this._listening && this._fd >= 0; i++) {
      const fd = accept4(this._fd, null, null, NEW);
      if (fd === -11 || fd === -103) return;
      if (fd === -24 && this._spare === undefined) { // Out of descriptors: give one up to take the connection and drop it.
        N.callback(this, 'onconnection', fd, undefined); return;
      }
      if (fd < 0) { N.callback(this, 'onconnection', fd, undefined); return }
      const c = N.causedBy(this, () => new this._Client(0)); c._fd = fd; N.callback(this, 'onconnection', 0, c);
    }
  }
  _begin(req, addr, about) {
    if (this._connecting) return UV.EALREADY;
    let r = this._delayed || connect(this._fd, addr, addr.length);
    N.arm(req, this); N.requests.add(req); this._connecting = req;
    if (N.traceOn?.(NET)) connecting.set(req, N.traceLong(NET, 'connect', about));
    if (r === -115 || r === -4) return this._want();
    if (r < 0 && !this._soft(r)) { connecting.delete(req); N.requests.delete(req); N.gone(req); this._connecting = null; return r }
    N.later(() => { if (this._connecting === req) this._connected(r) }); return 0;
  }
  _connected(status = N.sockopt(this._fd, 1, 4)) { if (status > 0) status = -status; if (status === -115) return; const req = this._connecting; this._connecting = null; N.requests.delete(req); if (connecting.size) { connecting.get(req)?.({ status }); connecting.delete(req) } this._want(); if (status === 0 && this._queue.length) N.later(() => this._fd >= 0 && this._flush()); N.callback(req, 'oncomplete', status, this, req, true, true); N.gone(req); if (status < 0 && this._queue.length) { const q = this._queue; this._queue = []; for (const x of q) this._told(x.req, UV.ECANCELED) } }
}
const T = N.bind('tcp_wrap').constants;
class TCP extends Conn {
  constructor(type) { if (type !== T.SOCKET && type !== T.SERVER) throw N.codeError(TypeError, 'ERR_INVALID_ARG_VALUE', 'bad type'); super(type === T.SERVER ? N.providers.TCPSERVERWRAP : N.providers.TCPWRAP) }
  get _Client() { return TCP } _soft(r) { return r === -111 || r === -22 && this._delayed }
  _need(six) { if (this._fd >= 0) return 0; const r = socket(six ? 10 : 2, STREAM | NEW, 0); if (r < 0) return r; this._fd = r; this._opts?.forEach((f) => f()); return 0 }
  open(fd) { this._fd = fd; N.nonblock(fd); return 0 }
  _bind(family, ip, port, flags) { const a = N.sockaddr(family, ip, port); if (!a) return UV.EINVAL; let r = this._need(family === 6); if (r < 0) return r; r = N.setopt(this._fd, 1, 2, 1); if (flags & 2) { r = N.setopt(this._fd, 1, 15, 1); if (r < 0) return r } if (family === 6) { r = N.setopt(this._fd, 41, 26, flags & 1); if (r < 0) return r } r = bind(this._fd, a, a.length); if (r === -98) { this._delayed = r; return 0 } return r }
  bind(ip, port, flags = 0) { return this._bind(4, ip, port, flags) } bind6(ip, port, flags = 0) { return this._bind(6, ip, port, flags) }
  _conn(family, req, ip, port) { const a = N.sockaddr(family, ip, port); if (!a) return UV.EINVAL; const r = this._need(family === 6); return r < 0 ? r : this._begin(req, a, { ip, port }) }
  connect(req, ip, port) { return this._conn(4, req, ip, port) } connect6(req, ip, port) { return this._conn(6, req, ip, port) }
  getsockname(o) { return this._delayed || (this._fd < 0 ? UV.EBADF : nameOf(getsockname, this._fd, o)) } getpeername(o) { return this._fd < 0 ? UV.EBADF : nameOf(getpeername, this._fd, o) }
  setNoDelay(on) { const f = () => N.setopt(this._fd, 6, 1, on ? 1 : 0); if (this._fd < 0) { (this._opts ??= []).push(f); return 0 } return f() }
  setKeepAlive(on, delay) { const f = () => N.keepAlive(this._fd, on, delay); if (this._fd < 0) { (this._opts ??= []).push(f); return 0 } return f() }
  reset(cb) { if (this._state) return 0; if (this._fd >= 0) { if (this._ends) return UV.EINVAL; const l = N.view(8); l.dv.setInt32(0, 1, true); setsockopt(this._fd, 1, 13, l, 8) } this.close(cb); return 0 }
}
Object.defineProperty(TCP.prototype, 'resourceName', { get() { return this.getProviderType() === N.providers.TCPSERVERWRAP ? 'TCPServerWrap' : 'TCPSocketWrap' }, configurable: true });
class Pipe extends Conn {
  constructor(type) { super(type === 1 ? N.providers.PIPESERVERWRAP : N.providers.PIPEWRAP); this._ipc = type === 2; N.hide(this) }
  get _Client() { return Pipe } _soft() { return true }
  _need() { if (this._fd >= 0) return 0; const r = socket(1, STREAM | NEW, 0); if (r < 0) return r; this._fd = r; return 0 }
  bind(name) { if (this._fd >= 0) return UV.EINVAL; const a = N.sockaddr(1, name); if (!a) return UV.ENAMETOOLONG; const s = socket(1, STREAM | NEW, 0); if (s < 0) return s; let r = bind(s, a, a.length); if (r === -2) r = UV.EACCES; if (r < 0) { N.close(s); return r } this._fd = s; this._path = name; return 0 }
  connect(req, name) { const a = N.sockaddr(1, name); if (!a) return UV.ENAMETOOLONG; const r = this._need(); return r < 0 ? r : this._begin(req, a, name[0] === '\0' ? { path_type: 'abstract socket', pipe_path: name.slice(1) } : { path_type: 'file', pipe_path: name }) }
  open(fd) { const r = N.nonblock(fd); if (r < 0) return r; this._fd = fd; this._own = fd > 2; return 0 }
  fchmod(mode) { let m = 0; if (mode & 1) m |= 0o444; if (mode & 2) m |= 0o222; const o = {}, r = nameOf(getsockname, this._fd, o); if (r < 0) return r; const s = N.statPath(o.address); return sys('chmod')(o.address, (s[1] & 0o7777) | m) }
  _shut() { if (this._path !== undefined && this._path[0] !== '\0') { sys('unlink')(this._path); this._path = undefined } super._shut() }
}
N.TCP = TCP; N.Pipe = Pipe;
N.define('tcp_wrap', { TCP, TCPConnectWrap: N.request('TCPConnectWrap', N.providers.TCPCONNECTWRAP) });
N.define('pipe_wrap', { Pipe, PipeConnectWrap: N.request('PipeConnectWrap', N.providers.PIPECONNECTWRAP) });
N.adopt = (fd) => { const f = N.sockFamily(fd); N.nonblock(fd); let h; if (f === 1) h = new Pipe(0); else if (N.sockType(fd) === DGRAM) { h = new UDP(); h.open(fd) } else h = new TCP(0); h._fd = fd; if (h._need) h._own = true; return h };

const recvfrom = sys('recvfrom'), sendmsg = sys('sendmsg');
class UDP extends N.HandleWrap {
  _fd = -1; _queue = []; _reading = false; _poll = null;
  constructor() { super(N.providers.UDPWRAP); N.hide(this) }
  get fd() { if (!Object.hasOwn(this, '_fd')) throw new TypeError('Illegal invocation'); return this._fd < 0 ? UV.EBADF : this._fd }
  _want() { const events = (this._reading ? 1 : 0) | (this._queue.length ? 4 : 0); events ? this._start() : this._stop(); if (!events) { if (this._poll) { N.unwatch(this._poll); this._poll = null } return 0 } const h = this._poll ??= { fd: this._fd, call: (w) => { if (w & 4) this._flush(); if (this._fd >= 0 && this._reading && w & (1 | 8)) this._take() } }; h.events = events; return N.watch(h) }
  _take() { const buf = this._room ??= new Uint8Array(65536); for (let i = 0; i < 32 && this._reading && this._fd >= 0; i++) { size.dv.setUint32(0, 128, true); const n = recvfrom(this._fd, buf, buf.length, 0, room, size); if (n === -11) return; if (n < 0) { N.callback(this, 'onmessage', n, this, undefined, undefined); return } const from = N.readAddr(room, 128); N.callback(this, 'onmessage', n, this, N.buffer(buf.slice(0, n)), from) } }
  _need(six) { if (this._fd >= 0) return 0; const r = socket(six ? 10 : 2, DGRAM | NEW, 0); if (r < 0) return r; this._fd = r; this._six = six; return 0 }
  open(fd) { if (N.watched(fd)) return UV.EEXIST; this._fd = fd; N.nonblock(fd); this._six = N.sockFamily(fd) === 10; this._bound = true; return 0 }
  _bind(family, ip, port, flags) { if (this._bound) return UV.EINVAL; const a = N.sockaddr(family, ip, port); if (!a) return UV.EINVAL; let r = this._need(family === 6); if (r < 0) return r; if (flags & 4) r = N.setopt(this._fd, 1, 2, 1); if (flags & 64) { r = N.setopt(this._fd, 1, 15, 1); if (r < 0) return r } if (flags & 1) { if (family !== 6) return UV.EINVAL; r = N.setopt(this._fd, 41, 26, 1); if (r < 0) return r } r = bind(this._fd, a, a.length); if (r === -97) r = UV.EINVAL; if (r === 0) this._bound = true; return r }
  bind(ip, port, flags) { return this._bind(4, ip, port, flags) } bind6(ip, port, flags) { return this._bind(6, ip, port, flags) }
  _any() { return this._bound ? 0 : this._bind(this._six ? 6 : 4, this._six ? '::' : '0.0.0.0', 0, 0) }
  _conn(family, ip, port) { const a = N.sockaddr(family, ip, port); if (!a) return UV.EINVAL; this._need(family === 6); const r = this._any(); if (r < 0) return r; return connect(this._fd, a, a.length) }
  connect(ip, port) { return this._conn(4, ip, port) } connect6(ip, port) { return this._conn(6, ip, port) }
  disconnect() { const a = new Uint8Array(16), r = connect(this._fd, a, 16); return r === -97 ? 0 : r }
  _send(family, req, list, count, port, ip, cb) {
    if (ip === undefined) cb = port; let addr;
    if (ip !== undefined) { addr = N.sockaddr(family, ip, port); if (!addr) return UV.EINVAL; const e = this._need(family === 6); if (e < 0) return e; const r = this._any(); if (r < 0) return r }
    if (this._fd < 0) return UV.EBADF;
    const m = { req, cb, addr, list: list.map((b) => N.bytes(b)), n: 0 }; for (const b of m.list) m.n += b.length;
    if (!this._queue.length && !N.option('--test-udp-no-try-send')) { const r = this._put(m); if (r !== -11) return r < 0 ? r : m.n + 1 }
    N.arm(req, this); this._queue.push(m); N.requests.add(req); this._want(); return 0;
  }
  _put(m) { const v = N.lent = new BigUint64Array(m.list.length * 2 || 1), h = N.view(56); m.list.forEach((b, i) => { v[i * 2] = BigInt(N.addr(b)); v[i * 2 + 1] = BigInt(b.length) }); if (m.addr) { h.dv.setBigUint64(0, BigInt(N.addr(m.addr)), true); h.dv.setUint32(8, m.addr.length, true) } h.dv.setBigUint64(16, BigInt(N.addr(v)), true); h.dv.setBigUint64(24, BigInt(m.list.length), true); return sendmsg(this._fd, h, 0) }
  _flush() { while (this._queue.length) { const m = this._queue[0], r = this._put(m); if (r === -11) break; this._queue.shift(); this._done(m, r < 0 ? r : 0) } if (this._fd >= 0) this._want() }
  _done(m, status) { N.requests.delete(m.req); if (m.cb) N.callback(m.req, 'oncomplete', status, m.n); N.gone(m.req) }
  send(req, ...a) { return this._send(4, req, ...a) } send6(req, ...a) { return this._send(6, req, ...a) }
  recvStart() { if (this._reading) return 0; const e = this._need(false); const r = this._any(); if (r < 0) return r; this._reading = true; return this._want() } recvStop() { this._reading = false; if (this._fd >= 0) this._want(); return 0 }
  getsockname(o) { return this._fd < 0 ? UV.EBADF : nameOf(getsockname, this._fd, o) } getpeername(o) { return this._fd < 0 ? UV.EBADF : nameOf(getpeername, this._fd, o) }
  _member(on, group, iface) {
    const a4 = v4(group);
    if (a4) { const r = this._need(false); if (r < 0) return r; const e = this._any(); if (e < 0) return e; const b = N.view(8); b.set(a4); if (iface) { const i = v4(iface); if (!i) return UV.EINVAL; b.set(i, 4) } return setsockopt(this._fd, 0, on ? 35 : 36, b, 8) }
    const a6 = N.ip6(group); if (!a6) return UV.EINVAL; const e = this._need(true) || this._any(); if (e < 0) return e; const b = N.view(20); b.set(a6); if (iface) { const i = N.ip6(iface); if (!i) return UV.EINVAL; b.dv.setUint32(16, i.zone, true) } return setsockopt(this._fd, 41, on ? 20 : 21, b, 20);
  }
  addMembership(g, i) { return this._member(true, g, i) } dropMembership(g, i) { return this._member(false, g, i) }
  _source(on, source, group, iface) { const s = v4(source), g = v4(group); if (s && g) { const e = this._need(false) || this._any(); if (e < 0) return e; const b = N.view(12); b.set(g); if (iface) { const i = v4(iface); if (!i) return UV.EINVAL; b.set(i, 4) } b.set(s, 8); return setsockopt(this._fd, 0, on ? 39 : 40, b, 12) } const s6 = N.ip6(source), g6 = N.ip6(group); if (!s6 || !g6) return UV.EINVAL; const b = N.view(264); b.dv.setUint32(0, 0, true); b.set(N.sockaddr(6, group, 0), 8); b.set(N.sockaddr(6, source, 0), 136); return setsockopt(this._fd, 41, on ? 46 : 47, b, 264) }
  addSourceSpecificMembership(s, g, i) { return this._source(true, s, g, i) } dropSourceSpecificMembership(s, g, i) { return this._source(false, s, g, i) }
  setMulticastInterface(i) { if (this._fd < 0) return UV.EBADF; const a = v4(i); if (a && !this._six) return setsockopt(this._fd, 0, 32, new Uint8Array(a), 4); const s = N.ip6(i); if (s && this._six) { const b = N.view(4); b.dv.setUint32(0, s.zone, true); return setsockopt(this._fd, 41, 17, b, 4) } return UV.EINVAL }
  setMulticastTTL(n) { if (this._fd < 0) return UV.EBADF; if (n < 0 || n > 255) return UV.EINVAL; return this._six ? N.setopt(this._fd, 41, 18, n) : N.setopt(this._fd, 0, 33, n) } setMulticastLoopback(on) { if (this._fd < 0) return UV.EBADF; return this._six ? N.setopt(this._fd, 41, 19, on) : N.setopt(this._fd, 0, 34, on) }
  setBroadcast(on) { return this._fd < 0 ? UV.EBADF : N.setopt(this._fd, 1, 6, on) } setTTL(n) { if (this._fd < 0) return UV.EBADF; if (n < 1 || n > 255) return UV.EINVAL; return this._six ? N.setopt(this._fd, 41, 16, n) : N.setopt(this._fd, 0, 2, n) }
  bufferSize(n, recv, ctx) { const bad = (r) => { ctx.errno = r; ctx.code = N.errName(r); ctx.message = N.errors.get(r)?.[1]; ctx.syscall = recv ? 'uv_recv_buffer_size' : 'uv_send_buffer_size' }; if (this._fd < 0) return bad(UV.EBADF); if (n > 0x7fffffff) return bad(UV.EINVAL); if (n) { const r = N.setopt(this._fd, 1, recv ? 8 : 7, n); if (r < 0) return bad(r); return n } return N.sockopt(this._fd, 1, recv ? 8 : 7) }
  getSendQueueSize() { return this._queue.reduce((a, m) => a + m.n, 0) } getSendQueueCount() { return this._queue.length }
  _shut() { if (this._poll) { N.unwatch(this._poll); this._poll = null } if (this._fd >= 0) N.close(this._fd); this._fd = -1; this._reading = false; const q = this._queue; this._queue = []; if (q.length) N.closeLater(() => { for (const m of q) this._done(m, UV.ECANCELED) }) }
}
N.UDP = UDP;
N.define('udp_wrap', { UDP, SendWrap: N.request('SendWrap', N.providers.UDPSENDWRAP) });
