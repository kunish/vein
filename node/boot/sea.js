// Single executable applications (`src/node_sea.cc`): a program in a note of the executable itself, and what makes such a note.
const { sys } = N, C = N.C, S = N.bind('sea'), MAGIC = 0x143da20, NAME = 'NODE_SEA_BLOB';
const F = { quiet: 1, snapshot: 2, cache: 4, assets: 8, argv: 16 }, KINDS = ['none', 'env', 'cli'];
const debug = (s) => N.debug('sea')?.(s);
const stamp = () => `vein ${N.spec.process.version} ${%%stat(N.home + '/bin/node')?.mtime ?? 0}`;
let found;
N.onRevive(() => { found = undefined });
const at = (fd, n, from) => { const b = new Uint8Array(n); let k = 0; while (k < n) { const r = Number(C('pread')(fd, b.subarray(k), n - k, from + k)); if (r <= 0) break; k += r } return b };
// Where the note's contents lie in the file, and how much there is.
const note = (fd) => {
  const h = new DataView(at(fd, 64, 0).buffer), table = Number(h.getBigUint64(32, true)), size = h.getUint16(54, true), count = h.getUint16(56, true), p = new DataView(at(fd, size * count, table).buffer);
  for (let i = 0; i < count; i++) {
    if (p.getUint32(i * size, true) !== 4) continue;
    const from = Number(p.getBigUint64(i * size + 8, true)), end = from + Number(p.getBigUint64(i * size + 32, true));
    for (let k = from; k + 12 <= end;) {
      const d = new DataView(at(fd, 12, k).buffer), n = d.getUint32(0, true), m = d.getUint32(4, true), text = n && n < 256 ? N.text(at(fd, n, k + 12), 0, n - 1) : '', body = k + 12 + (n + 3 & ~3);
      if (text === NAME) return [body, m]; k = body + (m + 3 & ~3);
    }
  }
};
const open = () => {
  if (found) return found;
  const path = '/proc/self/exe', fd = sys('open')(path, 0x80000, 0), [from, size] = note(fd) ?? []; if (from === undefined) { sys('close')(fd); return N.failed('blob != nullptr') }
  // A snapshot comes last and is not read here: it may be large, and only a new machine can take it in.
  const head = new DataView(at(fd, 9, from).buffer), flags = head.getUint32(4, true); let k = 9; if (head.getUint32(0, true) !== MAGIC) N.failed('(magic) == (kMagic)');
  let b, dv; if (!(flags & F.snapshot)) { b = at(fd, size, from); dv = new DataView(b.buffer) }
  const count = () => { const v = b ? dv.getBigUint64(k, true) : new DataView(at(fd, 8, from + k).buffer).getBigUint64(0, true); k += 8; return Number(v) };
  const bytes = () => { const n = count(), r = b ? b.slice(k, k + n) : at(fd, n, from + k); k += n; return r }, text = () => { const x = bytes(); return N.text(x, 0, x.length) };
  const r = found = { flags, extension: KINDS[head.getUint8(8)], path: text(), code: undefined, cache: undefined, assets: new Map(), argv: [], snapshot: undefined }; debug(`Read SEA flags ${flags.toString(16)}`);
  if (!(flags & F.snapshot)) r.code = text(); if (flags & F.cache) r.cache = text();
  if (flags & F.assets) for (let n = count(); n > 0; n--) { const key = text(); r.assets.set(key, bytes().buffer) }
  if (flags & F.argv) for (let n = count(); n > 0; n--) r.argv.push(text());
  if (flags & F.snapshot) r.snapshot = [from + k, size - k]; sys('close')(fd); return r;
};
const active = () => %%fuse().endsWith('1');
N.sea = {
  active, open,
  // The command line with what the program brings along; the program's own name stands where a file would.
  args(l) {
    const r = open(), more = [...r.argv]; let rest = l.slice(1);
    if (r.extension === 'cli') rest = rest.filter((a) => { if (!a.startsWith('--node-options=')) return true; more.push(...N.splitOptions(a.slice(15)) ?? []); return false });
    return [l[0], ...more, l[0], ...rest];
  },
  cacheOk: () => open().cache === stamp(),
};
N.define('sea', {
  isSea: active, isExperimentalSeaWarningNeeded: () => N.option('--experimental-sea-config') ? true : active() && !(open().flags & F.quiet),
  getAsset(key) { return open().assets.get(String(key))?.slice(0) }, getAssetKeys: () => [...open().assets.keys()],
});

