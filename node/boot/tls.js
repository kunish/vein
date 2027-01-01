// TLS over OpenSSL's libssl, fed through memory; the shape of `src/crypto/crypto_tls.cc` and `crypto_context.cc`.
N.bind('crypto');
const { ossl: X, UV, osslCstr: cstr, osslClear: clear, osslFail: bad, osslStack: sk, osslBio: withBio, word, put64, get64 } = N, NIL = new Uint8Array(1), kId = N.kId;
const LIB = 'libssl.so.3', S = new Proxy({ __proto__: null }, { get: (o, k) => o[k] ??= (/^SSL_(read|write|shutdown|do_handshake)$/.test(k) ? N.CB : N.C)(k, LIB) }), verifyCert = N.CB('X509_verify_cert', 'libcrypto.so.3');
const memcpy = N.C('memcpy'), out = N.view(8), len = N.view(8), at = (v) => get64(v.dv, 0), cb = (f, no = 0) => N.cb(f, no), T = TypeError;
const freer = new FinalizationRegistry((f) => f()), z = (s) => { const b = N.bytes(String(s)), r = new Uint8Array(b.length + 1); r.set(b); return r };
const contexts = new Map(), wraps = new Map(); let ids = 0;
const bytesOf = (v) => typeof v === 'string' ? N.bytes(v) : ArrayBuffer.isView(v) ? N.bytes(v) : null;
const hidden = (o, props) => { for (const k in props) Object.defineProperty(o, k, { value: props[k], writable: true, enumerable: false, configurable: true }) };
const noStart = (e) => (e >>> 23 & 255) === 9 && (e & 0x7fffff) === 108;
const lastErrorText = () => { const b = N.osslMem((o) => X.ERR_print_errors(o)); const s = N.text(b, 0, b.length, 4), l = s.split('\n'); return l.length > 1 ? l[l.length - 2] + '\n' : s };

// ---- What to trust.
const blocked = ["49dd353dc2b919a3770645117d0e60c16115e7d1bc259eefe734b00ea434fe5f", "5c0660a2b164910d8ff589c18e14552e9e0ec237dcefe2cb736d41a4811f81a0", "63ecefee431d49523bc1136c4e72d0206a477086caf606cd5cf025686c109cf8", "92c063d67e8f14db71d288e11266ffdaf69cbf115f7bab14f3bc2f68d25e0e30", "ebed6475c2c2d80fcb199f3fe8dd6e6b3ce60b77eb15d4e42c3dec0c6f5b5105", "ec4ffa1ad0ac88081314b7aaffef6a91f97cd57291bb5ba686c5415f5eb4f6b6", "43bffa19d6ef651451f6841e019931e96f6f2eaeff28ab4b6f1ce4576de2717b", "e0254c7fcdc265e2f0f8a428dabb75ab4ae039b4872d62f5ee57f0877d5a8a41"], blockedForTests = [];
let rootStore = 0, userRoots = null; N.onRevive(() => { rootStore = 0; contexts.clear(); wraps.clear() });
const readCerts = (b, each, aux) => withBio(b, (o) => { for (;;) { const c = X[aux ? 'PEM_read_bio_X509_AUX' : 'PEM_read_bio_X509'](o, null, null, NIL); if (!c) return; each(c) } });
const newRootStore = () => {
  const store = X.X509_STORE_new(), add = (list) => { for (const pem of list) readCerts(N.bytes(pem), (c) => { X.X509_STORE_add_cert(store, c); X.X509_free(c) }); clear() };
  if (userRoots) { for (const c of userRoots) X.X509_STORE_add_cert(store, c); return store }
  if (N.option('--use-openssl-ca')) X.X509_STORE_set_default_paths(store); else { readCerts(N.bytes(N.file('root_certs.pem')), (c) => { X.X509_STORE_add_cert(store, c); X.X509_free(c) }); if (N.option('--use-system-ca')) add(N.bind('crypto').getSystemCACertificates()) }
  add(N.extraRoots()); clear(); return store;
};
const roots = () => rootStore ||= newRootStore();
const pemOf = (c) => N.text(N.osslMem((o) => X.PEM_write_bio_X509(o, c)), 0);
const resetRoots = (list) => {
  const drop = () => { if (rootStore) X.X509_STORE_free(rootStore); rootStore = 0 };
  if (!list.length) { drop(); userRoots = []; return } const certs = []; clear();
  for (const v of list) { const b = bytesOf(v); if (!b) bad('Failed to load certificate data'); readCerts(b, (c) => certs.push(c)); const e = X.ERR_peek_last_error() >>> 0; clear(); if (!noStart(e)) throw N.cryptoError(e, 'Failed to parse certificate') }
  if (!certs.length) N.cryptoFail('OPERATION_FAILED', 'No valid certificates found in the provided array');
  const set = []; for (const c of certs) if (!set.some((d) => X.X509_cmp(c, d) === 0)) set.push(c); set.sort((a, b) => X.X509_cmp(a, b)); userRoots = set; drop(); rootStore = newRootStore();
};
const spkiCheck = (c) => { if (!c) return 0; const n = X.i2d_X509_PUBKEY(X.X509_get_X509_PUBKEY(c), null); if (n <= 0) return 2; const b = new Uint8Array(n), p = N.view(8); put64(p.dv, 0, N.addr(b)); X.i2d_X509_PUBKEY(X.X509_get_X509_PUBKEY(c), p); const h = new Uint8Array(64); if (X.EVP_Digest(b, n, h, len, X.EVP_sha256(), null) !== 1) return 2; const s = N.encoded(h.slice(0, 32), 'hex'); return blocked.includes(s) || blockedForTests.includes(s) ? 1 : 0 };
const spkiChecks = (st) => { if (!st) return null; const l = sk(st); for (let i = 0; i < l.length; i++) { const r = spkiCheck(l[i]); if (r) return [r, l[i], i] } return null };
const onVerify = () => cb((ctx) => {
  const s = X.X509_STORE_CTX_get_ex_data(ctx, S.SSL_get_ex_data_X509_STORE_CTX_idx()), ok = (verifyCert(ctx) | 0) > 0 ? 1 : 0, good = ok && X.X509_STORE_CTX_get_error(ctx) === 0;
  let hit = spkiChecks(X.X509_STORE_CTX_get0_chain(ctx)); if (!hit && !good) { const leaf = X.X509_STORE_CTX_get0_cert(ctx), r = spkiCheck(leaf); hit = r ? [r, leaf, 0] : spkiChecks(X.X509_STORE_CTX_get0_untrusted(ctx)) }
  if (!hit) return ok; X.X509_STORE_CTX_set_error(ctx, hit[0] === 1 ? 23 : 1); X.X509_STORE_CTX_set_error_depth(ctx, hit[2]); X.X509_STORE_CTX_set_current_cert(ctx, hit[1]); return s && S.SSL_get_verify_callback(s) ? 1 : 0;
});

