// The compile cache on disk (`src/compile_cache.cc`): same files, same order of events. What is kept per file is the stamp that
// `cachedData` also is here, not compiled code.
N.bind('permission');
const zlib = N.bind('zlib'), sys = N.sys, W = 0xffffffff, enc = (s) => N.bytes(s), crc = (b, v = 0) => zlib.crc32(b, v) >>> 0;
const hex = (n) => (n >>> 0).toString(16), int = (n) => n | 0, why = (e) => N.errors.get(e)?.[1] ?? 'unknown error', debug = (s) => N.debug('COMPILE_CACHE') && N.stderr(s);
const kinds = [new Uint8Array([0]), new Uint8Array([1])], store = new Map(); let dir = '';
const load = (e) => {
  debug(`[compile cache] reading cache from ${e.file} for ${e.type ? 'ESM' : 'CommonJS'} ${e.source}...`);
  const fd = sys('open')(e.file, 0x80000, 0); if (fd < 0) { debug(` ${why(fd)}\n`); return }
  try {
    let all = new Uint8Array(0); const part = new Uint8Array(65536);
    for (;;) { const n = sys('read')(fd, part, part.length); if (n < 0) { debug(` ${why(n)}\n`); return } if (!n) break; const more = new Uint8Array(all.length + n); more.set(all); more.set(part.subarray(0, n), all.length); all = more }
    if (all.length < 20) { debug(`reading header failed, bytes read ${all.length}\n`); return }
    const d = new DataView(all.buffer), h = [0, 1, 2, 3, 4].map((i) => d.getUint32(i * 4, true)), [magic, size, much, code, own] = h; debug(`[${h.map(int).join(' ')}]...`);
    const differ = (what, want, is) => { debug(`${what} mismatch: expected ${int(want)}, actual ${int(is)}\n`) };
    if (magic !== 0x8adfdbb2) return differ('magic number', 0x8adfdbb2, magic); if (size !== e.size) return differ('code size', e.size, size); if (code !== e.hash) return differ('code hash', e.hash, code);
    const kept = all.slice(20); if (much !== kept.length) return differ('cache size', much, kept.length); if (own !== crc(kept)) return differ('cache hash', own, crc(kept));
    e.cache = kept; debug(` success, size=${kept.length}\n`);
  } finally { sys('close')(fd) }
};
// Called around a compilation: `N.cached(code, name, type)` before it, the function it returns after one that worked.
N.cached = (code, name, type) => {
  if (!dir) return; const key = crc(enc(name), crc(kinds[type])), bytes = enc(code), hash = crc(bytes); let e = store.get(key);
  if (!e || e.hash !== hash) { e = { hash, size: bytes.length, file: `${dir}/${hex(key)}`, source: name, type, cache: null, refreshed: false, persisted: false }; store.set(key, e); load(e) }
  return () => {
    const bad = e.cache !== null && !N.goodCache(e.cache, code); debug(`[compile cache] cache for ${e.source} was ${bad ? 'rejected' : e.cache ? 'accepted' : 'not initialized'}, `);
    if (e.cache && !bad) { debug('keeping the in-memory entry\n'); return } debug(`${e.cache ? 'refreshing' : 'initializing'} the in-memory entry\n`); e.refreshed = true; e.cache = N.bytes(N.cacheOf(code));
  };
};
const persist = () => {
  if (!dir) return;
  for (const e of store.values()) {
    const skip = !e.cache ? 'the cache was not initialized' : !e.refreshed ? 'cache was the same' : e.persisted ? 'cache was already persisted' : ''; if (skip) { debug(`[compile cache] skip ${e.source} because ${skip}\n`); continue }
    const h = [0x8adfdbb2, e.size, e.cache.length, e.hash, crc(e.cache)], all = new Uint8Array(20 + e.cache.length), d = new DataView(all.buffer); h.forEach((v, i) => d.setUint32(i * 4, v, true)); all.set(e.cache, 20);
    debug(`[compile cache] Creating temporary file for cache of ${e.source}...`); const name = new Uint8Array([...enc(`${e.file}.XXXXXX`), 0]), fd = sys('mkstemp')(name); if (fd < 0) { debug(`failed. ${why(fd)}\n`); continue }
    const temp = N.text(name, 0, name.length - 1, 1); debug(` -> ${temp}\n[compile cache] writing cache for ${e.source} to temporary file ${temp} [${h.map(int).join(' ')}]...`);
    const n = sys('write')(fd, all, all.length); sys('close')(fd); if (n < 0) { debug(`failed: ${why(n)}\n`); continue }
    debug(`success\n[compile cache] Renaming ${temp} to ${e.file}...`); const r = sys('rename')(temp, e.file); if (r < 0) { debug(`failed: ${why(r)}\n`); continue } debug('success\n'); e.persisted = true;
  }
  debug('[compile cache] Clear deserialized cache.\n'); store.clear();
};
const enable = (base) => {
  if (N.env.NODE_DISABLE_COMPILE_CACHE !== undefined) { debug('[compile cache] Disabled by NODE_DISABLE_COMPILE_CACHE.\n'); return [3, 'Disabled by NODE_DISABLE_COMPILE_CACHE', ''] }
  if (dir) return [2, '', dir]; const no = (s) => { debug(`[compile cache] ${s}\n`); return [0, s, ''] };
  const tag = `${N.process.version}-x64-${hex(N.bind('v8').cachedDataVersionTag())}-${N.C('getuid')()}`, root = N.fullPath(base), at = `${root}/${tag}`; debug(`[compile cache] resolved path ${base} + ${tag} -> ${at}\n`);
  if (!N.allowed('FileSystemWrite', at)) return no(`Skipping compile cache because write permission for ${at} is not granted`); if (!N.allowed('FileSystemRead', at)) return no(`Skipping compile cache because read permission for ${at} is not granted`);
  let r = 0; for (let i = at.indexOf('/', 1); ; i = at.indexOf('/', i + 1)) { r = sys('mkdir')(i < 0 ? at : at.slice(0, i), 0o777); if (r === -17) r = 0; if (r < 0 && r !== -17 && i < 0 || i < 0) break }
  debug(`[compile cache] creating cache directory ${at}...${r < 0 ? why(r) : 'success'}\n`); if (r < 0) return no(`Cannot create cache directory: ${why(r)}`);
  dir = at; const was = N.atExit; N.atExit = () => { was?.(); persist() }; return [1, '', root];
};
N.compileCache = {
  enable(d) { if (typeof d !== 'string') throw N.codeError(TypeError, 'ERR_INVALID_ARG_TYPE', 'cacheDir should be a string'); return enable(d) }, dir: () => dir,
  flush(keep) { if (keep !== undefined && typeof keep !== 'boolean') throw N.codeError(TypeError, 'ERR_INVALID_ARG_TYPE', 'keepDeserializedCache should be a boolean'); debug('[compile cache] module.flushCompileCache() requested.\n'); persist(); debug('[compile cache] module.flushCompileCache() finished.\n') },
};
