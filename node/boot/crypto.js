// Node's crypto binding over the system's OpenSSL 3.
const LIB = 'libcrypto.so.3';
const X = N.ossl = Object.create(new Proxy({}, { get(_, k) { const f = N.C(k, LIB); Object.defineProperty(X, k, { value: f }); return f } }));
N.zstr = (s) => { const b = N.bytes(s), r = new Uint8Array(b.length + 1); r.set(b); return r };
// The library reads its configuration as Node has it do: from a section of its own, and with complaints.
if (!N.worker && !N.building?.()) {
  const modules = `${N.home}/libs/ossl-modules`; if (!N.env.OPENSSL_MODULES && N.exists(modules)) X.OSSL_PROVIDER_set_default_search_path(null, N.zstr(modules));
  const s = X.OPENSSL_INIT_new(), file = N.option('--openssl-config') || N.env.OPENSSL_CONF || '/etc/ssl/openssl.cnf', part = N.zstr(N.option('--openssl-shared-config') ? 'openssl_conf' : 'nodejs_conf');
  if (file) X.OPENSSL_INIT_set_config_filename(s, N.zstr(file)); X.OPENSSL_INIT_set_config_appname(s, part); X.OPENSSL_INIT_set_config_file_flags(s, 0x10); X.OPENSSL_init_crypto(0x40, s); X.OPENSSL_INIT_free(s);
  N.sslErrors = () => { let t = '', c; const b = new Uint8Array(256); while (c = X.ERR_get_error()) { X.ERR_error_string_n(c, b, 256); t += N.text(b, 0, b.indexOf(0)) + '\n' } return t };
  if (X.ERR_peek_error()) { N.stderr(`${N.process.argv0 ?? 'node'}: OpenSSL configuration error:\n${N.sslErrors()}\n`); N.exitWith(X.ERR_peek_error() & 0xff || 1) }
}
if (N.option('--openssl-legacy-provider') && (!X.OSSL_PROVIDER_load(null, N.zstr('legacy')) || !X.OSSL_PROVIDER_load(null, N.zstr('default')))) N.stderr('Unable to load legacy provider.\n');
if (N.option('--secure-heap') >= 2) { const r = X.CRYPTO_secure_malloc_init(Number(N.option('--secure-heap')), Number(N.option('--secure-heap-min'))); if (r === 0) N.stderr('Unable to initialize openssl secure heap.\n'); else if (r === 2) N.stderr('Unable to memory map openssl secure heap.\n') }
const P = N.providers, out8 = N.view(8), outB = N.view(8), NIL = new Uint8Array(1);
const ptr = (v, o = 0) => Number(v.dv.getBigUint64(o, true)), int = (v, o = 0) => v.dv.getInt32(o, true);
const clearOut = (v) => { v.fill(0); return v };
const data = (b) => b.length ? b : NIL;
const peekPtr = (at, o = 0) => { const b = N.view(8); b.set(N.peek(at + o, 8)); return ptr(b) };
const cstr = (at) => at ? N.cstr(at) : null;

// ---- Errors.
const T = TypeError, R = RangeError;
const kinds = { INVALID_AUTH_TAG: [T, 'Invalid authentication tag'], INVALID_COUNTER: [T, 'Invalid counter'], INVALID_CURVE: [T, 'Invalid EC curve name'], INVALID_DIGEST: [T, 'Invalid digest'], INVALID_IV: [T, 'Invalid initialization vector'], INVALID_JWK: [T, 'Invalid JWK format'], INVALID_KEYLEN: [R, 'Invalid key length'], INVALID_KEYPAIR: [R, 'Invalid key pair'], INVALID_KEYTYPE: [R, 'Invalid key type'], INVALID_MESSAGELEN: [R, 'Invalid message length'], INVALID_SCRYPT_PARAMS: [R, 'Invalid scrypt params'], INVALID_STATE: [Error, 'Invalid state'], INVALID_TAG_LENGTH: [R, 'Invalid taglength'], JWK_UNSUPPORTED_CURVE: [Error, 'Unsupported JWK EC curve'], JWK_UNSUPPORTED_KEY_TYPE: [Error, 'Unsupported JWK Key Type.'], OPERATION_FAILED: [Error, 'Operation failed'], TIMING_SAFE_EQUAL_LENGTH: [R, 'Input buffers must have the same byte length'], UNKNOWN_CIPHER: [Error, 'Unknown cipher'], UNKNOWN_DH_GROUP: [Error, 'Unknown DH group'], UNSUPPORTED_OPERATION: [Error, 'Unsupported crypto operation'], CUSTOM_ENGINE_NOT_SUPPORTED: [Error, 'Custom engines not supported by this OpenSSL'] };
const fail = (k, message) => { const [Type, text] = kinds[k]; throw N.codeError(Type, `ERR_CRYPTO_${k}`, message ?? text) };
const range = (m) => { throw N.codeError(R, 'ERR_OUT_OF_RANGE', m) }, badValue = (m) => { throw N.codeError(T, 'ERR_INVALID_ARG_VALUE', m) };
const libs = { 2: 'SYS', 3: 'BN', 4: 'RSA', 5: 'DH', 6: 'EVP', 7: 'BUF', 8: 'OBJ', 9: 'PEM', 10: 'DSA', 11: 'X509', 13: 'ASN1', 14: 'CONF', 15: 'CRYPTO', 16: 'EC', 20: 'SSL', 32: 'BIO', 33: 'PKCS7', 34: 'X509V3', 35: 'PKCS12', 36: 'RAND', 37: 'DSO', 38: 'ENGINE', 39: 'OCSP', 40: 'UI', 41: 'COMP', 42: 'ECDSA', 43: 'ECDH', 44: 'OSSL_STORE', 45: 'FIPS', 46: 'CMS', 47: 'TS', 48: 'HMAC', 50: 'CT', 51: 'ASYNC', 52: 'KDF', 53: 'SM2', 128: 'USER' };
const nextError = () => X.ERR_get_error() >>> 0, peekError = () => X.ERR_peek_error() >>> 0;
const errorText = (e, size = 128) => { const b = N.view(size); X.ERR_error_string_n(e, b, size); return N.text(b, 0, b.indexOf(0)) };
const libOf = (e) => e >>> 31 ? 2 : e >>> 23 & 0xff, reasonOf = (e) => e >>> 31 ? e & 0x7fffffff : e & 0x7fffff;
const capture = () => { const l = []; for (let e; (e = nextError());) l.push(errorText(e, 256)); return l.reverse() };
const clear = () => X.ERR_clear_error();
const decorate = (x, e) => {
  if (!e) return x; const l = cstr(X.ERR_lib_error_string(e)), r = cstr(X.ERR_reason_error_string(e)); if (l) x.library = l;
  if (r) { x.reason = r; const lib = libs[libOf(e)]; x.code = lib === 'SSL' ? `ERR_SSL_${r.replaceAll(' ', '_').toUpperCase()}` : `ERR_OSSL_${lib ? lib + '_' : ''}${r.replaceAll(' ', '_').toUpperCase()}` } return x;
};
const cryptoError = (e, message) => { const x = new Error(e || message === undefined ? errorText(e) : message), stack = capture(); if (stack.length) x.opensslErrorStack = stack; return decorate(x, e) };
const bad = (message) => { throw cryptoError(nextError(), message) };
// What a job says when it did not work.
const jobError = (list, fallback) => { const l = list.length ? list : [fallback], x = new Error(l.pop()); if (l.length) x.opensslErrorStack = l; return x };
const raise = (lib, reason) => { X.ERR_new(); X.ERR_set_debug('node', 0, 'node'); X.ERR_set_error(lib, reason, null) };
Object.assign(N, { cryptoError, cryptoFail: fail, osslErrors: capture, osslNext: nextError, osslPeek: peekError, osslText: errorText, osslDecorate: decorate });

// ---- Pieces.
const decode = (v, enc) => typeof v === 'string' ? new Uint8Array(%%bufBytes(v, N.enc[enc] ?? (enc === undefined || enc === null ? 1 : N.enc[String(enc).toLowerCase()] ?? 1))) : N.bytes(v);
const utf8 = (s) => N.bytes(String(s));
const isBytes = (v) => ArrayBuffer.isView(v) || v instanceof ArrayBuffer || v instanceof SharedArrayBuffer || %%kind(v) === 'ArrayBuffer';
const memBio = (f) => { const b = X.BIO_new(X.BIO_s_mem()); let ok; try { ok = f(b); if (ok === false) return null; const n = X.BIO_ctrl(b, 3, 0, out8); return N.peek(ptr(out8), n) } finally { X.BIO_free_all(b) } };
const bioOf = (b) => X.BIO_new_mem_buf(data(b), b.length);
const withBio = (b, f) => { const o = bioOf(b); try { return f(o) } finally { X.BIO_free_all(o); if (b.length < 0) NIL[0] = 0 } };
// `f(null)` tells the size, `f(p)` writes.
const der = (f) => { const n = f(null); if (n <= 0) return null; const b = new Uint8Array(n), p = N.view(8); p.dv.setBigUint64(0, BigInt(N.addr(b)), true); f(p); return b };
const bnOf = (b) => X.BN_bin2bn(data(b), b.length, 0);
const bnBytes = (n) => Math.ceil(X.BN_num_bits(n) / 8);
const bnOut = (n, size = bnBytes(n)) => { const b = new Uint8Array(size); if (size && X.BN_bn2binpad(n, b, size) !== size) return null; return b };
const b64u = (b) => N.encoded(b, 'base64url'), unb64 = (s) => new Uint8Array(%%bufBytes(s, 2));
const b64bn = (s) => bnOf(unb64(s));
const nidOf = (name) => { let n = X.EC_curve_nist2nid(name); if (!n) n = X.OBJ_sn2nid(name); clear(); return n };
const curveNid = (name) => ({ Ed25519: 1087, Ed448: 1088, X25519: 1034, X448: 1035 })[name] ?? nidOf(name);
const digestCache = new Map(); N.onRevive(() => digestCache.clear());
// "dss1" is an old name for SHA-1.
const digestNamed = (name) => X.EVP_get_digestbyname(name === 'dss1' || name === 'DSS1' ? 'sha1' : name);
const digestFor = (name) => { let d = digestCache.get(name); if (d !== undefined) return d; const imp = digestNamed(name); if (!imp) { clear(); return 0 } const real = X.EVP_MD_get0_name(imp); d = real ? X.EVP_MD_fetch(null, real, null) : 0; clear(); if (!d) return imp; digestCache.set(name, d); return d };
const mustDigest = (name, what = 'digest') => { const d = digestNamed(String(name)); if (!d) fail('INVALID_DIGEST', `Invalid ${what}: ${name}`); return d };
const digestBytes = (md, ...parts) => { const c = X.EVP_MD_CTX_new(), b = new Uint8Array(64); X.EVP_DigestInit_ex(c, md, null); for (const p of parts) X.EVP_DigestUpdate(c, data(p), p.length); X.EVP_DigestFinal_ex(c, b, out8); X.EVP_MD_CTX_free(c); return b.slice(0, int(out8)) };
N.sha1 = (b) => digestBytes(X.EVP_sha1(), b);

