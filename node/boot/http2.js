// HTTP/2 over the system's nghttp2; the shape of `src/node_http2.cc`.
// A TLS stream is closing when what it runs over is.
const closing = (o) => { for (; o; o = o._stream) if (o._state) return true; return false };
const LIB = 'libnghttp2.so.14', ng = new Proxy({ __proto__: null }, { get: (o, k) => o[k] ??= N.C('nghttp2_' + k, LIB) });
const recv = N.CB('nghttp2_session_mem_recv', LIB), send = N.CB('nghttp2_session_mem_send', LIB);
const { sessionState, streamState, settingsBuffer, optionsBuffer, constants: K } = B, { UV } = N, { put64, word, int32: int } = N;
const COUNT = 7, IDS = [1, 2, 4, 5, 3, 6, 8], DEFAULTS = [4096, 1, 65535, 16384, 0xffffffff, 65535, 0], MAX_ADDED = 10;
const E_CALLBACK = -902, E_TEMP = -521, E_DEFERRED = -508, E_PROTO = -505;
const now = () => N.hr(), latin = (at, n) => N.text(N.peek(at, n), 0, n, 4);
let on = {};
const D = N.debug('http2');
const named = (s) => `Http2Session ${s._type === 0 ? 'server' : 'client'} (${s[N.kId]})`, namedStream = (s) => `HttpStream ${s._id} (${s[N.kId]}) [${named(s._session)}]`;
const call = (wrap, name, ...a) => N.safely(wrap, on[name], ...a);
const sessions = new Map(); let ids = 0; // What listens to a socket whose session is gone: data is dropped, and its end told.
const deafen = (io) => { if (io._tap) io._tap = (b) => { if (typeof b === 'number') { io._tap = undefined; io._got(b) } }; io._onshut = undefined };

// Settings go through one shared buffer: the seven known ones, a word of flags, then pairs.
const grab = () => { const l = [], flags = settingsBuffer[COUNT]; for (const i of [0, 1, 2, 3, 4, 5, 6]) if (flags & 1 << i) l.push([IDS[i], settingsBuffer[i]]); l.sort((a, b) => a[0] - b[0]); const n = settingsBuffer[COUNT + 1]; for (let i = 0; i < n; i++) l.push([settingsBuffer[COUNT + 2 + i * 2] | 0, settingsBuffer[COUNT + 3 + i * 2]]); return l };
const entries = (l) => { const b = N.view(l.length * 8 || 8); l.forEach(([id, v], i) => { b.dv.setInt32(i * 8, id, true); b.dv.setUint32(i * 8 + 4, v, true) }); return b };
// Headers come as text: name, zero, value, zero, flags.
const headers = ([text, count]) => {
  if (!count) return { p: 0, n: 0 };
  const raw = new Uint8Array(%%bufBytes(text, 4)), b = N.view(count * 40), base = N.addr(raw), z = new Uint8Array(1); let n = 0;
  for (let p = 0; p < raw.length; n++) {
    if (n >= count) { put64(b.dv, 0, N.addr(z)); put64(b.dv, 8, N.addr(z)); put64(b.dv, 16, 1); put64(b.dv, 24, 1); return { p: b, n: 1, keep: z } }
    let e = raw.indexOf(0, p); put64(b.dv, n * 40, base + p); put64(b.dv, n * 40 + 16, e - p); p = e + 1; e = raw.indexOf(0, p); if (e < 0) e = raw.length; put64(b.dv, n * 40 + 8, base + p); put64(b.dv, n * 40 + 24, e - p); b[n * 40 + 32] = raw[e + 1]; p = e + 2;
  }
  return { p: b, n, keep: raw };
};
const spec = (parent, weight, exclusive) => { const b = N.view(12); b.dv.setInt32(0, parent | 0, true); b.dv.setInt32(4, weight | 0, true); b[8] = exclusive === true ? 1 : 0; return b };

// Frames as nghttp2 lays them out.
const frame = (at) => { const b = N.peek(at, 64); b.dv = new DataView(b.buffer); return b };
const F = { len: (f) => N.get64(f.dv, 0), stream: (f) => f.dv.getInt32(8, true), type: (f) => f[12], flags: (f) => f[13], id: (f) => f[12] === 5 ? f.dv.getInt32(40, true) : f.dv.getInt32(8, true) };

