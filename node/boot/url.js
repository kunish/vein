// The URL Standard's parser, giving positions in the way Node's `URL` reads them.
const special = { __proto__: null, 'http:': 80, 'https:': 443, 'ws:': 80, 'wss:': 443, 'ftp:': 21, 'file:': null };
const types = { __proto__: null, 'http:': 0, 'https:': 2, 'ws:': 3, 'ftp:': 4, 'wss:': 5, 'file:': 6 };
const NONE = 0xffffffff, comp = B.urlComponents;
const set = (extra) => { const s = new Uint8Array(256); for (let i = 0; i < 256; i++) s[i] = i < 0x20 || i > 0x7e ? 1 : 0; for (const c of extra) s[c.charCodeAt(0)] = 1; return s };
const C0 = set(''), FRAGMENT = set(' "<>`'), QUERY = set(' "#<>'), SQUERY = set(' "#<>\''), PATH = set(' "#<>?`{}'), USER = set(' "#<>?^`{}/:;=@[\\]|');
const hex = '0123456789ABCDEF';
const enc = (s, t) => {
  let out = '', i = 0;
  for (; i < s.length; i++) { const c = s.charCodeAt(i); if (c > 127 || t[c]) break }
  if (i === s.length) return s;
  const b = new Uint8Array(%%bufBytes(s, 1));
  for (const c of b) out += t[c] ? '%' + hex[c >> 4] + hex[c & 15] : String.fromCharCode(c);
  return out;
};
const unpercent = (s) => {
  if (!s.includes('%')) return s;
  const b = new Uint8Array(%%bufBytes(s, 1)), o = [];
  for (let i = 0; i < b.length; i++) { if (b[i] === 37) { const v = parseInt(String.fromCharCode(b[i + 1], b[i + 2]), 16); if (/^[0-9a-f]{2}$/i.test(String.fromCharCode(b[i + 1] ?? 0, b[i + 2] ?? 0))) { o.push(v); i += 2; continue } } o.push(b[i]) }
  return %%bufText(new Uint8Array(o), 0, undefined, 1);
};
// Punycode and what of IDNA matters.
const adapt = (d, n, first) => { d = first ? Math.floor(d / 700) : d >> 1; d += Math.floor(d / n); let k = 0; for (; d > 455; k += 36) d = Math.floor(d / 35); return k + Math.floor(36 * d / (d + 38)) };
const digit = (d) => String.fromCharCode(d + (d < 26 ? 97 : 22));
const puny = (s) => {
  const cps = [...s].map((c) => c.codePointAt(0)); let out = cps.filter((c) => c < 128).map((c) => String.fromCharCode(c)).join('');
  const b = out.length; let h = b, n = 128, delta = 0, bias = 72; if (b) out += '-';
  while (h < cps.length) {
    let m = Infinity; for (const c of cps) if (c >= n && c < m) m = c;
    delta += (m - n) * (h + 1); n = m;
    for (const c of cps) { if (c < n) delta++; if (c === n) { let q = delta; for (let k = 36; ; k += 36) { const t = k <= bias ? 1 : k >= bias + 26 ? 26 : k - bias; if (q < t) break; out += digit(t + (q - t) % (36 - t)); q = Math.floor((q - t) / (36 - t)) } out += digit(q); bias = adapt(delta, h + 1, h === b); delta = 0; h++ } }
    delta++; n++;
  }
  return out;
};
const unpuny = (s) => {
  const out = [], b = s.lastIndexOf('-'); for (let i = 0; i < b; i++) out.push(s.charCodeAt(i));
  let n = 128, i = 0, bias = 72;
  for (let at = b > 0 ? b + 1 : 0; at < s.length;) {
    const old = i; for (let w = 1, k = 36; ; k += 36) { if (at >= s.length) return null; const c = s.charCodeAt(at++), d = c >= 48 && c < 58 ? c - 22 : (c | 32) >= 97 && (c | 32) < 123 ? (c | 32) - 97 : 36; if (d >= 36) return null; i += d * w; const t = k <= bias ? 1 : k >= bias + 26 ? 26 : k - bias; if (d < t) break; w *= 36 - t }
    bias = adapt(i - old, out.length + 1, old === 0); n += Math.floor(i / (out.length + 1)); i %= out.length + 1; if (n > 0x10ffff) return null; out.splice(i++, 0, n);
  }
  return String.fromCodePoint(...out);
};
// UTS #46, not transitional: a character folds as in NFKC, but for what `idna.js` lists.
let D; const data = () => D ??= (() => {
  N.need('idna'); const d = N.idnaData, target = new Map();
  const runs = (s) => { const at = [], is = []; let c = 0; for (const m of s.matchAll(/([0-9a-z]+)([A-Z])/g)) { c += parseInt(m[1], 36); at.push(c); is.push(m[2]) } return (x) => { let i = 0, j = at.length; while (j - i > 1) { const k = i + j >> 1; if (at[k] <= x) i = k; else j = k } return is[i] } };
  for (const [c, n, t] of d.unfold) for (let i = 0; i < n; i++) target.set(c + i, t === 0 ? '' : typeof t === 'string' ? t : String.fromCodePoint(t + i));
  return { target, viramas: d.viramas, bidi: runs(d.bidi), joining: runs(d.joining), valid: runs(d.valid) };
})();
const foldOne = (c) => D.valid(c.codePointAt(0)) === 'X' ? '\ud800' : D.target.get(c.codePointAt(0)) ?? c.normalize('NFKC').toLowerCase().normalize('NFKC');
const fold = (s) => { data(); let o = ''; for (const c of s) o += c < '\x80' ? c.toLowerCase() : c === '\u200c' || c === '\u200d' ? c : foldOne(c); return o.normalize('NFC') };
const isMark = /^\p{M}/u, ascii = /^[\x00-\x7f]*$/;
const joins = (l, i) => {
  if (i > 0 && D.viramas.has(l[i - 1])) return true; if (l[i] === 0x200d) return false;
  let a = i - 1, b = i + 1; while (a >= 0 && D.joining(l[a]) === 'T') a--; while (b < l.length && D.joining(l[b]) === 'T') b++;
  return a >= 0 && b < l.length && 'LD'.includes(D.joining(l[a])) && 'RD'.includes(D.joining(l[b]));
};
const badLabel = (s) => {
  if (isMark.test(s)) return true; const l = [...s].map((c) => c.codePointAt(0));
  for (let i = 0; i < l.length; i++) { const c = l[i]; if (c === 0x200c || c === 0x200d) { if (!joins(l, i)) return true } else if (c === 0xd800) return true }
  const k = l.map(D.bidi); if (!k.some((c) => c === 'R' || c === 'A')) return false;
  let e = k.length; while (e && k[e - 1] === 'M') e--; const last = k[e - 1];
  // As lenient as Node's parser: a label may begin with a number, and one that begins from the left may end in one letter from the right.
  if (k[0] !== 'L') return k.includes('L') || k.includes('E') && k.includes('A') || !'REA'.includes(last);
  return k.slice(0, e - 1).some((c) => c === 'R' || c === 'A');
};
const toASCII = (s) => {
  if (ascii.test(s) && !/xn--/i.test(s)) return s.toLowerCase();
  s = fold(s); const out = [];
  for (const l of s.split('.')) {
    if (l.startsWith('xn--')) { const u = l.length > 4 && ascii.test(l) ? unpuny(l.slice(4)) : null; if (!u || ascii.test(u) || fold(u) !== u || badLabel(u)) return null; out.push(l); continue }
    if (ascii.test(l)) { out.push(l); continue }
    if (badLabel(l)) return null;
    out.push('xn--' + puny(l));
  }
  return out.join('.');
};
const toUnicode = (s) => s.split('.').map((l) => { if (!l.startsWith('xn--')) return l; const u = unpuny(l.slice(4)); return u ? u : l }).join('.');
N.idna = { toASCII: (s) => toASCII(s) ?? '', toUnicode };

