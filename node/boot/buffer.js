const gone = (v) => { if ((ArrayBuffer.isView(v) ? v.buffer : v).detached) throw N.codeError(Error, 'ERR_INVALID_STATE', 'Invalid state: Cannot validate on a detached buffer') };
const text = (enc) => function(start, end) { return %%bufText(this, start === undefined ? 0 : Math.max(0, Math.trunc(start) || 0), end === undefined ? this.length : end, enc) };
const slice = (enc, name) => ({ [name](start, end) {
  if (!ArrayBuffer.isView(this)) throw N.codeError(TypeError, 'ERR_INVALID_ARG_TYPE', 'argument must be a buffer');
  const n = this.byteLength; start = start === undefined ? 0 : Math.trunc(start) || 0; end = end === undefined ? n : Math.min(end, n);
  if (start < 0 || end < 0) throw N.codeError(RangeError, 'ERR_OUT_OF_RANGE', 'The value of "' + (start < 0 ? 'start' : 'end') + '" is out of range.');
  if (end < start) end = start; if (start > n) throw N.codeError(RangeError, 'ERR_OUT_OF_RANGE', 'Index out of range');
  const size = enc === 5 ? (end - start) * 2 : enc === 2 || enc === 7 ? Math.ceil((end - start) / 3) * 4 : enc === 3 ? (end - start) / 2 : end - start;
  if (size > B.kStringMaxLength) throw N.codeError(Error, 'ERR_STRING_TOO_LONG', `Cannot create a string longer than 0x${B.kStringMaxLength.toString(16)} characters`);
  return %%bufText(this, start, end, enc);
} })[name];
const put = (enc, name) => ({ [name](s, offset, length) {
  if (typeof s !== 'string') throw N.codeError(TypeError, 'ERR_INVALID_ARG_TYPE', 'argument must be a string');
  const n = this.length; offset = offset === undefined ? 0 : offset;
  if (offset > n || offset < 0) throw N.codeError(RangeError, 'ERR_BUFFER_OUT_OF_BOUNDS', '"offset" is outside of buffer bounds');
  length = length === undefined ? n - offset : Math.min(length, n - offset); if (length <= 0) return 0;
  return %%bufWrite(this, s, offset, length, enc);
} })[name];
const still = (enc, name) => ({ [name](buf, s, offset, length) { if (typeof s !== 'string') throw N.codeError(TypeError, 'ERR_INVALID_ARG_TYPE', 'argument must be a string'); const n = buf.byteLength; offset = offset === undefined ? 0 : offset; if (offset > n) throw N.codeError(RangeError, 'ERR_BUFFER_OUT_OF_BOUNDS', '"offset" is outside of buffer bounds'); length = length === undefined ? n - offset : Math.min(length, n - offset); if (length <= 0) return 0; return %%bufWrite(buf, s, offset, length, enc) } })[name];
const compare = (a, b) => %%bufCompare(a, b);
// Where a search starts and which way it goes; -1 for nowhere.
const from = (len, offset, need, forward) => {
  let i = Number(offset);
  if (Number.isNaN(i)) i = forward ? 0 : len; i = Math.trunc(i);
  if (i < 0) { if (i + len >= 0) i += len; else if (forward || need === 0) i = 0; else return -1 }
  if (i + need > len) { if (forward) return need === 0 ? len : -1; i = len - need; if (i < 0) return -1 }
  return i;
};
const search = (buf, what, offset, enc, forward) => {
  const b = N.bytes(buf), n = enc === 3 ? b.length & ~1 : b.length, need = what.length, i = from(n, offset, need, forward);
  if (need === 0) { let j = Number(offset); if (Number.isNaN(j)) j = forward ? 0 : n; j = Math.trunc(j); if (j < 0) j = Math.max(0, j + n); return Math.min(j, n) }
  if (i < 0 || n === 0 || need > n) return -1;
  const step = enc === 3 ? 2 : 1;
  if (enc === 3 && (n < 2 || need < 2)) return -1;
  return %%bufFind(b, what, i - (enc === 3 && i % 2 ? 1 : 0), forward ? n : 0, forward ? step : -step);
};
const swap = (n) => (b) => { const u = N.bytes(b); for (let i = 0; i + n <= u.length; i += n) for (let j = 0; j < n / 2; j++) { const t = u[i + j]; u[i + j] = u[i + n - 1 - j]; u[i + n - 1 - j] = t } return b };
// Numbers in a Buffer, which nearly always are where they should be and fit; Node's own functions do the rest.
N.quickNumbers = (p) => {
  const own = { ...p }, quick = {
    __proto__: null,
    copy(target, targetStart, sourceStart, sourceEnd) { return %%bufTake(this, target, targetStart, sourceStart, sourceEnd) ?? own.copy.call(this, target, targetStart, sourceStart, sourceEnd) },
    indexOf(val, byteOffset, encoding) { return (encoding === undefined ? %%bufSeek(this, val, byteOffset) : undefined) ?? own.indexOf.call(this, val, byteOffset, encoding) },
    includes(val, byteOffset, encoding) { const r = encoding === undefined ? %%bufSeek(this, val, byteOffset, p) : undefined; return r !== undefined ? r !== -1 : own.includes.call(this, val, byteOffset, encoding) },
    toString(encoding, start, end) {
      switch (encoding) {
        case undefined: case 'utf8': case 'utf-8': case 'ascii': { const r = %%bufSay(this, start, end, p); if (r !== undefined) return r; break }
        case 'hex': { const r = %%bufSay(this, start, end, p, 5); if (r !== undefined) return r; break }
        case 'base64': { const r = %%bufSay(this, start, end, p, 2); if (r !== undefined) return r; break }
        case 'latin1': case 'binary': { const r = %%bufSay(this, start, end, p, 4); if (r !== undefined) return r; break }
      }
      return arguments.length === 0 ? own.toString.call(this) : own.toString.call(this, encoding, start, end);
    },
    write(string, offset, length, encoding) { return (length === undefined && encoding === undefined ? %%bufPut(this, string, offset, p) : undefined) ?? own.write.call(this, string, offset, length, encoding) },
    readUInt16LE(offset = 0) { const r = %%viewAt(this, offset, true, 20); return r !== undefined ? r : own.readUInt16LE.call(this, offset) },
    readUInt16BE(offset = 0) { const r = %%viewAt(this, offset, false, 20); return r !== undefined ? r : own.readUInt16BE.call(this, offset) },
    readInt16LE(offset = 0) { const r = %%viewAt(this, offset, true, 19); return r !== undefined ? r : own.readInt16LE.call(this, offset) },
    readInt16BE(offset = 0) { const r = %%viewAt(this, offset, false, 19); return r !== undefined ? r : own.readInt16BE.call(this, offset) },
    readUInt32LE(offset = 0) { const r = %%viewAt(this, offset, true, 22); return r !== undefined ? r : own.readUInt32LE.call(this, offset) },
    readUInt32BE(offset = 0) { const r = %%viewAt(this, offset, false, 22); return r !== undefined ? r : own.readUInt32BE.call(this, offset) },
    readInt32LE(offset = 0) { const r = %%viewAt(this, offset, true, 21); return r !== undefined ? r : own.readInt32LE.call(this, offset) },
    readInt32BE(offset = 0) { const r = %%viewAt(this, offset, false, 21); return r !== undefined ? r : own.readInt32BE.call(this, offset) },
    readFloatLE(offset = 0) { const r = %%viewAt(this, offset, true, 23); return r !== undefined ? r : own.readFloatLE.call(this, offset) },
    readFloatBE(offset = 0) { const r = %%viewAt(this, offset, false, 23); return r !== undefined ? r : own.readFloatBE.call(this, offset) },
    readDoubleLE(offset = 0) { const r = %%viewAt(this, offset, true, 24); return r !== undefined ? r : own.readDoubleLE.call(this, offset) },
    readDoubleBE(offset = 0) { const r = %%viewAt(this, offset, false, 24); return r !== undefined ? r : own.readDoubleBE.call(this, offset) },
    writeUInt16LE(value, offset = 0) { return %%viewPut(this, offset, value, true, 20) ? offset + 2 : own.writeUInt16LE.call(this, value, offset) },
    writeUInt16BE(value, offset = 0) { return %%viewPut(this, offset, value, false, 20) ? offset + 2 : own.writeUInt16BE.call(this, value, offset) },
    writeInt16LE(value, offset = 0) { return %%viewPut(this, offset, value, true, 19) ? offset + 2 : own.writeInt16LE.call(this, value, offset) },
    writeInt16BE(value, offset = 0) { return %%viewPut(this, offset, value, false, 19) ? offset + 2 : own.writeInt16BE.call(this, value, offset) },
    writeUInt32LE(value, offset = 0) { return %%viewPut(this, offset, value, true, 22) ? offset + 4 : own.writeUInt32LE.call(this, value, offset) },
    writeUInt32BE(value, offset = 0) { return %%viewPut(this, offset, value, false, 22) ? offset + 4 : own.writeUInt32BE.call(this, value, offset) },
    writeInt32LE(value, offset = 0) { return %%viewPut(this, offset, value, true, 21) ? offset + 4 : own.writeInt32LE.call(this, value, offset) },
    writeInt32BE(value, offset = 0) { return %%viewPut(this, offset, value, false, 21) ? offset + 4 : own.writeInt32BE.call(this, value, offset) },
    writeFloatLE(value, offset = 0) { return %%viewPut(this, offset, value, true, 23) ? offset + 4 : own.writeFloatLE.call(this, value, offset) },
    writeFloatBE(value, offset = 0) { return %%viewPut(this, offset, value, false, 23) ? offset + 4 : own.writeFloatBE.call(this, value, offset) },
    writeDoubleLE(value, offset = 0) { return %%viewPut(this, offset, value, true, 24) ? offset + 8 : own.writeDoubleLE.call(this, value, offset) },
    writeDoubleBE(value, offset = 0) { return %%viewPut(this, offset, value, false, 24) ? offset + 8 : own.writeDoubleBE.call(this, value, offset) },
  };
  for (const k in own) { const f = own[k], q = typeof f === 'function' ? quick[f.name] : undefined; if (q && own[f.name] === f) p[k] = q }
};
return {
  setBufferPrototype: N.setBufferPrototype,
  atob: (s) => %%atob(s),
  btoa: (s) => %%btoa(s),
  byteLengthUtf8: (s) => %%utf8Length(s),
  copy: (source, target, targetStart, sourceStart, n) => { %%bufCopy(target, targetStart, source, sourceStart, n); return n },
  copyArrayBuffer(to, toAt, src, srcAt, n) { %%bufCopy(to, toAt, src, srcAt, n) },
  compare, compareOffset(a, b, targetStart, sourceStart, targetEnd, sourceEnd) {
    if (sourceStart > a.byteLength) throw N.codeError(RangeError, 'ERR_OUT_OF_RANGE', 'The value of "sourceStart" is out of range.'); if (targetStart > b.byteLength) throw N.codeError(RangeError, 'ERR_OUT_OF_RANGE', 'The value of "targetStart" is out of range.');
    return %%bufCompare(a, b, sourceStart, sourceEnd, targetStart, targetEnd);
  },
  fill(buf, value, start, end, encoding) {
    const b = N.bytes(buf); start = +start; end = +end; if (start < 0 || end < 0) throw N.codeError(RangeError, 'ERR_OUT_OF_RANGE', 'Index out of range');
    if (start < 0 || end > b.length) return -2; if (start >= end) return;
    let what;
    if (typeof value === 'string') { const e = N.enc[String(encoding ?? 'utf8').toLowerCase()] ?? 1; what = new Uint8Array(%%bufBytes(value, e)) } else if (ArrayBuffer.isView(value)) what = N.bytes(value); else { b.fill(value & 255, start, end); return }
    if (what.length === 0) return -1;
    %%bufFill(b, what, start, end);
  },
  indexOfBuffer: (buf, v, offset, enc, forward) => search(buf, N.bytes(v), offset, enc, forward),
  indexOfNumber: (buf, v, offset, forward) => { const b = N.bytes(buf); const i = from(b.length, offset, 1, forward); if (i < 0 || !b.length) return -1; return forward ? b.indexOf(v & 255, i) : b.lastIndexOf(v & 255, i) },
  indexOfString: (buf, v, offset, enc, forward) => search(buf, new Uint8Array(%%bufBytes(v, enc)), offset, enc, forward),
  createUnsafeArrayBuffer: (n) => new ArrayBuffer(n),
  swap16: swap(2), swap32: swap(4), swap64: swap(8),
  isUtf8: (v) => { gone(v); try { return %%utf8Text(N.bytes(v), true) !== undefined } catch { return false } }, isAscii: (v) => { gone(v); const b = N.bytes(v); for (let i = 0; i < b.length; i++) if (b[i] > 127) return false; return true },
  asciiSlice: slice(0, 'asciiSlice'), base64Slice: slice(2, 'base64Slice'), base64urlSlice: slice(7, 'base64urlSlice'), latin1Slice: slice(4, 'latin1Slice'), hexSlice: slice(5, 'hexSlice'), ucs2Slice: slice(3, 'ucs2Slice'), utf8Slice: slice(1, 'utf8Slice'),
  base64Write: put(2, 'base64Write'), base64urlWrite: put(7, 'base64urlWrite'), hexWrite: put(5, 'hexWrite'), ucs2Write: put(3, 'ucs2Write'), utf8Write: put(1, 'utf8Write'),
  asciiWriteStatic: still(4, 'asciiWriteStatic'), latin1WriteStatic: still(4, 'latin1WriteStatic'), utf8WriteStatic: still(1, 'utf8WriteStatic'), getZeroFillToggle: () => undefined,
};
