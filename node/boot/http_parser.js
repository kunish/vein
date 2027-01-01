// HTTP/1 messages, read by lines: what llhttp and `node_http_parser.cc` do between them.
const NL = new Uint8Array([10]);
const { UV } = N, H = B.HTTPParser;
const [REQUEST, RESPONSE] = [1, 2];
const L = { HEADERS: 1, CHUNKED_LENGTH: 2, KEEP_ALIVE: 4, TE: 8, VERSION: 16, AFTER_CLOSE: 32, LF_AFTER_CR: 64, CRLF_AFTER_CHUNK: 128, CR_BEFORE_LF: 256, SPACES: 512 };
const all = B.allMethods, methods = new Map(all.map((m, i) => [m, i])), rtsp = new Set(['DESCRIBE', 'ANNOUNCE', 'SETUP', 'PLAY', 'PAUSE', 'TEARDOWN', 'GET_PARAMETER', 'SET_PARAMETER', 'REDIRECT', 'RECORD', 'FLUSH']);
const prefixes = new Set(); for (const m of all) for (let i = 1; i <= m.length; i++) prefixes.add(m.slice(0, i));
class Bad { constructor(code, reason, at) { this.code = code; this.reason = reason; this.at = at } }
const badToken = /[^!#$%&'*+\-.^_`|~0-9A-Za-z]/, badValue = /[^\t\x20-\x7e\x80-\xff]/;
const inServer = /[A-Za-z0-9!$%&'()*+,\-.:;=_~[\]]/, inPath = /[\x21-\x7e]/;
// Where a target goes wrong and how that is said, going through it as llhttp does.
const badPlace = (url, connect, ended) => {
  let state = connect ? 'server' : 'start', i = 0;
  for (; i < url.length; i++) {
    const c = url[i];
    switch (state) {
      case 'start': if (c === '/' || c === '*') state = 'path'; else if (/[A-Za-z]/.test(c)) state = 'schema'; else return [i, 'Unexpected start char in url']; break;
      case 'schema': if (c === ':') state = 'slash1'; else if (!/[A-Za-z]/.test(c)) return [i, 'Unexpected char in url schema']; break;
      case 'slash1': case 'slash2': if (c !== '/') return [i, 'Unexpected char in url schema']; state = state === 'slash1' ? 'slash2' : 'server'; break;
      case 'server': case 'at':
        if (c === '/') state = 'path'; else if (c === '?') state = 'query'; else if (c === '@') { if (state === 'at') return [i + 1, 'Double @ in url']; state = 'at' } else if (inServer.test(c)) state = 'server'; else return [i, 'Unexpected char in url server']; break;
      default: if (!inPath.test(c)) return [i, `Invalid char in url ${state}`]; if (state === 'fragment start') state = 'fragment'; if (c === '?' && state === 'path') state = 'query'; else if (c === '#' && state !== 'fragment') state = 'fragment start';
    }
  }
  return ended && ['start', 'schema', 'slash1', 'slash2'].includes(state) ? [i + 1, 'Invalid characters in url'] : undefined;
};
const F = { CLOSE: 1, KEEP: 2, UPGRADE: 4, CHUNKED: 8, UP: 16, LENGTH: 32, SKIP: 64, TE: 512 };
const kOnMessageBegin = 0, kOnHeaders = 1, kOnHeadersComplete = 2, kOnBody = 3, kOnMessageComplete = 4, kOnExecute = 5, kOnTimeout = 6;
const { REQUEST: _r, ...statics } = { REQUEST, RESPONSE }; void _r; void statics;
class HTTPParser extends N.AsyncWrap {
  #type; #lenient = 0; #max; #list; #state = 'start'; #line = ''; #lineOn = false;
  #major = 0; #minor = 0; #method; #url = ''; #status = 0; #text = ''; #flags = 0; #left = 0; #upgrade = false;
  #headers = []; #flushed = false; #nread = 0; #ext = 0; #te = false; #paused = false; #first = true; #buffer = null; #from = null; #data; #inTrailer = false; #dead = null; #busy = false; #conn = '';
  start = 0; headersDone = false;
  constructor() { super(N.providers.HTTPINCOMINGMESSAGE, true); Object.defineProperty(this, 'start', { enumerable: false }); Object.defineProperty(this, 'headersDone', { enumerable: false }) }
  initialize(type, resource, max = 0, lenient = 0, list) {
    if (type !== REQUEST && type !== RESPONSE) throw new Error('bad type');
    Object.setPrototypeOf(this, HTTPParser.prototype); this.setProvider(type === REQUEST ? N.providers.HTTPINCOMINGMESSAGE : N.providers.HTTPCLIENTREQUEST); this.asyncReset(resource);
    this.#type = type; this.#max = max > 0 ? max : N.option('--max-http-header-size') || 16384; this.#lenient = lenient; this.#state = 'start'; this.#line = ''; this.#flags = 0; this.#headers = []; this.#flushed = false; this.#nread = 0; this.#paused = false; this.#dead = null; this.#upgrade = false; this.#url = ''; this.#text = ''; this.headersDone = false; this.start = 0;
    if (list) { this.#list = list; this.start = N.hr(); list._add(this); list._active.add(this) } else this.#list = undefined;
  }
  close() { this.#list?._drop(this); N.gone(this) } free() { N.gone(this); this[N.symbols.resource_symbol] = this } remove() { this.#list?._drop(this) }
  pause() { this.#paused = true } resume() { this.#paused = false }
  consume(stream) { if (stream === null || typeof stream !== 'object') N.failed('args[0]->IsObject()'); this.#from = stream; stream._tap = (b) => { if (typeof b === 'number') { const t = stream._tap; stream._tap = undefined; try { stream._got(b) } finally { if (this.#from === stream) stream._tap = t } return } stream._in += b.length; this.#buffer = b; this.#own = true; let r, threw = false; try { r = N.deep(() => this.#run(b)) } catch (e) { threw = true; if (%%exiting()) throw e; this.#own = false; this.#buffer = null; N.fatal(e); N.tick(); return } this.#own = false; if (this[kOnExecute]) N.callback(this, kOnExecute, r); this.#buffer = null } }
  unconsume() { if (this.#from) { this.#from._tap = undefined; this.#from = null } }
  getCurrentBuffer() { return N.buffer((this.#buffer ?? new Uint8Array(0)).slice()) }
  execute(b) { b = N.bytes(b); this.#buffer = b; try { return this.#run(b) } finally { this.#buffer = null } }
  finish() { if (this.#state === 'until') { this.#complete(); return undefined } if (this.#state === 'start' && !this.#line || this.#state === 'closed' || this.#state === 'upgraded') return undefined; if (this.#dead) return undefined; return this.#error(new Bad('HPE_INVALID_EOF_STATE', 'Invalid EOF state'), 0) }
  // Everything but bodies and spare headers leaves the ticks for later.
  #tell(k, ...a) { const f = this[k]; if (typeof f !== 'function') return; const id = this[N.kId], r = N.inside(id, this[N.kTrig] ?? 0, this, () => f.apply(this, a)); if (this.#own && (k === kOnBody || k === kOnHeaders) && N.depth() === 1) N.tick(); return r }
  #own = false;
  #error(b, n) { const e = new Error('Parse Error'); e.bytesParsed = b.at ?? n; e.code = b.code; e.reason = b.reason; return e }
  // What a callback feeds in while a call is under way goes on from where that call began, as in llhttp.
  #under = null; #pairs = 0;
  #run(b) {
    if (this.#dead) return this.#error(this.#dead, 0);
    const outer = this.#under;
    if (outer) {
      const kept = [this.#state, this.#line, this.#at, this.#base, this.#noCR, this.#seen, this.#at0]; [this.#state, this.#line] = outer;
      try { return this.#once(b) } finally { this.#under = outer; [this.#state, this.#line, this.#at, this.#base, this.#noCR, this.#seen, this.#at0] = kept }
    }
    return this.#once(b);
  }
  #once(b) {
    this.#under = [this.#state, this.#line];
    try { return this.#go(b) } catch (e) { if (!(e instanceof Bad)) throw e; this.#dead = e; return this.#error(e, 0) } finally { this.#under = null }
  }
  // Takes bytes to the end of a line. Undefined when it is not all there yet.
  #take(b, at, track, kind) {
    let e = %%bufFind(b, NL, at, b.length, 1); if (e < 0) e = -1;
    const end = e < 0 ? b.length : e, piece = N.text(b, at, end, 4);
    this.#line += piece; this.#base = end - this.#line.length;
    if (track) this.#count(piece.length, kind);
    if (e < 0) { this.#at = b.length; return undefined }
    this.#at = e + 1; const l = this.#line; this.#line = '';
    if (l.endsWith('\r')) return l.slice(0, -1); this.#noCR = true; return l;
  }
  #base = 0; #at = 0; #noCR = false;
  #count(n) { this.#nread += n; if (this.#nread >= this.#max) throw new Bad('HPE_HEADER_OVERFLOW', 'Header overflow', this.#at || undefined) }
  #go(b) {
    let at = 0; this.#at = 0;
    while (at < b.length) {
      this.#noCR = false;
      switch (this.#state) {
        case 'start': {
          if (!this.#line) while (at < b.length && (b[at] === 13 || b[at] === 10)) at++;
          if (at >= b.length) { this.#at = at; break }
          if (!this.#line) this.#begin();
          const l = this.#take(b, at, false); if (l === undefined) { this.#early(this.#line); this.#count(0) ; if (this.#line.length > this.#max) throw new Bad('HPE_HEADER_OVERFLOW', 'Header overflow'); break }
          this.#startLine(l); this.#state = 'header'; this.#first = true; break;
        }
        case 'header': case 'trailer': {
          const l = this.#take(b, at, false);
          if (l === undefined) { const p = this.#line; this.#sofar(p, b.length - at); break }
          if (l === '') { if (this.#noCR && !(this.#lenient & L.CR_BEFORE_LF)) throw new Bad('HPE_INVALID_HEADER_TOKEN', 'Invalid header token', this.#at - 1); if (this.#state === 'trailer') { this.#complete(); break } if (this.#ready()) { this.#at0 = this.#at; return this.#at } break }
          this.#seen = 0; this.#header(l); this.#first = false; break;
        }
        case 'body': { const n = Math.min(this.#left, b.length - at); this.#left -= n; this.#at = at + n; this.#body(b, at, n); if (!this.#left) this.#complete(); break }
        case 'until': this.#at = b.length; this.#body(b, at, b.length - at); break;
        case 'size': {
          const l = this.#take(b, at, false);
          const text = l ?? this.#line, m = /^[0-9a-fA-F]*/.exec(text)[0], rest = text.slice(m.length);
          if (!m && (text || l !== undefined) && !(l === undefined && text === '')) throw new Bad('HPE_INVALID_CHUNK_SIZE', 'Invalid character in chunk size', this.#base + m.length);
          if (m.replace(/^0+/, '').length > 16) throw new Bad('HPE_INVALID_CHUNK_SIZE', 'Chunk size overflow', this.#base);
          if (rest && rest !== '\r') { const c = rest[0]; if (c === ';') { const n = rest.length; if (n > 16384) throw new Bad('HPE_CHUNK_EXTENSIONS_OVERFLOW', 'Chunk extensions overflow', this.#at); if (/[\x00-\x08\x0a-\x0c\x0e-\x1f\x7f]|\r./.test(rest)) throw new Bad('HPE_INVALID_CHUNK_SIZE' && 'HPE_STRICT', rest.includes('\r') ? 'Expected LF after chunk extension' : 'Invalid character in chunk extensions', this.#base + text.search(/[\x00-\x08\x0a-\x1f\x7f]/) + 1) } else if (/^[ \t]+(\r?$|;)/.test(rest) && this.#lenient & L.SPACES) {} else throw new Bad(c === '\r' ? 'HPE_LF_EXPECTED' : 'HPE_INVALID_CHUNK_SIZE', c === '\r' ? 'Expected LF after chunk size' : 'Invalid character in chunk size', this.#base + m.length + (c === '\r' ? 1 : 0)) }
          if (l === undefined) break;
          if (this.#noCR && !(this.#lenient & L.CR_BEFORE_LF)) throw new Bad('HPE_CR_EXPECTED', 'Missing expected CR after chunk size', this.#at - 1);
          this.#nread = 0; this.#left = parseInt(m, 16); if (this.#left) this.#state = 'chunk'; else { this.#state = 'trailer'; this.#inTrailer = true } break;
        }
        case 'chunk': { const n = Math.min(this.#left, b.length - at); this.#left -= n; this.#at = at + n; this.#body(b, at, n); if (!this.#left) this.#state = 'chunkend'; break }
        case 'chunkend': {
          if (b[at] === 13) { this.#state = 'chunklf'; this.#at = at + 1; break }
          if (b[at] === 10 && this.#lenient & L.CR_BEFORE_LF) { this.#state = 'size'; this.#at = at + 1; break }
          if (this.#lenient & L.CRLF_AFTER_CHUNK) { this.#state = 'size'; this.#at = at; break }
          throw new Bad('HPE_STRICT', 'Expected LF after chunk data', at);
        }
        case 'chunklf': if (b[at] === 10) { this.#at = at + 1; this.#state = 'size'; break } if (this.#lenient & L.LF_AFTER_CR) { this.#at = at; this.#state = 'size'; break } throw new Bad('HPE_STRICT', 'Expected LF after chunk data', at);
        case 'closed': if (b[at] === 13 || b[at] === 10) { this.#at = at + 1; break } if (this.#lenient & L.AFTER_CLOSE) { this.#at = b.length; break } throw new Bad('HPE_CLOSED_CONNECTION', 'Data after `Connection: close`', at);
        case 'upgraded': return at;
      }
      at = this.#at; if (this.#state === 'upgraded') return at;
    }
    return b.length;
  }
  #at0 = 0; #seen = 0;
  #begin() { this.#list?._drop(this); this.#headers = []; this.#flushed = false; this.#nread = 0; this.#pairs = 0; this.headersDone = false; this.#url = ''; this.#text = ''; this.#flags = 0; this.#upgrade = false; this.#inTrailer = false; this.#left = 0; this.#seen = 0; this.#conn = ''; this.start = N.hr(); if (this.#list) { this.#list._add(this); this.#list._active.add(this) } this.#tell(kOnMessageBegin) }
  // The protocol's name, as far as it is there: how long it is.
  #protocol(v, at, method) {
    const w = v[0] === 'R' ? 'RTSP/' : v[0] === 'I' ? 'ICE/' : 'HTTP/';
    for (let k = 0; k < Math.min(w.length, v.length); k++) if (v[k] !== w[k]) throw new Bad('HPE_INVALID_CONSTANT', 'Expected HTTP/, RTSP/ or ICE/', at + k);
    if (method && v.length >= w.length) {
      if (w === 'ICE/') { if (method !== 'SOURCE') throw new Bad('HPE_INVALID_CONSTANT', 'Expected SOURCE method for ICE/x.x request', at + 3) }
      else if (w === 'HTTP/' ? rtsp.has(method) : !rtsp.has(method) && !['OPTIONS', 'GET', 'POST'].includes(method)) throw new Bad('HPE_INVALID_CONSTANT', `Invalid method for ${w}x.x request`, at + 4);
    }
    return w.length;
  }
  // What can be said against a first line that is not all there.
  #early(p) {
    const o = this.#base;
    if (this.#type === RESPONSE) { if (!p) return; const n = this.#protocol(p, o), at = n + 4; if (p.length > n + 3) this.#version(p.slice(n, n + 3), o + n); if (p[at - 1] === ' ') for (let i = at; i < Math.min(at + 3, p.length); i++) if (p[i] < '0' || p[i] > '9') throw new Bad('HPE_INVALID_STATUS', 'Invalid status code', o + i); return }
    const s = p.indexOf(' '), m = s < 0 ? p : p.slice(0, s);
    if (s < 0 ? !prefixes.has(m) : !methods.has(m)) { let i = 1; while (i <= m.length && prefixes.has(m.slice(0, i))) i++; if (methods.has(m.slice(0, i - 1)) && i <= m.length) throw new Bad('HPE_INVALID_METHOD', 'Expected space after method', o + i - 1); throw new Bad('HPE_INVALID_METHOD', 'Invalid method encountered', o + Math.min(i - 1, m.length)) }
    if (s < 0) return; const r = p.slice(s + 1).replace(/^ +/, ''), at = o + p.length - r.length; if (!r) return;
    const e = r.indexOf(' '), url = e < 0 ? r.replace(/\r$/, '') : r.slice(0, e);
    const wrong = badPlace(url, m === 'CONNECT', e >= 0); if (wrong) throw new Bad('HPE_INVALID_URL', wrong[1], at + wrong[0]);
    if (e >= 0) { const v = r.slice(e).replace(/^ +/, ''), va = o + p.length - v.length; if (v) { const n = this.#protocol(v, va, m); if (v.length > n + 2) this.#version(v.slice(n, n + 3), va + n) } }
  }
  #version(v, at) { if (!/^\d/.test(v)) throw new Bad('HPE_INVALID_VERSION', 'Invalid major version', at); if (v[1] !== '.') throw new Bad('HPE_INVALID_VERSION', 'Expected dot', at + 1); if (!/\d/.test(v[2] ?? '0')) throw new Bad('HPE_INVALID_VERSION', 'Invalid minor version', at + 2); if (!(this.#lenient & L.VERSION) && !['0.9', '1.0', '1.1', '2.0'].includes(v)) throw new Bad('HPE_INVALID_VERSION', 'Invalid HTTP version', at + 3); this.#major = +v[0]; this.#minor = +v[2] }
  #startLine(l) {
    this.#early(l); const o = this.#base;
    if (this.#noCR && !(this.#lenient & L.CR_BEFORE_LF)) throw new Bad(this.#type === REQUEST ? 'HPE_INVALID_VERSION' : 'HPE_CR_EXPECTED', this.#type === REQUEST ? 'Expected CRLF after version' : 'Missing expected CR after response line', this.#type === REQUEST ? this.#at : this.#at - 1);
    if (this.#type === RESPONSE) {
      const n = this.#protocol(l, o); if (l.length < n + 3) throw new Bad('HPE_INVALID_CONSTANT', 'Expected HTTP/, RTSP/ or ICE/', o + l.length); this.#version(l.slice(n, n + 3), o + n);
      if (l[n + 3] !== ' ') throw new Bad('HPE_INVALID_VERSION', 'Expected space after version', o + n + 3); const m = /^(\d{3})(.?)(.*)$/s.exec(l.slice(n + 4)); if (!m) throw new Bad('HPE_INVALID_STATUS', 'Invalid status code', o + n + 4); if (m[2] && m[2] !== ' ') throw new Bad('HPE_INVALID_STATUS', 'Invalid response status', o + n + 7); this.#status = +m[1]; this.#text = m[3]; this.#count(m[3].length); return;
    }
    const m = /^([^ ]+) +([^ ]*)(?: +(.*))?$/s.exec(l); if (!m) throw new Bad('HPE_INVALID_METHOD', 'Expected space after method', o + l.length);
    this.#method = methods.get(m[1]); this.#url = m[2]; this.#count(m[2].length);
    if (m[1] === 'PRI') throw new Bad('HPE_PAUSED_H2_UPGRADE', 'Pause on PRI/Upgrade', o + l.length + 10);
    if (m[3] === undefined) { if (!m[2]) throw new Bad('HPE_INVALID_URL', 'Unexpected start char in url', o + l.length); this.#major = 0; this.#minor = 9; return }
    const at = o + l.length - m[3].length, n = this.#protocol(m[3], at, m[1]), v = /^(\d\.\d)(.?)/s.exec(m[3].slice(n)); if (!v) throw new Bad('HPE_INVALID_VERSION', 'Invalid major version', at); this.#version(v[1], o); if (v[2]) throw new Bad('HPE_INVALID_VERSION', 'Expected CRLF after version', at + n + 3);
  }
  #sofar(p, fresh) { const k = p.indexOf(':'); if (this.#nread + p.length - this.#seen >= this.#max) throw new Bad('HPE_HEADER_OVERFLOW', 'Header overflow', this.#at); if (p[0] !== ' ' && p[0] !== '\t' && p !== '\r') { const i = (k < 0 ? p : p.slice(0, k)).search(badToken); if (i >= 0) throw new Bad('HPE_INVALID_HEADER_TOKEN', 'Invalid header token', this.#base + i) } }
  #header(l) {
    const o = this.#base;
    if (l[0] === ' ' || l[0] === '\t') {
      if (this.#first) throw new Bad('HPE_UNEXPECTED_SPACE', 'Unexpected space after start line', o);
      if (!(this.#lenient & L.HEADERS)) throw new Bad('HPE_INVALID_HEADER_TOKEN', 'Unexpected whitespace after header value', o);
      this.#count(l.length); this.#headers[this.#headers.length - 1] += l; return;
    }
    const k = l.indexOf(':'), name = k < 0 ? l : l.slice(0, k), i = name.search(badToken);
    if (i >= 0 || k <= 0) throw new Bad('HPE_INVALID_HEADER_TOKEN', 'Invalid header token', o + (i >= 0 ? i : k < 0 ? l.length : 0));
    const v = l.slice(k + 1).replace(/^[ \t]+/, ''), va = o + l.length - v.length;
    const cr = v.indexOf('\r'); if (cr >= 0 && !(this.#lenient & L.LF_AFTER_CR)) throw new Bad('HPE_LF_EXPECTED', 'Missing expected LF after header value', va + cr + 1);
    const j = v.search(badValue); if (j >= 0 && !(this.#lenient & L.HEADERS && v[j] !== '\0')) throw new Bad('HPE_INVALID_HEADER_TOKEN', 'Invalid header value char', va + j);
    if (this.#noCR && !(this.#lenient & (L.CR_BEFORE_LF | L.HEADERS))) throw new Bad('HPE_CR_EXPECTED', 'Missing expected CR after header value', this.#at - 1);
    this.#count(name.length + v.length);
    if (this.#type === REQUEST) { this.#pairs += 2; const most = this.maxHeaderPairs; if (typeof most === 'number' && most > 0 && this.#pairs > most) throw new Bad('HPE_HEADER_OVERFLOW', 'Header overflow', this.#at) }
    if (this.#headers.length === 64) this.#flush(); this.#headers.push(name, v.replace(/[ \t]+$/, ''));
    if (this.#inTrailer) return;
    switch (name.length) {
      case 7: if (name.toLowerCase() === 'upgrade') this.#flags |= F.UP; break;
      case 10: if (name.toLowerCase() === 'connection') for (const t of v.toLowerCase().split(',')) { const w = t.trim(); if (w === 'close') this.#flags |= F.CLOSE; else if (w === 'keep-alive') this.#flags |= F.KEEP; else if (w === 'upgrade') this.#flags |= F.UPGRADE } break;
      case 14: if (name.toLowerCase() === 'content-length') { if (this.#flags & F.TE && !(this.#lenient & L.CHUNKED_LENGTH)) throw new Bad('HPE_INVALID_CONTENT_LENGTH', "Content-Length can't be present with Transfer-Encoding", va); if (this.#flags & F.LENGTH) throw new Bad('HPE_UNEXPECTED_CONTENT_LENGTH', 'Content-Length already present', va); const t = v.replace(/[ \t]+$/, ''); if (!/^\d+$/.test(t)) throw new Bad('HPE_INVALID_CONTENT_LENGTH', 'Invalid character in Content-Length', va + Math.max(0, t.search(/\D/))); if (BigInt(t) > 0xffffffffffffffffn) throw new Bad('HPE_INVALID_CONTENT_LENGTH', 'Content-Length overflow', va); this.#left = +t; this.#flags |= F.LENGTH } break;
      case 17: if (name.toLowerCase() === 'transfer-encoding') { if (this.#flags & F.LENGTH && !(this.#lenient & L.CHUNKED_LENGTH)) throw new Bad('HPE_INVALID_TRANSFER_ENCODING', "Transfer-Encoding can't be present with Content-Length", va); this.#flags |= F.TE; if (this.#flags & F.CHUNKED && this.#type === REQUEST && !(this.#lenient & L.TE)) throw new Bad('HPE_INVALID_TRANSFER_ENCODING', 'Invalid `Transfer-Encoding` header value', va); if (v.toLowerCase().split(',').at(-1).trim() === 'chunked') this.#flags |= F.CHUNKED; else this.#flags &= ~F.CHUNKED } break;
      case 16: if (name.toLowerCase() === 'proxy-connection') for (const t of v.toLowerCase().split(',')) { const w = t.trim(); if (w === 'close') this.#flags |= F.CLOSE; else if (w === 'keep-alive') this.#flags |= F.KEEP } break;
    }
  }
  #flush() { const h = this.#headers; this.#headers = []; this.#flushed = true; const url = this.#url; this.#url = ''; this.#tell(kOnHeaders, h, url) }
  #needsEOF() { if (this.#type === REQUEST) return false; const s = this.#status; if (s < 200 || s === 204 || s === 304 || this.#flags & F.SKIP) return false; if (this.#flags & F.TE && !(this.#flags & F.CHUNKED)) return true; return !(this.#flags & (F.CHUNKED | F.LENGTH)) }
  #keep() { if (this.#major > 0 && this.#minor > 0) { if (this.#flags & F.CLOSE) return false } else if (!(this.#flags & F.KEEP)) return false; return !this.#needsEOF() }
  // The headers are over. True when what follows is another protocol.
  #ready() {
    const type = this.#type, f = this.#flags; this.headersDone = true; this.#nread = 0;
    if (f & F.UP && f & F.UPGRADE) this.#upgrade = type === REQUEST || this.#status === 101; else this.#upgrade = type === REQUEST && all[this.#method] === 'CONNECT';
    let headers, url; if (this.#flushed) this.#flush(); else { headers = this.#headers; url = type === REQUEST ? this.#url : undefined; this.#headers = []; }
    this.#state = 'busy';
    const r = this.#tell(kOnHeadersComplete, this.#major, this.#minor, headers, type === REQUEST ? this.#method : undefined, url, type === RESPONSE ? this.#status : undefined, type === RESPONSE ? this.#text : undefined, this.#upgrade, this.#keep()) ?? 0;
    if (this.#state !== 'busy') return false;
    if (r === 1 || r === 2) this.#flags |= F.SKIP; if (r === 2) this.#upgrade = true;
    const has = this.#flags & F.CHUNKED || this.#left > 0;
    if (this.#upgrade && (all[this.#method] === 'CONNECT' && type === REQUEST || this.#flags & F.SKIP || !has)) { this.#complete(true); this.#state = 'upgraded'; return true }
    const s = this.#status; if (this.#flags & F.SKIP || type === RESPONSE && (s < 200 || s === 204 || s === 304)) { this.#complete(); return false }
    if (this.#flags & F.CHUNKED) { this.#state = 'size'; return false }
    if (this.#flags & F.TE) { if (type === REQUEST && !(this.#lenient & (L.CHUNKED_LENGTH | L.TE))) throw new Bad('HPE_INVALID_TRANSFER_ENCODING', 'Request has invalid `Transfer-Encoding`', this.#at); this.#state = 'until'; return false }
    if (!(this.#flags & F.LENGTH)) { if (this.#needsEOF()) this.#state = 'until'; else this.#complete() } else if (!this.#left) this.#complete(); else this.#state = 'body';
    return false;
  }
  #body(b, at, n) { if (n) this.#tell(kOnBody, N.buffer(b.slice(at, at + n))) }
  #complete(up) {
    this.#list?._drop(this); this.start = 0; this.#list?._add(this);
    if (this.#headers.length) this.#flush();
    const keep = this.#keep(); this.#state = up || this.#upgrade ? 'upgraded' : keep || this.#lenient & L.KEEP_ALIVE ? 'start' : 'closed'; if (this.#state === 'closed' && this.#type === RESPONSE && this.#status < 200 && this.#status !== 101) this.#state = 'start';
    this.#tell(kOnMessageComplete);
  }
  setProvider(p) { N.setProvider(this, p) }
}
for (const m of ['setProvider']) Object.defineProperty(HTTPParser.prototype, m, { enumerable: false });
Object.assign(HTTPParser, { REQUEST, RESPONSE, kOnMessageBegin, kOnHeaders, kOnHeadersComplete, kOnBody, kOnMessageComplete, kOnExecute, kOnTimeout, HPE_PAUSED: H.HPE_PAUSED, kLenientNone: 0, kLenientHeaders: 1, kLenientChunkedLength: 2, kLenientKeepAlive: 4, kLenientTransferEncoding: 8, kLenientVersion: 16, kLenientDataAfterClose: 32, kLenientOptionalLFAfterCR: 64, kLenientOptionalCRLFAfterChunk: 128, kLenientOptionalCRBeforeLF: 256, kLenientSpacesAfterChunkSize: 512, kLenientAll: 1023 });
class ConnectionsList {
  _all = new Set(); _active = new Set();
  constructor() { N.hide(this) }
  _add(p) { this._all.add(p) } _drop(p) { this._all.delete(p); this._active.delete(p) }
  all() { return [...this._all].sort((a, b) => a.start - b.start) } idle() { return this.all().filter((p) => p.start === 0) } active() { return [...this._active] }
  expired(headers, request) { const now = N.hr(), out = []; if (!headers && !request) return out; const h = headers > 0 ? now - headers * 1e6 : 0, r = request > 0 ? now - request * 1e6 : 0; for (const p of [...this._active]) if (!p.headersDone && h > 0 && p.start < h || r > 0 && p.start < r) { out.push(p); this._active.delete(p) } return out }
}
return { HTTPParser, ConnectionsList };