// ---- Callbacks out of the library. Each finds its object by the number kept with the C structure.
const ofSSL = (s) => wraps.get(S.SSL_get_ex_data(s, 0))?.deref(), ofCtx = (s) => contexts.get(S.SSL_CTX_get_ex_data(S.SSL_get_SSL_CTX(s), 0))?.deref();
const keyed = (ectx, hctx, enc, aes, hmac, iv) => X[enc ? 'EVP_EncryptInit_ex' : 'EVP_DecryptInit_ex'](ectx, X.EVP_aes_128_cbc(), null, aes, iv) > 0 && X.HMAC_Init_ex(hctx, hmac, hmac.length, X.EVP_sha256(), null) > 0;
const same = (a, b) => a.every((x, i) => x === b[i]);
const C = {}; const lazy = (name, make) => Object.defineProperty(C, name, { configurable: true, get() { const v = make(); Object.defineProperty(C, name, { value: v }); return v } });
lazy('verify', onVerify); lazy('allow', () => cb(() => 1));
lazy('ticket', () => cb((s, name, iv, ectx, hctx, enc) => {
  const k = ofCtx(s)._keys; enc |= 0; if (enc) { memcpy(name, k.subarray(0, 16).slice(), 16); X.RAND_bytes(iv, 16) } else if (!same(N.peek(name, 16), k.subarray(0, 16))) return 0;
  return keyed(ectx, hctx, enc, k.slice(32, 48), k.slice(16, 32), iv) ? 1 : -1;
}, -1));
lazy('ticketAsk', () => cb((s, name, iv, ectx, hctx, enc) => {
  enc |= 0; const r = ofCtx(s).onticketkeycallback(N.buffer(N.peek(name, 16)), N.buffer(N.peek(iv, 16)), enc !== 0); if (!Array.isArray(r) || (r[0] | 0) !== r[0]) return -1; if (r[0] < 0) return r[0]; if (!r[2] || r[2].length !== 16) return -1;
  if (enc) { if (r[3]?.length !== 16 || r[4]?.length !== 16) return -1; memcpy(name, N.bytes(r[3]), 16); memcpy(iv, N.bytes(r[4]), 16) } const h = N.bytes(r[1]); X.HMAC_Init_ex(hctx, h.length ? h : NIL, h.length, X.EVP_sha256(), null); X[enc ? 'EVP_EncryptInit_ex' : 'EVP_DecryptInit_ex'](ectx, X.EVP_aes_128_cbc(), null, N.bytes(r[2]), iv); return r[0];
}, -1));
lazy('servername', () => cb(() => 0));
const vector = (b) => b.length < 2 ? null : (b[0] << 8 | b[1]) + 2 > b.length ? null : b.subarray(2, 2 + (b[0] << 8 | b[1]));
lazy('hello', () => cb((s, al) => {
  let name = ''; out.fill(0); len.fill(0);
  if (S.SSL_client_hello_get0_ext(s, 0, out, len) === 1) { const l = vector(N.peek(at(out), at(len))), n = l && l.length >= 3 && l[0] === 0 ? vector(l.subarray(1)) : null; if (!n || n.length + 3 !== l.length || !n.length || n.length > 255 || n.includes(0)) { N.poke(al, 50, 4); return 0 } name = N.text(n, 0, n.length, 4) }
  if (!ofSSL(s)._pin(name)) { N.poke(al, 47, 4); return 0 } return 1;
}));
lazy('getSession', () => cb((s, key, n, copy) => { N.poke(copy, 0, 4); const w = ofSSL(s); if (w._noResume) return 0; const r = w._next; w._next = 0; return r }));
lazy('newSession', () => cb((s, sess) => {
  const w = ofSSL(s); if (!w?._sessions) return 0; const b = derSession(sess); if (!b || b.length > 10240) return 0; const id = X && S.SSL_SESSION_get_id(sess, len), n = len.dv.getUint32(0, true);
  if (w._server) w._awaiting = true; N.callback(w, 'onnewsession', N.buffer(N.peek(id, n)), N.buffer(b)); return 0;
}));
lazy('keylog', () => cb((s, line) => { const n = N.C('strlen')(line), b = new Uint8Array(n + 1); b.set(N.peek(line, n)); b[n] = 10; const w = ofSSL(s); if (w) N.callback(w, 'onkeylog', N.buffer(b)) }));
lazy('cert', () => cb((s) => {
  const w = ofSSL(s); if (!w._server || !w._certWait) return 1; if (w._certRunning) return -1; w._certRunning = true;
  const n = S.SSL_get_servername(s, 0); N.callback(w, 'oncertcb', { servername: n ? N.latin(n) : '', OCSPRequest: S.SSL_ctrl(s, 127, 0, 0) === 1 }); return w._certRunning ? -1 : 1;
}, 0));
lazy('alpn', () => cb((s, o, olen, i, ilen) => {
  const w = ofSSL(s); if (w._askALPN) { const r = N.callback(w, 'ALPNCallback', N.buffer(N.peek(i, ilen))); if (r === undefined) return 2; N.poke(olen, N.peek(i + r, 1)[0], 1); N.poke(o, i + r + 1, 8); return 0 }
  if (!w._protos?.length) return 3; return S.SSL_select_next_proto(o, olen, w._protos, w._protos.length, i, ilen) === 1 ? 0 : 2;
}, 2));
lazy('status', () => cb((s) => {
  const w = ofSSL(s); if (!w._server) { const n = S.SSL_ctrl(s, 70, 0, out), p = at(out); N.callback(w, 'onocspresponse', p ? N.buffer(N.peek(p, n)) : null); return 1 }
  if (!w._ocsp) return 3; const b = w._ocsp, p = X.CRYPTO_malloc(b.length, null, 0); memcpy(p, b, b.length); if (!S.SSL_ctrl(s, 71, b.length, p)) X.CRYPTO_free(p, null, 0); w._ocsp = null; return 0;
}));
lazy('info', () => cb((s, where) => {
  where |= 0; if (!(where & 0x30)) return; const w = ofSSL(s); if (!w) return;
  if (where & 0x10 && typeof w.onhandshakestart === 'function') N.callback(w, 'onhandshakestart', N.now());
  if (where & 0x20 && !S.SSL_renegotiate_pending(s)) { w._established = true; if (typeof w.onhandshakedone === 'function') N.callback(w, 'onhandshakedone') }
}));
lazy('pskServer', () => cb((s, identity, psk, max) => { const w = ofSSL(s), b = N.peek(identity, N.C('strlen')(identity)), name = N.text(b, 0, b.length, 1); if (!same(N.bytes(name), b) || N.bytes(name).length !== b.length) return 0; max >>>= 0; const r = N.callback(w, N.bind('symbols').onpskexchange, name, max); if (!ArrayBuffer.isView(r)) return 0; const k = N.bytes(r); if (k.length > max) return 0; if (k.length) memcpy(psk, k, k.length); return k.length }));
lazy('pskClient', () => cb((s, hint, identity, maxId, psk, max) => { const w = ofSSL(s); max >>>= 0; maxId >>>= 0; const r = N.callback(w, N.bind('symbols').onpskexchange, hint ? N.cstr(hint) : null, max, maxId); if (r === null || typeof r !== 'object' || !ArrayBuffer.isView(r.psk) || typeof r.identity !== 'string') return 0; const k = N.bytes(r.psk), d = N.bytes(r.identity); if (k.length > max || d.length > maxId) return 0; if (d.length) memcpy(identity, d, d.length); if (k.length) memcpy(psk, k, k.length); return k.length }));
const derSession = (s) => { const n = S.i2d_SSL_SESSION(s, null); if (n <= 0) return null; const b = new Uint8Array(n), p = N.view(8); put64(p.dv, 0, N.addr(b)); S.i2d_SSL_SESSION(s, p); return b };
const sessionOf = (b) => { b = N.bytes(b); const p = N.view(8); put64(p.dv, 0, N.addr(b)); return b.length ? S.d2i_SSL_SESSION(null, p, b.length) : 0 };