let callbacks = [0, 0], provider = 0;
const setUp = () => {
  const S = (f, bad = E_CALLBACK) => N.cb(f, bad), of = (u) => sessions.get(u);
  const list = {
    on_begin_frame: S((h, hd, u) => { const s = of(u); if (!s._socket || closing(s._socket)) { s._aborted = true; return E_CALLBACK } return 0 }),
    on_begin_headers: S((h, at, u) => {
      const s = of(u), f = frame(at), id = F.id(f), st = s._streams.get(id), cat = f[12] === 1 ? f.dv.getInt32(56, true) : f.dv.getInt32(56, true);
      if (!st) { const max = ng.session_get_local_settings(s._s, 3) >>> 0; if (s._streams.size >= max || !s._room(600)) { if (s._rejected++ > s._limits[2]) return E_CALLBACK; ng.submit_rst_stream(s._s, 0, id, 11); return E_TEMP } newStream(s, id, cat, 0); s._rejected = 0 } else if (!st._gone) { s._memory -= st._hlen; st._hlen = 0; st._heads = []; st._cat = cat }
      return 0;
    }),
    on_header: S((h, at, name, nlen, value, vlen, stack) => {
      const s = of(word(stack + 8)), flags = int(stack) & 255, st = s._streams.get(F.id(frame(at))); if (!st) return E_TEMP;
      if (!st._gone && nlen) { const len = nlen + vlen + 32; if (!s._room(len) || st._heads.length / 3 === s._maxPairs || st._hlen + len > st._maxHead) { st._rst(11); return E_TEMP } st._stats.header ||= now(); st._heads.push(latin(name, nlen), latin(value, vlen), flags); st._hlen += len; s._memory += len }
      return 0;
    }),
    on_frame_recv: S((h, at, u) => { const s = of(u), f = frame(at); s._stats.frames++; return s._frame(f, at) }),
    on_stream_close: S((h, id, code, u) => { const st = of(u)._streams.get(id); if (!st || st._gone) return 0; D?.(`${namedStream(st)} closed with code ${code >>> 0}`); st._closed = true; st._code = code; const r = call(st, 'close', code >>> 0); if (r === undefined || r === false) st._destroy(); return 0 }),
    on_data_chunk_recv: S((h, flags, id, data, len, u) => {
      const s = of(u); if (!len) return 0; ng.session_consume_connection(s._s, len); const st = s._streams.get(id); if (!st || st._gone) return 0;
      st._stats.received += len; st._stats.byte ||= now(); const from = data - s._bufAt; st._held.push(len); st._heldSum += len; const mem = len + 128; st._heldMem += mem; s._inbound += mem; s._memory += mem;
      const b = s._buf.subarray(from, from + len); try { st._got(b) } catch (e) { if (%%exiting()) throw e; N.fatal(e) }
      if (st._gone) return 0; if (st._flow) ng.session_consume_stream(s._s, id, len); else st._paused += len;
      if (s._out.len > 4096 || st._avail > 4096) s._sendPending(); return 0;
    }),
    on_frame_not_send: S((h, at, code, u) => { code |= 0;
      const s = of(u), f = frame(at); if (code === -530 || code === -510 || code === -511) { const st = s._streams.get(F.id(f)); if (st && !st._gone && st._heads.length) { s._memory -= st._hlen; st._heads = []; st._hlen = 0 } if (F.type(f) !== 7) return 0 }
      const t = { '-510': 5, '-523': 9, '-522': 6, '-524': 3, '-533': 7, '-505': 1, '-531': 1, '-532': 1 }[code] ?? 2; call(s, 'frame_error', F.stream(f), F.type(f), t); return 0;
    }),
    on_invalid_frame_recv: S((h, at, code, u) => { code |= 0; const s = of(u); if (s._invalid++ > s._limits[1]) { s._custom = 'ERR_HTTP2_TOO_MANY_INVALID_FRAMES'; return 1 } if (code <= -900 || code === -510 || code === -524 || code === E_PROTO) call(s, 'error', code); return 0 }),
    on_frame_send: S((h, at, u) => { const s = of(u); s._stats.sent++; if (F.type(frame(at)) === 7) { if (s._goaways > 0) s._goaways--; else if (!s._closing && !s._destroyed) s._goawaySent = true } return 0 }),
    send_data: S((h, at, hd, length, source, u) => {
      const s = of(u), f = frame(at), st = s._streams.get(F.stream(f)), pad = N.get64(f.dv, 16); if (!st) return 0; s._copy(N.peek(hd, 9)); if (pad > 0) s._copy(new Uint8Array([pad - 1]));
      while (length > 0) { const w = st._queue[0]; if (w.b.length <= length) { length -= w.b.length; s._pushOut(w); st._queue.shift(); continue } s._pushOut({ b: w.b.subarray(0, length), req: null }); w.b = w.b.subarray(length); break }
      if (pad > 0) s._copy(new Uint8Array(pad - 1)); return 0;
    }),
  };
  const err = S((h, code, msg, len, u) => { if ((code | 0) === -536) call(of(u), 'error', E_PROTO); return 0 });
  const padding = S((h, at, max, u) => { const s = of(u), len = F.len(frame(at)); if (s._padding === 2) return max; const r = (len + 9) % 8; return r === 0 ? len : Math.min(max, len + 8 - r) });
  for (let i = 0; i < 2; i++) { const o = N.view(8); ng.session_callbacks_new(o); const c = callbacks[i] = N.get64(o.dv, 0); for (const k in list) ng[`session_callbacks_set_${k}_callback`](c, list[k]); ng.session_callbacks_set_error_callback2(c, err); if (i) ng.session_callbacks_set_select_padding_callback(c, padding) }
  // Where the body of a stream comes from.
  const read = S((h, id, buf, length, flags, source, stack) => {
    const st = of(word(stack))._streams.get(id); if (!st) return E_TEMP; st._stats.sentByte ||= now(); let amount = 0, f = int(flags);
    while (st._queue.length && st._queue[0].b.length === 0) { const w = st._queue.shift(); if (w.req) st._done(w.req, 0) }
    if (st._queue.length) { amount = Math.min(st._avail, length); if (amount > 0) { f |= 4; st._avail -= amount; st._session._memory -= amount } }
    if (amount === 0 && !st._shutdown) return E_DEFERRED;
    if (st._avail === 0 && st._shutdown) { f |= 1; if (st._trailers) { f |= 2; N.poke(flags, f, 4); st._trailers = false; call(st, 'trailers') } }
    N.poke(flags, f, 4); st._stats.sentBytes += amount; return amount;
  }, E_TEMP);
  provider = N.view(16); put64(provider.dv, 8, read);
};

