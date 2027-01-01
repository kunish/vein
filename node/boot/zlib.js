// Compression over Node's zlib (see native/zlib.sh) and the system's brotli and zstd.
const Z = (n) => N.C(n, 'libz.so.1'), BE = (n) => N.C(n, 'libbrotlienc.so.1'), BD = (n) => N.C(n, 'libbrotlidec.so.1'), ZS = (n) => N.C(n, 'libzstd.so.1');
const calloc = N.C('calloc'), free = N.C('free'), memcpy = N.C('memcpy');
const [NONE, DEFLATE, INFLATE, GZIP, GUNZIP, DEFLATERAW, INFLATERAW, UNZIP] = [0, 1, 2, 3, 4, 5, 6, 7];
const names = { 0: 'Z_OK', 1: 'Z_STREAM_END', 2: 'Z_NEED_DICT', '-1': 'Z_ERRNO', '-2': 'Z_STREAM_ERROR', '-3': 'Z_DATA_ERROR', '-4': 'Z_MEM_ERROR', '-5': 'Z_BUF_ERROR', '-6': 'Z_VERSION_ERROR' };
const own = (C) => { for (const m of Object.getOwnPropertyNames(C.prototype)) if (m !== 'constructor' && !m.startsWith('_')) { const f = C.prototype[m]; Object.defineProperty(C.prototype, m, { value: f, enumerable: true, configurable: true, writable: true }) } return C };
const big = (n) => BigInt(n), addr = (b, off) => b === null ? 0 : N.addr(b) + off;
const { TypedArrayPrototypeGetByteLength } = primordials, sized = (b) => { return %%typedInfo(b) === undefined ? b.byteLength : TypedArrayPrototypeGetByteLength(b) };
class Stream extends N.AsyncWrap {
  _used = false; _busy = false; _closing = false; _closed = false; _ready = false; _result; _cb;
  constructor() { super(N.providers.ZLIB); N.hide(this) }
  _start(result, cb) { this._result = result; this._cb = cb; this._ready = true }
  _go(async, [flush, input, inAt, inLen, out, outAt, outLen]) {
    inLen >>>= 0; outLen >>>= 0; if (input === null) inAt = inLen = 0; else if (inAt + inLen > sized(input)) throw N.codeError(RangeError, 'ERR_OUT_OF_RANGE', 'input buffer is out of bounds'); if (outAt + outLen > sized(out)) throw N.codeError(RangeError, 'ERR_OUT_OF_RANGE', 'output buffer is out of bounds');
    this._used = true; this._busy = true; const work = () => this._left = this._work(flush, input === null ? null : N.bytes(input), inAt, inLen, N.bytes(out), outAt, outLen), told = () => { [this._result[1], this._result[0]] = this._left };
    if (!async) { work(); if (this._check()) { told(); this._busy = false } return }
    N.requests.add(this); const over = N.traceWork('zlib'); N.work(() => { N.requests.delete(this); if (over) over(work); else work(); this._busy = false; if (this._check()) { told(); N.callback(this, this._cb) } if (this._closing) this.close() });
  }
  _check() { const e = this._error(); if (!e) return true; this._emit(e); return false }
  _emit([message, code, err]) { N.callback(this, 'onerror', message, err, code); this._busy = false; if (this._closing) this.close() }
  write(...a) { this._go(true, a) } writeSync(...a) { this._go(false, a) }
  close() { if (this._busy) { this._closing = true; return } this._closing = false; if (this._closed) return; this._closed = true; this._end() }
  reset() { if (this._busy) throw new Error('Cannot reset zlib stream while a write is in progress'); const e = this._again(); if (e) this._emit(e) }
  params() {}
}
const s = N.view(112), dead = new FinalizationRegistry((f) => f());
class Zlib extends Stream {
  _mode; _s = 0; _err = 0; _flush = 0; _id = 0; _dict = null;
  constructor(mode) { super(); this._mode = mode }
  init(windowBits, level, memLevel, strategy, result, cb, dictionary) {
    if (arguments.length === 5) { N.stderr('WARNING: You are likely using a version of node-tar or npm that is incompatible with this version of Node.js.\nPlease use either the version of npm that is bundled with Node.js, or a version of npm (> 5.5.1 or < 5.4.0) or node-tar (> 4.0.1) that is compatible with Node.js 9 and above.\n'); N.failed('args.Length() == 7 && "init(windowBits, level, memLevel, strategy, writeResult, writeCallback, dictionary)"') }
    this._start(result, cb); const m = this._mode; if (m === GZIP || m === GUNZIP) windowBits += 16; if (m === UNZIP) windowBits += 32; if (m === DEFLATERAW || m === INFLATERAW) windowBits = -windowBits; this._how = [level, windowBits, memLevel, strategy]; this._dict = dictionary && dictionary.byteLength ? N.bytes(dictionary).slice() : null }
  _deflates() { const m = this._mode; return m === DEFLATE || m === GZIP || m === DEFLATERAW }
  _init() {
    if (this._s) return true; const p = calloc(1, 112), [level, bits, mem, strategy] = this._how, deflates = this._deflates();
    this._err = deflates ? Z('deflateInit2_')(p, level, 8, bits, mem, strategy, '1.2.11', 112) : Z('inflateInit2_')(p, bits, '1.2.11', 112);
    if (this._err !== 0) { free(p); this._mode = NONE; this._dict = null; return false }
    this._s = p; const at = this._where = { p }; dead.register(this, () => { if (at.p) { Z(deflates ? 'deflateEnd' : 'inflateEnd')(at.p); free(at.p); at.p = 0 } }); this._setDict(); return true;
  }
  _setDict() { if (!this._dict) return; this._err = 0; const m = this._mode, d = this._dict; if (m === DEFLATE || m === DEFLATERAW) this._err = Z('deflateSetDictionary')(this._s, d, d.length); else if (m === INFLATERAW) this._err = Z('inflateSetDictionary')(this._s, d, d.length); if (this._err !== 0) return this._say('Failed to set dictionary') }
  _say(message) { if (this._s) { const b = N.view(8); b.set(N.peek(this._s + 48, 8)); const at = Number(b.dv.getBigUint64(0, true)); if (at) message = N.cstr(at) } return [message, names[this._err] ?? 'Z_ERRNO', this._err] }
  _work(flush, input, inAt, inLen, out, outAt, outLen) {
    this._flush = flush; this._room = outLen; if (!this._init()) return [inLen, outLen]; const p = this._s; const inP = addr(input, inAt);
    s.set(N.peek(p, 112)); s.dv.setBigUint64(0, big(inP), true); s.dv.setUint32(8, inLen, true); s.dv.setBigUint64(24, big(addr(out, outAt)), true); s.dv.setUint32(32, outLen, true); memcpy(p, s, 40);
    const left = () => s.set(N.peek(p, 40));
    if (this._mode === UNZIP && inLen) { let at = inAt; if (this._id === 0) { if (input[at] === 0x1f) { this._id = 1; at++; if (inLen === 1) at = -1 } else { this._mode = INFLATE; at = -1 } } if (this._id === 1 && at >= 0) { if (input[at] === 0x8b) { this._id = 2; this._mode = GUNZIP } else this._mode = INFLATE } }
    if (this._deflates()) this._err = Z('deflate')(p, flush); else {
      const inflate = Z('inflate'); this._err = inflate(p, flush);
      if (this._mode !== INFLATERAW && this._err === 2 && this._dict) { this._err = Z('inflateSetDictionary')(p, this._dict, this._dict.length); if (this._err === 0) this._err = inflate(p, flush); else if (this._err === -3) this._err = 2 }
      for (;;) { left(); const n = s.dv.getUint32(8, true); if (!(n > 0 && this._mode === GUNZIP && this._err === 1 && input[inAt + inLen - n] !== 0)) break; this._again(); this._err = inflate(p, flush) }
    }
    left(); this._room = s.dv.getUint32(32, true); return [s.dv.getUint32(8, true), this._room];
  }
  _error() { switch (this._err) { case 0: case -5: if (this._room !== 0 && this._flush === 4) return this._say('unexpected end of file'); case 1: return; case 2: return this._say(this._dict ? 'Bad dictionary' : 'Missing dictionary'); default: return this._say('Zlib error') } }
  _again() { if (!this._init()) return this._say('Failed to init stream before reset'); this._err = 0; const m = this._mode; if (this._deflates()) this._err = Z('deflateReset')(this._s); else if (m !== UNZIP && m !== NONE) this._err = Z('inflateReset')(this._s); if (this._err !== 0) return this._say('Failed to reset stream'); return this._setDict() }
  params(level, strategy) { if (!this._init()) return this._emit(this._say('Failed to init stream before set parameters')); this._err = 0; if (this._mode === DEFLATE || this._mode === DEFLATERAW) this._err = Z('deflateParams')(this._s, level, strategy); if (this._err !== 0 && this._err !== -5) this._emit(this._say('Failed to set parameters')) }
  _end() { if (this._where?.p) { Z(this._deflates() ? 'deflateEnd' : 'inflateEnd')(this._where.p); free(this._where.p); this._where.p = 0 } this._s = 0; this._mode = NONE; this._dict = null }
}
const slots = N.view(32), word = (o) => Number(slots.dv.getBigUint64(o, true)), put = (o, v) => slots.dv.setBigUint64(o, big(v), true);
const failed = () => N.codeError(Error, 'ERR_ZLIB_INITIALIZATION_FAILED', 'Initialization failed');
class Brotli extends Stream {
  _s = 0; _flush = 0; _last = true; _code = 0; _where = { p: 0 };
  constructor(mode) { super() }
  init(params, result, cb) { this._start(result, cb); const e = this._make(); if (e) { this._emit(e); throw failed() } const { set, L } = this._api; for (let i = 0; i < params.length; i++) if (params[i] !== 0xffffffff && !L(set)(this._s, i, params[i])) { this._emit(['Setting parameter failed', 'ERR_BROTLI_PARAM_SET_FAILED', -1]); throw failed() } }
  _make() { this._end(); const { make, drop, L } = this._api; this._s = L(make)(0, 0, 0); if (!this._s) return ['Could not initialize Brotli instance', 'ERR_ZLIB_INITIALIZATION_FAILED', -1]; this._where = { p: this._s }; const at = this._where; dead.register(this, () => { if (at.p) { L(drop)(at.p); at.p = 0 } }) }
  _work(flush, input, inAt, inLen, out, outAt, outLen) {
    this._flush = flush; put(0, inLen); put(8, addr(input, inAt)); put(16, outLen); put(24, addr(out, outAt)); const a = N.addr(slots); this._run(a); return [word(0), word(16)];
  }
  _again() { return this._make() }
  _end() { if (this._where.p) { this._api.L(this._api.drop)(this._where.p); this._where.p = 0 } this._s = 0 }
}
class BrotliEncoder extends Brotli {
  _run(a) { this._last = BE('BrotliEncoderCompressStream')(this._s, this._flush, a, a + 8, a + 16, a + 24, 0) }
  _error() { return this._last ? undefined : ['Compression failed', 'ERR_BROTLI_COMPRESSION_FAILED', -1] }
}
BrotliEncoder.prototype._api = { L: BE, make: 'BrotliEncoderCreateInstance', drop: 'BrotliEncoderDestroyInstance', set: 'BrotliEncoderSetParameter' };
class BrotliDecoder extends Brotli {
  _run(a) { this._last = BD('BrotliDecoderDecompressStream')(this._s, a, a + 8, a + 16, a + 24, 0); if (this._last === 0) { this._code = BD('BrotliDecoderGetErrorCode')(this._s); this._text = 'ERR_' + N.cstr(BD('BrotliDecoderErrorString')(this._code)) } }
  _error() { return this._code ? ['Decompression failed', this._text, this._code] : this._flush === 2 && this._last === 2 ? ['unexpected end of file', 'Z_BUF_ERROR', -5] : undefined }
  _again() { this._code = 0; return this._make() }
}
BrotliDecoder.prototype._api = { L: BD, make: 'BrotliDecoderCreateInstance', drop: 'BrotliDecoderDestroyInstance', set: 'BrotliDecoderSetParameter' };
const zstdNames = { 0: 'no_error', 1: 'GENERIC', 10: 'prefix_unknown', 12: 'version_unsupported', 14: 'frameParameter_unsupported', 16: 'frameParameter_windowTooLarge', 20: 'corruption_detected', 22: 'checksum_wrong', 24: 'literals_headerWrong', 30: 'dictionary_corrupted', 32: 'dictionary_wrong', 34: 'dictionaryCreation_failed', 40: 'parameter_unsupported', 41: 'parameter_combination_unsupported', 42: 'parameter_outOfBound', 44: 'tableLog_tooLarge', 46: 'maxSymbolValue_tooLarge', 48: 'maxSymbolValue_tooSmall', 50: 'stabilityCondition_notRespected', 60: 'stage_wrong', 62: 'init_missing', 64: 'memory_allocation', 66: 'workSpace_tooSmall', 70: 'dstSize_tooSmall', 72: 'srcSize_wrong', 74: 'dstBuffer_null', 80: 'noForwardProgress_destFull', 82: 'noForwardProgress_inputEmpty' };
const zerr = (r) => r < 0 && r > -200 || r > 2 ** 63 ? ZS('ZSTD_getErrorCode')(BigInt.asUintN(64, BigInt(r))) : 0;
class Zstd extends Stream {
  _s = 0; _where = { p: 0 }; _bad;
  init(params, size, result, cb, dictionary) {
    this._start(result, cb); if (typeof size === 'number' && size < 0) throw N.codeError(TypeError, 'ERR_INVALID_ARG_VALUE', 'pledgedSrcSize may not be negative'); if (dictionary !== undefined && !ArrayBuffer.isView(dictionary)) throw N.codeError(TypeError, 'ERR_INVALID_ARG_TYPE', 'dictionary must be an ArrayBufferView if provided');
    this._size = typeof size === 'number' ? size : undefined; this._dict = dictionary && dictionary.byteLength ? N.bytes(dictionary).slice() : null; const say = (e) => { this._emit(e); throw N.codeError(Error, 'ERR_ZLIB_INITIALIZATION_FAILED', e[0]) };
    const e = this._make(); if (e) say(e); for (let i = 0; i < params.length; i++) if (params[i] !== 0xffffffff && zerr(ZS(this._api.set)(this._s, i, params[i] | 0))) say(['Setting parameter failed', 'ERR_ZSTD_PARAM_SET_FAILED', -1]);
  }
  _make() {
    this._end(); this._bad = undefined; const { make, drop, load } = this._api; this._s = ZS(make)(); if (!this._s) return ['Could not initialize zstd instance', 'ERR_ZLIB_INITIALIZATION_FAILED', -1]; const at = this._where = { p: this._s }; dead.register(this, () => { if (at.p) { ZS(drop)(at.p); at.p = 0 } });
    if (this._dict && zerr(ZS(load)(this._s, this._dict, this._dict.length))) return ['Failed to load zstd dictionary', 'ERR_ZLIB_DICTIONARY_LOAD_FAILED', -1];
    if (this._api.size && this._size !== undefined && zerr(ZS(this._api.size)(this._s, this._size))) return ['Could not set pledged src size', 'ERR_ZLIB_INITIALIZATION_FAILED', -1];
  }
  _work(flush, input, inAt, inLen, out, outAt, outLen) {
    const i = N.view(24), o = N.view(24); i.dv.setBigUint64(0, big(addr(input, inAt)), true); i.dv.setBigUint64(8, big(inLen), true); o.dv.setBigUint64(0, big(addr(out, outAt)), true); o.dv.setBigUint64(8, big(outLen), true);
    const r = this._api.size ? ZS('ZSTD_compressStream2')(this._s, o, i, flush) : ZS('ZSTD_decompressStream')(this._s, o, i), code = zerr(r);
    this._bad = code ? [N.cstr(ZS('ZSTD_getErrorString')(code)), 'ZSTD_error_' + (zstdNames[code] ?? 'GENERIC'), code] : undefined; return [inLen - Number(i.dv.getBigUint64(16, true)), outLen - Number(o.dv.getBigUint64(16, true))];
  }
  _error() { return this._bad } _again() { return this._make() } _end() { if (this._where.p) { ZS(this._api.drop)(this._where.p); this._where.p = 0 } this._s = 0 }
}
class ZstdCompress extends Zstd {} class ZstdDecompress extends Zstd {}
ZstdCompress.prototype._api = { make: 'ZSTD_createCCtx', drop: 'ZSTD_freeCCtx', load: 'ZSTD_CCtx_loadDictionary', set: 'ZSTD_CCtx_setParameter', size: 'ZSTD_CCtx_setPledgedSrcSize' };
ZstdDecompress.prototype._api = { make: 'ZSTD_createDCtx', drop: 'ZSTD_freeDCtx', load: 'ZSTD_DCtx_loadDictionary', set: 'ZSTD_DCtx_setParameter' };
for (const C of [Stream, Zlib, Brotli, BrotliEncoder, BrotliDecoder, Zstd, ZstdCompress, ZstdDecompress]) { own(C); for (const k of Object.getOwnPropertyNames(C.prototype)) if (k.startsWith('_')) { const d = Object.getOwnPropertyDescriptor(C.prototype, k); d.enumerable = false; Object.defineProperty(C.prototype, k, d) } }
return { Zlib, BrotliEncoder, BrotliDecoder, ZstdCompress, ZstdDecompress, crc32: (d, v = 0) => { const b = typeof d === 'string' ? new Uint8Array(%%bufBytes(d, 1)) : N.bytes(d); return b.length ? Z('crc32')(v, b, b.length) >>> 0 : v >>> 0 } };