// ---- Contexts.
const methods = (() => { const m = { TLS_method: [0, 0x304], SSLv23_method: [undefined, 0x303], TLSv1_method: [0x301, 0x301], TLSv1_1_method: [0x302, 0x302], TLSv1_2_method: [0x303, 0x303] }, r = {}; for (const k in m) for (const side of ['', 'server_', 'client_']) r[k.replace('method', side + 'method')] = [...m[k], `TLS_${side}method`]; return r })();
let generation = 0;
const isCtx = (o) => { if (!(o instanceof SecureContext) || !Object.hasOwn(o, '_c')) throw new TypeError('Illegal invocation'); return o };
const useChain = (sc, x, extra) => {
  const c = sc._c; let ret = S.SSL_CTX_use_certificate(c, x), issuer = 0;
  if (ret === 1) { S.SSL_CTX_ctrl(c, 83, 0, 0); for (const ca of extra) { if (!S.SSL_CTX_ctrl(c, 89, 1, ca)) { ret = 0; issuer = 0; break } if (issuer || X.X509_check_issued(ca, x) !== 0) continue; issuer = ca } }
  if (ret === 1) sc._issuer = issuer ? X.X509_dup(issuer) : issuerIn(S.SSL_CTX_get_cert_store(c), x); if (ret === 1) sc._cert = X.X509_dup(x); return ret === 1;
};
const issuerIn = (store, x) => { const c = X.X509_STORE_CTX_new(); out.fill(0); const r = X.X509_STORE_CTX_init(c, store, null, null) === 1 && X.X509_STORE_CTX_get1_issuer(out, c, x) === 1 ? at(out) : 0; X.X509_STORE_CTX_free(c); return r };
const copyStore = (from, to, crls) => { const l = X.X509_STORE_get1_objects ? X.X509_STORE_get1_objects(from) : X.X509_STORE_get0_objects(from); if (!l) return false; let ok = true; for (const o of sk(l)) { const t = X.X509_OBJECT_get_type(o); if (t === 1 && !crls) ok = X.X509_STORE_add_cert(to, X.X509_OBJECT_get0_X509(o)) === 1; else if (t === 2) ok = X.X509_STORE_add_crl(to, X.X509_OBJECT_get0_X509_CRL(o)) === 1; if (!ok) break } return ok };
const need = (o, name) => { if (!(o instanceof SecureContext)) throw new TypeError('Illegal invocation'); return o };
class SecureContext {
  constructor() { hidden(this, { _c: 0, _id: 0, _cert: 0, _issuer: 0, _own: 0, _ownCA: false, _ownCRL: false, _gen: 0, _crlStore: null, _sid: '', _keys: null, _free: null }) }
  init(name, min, max) {
    let method = 'TLS_method'; const no = (m) => { throw N.codeError(T, 'ERR_TLS_INVALID_PROTOCOL_METHOD', m) }; if (max === 0) max = 0x304;
    if (typeof name === 'string') { if (/^SSLv2_((server|client)_)?method$/.test(name)) no('SSLv2 methods disabled'); if (/^SSLv3_((server|client)_)?method$/.test(name)) no('SSLv3 methods disabled'); const m = Object.hasOwn(methods, name) ? methods[name] : no(`Unknown method: ${name}`); min = m[0] ?? min; max = m[1]; method = m[2] }
    clear(); const c = this._c = S.SSL_CTX_new(S[method]()); if (!c) bad('SSL_CTX_new'); const id = this._id = ++ids; S.SSL_CTX_set_security_level(c, 1); contexts.set(id, new WeakRef(this)); this._gen = ++generation; const free = this._free = () => { S.SSL_CTX_free(c); contexts.delete(id) }; freer.register(this, free, this);
    S.SSL_CTX_set_ex_data(c, 0, id); S.SSL_CTX_set_cert_verify_callback(c, C.verify, null); S.SSL_CTX_set_options(c, 0x02000100); S.SSL_CTX_ctrl(c, 78, 8, 0); S.SSL_CTX_ctrl(c, 44, 0x383, 0); S.SSL_CTX_ctrl(c, 123, min, 0); S.SSL_CTX_ctrl(c, 124, max, 0);
    this._keys = new Uint8Array(48); X.RAND_bytes(this._keys, 48); S.SSL_CTX_callback_ctrl(c, 72, C.ticket);
  }
  setKey(key, pass) { const b = bytesOf(key); if (!b) return; clear(); const p = typeof pass === 'string' ? z(pass) : new Uint8Array(1), k = withBio(b, (o) => X.PEM_read_bio_PrivateKey(o, null, null, p)); if (!k) bad('PEM_read_bio_PrivateKey'); const r = S.SSL_CTX_use_PrivateKey(this._c, k); X.EVP_PKEY_free(k); if (r !== 1) bad('SSL_CTX_use_PrivateKey') }
  setCert(v) {
    const b = bytesOf(v); if (!b) return; this._cert = this._issuer = 0; clear();
    const ok = withBio(b, (o) => { const x = X.PEM_read_bio_X509_AUX(o, null, null, NIL); if (!x) return false; const extra = []; for (let c; (c = X.PEM_read_bio_X509(o, null, null, NIL));) extra.push(c); const e = X.ERR_peek_last_error() >>> 0; if (!noStart(e)) return false; clear(); const r = useChain(this, x, extra); X.X509_free(x); for (const c of extra) X.X509_free(c); return r });
    if (!ok) bad('SSL_CTX_use_certificate_chain'); clear();
  }
  _store() { this._gen = ++generation; if (this._own) return this._own; let s = S.SSL_CTX_get_cert_store(this._c); if (s === roots()) { s = newRootStore(); S.SSL_CTX_set_cert_store(this._c, s) } return this._own = s }
  addCACert(v) { const b = bytesOf(v); if (!b) return; this._ownCA = true; readCerts(b, (c) => { X.X509_STORE_add_cert(this._store(), c); S.SSL_CTX_add_client_CA(this._c, c); X.X509_free(c) }, true); clear() }
  useOwnCA() { this._ownCA = true } setAllowPartialTrustChain() { X.X509_STORE_set_flags(this._store(), 0x80000) }
  addCRL(v) { const b = bytesOf(v); if (!b) return; clear(); const c = withBio(b, (o) => X.PEM_read_bio_X509_CRL(o, null, null, NIL)); if (!c) { clear(); N.cryptoFail('OPERATION_FAILED', 'Failed to parse CRL') } const s = this._store(); X.X509_STORE_add_crl(s, c); X.X509_STORE_set_flags(s, 12); X.X509_CRL_free(c); this._ownCRL = true; clear() }
  addRootCerts() { this._gen = ++generation; this._ownCRL = false; this._own = 0; const s = roots(); X.X509_STORE_up_ref(s); S.SSL_CTX_set_cert_store(this._c, s); clear() }
  setCipherSuites(s) { clear(); if (!S.SSL_CTX_set_ciphersuites(this._c, z(s))) bad('Failed to set ciphers'); clear() }
  setCiphers(s) { clear(); if (!S.SSL_CTX_set_cipher_list(this._c, z(s))) { const e = N.osslNext(); if (s === '' && (e & 0x7fffff) === 185) { clear(); return } throw N.cryptoError(e, 'Failed to set ciphers') } clear() }
  setSigalgs(s) { clear(); if (!S.SSL_CTX_ctrl(this._c, 98, 0, z(s))) bad(); clear() }
  setECDHCurve(s) { if (s !== 'auto' && !S.SSL_CTX_ctrl(this._c, 92, 0, z(s))) { clear(); N.cryptoFail('OPERATION_FAILED', 'Failed to set ECDH curve') } }
  setDHParam(v) {
    clear(); if (v === true) { S.SSL_CTX_ctrl(this._c, 118, 1, 0); return } const b = bytesOf(v); if (!b) return; const d = withBio(b, (o) => X.PEM_read_bio_DHparams(o, null, null, null)); clear(); if (!d) return;
    X.DH_get0_pqg(d, out, null, null); const n = X.BN_num_bits(at(out)); if (n < 1024) throw N.codeError(T, 'ERR_INVALID_ARG_VALUE', 'DH parameter is less than 1024 bits'); if (!S.SSL_CTX_ctrl(this._c, 3, 0, d)) { clear(); N.cryptoFail('OPERATION_FAILED', 'Error setting temp DH parameter') } X.DH_free(d); return n < 2048 ? 'DH parameter is less than 2048 bits' : undefined;
  }
  setMinProto(v) { S.SSL_CTX_ctrl(this._c, 123, v, 0) } setMaxProto(v) { S.SSL_CTX_ctrl(this._c, 124, v, 0) } getMinProto() { return S.SSL_CTX_ctrl(this._c, 130, 0, 0) >>> 0 } getMaxProto() { return S.SSL_CTX_ctrl(this._c, 131, 0, 0) >>> 0 }
  setOptions(v) { S.SSL_CTX_set_options(this._c, Math.trunc(v)) } setSessionTimeout(v) { S.SSL_CTX_ctrl && S.SSL_CTX_set_timeout(this._c, v) }
  setSessionIdContext(s) { clear(); const b = N.bytes(s); if (S.SSL_CTX_set_session_id_context(this._c, b.length ? b : NIL, b.length) === 1) { this._sid = s; return } const m = N.osslMem((o) => X.ERR_print_errors(o)); throw new TypeError(N.text(m, 0, m.length, 4)) }
  close() { if (!this._c) return; freer.unregister(this); this._free(); this._c = 0; this._cert = this._issuer = this._own = 0; this._ownCA = this._ownCRL = false; this._crlStore = null; this._gen = ++generation }
  loadPKCS12(v, pass) {
    const b = bytesOf(v); if (arguments.length < 1) throw N.codeError(T, 'ERR_MISSING_ARGS', 'PFX certificate argument is mandatory'); if (!b) N.cryptoFail('OPERATION_FAILED', 'Unable to load PFX certificate'); if (arguments.length >= 2 && !ArrayBuffer.isView(pass)) throw N.codeError(T, 'ERR_INVALID_ARG_TYPE', 'Pass phrase must be a buffer'); clear(); this._cert = this._issuer = 0;
    const done = () => { const e = N.osslNext(); clear(); if ((e & 0x7fffff) === 0x8010c || (e & 0x7ffff) === 268) N.cryptoFail('UNSUPPORTED_OPERATION', 'Unsupported PKCS12 PFX data'); throw new Error(cstr(X.ERR_reason_error_string(e)) ?? 'Unknown error') };
    const p12 = withBio(b, (o) => X.d2i_PKCS12_bio(o, null)); if (!p12) done(); const k = N.view(8), c = N.view(8), ca = N.view(8), p = pass ? z('') && (() => { const q = N.bytes(pass), r = new Uint8Array(q.length + 1); r.set(q); return r })() : null; if (!X.PKCS12_parse(p12, p, k, c, ca)) done(); X.PKCS12_free(p12);
    if (!at(k)) N.cryptoFail('OPERATION_FAILED', 'Unable to load private key from PFX data'); if (!at(c)) N.cryptoFail('OPERATION_FAILED', 'Unable to load certificate from PFX data'); const extra = at(ca) ? sk(at(ca)) : []; if (!useChain(this, at(c), extra)) done(); if (S.SSL_CTX_use_PrivateKey(this._c, at(k)) !== 1) done();
    for (const x of extra) { X.X509_STORE_add_cert(this._store(), x); S.SSL_CTX_add_client_CA(this._c, x) } clear();
  }
  getTicketKeys() { return N.buffer(this._keys.slice()) } setTicketKeys(b) { this._keys = N.bytes(b).slice(); return true } enableTicketKeyCallback() { S.SSL_CTX_callback_ctrl(this._c, 72, C.ticketAsk) }
  getCertificate() { return this._cert ? N.newCert(this._cert).raw() : null } getIssuer() { return this._issuer ? N.newCert(this._issuer).raw() : null }
  setEngineKey(name, id) { const e = engine(id); if (X.ENGINE_init(e) !== 1) N.cryptoFail('OPERATION_FAILED', 'Failure to initialize engine'); const k = X.ENGINE_load_private_key(e, z(name), null, null); if (!k) bad('ENGINE_load_private_key'); if (!S.SSL_CTX_use_PrivateKey(this._c, k)) bad('SSL_CTX_use_PrivateKey') }
  setClientCertEngine(id) { if (!S.SSL_CTX_set_client_cert_engine(this._c, engine(id))) bad() }
  get _external() { isCtx(this); return this._ext ??= new N.External() }
  // The store of `source` with this context's revocation lists added.
  _withCRLs(source, trust) {
    const k = this._crlStore; if (k && k.source === source && k.trust === trust._gen && k.own === this._gen) return k.store; const s = X.X509_STORE_new(), own = S.SSL_CTX_get_cert_store(this._c);
    if (!copyStore(source, s, false) || !copyStore(own, s, true) || X.X509_STORE_set1_param(s, X.X509_STORE_get0_param(source)) !== 1 || X.X509_STORE_set_flags(s, 12) !== 1) return 0;
    if (!trust._ownCA && !userRoots && N.option('--use-openssl-ca')) X.X509_STORE_set_default_paths(s); X.X509_STORE_up_ref(source); this._crlStore = { source, trust: trust._gen, own: this._gen, store: s }; return s;
  }
}
N.branded(SecureContext, isCtx);
const engine = (id) => { if (N.option('--permission')) N.cryptoFail('CUSTOM_ENGINE_NOT_SUPPORTED', 'Programmatic selection of OpenSSL engines is unsupported while the experimental permission model is enabled'); clear(); N.openlyCrypto(); const free = N.osslErrors, name = z(id); let e = X.ENGINE_by_id(name); if (!e) { const d = X.ENGINE_by_id(z('dynamic')); if (d && X.ENGINE_ctrl_cmd_string(d, z('SO_PATH'), name, 0) && X.ENGINE_ctrl_cmd_string(d, z('LOAD'), null, 0)) e = d; else if (d) X.ENGINE_free(d) }
  if (!e) { const l = free(); if (!l.length) l.push(`Engine "${id}" was not found`); const x = new Error(l.pop()); if (l.length) x.opensslErrorStack = l; throw x } return e };