const number = (s) => { if (s === '') return NaN; let r = 10; if (/^0x/i.test(s)) { s = s.slice(2); r = 16 } else if (s.length > 1 && s[0] === '0') { s = s.slice(1); r = 8 } if (s === '') return 0; if (!(r === 10 ? /^[0-9]+$/ : r === 16 ? /^[0-9a-f]+$/i : /^[0-7]+$/).test(s)) return NaN; return parseInt(s, r) };
const v4 = (s) => {
  const p = s.split('.'); if (p[p.length - 1] === '' && p.length > 1) p.pop(); if (p.length > 4) return null;
  const n = p.map(number); if (n.some(Number.isNaN)) return null; for (let i = 0; i < n.length - 1; i++) if (n[i] > 255) return null;
  if (n[n.length - 1] >= 256 ** (5 - n.length)) return null;
  let ip = n[n.length - 1]; for (let i = 0; i < n.length - 1; i++) ip += n[i] * 256 ** (3 - i);
  return [24, 16, 8, 0].map((k) => Math.floor(ip / 2 ** k) % 256).join('.');
};
const v6 = (s) => {
  let tail = []; const m = /^(.*:)(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(s);
  if (m) { const q = m.slice(2).map((x) => /^(0|[1-9]\d{0,2})$/.test(x) ? +x : 256); if (q.some((x) => x > 255)) return null; tail = [q[0] * 256 + q[1], q[2] * 256 + q[3]]; s = m[1]; if (!s.endsWith('::')) s = s.slice(0, -1) }
  const h = s.split('::'); if (h.length > 2) return null;
  const read = (x) => { if (x === '') return []; const l = x.split(':'); return l.every((y) => /^[0-9a-f]{1,4}$/i.test(y)) ? l.map((y) => parseInt(y, 16)) : null };
  const a = read(h[0]), b = h.length === 2 ? read(h[1]) : []; if (!a || !b) return null;
  const n = a.length + b.length + tail.length; if (h.length === 2 ? n > 7 : n !== 8) return null;
  return [...a, ...Array(8 - n).fill(0), ...b, ...tail];
};
const show6 = (p) => { let at = -1, len = 1; for (let i = 0; i < 8; i++) if (!p[i]) { let j = i; while (j < 8 && !p[j]) j++; if (j - i > len) { at = i; len = j - i } i = j } let s = ''; for (let i = 0; i < 8; i++) { if (i === at) { s += i === 0 ? '::' : ':'; i += len - 1; continue } s += p[i].toString(16); if (i < 7) s += ':' } return s };
N.parse6 = v6; N.show6 = show6;
const parseHost = (s, isSpecial) => {
  if (s[0] === '[') { if (!s.endsWith(']')) return null; const p = v6(s.slice(1, -1)); return p && `[${show6(p)}]` }
  if (!isSpecial) return /[\x00\t\n\r #/:<>?@[\\\]^|]/.test(s) ? null : enc(s, C0);
  const d = toASCII(unpercent(s)); if (!d || /[\x00-\x20"#%/:<>?@[\\\]^`{|}\x7f]/.test(d.replace(/["`{}]/g, '')) ) return null;
  const last = d.split('.'); let l = last.pop(); if (l === '' && last.length) l = last.pop();
  if (/^[0-9]+$/.test(l) || /^0x[0-9a-f]*$/i.test(l)) return v4(d);
  return d;
};
const drive = (s) => /^[A-Za-z][:|]$/.test(s), normalDrive = (s) => /^[A-Za-z]:$/.test(s);
const single = (s) => s === '.' || /^%2e$/i.test(s), double = (s) => s === '..' || /^(\.%2e|%2e\.|%2e%2e)$/i.test(s);
const shorten = (u) => { if (u.scheme === 'file:' && u.path.length === 1 && normalDrive(u.path[0])) return; u.path.pop() };
const isSp = (u) => u.scheme in special;
const addPath = (u, s) => {
  const sp = isSp(u), parts = (sp ? s.replaceAll('\\', '/') : s).split('/');
  parts.forEach((p, i) => {
    const last = i === parts.length - 1;
    if (double(p)) { shorten(u); if (last) u.path.push('') } else if (single(p)) { if (last) u.path.push('') } else { if (u.scheme === 'file:' && !u.path.length && drive(p)) p = p[0] + ':'; u.path.push(enc(p, PATH)) }
  });
};
const authority = (u, s) => {
  const at = s.lastIndexOf('@');
  if (at >= 0) { const c = s.slice(0, at), k = c.indexOf(':'); u.user = enc(k < 0 ? c : c.slice(0, k), USER); u.pass = k < 0 ? '' : enc(c.slice(k + 1), USER); s = s.slice(at + 1); if (s === '') return false }
  return hostPort(u, s);
};
const hostPort = (u, s) => {
  const sp = isSp(u), m = /^((?:\[[^\]]*\]|[^:[])*?|\[.*)(?::(.*))?$/s.exec(s); let host = s, port = '';
  { let inB = false, k = -1; for (let i = 0; i < s.length; i++) { if (s[i] === '[') inB = true; else if (s[i] === ']') inB = false; else if (s[i] === ':' && !inB) { k = i; break } } if (k >= 0) { host = s.slice(0, k); port = s.slice(k + 1); if (host === '') return false } }
  if (host === '' && sp) return false;
  const h = host === '' ? '' : parseHost(host, sp); if (h === null) return false; u.host = h;
  if (port !== '') { if (!/^[0-9]+$/.test(port)) return false; const n = +port; if (n > 65535) return false; u.port = n === special[u.scheme] ? null : n } else u.port = null;
  return true;
};
const copy = (b) => ({ ...b, path: Array.isArray(b.path) ? b.path.slice() : b.path });
const parse = (s, base) => {
  s = s.replace(/^[\x00-\x20]+|[\x00-\x20]+$/g, '').replace(/[\t\n\r]/g, '');
  const u = { scheme: '', user: '', pass: '', host: null, port: null, path: [], query: null, hash: null };
  const m = /^([A-Za-z][A-Za-z0-9+.-]*):/.exec(s);
  let rest = s, h = rest.indexOf('#');
  if (h >= 0) { u.hash = enc(rest.slice(h + 1), FRAGMENT); rest = rest.slice(0, h) }
  let sp;
  const query = (r) => { const q = r.indexOf('?'); if (q < 0) return r; u.query = enc(r.slice(q + 1), isSp(u) ? SQUERY : QUERY); return r.slice(0, q) };
  if (m) {
    u.scheme = m[1].toLowerCase() + ':'; rest = rest.slice(m[0].length); sp = isSp(u);
    if (u.scheme !== 'file:') {
      if (sp) { if (base && base.scheme === u.scheme && !/^[/\\]{2}/.test(rest)) return relative(u, base, rest, query); rest = rest.replace(/^[/\\]+/, '') ; return withHost(u, rest, query) }
      if (rest.startsWith('//')) return withHost(u, rest.slice(2), query);
      if (rest.startsWith('/')) { rest = query(rest); addPath(u, rest.slice(1)); return u }
      rest = query(rest); u.path = enc(rest, C0); return u;
    }
    return file(u, base?.scheme === 'file:' ? base : null, rest, query);
  }
  if (!base) return null;
  if (typeof base.path === 'string') { if (rest !== '' || h !== 0) return null; const r = copy(base); r.hash = u.hash; return r }
  u.scheme = base.scheme;
  if (u.scheme === 'file:') return file(u, base, rest, query);
  return relative(u, base, rest, query);
};
const withHost = (u, r, query) => {
  const sp = isSp(u), e = r.search(sp ? /[/\\?]/ : /[/?]/), a = e < 0 ? r : r.slice(0, e); r = e < 0 ? '' : r.slice(e);
  if (sp && a === '') return null; if (!authority(u, a)) return null;
  r = query(r); if (r !== '') addPath(u, r.slice(1)); else if (sp) u.path = [''];
  return u;
};
const relative = (u, base, r, query) => {
  const sp = isSp(u), slash = (c) => c === '/' || sp && c === '\\';
  if (slash(r[0]) && slash(r[1])) return withHost(u, sp ? r.replace(/^[/\\]+/, '') : r.slice(2), query);
  u.user = base.user; u.pass = base.pass; u.host = base.host; u.port = base.port;
  if (slash(r[0])) { r = query(r); addPath(u, r.slice(1)); return u }
  u.path = base.path.slice();
  if (r === '') { u.query = base.query; return u }
  r = query(r); if (r !== '') { shorten(u); addPath(u, r) }
  return u;
};
const file = (u, base, r, query) => {
  u.host = ''; const slash = (c) => c === '/' || c === '\\';
  if (slash(r[0])) {
    if (slash(r[1])) {
      r = r.slice(2); const e = r.search(/[/\\?]/), a = e < 0 ? r : r.slice(0, e);
      if (drive(a)) { r = query(r); addPath(u, r); return u }
      if (a !== '') { const h = parseHost(a, true); if (h === null) return null; u.host = h === 'localhost' ? '' : h }
      r = e < 0 ? '' : r.slice(e); r = query(r); if (r === '') u.path = ['']; else addPath(u, r.slice(1)); return u;
    }
    if (base) { u.host = base.host; if (!/^[A-Za-z][:|]([/\\?]|$)/.test(r.slice(1)) && base.path.length && normalDrive(base.path[0])) u.path.push(base.path[0]) }
    r = query(r); addPath(u, r.slice(1)); return u;
  }
  if (base) {
    u.host = base.host; u.path = base.path.slice();
    if (r === '') { u.query = base.query; return u }
    const q = r; r = query(r); if (r === '') return u;
    if (!/^[A-Za-z][:|]([/\\?]|$)/.test(q)) shorten(u); else u.path = [];
    addPath(u, r); return u;
  }
  r = query(r); if (r === '') u.path = ['']; else addPath(u, r); return u;
};
const pathOf = (u) => typeof u.path === 'string' ? u.query === null && u.hash === null ? u.path.replace(/ +$/, '') : u.path : u.path.map((p) => '/' + p).join('');
const write = (u, out = comp) => {
  let s = u.scheme; const c = [s.length, 0, 0, 0, NONE, 0, NONE, NONE, types[u.scheme] ?? 1];
  if (u.host !== null) {
    s += '//'; c[1] = c[2] = s.length;
    if (u.user || u.pass) { s += u.user; c[1] = s.length; if (u.pass) s += ':' + u.pass; c[2] = s.length; s += '@' }
    s += u.host; c[3] = s.length; if (u.port !== null) { c[4] = u.port; s += ':' + u.port }
  } else { c[1] = c[2] = c[3] = s.length; if (typeof u.path !== 'string' && u.path.length > 1 && u.path[0] === '') s += '/.' }
  c[5] = s.length; s += pathOf(u);
  if (u.query !== null) { c[6] = s.length; s += '?' + u.query }
  if (u.hash !== null) { c[7] = s.length; s += '#' + u.hash }
  if (out) for (let i = 0; i < 9; i++) out[i] = c[i];
  return s;
};
const invalid = (input, base) => { const e = N.codeError(TypeError, 'ERR_INVALID_URL', 'Invalid URL'); e.input = input; if (base !== undefined) e.base = base; return N.nodeError?.(e) ?? e };
const read = (s, base) => { let b = null; if (base !== undefined) { b = parse(String(base), null); if (!b) return null } return parse(String(s), b) };
N.parseURL = read; N.writeURL = write;
const noHost = (u) => typeof u.path === 'string' || u.host === null || u.host === '';
return {
  parse(s, base, raise) {
    if (base === undefined) { const q = %%easyUrl(s, comp); if (q !== undefined) return q }
    else if (typeof s === 'string' && typeof base === 'string' && s[0] === '/' && s[1] !== '/') { const b = %%easyUrl(base, comp); if (b !== undefined) { const q = %%easyUrl(b.slice(0, comp[5]) + s, comp); if (q !== undefined) return q } }
    const u = read(s, base); if (!u) { if (raise) throw invalid(s, base); return undefined } return write(u)
  },
  canParse: (s, base) => base === undefined && %%easyUrl(s) !== undefined || read(s, base) !== null,
  domainToASCII(s) { const u = parse('ws://' + s, null); return u ? u.host : '' }, domainToUnicode(s) { const u = parse('ws://' + s, null); return u ? toUnicode(u.host) : '' },
  getOrigin(s) { const u = read(s); if (!u) throw invalid(s); if (u.scheme === 'blob:') { const i = read(pathOf(u)); return i && (i.scheme === 'http:' || i.scheme === 'https:') ? B.getOrigin(pathOf(u)) : 'null' } if (!isSp(u) || u.scheme === 'file:') return 'null'; return `${u.scheme}//${u.host}${u.port === null ? '' : ':' + u.port}` },
  format(href, hash, unicode, search, auth) { const u = parse(href, null); if (!hash) u.hash = null; if (unicode && u.host) u.host = toUnicode(u.host); if (!search) u.query = null; if (!auth) u.user = u.pass = ''; return write(u, null) },
  pathToFileURL(path, windows, host) {
    let p = path.replace(/[\0\t\n\r "#%?[\]^|~]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')); if (!windows) p = p.replace(/\\/g, '%5C');
    const u = parse('file://', null); u.path = []; addPath(u, (windows ? p.replace(/\\/g, '/') : p).replace(/^\//, ''));
    if (windows && host !== undefined) { const t = host.replace(/[\/\\?#][^]*$/, ''), h = t === '' ? '' : parseHost(t, true); if (h === null) throw invalid(path, host); u.host = h === 'localhost' ? '' : h }
    return write(u);
  },
  update(href, action, value) {
    const u = parse(href, null); value = String(value);
    const strip = value.replace(/[\t\n\r]/g, '');
    switch (action) {
      case 9: { const n = parse(value, null); if (!n) return false; return write(n) }
      case 0: { const m = /^([A-Za-z][A-Za-z0-9+.-]*)(:|$)/.exec(strip); if (!m) break; const s = m[1].toLowerCase() + ':'; if (s in special !== u.scheme in special || s === 'file:' && (u.user || u.pass || u.port !== null) || u.scheme === 'file:' && u.host === '') break; u.scheme = s; if (u.port === special[s]) u.port = null; break }
      case 1: case 2: {
        if (typeof u.path === 'string') break; const sp = isSp(u); let h = strip; const e = h.search(sp ? /[/\\?#]/ : /[/?#]/); if (e >= 0) h = h.slice(0, e);
        const t = copy(u); let inB = false, k = -1; for (let i = 0; i < h.length; i++) { if (h[i] === '[') inB = true; else if (h[i] === ']') inB = false; else if (h[i] === ':' && !inB) { k = i; break } }
        let port = ''; if (k >= 0 && u.scheme !== 'file:') { if (action === 2) break; port = h.slice(k + 1); h = h.slice(0, k); if (h === '') break }
        if (h === '' && (sp && u.scheme !== 'file:' || u.user || u.pass || u.port !== null)) break;
        const v = h === '' ? '' : parseHost(h, sp); if (v === null) break; t.host = u.scheme === 'file:' && v === 'localhost' ? '' : v;
        const d = /^[0-9]+/.exec(port)?.[0]; if (d && +d <= 65535 && u.scheme !== 'file:') t.port = +d === special[u.scheme] ? null : +d;
        return write(t);
      }
      case 3: { if (noHost(u) || u.scheme === 'file:') break; if (strip === '') { u.port = null; break } const d = /^[0-9]+/.exec(strip)?.[0]; if (d === undefined || +d > 65535) break; u.port = +d === special[u.scheme] ? null : +d; break }
      case 4: if (noHost(u) || u.scheme === 'file:') break; u.user = enc(value, USER); break;
      case 5: if (noHost(u) || u.scheme === 'file:') break; u.pass = enc(value, USER); break;
      case 6: { if (typeof u.path === 'string') break; u.path = []; const sp = isSp(u); let p = strip.replace(/\?/g, '%3F').replace(/#/g, '%23'); if (p === '' && !sp) { if (u.host === null) u.path = ['']; break } if (p[0] === '/' || sp && p[0] === '\\') p = p.slice(1); addPath(u, p); break }
      case 7: if (strip === '') { u.query = null; break } u.query = enc(strip[0] === '?' ? strip.slice(1) : strip, isSp(u) ? SQUERY : QUERY); break;
      case 8: if (strip === '') { u.hash = null; break } u.hash = enc(strip[0] === '#' ? strip.slice(1) : strip, FRAGMENT); break;
    }
    return write(u);
  },
};
