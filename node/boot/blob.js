// Blobs: a list of pieces, each some bytes or a stretch of a file.
const { sys } = N;
const hidden = (o, k, v) => Object.defineProperty(o, k, { value: v, writable: true });
class Blob { constructor(parts) { hidden(this, N.kBlob, parts) } getReader() { return new BlobReader(this[N.kBlob]) }
  slice(from, to) { const out = []; let at = 0; for (const p of this[N.kBlob]) { const a = Math.max(from - at, 0), b = Math.min(to - at, p.size); if (a < b || p.whole === 0) out.push(p.path ? { ...p, from: p.from + a, size: b - a } : { bytes: p.bytes.subarray(a, b), size: b - a }); at += p.size } return new Blob(out) } }
N.Blob = Blob;
class BlobReader extends N.AsyncWrap {
  constructor(parts) { super(N.providers.BLOBREADER); hidden(this, '_l', parts.slice()) ; hidden(this, '_at', 0); hidden(this, '_done', false) }
  pull(f) {
    if (this._done) { N.callback(this, f, 0); return 0 }
    const p = this._l[0]; if (!p) { this._done = true; N.callback(this, f, 0, undefined); return 0 }
    if (!p.path) { this._l.shift(); N.callback(this, f, 1, p.bytes.slice().buffer); return 1 }
    N.requests.add(this);
    N.work(() => { N.requests.delete(this); const n = Math.min(65536, p.size - this._at), b = new Uint8Array(n); let r = -1; const st = stat(p.path); if (st && st.mtime === p.mtime && st.size === p.whole) { const fd = sys('open')(p.path, 0x80000, 0); if (fd >= 0) { r = sys('pread64')(fd, b, n, p.from + this._at); sys('close')(fd) } }
      if (r === 0 && p.whole === 0) { this._l.shift(); this.pull(f); return } if (r <= 0) { this._done = true; N.callback(this, f, -1, undefined); return } this._at += r; if (this._at >= p.size) { this._l.shift(); this._at = 0 } N.callback(this, f, 1, b.slice(0, r).buffer) }); return 2;
  }
}
const stat = (path) => { const b = N.view(144); if (sys('stat')(path, b) < 0) return null; const size = Number(b.dv.getBigInt64(48, true)); return { size, mode: b.dv.getUint32(24, true), mtime: `${b.dv.getBigInt64(88, true)}.${b.dv.getBigInt64(96, true)}` } };
const store = new Map(), piece = (b) => ({ bytes: b, size: b.length });
return {
  createBlob(list) { const out = []; for (const s of list) { if (s instanceof Blob) out.push(...s[N.kBlob]); else if (s.byteLength) { const b = new Uint8Array(s.byteLength); b.set(N.bytes(s)); out.push(piece(b)) } } return new Blob(out) },
  storeDataObject(id, blob, length, type) { store.set(id, [blob, length, type]) }, getDataObject: (id) => { const e = store.get(id); return e && [...e] },
  revokeObjectURL(u) { const m = /^blob:nodedata:([^:]*)$/.exec(u); if (m) store.delete(m[1]) },
  concat(list) { const l = list.map((v) => N.bytes(v)); let n = 0; for (const b of l) n += b.length; const o = new Uint8Array(n); n = 0; for (const b of l) { o.set(b, n); n += b.length } return o.buffer },
  createBlobFromFilePath(path) { N.permit('FileSystemRead', String(path)); const st = stat(String(path)); if (!st || (st.mode & 0xf000) !== 0x8000) throw N.codeError(TypeError, 'ERR_INVALID_ARG_VALUE', 'Unable to open file as blob'); return [new Blob([{ path: String(path), from: 0, size: st.size, whole: st.size, mtime: st.mtime }]), st.size] },
};
