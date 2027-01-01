// Holds back characters cut in two by the end of a chunk. State: up to 4 held bytes, how many are missing, how many are held, the encoding.
const [MISSING, HELD, ENC] = [4, 5, 6];
const most = N.bind('buffer').kStringMaxLength;
const text = (b, e) => { if (b.length > most) throw N.codeError(Error, 'ERR_STRING_TOO_LONG', `Cannot create a string longer than 0x${most.toString(16)} characters`); return %%bufText(b, 0, undefined, e) };
return {
  decode(st, chunk) {
    if (typeof chunk === 'string') return chunk;
    if (!ArrayBuffer.isView(chunk)) throw N.codeError(TypeError, 'ERR_INVALID_ARG_TYPE', 'The "buf" argument must be an instance of Buffer, TypedArray, or DataView.');
    let b = N.bytes(chunk), e = st[ENC], lead = '';
    if (e !== 1 && e !== 3 && e !== 2 && e !== 7) return text(b, e);
    if (st[MISSING] > 0) {
      if (e === 1) for (let i = 0; i < b.length && i < st[MISSING]; i++) if ((b[i] & 0xc0) !== 0x80) { st[MISSING] = 0; for (let j = 0; j < i; j++) st[st[HELD] + j] = b[j]; st[HELD] += i; b = b.subarray(i); break }
      const n = Math.min(st[MISSING], b.length);
      for (let i = 0; i < n; i++) st[st[HELD] + i] = b[i];
      b = b.subarray(n); st[MISSING] -= n; st[HELD] += n;
      if (st[MISSING] === 0) {
        lead = text(st.subarray(0, st[HELD]), e); st[HELD] = 0;
        if (e === 3 && (lead.charCodeAt(lead.length - 1) & 0xfc00) === 0xd800) { const last = lead.charCodeAt(lead.length - 1); lead = lead.slice(0, -1); st[0] = last & 255; st[1] = last >> 8; st[HELD] = 2; st[MISSING] = 2; if (b.length) { return lead + decodeMore(st, b) } return lead }
      }
    }
    if (!b.length) return lead;
    return lead + decodeMore(st, b);
  },
  flush(st) {
    const e = st[ENC]; if (e === 3 && st[HELD] % 2) { st[MISSING]--; st[HELD]-- }
    if (!st[HELD]) return '';
    const s = text(st.subarray(0, st[HELD]), e); st[MISSING] = 0; st[HELD] = 0; return s;
  },
};
function decodeMore(st, b) {
  const e = st[ENC];
  if (st[MISSING] > 0) return B.decode(st, b);
  let n = b.length;
  if (e === 1) {
    if (b[n - 1] & 0x80) for (let i = n - 1; ; i--) {
      st[HELD]++;
      if ((b[i] & 0xc0) === 0x80) { if (st[HELD] >= 4 || i === 0) { st[HELD] = 0; break } } else {
        if ((b[i] & 0xe0) === 0xc0) st[MISSING] = 2; else if ((b[i] & 0xf0) === 0xe0) st[MISSING] = 3; else if ((b[i] & 0xf8) === 0xf0) st[MISSING] = 4;
        if (st[HELD] >= st[MISSING]) { st[MISSING] = 0; st[HELD] = 0 }
        st[MISSING] -= st[HELD]; break;
      }
    }
  } else if (e === 3) {
    if (n % 2) { st[HELD] = 1; st[MISSING] = 1 } else if ((b[n - 1] & 0xfc) === 0xd8) { st[HELD] = 2; st[MISSING] = 2 }
  } else { st[HELD] = n % 3; if (st[HELD]) st[MISSING] = 3 - st[HELD] }
  for (let i = 0; i < st[HELD]; i++) st[i] = b[n - st[HELD] + i];
  n -= st[HELD];
  return n > 0 ? text(b.subarray(0, n), e) : '';
}