// `--experimental-sea-config`: writes the blob that goes into a copy of the executable.
const say = (s) => { N.stderr(s + '\n'); N.exitWith(1) }, why = (fd) => N.errors.get(fd)?.[1];
const slurp = (path) => { const fd = sys('open')(path, 0x80000, 0); if (fd < 0) return fd; const m = %%stat(path); sys('close')(fd); return m && (m.mode & 0o170000) === 0o040000 ? -21 : new Uint8Array(%%readFile(path)) };
const isText = (v) => typeof v === 'string', isMap = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const configure = (file) => {
  const raw = slurp(file); if (typeof raw === 'number') say(`Cannot read single executable configuration from ${file}: ${why(raw)}`);
  let o; try { o = JSON.parse(N.text(raw, 0, raw.length)); if (!isMap(o)) throw new Error('INCORRECT_TYPE: The JSON element does not have the requested type.') } catch (e) {
    const whole = /[}\]]\s*$/.test(N.text(raw, 0, raw.length)); say(`Cannot parse JSON from ${file}: ${whole ? e.message : 'INCOMPLETE_ARRAY_OR_OBJECT: JSON document ended early in the middle of an object or array.'}`);
  }
  const r = { main: '', output: '', flags: 0, extension: 'env', assets: [], argv: [] }, must = (ok, key, what) => { if (!ok) say(`"${key}" field of ${file} ${what}`) };
  for (const key of Object.keys(o)) { const v = o[key]; switch (key) {
    case 'main': case 'output': must(isText(v) && v, key, 'is not a non-empty string'); r[key] = v; break;
    case 'disableExperimentalSEAWarning': case 'useSnapshot': case 'useCodeCache': must(typeof v === 'boolean', key, 'is not a Boolean'); if (v) r.flags |= { d: F.quiet, S: F.snapshot, C: F.cache }[key[3] === 'S' || key[3] === 'C' ? key[3] : 'd']; break;
    case 'assets': must(isMap(v) && Object.values(v).every(isText), key, 'is not a map of strings'); r.assets = Object.entries(v); if (r.assets.length) r.flags |= F.assets; break;
    case 'execArgv': must(Array.isArray(v) && v.every(isText), key, 'is not an array of strings'); r.argv = v; if (v.length) r.flags |= F.argv; break;
    case 'execArgvExtension': must(isText(v), key, 'is not a string'); must(KINDS.includes(v), key, 'must be one of "none", "env", or "cli"'); r.extension = v;
  } }
  if (r.flags & F.snapshot && r.flags & F.cache) N.stderr('"useCodeCache" is redundant when "useSnapshot" is true\n');
  must(r.main, 'main', 'is not a non-empty string'); must(r.output, 'output', 'is not a non-empty string'); return r;
};
const pack = (r, code) => {
  const parts = [], num = (n) => { const b = new Uint8Array(8); new DataView(b.buffer).setBigUint64(0, BigInt(n), true); parts.push(b) }, put = (v) => { const b = isText(v) ? N.bytes(v) : v; num(b.length); parts.push(b) };
  const head = new Uint8Array(9), dv = new DataView(head.buffer); dv.setUint32(0, MAGIC, true); dv.setUint32(4, r.flags, true); dv.setUint8(8, KINDS.indexOf(r.extension)); parts.push(head); debug(`Write SEA flags ${r.flags.toString(16)}`);
  put(r.main); if (code) put(code); if (r.flags & F.cache) put(stamp());
  if (r.flags & F.assets) { num(r.assets.length); for (const [k, v] of r.assets) { put(k); put(v) } } if (r.flags & F.argv) { num(r.argv.length); for (const a of r.argv) put(a) }
  const all = new Uint8Array(parts.reduce((n, b) => n + b.length, 0)); let k = 0; for (const b of parts) { all.set(b, k); k += b.length } return all;
};
const wrote = (r) => N.stderr(`Wrote single executable preparation blob to ${r.output}\n`);
N.buildSea = (file) => {
  const r = configure(file), code = slurp(r.main); if (typeof code === 'number') say(`Cannot read main script ${r.main}:${why(code)}`);
  const load = () => { r.assets = r.assets.map(([k, path]) => { const b = slurp(path); if (typeof b === 'number') say(`Cannot read asset ${path}: ${why(b)}`); return [k, b] }) };
  if (r.flags & F.snapshot) {
    N.options['--build-snapshot'] = true; N.rest = [r.main]; N.need('snapshot');
    // Once the program is over, its machine goes behind the rest of the blob.
    N.snapshotFor({ code: N.text(code, 0, code.length), path: r.output, before() { if (!N.hasMain()) say(`${r.main} does not invoke v8.startupSnapshot.setDeserializeMainFunction(), which is required for snapshot scripts used to build single executable applications.`); load(); wrote(r); return pack(r) } });
    return;
  }
  if (r.flags & F.cache) { try { %%compile(N.text(code, 0, code.length), r.main, ['exports', 'require', 'module', '__filename', '__dirname'], 0, 0, false) } catch (e) { N.printError(e); say('Cannot generate V8 code cache') } }
  load(); const b = pack(r, code), fd = sys('open')(r.output, 0x80241, 0o644); if (fd < 0) say(`Cannot write output to ${r.output}:${why(fd)}`);
  for (let k = 0; k < b.length;) { const n = Number(sys('write')(fd, b.subarray(k), b.length - k)); if (n < 0) say(`Cannot write output to ${r.output}:${why(n)}`); k += n } sys('close')(fd); wrote(r); N.exitWith(0);
};