// ---- Hashes.
// How long a digest is, whether of any length, and how long then when nobody says; by the address of the kind.
const digestSizes = new Map(), contexts = [], sum = N.view(64); N.onRevive(() => { digestSizes.clear(); contexts.length = 0 });
const digestSize = (md) => {
  let r = digestSizes.get(md); if (r) return r;
  const n = X.EVP_MD_get_size(md), xof = (X.EVP_MD_get_flags(md) & 2) !== 0; r = [n, xof, xof && n === 0 ? X.EVP_MD_is_a(md, N.bytes('SHAKE128\0')) ? 16 : 32 : n]; digestSizes.set(md, r); return r;
};
class Hash {
  #c = 0; #len = 0; #natural = 0; #done;
  constructor(algorithm, xofLen, id, cache) {
    let md; const copy = typeof algorithm === 'object';
    if (copy) md = X.EVP_MD_CTX_get0_md(algorithm.#c); else { md = digestFor(algorithm); if (!md) bad('Digest method not supported') }
    const c = contexts.pop() ?? X.EVP_MD_CTX_new(); if (X.EVP_DigestInit_ex(c, md, null) <= 0) { X.EVP_MD_CTX_free(c); bad('Digest method not supported') }
    this.#c = c; const size = digestSize(md); this.#natural = size[0]; this.#len = size[xofLen === undefined ? 2 : 0];
    if (xofLen !== undefined && xofLen !== this.#len) { if (!size[1]) { raise(6, 178); bad('Digest method not supported') } this.#len = xofLen }
    if (copy && X.EVP_MD_CTX_copy(c, algorithm.#c) <= 0) bad('Digest copy error');
  }
  update(d, enc) { if (!this.#c) return false; if (typeof d === 'string' && (enc === undefined || enc === 'utf8') && !%%wide(d)) return X.EVP_DigestUpdate(this.#c, d, d.length) === 1; const b = decode(d, enc); return X.EVP_DigestUpdate(this.#c, data(b), b.length) === 1 }
  digest(enc) {
    if (!this.#done) {
      const n = this.#len, own = n === this.#natural && n <= 64, b = own ? sum : new Uint8Array(Math.max(n, 64)), c = this.#c; let r = 1;
      if (n) r = n === this.#natural ? X.EVP_DigestFinal_ex(c, b, out8) : X.EVP_DigestFinalXOF(c, b, n);
      const e = r === 1 ? 0 : nextError(); this.#c = 0; if (r === 1 && own && contexts.length < 16) contexts.push(c); else X.EVP_MD_CTX_free(c); if (r !== 1) throw cryptoError(e); this.#done = b.slice(0, n);
    }
    enc = enc === undefined || enc === null ? 'buffer' : normal(enc); return enc === 'buffer' ? N.bufferCopy(this.#done, 0, this.#done.length) : N.encoded(this.#done, enc);
  }
}
const normal = (enc) => { const e = String(enc).toLowerCase(); return e in N.enc ? e : 'buffer' };
class Hmac {
  #c = 0;
  constructor() { N.hide(this) }
  init(name, key) { const md = digestNamed(name); if (!md) fail('INVALID_DIGEST', `Invalid digest: ${name}`); const k = secretBytes(key); this.#c = X.HMAC_CTX_new(); if (!this.#c || !X.HMAC_Init_ex(this.#c, data(k), k.length, md, null)) { X.HMAC_CTX_free(this.#c); this.#c = 0; bad() } }
  update(d, enc) { if (!this.#c) return false; const b = decode(d, enc); return X.HMAC_Update(this.#c, data(b), b.length) === 1 }
  digest(enc) { const b = new Uint8Array(64); let n = 0; if (this.#c) { const ok = X.HMAC_Final(this.#c, b, out8); X.HMAC_CTX_free(this.#c); this.#c = 0; if (!ok) bad('Failed to finalize HMAC'); n = int(out8) } return N.encoded(b.slice(0, n), enc === undefined || enc === null ? 'buffer' : normal(enc)) }
}

// ---- Ciphers.
const MODE = { 0: 'stream', 1: 'ecb', 2: 'cbc', 3: 'cfb', 4: 'ofb', 5: 'ctr', 6: 'gcm', 7: 'ccm', 0x10001: 'xts', 0x10002: 'wrap', 0x10003: 'ocb', 0x10004: 'siv' };
const GCM = 6, CCM = 7, OCB = 0x10003, WRAP = 0x10002, CHACHA = 1018;
const cipherNamed = (name) => X.EVP_get_cipherbyname(name), modeOf = (c) => X.EVP_CIPHER_get_mode(c), aead = (c) => { const m = modeOf(c); return m === GCM || m === CCM || m === OCB || X.EVP_CIPHER_get_nid(c) === CHACHA };
const goodTag = (n) => n === 4 || n === 8 || n >= 12 && n <= 16;
class CipherBase {
  #c = 0; #enc; #cipher; #mode; #aead = false; #tagLen = -1; #tagState = 0; #tag = null; #maxMessage = 0; #failed = false;
  constructor(encrypt) { this.#enc = encrypt === true; N.hide(this) }
  init(name, password, tagLen) {
    const c = cipherNamed(name); if (!c) { clear(); fail('UNKNOWN_CIPHER') } const p = N.bytes(password), key = new Uint8Array(64), iv = new Uint8Array(16);
    const n = X.EVP_BytesToKey(c, X.EVP_md5(), null, data(p), p.length, 1, key, iv); this.#start(name, c, key.subarray(0, n), iv.slice(0, X.EVP_CIPHER_get_iv_length(c)), tagLen);
  }
  initiv(name, keyArg, ivArg, tagLen) {
    const key = secretBytes(keyArg), c = cipherNamed(name); if (!c) { clear(); fail('UNKNOWN_CIPHER') }
    const iv = ivArg === null ? new Uint8Array(0) : N.bytes(ivArg), want = X.EVP_CIPHER_get_iv_length(c), a = aead(c);
    if (!iv.length && want) fail('INVALID_IV'); if (!a && iv.length && iv.length !== want) fail('INVALID_IV'); if (X.EVP_CIPHER_get_nid(c) === CHACHA && iv.length > 12) fail('INVALID_IV');
    this.#start(name, c, key, iv, tagLen);
  }
  #start(name, c, key, iv, tagLen) {
    const x = this.#c = X.EVP_CIPHER_CTX_new(), enc = this.#enc ? 1 : 0, mode = this.#mode = modeOf(c); this.#cipher = c; this.#aead = aead(c);
    if (mode === WRAP) X.EVP_CIPHER_CTX_set_flags(x, 1);
    if (X.EVP_CipherInit_ex(x, c, null, null, null, enc) !== 1) bad('Failed to initialize cipher');
    if (this.#aead) {
      if (X.EVP_CIPHER_CTX_ctrl(x, 9, iv.length, null) <= 0) { clear(); fail('INVALID_IV') }
      if (mode === GCM) { if (tagLen !== -1) { if (!goodTag(tagLen)) fail('INVALID_AUTH_TAG', `Invalid authentication tag length: ${tagLen}`); this.#tagLen = tagLen } }
      else {
        if (tagLen === -1) { if (X.EVP_CIPHER_get_nid(c) === CHACHA) tagLen = 16; else fail('INVALID_AUTH_TAG', `authTagLength required for ${name}`) }
        if (X.EVP_CIPHER_CTX_ctrl(x, 0x11, tagLen, null) <= 0) { clear(); fail('INVALID_AUTH_TAG', `Invalid authentication tag length: ${tagLen}`) } this.#tagLen = tagLen;
        if (mode === CCM) this.#maxMessage = iv.length === 12 ? 16777215 : iv.length === 13 ? 65535 : 2147483647;
      }
    }
    if (X.EVP_CIPHER_CTX_set_key_length(x, key.length) <= 0) { clear(); X.EVP_CIPHER_CTX_free(x); this.#c = 0; fail('INVALID_KEYLEN') }
    if (X.EVP_CipherInit_ex(x, null, null, data(key), iv.length ? iv : null, enc) !== 1) bad('Failed to initialize cipher');
  }
  #passTag() { if (this.#tagState === 1) { if (X.EVP_CIPHER_CTX_ctrl(this.#c, 0x11, this.#tagLen, this.#tag) <= 0) return false; this.#tagState = 2 } return true }
  update(d, enc) {
    const b = decode(d, enc); const wrong = () => bad('Trying to add data in unsupported state'); if (!this.#c || b.length > 2147483647 - 16) wrong();
    if (this.#mode === CCM && b.length > this.#maxMessage) fail('INVALID_MESSAGELEN');
    if (!this.#enc && this.#aead) this.#passTag();
    let room = b.length + X.EVP_CIPHER_CTX_get_block_size(this.#c);
    if (this.#enc && this.#mode === WRAP) { if (X.EVP_CipherUpdate(this.#c, null, out8, data(b), b.length) !== 1) { clear(); wrong() } room = Math.max(room, int(out8)) }
    const o = new Uint8Array(Math.max(1, room)); clearOut(out8); const ok = X.EVP_CipherUpdate(this.#c, o, out8, data(b), b.length) === 1, r = N.buffer(o.slice(0, Math.max(0, int(out8))));
    if (!ok) { clear(); if (!this.#enc && this.#mode === CCM) { this.#failed = true; return N.buffer(new Uint8Array(0)) } wrong() } return r;
  }
  final() {
    if (!this.#c) fail('INVALID_STATE'); let ok, o = new Uint8Array(0);
    if (!this.#enc && this.#aead) this.#passTag();
    if (!this.#enc && this.#mode === CCM) ok = !this.#failed;
    else {
      const b = new Uint8Array(32); clearOut(out8); ok = X.EVP_CipherFinal_ex(this.#c, b, out8) === 1; if (ok) o = b.slice(0, int(out8));
      if (ok && this.#enc && this.#aead) { if (this.#tagLen === -1) this.#tagLen = 16; this.#tag = new Uint8Array(16); ok = X.EVP_CIPHER_CTX_ctrl(this.#c, 0x10, this.#tagLen, this.#tag) === 1 }
    }
    const e = ok ? 0 : nextError(); X.EVP_CIPHER_CTX_free(this.#c); this.#c = 0;
    if (!ok) throw cryptoError(e, this.#aead ? 'Unsupported state or unable to authenticate data' : 'Unsupported state'); return N.buffer(o);
  }
  setAutoPadding(on = true) { return this.#c ? X.EVP_CIPHER_CTX_set_padding(this.#c, on === true ? 1 : 0) === 1 : false }
  getAuthTag() { return this.#c || !this.#enc || this.#tagLen === -1 || !this.#tag ? undefined : N.buffer(this.#tag.slice(0, this.#tagLen)) }
  setAuthTag(t) {
    if (!this.#c || !this.#aead || this.#enc || this.#tagState) return false; const b = N.bytes(t), n = b.length;
    if (!(this.#mode === GCM ? (this.#tagLen === -1 || this.#tagLen === n) && goodTag(n) : this.#tagLen === n)) fail('INVALID_AUTH_TAG', `Invalid authentication tag length: ${n}`);
    if (this.#mode === GCM && this.#tagLen === -1 && n !== 16 && N.option('--pending-deprecation')) N.process.emitWarning('Using AES-GCM authentication tags of less than 128 bits without specifying the authTagLength option when initializing decryption is deprecated.', 'DeprecationWarning', 'DEP0182');
    this.#tagLen = n; this.#tagState = 1; this.#tag = new Uint8Array(16); this.#tag.set(b); return true;
  }
  setAAD(d, plain) {
    if (!this.#c || !this.#aead) return false; const b = N.bytes(d);
    try { if (this.#mode === CCM) { if (plain < 0) throw N.codeError(T, 'ERR_MISSING_ARGS', 'options.plaintextLength required for CCM mode with AAD'); if (plain > this.#maxMessage) fail('INVALID_MESSAGELEN'); if (!this.#enc && !this.#passTag()) return false; if (X.EVP_CipherUpdate(this.#c, null, out8, null, plain) !== 1) return false } return X.EVP_CipherUpdate(this.#c, null, out8, data(b), b.length) === 1 } finally { clear() }
  }
}
const cipherInfo = (info, which, keyLen, ivLen) => {
  const c = typeof which === 'string' ? cipherNamed(which) : X.EVP_get_cipherbyname(cstr(X.OBJ_nid2sn(which)) ?? ''); clear(); if (!c) return; const mode = modeOf(c); let iv = X.EVP_CIPHER_get_iv_length(c), key = X.EVP_CIPHER_get_key_length(c);
  if (keyLen !== undefined || ivLen !== undefined) {
    const x = X.EVP_CIPHER_CTX_new(); try { if (X.EVP_CipherInit_ex(x, c, null, null, null, 1) !== 1) return;
      if (keyLen !== undefined) { if (X.EVP_CIPHER_CTX_set_key_length(x, keyLen) <= 0) return; key = keyLen }
      if (ivLen !== undefined) { if (mode === CCM) { if (ivLen < 7 || ivLen > 13) return } else if (mode === GCM || mode === OCB) { if (X.EVP_CIPHER_CTX_ctrl(x, 9, ivLen, null) <= 0) return } else if (ivLen !== iv) return; iv = ivLen } } finally { X.EVP_CIPHER_CTX_free(x); clear() }
  }
  if (MODE[mode]) info.mode = MODE[mode]; const nid = X.EVP_CIPHER_get_nid(c); info.name = cstr(X.OBJ_nid2sn(nid)); info.nid = nid; if (mode) info.blockSize = X.EVP_CIPHER_get_block_size(c); if (iv) info.ivLength = iv; info.keyLength = key; return info;
};

// ---- Keys.
const [SECRET, PUBLIC, PRIVATE] = [0, 1, 2], [PKCS1, PKCS8, SPKI, SEC1] = [0, 1, 2, 3], [DER, PEM, JWK] = [0, 1, 2];
const ID = { 6: 'rsa', 912: 'rsa-pss', 116: 'dsa', 28: 'dh', 920: 'dhx', 408: 'ec', 1087: 'ed25519', 1088: 'ed448', 1034: 'x25519', 1035: 'x448' };
const idOf = (k) => X.EVP_PKEY_get_id(k);
let inside, put, ofNative;
class KeyObjectHandle {
  #k = null;
  static { inside = (h) => #k in h ? h.#k : ofNative(h); put = (h, k) => { h.#k = k; return h } }
  constructor() { N.hide(this) }
  init(type, d, format, enc, pass) {
    if (type === SECRET) this.#k = { type, key: N.bytes(d).slice() };
    else if (type === PUBLIC) this.#k = { type, key: publicOrPrivate([d, format, enc, pass], 0).key }; else this.#k = privateKey([d, format, enc, pass], 0);
    clear();
  }
  getSymmetricKeySize() { return this.#k.key.length } getAsymmetricKeyType() { const n = ID[idOf(this.#k.key)]; return n === 'dhx' ? 'dh' : n }
  checkEcKeyData() { const c = X.EVP_PKEY_CTX_new(this.#k.key, null), r = this.#k.type === PRIVATE ? X.EVP_PKEY_check(c) : X.EVP_PKEY_public_check(c); X.EVP_PKEY_CTX_free(c); clear(); return r === 1 }
  export(format, type, cipher, pass) { const k = this.#k; if (k.type === SECRET) return N.buffer(k.key.slice()); return k.type === PUBLIC ? writePublic(k.key, format, type) : writePrivate(k.key, format, type, cipher === undefined || cipher === null ? undefined : cipher, pass) }
  exportJwk(o, pss) { return toJwk(this.#k, o, pss) }
  initECRaw(name, raw) {
    const nid = nidOf(String(name)); const ec = nid ? X.EC_KEY_new_by_curve_name(nid) : 0; if (!ec) { clear(); return false } const b = N.bytes(raw), g = X.EC_KEY_get0_group(ec), p = X.EC_POINT_new(g);
    try { if (X.EC_POINT_oct2point(g, p, data(b), b.length, null) !== 1 || X.EC_KEY_set_public_key(ec, p) !== 1) return false; const k = X.EVP_PKEY_new(); X.EVP_PKEY_set1_EC_KEY(k, ec); this.#k = { type: PUBLIC, key: k }; return true } finally { X.EC_POINT_free(p); X.EC_KEY_free(ec); clear() }
  }
  initEDRaw(name, raw, type) { const nid = curveNid(String(name)), b = N.bytes(raw), k = X[type === PRIVATE ? 'EVP_PKEY_new_raw_private_key' : 'EVP_PKEY_new_raw_public_key'](nid, null, data(b), b.length); clear(); if (!k) return false; this.#k = { type, key: k }; return true }
  initJwk(j, curve) { try { this.#k = fromJwk(j, curve) } finally { clear() } return this.#k.type }
  keyDetail(o) { return detail(this.#k, o) }
  equals(h) { const a = this.#k, b = h.#k; if (a.type !== b.type) return false; if (a.type === SECRET) return a.key.length === b.key.length && a.key.every((x, i) => x === b.key[i]); const r = X.EVP_PKEY_eq(a.key, b.key); clear(); if (r === -2) fail('UNSUPPORTED_OPERATION'); return r === 1 }
}
N.keyData = (h) => { const k = inside(h); if (k.type !== SECRET) X.EVP_PKEY_up_ref(k.key); return { type: k.type, key: k.key } }; N.keyFrom = (k) => put(new KeyObjectHandle(), k); Object.defineProperty(KeyObjectHandle.prototype, N.kBlob, { value: true });
N.keyInside = inside; N.newKeyHandle = (k) => put(new KeyObjectHandle(), k); N.KeyObjectHandle = KeyObjectHandle;
const isHandle = (h) => typeof h === 'object' && h !== null && h instanceof KeyObjectHandle;
const secretBytes = (v) => isHandle(v) ? inside(v).key : N.bytes(v);
const wrapKey = (type, key) => put(new KeyObjectHandle(), { type, key });
const passOf = (p) => { if (p === undefined || p === null) return null; const b = N.bytes(p), z = new Uint8Array(b.length + 1); z.set(b); return z };
const missingPass = () => { clear(); throw N.codeError(T, 'ERR_MISSING_PASSPHRASE', 'Passphrase required for encrypted key') };
const parsePrivate = (raw, format, type, passArg) => {
  const pass = passOf(passArg), b = N.bytes(raw), done = (k) => { const e = peekError(); if (e || !k) { if (k) X.EVP_PKEY_free(k); throw cryptoError(e, 'Failed to read private key') } return { type: PRIVATE, key: k } }; clear();
  const locked = format === PEM ? /-----BEGIN ENCRYPTED PRIVATE KEY-----|Proc-Type: *4,ENCRYPTED/.test(N.text(b, 0, b.length, 4)) : type === PKCS8 && encryptedInfo(b);
  if (locked && pass === null) { if (format !== PEM) missingPass(); raise(15, 0x80109); raise(15, 0x80109); raise(9, 104); done(0) } if (locked && pass.length > 1025) { raise(9, 104); done(0) }
  if (format === PEM) return done(withBio(b, (o) => X.PEM_read_bio_PrivateKey(o, null, null, pass ?? NIL)));
  const p = () => { const v = N.view(8); v.dv.setBigUint64(0, BigInt(N.addr(b)), true); return v };
  if (type === PKCS1) { const v = p(); return done(X.d2i_PrivateKey(6, null, v, b.length)) } if (type === SEC1) { const v = p(); return done(X.d2i_PrivateKey(408, null, v, b.length)) }
  if (locked) return done(withBio(b, (o) => X.d2i_PKCS8PrivateKey_bio(o, null, null, pass)));
  const info = withBio(b, (o) => X.d2i_PKCS8_PRIV_KEY_INFO_bio(o, null)); if (!info) done(0); const k = X.EVP_PKCS82PKEY(info); X.PKCS8_PRIV_KEY_INFO_free(info); return done(k);
};
// A sequence that starts with a sequence is the encrypted kind.
const asnBody = (b) => { if (b.length < 2 || b[0] !== 0x30) return -1; let n = b[1], at = 2; if (n & 0x80) at += n & 0x7f; return at < b.length ? at : -1 };
const encryptedInfo = (b) => { const at = asnBody(b); return at >= 0 && b[at] !== 2 };
const rsaPrivate = (b) => { const at = asnBody(b); return at >= 0 && b[at] === 2 && b[at + 1] === 1 && (b[at + 2] === 0 || b[at + 2] === 1) };
const readPublic = (raw, format, type) => {
  const done = (k) => { if (!k) { throw cryptoError(peekError(), 'Failed to read asymmetric key') } return { type: PUBLIC, key: k } }; clear();
  const from = (f, at, n) => { const v = N.view(8); v.dv.setBigUint64(0, BigInt(at), true); return f(v, n) };
  const d2iKey = (v, n) => X.d2i_PUBKEY(null, v, n), d2iRSA = (v, n) => X.d2i_PublicKey(6, null, v, n), d2iCert = (v, n) => { const c = X.d2i_X509(null, v, n); if (!c) return 0; const k = X.X509_get_pubkey(c); X.X509_free(c); return k };
  if (format === PEM) {
    for (const [name, f] of [['PUBLIC KEY', d2iKey], ['RSA PUBLIC KEY', d2iRSA], ['CERTIFICATE', d2iCert]]) {
      const l = N.view(8), h = N.view(8), ok = withBio(raw, (o) => X.PEM_bytes_read_bio(h, l, null, name, o, null, NIL)); if (ok !== 1) { clear(); continue }
      const at = ptr(h), k = from(f, at, ptr(l)); X.CRYPTO_free(at, null, 0); return done(k);
    } return null;
  }
  const k = from(type === PKCS1 ? d2iRSA : d2iKey, N.addr(raw), raw.length); return raw.length < 0 ? null : done(k);
};
// Four arguments that are a key: bytes with their format, type and passphrase, or a handle.
const privateKey = (a, i) => { if (isHandle(a[i])) return inside(a[i]); return parsePrivate(a[i], a[i + 1] ?? PEM, a[i + 2], a[i + 3]) };
const publicOrPrivate = (a, i) => {
  if (isHandle(a[i])) return inside(a[i]); const b = N.bytes(a[i]), format = a[i + 1] ?? PEM, type = a[i + 2];
  if (format === PEM) return readPublic(b, format) ?? parsePrivate(b, format, type, a[i + 3]);
  if (type === SPKI || type === PKCS1 && !rsaPrivate(b)) return readPublic(b, format, type); return parsePrivate(b, format, type, a[i + 3]);
};
const shown = (b, format) => format === PEM ? N.text(b, 0, b.length) : N.buffer(b);
const get0 = (kind, k) => X[`EVP_PKEY_get0_${kind}`](k);
const writePublic = (k, format, type) => { const b = memBio((o) => type === PKCS1 ? (format === PEM ? X.PEM_write_bio_RSAPublicKey(o, get0('RSA', k)) : X.i2d_RSAPublicKey_bio(o, get0('RSA', k))) === 1 : (format === PEM ? X.PEM_write_bio_PUBKEY(o, k) : X.i2d_PUBKEY_bio(o, k)) === 1); if (!b) bad('Failed to encode public key'); return shown(b, format) };
const writePrivate = (k, format, type, cipher, passArg) => {
  let c = 0, pass = null, n = 0; if (cipher !== undefined) { c = cipherNamed(cipher); if (!c) { clear(); fail('UNKNOWN_CIPHER') } pass = passOf(passArg); n = pass.length - 1 }
  const b = memBio((o) => { switch (type) {
    case PKCS1: return (format === PEM ? X.PEM_write_bio_RSAPrivateKey(o, get0('RSA', k), c, pass, n, null, null) : X.i2d_RSAPrivateKey_bio(o, get0('RSA', k))) === 1;
    case SEC1: return (format === PEM ? X.PEM_write_bio_ECPrivateKey(o, get0('EC_KEY', k), c, pass, n, null, null) : X.i2d_ECPrivateKey_bio(o, get0('EC_KEY', k))) === 1;
    default: return (format === PEM ? X.PEM_write_bio_PKCS8PrivateKey(o, k, c, pass, n, null, null) : X.i2d_PKCS8PrivateKey_bio(o, k, c, pass, n, null, null)) === 1;
  } }); if (!b) bad('Failed to encode private key'); return shown(b, format);
};
const three = (f, ...a) => { const l = a.map(() => N.view(8)); f(...l); return l.map((v) => ptr(v)) };
const rsaParts = (k) => { const r = get0('RSA', k); return [...three((a, b, c) => X.RSA_get0_key(r, a, b, c), 0, 0, 0), ...three((a, b) => X.RSA_get0_factors(r, a, b), 0, 0), ...three((a, b, c) => X.RSA_get0_crt_params(r, a, b, c), 0, 0, 0)] };
const raw = (k, priv) => { const f = X[priv ? 'EVP_PKEY_get_raw_private_key' : 'EVP_PKEY_get_raw_public_key'], n = N.view(8); if (f(k, null, n) !== 1) { clear(); return null } const b = new Uint8Array(ptr(n)); return f(k, b, n) === 1 ? b : null };
const curves = { 415: 'P-256', 714: 'secp256k1', 715: 'P-384', 716: 'P-521' }, okp = { 1087: 'Ed25519', 1088: 'Ed448', 1034: 'X25519', 1035: 'X448' };
const toJwk = (k, o, pss) => {
  if (k.type === SECRET) { o.kty = 'oct'; o.k = b64u(k.key); return o } const id = idOf(k.key);
  if (id === 6 || id === 912 && pss) { const [n, e, d, p, q, dp, dq, qi] = rsaParts(k.key); o.kty = 'RSA'; const w = (name, v) => o[name] = b64u(bnOut(v)); w('n', n); w('e', e); if (k.type === PRIVATE) { w('d', d); w('p', p); w('q', q); w('dp', dp); w('dq', dq); w('qi', qi) } return o }
  if (id === 408) {
    const ec = get0('EC_KEY', k.key), g = X.EC_KEY_get0_group(ec), size = Math.ceil(X.EC_GROUP_get_degree(g) / 8), x = X.BN_new(), y = X.BN_new(); if (X.EC_POINT_get_affine_coordinates(g, X.EC_KEY_get0_public_key(ec), x, y, null) !== 1) bad('Failed to get elliptic-curve point coordinates');
    o.kty = 'EC'; o.x = b64u(bnOut(x, size)); o.y = b64u(bnOut(y, size)); X.BN_free(x); X.BN_free(y); const nid = X.EC_GROUP_get_curve_name(g); if (!curves[nid]) fail('JWK_UNSUPPORTED_CURVE', `Unsupported JWK EC curve: ${cstr(X.OBJ_nid2sn(nid))}.`); o.crv = curves[nid]; if (k.type === PRIVATE) o.d = b64u(bnOut(X.EC_KEY_get0_private_key(ec), size)); return o;
  }
  if (okp[id]) { o.crv = okp[id]; if (k.type === PRIVATE) o.d = b64u(raw(k.key, true)); o.x = b64u(raw(k.key, false)); o.kty = 'OKP'; return o }
  fail('JWK_UNSUPPORTED_KEY_TYPE');
};
const fromJwk = (j, curve) => {
  if (typeof j.kty !== 'string') fail('INVALID_JWK');
  if (j.kty === 'oct') { if (typeof j.k !== 'string') fail('INVALID_JWK', 'Invalid JWK secret key format'); return { type: SECRET, key: unb64(j.k) } }
  if (j.kty === 'RSA') {
    const no = () => fail('INVALID_JWK', 'Invalid JWK RSA key'), str = (v) => typeof v === 'string'; if (!str(j.n) || !str(j.e) || j.d !== undefined && !str(j.d)) no(); const r = X.RSA_new(), d = j.d; if (!X.RSA_set0_key(r, b64bn(j.n), b64bn(j.e), null)) no();
    if (d !== undefined) { if (![j.p, j.q, j.dp, j.dq, j.qi].every(str)) no(); if (!X.RSA_set0_key(r, null, null, b64bn(d)) || !X.RSA_set0_factors(r, b64bn(j.p), b64bn(j.q)) || !X.RSA_set0_crt_params(r, b64bn(j.dp), b64bn(j.dq), b64bn(j.qi))) no() }
    const k = X.EVP_PKEY_new(); X.EVP_PKEY_set1_RSA(k, r); X.RSA_free(r); return { type: d === undefined ? PUBLIC : PRIVATE, key: k };
  }
  if (j.kty === 'EC') {
    const nid = nidOf(String(curve)); if (!nid) fail('INVALID_CURVE'); const no = () => fail('INVALID_JWK', 'Invalid JWK EC key'); const { x, y, d } = j; if (typeof x !== 'string' || typeof y !== 'string' || d !== undefined && typeof d !== 'string') no();
    const ec = X.EC_KEY_new_by_curve_name(nid); if (!ec) no(); if (X.EC_KEY_set_public_key_affine_coordinates(ec, b64bn(x), b64bn(y)) !== 1) no(); if (d !== undefined && X.EC_KEY_set_private_key(ec, b64bn(d)) !== 1) no(); const k = X.EVP_PKEY_new(); X.EVP_PKEY_set1_EC_KEY(k, ec); X.EC_KEY_free(ec); return { type: d === undefined ? PUBLIC : PRIVATE, key: k };
  }
  fail('INVALID_JWK', `${j.kty} is not a supported JWK key type`);
};
const algorName = (alg) => { const o = N.view(8); X.X509_ALGOR_get0(o, null, null, alg); return X.OBJ_obj2nid(ptr(o)) };
const detail = (k, o) => {
  if (k.type === SECRET) { o.length = k.key.length * 8; return o } const id = idOf(k.key);
  switch (id) {
    case 6: case 912: {
      const [n, e] = rsaParts(k.key); o.modulusLength = X.BN_num_bits(n); o.publicExponent = bnOut(e).buffer;
      if (id === 912) { const s = X.RSA_get0_pss_params(get0('RSA', k.key)); if (s) { const hash = peekPtr(s, 0), mgf = peekPtr(s, 8), salt = peekPtr(s, 16), mask = peekPtr(s, 32), ln = (nid) => cstr(X.OBJ_nid2ln(nid)); o.hashAlgorithm = ln(hash ? algorName(hash) : 64); if (!mgf || algorName(mgf) === 911) o.mgf1HashAlgorithm = ln(mask ? algorName(mask) : 64); o.saltLength = salt ? X.ASN1_INTEGER_get(salt) : 20 } }
      return o;
    }
    case 116: { const [p, q] = three((a, b, c) => X.DSA_get0_pqg(get0('DSA', k.key), a, b, c), 0, 0, 0); o.modulusLength = X.BN_num_bits(p); o.divisorLength = X.BN_num_bits(q); return o }
    case 408: o.namedCurve = cstr(X.OBJ_nid2sn(X.EC_GROUP_get_curve_name(X.EC_KEY_get0_group(get0('EC_KEY', k.key))))); return o;
    case 28: case 920: return o;
  }
  fail('INVALID_KEYTYPE');
};
const encodedKey = (k, type, format, enc, cipher, pass) => { if (format === undefined || format === null) return wrapKey(type, k); if (format === JWK) return toJwk({ type, key: k }, {}, false); return type === PUBLIC ? writePublic(k, format, enc) : writePrivate(k, format, enc, cipher ?? undefined, pass) };

// ---- Signatures.
const signErrors = { init: 'EVP_SignInit_ex failed', update: 'EVP_SignUpdate failed', priv: 'PEM_read_bio_PrivateKey failed', pub: 'PEM_read_bio_PUBKEY failed' };
const signFail = (what) => { const e = nextError(); if (e) throw cryptoError(e); fail('OPERATION_FAILED', signErrors[what]) };
const oneShot = (k) => { const i = idOf(k); return i === 1087 || i === 1088 }, isRSA = (k) => { const i = idOf(k); return i === 6 || i === 19 || i === 912 }, defaultPad = (k) => idOf(k) === 912 ? 6 : 1;
const rsaOptions = (k, c, pad, salt) => { if (!isRSA(k)) return true; if (X.EVP_PKEY_CTX_set_rsa_padding(c, pad) <= 0) return false; return !(pad === 6 && salt !== undefined && X.EVP_PKEY_CTX_set_rsa_pss_saltlen(c, salt) <= 0) };
const sizeRS = (k) => { const i = X.EVP_PKEY_get_base_id(k); if (i === 116) { const [, q] = three((a, b, c) => X.DSA_get0_pqg(get0('DSA', k), a, b, c), 0, 0, 0); return Math.ceil(X.BN_num_bits(q) / 8) } if (i === 408) return Math.ceil(X.EC_GROUP_order_bits(X.EC_KEY_get0_group(get0('EC_KEY', k))) / 8); return 0 };
const toP1363 = (k, sig) => { const n = sizeRS(k); if (!n) return sig; const v = N.view(8); v.dv.setBigUint64(0, BigInt(N.addr(sig)), true); const s = X.d2i_ECDSA_SIG(null, v, sig.length); if (!s) return sig; const o = new Uint8Array(2 * n); const a = X.BN_bn2binpad(X.ECDSA_SIG_get0_r(s), o, n) > 0, b = X.BN_bn2binpad(X.ECDSA_SIG_get0_s(s), o.subarray(n), n) > 0; X.ECDSA_SIG_free(s); return a && b ? o : sig };
const toDER = (k, sig) => { const n = sizeRS(k); if (!n) return sig; if (sig.length !== 2 * n) return null; const s = X.ECDSA_SIG_new(); X.ECDSA_SIG_set0(s, bnOf(sig.slice(0, n)), bnOf(sig.slice(n))); const o = der((p) => X.i2d_ECDSA_SIG(s, p)); X.ECDSA_SIG_free(s); return o };
class SignBase {
  _c = 0; constructor() { N.hide(this) }
  init(name) { const md = digestNamed(name); if (!md) { clear(); fail('INVALID_DIGEST') } const c = X.EVP_MD_CTX_new(); if (X.EVP_DigestInit_ex(c, md, null) !== 1) { X.EVP_MD_CTX_free(c); signFail('init') } this._c = c }
  update(d, enc) { if (!this._c) fail('INVALID_STATE', 'Not initialised'); const b = decode(d, enc); if (X.EVP_DigestUpdate(this._c, data(b), b.length) !== 1) signFail('update') }
  _digest() { if (!this._c) fail('INVALID_STATE', 'Not initialised'); const c = this._c, b = new Uint8Array(64), md = X.EVP_MD_CTX_get0_md(c); this._c = 0; const ok = X.EVP_DigestFinal_ex(c, b, out8) === 1; return ok ? [b.slice(0, int(out8)), md] : null }
}
class Sign extends SignBase {
  sign(d, format, type, pass, pad, salt, enc) {
    try { const k = privateKey([d, format, type, pass], 0).key; if (oneShot(k)) fail('UNSUPPORTED_OPERATION'); const g = this._digest(); if (!g) signFail('priv');
      const c = X.EVP_PKEY_CTX_new(k, null), size = X.EVP_PKEY_get_size(k), o = new Uint8Array(size), n = N.view(8); n.dv.setUint32(0, size, true);
      const ok = c && X.EVP_PKEY_sign_init(c) > 0 && rsaOptions(k, c, pad ?? defaultPad(k), salt) && X.EVP_PKEY_CTX_set_signature_md(c, g[1]) > 0 && X.EVP_PKEY_sign(c, o, n, g[0], g[0].length) > 0; X.EVP_PKEY_CTX_free(c); if (!ok) signFail('priv');
      const s = o.slice(0, ptr(n)); return N.buffer(enc === 1 ? toP1363(k, s) : s) } finally { clear() }
  }
}
class Verify extends SignBase {
  verify(d, format, type, pass, sigArg, pad, salt, enc) {
    try { const k = publicOrPrivate([d, format, type, pass], 0).key; if (oneShot(k)) fail('UNSUPPORTED_OPERATION'); let s = N.bytes(sigArg); if (enc === 1) { s = toDER(k, s); if (!s) fail('OPERATION_FAILED', 'Malformed signature') } const g = this._digest(); if (!g) signFail('pub');
      const c = X.EVP_PKEY_CTX_new(k, null); let r = false; if (c) { const i = X.EVP_PKEY_verify_init(c); if (i > 0 && rsaOptions(k, c, pad ?? defaultPad(k), salt) && X.EVP_PKEY_CTX_set_signature_md(c, g[1]) > 0) r = X.EVP_PKEY_verify(c, data(s), s.length, g[0], g[0].length) === 1; else { X.EVP_PKEY_CTX_free(c); signFail('pub') } X.EVP_PKEY_CTX_free(c) } return r } finally { clear() }
  }
}

// ---- Work that can be done on the side.
const Job = (name, provider, setup, work, fallback = 'Deriving bits failed') => ({ [name]: class extends N.AsyncWrap {
  #mode; #work;
  constructor(mode, ...a) { const w = setup(a, mode); super(typeof provider === 'function' ? provider(a) : provider, mode === 1); this.#mode = mode; this.#work = () => work(w, mode, this); N.hide(this) }
  #do() { clear(); let r; try { r = this.#work() } catch (e) { if (e === FAILED) { const l = capture(); return [jobError(l, FAILED.why ?? fallback), undefined] } throw e } finally { clear() } return [undefined, r] }
  run() { if (this.#mode === 1) return this.#do(); N.requests.add(this); const over = N.traceWork('crypto'); N.work(() => { N.requests.delete(this); let r; try { r = over ? over(() => this.#do()) : this.#do() } catch (e) { r = [e] } N.callback(this, 'ondone', ...r); N.gone(this) }) }
} })[name];
const FAILED = { why: undefined }, no = (why) => { FAILED.why = why; throw FAILED };
const ab = (b) => b.byteLength === b.buffer.byteLength ? b.buffer : b.slice().buffer;
const copyOf = (v) => N.bytes(v).slice();
const RandomBytesJob = Job('RandomBytesJob', P.RANDOMBYTESREQUEST, ([b, offset, size]) => { const u = ArrayBuffer.isView(b) ? new Uint8Array(b.buffer, b.byteOffset, b.byteLength) : new Uint8Array(b); return u.subarray(offset, offset + size) }, (u) => { if (u.length && X.RAND_bytes(u, u.length) !== 1) no() });
const RandomPrimeJob = Job('RandomPrimeJob', P.RANDOMPRIMEREQUEST, ([bits, safe, add, rem]) => {
  const a = add === undefined ? 0 : bnOf(N.bytes(add)), r = rem === undefined ? 0 : bnOf(N.bytes(rem)); if (a) { if (X.BN_num_bits(a) > bits) range('invalid options.add'); if (r && X.BN_cmp(a, r) <= 0) range('invalid options.rem') } return { bits, safe, a, r };
}, ({ bits, safe, a, r }) => { const n = X.BN_new(); if (!X.BN_generate_prime_ex(n, bits, safe ? 1 : 0, a, r, null)) no(); const b = bnOut(n, Math.ceil(bits / 8)); X.BN_free(n); return b.buffer });
const CheckPrimeJob = Job('CheckPrimeJob', P.CHECKPRIMEREQUEST, ([c, checks]) => { clear(); const n = bnOf(N.bytes(c)); if (!n) throw cryptoError(nextError()); return { n, checks } }, ({ n, checks }) => { const r = X.BN_is_prime_ex(n, checks, null, null); X.BN_free(n); if (r < 0) no(); return r === 1 });
const HashJob = Job('HashJob', P.HASHREQUEST, ([name, d, len]) => ({ md: mustDigest(name), d: copyOf(d), len }), ({ md, d, len }) => { const h = digestBytes(md, d); return ab(len === undefined ? h : h.slice(0, len / 8)) });
const PBKDF2Job = Job('PBKDF2Job', P.PBKDF2REQUEST, ([pass, salt, iterations, length, digest]) => { const md = digestNamed(digest); if (!md) fail('INVALID_DIGEST', `Invalid digest: ${digest}`); return { pass: copyOf(pass), salt: copyOf(salt), iterations, length, md } }, ({ pass, salt, iterations, length, md }) => { if (!length) return new ArrayBuffer(0); const o = new Uint8Array(length); if (X.PKCS5_PBKDF2_HMAC(data(pass), pass.length, data(salt), salt.length, iterations, md, length, o) !== 1) no(); return o.buffer });
const ScryptJob = Job('ScryptJob', P.SCRYPTREQUEST, ([pass, salt, n, r, p, maxmem, length]) => {
  clear(); if (X.EVP_PBE_scrypt(null, 0, null, 0, n, r, p, maxmem, null, 0) !== 1) { const e = X.ERR_peek_last_error() >>> 0; clear(); fail('INVALID_SCRYPT_PARAMS', e ? `Invalid scrypt params: ${errorText(e, 256)}` : undefined) } return { pass: copyOf(pass), salt: copyOf(salt), n, r, p, maxmem, length };
}, ({ pass, salt, n, r, p, maxmem, length }) => { if (!length) return new ArrayBuffer(0); const o = new Uint8Array(length); if (X.EVP_PBE_scrypt(data(pass), pass.length, data(salt), salt.length, n, r, p, maxmem, o, length) !== 1) no(); return o.buffer });
const HKDFJob = Job('HKDFJob', P.DERIVEBITSREQUEST, ([hash, key, salt, info, length]) => { const md = digestNamed(hash); if (!md) fail('INVALID_DIGEST', `Invalid digest: ${hash}`); if (length > X.EVP_MD_get_size(md) * 255) fail('INVALID_KEYLEN'); return { md, key: inside(key).key, salt: copyOf(salt), info: copyOf(info), length } }, ({ md, key, salt, info, length }) => {
  const hmac = (k, ...parts) => { const c = X.HMAC_CTX_new(), o = new Uint8Array(64); if (!X.HMAC_Init_ex(c, data(k), k.length, md, null)) no(); for (const p of parts) X.HMAC_Update(c, data(p), p.length); X.HMAC_Final(c, o, out8); X.HMAC_CTX_free(c); return o.slice(0, int(out8)) };
  const size = X.EVP_MD_get_size(md), prk = hmac(salt.length ? salt : new Uint8Array(size), key), o = new Uint8Array(length); let t = new Uint8Array(0); for (let i = 1, at = 0; at < length; i++, at += size) { t = hmac(prk, t, info, new Uint8Array([i])); o.set(t.subarray(0, Math.min(size, length - at)), at) } return o.buffer;
});
const SecretKeyGenJob = Job('SecretKeyGenJob', P.KEYGENREQUEST, ([bits]) => bits, (bits) => { const b = new Uint8Array(Math.floor(bits / 8)); if (X.RAND_bytes(b, b.length) !== 1) no(); return wrapKey(SECRET, b) }, 'Key generation job failed');
const HmacJob = Job('HmacJob', P.SIGNREQUEST, ([mode, name, key, d, sig]) => ({ mode, md: mustDigest(name), key: inside(key).key, d: copyOf(d), sig: sig === undefined ? null : copyOf(sig) }), ({ mode, md, key, d, sig }) => { const o = new Uint8Array(64); if (!X.HMAC(md, data(key), key.length, data(d), d.length, o, out8)) no(); const r = o.slice(0, int(out8)); return mode === 0 ? r.buffer : sig.length > 0 && sig.length === r.length && X.CRYPTO_memcmp(r, sig, r.length) === 0 });
const SignJob = Job('SignJob', P.SIGNREQUEST, (a) => {
  try { const [mode] = a, key = (mode === 1 ? publicOrPrivate : privateKey)(a, 1).key, [, , , , , d, digest, salt, pad, enc, sig] = a; let md = 0; if (typeof digest === 'string') md = mustDigest(digest); let s = null; if (mode === 1) { s = N.bytes(sig); if (enc === 1 && !oneShot(key)) s = toDER(key, s) ?? new Uint8Array(0); else s = s.slice() } return { mode, key, d: copyOf(d), md, salt, pad, enc, s } } finally { clear() }
}, ({ mode, key, d, md, salt, pad, enc, s }, jobMode) => {
  const lose = (w) => { X.EVP_MD_CTX_free(c); if (jobMode === 1) signFail(w); no() }; const c = X.EVP_MD_CTX_new(), pc = N.view(8);
  if (!X[mode ? 'EVP_DigestVerifyInit' : 'EVP_DigestSignInit'](c, pc, md, null, key)) lose('init'); if (!rsaOptions(key, ptr(pc), pad ?? defaultPad(key), salt)) lose('priv');
  if (mode) { const r = X.EVP_DigestVerify(c, data(s), s.length, data(d), d.length) === 1; X.EVP_MD_CTX_free(c); return r }
  const n = N.view(8); if (!X.EVP_DigestSign(c, null, n, data(d), d.length)) lose('priv'); const o = new Uint8Array(ptr(n)); if (!X.EVP_DigestSign(c, o, n, data(d), d.length)) lose('priv'); X.EVP_MD_CTX_free(c); const r = o.slice(0, ptr(n)); return ab(enc === 1 && !oneShot(key) ? toP1363(key, r) : r);
});

// Making key pairs.
const pair = (name, setup) => Job(name, P.KEYPAIRGENREQUEST, (a) => { const [make, used] = setup(a), [pf, pt, sf, st, cipher, pass] = a.slice(used); if (typeof cipher === 'string' && !cipherNamed(cipher)) { clear(); fail('UNKNOWN_CIPHER') } return { make, pf, pt, sf, st, cipher, pass: pass === undefined || pass === null ? pass : copyOf(pass) } }, ({ make, pf, pt, sf, st, cipher, pass }) => {
  const c = make(); if (!c || X.EVP_PKEY_keygen_init(c) <= 0) no(); const init = make.after?.(c); if (init === false) no(); const k = N.view(8); if (X.EVP_PKEY_keygen(c, k) <= 0) no(); X.EVP_PKEY_CTX_free(c); const key = ptr(k); return [encodedKey(key, PUBLIC, pf, pt), encodedKey(key, PRIVATE, sf, st, cipher, pass)];
}, 'Key generation job failed');
const newCtx = (id) => X.EVP_PKEY_CTX_new_id(id, null), fromParams = (c) => { const p = N.view(8); if (X.EVP_PKEY_paramgen(c, p) <= 0) return 0; X.EVP_PKEY_CTX_free(c); return X.EVP_PKEY_CTX_new(ptr(p), null) };
const RsaKeyPairGenJob = pair('RsaKeyPairGenJob', ([variant, bits, exponent, hash, mgf, salt]) => {
  const pss = variant === 1; let md = 0, mm = 0; if (pss) { if (hash !== undefined) md = mustDigest(hash); if (mgf !== undefined) mm = mustDigest(mgf, 'MGF1 digest'); if (salt !== undefined && salt < 0) range('salt length is out of range') }
  const make = () => newCtx(pss ? 912 : 6); make.after = (c) => {
    if (X.EVP_PKEY_CTX_set_rsa_keygen_bits(c, bits) <= 0) return false; if (exponent !== 0x10001) { const e = X.BN_new(); X.BN_set_word(e, exponent); if (X.EVP_PKEY_CTX_set1_rsa_keygen_pubexp(c, e) <= 0) return false }
    if (pss) { if (md && X.EVP_PKEY_CTX_set_rsa_pss_keygen_md(c, md) <= 0) return false; let m = mm || md; if (m && X.EVP_PKEY_CTX_set_rsa_pss_keygen_mgf1_md(c, m) <= 0) return false; let s = salt; if (s === undefined && md) s = X.EVP_MD_get_size(md); if (s !== undefined && s >= 0 && X.EVP_PKEY_CTX_set_rsa_pss_keygen_saltlen(c, s) <= 0) return false }
  }; return [make, pss ? 6 : 3];
});
const DsaKeyPairGenJob = pair('DsaKeyPairGenJob', ([bits, divisor]) => [() => { const c = newCtx(116); if (!c || X.EVP_PKEY_paramgen_init(c) <= 0 || X.EVP_PKEY_CTX_set_dsa_paramgen_bits(c, bits) <= 0 || divisor !== -1 && X.EVP_PKEY_CTX_set_dsa_paramgen_q_bits(c, divisor) <= 0) return 0; return fromParams(c) }, 2]);
const EcKeyPairGenJob = pair('EcKeyPairGenJob', ([curve, enc]) => { const nid = curveNid(curve); if (!nid) fail('INVALID_CURVE'); return [() => { if (okp[nid]) return newCtx(nid); const c = newCtx(408); if (!c || X.EVP_PKEY_paramgen_init(c) <= 0 || X.EVP_PKEY_CTX_set_ec_paramgen_curve_nid(c, nid) <= 0 || X.EVP_PKEY_CTX_set_ec_param_enc(c, enc) <= 0) return 0; return fromParams(c) }, 2] });
const NidKeyPairGenJob = pair('NidKeyPairGenJob', ([id]) => [() => newCtx(id), 1]);
const groups = { modp1: 'BN_get_rfc2409_prime_768', modp2: 'BN_get_rfc2409_prime_1024', modp5: 'BN_get_rfc3526_prime_1536', modp14: 'BN_get_rfc3526_prime_2048', modp15: 'BN_get_rfc3526_prime_3072', modp16: 'BN_get_rfc3526_prime_4096', modp17: 'BN_get_rfc3526_prime_6144', modp18: 'BN_get_rfc3526_prime_8192' };
const groupPrime = (name) => { const g = groups[String(name).toLowerCase()]; if (!g) fail('UNKNOWN_DH_GROUP'); return X[g](null) };
const word = (n) => { const b = X.BN_new(); X.BN_set_word(b, n); return b };
const DhKeyPairGenJob = pair('DhKeyPairGenJob', ([a, b]) => {
  let prime, size, g, used = 2; if (typeof a === 'string') { prime = groupPrime(a); g = 2; used = 1 } else { if (typeof a === 'number') { size = a; if (size < 0) range('Invalid prime size') } else prime = bnOf(N.bytes(a)); g = b }
  return [() => { if (prime) { const dh = X.DH_new(); if (X.DH_set0_pqg(dh, prime, null, word(g)) !== 1) return 0; const k = X.EVP_PKEY_new(); X.EVP_PKEY_set1_DH(k, dh); return X.EVP_PKEY_CTX_new(k, null) } const c = newCtx(28); if (!c || X.EVP_PKEY_paramgen_init(c) <= 0 || X.EVP_PKEY_CTX_set_dh_paramgen_prime_len(c, size) <= 0 || X.EVP_PKEY_CTX_set_dh_paramgen_generator(c, g) <= 0) return 0; return fromParams(c) }, used];
});

// Writing keys for WebCrypto.
const exportJob = (name, write) => Job(name, P.KEYEXPORTREQUEST, ([format, key]) => ({ format, k: inside(key) }), ({ format, k }) => { const wrong = () => no('Invalid key type'); if (format === 1) { if (k.type !== PRIVATE) wrong(); const i = X.EVP_PKEY2PKCS8(k.key), b = i && memBio((o) => X.i2d_PKCS8_PRIV_KEY_INFO_bio(o, i) === 1); if (!b) no('Cipher job failed'); return ab(b) } if (format === 2 && k.type !== PUBLIC) wrong(); return write(format, k, wrong) }, 'Cipher job failed');
const spkiOut = (format, k) => { if (format !== 2) no(); return ab(N.bytes(writePublic(k.key, DER, SPKI))) };
const pointOut = (g, p, form = 4) => { const n = X.EC_POINT_point2oct(g, p, form, null, 0, null); if (!n) return null; const b = new Uint8Array(n); return X.EC_POINT_point2oct(g, p, form, b, n, null) ? b : null };
const ECKeyExportJob = exportJob('ECKeyExportJob', (format, k, wrong) => {
  if (idOf(k.key) !== 408) { if (format === 0) { const b = raw(k.key, k.type === PRIVATE); if (!b) wrong(); return b.buffer } return spkiOut(format, k) }
  const ec = get0('EC_KEY', k.key), g = X.EC_KEY_get0_group(ec), b = pointOut(g, X.EC_KEY_get0_public_key(ec)); if (format === 0) { if (k.type !== PUBLIC) wrong(); return b.buffer }
  const e2 = X.EC_KEY_new(); X.EC_KEY_set_group(e2, g); const p = X.EC_POINT_new(g); X.EC_POINT_oct2point(g, p, b, b.length, null); X.EC_KEY_set_public_key(e2, p); const k2 = X.EVP_PKEY_new(); X.EVP_PKEY_set1_EC_KEY(k2, e2); return spkiOut(2, { key: k2 });
});
const RSAKeyExportJob = exportJob('RSAKeyExportJob', spkiOut), DHKeyExportJob = exportJob('DHKeyExportJob', spkiOut);

// WebCrypto ciphers.
const variants = [904, 905, 906, 419, 423, 427, 895, 898, 901, 788, 789, 790];
const run = (c, enc, key, iv, input, room, { tag, aad, tagLen = 0, length } = {}) => {
  const x = X.EVP_CIPHER_CTX_new(), mode = modeOf(c), n = N.view(8); try {
    if (mode === WRAP) X.EVP_CIPHER_CTX_set_flags(x, 1); if (X.EVP_CipherInit_ex(x, c, null, null, null, enc) !== 1) no(); if (mode === GCM && X.EVP_CIPHER_CTX_ctrl(x, 9, iv.length, null) <= 0) no(); if (X.EVP_CIPHER_CTX_set_key_length(x, key.length) <= 0 || X.EVP_CipherInit_ex(x, null, null, data(key), iv, enc) !== 1) no();
    if (mode === GCM && !enc && X.EVP_CIPHER_CTX_ctrl(x, 0x11, tag.length, tag) <= 0) no(); if (aad?.length && X.EVP_CipherUpdate(x, null, n, aad, aad.length) !== 1) no();
    const o = new Uint8Array(input.length + 32 + tagLen); let at = 0; if (input.length) { if (X.EVP_CipherUpdate(x, o, n, input, input.length) !== 1) no(); at = int(n) } if (X.EVP_CipherFinal_ex(x, o.subarray(at), n) !== 1) no(); at += int(n);
    if (enc && mode === GCM) { const t = new Uint8Array(16); if (X.EVP_CIPHER_CTX_ctrl(x, 0x10, tagLen, t) !== 1) no(); o.set(t.subarray(0, tagLen), at); at += tagLen } return o.slice(0, at);
  } finally { X.EVP_CIPHER_CTX_free(x) }
};
const AESCipherJob = Job('AESCipherJob', P.CIPHERREQUEST, ([mode, key, d, variant, iv, extra, aad]) => {
  const c = X.EVP_get_cipherbyname(cstr(X.OBJ_nid2sn(variants[variant]))); if (!c) fail('UNKNOWN_CIPHER'); const m = modeOf(c), w = { m, c, enc: mode === 0 ? 1 : 0, key: inside(key).key, d: copyOf(d), iv: m === WRAP ? new Uint8Array(8).fill(0xa6) : copyOf(iv) };
  if (m === 5) { w.length = extra; if (w.iv.length !== 16 || !extra || extra > 128) fail('INVALID_COUNTER') } else if (m === GCM) { if (w.enc) { if (typeof extra !== 'number' || extra > 128) fail('INVALID_TAG_LENGTH'); w.tagLen = extra } else { if (!isBytes(extra)) fail('INVALID_TAG_LENGTH'); w.tag = copyOf(extra) } if (isBytes(aad)) w.aad = copyOf(aad) }
  if (w.iv.length < X.EVP_CIPHER_get_iv_length(c)) fail('INVALID_IV'); return w;
}, (w) => {
  if (w.m !== 5) return ab(run(w.c, w.enc, w.key, w.iv, w.d, 0, w));
  const total = 1n << BigInt(w.length), whole = BigInt('0x' + N.encoded(w.iv, 'hex')), now = whole % total, blocks = BigInt(Math.ceil(w.d.length / 16)); if (blocks > total) no(); const left = total - now; if (left >= blocks) return ab(run(w.c, w.enc, w.key, w.iv, w.d));
  const cut = Number(left) * 16, zero = new Uint8Array(%%bufBytes((whole - now).toString(16).padStart(32, '0'), 5)), o = new Uint8Array(w.d.length); o.set(run(w.c, w.enc, w.key, w.iv, w.d.slice(0, cut))); o.set(run(w.c, w.enc, w.key, zero, w.d.slice(cut)), cut); return o.buffer;
}, 'Cipher job failed');
const rsaCipher = (key, init, go, pad, md, label, input) => {
  const c = X.EVP_PKEY_CTX_new(key, null); try { if (!c || X[init](c) <= 0 || X.EVP_PKEY_CTX_set_rsa_padding(c, pad) <= 0) return null; if (md && X.EVP_PKEY_CTX_set_rsa_oaep_md(c, md) <= 0) return null;
    if (label?.length) { const m = X.CRYPTO_malloc(label.length, null, 0); N.C('memcpy')(m, label, label.length); if (X.EVP_PKEY_CTX_set0_rsa_oaep_label(c, m, label.length) <= 0) return null }
    const n = N.view(8); if (X[go](c, null, n, data(input), input.length) <= 0) return null; const o = new Uint8Array(ptr(n)); if (X[go](c, o, n, data(input), input.length) <= 0) return null; return o.slice(0, ptr(n)) } finally { X.EVP_PKEY_CTX_free(c) }
};
const RSACipherJob = Job('RSACipherJob', P.CIPHERREQUEST, ([mode, key, d, variant, hash, label]) => { const md = mustDigest(hash); if (variant !== 2) fail('INVALID_KEYTYPE'); return { mode, key: inside(key).key, d: copyOf(d), md, label: label === undefined ? null : copyOf(label) } }, ({ mode, key, d, md, label }) => { const r = mode === 0 ? rsaCipher(key, 'EVP_PKEY_encrypt_init', 'EVP_PKEY_encrypt', 4, md, label, d) : rsaCipher(key, 'EVP_PKEY_decrypt_init', 'EVP_PKEY_decrypt', 4, md, label, d); if (!r) no(); return ab(r) }, 'Cipher job failed');
const publicCipher = (priv, init, go) => (d, format, type, pass, buffer, pad, hash, label) => {
  const key = publicOrPrivate([d, format, type, pass], 0).key, input = N.bytes(buffer);
  if (go === 'EVP_PKEY_decrypt' && pad === 1) { const c = X.EVP_PKEY_CTX_new(key, null); if (X.EVP_PKEY_decrypt_init(c) <= 0) bad(); const r = X.EVP_PKEY_CTX_ctrl_str(c, 'rsa_pkcs1_implicit_rejection', '1'); X.EVP_PKEY_CTX_free(c); clear(); if (r <= 0) badValue('RSA_PKCS1_PADDING is no longer supported for private decryption') }
  let md = 0; if (typeof hash === 'string') { md = digestNamed(hash); if (!md) throw N.codeError(Error, 'ERR_OSSL_EVP_INVALID_DIGEST', 'Invalid digest used') } const r = rsaCipher(key, init, go, pad, md, label === undefined ? null : N.bytes(label), input); if (!r) bad(); return N.buffer(r);
};

// ---- Agreeing on a secret.
const deriveWith = (a, b) => { const c = X.EVP_PKEY_CTX_new(a, null), n = N.view(8); try { if (!c || X.EVP_PKEY_derive_init(c) <= 0 || X.EVP_PKEY_derive_set_peer(c, b) <= 0 || X.EVP_PKEY_derive(c, null, n) <= 0) return null; const size = ptr(n), o = new Uint8Array(size); if (X.EVP_PKEY_derive(c, o, n) <= 0) return null; const have = ptr(n); if (have < size) { const p = new Uint8Array(size); p.set(o.subarray(0, have), size - have); return p } return o } finally { X.EVP_PKEY_CTX_free(c) } };
const bitsJob = (name) => Job(name, P.DERIVEBITSREQUEST, ([pub, priv]) => { const a = inside(pub), b = inside(priv); if (b.type !== PRIVATE || a.type !== PUBLIC) fail('INVALID_KEYTYPE'); return { a: a.key, b: b.key } }, ({ a, b }) => { if (idOf(b) === 408) { const e = get0('EC_KEY', b), o = new Uint8Array(Math.ceil(X.EC_GROUP_get_degree(X.EC_KEY_get0_group(e)) / 8)); if (X.ECDH_compute_key(o, o.length, X.EC_KEY_get0_public_key(get0('EC_KEY', a)), e, null) <= 0) no(); return o.buffer } const r = deriveWith(b, a); if (!r) no(); return r.buffer });
const oldDH = (bits) => { raise(5, bits); bad() };
const dhKey = (dh, i) => three((a, b) => X.DH_get0_key(dh, a, b), 0, 0)[i];
class DHBase {
  _dh = 0; constructor() { N.hide(this) }
  generateKeys() { if (X.DH_generate_key(this._dh) !== 1) { clear(); fail('OPERATION_FAILED', 'Key generation failed') } return N.buffer(bnOut(dhKey(this._dh, 0))) }
  computeSecret(d) {
    const b = N.bytes(d), k = bnOf(b), codes = N.view(8); try { const r = X.DH_check_pub_key(this._dh, k, codes), c = int(codes); clear(); if (r !== 1 && !c) fail('INVALID_KEYTYPE', 'Unspecified validation error'); if (c & 1) fail('INVALID_KEYLEN', 'Supplied key is too small'); if (c & 2) fail('INVALID_KEYLEN', 'Supplied key is too large'); if (c) fail('INVALID_KEYTYPE', 'Unspecified validation error');
      const size = X.DH_size(this._dh), o = new Uint8Array(size), n = X.DH_compute_key(o, k, this._dh); clear(); if (n < 0) return N.buffer(new Uint8Array(0)); if (n < size) { const p = new Uint8Array(size); p.set(o.subarray(0, n), size - n); return N.buffer(p) } return N.buffer(o) } finally { X.BN_free(k) }
  }
  getPrime() { return N.buffer(bnOut(three((a, b, c) => X.DH_get0_pqg(this._dh, a, b, c), 0, 0, 0)[0])) } getGenerator() { return N.buffer(bnOut(three((a, b, c) => X.DH_get0_pqg(this._dh, a, b, c), 0, 0, 0)[2])) }
  getPublicKey() { const k = dhKey(this._dh, 0); if (!k) fail('INVALID_STATE', 'No public key - did you forget to generate one?'); return N.buffer(bnOut(k)) } getPrivateKey() { const k = dhKey(this._dh, 1); if (!k) fail('INVALID_STATE', 'No private key - did you forget to generate one?'); return N.buffer(bnOut(k)) }
  setPublicKey(d) { X.DH_set0_key(this._dh, bnOf(N.bytes(d)), null) } setPrivateKey(d) { X.DH_set0_key(this._dh, null, bnOf(N.bytes(d))) }
  get verifyError() { const c = N.view(8); if (X.DH_check(this._dh, c) !== 1) fail('OPERATION_FAILED', 'Checking DH parameters failed'); clear(); return int(c) }
}
class DiffieHellman extends DHBase {
  constructor(...a) {
    super(); if (a.length !== 2) throw N.codeError(T, 'ERR_MISSING_ARGS', 'Constructor must have two arguments'); const [p, g] = a, dhBad = (reason, m) => { raise(5, reason); bad(m) };
    if (typeof p === 'number') { if (p < 2) dhBad(126, 'Invalid prime length'); if (typeof g !== 'number') throw N.codeError(T, 'ERR_INVALID_ARG_TYPE', 'Second argument must be an int32'); if (g < 2) dhBad(101, 'Invalid generator'); const dh = X.DH_new(); if (X.DH_generate_parameters_ex(dh, p, g, null) !== 1) { clear(); badValue('Invalid DH parameters') } this._dh = dh; return }
    const bp = bnOf(N.bytes(p)); let bg; if (typeof g === 'number') { if (g < 2) dhBad(101, 'Invalid generator'); bg = word(g) } else { bg = bnOf(N.bytes(g)); if (X.BN_num_bits(bg) < 2) dhBad(101, 'Invalid generator') }
    const dh = X.DH_new(); if (X.DH_set0_pqg(dh, bp, null, bg) !== 1) badValue('Invalid DH parameters'); this._dh = dh;
  }
}
class DiffieHellmanGroup extends DHBase { constructor(name) { super(); if (typeof name !== 'string') throw N.codeError(T, 'ERR_INVALID_ARG_TYPE', 'Group name must be a string'); const dh = X.DH_new(); X.DH_set0_pqg(dh, groupPrime(name), null, word(2)); this._dh = dh } }
const methodsOf = (from, to) => { for (const k of Object.getOwnPropertyNames(from)) if (k !== 'constructor') { const d = Object.getOwnPropertyDescriptor(from, k); if (d.value) { d.enumerable = true; d.writable = d.configurable = true } Object.defineProperty(to, k, d) } };
for (const C of [DiffieHellman, DiffieHellmanGroup]) { methodsOf(DHBase.prototype, C.prototype); Object.setPrototypeOf(C.prototype, Object.prototype) }
const newPoint = (g, b) => { const p = X.EC_POINT_new(g); if (X.EC_POINT_oct2point(g, p, data(b), b.length, null) !== 1) { X.EC_POINT_free(p); clear(); return 0 } return p };
class ECDH {
  #k; #g; constructor(curve) { N.hide(this); const nid = X.OBJ_sn2nid(curve); clear(); if (!nid) fail('INVALID_CURVE'); this.#k = X.EC_KEY_new_by_curve_name(nid); clear(); if (!this.#k) fail('OPERATION_FAILED', 'Failed to create key using named curve'); this.#g = X.EC_KEY_get0_group(this.#k) }
  generateKeys() { if (X.EC_KEY_generate_key(this.#k) !== 1) { clear(); fail('OPERATION_FAILED', 'Failed to generate key') } }
  computeSecret(d) { const ok = X.EC_KEY_check_key(this.#k) === 1; clear(); if (!ok) fail('INVALID_KEYPAIR'); const p = newPoint(this.#g, N.bytes(d)); if (!p) return 'ERR_CRYPTO_ECDH_INVALID_PUBLIC_KEY'; const o = new Uint8Array(Math.ceil(X.EC_GROUP_get_degree(this.#g) / 8)), r = X.ECDH_compute_key(o, o.length, p, this.#k, null); X.EC_POINT_free(p); clear(); if (r <= 0) fail('OPERATION_FAILED', 'Failed to compute ECDH key'); return N.buffer(o) }
  getPublicKey(form) { const p = X.EC_KEY_get0_public_key(this.#k); if (!p) fail('OPERATION_FAILED', 'Failed to get ECDH public key'); const b = pointOut(this.#g, p, form); if (!b) { clear(); fail('OPERATION_FAILED', 'Failed to get public key length') } return N.buffer(b) }
  getPrivateKey() { const k = X.EC_KEY_get0_private_key(this.#k); if (!k) fail('OPERATION_FAILED', 'Failed to get ECDH private key'); return N.buffer(bnOut(k)) }
  setPrivateKey(d) {
    const n = bnOf(N.bytes(d)), order = X.BN_new(); X.EC_GROUP_get_order(this.#g, order, null); if (X.BN_num_bits(n) === 0 || X.BN_cmp(n, order) >= 0) fail('INVALID_KEYTYPE', 'Private key is not valid for specified curve.');
    const k = X.EC_KEY_dup(this.#k); if (X.EC_KEY_set_private_key(k, n) !== 1) fail('OPERATION_FAILED', 'Failed to convert BN to a private key'); const g = X.EC_KEY_get0_group(k), p = X.EC_POINT_new(g); if (X.EC_POINT_mul(g, p, n, null, null, null) !== 1) fail('OPERATION_FAILED', 'Failed to generate ECDH public key'); if (X.EC_KEY_set_public_key(k, p) !== 1) fail('OPERATION_FAILED', 'Failed to set generated public key'); X.EC_POINT_free(p); X.BN_free(order); this.#k = k; this.#g = g; clear();
  }
  setPublicKey(d) { const p = newPoint(this.#g, N.bytes(d)); if (!p) fail('OPERATION_FAILED', 'Failed to convert Buffer to EC_POINT'); if (X.EC_KEY_set_public_key(this.#k, p) !== 1) { clear(); fail('OPERATION_FAILED', 'Failed to set EC_POINT as the public key') } X.EC_POINT_free(p) }
}

// ---- Certificates.
const text = (f) => { const b = memBio(f); return b ? N.text(b, 0, b.length) : undefined };
const asnText = (s) => { const n = X.ASN1_STRING_length(s); return N.peek(X.ASN1_STRING_get0_data(s), n) };
const FLAGS = 0x40013;
const sk = (s) => { const n = X.OPENSSL_sk_num(s), l = []; for (let i = 0; i < n; i++) l.push(X.OPENSSL_sk_value(s, i)); return l };
const objText = (o, noName) => { const b = N.view(256), n = X.OBJ_obj2txt(b, 256, o, noName ? 1 : 0); return n > 0 ? N.text(b, 0, Math.min(n, 255)) : null };
const safe = (s) => ![...s].some((c) => c === '"' || c === '\\' || c === ',' || c === '\'' || c < ' ' || c > '~');
const alt = (bytes, utf, prefix) => { const s = N.text(bytes, 0, bytes.length, 4); if (safe(s)) return prefix === undefined ? s : prefix + s; let o = '"' + (prefix ?? ''); for (const c of utf ? N.text(bytes, 0, bytes.length, 1) : s) { const n = c.codePointAt(0); o += c === '"' ? '\\"' : c === '\\' ? '\\\\' : n < 32 || c === ',' || n > 126 && (!utf) || n === 127 ? '\\u' + n.toString(16).padStart(4, '0') : c } return o + '"' };
const generalName = (g) => {
  const b = N.peek(g, 4), type = b[0], d = peekPtr(g, 8);
  switch (type) {
    case 1: return 'email:' + alt(asnText(d)); case 2: return 'DNS:' + alt(asnText(d)); case 6: return 'URI:' + alt(asnText(d));
    case 4: { const s = memBio((o) => X.X509_NAME_print_ex(o, d, 0, 0x1110317 & ~6) >= 0); return s ? 'DirName:' + alt(s, true) : null }
    case 7: { const a = asnText(d); if (a.length === 4) return 'IP Address:' + a.join('.'); if (a.length === 16) { const w = []; for (let i = 0; i < 16; i += 2) w.push((a[i] << 8 | a[i + 1]).toString(16).toUpperCase()); return 'IP Address:' + w.join(':') } return 'IP Address:<invalid length=' + a.length + '>' }
    case 8: return 'Registered ID:' + objText(d, true);
    case 0: {
      const id = peekPtr(d, 0), v = peekPtr(d, 8), nid = X.OBJ_obj2nid(id), kinds = { 1208: ['SmtpUTF8Mailbox', 12, 12, true], 1211: ['NAIRealm', 0, 12, true], 1209: ['XmppAddr', 0, 12, true], 1210: ['SRVName', 0, 22, false], 649: ['msUPN', 0, 12, true] };
      const k = kinds[nid]; if (!k) return 'othername:<unsupported>'; const t = N.peek(v, 4)[0], s = peekPtr(v, 8); if (t !== k[2]) return 'othername:<unsupported>'; return 'othername:' + alt(asnText(s), k[3], k[0] + ':');
    }
    case 3: return 'X400Name:<unsupported>'; case 5: return 'EdiPartyName:<unsupported>';
  } return null;
};
let certPtr;
class X509Certificate {
  #c; #issuer; #san;
  static { certPtr = (x) => x.#c }
  constructor(c, issuer) { this.#c = c; this.#issuer = issuer; N.hide(this) }
  static { N.certData = (x) => { X.X509_up_ref(x.#c); if (x.#issuer) X.X509_up_ref(x.#issuer); return [x.#c, x.#issuer] }; N.certFrom = (d) => new X509Certificate(...d) }
  subject() { return text((o) => X.X509_NAME_print_ex(o, X.X509_get_subject_name(this.#c), 0, FLAGS) > 0) } issuer() { return text((o) => X.X509_NAME_print_ex(o, X.X509_get_issuer_name(this.#c), 0, FLAGS) > 0) }
  #alt() { const i = X.X509_get_ext_by_NID(this.#c, 85, -1); if (i < 0) return undefined; const l = X.X509_get_ext_d2i(this.#c, 85, null, null); clear(); if (!l) return null; const s = sk(l).map(generalName); return !s.length || s.includes(null) ? null : s.join(', ') }
  subjectAltName() { const s = this.#alt(); if (s === null) fail('OPERATION_FAILED', 'Failed to format subject alternative name'); return s }
  infoAccess() { const i = X.X509_get_ext_by_NID(this.#c, 177, -1); if (i < 0) return undefined; const l = X.X509_get_ext_d2i(this.#c, 177, null, null); clear(); if (!l) return undefined; return sk(l).map((d) => { const m = peekPtr(d, 0), n = generalName(peekPtr(d, 8)); return `${objText(m, false)} - ${n}` }).join('\n') + (N.infoLine ?? '') }
  validFrom() { return text((o) => X.ASN1_TIME_print(o, X.X509_get0_notBefore(this.#c)) >= 0) } validTo() { return text((o) => X.ASN1_TIME_print(o, X.X509_get0_notAfter(this.#c)) >= 0) }
  #date(t) { const m = N.view(64); if (X.ASN1_TIME_to_tm(t, m) !== 1) { clear(); return new Date(NaN) } const f = (i) => int(m, i * 4), d = new Date(0); d.setUTCFullYear(f(5) + 1900, f(4), f(3)); d.setUTCHours(f(2), f(1), f(0)); return d }
  validFromDate() { return this.#date(X.X509_get0_notBefore(this.#c)) } validToDate() { return this.#date(X.X509_get0_notAfter(this.#c)) }
  #print(md) { const b = new Uint8Array(64); X.X509_digest(this.#c, X[md](), b, out8); return [...b.subarray(0, int(out8))].map((x) => x.toString(16).padStart(2, '0').toUpperCase()).join(':') }
  fingerprint() { return this.#print('EVP_sha1') } fingerprint256() { return this.#print('EVP_sha256') } fingerprint512() { return this.#print('EVP_sha512') }
  keyUsage() { const l = X.X509_get_ext_d2i(this.#c, 126, null, null); clear(); return l ? sk(l).map((o) => objText(o, true)) : undefined }
  serialNumber() { const n = X.ASN1_INTEGER_to_BN(X.X509_get_serialNumber(this.#c), null); if (!n) return undefined; const p = X.BN_bn2hex(n), s = cstr(p); X.CRYPTO_free(p, null, 0); X.BN_free(n); return s }
  raw() { return N.buffer(der((p) => X.i2d_X509(this.#c, p))) } pem() { return text((o) => X.PEM_write_bio_X509(o, this.#c) === 1) }
  publicKey() { const k = X.X509_get_pubkey(this.#c); if (!k) bad(); return wrapKey(PUBLIC, k) }
  checkCA() { const r = X.X509_check_ca(this.#c) === 1; clear(); return r }
  #match(r, arg, what) { clear(); if (r === 1) return arg; if (r === 0) return undefined; if (r === -2) badValue(`Invalid ${what}`); fail('OPERATION_FAILED') }
  checkHost(name, flags) { const b = utf8(name), p = N.view(8), r = X.X509_check_host(this.#c, data(b), b.length, flags, p), at = ptr(p); let s = name; if (at) { s = cstr(at); X.CRYPTO_free(at, null, 0) } return this.#match(r, s, 'name') }
  checkEmail(name, flags) { const b = utf8(name); return this.#match(X.X509_check_email(this.#c, data(b), b.length, flags), name, 'name') }
  checkIP(ip, flags) { N.need('net'); const a = N.ip4(ip) || (ip.includes('%') ? null : N.ip6(ip)); if (!a) return this.#match(-2, ip, 'IP'); const b = new Uint8Array(a); return this.#match(X.X509_check_ip(this.#c, b, b.length, flags), ip, 'IP') }
  checkIssued(x) { const r = X.X509_check_issued(x.#c, this.#c) === 0; clear(); return r } checkPrivateKey(h) { const r = X.X509_check_private_key(this.#c, inside(h).key) === 1; clear(); return r } verify(h) { const r = X.X509_verify(this.#c, inside(h).key) === 1; clear(); return r }
  getIssuerCert() { return this.#issuer }
  toLegacy() {
    const o = {}, set = (k, v) => { if (v !== undefined) o[k] = v }, name = (n) => { const r = { __proto__: null }, count = X.X509_NAME_entry_count(n); for (let i = 0; i < count; i++) { const e = X.X509_NAME_get_entry(n, i), ob = X.X509_NAME_ENTRY_get_object(e), v = X.X509_NAME_ENTRY_get_data(e); if (![12, 18, 19, 20, 22, 23, 24, 26, 28, 30].includes(X.ASN1_STRING_type(v))) continue; const nid = X.OBJ_obj2nid(ob), k = nid ? cstr(X.OBJ_nid2sn(nid)) : objText(ob, true), p = N.view(8), len = X.ASN1_STRING_to_UTF8(p, v); if (len < 0) { clear(); fail('OPERATION_FAILED', 'Failed to convert X509 name to UTF-8') } const b = N.peek(ptr(p), len), s = N.text(b, 0, len); X.CRYPTO_free(ptr(p), null, 0); if (k in r) { if (Array.isArray(r[k])) r[k].push(s); else r[k] = [r[k], s] } else r[k] = s } return r };
    set('subject', name(X.X509_get_subject_name(this.#c))); set('issuer', name(X.X509_get_issuer_name(this.#c))); const a = this.#alt(); set('subjectaltname', a === null ? 'DNS:' : a); set('infoAccess', this.infoAccess()); set('ca', this.checkCA());
    const k = X.X509_get0_pubkey(this.#c); clear(); const id = k ? idOf(k) : 0;
    if (id === 6 || id === 912) { const r = get0('RSA', k), [n, e] = rsaParts(k); set('modulus', text((b) => X.BN_print(b, n) === 1)); set('bits', X.BN_num_bits(n)); set('exponent', '0x' + text((b) => X.BN_print(b, e) === 1)); set('pubkey', N.buffer(der((p) => X.i2d_RSA_PUBKEY(r, p)))) }
    else if (id === 408) { const e = get0('EC_KEY', k), g = X.EC_KEY_get0_group(e), nid = X.EC_GROUP_get_curve_name(g); set('bits', X.EC_GROUP_order_bits(g)); set('pubkey', N.buffer(pointOut(g, X.EC_KEY_get0_public_key(e), X.EC_KEY_get_conv_form(e)))); if (nid) { set('asn1Curve', cstr(X.OBJ_nid2sn(nid)) ?? undefined); set('nistCurve', cstr(X.EC_curve_nid2nist(nid)) ?? undefined) } }
    set('valid_from', this.validFrom()); set('valid_to', this.validTo()); set('fingerprint', this.fingerprint()); set('fingerprint256', this.fingerprint256()); set('fingerprint512', this.fingerprint512()); set('ext_key_usage', this.keyUsage()); set('serialNumber', this.serialNumber()); set('raw', this.raw()); clear(); return o;
  }
}
Object.defineProperty(X509Certificate.prototype, N.kBlob, { value: true });
N.newCert = (c, issuer) => new X509Certificate(c, issuer); N.certPtr = certPtr;
const parseX509 = (d) => { const b = N.bytes(d); clear(); let c = withBio(b, (o) => X.PEM_read_bio_X509_AUX(o, null, null, NIL)); if (c) { clear(); return new X509Certificate(c) } clear(); c = withBio(b, (o) => X.d2i_X509_bio(o, null)); if (!c) bad(); clear(); return new X509Certificate(c) };
const spki = (d, f) => { const b = N.bytes(d); if (b.length > 0x7fffffff) range('spkac is too large'); if (!b.length) return ''; const s = X.NETSCAPE_SPKI_b64_decode(N.text(b, 0, b.length, 4).replace(/[\r\n\t ]+$/, ''), -1); if (!s) { clear(); return undefined } try { return f(s) } finally { clear() } };
const pems = (b) => { const l = []; withBio(b, (o) => { for (;;) { const c = X.PEM_read_bio_X509(o, null, null, NIL); if (!c) break; l.push(text((q) => X.PEM_write_bio_X509(q, c) === 1)); X.X509_free(c) } }); clear(); return l };
let roots, extra;
N.bundledRoots = () => roots ??= N.file('root_certs.pem').trim().split(/(?<=-----END CERTIFICATE-----)\n+/).map((s) => s.trim());
N.extraRoots = () => { if (extra) return extra; const f = N.env.NODE_EXTRA_CA_CERTS; extra = []; if (f) { clear(); const b = X.BIO_new_file(N.zstr(f), N.zstr('r')); if (!b) { N.stderr(`Warning: Ignoring extra certs from \`${f}\`, load failed: ${errorText(nextError(), 256)}\n`); clear(); return extra } X.BIO_free_all(b); extra = pems(new Uint8Array(%%readFile(f))) } return extra };
let sslNames;
// The names the library knows of algorithms that one of its providers has; it lists more than that.
const byName = { EVP_MD: 'EVP_get_digestbyname', EVP_CIPHER: 'EVP_get_cipherbyname' };
const known = (kind) => {
  const all = [], f = N.cb((ref, from) => { if (from) all.push(cstr(from)); return 0 }); N.CB(kind + '_do_all_sorted', LIB)(f, null); N.cbFree(f);
  const l = all.filter((n) => { const a = X[byName[kind]](N.zstr(n)), real = a && X[kind + '_get0_name'](a), got = real && X[kind + '_fetch'](null, real, null); if (got) X[kind + '_free'](got); return got }); clear(); return l;
};
// Engines are modules that expect to find the library in the program.
N.openlyCrypto = () => { N.openlyCrypto = () => {}; N.C('dlopen')(N.lib(LIB), 0x102) };
const sslCiphers = () => {
  if (sslNames) return sslNames.slice(); const S = N.ssl, c = S.SSL_CTX_new(S.TLS_method()), _ = S.SSL_CTX_set_security_level(c, 1), s = S.SSL_new(c), l = sk(S.SSL_get_ciphers(s)).map((x) => cstr(S.SSL_CIPHER_get_name(x)).toLowerCase()); S.SSL_free(s); S.SSL_CTX_free(c);
  for (const n of ['tls_aes_256_gcm_sha384', 'tls_chacha20_poly1305_sha256', 'tls_aes_128_gcm_sha256', 'tls_aes_128_ccm_8_sha256', 'tls_aes_128_ccm_sha256']) if (!l.includes(n)) l.push(n); sslNames = l; return l.slice();
};
N.ssl = Object.create(new Proxy({}, { get(_, k) { const f = N.C(k, 'libssl.so.3'); Object.defineProperty(N.ssl, k, { value: f }); return f } }));
Object.assign(N, { osslOut: ptr, osslMem: memBio, osslBio: withBio, osslStack: sk, osslPEM: passOf, osslPrivate: parsePrivate, osslCstr: cstr, osslClear: clear, osslFail: bad, osslRaise: raise, osslSecret: secretBytes });
const typed = (v, name) => { if (!isBytes(v)) throw N.codeError(T, 'ERR_INVALID_ARG_TYPE', `The "${name}" argument must be an instance of ArrayBuffer, Buffer, TypedArray, or DataView.`); return N.bytes(v) };
const tls = () => { N.need('tls'); return N.tls };
return {
  Hash, Hmac, CipherBase, KeyObjectHandle, Sign, Verify, DiffieHellman, DiffieHellmanGroup, ECDH,
  RandomBytesJob, RandomPrimeJob, CheckPrimeJob, HashJob, PBKDF2Job, ScryptJob, HKDFJob, SecretKeyGenJob, HmacJob, SignJob, RsaKeyPairGenJob, DsaKeyPairGenJob, EcKeyPairGenJob, NidKeyPairGenJob, DhKeyPairGenJob, ECKeyExportJob, RSAKeyExportJob, DHKeyExportJob, AESCipherJob, RSACipherJob,
  DHBitsJob: bitsJob('DHBitsJob'), ECDHBitsJob: bitsJob('ECDHBitsJob'),
  createNativeKeyObjectClass(f) { const made = f(class NativeKeyObject { #h; static { ofNative = (o) => inside(o.#h); N.nativeKey = (o) => #h in o ? o.#h : undefined } constructor(handle) { if (!isHandle(handle)) throw new TypeError('Illegal invocation'); this.#h = handle } }); N.keyClasses = made; return made },
  getCachedAliases: () => ({}), getFipsCrypto: () => X.EVP_default_properties_is_fips_enabled(null), setFipsCrypto(on) { if (!!on === !!X.EVP_default_properties_is_fips_enabled(null)) return; clear(); if (X.EVP_default_properties_enable_fips(null, on ? 1 : 0) !== 1) bad(); clear() }, testFipsCrypto() { const p = X.OSSL_PROVIDER_available(null, N.zstr('fips')); clear(); return p === 1 ? 1 : 0 }, timingSafeEqual(a, b) { const x = typed(a, 'buf1'), y = typed(b, 'buf2'); if (x.length !== y.length) fail('TIMING_SAFE_EQUAL_LENGTH'); return X.CRYPTO_memcmp(data(x), data(y), x.length) === 0 },
  oneShotDigest(name, id, cache, input, enc) { const md = digestFor(name); if (!md) bad(`Digest method ${name} is not supported`); const b = N.bytes(input), o = new Uint8Array(64); if (X.EVP_Digest(data(b), b.length, o, out8, md, null) !== 1) bad(); return N.encoded(o.slice(0, X.EVP_MD_get_size(md)), enc) },
  internalVerifyIntegrity(name, d, want) { const md = digestNamed(name); if (!md) bad('Digest method not supported'); const h = N.encoded(digestBytes(md, N.bytes(d)), 'base64'); return h === want ? undefined : N.buffer(digestBytes(md, N.bytes(d))) },
  getHashes: () => known('EVP_MD'), getCiphers: () => known('EVP_CIPHER'), getCurves: () => { const n = X.EC_get_builtin_curves(null, 0), b = N.view(n * 16); X.EC_get_builtin_curves(b, n); const l = []; for (let i = 0; i < n; i++) l.push(cstr(X.OBJ_nid2sn(int(b, i * 16)))); return l },
  getSSLCiphers: sslCiphers, getCipherInfo: cipherInfo, getOpenSSLSecLevelCrypto() { const S = N.ssl, c = S.SSL_CTX_new(S.TLS_method()), _ = S.SSL_CTX_set_security_level(c, 1), s = S.SSL_new(c), n = S.SSL_get_security_level(s); S.SSL_free(s); S.SSL_CTX_free(c); return n },
  publicEncrypt: publicCipher(false, 'EVP_PKEY_encrypt_init', 'EVP_PKEY_encrypt'), privateDecrypt: publicCipher(true, 'EVP_PKEY_decrypt_init', 'EVP_PKEY_decrypt'), privateEncrypt: publicCipher(true, 'EVP_PKEY_sign_init', 'EVP_PKEY_sign'), publicDecrypt: publicCipher(false, 'EVP_PKEY_verify_recover_init', 'EVP_PKEY_verify_recover'),
  statelessDH(a, b) { clear(); const r = deriveWith(inside(a).key, inside(b).key); if (!r || !r.length) bad('diffieHellman failed'); clear(); return N.buffer(r) },
  ECDHConvertKey(d, curve, form) { const b = N.bytes(d); if (!b.length) return ''; const nid = X.OBJ_sn2nid(curve); clear(); if (!nid) fail('INVALID_CURVE'); const g = X.EC_GROUP_new_by_curve_name(nid); if (!g) fail('OPERATION_FAILED', 'Failed to get EC_GROUP'); const p = newPoint(g, b); if (!p) fail('OPERATION_FAILED', 'Failed to convert Buffer to EC_POINT'); const o = pointOut(g, p, form); clear(); if (!o) fail('OPERATION_FAILED', 'Failed to get public key length'); return N.buffer(o) },
  secureBuffer: (n) => new Uint8Array(n), secureHeapUsed: () => N.option('--secure-heap') >= 2 ? BigInt(X.CRYPTO_secure_used()) : undefined, setEngine(id, flags) {
    if (N.option('--permission')) N.cryptoFail('CUSTOM_ENGINE_NOT_SUPPORTED', 'Programmatic selection of OpenSSL engines is unsupported while the experimental permission model is enabled');
    N.openlyCrypto(); const name = N.zstr(id); let e = X.ENGINE_by_id(name);
    if (!e) { const d = X.ENGINE_by_id(N.zstr('dynamic')); if (d && X.ENGINE_ctrl_cmd_string(d, N.zstr('SO_PATH'), name, 0) && X.ENGINE_ctrl_cmd_string(d, N.zstr('LOAD'), null, 0)) e = d; else if (d) X.ENGINE_free(d) }
    const ok = !!e && X.ENGINE_set_default(e, flags) !== 0; X.ERR_clear_error(); return ok;
  },
  parseX509, certVerifySpkac: (d) => spki(d, (s) => X.NETSCAPE_SPKI_verify(s, X.NETSCAPE_SPKI_get_pubkey(s)) > 0) ?? false, certExportPublicKey: (d) => spki(d, (s) => { const k = X.NETSCAPE_SPKI_get_pubkey(s); return k ? N.buffer(memBio((o) => X.PEM_write_bio_PUBKEY(o, k) > 0)) : '' }) ?? '', certExportChallenge: (d) => spki(d, (s) => N.buffer(asnText(peekPtr(peekPtr(s, 0), 8)))) ?? '',
  getBundledRootCertificates: () => N.bundledRoots(), getExtraCACertificates: () => N.extraRoots(), getSystemCACertificates() {
    const l = [], file = N.env.SSL_CERT_FILE ?? cstr(X.X509_get_default_cert_file()), dir = N.env.SSL_CERT_DIR ?? cstr(X.X509_get_default_cert_dir()), add = (f) => { try { l.push(...pems(new Uint8Array(%%readFile(f)))) } catch {} };
    if (file) add(file); if (dir) { let names; try { names = %%readDir(dir) } catch { N.stderr(`Cannot open directory ${dir} to load OpenSSL certificates.\n`); return l } for (const n of names) add(`${dir}/${typeof n === 'string' ? n : n.name ?? n[0]}`) } return l;
  }, startLoadingCertificatesOffThread() { tls().startLoadingCertificatesOffThread() },
  get SecureContext() { return tls().SecureContext }, set SecureContext(v) { Object.defineProperty(this, 'SecureContext', { value: v, writable: true, enumerable: true, configurable: true }) }, get resetRootCertStore() { return tls().resetRootCertStore }, get getUserRootCertificates() { return tls().getUserRootCertificates }, get addBlockedSPKIForTesting() { return tls().addBlockedSPKIForTesting }, get clearBlockedSPKIsForTesting() { return tls().clearBlockedSPKIsForTesting },
};
