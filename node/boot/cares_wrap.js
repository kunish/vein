// Names and addresses: the system's own lookup, and a DNS client.
const { C, sys, UV } = N;
const { TCP, UDP } = (N.need('net'), N);
const at = (b, o) => Number(b.dv.getBigUint64(o, true));
// The system's lookup may take its time: it is done by libuv's threads, a few at a time.
const LIBUV = 'libuv.so.1', dnsTrace = 'node,node.dns,node.dns.native';
const waiting = new Map(); let back = 0; N.onRevive(() => { back = 0 });
const onThread = (req, name, done, ...args) => {
  const loop = N.uvLoop(), at = C('calloc')(1, N.C('uv_req_size', LIBUV)(name === 'uv_getaddrinfo' ? 8 : 9));
  back ||= N.cb((at, status, x, y) => { const [req, done] = waiting.get(at); waiting.delete(at); C('free')(at); N.requests.delete(req); try { done(status | 0, x, y) } finally { N.gone(req) } return 0 });
  const r = N.C(name, LIBUV)(loop, at, back, ...args) | 0; if (r) { C('free')(at); return r } waiting.set(at, [req, done]); N.arm(req); N.requests.add(req); return 0;
};
const addresses = (head) => {
  const out = [];
  for (let a = head; a;) { const e = N.view(48); C('memcpy')(e, a, 48); const sa = at(e, 24); if (sa) out.push(N.readAddr(N.peek(sa, 28), 28).address); a = at(e, 40) }
  N.C('uv_freeaddrinfo', LIBUV)(head); return out;
};
const traceIt = (ph, name, req, args) => { if (N.traceOn('node.dns.native')) N.trace(ph, dnsTrace, name, req.getAsyncId?.() > 0 ? req.getAsyncId() : 1, args) };
const TRACED = { queryA: 'resolve4', queryAaaa: 'resolve6' };
const later = (req, f) => { N.arm(req); N.requests.add(req); N.work(() => { N.requests.delete(req); f(); N.gone(req) }) };

