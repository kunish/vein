const results = B.encodeIntoResults;
const cp1252 = [0x20ac, 0x81, 0x201a, 0x192, 0x201e, 0x2026, 0x2020, 0x2021, 0x2c6, 0x2030, 0x160, 0x2039, 0x152, 0x8d, 0x17d, 0x8f, 0x90, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x2dc, 0x2122, 0x161, 0x203a, 0x153, 0x9d, 0x17e, 0x178];
const isBytes = (v) => ArrayBuffer.isView(v) || ['ArrayBuffer', 'SharedArrayBuffer'].includes(%%kind(v));
return {
  encodeInto(s, dest) { const n = %%bufWrite(dest, s, 0, dest.length, 1); let read = 0, w = 0; if (!%%wide(s)) read = n; else while (read < s.length) { const c = s.codePointAt(read), k = c < 128 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4; if (w + k > n) break; w += k; read += c > 0xffff ? 2 : 1 } results[0] = read; results[1] = n },
  encodeUtf8String: (s) => new Uint8Array(%%bufBytes(s, 1)),
  decodeUTF8(v, ignoreBOM, fatal) {
    const quick = %%bufSay(v); if (quick) return quick;
    if (!isBytes(v)) throw N.codeError(TypeError, 'ERR_INVALID_ARG_TYPE', 'The "list" argument must be an instance of SharedArrayBuffer, ArrayBuffer or ArrayBufferView.');
    let b = N.bytes(v); if (!ignoreBOM && b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) b = b.subarray(3);
    if (fatal) { const s = %%utf8Text(b, true); if (s === undefined) throw N.codeError(TypeError, 'ERR_ENCODING_INVALID_ENCODED_DATA', 'The encoded data was not valid for encoding utf-8'); return s }
    return %%bufText(b, 0, undefined, 1);
  },
  decodeWindows1252(v) { if (!isBytes(v)) throw N.codeError(TypeError, 'ERR_INVALID_ARG_TYPE', 'The "input" argument must be an instance of ArrayBuffer, SharedArrayBuffer, or ArrayBufferView.'); const b = N.bytes(v); let s = %%bufText(b, 0, undefined, 4); return s.replace(/[\x80-\x9f]/g, (c) => String.fromCharCode(cp1252[c.charCodeAt(0) - 128])) },
  decodeLatin1(v) { return this.decodeWindows1252(v) },
  toASCII: (s) => N.idna.toASCII(s), toUnicode: (s) => N.idna.toUnicode(s),
};
