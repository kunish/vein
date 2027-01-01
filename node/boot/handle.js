// Handles: things the loop watches until they are closed. Streams over descriptors build on them.
const { C, sys, UV } = N;
const onclose = N.symbols.handle_onclose, owner = N.owner = N.symbols.owner_symbol;
class HandleWrap extends N.AsyncWrap {
  _ref = true; _on = false; _state = 0; _had = false;
  constructor(provider, quiet) { super(provider, quiet); hide(this); N.wraps.add(this) }
  // Counts as active, and so keeps the loop going while it has a ref.
  _start() { this._on = true; N.handles.add(this) } _stop() { this._on = false; N.handles.delete(this) }
  isRef() { return this._ref }
  ref() { if (this._state === 0) this._ref = true } unref() { if (this._state === 0) this._ref = false } hasRef() { return this._state === 0 ? this._ref : this._state === 1 && this._had }
  close(cb) {
    if (this._state !== 0) return;
    this._state = 1; this._had = this._ref; this._ref = false; N.wraps.delete(this);
    this._shut?.(); this._stop();
    if (typeof cb === 'function') this[onclose] = cb;
    N.closeLater(() => { this._state = 2; const f = this[onclose]; if (typeof f === 'function') N.callback(this, f); N.gone(this) });
  }
}
const hide = (o) => { for (const k of Object.keys(o)) if (k[0] === '_') Object.defineProperty(o, k, { enumerable: false }) };
N.hide = hide;
N.HandleWrap = HandleWrap;

const sb = N.bind('stream_wrap'), { streamBaseState: state } = sb;
const kRead = sb.kReadBytesOrError, kOffset = sb.kArrayBufferOffset, kWritten = sb.kBytesWritten, kAsync = sb.kLastWriteWasAsync;
sb.WriteWrap = N.request('WriteWrap', N.providers.WRITEWRAP); sb.ShutdownWrap = N.request('ShutdownWrap', N.providers.SHUTDOWNWRAP);
const kUseUserBuffer = 1;
// What every stream offers above `_push(buffers, req)` and `_end(req)`: writing in all encodings, telling of reads.
const mine = (o) => { if (!Object.hasOwn(o, '_in')) throw new TypeError('Illegal invocation'); return o };
const StreamBase = N.StreamBase = (Base) => class extends Base {
  get isStreamBase() { return true } get _externalStream() { mine(this); return this._ext ??= new N.External() }
  bytesRead = 0; bytesWritten = 0;
  constructor(...a) { super(...a); delete this.bytesRead; delete this.bytesWritten; for (const k of ['_in', '_out', '_user', '_onread', '_ext', '_tap']) Object.defineProperty(this, k, { value: k === '_in' || k === '_out' ? 0 : undefined, writable: true, enumerable: false, configurable: true }) }
  get onread() { return this._onread } set onread(f) { this._onread = f }
  useUserBuffer(b) { this._user = N.bytes(b) }
  // Data arrived, or its end or an error as a negative number. Another stream may have tapped this one.
  _got(b) {
    if (this._tap) return this._tap(b);
    if (typeof b === 'number') { state[kRead] = b; state[kOffset] = 0; N.callback(this, 'onread', undefined); return }
    this._in += b.length;
    if (this._user) { let at = 0; while (at < b.length) { const n = Math.min(this._user.length, b.length - at); this._user.set(b.subarray(at, at + n)); at += n; state[kRead] = n; state[kOffset] = 0; const next = N.callback(this, 'onread', undefined); if (ArrayBuffer.isView(next)) this._user = N.bytes(next); } return }
    state[kRead] = b.length; state[kOffset] = 0;
    const whole = b.byteOffset === 0 && b.byteLength === b.buffer.byteLength ? b.buffer : b.slice().buffer;
    N.callback(this, 'onread', whole);
  }
  _write(req, list, handle) {
    let n = 0; for (const b of list) n += b.length; this._out += n;
    state[kWritten] = n;
    const r = this._push(list, req, n, handle); // 0 done, 1 will tell later, negative an error
    if (r === 1 && req[N.kId] === undefined) N.arm(req, this);
    state[kAsync] = r === 1 ? 1 : 0;
    return r < 0 ? r : 0;
  }
  // Tells a write request how it went.
  _told(req, status, error) { N.requests.delete(req); if (error !== undefined) req.error = error; if (req[N.kId] === undefined) return req.oncomplete?.(status, this, error); N.callback(req, 'oncomplete', status, this, error); N.gone(req) }
  writeBuffer(req, b, h) { if (!ArrayBuffer.isView(b)) throw N.codeError(TypeError, 'ERR_INVALID_ARG_TYPE', 'Second argument must be a buffer'); return this._write(req, [N.bytes(b)], h) }
  writev(req, chunks, allBuffers) { const l = []; if (allBuffers) for (const b of chunks) l.push(N.bytes(b)); else for (let i = 0; i < chunks.length; i += 2) l.push(typeof chunks[i] === 'string' ? new Uint8Array(%%bufBytes(chunks[i], N.enc[String(chunks[i + 1]).toLowerCase()] ?? 1)) : N.bytes(chunks[i])); return this._write(req, l) }
  writeUtf8String(req, s, h) { return this._write(req, [new Uint8Array(%%bufBytes(s, 1))], h) } writeAsciiString(req, s) { return this._write(req, [new Uint8Array(%%bufBytes(s, 4))]) } writeLatin1String(req, s) { return this._write(req, [new Uint8Array(%%bufBytes(s, 4))]) } writeUcs2String(req, s) { return this._write(req, [new Uint8Array(%%bufBytes(s, 3))]) }
  shutdown(req) { N.arm(req, this); const r = this._end(req); if (r < 0) N.gone(req); return r }
};
{ const read = { get() { return mine(this)._in }, configurable: true }, written = { get() { return mine(this)._out }, configurable: true }; N.counters = (P) => { Object.defineProperty(P, 'bytesRead', read); Object.defineProperty(P, 'bytesWritten', written) } }

