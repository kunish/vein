// C functions that call back. The C side runs on a stack of its own: when it calls one of our functions we
// switch to the engine's stack, let JavaScript answer, and switch back. The switching is a page of machine code (x86-64).
const { C, sys } = N;
const code = '0000000000000000535541544155415641574c8b1de7ffffff4d8b1b498923498b6308498b4318415f415e415d415c5d5bc34c89dbf20f1083c8000000f20f108bd0000000ffb388000000ffb380000000ff7378ff7370ff7368ff7360488b7b30488b7338488b5340488b4b484c8b43504c8b4b58b802000000ff532848894320f20f1183d8000000488b2331c0415f415e415d415c5d5bc3535541544155415641574c8b1d56ffffff4d8b1b4d8953104989bb900000004989b398000000498993a000000049898ba80000004d8983b00000004d898bb8000000488d442438498983c0000000f2410f1183e000000049896308498b23b801000000415f415e415d415c5d5bc3';
const memcpy = C('memcpy');
const COMMON = 0x99, SLOTS = 2048, FIRST = 0x140, STACK = 512 * 1024;
const page = 0x140 + SLOTS * 16;
const map = (n, how) => { const at = C('mmap')(0, n, 3, 0x22 | how, -1, 0); if (at < 0) throw new Error('mmap failed'); return at };
const put = (dv, at, v) => { if (typeof v === 'bigint') { dv.setBigUint64(at, BigInt.asUintN(64, v), true); return } dv.setUint32(at, v >>> 0, true); dv.setInt32(at + 4, Math.floor(v / 4294967296), true) };
const get = (dv, at) => dv.getInt32(at + 4, true) * 4294967296 + dv.getUint32(at, true);
let base = 0, cellAt = 0; const cell = N.view(8), slots = [], free = [], stacks = []; let depth = 0, next = 0;
N.onRevive(() => { base = 0; depth = next = 0; slots.length = free.length = stacks.length = 0 });
const begin = () => {
  const b = N.view(page); for (let i = 0; i < code.length / 2; i++) b[i] = parseInt(code.slice(i * 2, i * 2 + 2), 16);
  put(b.dv, 0, cellAt = N.addr(cell));
  for (let i = 0; i < SLOTS; i++) { const at = FIRST + i * 16; b[at] = 0x41; b[at + 1] = 0xba; b.dv.setUint32(at + 2, i, true); b[at + 6] = 0xe9; b.dv.setInt32(at + 7, COMMON - (at + 11), true) }
  base = map(page, 0); C('memcpy')(base, b, page); if (C('mprotect')(base, page, 5) < 0) throw new Error('mprotect failed');
};
// Gives the address of a C function that calls `f` with up to six numbers (then the address of the ones on the stack, and a float).
// `failed` is what C is told when `f` throws; the error comes out of the call that led there.
N.cb = (f, failed = 0) => { if (!base) begin(); const i = free.length ? free.pop() : next++; if (i >= SLOTS) throw new Error('too many C callbacks'); slots[i] = { f, failed }; return base + FIRST + i * 16 };
N.cbFree = (at) => { const i = (at - base - FIRST) / 16; slots[i] = undefined; free.push(i) };
const state = () => { const s = stacks[depth] ??= (() => { const top = map(STACK, 0x20000) + STACK - 1024, b = N.view(256); return { b, dv: b.dv, at: N.addr(b), top } })(); return s };
const utf8 = (t) => { const x = %%bufBytes(t, 1), b = new Uint8Array(x.byteLength + 1); b.set(new Uint8Array(x)); return b };
// Like `N.C`, for functions that may call back. `.f` gives the floating result.
N.CB = (name, lib) => { let fp = 0; return (...a) => { fp ||= typeof name === 'number' ? name : N.fn(name, lib); if (!fp) throw new Error('no C function ' + name); return N.callAt(fp, a) } };
N.callAt = (fp, a, floats) => {
  if (!base) begin();
  if (fp < 65536) fp = %%at(fp);
  const s = state(), { dv, at } = s; let keep; depth++;
  // Text has to live until C is done with it.
  for (let i = 0; i < a.length; i++) if (typeof a[i] === 'string') { if (!keep) a = keep = [...a]; keep[i] = utf8(a[i]) }
  if (floats) { dv.setFloat64(200, floats[0] ?? 0, true); dv.setFloat64(208, floats[1] ?? 0, true) }
  let error, failed = false;
  try {
    let x = %%cross(at, cellAt, base, s.top, fp, a);
    while (typeof x === 'object') {
      const h = slots[x[0]]; let r = 0;
      if (h) try { r = h.f(x[1], x[2], x[3], x[4], x[5], x[6], x[7], x[8]) } catch (e) { if (!failed) { failed = true; error = e } r = h.failed; if (%%exiting()) throw e }
      x = %%cross(at, cellAt, base, 0, r);
    }
    if (failed) throw error;
    N.lastFloat = dv.getFloat64(216, true); last = dv;
    return x;
  } finally { depth--; keep = undefined }
};
// All 64 bits of the last result.
let last; N.lastBig = () => last.getBigInt64(32, true);
// Reading what C points to.
const eight = N.view(8);
N.word = (at) => { memcpy(eight, at, 8); return get(eight.dv, 0) };
N.int32 = (at) => { memcpy(eight, at, 4); return eight.dv.getInt32(0, true) };
N.poke = (at, v, n = 8) => { put(eight.dv, 0, v); memcpy(at, eight, n) };
N.put64 = put; N.get64 = get;