const field = (o, k, v) => Object.defineProperty(o, k, { value: v, writable: true, enumerable: false, configurable: true });
class Http2Session extends N.AsyncWrap {
  constructor(type) {
    super(N.providers.HTTP2SESSION); if (!provider) setUp();
    const mem = new ArrayBuffer(12), id = ++ids; this.fields = new Uint8Array(mem);
    for (const [k, v] of Object.entries({ _id: id, _limits: new Uint32Array(mem), _type: type, _streams: new Map(), _socket: null, _memory: 0, _inbound: 0, _rejected: 0, _invalid: 0, _goaways: 0, _goawaySent: false, _out: { list: [], len: 0 }, _pings: [], _settings: [], _resets: [], _scope: false, _scheduled: false, _closing: false, _sending: false, _writing: false, _stopped: false, _receiving: false, _closePending: null, _destroyed: false, _aborted: false, _graceful: false, _custom: null, _chunks: 0, _localAdded: new Map(), _remoteAdded: new Map(), _padding: 0, _buf: null, _bufAt: 0, _stats: { start: now(), frames: 0, sent: 0, dataSent: 0, dataReceived: 0, streams: 0, max: 0, rtt: 0, average: 0 } })) field(this, k, v);
    this._limits[1] = 1000; this._limits[2] = 100;
    const o = N.view(8); ng.option_new(o); const opt = N.get64(o.dv, 0), b = optionsBuffer, flags = b[13], has = (i) => flags & 1 << i;
    ng.option_set_no_closed_streams(opt, 1); ng.option_set_no_auto_window_update(opt, 1); if (type === 1) { ng.option_set_builtin_recv_extension_type(opt, 10); ng.option_set_builtin_recv_extension_type(opt, 12) }
    if (has(0)) ng.option_set_max_deflate_dynamic_table_size(opt, b[0]); if (has(1)) ng.option_set_max_reserved_remote_streams(opt, b[1]); if (has(2)) ng.option_set_max_send_header_block_length(opt, b[2]);
    ng.option_set_peer_max_concurrent_streams(opt, has(3) ? b[3] : 100); if (has(12)) ng.option_set_no_rfc9113_leading_and_trailing_ws_validation(opt, b[12]); if (has(4)) this._padding = b[4];
    const pairs = has(5) ? b[5] : 128; field(this, '_maxPairs', Math.max(pairs, type === 0 ? 4 : 1)); field(this, '_maxPings', has(6) ? b[6] : 10); field(this, '_maxSettings', has(7) ? b[7] : 10); field(this, '_maxMemory', has(8) ? b[8] * 1e6 : 1e7);
    if (has(9)) ng.option_set_max_settings(opt, b[9]); if (has(10) && has(11)) ng.option_set_stream_reset_rate_limit(opt, b[11], b[10]);
    const n = settingsBuffer[COUNT + 1]; for (let i = 0; i < n; i++) this._remoteAdded.set(settingsBuffer[COUNT + 2 + i * 2] & 0xffff, undefined);
    const p = N.view(8); ng[type === 0 ? 'session_server_new2' : 'session_client_new2'](p, callbacks[this._padding ? 1 : 0], id, opt); field(this, '_s', N.get64(p.dv, 0)); ng.option_del(opt); sessions.set(id, this);
  }
  _room(n) { return this._memory + n <= this._maxMemory }
  _in(f) { if (this._scope || this._scheduled) return f(); this._scope = true; try { return f() } finally { this._scope = false; if (!this._scheduled) this._schedule() } }
  _want(what) { return this._s !== 0 && ng[`session_want_${what}`](this._s) !== 0 }
  _schedule() { if (!this._s || !this._want('write')) return; this._scheduled = true; N.immediate(() => { if (!this._s || !this._scheduled) return; N.inside(this[N.kId], this[N.kTrig], this, () => this._sendPending()) }) }
  _copy(b) { this._pushOut({ b, req: null }) } _pushOut(w) { this._out.len += w.b.length; this._out.list.push(w) }
  _sendPending() {
    if (!this._s) return 0;
    if (this._destroyed) return 0; this._scheduled = false; if (this._sending) return 1; this._sending = true;
    const o = N.view(8); for (;;) { const n = send(this._s, o); if (n <= 0) break; this._copy(N.peek(N.get64(o.dv, 0), n)) }
    if (!this._socket) { this._clear(UV.ECANCELED); return 0 } if (!this._out.list.length) { this._clear(0); return 0 }
    let l = this._out.list.map((w) => w.b).filter((b) => b.length), n = 0; for (const b of l) n += b.length; if (l.length > 64) { const all = new Uint8Array(n); n = 0; for (const b of l) { all.set(b, n); n += b.length } l = [all] }
    this._stats.dataSent += n; this._chunks++; this._writing = true;
    const req = { oncomplete: (status) => this._wrote(status) }, to = this._socket; let r = 0; if (n) { to._out += n; r = to._push(l, req, n) }
    if (r !== 1) { this._writing = false; this._clear(r); this._notify() } this._maybeStop();
    if (this._goawaySent || this._abandoned()) { this._goawaySent = false; if (!this._closing && !this._destroyed) call(this, 'error', E_PROTO) } return 0;
  }
  _abandoned() { if (this.hasPendingData()) return false; for (const s of this._streams.values()) if (!s._closed && !s._gone) return true; return false }
  _clear(status) {
    this._sending = false; const l = this._out.list; this._out = { list: [], len: 0 }; for (const w of l) if (w.req) w.st._done(w.req, 0);
    if (this._resets.length) { const r = this._resets; this._resets = []; this._sendPending(); for (const id of r) this._streams.get(id)?._flushReset() }
  }
  _wrote(status) { this._notify(); this._writing = false; this._clear(status); this._maybeStart(); if (this._destroyed) { N.safely(this, 'ondone'); if (this._socket) { this._stopped = false; this._socket.readStart() } this._free(); return } if (!this._scheduled) this._schedule() }
  _notify() { if (!this._graceful || this._goawaySent || !this._s) return; if (!this._want('write') && !this._want('read')) N.safely(this, 'ongracefulclosecomplete') }
  _flushing() { return this._graceful && !this._want('read') && (this._want('write') || this._writing) }
  _maybeStop() { if (!this._socket || this._stopped || this._closing) return; if (this._flushing() || this._inbound >= this._maxMemory) { this._stopped = true; this._socket.readStop() } }
  _maybeStart() { if (!this._socket || !this._stopped || this._closing || this._destroyed) return; if (!this._flushing() && !this._writing && this._inbound < this._maxMemory) { this._stopped = false; this._socket.readStart() } }
  _tapped(b) {
    this._in(() => {
      const sock = this._socket; if (typeof b === 'number') { const t = sock._tap; sock._tap = undefined; try { sock._got(b) } finally { if (sock._tap === undefined && this._socket === sock) sock._tap = t } return }
      if (this._aborted || closing(sock) || !this._s) return; this._stats.dataReceived += b.length; sock._in += b.length; this._memory += b.length; const buf = b.byteOffset || b.buffer.byteLength !== b.length ? b.slice() : b; this._buf = buf; this._bufAt = N.addr(buf); this._custom = null; this._receiving = true;
      let r; try { r = recv(this._s, buf, buf.length) } finally { this._receiving = false } this._memory -= buf.length; this._buf = null; if (this._closePending && !this._destroyed) { const [c, k] = this._closePending; this._closePending = null; this._finishClose(c, k) } if (this._aborted) return;
      if (r >= 0 && !this._destroyed) this._sendPending(); if (r < 0) call(this, 'error', r, this._custom); this._maybeStop();
    });
  }
  _frame(f, at) {
    const id = F.id(f), st = this._streams.get(id), flags = F.flags(f);
    switch (F.type(f)) {
      case 0: D?.(`${named(this)} handling data frame for stream ${id}`); if (st && !st._gone && flags & 1) st._eof(); else if (F.len(f) === 0) { if (this._invalid++ > this._limits[1]) { this._custom = 'ERR_HTTP2_TOO_MANY_INVALID_FRAMES'; return 1 } } return 0;
      case 1: case 5: { if (!st || st._gone) return 0; const h = [], secret = [], l = st._heads; for (let i = 0; i < l.length; i += 3) { h.push(l[i], l[i + 1]); if (l[i + 2] & 1) secret.push(l[i]) } st._heads = []; st._kept += st._hlen; st._hlen = 0; call(this, 'headers', st, id, st._cat, flags, h, secret); return 0 }
      case 2: if (this.fields[1]) call(this, 'priority', id, f.dv.getInt32(16, true), f.dv.getInt32(20, true), f[24] !== 0); return 0;
      case 4: { if (!(flags & 1)) { this.fields[0] &= ~2; const n = N.get64(f.dv, 16), iv = N.get64(f.dv, 24); if (this._remoteAdded.size && n) { const b = N.peek(iv, n * 8), dv = new DataView(b.buffer); for (let i = 0; i < n; i++) { const k = dv.getInt32(i * 8, true); if (k >= COUNT && this._remoteAdded.has(k)) this._remoteAdded.set(k, dv.getUint32(i * 8 + 4, true)) } } if (this.fields[0] & 1) call(this, 'settings'); return 0 } const s = this._settings.shift(); if (s) s.done(true); else call(this, 'error', E_PROTO); return 0 }
      case 6: { const data = f.slice(16, 24); if (flags & 1) { const p = this._pings.shift(); if (p) p.done(true, data); else call(this, 'error', E_PROTO); return 0 } if (this.fields[0] & 4) call(this, 'ping', N.buffer(data)); return 0 }
      case 7: { const n = N.get64(f.dv, 32); call(this, 'goaway', f.dv.getUint32(20, true), f.dv.getInt32(16, true), n ? N.buffer(N.peek(N.get64(f.dv, 24), n)) : undefined); return 0 }
      case 10: { if (!(this.fields[0] & 8)) return 0; const p = N.get64(f.dv, 16); call(this, 'altsvc', id, latin(word(p), word(p + 8)), latin(word(p + 16), word(p + 24))); return 0 }
      case 12: { const p = N.get64(f.dv, 16), n = word(p), ov = word(p + 8), l = []; for (let i = 0; i < n; i++) l.push(latin(word(ov + i * 16), word(ov + i * 16 + 8))); call(this, 'origin', l); return 0 }
    }
    return 0;
  }
  _finishClose(code, closed) {
    if (this._socket) { this._stopped = true; this._socket.readStop() }
    if (!closed) { ng.session_terminate_session(this._s, code); this._sendPending() } else if (this._socket) { this._socket._tap = undefined }
    this._destroyed = true; if (!this._writing || !this._socket) { N.safely(this, 'ondone'); if (this._socket) { this._stopped = false; if (!closed) this._socket.readStart() } }
    for (const p of this._pings.splice(0)) N.immediate(() => p.done(false)); this._statistics(); this._free();
  }
  // Nothing holds on to it until later when there is nothing to wait for.
  _free() { if (!this._s || this._writing || this._receiving || this._sending) return; const over = () => { if (!this._s || this._streams.size || this._writing || this._receiving || this._sending) return; const s = this._s; this._s = 0; ng.session_del(s); sessions.delete(this._id); const io = this._socket; if (io) deafen(io); N.gone(this) }; if (this._streams.size) N.immediate(over); else over() }
  _statistics() { const s = this._stats, end = now(); N.bind('performance'); const start = N.sinceOrigin(s.start); N.immediateIf?.('http2', () => N.perfNotify('http2', 'Http2Session', start, (end - s.start) / 1e6, { bytesWritten: s.dataSent, bytesRead: s.dataReceived, framesReceived: s.frames, framesSent: s.sent, maxConcurrentStreams: s.max, pingRTT: s.rtt, streamAverageDuration: s.average, streamCount: s.streams, type: this._type === 0 ? 'server' : 'client' })) }