for (const [k, v] of Object.entries({ kTicketKeyReturnIndex: 0, kTicketKeyHMACIndex: 1, kTicketKeyAESIndex: 2, kTicketKeyNameIndex: 3, kTicketKeyIVIndex: 4 })) SecureContext[k] = v;
N.SecureContext = SecureContext;
const debug = N.debug('crypto'); let loading = false;
const startLoading = () => { if (loading || N.option('--use-openssl-ca')) return; loading = true; debug?.('Started loading bundled root certificates off-thread'); if (N.env.NODE_EXTRA_CA_CERTS) { debug?.('Started loading extra root certificates off-thread'); N.extraRoots() } if (N.option('--use-system-ca')) debug?.('Started loading system root certificates off-thread') };
N.tls = { startLoadingCertificatesOffThread: startLoading, SecureContext, resetRootCertStore: resetRoots, getUserRootCertificates: () => userRoots.map(pemOf), addBlockedSPKIForTesting(b) { if (!ArrayBuffer.isView(b)) throw N.codeError(T, 'ERR_INVALID_ARG_TYPE', 'SPKI hash must be a buffer'); b = N.bytes(b); if (b.length !== 32) throw N.codeError(RangeError, 'ERR_OUT_OF_RANGE', 'SPKI hash must be 32 bytes'); blockedForTests.push(N.encoded(b.slice(), 'hex')) }, clearBlockedSPKIsForTesting() { blockedForTests.length = 0 } };