const read = sys('read'), writev = sys('writev'), send = sys('sendmsg'), recvmsg = sys('recvmsg'), recv = sys('recv'), fcntl = sys('fcntl');
N.nonblock = (fd) => { const f = fcntl(fd, 3, 0); if (f < 0) return f; return fcntl(fd, 4, f | 0x800) };
const room = new Uint8Array(65536);
class LibuvStreamWrap extends StreamBase(HandleWrap) {
  _fd = -1; _queue = []; _reading = false; _poll = null; _ends = null; _ipc = false; _writable = true;
  constructor(p) { super(p); hide(this) }
  get fd() { return mine(this)._fd } get bytesRead() { return mine(this)._in } get _externalStream() { return super._externalStream }
  get writeQueueSize() { let n = 0; for (const q of this._queue) for (const b of q.list) n += b.length; return n }
  _want() {
    if (this._fd < 0) return 0;
    const events = (this._reading || this._listening ? 1 : 0) | (this._queue.length || this._connecting ? 4 : 0);
    this._reading || this._listening || this._queue.length || this._connecting || this._ends ? this._start() : this._stop();
    if (!events) { if (this._poll) { N.unwatch(this._poll); this._poll = null } return 0 }
    if (this._poll && this._poll.events === events) return 0;
    const h = this._poll ?? { fd: this._fd, call: (what) => this._ready(what) };
    h.events = events; this._poll = h; const r = N.watch(h);
    if (r === -1) { this._poll = null; this._plain = true; return this._pump() } // Regular files are always ready, and epoll refuses them.
    return r;
  }
  _pump() { if (this._pumping) return 0; this._pumping = true; N.later(() => { this._pumping = false; if (this._fd >= 0 && this._state === 0) this._ready(1 | 4) }); return 0 }
  _ready(what) {
    if (this._connecting && what & (4 | 8 | 16)) return this._connected();
    if (what & 4 || what & 8 && this._queue.length) this._flush();
    if (this._fd >= 0 && this._listening && what & 1) return this._incoming();
    if (this._fd >= 0 && this._reading && what & (1 | 8 | 16)) this._take();
    if (this._plain && this._fd >= 0 && (this._reading || this._queue.length)) this._pump();
  }
  _take() {
    // A few rounds, so that one busy stream does not starve the others.
    for (let i = 0; i < 32 && this._reading && this._fd >= 0; i++) {
      const most = this._user ? Math.min(room.length, this._user.length) : room.length, n = this._ipc ? this._recv() : read(this._fd, room, most);
      if (n === -11) return;
      if (n <= 0) { this._reading = false; this._want(); this._got(n === 0 ? UV.EOF : n); return }
      this._got(room.slice(0, n));
      if (n < most) return;
    }
  }
  _recv() {
    const iov = N.lent = N.view(16), msg = N.view(56), ctl = N.view(64);
    iov.dv.setBigUint64(0, BigInt(N.addr(room)), true); iov.dv.setBigUint64(8, BigInt(room.length), true);
    msg.dv.setBigUint64(16, BigInt(N.addr(iov)), true); msg.dv.setBigUint64(24, 1n, true); msg.dv.setBigUint64(32, BigInt(N.addr(ctl)), true); msg.dv.setBigUint64(40, 64n, true);
    const n = recvmsg(this._fd, msg, 0x40000000);
    if (n > 0 && msg.dv.getBigUint64(40, true) >= 20n && ctl.dv.getInt32(12, true) === 1) { const len = Number(ctl.dv.getBigUint64(0, true)); for (let at = 16; at + 4 <= len; at += 4) (this._fds ??= []).push(ctl.dv.getInt32(at, true)) }
    return n;
  }
  _got(b) {
    if (this._ipc && typeof b !== 'number' && this._fds?.length) this.pendingHandle = N.adopt(this._fds.shift());
    if (this.pendingHandle) { const h = this.pendingHandle; this.pendingHandle = undefined; this.pending = h; state[kRead] = b.length; state[kOffset] = 0; this._in += b.length; Object.defineProperty(this, 'pendingHandle', { value: h, configurable: true, writable: true, enumerable: true }); N.callback(this, 'onread', b.slice().buffer); this.pendingHandle = undefined; return }
    super._got(b);
  }
  readStart() { if (this._fd < 0 || this._state !== 0) return this._state ? UV.EINVAL : UV.ENOTCONN; this._reading = true; return this._want() }
  readStop() { if (this._reading) { this._reading = false; if (this._fd >= 0) this._want() } return 0 }
  _send(list, handle) {
    const n = Math.min(list.length, 1024), v = new BigUint64Array(n * 2); let i = 0; for (const b of list) { if (i === n * 2) break; v[i++] = BigInt(N.addr(b)); v[i++] = BigInt(b.length) }
    if (!handle) return writev(this._fd, v, n);
    const msg = N.view(56), ctl = N.view(24); N.lent = [v, ctl]; msg.dv.setBigUint64(16, BigInt(N.addr(v)), true); msg.dv.setBigUint64(24, BigInt(n), true); msg.dv.setBigUint64(32, BigInt(N.addr(ctl)), true); msg.dv.setBigUint64(40, 24n, true);
    ctl.dv.setBigUint64(0, 20n, true); ctl.dv.setInt32(8, 1, true); ctl.dv.setInt32(12, 1, true); ctl.dv.setInt32(16, handle.fd, true);
    return send(this._fd, msg, 0x4000);
  }
  _push(list, req, total, handle) {
    if (this._fd < 0) return UV.EBADF;
    list = list.filter((b) => b.length);
    if (!this._queue.length && !this._connecting) {
      const r = this._put(list, handle);
      // One that carries a handle is never tried at once: how it went is told later, an error too.
      if (handle && typeof r !== 'object') { N.arm(req, this); N.requests.add(req); N.later(() => this._told(req, r === true ? 0 : r)); return 1 }
      if (r === true) return 0; if (typeof r === 'number') return r;
      list = r.list; handle = r.handle;
    }
    N.arm(req, this); this._queue.push({ list: list.map((b) => b), req, handle }); N.requests.add(req); this._want(); return 1;
  }
  // Writes as much as goes: true when all did, what is left, or an error.
  _put(list, handle) {
    while (list.length) {
      let r = this._send(list, handle);
      if (r === -11 || r === -105) { if (this._blocking) { N.waitFor(this._fd, 4); continue } return { list, handle } }
      if (r < 0) return r;
      handle = undefined; let i = 0; while (i < list.length && r >= list[i].length) r -= list[i++].length;
      list = list.slice(i); if (r) list[0] = list[0].subarray(r);
    }
    return true;
  }
  _flush() {
    while (this._queue.length) {
      const q = this._queue[0], r = this._put(q.list, q.handle);
      if (typeof r === 'object') { q.list = r.list; q.handle = r.handle; break }
      this._queue.shift(); this._told(q.req, r === true ? 0 : r); if (this._fd < 0) return;
    }
    if (!this._queue.length && this._ends) this._finish();
    if (this._fd >= 0) this._want();
  }
  _finish() { const req = this._ends; this._ends = null; N.later(() => { let r = 0; if (this._fd >= 0) { r = sys('shutdown')(this._fd, 1); if (r === -88) r = 0 } else r = UV.ECANCELED; this._told(req, r) }) }
  _end(req) { if (this._fd < 0 || !this._writable) return UV.ENOTCONN; this._writable = false; this._ends = req; N.requests.add(req); if (!this._queue.length) this._finish(); return 0 }
  setBlocking(on) { this._blocking = on; return 0 }
  hasPendingRead() { if (this._fd < 0 || !this._peeks) return false; let r; do r = recv(this._fd, new Uint8Array(1), 1, 0x42); while (r === -4); return r >= 0 || r !== -11 && r !== -107 && r !== -88 }
  _shut() {
    if (this._poll) { N.unwatch(this._poll); this._poll = null }
    const fd = this._fd, left = this._queue; this._queue = []; this._fd = -1; this._reading = false;
    if (fd >= 0) { if (fd > 2) N.close(fd); else if (this._own) N.close(fd) }
    if (this._connecting) { const req = this._connecting; this._connecting = null; N.closeLater(() => { N.requests.delete(req); N.callback(req, 'oncomplete', UV.ECANCELED, this, req, true, true); N.gone(req) }) }
    if (left.length || this._ends) { const e = this._ends; this._ends = null; N.closeLater(() => { for (const q of left) this._told(q.req, UV.ECANCELED); if (e) this._told(e, UV.ECANCELED) }) }
  }
  getAsyncId() { return super.getAsyncId() }
}
N.counters(LibuvStreamWrap.prototype);
sb.LibuvStreamWrap = LibuvStreamWrap; N.LibuvStreamWrap = LibuvStreamWrap;
const pfd = N.view(8), poll = C('poll');
N.waitFor = (fd, events, ms = -1) => { pfd.dv.setInt32(0, fd, true); pfd.dv.setInt16(4, events, true); pfd.dv.setInt16(6, 0, true); return poll(pfd, 1, ms) };
N.counterOf = (o) => state;
const opt = N.view(4), len = N.view(4), getsockopt = C('getsockopt');
N.sockopt = (fd, level, name) => { len.dv.setInt32(0, 4, true); opt.dv.setInt32(0, 0, true); return getsockopt(fd, level, name, opt, len) < 0 ? -N.errno() : opt.dv.getInt32(0, true) };
N.sockType = (fd) => N.sockopt(fd, 1, 3); N.sockFamily = (fd) => N.sockopt(fd, 1, 39);
const set = N.view(4), setsockopt = sys('setsockopt');
N.setopt = (fd, level, name, v) => { set.dv.setInt32(0, v, true); return setsockopt(fd, level, name, set, 4) };