  origin(text, count) { if (!count) { this._in(() => ng.submit_origin(this._s, 0, 0, 0)); return } const raw = N.lent = new Uint8Array(%%bufBytes(text, 4)), b = N.view(count * 16), at = N.addr(raw); let p = 0; for (let i = 0; i < count; i++) { const e = raw.indexOf(0, p), end = e < 0 ? raw.length : e; put64(b.dv, i * 16, at + p); put64(b.dv, i * 16 + 8, end - p); p = end + 1 } this._in(() => ng.submit_origin(this._s, 0, b, count)) }
  altsvc(id, origin, value) { const o = new Uint8Array(%%bufBytes(String(origin), 4)), v = new Uint8Array(%%bufBytes(String(value), 4)); this._in(() => ng.submit_altsvc(this._s, 0, id | 0, o, o.length, v, v.length)) }
  ping(payload, f) { const p = asked(this, N.providers.HTTP2PING, f, (ms) => { this._stats.rtt = ms * 1e6 }); if (this._pings.length === this._maxPings) { p.done(false); return false } const b = payload ? N.bytes(payload) : (() => { const x = N.view(8); x.dv.setBigUint64(0, BigInt(Math.round(now())), true); return x })(); this._in(() => ng.submit_ping(this._s, 0, b)); this._pings.push(p); return true }
  settings(f) { const p = asked(this, N.providers.HTTP2SETTINGS, f); if (this._settings.length === this._maxSettings) { p.done(false); return false } const l = grab(); for (const [k, v] of l) if (k >= COUNT && (this._localAdded.has(k) || this._localAdded.size < MAX_ADDED)) this._localAdded.set(k, v); this._in(() => ng.submit_settings(this._s, 0, entries(l), l.length)); this._settings.push(p); return true }
  consume(handle) { this._socket = handle; handle._tap = (b) => this._tapped(b); handle._onshut = () => { this._socket = null } }
  receive(b) { b = N.bytes(b); for (let at = 0; at < b.length; at += 65536) this._tapped(b.slice(at, at + 65536)) }
  destroy(code, closed) { if (this._closing) return; this._closing = true; closed = closed === true; if (this._receiving) { this._closePending = [code >>> 0, closed]; return } this._finishClose(code >>> 0, closed) }
  goaway(code, last, data) { if (this._destroyed) return; const b = ArrayBuffer.isView(data) ? N.bytes(data) : null; this._in(() => { let id = last | 0; if (id <= 0) id = ng.session_get_last_proc_stream_id(this._s); const q = ng.session_get_outbound_queue_size(this._s); if (ng.submit_goaway(this._s, 0, id, code >>> 0, b && b.length ? b : 0, b ? b.length : 0) === 0 && ng.session_get_outbound_queue_size(this._s) > q) this._goaways++ }) }
  hasPendingData() { return this._want('write') || this._want('read') }
  setGracefulClose() { this._graceful = true }
  request(h, options, parent, weight, exclusive) { return this._in(() => { const x = headers(h), id = ng.submit_request(this._s, spec(parent, weight, exclusive), x.p, x.n, options & 1 ? 0 : provider, 0); return id > 0 ? newStream(this, id, 3, options) : id }) }
  setNextStreamID(id) { return ng.session_set_next_stream_id(this._s, id | 0) >= 0 } setLocalWindowSize(n) { return ng.session_set_local_window_size(this._s, 0, 0, n | 0) }
  updateChunksSent() { return this.chunksSentSinceLastWrite = this._chunks }
  refreshState() { const s = this._s; ['effective_local_window_size', 'effective_recv_data_length', 'next_stream_id', 'local_window_size', 'last_proc_stream_id', 'remote_window_size', 'outbound_queue_size', 'hd_deflate_dynamic_table_size', 'hd_inflate_dynamic_table_size'].forEach((k, i) => { sessionState[i] = ng['session_get_' + k](s) }) }
  localSettings() { this._update('local', this._localAdded) } remoteSettings() { this._update('remote', this._remoteAdded) }
  _update(which, added) { for (let i = 0; i < COUNT; i++) settingsBuffer[i] = ng[`session_get_${which}_settings`](this._s, IDS[i]) >>> 0; let n = 0; for (const [k, v] of added) if (v !== undefined && n < MAX_ADDED) { settingsBuffer[COUNT + 2 + n * 2] = k; settingsBuffer[COUNT + 3 + n * 2] = v; n++ } settingsBuffer[COUNT + 1] = n }
}
// A ping or a round of settings on its way.
const asked = (session, provider_, f, told) => { const w = new N.AsyncWrap(provider_), start = now(); return { done(ack, payload) { const ms = (now() - start) / 1e6; told?.(ms); N.safely(w, f, ack, ms, payload ? N.buffer(payload) : undefined); N.gone(w) } } };

