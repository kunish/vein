// Text encodings and widths through ICU.
const uc = (n) => N.C(n + '_78', 'libicu.so.78'), status = N.view(4), st = () => status.dv.getInt32(0, true), reset = () => { status.fill(0); return status };
const open = (name) => { const c = uc('ucnv_open')(name, reset()); return st() > 0 ? 0 : c };
const dead = new FinalizationRegistry((c) => uc('ucnv_close')(c));
const slot = (v) => { const b = N.view(8); b.dv.setBigUint64(0, BigInt(v), true); return b }, got = (b) => Number(b.dv.getBigUint64(0, true));
class Converter { constructor(c, flags) { Object.defineProperty(this, '_', { value: { c, flags, bom: false, unicode: [4, 5, 6].includes(uc('ucnv_getType')(c)), min: uc('ucnv_getMinCharSize')(c) & 0xff } }); dead.register(this, c) } }
const names = { ascii: 'us-ascii', latin1: 'iso8859-1', binary: 'iso8859-1', ucs2: 'utf16le', 'ucs-2': 'utf16le', utf16le: 'utf16le', 'utf-16le': 'utf16le', utf8: 'utf-8', 'utf-8': 'utf-8' };
const prop = (c, p) => uc('u_getIntPropertyValue')(c, p), has = (c, p) => (uc('u_hasBinaryProperty')(c, p) & 0xff) !== 0;
const widths = new Map();
const width = (c, wide) => {
  if (c >= 0x20 && c < 0x7f) return 1; const key = wide ? -c : c; let w = widths.get(key); if (w !== undefined) return w; const e = prop(c, 0x1004);
  if (e === 3 || e === 5) w = 2; else if (e === 1 && wide) w = 2; else if ((e === 0 || e === 1) && has(c, 58)) w = 2; else w = c !== 0xad && ((1 << (uc('u_charType')(c) & 0xff) & (1 << 15 | 1 << 16 | 1 << 7 | 1 << 6)) || has(c, 59)) ? 0 : 1; widths.set(key, w); return w;
};
return {
  icuErrName: (n) => N.cstr(uc('u_errorName')(n)),
  transcode(b, from, to) {
    b = N.bytes(b); const f = names[String(from).toLowerCase()], t = names[String(to).toLowerCase()]; if (!f || !t) return 1;
    if (t === 'utf16le' && f !== 'utf16le') { if (f === 'utf-8') { try { %%bufText(b, 0, b.length, 1) } catch {} } const s = N.text(b, 0, b.length, f === 'utf-8' ? 1 : 4); return s.length ? N.buffer(new Uint8Array(%%bufBytes(s, 3))) : f === 'utf-8' ? 10 : N.buffer(new Uint8Array(0)) }
    if (f === 'utf16le' && t === 'utf-8') { const s = N.text(b, 0, b.length & ~1, 3); if (!s.length || !s.isWellFormed()) return 10; return N.buffer(new Uint8Array(%%bufBytes(s, 1))) }
    const text = f === 'us-ascii' ? N.text(b, 0, b.length, 4).replace(/[\x80-\xff]/g, '\ufffd') : N.text(b, 0, b.length, { 'utf-8': 1, 'iso8859-1': 4, utf16le: 3 }[f]);
    if (t === 'utf-8') return N.buffer(new Uint8Array(%%bufBytes(text, 1))); if (t === 'utf16le') return N.buffer(new Uint8Array(%%bufBytes(text, 3)));
    return N.buffer(new Uint8Array(%%bufBytes(text.replace(t === 'us-ascii' ? /[^\x00-\x7f]/gu : /[^\x00-\xff]/gu, '?'), 4)));
  },
  hasConverter(name) { const c = open(name); if (c) uc('ucnv_close')(c); return c !== 0 },
  getConverter(name, flags) { const c = open(name); if (!c) return undefined; if (flags & 2) uc('ucnv_setToUCallBack')(c, N.sym('UCNV_TO_U_CALLBACK_STOP_78', 'libicu.so.78'), 0, 0, 0, reset()); const x = new Converter(c, flags); uc('ucnv_setSubstChars')(c, '?'.repeat(x._.min), x._.min, reset()); return x },
  decode(x, input, flags, name) {
    if (!(ArrayBuffer.isView(input) || /ArrayBuffer$/.test(%%kind(input) ?? '') || input instanceof ArrayBuffer || input instanceof SharedArrayBuffer)) throw N.codeError(TypeError, 'ERR_INVALID_ARG_TYPE', 'The "input" argument must be an instance of SharedArrayBuffer, ArrayBuffer or ArrayBufferView.');
    const s = x._, b = N.bytes(input), flush = flags & 1, pending = uc('ucnv_toUCountPending')(s.c, reset()), limit = 2 * s.min * (flush ? Math.max(b.length, pending) : b.length), o = new Uint8Array(limit * 2 + 2), from = N.lent = b.length ? b : new Uint8Array(1), tp = slot(N.addr(o)), sp = slot(N.addr(from));
    uc('ucnv_toUnicode')(s.c, tp, N.addr(o) + limit * 2, sp, N.addr(from) + b.length, 0, flush ? 1 : 0, reset()); const n = got(tp) - N.addr(o), ok = st() <= 0; let at = 0; N.lent = null;
    if (ok && n > 0 && s.unicode && !(s.flags & 4) && !s.bom) { if (o[0] === 0xff && o[1] === 0xfe) at = 2; s.bom = true } if (flush) { s.bom = false; uc('ucnv_reset')(s.c) }
    if (!ok) throw N.codeError(TypeError, 'ERR_ENCODING_INVALID_ENCODED_DATA', `The encoded data was not valid for encoding ${name}`); return N.text(o, at, n, 3);
  },
  getStringWidth(s, wide, expand) { let w = 0, p = 0; for (const ch of s) { const c = ch.codePointAt(0); if (expand === false && p === 0x200d && (has(c, 58) || has(c, 59))) { p = c; continue } w += width(c, wide === true); p = c } return w },
};