// ---- One connection. What the stream below reads goes into `_ein`, what the library wants sent comes out of `_eout`.
class ReadsHello {
  // Looks at the first record of a server's connection before the library does: session id, ticket and name.
  constructor(wrap) { this.w = wrap; this.state = 0; this.got = new Uint8Array(0); this.end = 0 }
  finish() { if (this.state === 3) return; this.state = 3; this.w._cycle() }
  parse() {
    const d = this.got; if (this.state >= 2) return; if (this.state === 0) { if (d.length < 5) return; if (d[0] < 20 || d[0] > 23) return this.finish(); this.size = d[3] << 8 | d[4]; if (this.size >= 16389) return this.finish(); this.state = 1 }
    if (this.size < 6) return this.finish(); if (5 + this.size > d.length) return; if (d[9] !== 3 || d[10] < 1 || d[10] > 3) return this.finish(); let hello = { id: new Uint8Array(0), name: '', ticket: false };
    if (d[5] === 1) { hello = this.hello(d); if (!hello || hello.id.length > 32) return this.finish() } this.state = 2;
    N.callback(this.w, 'onclienthello', { sessionId: N.buffer(hello.id.slice()), servername: hello.name, tlsTicket: hello.ticket });
  }
  hello(d) {
    const u = (i) => d[i] << 8 | d[i + 1], end = d.length, s = 5 + 4 + 2 + 32; if (s + 1 >= end) return null; const id = d.subarray(s + 1, s + 1 + d[s]), c = s + 1 + d[s]; if (c + 1 >= end) return null; const m = c + 2 + u(c); if (m >= end) return null; const e = m + 1 + d[m]; if (e > end) return null; const r = { id, name: '', ticket: false }; if (e === end) return r;
    for (let i = e + 2; i < end;) {
      if (i + 4 > end) return null; const type = u(i), n = u(i + 2); i += 4; if (i + n > end) return null;
      if (type === 0 && n >= 2 && u(i) + 2 <= n) for (let o = 2; o < 2 + u(i);) { if (o + 3 > n || d[i + o] !== 0) break; const l = u(i + o + 1); o += 3; if (o + l > n) break; r.name = N.text(d, i + o, i + o + l, 4); o += l } else if (type === 35) r.ticket = n !== 0; i += n;
    } return r;
  }
}
const big = new Uint8Array(16384);
// Once its SSL is gone it is dead: whatever the program asks of it as a stream is refused.
const whileAlive = (P) => { for (const k of ['readStart', 'readStop', 'shutdown', 'useUserBuffer', 'writev', 'writeBuffer', 'writeUtf8String', 'writeAsciiString', 'writeLatin1String', 'writeUcs2String']) { const f = P[k]; Object.defineProperty(P, k, { value: { [k](...a) { return this._s && this._stream ? f.apply(this, a) : UV.EINVAL } }[k], writable: true, enumerable: false, configurable: true }) } };
class TLSWrap extends N.StreamBase(N.AsyncWrap) {
  constructor(stream, sc, server, busy) {
    super(N.providers.TLSWRAP); N.hide(this); if (!stream) return; const id = ++ids;
    hidden(this, { _stream: stream, _sc: sc, _server: server, _busy: busy, _s: 0, _ein: 0, _eout: 0, _sending: 0, _pend: null, _write1: null, _empty: null, _pendShut: null, _sched: false, _established: false, _eof: false, _shut: false, _inWrite: false, _lib: 0, _depth: 0, _deferred: false, _hello: null, _sessions: false, _awaiting: false, _next: 0, _noResume: false, _certWait: false, _certRunning: false, _askALPN: false, _protos: null, _ocsp: null, _psk: false, _pinned: undefined, _trust: null, _vstore: 0, _err: null, _started: false, _tid: id, _before: undefined });
    const s = this._s = S.SSL_new(sc._c); if (!s) bad('SSL_new'); wraps.set(id, new WeakRef(this)); const c = sc._c; S.SSL_CTX_set_client_hello_cb(c, C.hello, null); S.SSL_CTX_sess_set_get_cb(c, C.getSession); S.SSL_CTX_sess_set_new_cb(c, C.newSession);
    this._free = () => { S.SSL_free(s); wraps.delete(id) }; freer.register(this, this._free, this);
    this._ein = X.BIO_new(X.BIO_s_mem()); this._eout = X.BIO_new(X.BIO_s_mem()); X.BIO_ctrl(this._ein, 130, -1, 0); X.BIO_ctrl(this._eout, 130, -1, 0); S.SSL_set_bio(s, this._ein, this._eout); S.SSL_set_verify(s, 0, C.allow); S.SSL_ctrl(s, 33, 0x14, 0); S.SSL_set_ex_data(s, 0, id); S.SSL_set_info_callback(s, C.info);
    if (server) S.SSL_CTX_callback_ctrl(c, 53, C.servername); S.SSL_CTX_callback_ctrl(c, 63, C.status); S.SSL_set_cert_cb(s, C.cert, null); S[server ? 'SSL_set_accept_state' : 'SSL_set_connect_state'](s);
    this._before = stream._tap; stream._tap = (b) => this._read(b);
  }
  get fd() { return this._s && this._stream ? this._stream.fd : UV.EINVAL }
  _call(f, ...a) { this._lib++; try { return S[f](this._s, ...a) } finally { this._lib-- } }
  _ready() { return this._eout ? X.BIO_ctrl(this._eout, 10, 0, 0) : 0 }
  _pending() { return this._ready() + this._sending }
  get writeQueueSize() { return this._s ? this._pending() : 0 }
  _soon(f) { N.immediate(() => N.inside(this[kId], this[N.kTrig], this, f, true)) }
  _queued(status, error) { if (!this._sched) return; const w = this._write1; if (w) { this._write1 = null; this._told(w, status, error) } }
  _encOut() {
    if (this._hello && this._hello.state !== 3) return; if (this._sending || this._awaiting || this._busy) return; if (this._established && this._write1) this._sched = true; if (!this._s) return;
    const n = this._ready(); if (n === 0) { if (!this._pend?.length) { if (!this._inWrite) this._queued(0); else this._soon(() => this._queued(0)) } return }
    const b = new Uint8Array(n); X.BIO_read(this._eout, b, n); this._sending = n; const r = this._below([b], n); if (r < 0) { this._queued(r); return } if (r !== 1) this._soon(() => this._after(0));
  }
  _below(list, n, req) { const to = this._stream; to._out += n; return to._push(list, { oncomplete: (status) => this._after(status) }, n) }
  _after(status) {
    if (this._empty) { const w = this._empty; this._empty = null; this._told(w, status); return } if (!this._s) status = UV.ECANCELED; if (status) { if (this._shut) return; this._queued(status); return } this._clearIn(); this._sending = 0; this._encOut();
  }
  _clearOut() {
    if (this._hello && this._hello.state !== 3 || this._eof || !this._s) return; X.ERR_set_mark();
    try {
      let n; for (;;) { n = this._call('SSL_read', big, 16384) | 0; if (n <= 0) break; if (this._stream?._state) return; const b = big.slice(0, n); this._got(b); if (!this._s) return }
      const err = S.SSL_get_error(this._s, n); if (err === 6) { if (!this._eof) { this._eof = true; this._got(UV.EOF) } return } if (err !== 1 && err !== 5) return;
      const code = X.ERR_peek_error() >>> 0, e = new Error(lastErrorText()), l = cstr(X.ERR_lib_error_string(code)), r = cstr(X.ERR_reason_error_string(code)); if (l) e.library = l; if (r === null) return; e.reason = r; e.code = 'ERR_SSL_' + r.replaceAll(' ', '_').toUpperCase();
      if (this._pending()) this._encOut(); N.callback(this, 'onerror', e);
    } finally { X.ERR_pop_to_mark() }
  }
  _clearIn() {
    if (this._hello && this._hello.state !== 3 || !this._s || !this._pend?.length) return; const b = this._pend; this._pend = null; X.ERR_set_mark();
    try { const n = this._call('SSL_write', b, b.length) | 0; if (n > 0) return; const err = S.SSL_get_error(this._s, n); if (err === 1 || err === 5) { this._sched = true; this._queued(UV.EPROTO, lastErrorText()); return } this._pend = b } finally { X.ERR_pop_to_mark() }
  }
  _cycle() { if (this._depth === 0 && this._lib) { this._defer(); return } if (++this._depth > 1) return; try { for (; this._depth > 0; this._depth--) { this._clearIn(); this._clearOut(); this._clearIn(); this._flushShut(); this._encOut() } } catch (e) { this._depth = 0; throw e } }
  _defer() { if (this._deferred) return; this._deferred = true; this._soon(() => { this._deferred = false; if (this._s) this._cycle() }) }
  _read(b) {
    if (this._eof) return; if (typeof b === 'number') { this._clearOut(); if (b === UV.EOF) this._eof = true; this._got(b); return } if (!this._s) return; if (this._stream) this._stream._in += b.length;
    if (b.length) X.BIO_write(this._ein, b, b.length); if (this._hello && this._hello.state !== 3) { const h = this._hello, a = new Uint8Array(h.got.length + b.length); a.set(h.got); a.set(b, h.got.length); h.got = a; return h.parse() } this._cycle();
  }
  receive(b) { b = N.bytes(b); for (let i = 0; i < b.length && this._s && this._stream && !this._stream._state; i += 16384) this._read(b.slice(i, i + 16384)) }
  readStart() { return this._stream && !this._eof ? this._stream.readStart() : 0 } readStop() { return this._stream ? this._stream.readStop() : 0 }
  _write(req, list, handle) { const r = super._write(req, list, handle); if (this._err) { req.error = this._err; this._err = null } return r }
  _push(list, req, n) {
    if (!this._s) { this._err = 'Write after DestroySSL'; return UV.EPROTO } N.arm(req, this); const join = () => { list = list.filter((b) => b.length); if (list.length === 1) return list[0].slice(); const a = new Uint8Array(n); let i = 0; for (const b of list) { a.set(b, i); i += b.length } return a };
    if (this._lib) { this._write1 = req; if (n) this._pend = join(); this._defer(); return 1 }
    if (n === 0) { if (this._depth === 0) this._clearOut(); if (this._pending() === 0) { this._empty = req; const r = this._below([new Uint8Array(0)], 0); if (r !== 1) this._soon(() => this._after(0)); return 1 } }
    this._write1 = req; if (n === 0) { this._encOut(); return 1 } const b = join(); X.ERR_set_mark();
    try { const w = this._call('SSL_write', b, n) | 0; if (w <= 0) { const err = S.SSL_get_error(this._s, w); if (err === 1 || err === 5) { this._write1 = null; return UV.EPROTO } this._pend = b } } finally { X.ERR_pop_to_mark() }
    this._inWrite = true; try { this._encOut() } finally { this._inWrite = false } return 1;
  }
  _end(req) {
    if (this._lib) { this._pendShut = req; this._shut = true; this._defer(); return 0 } X.ERR_set_mark(); try { if (this._s && this._call('SSL_shutdown') === 0) this._call('SSL_shutdown') } finally { X.ERR_pop_to_mark() } this._shut = true; this._encOut(); return this._stream._end(req);
  }
  _flushShut() { if (!this._pendShut || !this._s || !S.SSL_is_init_finished(this._s) || this._awaiting) return; const r = this._pendShut; this._pendShut = null; const e = this._end(r); if (e !== 0) this._told(r, e) }
  start() { this._started = true; this._clearOut(); this._encOut() }
  setVerifyMode(ask, reject) { S.SSL_set_verify(this._s, this._server && ask ? reject ? 3 : 1 : 0, C.allow) }
  enableSessionCallbacks() { this._sessions = true; if (this._server) this._hello = new ReadsHello(this) }
  enableKeylogCallback() { S.SSL_CTX_set_keylog_callback(this._sc._c, C.keylog) }
  enableTrace() { if (!this._s) return; N.shim(); S.SSL_set_msg_callback(this._s, N.C('vein_tls_trace', 'libvein.so')(N.sym('ERR_set_mark', 'libcrypto.so.3'), N.sym('ERR_pop_to_mark', 'libcrypto.so.3'), N.sym('SSL_trace', LIB))); S.SSL_ctrl(this._s, 16, 0, X.BIO_new_fd(2, 0)) }
  destroySSL() {
    if (!this._s) return; this._sched = true; this._queued(UV.ECANCELED, 'Canceled because of SSL destruction'); if (this._pendShut) { const r = this._pendShut; this._pendShut = null; this._told(r, UV.ECANCELED) }
    freer.unregister(this); const free = this._free; if (this._lib) N.immediate(free); else free(); this._s = this._ein = this._eout = 0; if (this._stream) this._stream._tap = this._before; this._sc = this._trust = null;
  }
  enableCertCb() { this._certWait = true } enableALPNCb() { this._askALPN = true; S.SSL_CTX_set_alpn_select_cb(S.SSL_get_SSL_CTX(this._s), C.alpn, null) }
  getServername() { const n = S.SSL_get_servername(this._s, 0); return n ? N.latin(n) : false } setServername(s) { S.SSL_ctrl(this._s, 55, 0, z(s)) }
  _pin(name) {
    if (this._pinned !== undefined) return this._pinned === name; this._pinned = name; if (name) { const k = N.bind('symbols').owner_symbol; let o = this; for (let w; (w = o[k]) !== null && typeof w === 'object';) o = w; o.servername = name }
    if (this._sc._sid === '') { if (S.SSL_get_verify_mode(this._s) & 1 || this._psk) { S.SSL_set_options(this._s, 0x4000); this._noResume = true } return true }
    const b = N.bytes(this._sc._sid + '\0' + name), h = new Uint8Array(64); return X.EVP_Digest(b, b.length, h, len, X.EVP_sha256(), null) === 1 && S.SSL_set_session_id_context(this._s, h, 32) === 1;
  }
  _use(sc, strict) {
    const c = sc._c, s = this._s, has = S.SSL_CTX_get0_certificate(c) !== 0; if (!has && !sc._ownCA && !sc._ownCRL) return !strict;
    if (has) { out.fill(0); let r = S.SSL_CTX_ctrl(c, 115, 0, out); const chain = at(out); if (r === 1) r = S.SSL_use_certificate(s, S.SSL_CTX_get0_certificate(c)); if (r === 1) r = S.SSL_use_PrivateKey(s, S.SSL_CTX_get0_privatekey(c)); if (r === 1 && chain) r = S.SSL_ctrl(s, 88, 1, chain); if (r !== 1) return false }
    if (has || sc._ownCA) { const store = S.SSL_CTX_get_cert_store(c); if (S.SSL_ctrl(s, 106, 1, store) !== 1) return false; this._vstore = store; this._trust = sc; S.SSL_set_client_CA_list(s, S.SSL_dup_CA_list(S.SSL_CTX_get_client_CA_list(c))); return true }
    const store = sc._withCRLs(this._vstore || S.SSL_CTX_get_cert_store(S.SSL_get_SSL_CTX(s)), this._trust ?? this._sc); if (!store || S.SSL_ctrl(s, 106, 1, store) !== 1) return false; this._vstore = store; return true;
  }
  setPskIdentityHint(h) { if (!S.SSL_use_psk_identity_hint(this._s, z(h))) { clear(); N.callback(this, 'onerror', N.codeError(Error, 'ERR_TLS_PSK_SET_IDENTIY_HINT_FAILED', 'Failed to set PSK identity hint')) } }
  enablePskCallback() { this._psk = true; S.SSL_set_psk_server_callback(this._s, C.pskServer); S.SSL_set_psk_client_callback(this._s, C.pskClient) }
  certCbDone() {
    const ctx = this.sni_context; if (ctx instanceof SecureContext) { this._sni = ctx; if (!this._use(ctx, false)) bad('CertCbDone') } else if (ctx !== null && typeof ctx === 'object') { N.callback(this, 'onerror', new TypeError('Invalid SNI context')); return }
    this._certRunning = this._certWait = false; this._cycle();
  }
  setALPNProtocols(b) { if (!ArrayBuffer.isView(b)) throw new TypeError('Must give a Buffer as first argument'); b = N.bytes(b).slice(); if (!this._server) S.SSL_set_alpn_protos(this._s, b.length ? b : NIL, b.length); else { this._protos = b; S.SSL_CTX_set_alpn_select_cb(S.SSL_get_SSL_CTX(this._s), C.alpn, null) } }
  setKeyCert(sc) { if (!this._server) return; if (!(sc instanceof SecureContext)) throw new TypeError('Must give a SecureContext as first argument'); if (!this._use(sc, true)) bad('SetKeyCert') }
  _peerChain() { const l = S.SSL_get_peer_cert_chain(this._s); return l } _peer() { return S.SSL_get1_peer_certificate(this._s) }
  getPeerCertificate(full) {
    const lead = this._server ? this._peer() : 0, l = this._peerChain(), chain = l ? sk(l) : []; if (!lead && !chain.length) return undefined; const obj = (c) => { X.X509_up_ref(c); return N.newCert(c).toLegacy() }; if (full !== true) return obj(lead || chain[0]);
    const rest = lead ? [lead, ...chain] : chain.slice(); let c = rest.shift(), o = obj(c); const result = o, by = (x, ca) => X.X509_check_issued(ca, x) === 0;
    for (;;) { const i = rest.findIndex((ca) => by(c, ca)); if (i < 0) break; const ca = obj(rest[i]); o.issuerCertificate = ca; o = ca; [c] = rest.splice(i, 1) }
    while (!by(c, c)) { const ca = issuerIn(S.SSL_CTX_get_cert_store(S.SSL_get_SSL_CTX(this._s)), c); if (!ca) break; const x = obj(ca); o.issuerCertificate = x; o = x; if (c === ca) break; c = ca }
    if (by(c, c)) o.issuerCertificate = o; clear(); return result;
  }
  getPeerX509Certificate() { const l = this._peerChain(); let c = this._server ? this._peer() : 0; if (!c && (!l || !X.OPENSSL_sk_num(l))) return undefined; if (!c) c = X.OPENSSL_sk_delete(l, 0); const rest = l ? sk(l) : []; let issuer; for (const x of rest.reverse()) issuer = N.newCert(X.X509_dup(x), issuer); return N.newCert(c, issuer) }
  getCertificate() { const c = S.SSL_get_certificate(this._s); if (!c) return undefined; X.X509_up_ref(c); return N.newCert(c).toLegacy() } getX509Certificate() { const c = S.SSL_get_certificate(this._s); return c ? N.newCert(X.X509_dup(c)) : undefined }
  getFinished() { return finished(this, 'SSL_get_finished') } getPeerFinished() { return finished(this, 'SSL_get_peer_finished') }
  getSession() { const s = S.SSL_get_session(this._s), b = s ? derSession(s) : null; return b ? N.buffer(b) : undefined }
  setSession(b) { if (!arguments.length) throw N.codeError(T, 'ERR_MISSING_ARGS', 'Session argument is mandatory'); if (!ArrayBuffer.isView(b)) throw N.codeError(T, 'ERR_INVALID_ARG_TYPE', 'Session must be a buffer'); const s = sessionOf(b); if (!s) { clear(); return } const r = S.SSL_set_session(this._s, s); S.SSL_SESSION_free(s); if (r !== 1) throw new Error('SSL_set_session error') }
  isSessionReused() { return S.SSL_session_reused(this._s) === 1 }
  verifyError() {
    const s = this._s, p = this._peer(); let e = 2; if (p) { X.X509_free(p); e = S.SSL_get_verify_result(s) } else { const c = S.SSL_get_current_cipher(s), q = S.SSL_get_session(s); if (c && S.SSL_CIPHER_get_auth_nid(c) === 1048 || q && S.SSL_SESSION_get_protocol_version(q) === 0x304 && S.SSL_session_reused(s)) e = 0 }
    if (e === 0) return null; const why = cstr(X.X509_verify_cert_error_string(e)); if (!why) return undefined; const x = new Error(why); x.code = verifyCodes[e] ?? 'UNSPECIFIED'; return x;
  }
  getCipher() { const c = S.SSL_get_current_cipher(this._s); return c ? { name: cstr(S.SSL_CIPHER_get_name(c)), standardName: cstr(S.SSL_CIPHER_standard_name(c)), version: cstr(S.SSL_CIPHER_get_version(c)) } : undefined }
  loadSession(b) { if (ArrayBuffer.isView(b)) this._next = sessionOf(b) }
  getSharedSigalgs() {
    const n = S.SSL_get_shared_sigalgs(this._s, 0, null, null, null, null, null), l = [], a = N.view(4), h = N.view(4), known = { 6: 'RSA', 912: 'RSA-PSS', 116: 'DSA', 408: 'ECDSA', 1087: 'Ed25519', 1088: 'Ed448' };
    for (let i = 0; i < n; i++) { S.SSL_get_shared_sigalgs(this._s, i, a, h, null, null, null); const k = a.dv.getInt32(0, true); l.push(`${known[k] ?? cstr(X.OBJ_nid2sn(k)) ?? 'UNDEF'}+${cstr(X.OBJ_nid2sn(h.dv.getInt32(0, true))) ?? 'UNDEF'}`) } return l;
  }
  exportKeyingMaterial(n, label, ctx) { const b = new Uint8Array(n), l = N.bytes(label), c = ctx === undefined ? NIL : N.bytes(ctx); clear(); if (S.SSL_export_keying_material(this._s, b, n, l.length ? l : NIL, l.length, c.length ? c : NIL, ctx === undefined ? 0 : c.length, ctx === undefined ? 0 : 1) !== 1) bad('SSL_export_keying_material'); return N.buffer(b) }
  endParser() { this._hello?.finish() } renegotiate() { clear(); if (S.SSL_renegotiate(this._s) !== 1) bad(); clear() }
  getTLSTicket() { const s = S.SSL_get_session(this._s); if (!s) return undefined; out.fill(0); S.SSL_SESSION_get0_ticket(s, out, len); return at(out) ? N.buffer(N.peek(at(out), at(len))) : undefined }
  newSessionDone() { this._awaiting = false; this._cycle() }
  setOCSPResponse(b) { if (!arguments.length) throw N.codeError(T, 'ERR_MISSING_ARGS', 'OCSP response argument is mandatory'); if (!ArrayBuffer.isView(b)) throw N.codeError(T, 'ERR_INVALID_ARG_TYPE', 'OCSP response must be a buffer'); this._ocsp = N.bytes(b).slice() } requestOCSP() { S.SSL_ctrl(this._s, 65, 1, 0) }
  getEphemeralKeyInfo() { if (this._server) return null; out.fill(0); if (!S.SSL_ctrl(this._s, 109, 0, out)) return {}; const k = at(out), id = X.EVP_PKEY_get_base_id(k), bits = X.EVP_PKEY_get_bits(k), r = {}; if (id === 28) { r.type = 'DH'; r.size = bits } else if (id === 408 || id === 1034 || id === 1035) { let n = id; if (id === 408) { const b = N.view(80); X.EVP_PKEY_get_group_name(k, b, 80, len); n = X.OBJ_txt2nid(b) } r.type = 'ECDH'; r.name = cstr(X.OBJ_nid2sn(n)); r.size = bits } X.EVP_PKEY_free(k); return r }
  getProtocol() { return cstr(S.SSL_get_version(this._s)) } getALPNNegotiatedProtocol() { out.fill(0); len.fill(0); S.SSL_get0_alpn_selected(this._s, out, len); const n = len.dv.getUint32(0, true); return n ? N.text(N.peek(at(out), n), 0, n, 4) : false }
  setMaxSendFragment(n) { return S.SSL_ctrl(this._s, 52, n, 0) } writesIssuedByPrevListenerDone() { this._busy = false; this._encOut() }
}
whileAlive(TLSWrap.prototype);
N.counters(TLSWrap.prototype);
const finished = (w, f) => { const n = S[f](w._s, big, 1); if (!n) return undefined; const b = new Uint8Array(n); S[f](w._s, b, n); return N.buffer(b) };
const verifyCodes = {"2": "UNABLE_TO_GET_ISSUER_CERT", "3": "UNABLE_TO_GET_CRL", "4": "UNABLE_TO_DECRYPT_CERT_SIGNATURE", "5": "UNABLE_TO_DECRYPT_CRL_SIGNATURE", "6": "UNABLE_TO_DECODE_ISSUER_PUBLIC_KEY", "7": "CERT_SIGNATURE_FAILURE", "8": "CRL_SIGNATURE_FAILURE", "9": "CERT_NOT_YET_VALID", "10": "CERT_HAS_EXPIRED", "11": "CRL_NOT_YET_VALID", "12": "CRL_HAS_EXPIRED", "13": "ERROR_IN_CERT_NOT_BEFORE_FIELD", "14": "ERROR_IN_CERT_NOT_AFTER_FIELD", "15": "ERROR_IN_CRL_LAST_UPDATE_FIELD", "16": "ERROR_IN_CRL_NEXT_UPDATE_FIELD", "17": "OUT_OF_MEM", "18": "DEPTH_ZERO_SELF_SIGNED_CERT", "19": "SELF_SIGNED_CERT_IN_CHAIN", "20": "UNABLE_TO_GET_ISSUER_CERT_LOCALLY", "21": "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "22": "CERT_CHAIN_TOO_LONG", "23": "CERT_REVOKED", "79": "INVALID_CA", "25": "PATH_LENGTH_EXCEEDED", "26": "INVALID_PURPOSE", "27": "CERT_UNTRUSTED", "28": "CERT_REJECTED", "62": "HOSTNAME_MISMATCH"};
N.define('tls_wrap', { TLSWrap, wrap: (stream, sc, server, busy) => new TLSWrap(stream, need(sc), server === true, busy === true) });