let making = null;
class Http2Stream extends N.StreamBase(N.AsyncWrap) {
  constructor() {
    super(N.providers.HTTP2STREAM); N.hide(this); const [session, id, cat, options] = making; making = null;
    for (const [k, v] of Object.entries({ _session: session, _id: id, _cat: cat, _heads: [], _hlen: 0, _kept: 0, _held: [], _heldSum: 0, _heldMem: 0, _paused: 0, _queue: [], _avail: 0, _shutdown: false, _flow: false, _closed: false, _gone: false, _code: 0, _trailers: !!(options & 2), _maxHead: Math.min(ng.session_get_local_settings(session._s, 6) >>> 0, 16777215), _stats: { start: now(), byte: 0, header: 0, sentByte: 0, sentBytes: 0, received: 0 } })) field(this, k, v);
    if (options & 1) this._end();
    session._stats.streams++; session._streams.set(id, this); session._stats.max = Math.max(session._stats.max, session._streams.size); session._memory += 600;
  }
  get fd() { return -1 }
  _eof() { try { this._got(UV.EOF) } catch (e) { if (%%exiting()) throw e; N.fatal(e) } }
  _done(req, status) { try { this._told(req, status) } catch (e) { if (%%exiting()) throw e; N.fatal(e) } }
  _check() { if (this._gone || !this._session?._s) throw new Error('stream is destroyed') }
  id() { return this._id }
  _end() { if (this._gone) return UV.EPIPE; const s = this._session; s._in(() => { this._shutdown = true; ng.session_resume_data(s._s, this._id) }); return 1 }
  _push(list, req) { const s = this._session; if (this._gone || this._shutdown || !s?._s) return UV.EOF; return s._in(() => { if (!list.length) list = [new Uint8Array(0)]; list.forEach((b, i) => { this._queue.push({ b, req: i === list.length - 1 ? req : null, st: this }); this._avail += b.length; s._memory += b.length }); ng.session_resume_data(s._s, this._id); return 1 }) }
  readStart() { const s = this._session; if (this._gone || !s?._s) return 0; D?.(`${namedStream(this)} reading starting`); s._in(() => { this._flow = true; ng.session_consume_stream(s._s, this._id, this._paused); this._paused = 0; s._maybeStart() }); return 0 }
  readStop() { this._flow = false; return 0 }
  consumeInbound(left) {
    const s = this._session; if (this._gone || !s?._s || !Number.isSafeInteger(left) || left < 0 || left >= this._heldSum) return; let n = this._heldSum - left, mem = n;
    while (n > 0) { if (n < this._held[0]) { this._held[0] -= n; break } n -= this._held.shift(); mem += 128 } this._heldSum = left; this._heldMem -= mem; s._memory -= mem; s._inbound -= mem; s._maybeStart();
  }
  destroy() { this._destroy() }
  _destroy() { if (this._gone) return; this._gone = true; const s = this._session; D?.(`${namedStream(this)} tearing down stream`); if (!s || !s._s) return; if (s._receiving) { N.immediate(() => this._cleanUp()); return } if (s._resets.includes(this._id)) this._flushReset(); this._cleanUp() }
  _cleanUp() {
    const s = this._session; if (!s || !s._s) return; if (s._resets.includes(this._id)) this._flushReset();
    if (s._streams.get(this._id) === this) { s._streams.delete(this._id); s._memory -= this._hlen + this._kept + this._heldMem + 600; s._inbound -= this._heldMem; this._heldMem = this._hlen = this._kept = this._heldSum = 0; this._held = []; s._maybeStart(); N.immediate(() => { for (const w of this._queue.splice(0)) { s._memory -= w.b.length; if (w.req) this._done(w.req, UV.ECANCELED) } N.gone(this); if (s._destroyed) s._free() }) }
    const x = this._stats, end = now(); s._stats.average = (end - x.start) / s._stats.streams / 1e6; const since = (t) => (t - x.start) / 1e6; N.bind('performance'); const start = N.sinceOrigin(x.start);
    N.immediateIf?.('http2', () => N.perfNotify('http2', 'Http2Stream', start, (end - x.start) / 1e6, { bytesRead: x.received, bytesWritten: x.sentBytes, id: this._id, timeToFirstByte: since(x.byte), timeToFirstByteSent: since(x.sentByte), timeToFirstHeader: since(x.header) }));
  }
  _rst(code) { const s = this._session; this._code = code >>> 0; const cancel = code === 8, later = () => { if (!s._resets.includes(this._id)) s._resets.push(this._id) }; if (s._receiving && this._avail === 0) return cancel ? later() : this._flushReset(); if (s._scope && cancel) return later(); if (s._scope && code === 7) return this._flushReset(); if (s._sendPending() !== 0) return later(); this._flushReset() }
  _flushReset() { const s = this._session; if (!s?._s) return; s._resets = s._resets.filter((i) => i !== this._id); s._in(() => ng.submit_rst_stream(s._s, 0, this._id, this._code)) }
  rstStream(code) { if (this._gone) return; this._rst(code >>> 0) }
  respond(h, options) { this._check(); const s = this._session; return s._in(() => { if (options & 2) this._trailers = true; const x = headers(h); return ng.submit_response(s._s, this._id, x.p, x.n, options & 1 || this._shutdown ? 0 : provider) }) }
  info(h) { this._check(); const s = this._session, x = headers(h); return s._in(() => ng.submit_headers(s._s, 0, this._id, 0, x.p, x.n, 0)) }
  trailers(h) { this._check(); const s = this._session, x = headers(h); return s._in(() => x.n === 0 ? ng.submit_data(s._s, 1, this._id, provider) : ng.submit_trailer(s._s, this._id, x.p, x.n)) }
  pushPromise(h, options) { this._check(); const s = this._session, x = headers(h); return s._in(() => { const id = ng.submit_push_promise(s._s, 0, this._id, x.p, x.n, 0); return id > 0 ? newStream(s, id, 3, options) : id }) }
  priority(parent, weight, exclusive, silent) { this._check(); const s = this._session, p = spec(parent, weight, exclusive); s._in(() => silent === true ? ng.session_change_stream_priority(s._s, this._id, p) : ng.submit_priority(s._s, 0, this._id, p)) }
  refreshState() { const s = this._session._s, p = s ? ng.session_find_stream(s, this._id) : 0; if (!p) { streamState.fill(0); streamState[0] = 1; return } streamState[0] = ng.stream_get_state(p); streamState[1] = ng.stream_get_weight(p); streamState[2] = ng.stream_get_sum_dependency_weight(p); streamState[3] = ng.session_get_stream_local_close(s, this._id); streamState[4] = ng.session_get_stream_remote_close(s, this._id); streamState[5] = ng.session_get_stream_local_window_size(s, this._id) }
}
N.counters(Http2Stream.prototype);
const newStream = (...a) => { making = a; return new Http2Stream() };
return {
  Http2Session, Http2Stream, nghttp2ErrorString: (n) => N.cstr(ng.strerror(n | 0)),
  refreshDefaultSettings() { DEFAULTS.forEach((v, i) => { settingsBuffer[i] = v }); settingsBuffer[COUNT] = 127; settingsBuffer[COUNT + 1] = 0 },
  packSettings() { const l = grab(), b = N.view(l.length * 6); return ng.pack_settings_payload(b, l.length * 6, entries(l), l.length) < 0 ? undefined : N.buffer(new Uint8Array(b)) },
  setCallbackFunctions(...f) { ['error', 'priority', 'settings', 'ping', 'headers', 'frame_error', 'goaway', 'altsvc', 'origin', 'trailers', 'close'].forEach((k, i) => { on[k] = f[i] }) },
};