// DNS messages.
const T = { A: 1, NS: 2, CNAME: 5, SOA: 6, PTR: 12, MX: 15, TXT: 16, AAAA: 28, SRV: 33, NAPTR: 35, TLSA: 52, ANY: 255, CAA: 257 };
const encodeName = (n) => { const b = []; n = n.replace(/\.$/, ''); if (n) for (const l of n.split('.')) { const x = N.bytes(l); if (!x.length || x.length > 63) return null; b.push(x.length, ...x) } b.push(0); return b.length > 256 ? null : b };
class Reader {
  constructor(b) { this.b = b; this.at = 0 }
  u8() { if (this.at >= this.b.length) throw 'EBADRESP'; return this.b[this.at++] } u16() { return this.u8() << 8 | this.u8() } u32() { return (this.u16() * 65536) + this.u16() }
  name() { let s = [], back = -1, hops = 0; for (;;) { const n = this.u8(); if (n === 0) break; if ((n & 0xc0) === 0xc0) { const to = (n & 63) << 8 | this.u8(); if (back < 0) back = this.at; this.at = to; if (++hops > 50) throw 'EBADRESP'; continue } if (n > 63) throw 'EBADRESP'; if (this.at + n > this.b.length) throw 'EBADRESP'; s.push(N.text(this.b, this.at, this.at + n, 4)); this.at += n } if (back >= 0) this.at = back; return s.join('.') }
  text() { const n = this.u8(); if (this.at + n > this.b.length) throw 'EBADRESP'; const s = N.text(this.b, this.at, this.at + n, 1); this.at += n; return s }
}
const record = (r, type, end) => {
  switch (type) {
    case T.A: { const a = N.showIP(r.b, r.at, false); return a } case T.AAAA: return N.showIP(r.b, r.at, true);
    case T.NS: case T.CNAME: case T.PTR: return r.name();
    case T.MX: { const priority = r.u16(); return { exchange: r.name(), priority } }
    case T.TXT: { const l = []; while (r.at < end) l.push(r.text()); return l }
    case T.SOA: { const nsname = r.name(), hostmaster = r.name(); return { nsname, hostmaster, serial: r.u32(), refresh: r.u32(), retry: r.u32(), expire: r.u32(), minttl: r.u32() } }
    case T.SRV: { const priority = r.u16(), weight = r.u16(), port = r.u16(); return { name: r.name(), port, priority, weight } }
    case T.NAPTR: { const order = r.u16(), preference = r.u16(), flags = r.text(), service = r.text(), regexp = r.text(); return { flags, service, regexp, replacement: r.name(), order, preference } }
    case T.CAA: { const critical = r.u8() , tag = r.text(); return { critical, [tag]: N.text(r.b, r.at, end) } }
    case T.TLSA: { const certUsage = r.u8(), selector = r.u8(), match = r.u8(); return { certUsage, selector, match, data: r.b.slice(r.at, end).buffer } }
  }
};
const rcodes = { 1: 'EFORMERR', 2: 'ESERVFAIL', 3: 'ENOTFOUND', 4: 'ENOTIMP', 5: 'EREFUSED' };
const parse = (b, want) => {
  const r = new Reader(b); r.u16(); const flags = r.u16(), qd = r.u16(), an = r.u16(); r.u16(); r.u16();
  if (flags & 15) throw rcodes[flags & 15] ?? 'EFORMERR';
  for (let i = 0; i < qd; i++) { r.name(); r.at += 4 }
  const list = [], ttls = []; let cname = false;
  for (let i = 0; i < an; i++) {
    r.name(); const type = r.u16(); r.u16(); const ttl = r.u32(), len = r.u16(), end = r.at + len; if (end > b.length) throw 'EBADRESP';
    if (type === want || want === T.ANY) { const v = record(r, type, end); if (v !== undefined) { if (want === T.ANY) list.push(any(type, v, ttl)); else { list.push(v); ttls.push(ttl) } } } else if (type === T.CNAME) cname = true;
    r.at = end;
  }
  if (!list.length) throw 'ENODATA'; return [list, ttls];
};
const any = (type, v, ttl) => { switch (type) { case T.A: return { type: 'A', address: v, ttl }; case T.AAAA: return { type: 'AAAA', address: v, ttl }; case T.CNAME: return { value: v, type: 'CNAME' }; case T.NS: return { value: v, type: 'NS' }; case T.PTR: return { value: v, type: 'PTR' }; case T.TXT: return { entries: v, type: 'TXT' }; case T.SOA: return { type: 'SOA', ...v }; case T.MX: return { ...v, type: 'MX' }; case T.SRV: return { ...v, type: 'SRV' }; case T.NAPTR: return { ...v, type: 'NAPTR' }; case T.CAA: return { type: 'CAA', ...v }; case T.TLSA: return { type: 'TLSA', ...v } } };
const defaults = () => { let l = []; try { for (const m of %%readFile('/etc/resolv.conf', true).matchAll(/^\s*nameserver\s+(\S+)/gm)) l.push([m[1], 53]) } catch {} return l.length ? l : [['127.0.0.1', 53]] };
class ChannelWrap extends N.AsyncWrap {
  #servers; #open = new Set(); #timeout; #tries; #local; #max;
  constructor(timeout, tries, max) { super(N.providers.DNSCHANNEL); this.#timeout = timeout > 0 ? timeout : 2000; this.#max = max > 0 ? max : 0; this.#tries = tries > 0 ? tries : 3 }
  getServers() { return (this.#servers ??= defaults()).map((s) => s.slice()) }
  setServers(l) { if (this.#open.size) return -1000; this.#servers = l.map(([f, ip, port]) => [ip, port || 53]); return 0 }
  setLocalAddress(a, b) { const f4 = N.ip4(a), f6 = !f4 && N.ip6(a); if (!f4 && !f6) throw N.codeError(Error, 'ERR_INVALID_ARG_VALUE', 'Invalid IP address.'); this.#local = { [f4 ? 4 : 6]: a }; if (b !== undefined) { const g4 = N.ip4(b), g6 = !g4 && N.ip6(b); if (!g4 && !g6) throw N.codeError(Error, 'ERR_INVALID_ARG_VALUE', 'Invalid IP address.'); if (!!f4 === !!g4) throw N.codeError(Error, 'ERR_INVALID_ARG_VALUE', f4 ? 'Cannot specify two IPv4 addresses.' : 'Cannot specify two IPv6 addresses.'); this.#local[g4 ? 4 : 6] = b } }
  cancel() { for (const q of [...this.#open]) q.end('ECANCELLED') }
  _ask(req, name, type, done, traced = TRACED[req.bindingName] ?? (req.bindingName ?? 'query').replace(/^query/, 'resolve')) {
    const servers = this.#servers ??= defaults(), q = encodeName(N.idna.toASCII(name)); N.arm(req); N.requests.add(req);
    const me = { end: (err, v, ttls) => { if (!this.#open.delete(me)) return; me.stop?.(); N.requests.delete(req); traceIt('e', traced, req, err ? { error: err } : {}); done(err, v, ttls); N.gone(req) } }; this.#open.add(me); traceIt('b', traced, req, traced === 'reverse' ? { name: req.hostname ?? name, family: name.endsWith('ip6.arpa') ? 'ipv6' : 'ipv4' } : { name });
    if (!q) { N.later(() => me.end('EBADNAME')); return 0 } if (/(^|\.)onion\.?$/i.test(name)) { N.later(() => me.end('ENOTFOUND')); return 0 }
    const id = Math.floor(Math.random() * 65536), msg = new Uint8Array([id >> 8, id & 255, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, ...q, type >> 8, type & 255, 0, 1]); let n = 0;
    let last = 'ECONNREFUSED';
    const next = () => {
      me.stop?.(); if (n >= servers.length * this.#tries) return me.end(last); const [ip, port] = servers[n % servers.length], round = Math.floor(n / servers.length); n++;
      const six = ip.includes(':'), u = new UDP(); u.unref(); const send = {}; N.updateNow();
      const wait = this.#timeout * 2 ** round, t = N.timer(this.#max ? Math.min(wait, this.#max) : wait, () => { last = 'ETIMEOUT'; next() });
      me.stop = () => { N.stopTimer(t); u.close(); me.tcp?.(); me.stop = me.tcp = null };
      u.onmessage = (k, h, b) => { if (k < 0) { last = 'ECONNREFUSED'; return next() } if (b.length < 12 || (b[0] << 8 | b[1]) !== id) return; if (b[2] & 2) return overTCP(); answer(b) };
      const answer = (b) => { let r; try { r = parse(b, type) } catch (e) { if (typeof e !== 'string') throw e; if (e === 'ESERVFAIL' || e === 'EREFUSED' || e === 'ENOTIMP') { last = e; return next() } return me.end(e) } me.end(null, r[0], r[1]) };
      const overTCP = () => { const c = new TCP(0), parts = []; me.tcp = () => c.close(); const creq = { oncomplete(st) { if (st < 0) { last = 'ECONNREFUSED'; return next() } const f = new Uint8Array(msg.length + 2); f[0] = msg.length >> 8; f[1] = msg.length & 255; f.set(msg, 2); c._got = (b) => { if (typeof b === 'number') return next(); parts.push(...b); const len = parts[0] << 8 | parts[1]; if (parts.length >= len + 2) answer(new Uint8Array(parts.slice(2, len + 2))) }; c.writeBuffer({}, f); c.readStart() } }; const r = six ? c.connect6(creq, ip, port) : c.connect(creq, ip, port); if (r < 0) next() };
      const lo = this.#local?.[six ? 6 : 4]; if (lo) six ? u.bind6(lo, 0, 0) : u.bind(lo, 0, 0);
      const r = six ? u.connect6(ip, port) : u.connect(ip, port); if (r < 0) { last = 'ECONNREFUSED'; N.later(next); return }
      if (u.send(send, [msg], 1, false) < 0) { last = 'ECONNREFUSED'; N.later(next); return } u.recvStart();
    };
    next(); return 0;
  }
  #query(req, name, type) { return this._ask(req, String(name), type, (e, v, ttls) => { if (e) N.callback(req, 'oncomplete', e); else N.callback(req, 'oncomplete', 0, type === T.SOA ? v[0] : v, type === T.A || type === T.AAAA ? ttls : undefined) }) }
  static { for (const k in T) { const n = `query${k[0]}${k.slice(1).toLowerCase()}`, t = T[k]; ChannelWrap.prototype[n] = { [n](req, name) { return this.#query(req, name, t) } }[n]; Object.defineProperty(ChannelWrap.prototype, n, { enumerable: false }) } }
  getHostByAddr(req, ip) {
    const a = N.ip4(ip), b = a ? null : N.ip6(ip); if (!a && !b) return UV.EINVAL;
    const hosts = []; try { const mine = a ? a.join('.') : N.showIP(b, 0, true); for (const l of %%readFile('/etc/hosts', true).split('\n')) { const w = l.replace(/#.*/, '').trim().split(/\s+/); if (w[0] === mine || w[0] === ip) hosts.push(...w.slice(1, 2)) } } catch {}
    if (hosts.length) { later(req, () => N.callback(req, 'oncomplete', 0, hosts)); return 0 }
    const name = a ? `${[...a].reverse().join('.')}.in-addr.arpa` : [...b].reverse().map((x) => `${(x & 15).toString(16)}.${(x >> 4).toString(16)}`).join('.') + '.ip6.arpa';
    return this._ask(req, name, T.PTR, (e, v) => e ? N.callback(req, 'oncomplete', e) : N.callback(req, 'oncomplete', 0, v), 'reverse');
  }
}
const messages = { 0: 'Successful completion', 1: 'DNS server returned answer with no data', 2: 'DNS server claims query was misformatted', 3: 'DNS server returned general failure', 4: 'Domain name not found', 5: 'DNS server does not implement requested operation', 6: 'DNS server refused query', 7: 'Misformatted DNS query', 8: 'Misformatted domain name', 9: 'Unsupported address family', 10: 'Misformatted DNS reply', 11: 'Could not contact DNS servers', 12: 'Timeout while contacting DNS servers', 13: 'End of file', 14: 'Error reading file', 15: 'Out of memory', 16: 'Channel is being destroyed', 17: 'Misformatted string', 18: 'Illegal flags specified', 19: 'Given hostname is not numeric', 20: 'Illegal hints flags specified', 21: 'c-ares library initialization not yet performed', 22: 'Error loading iphlpapi.dll', 23: 'Could not find GetNetworkParams function', 24: 'DNS query cancelled' };
const canon = (ip) => { const a = N.ip4(ip); if (a) return a.join('.'); const b = ip.includes('%') ? null : N.ip6(ip); return b ? N.showIP(new Uint8Array(b), 0, true) : undefined };
return {
  ChannelWrap, GetAddrInfoReqWrap: N.request('GetAddrInfoReqWrap', N.providers.GETADDRINFOREQWRAP), GetNameInfoReqWrap: N.request('GetNameInfoReqWrap', N.providers.GETNAMEINFOREQWRAP), QueryReqWrap: N.request('QueryReqWrap', N.providers.QUERYWRAP),
  getaddrinfo(req, host, family, flags, order) {
    host = String(host); if (N.ip4(host) === null && !host.includes(':')) host = N.idna.toASCII(host);
    const h = N.view(48); h.dv.setInt32(0, flags, true); h.dv.setInt32(4, family === 4 ? 2 : family === 6 ? 10 : 0, true); h.dv.setInt32(8, 1, true);
    traceIt('b', 'lookup', req, { hostname: host, family: family ? 'ipv' + family : 'unspec' });
    return onThread(req, 'uv_getaddrinfo', (status, head) => {
      let out = null; if (!status) { out = addresses(head); const six = (x) => x.includes(':'); if (order === 1) out = [...out.filter((x) => !six(x)), ...out.filter(six)]; else if (order === 2) out = [...out.filter(six), ...out.filter((x) => !six(x))]; if (!out.length) status = UV.EAI_NODATA }
      traceIt('e', 'lookup', req, { count: out?.length ?? 0, order }); if (status) N.callback(req, 'oncomplete', status); else N.callback(req, 'oncomplete', 0, out);
    }, host, null, h);
  },
  getnameinfo(req, ip, port) {
    traceIt('b', 'lookupService', req, { ip, port });
    return onThread(req, 'uv_getnameinfo', (status, h, s) => { const host = status ? null : N.cstr(h), service = status ? null : N.cstr(s); traceIt('e', 'lookupService', req, { hostname: host ?? '', service: service ?? '' }); if (status) N.callback(req, 'oncomplete', status); else N.callback(req, 'oncomplete', 0, host, service) }, N.sockaddr(ip.includes(':') ? 6 : 4, ip, port), 8);
  },
  canonicalizeIP: canon, strerror: (c) => c === -1000 ? 'There are pending queries.' : messages[c] ?? 'unknown', convertIpv6StringToBuffer(ip) { const b = N.ip6(ip); return b ? N.buffer(new Uint8Array(b)) : undefined },
};
