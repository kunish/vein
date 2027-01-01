// `package.json` as the loaders read it.
const cache = new Map();
const plain = (v) => v === undefined || v === null ? undefined : typeof v === 'string' ? v : typeof v === 'object' || typeof v === 'boolean' || typeof v === 'number' ? JSON.stringify(v) : undefined;
const text = (p) => p.startsWith('file://') ? N.require('internal/url').fileURLToPath(p) : p;
const read = (path, isESM, base, specifier) => {
  if (cache.has(path)) return cache.get(path);
  let s; try { s = %%readFile(path, true) } catch { cache.set(path, undefined); return undefined }
  let j;
  try { j = JSON.parse(s.charCodeAt(0) === 0xfeff ? s.slice(1) : s); if (j !== null && typeof j === "object" && !Array.isArray(j)) Object.setPrototypeOf(j, null); if (j === null || typeof j !== 'object' || Array.isArray(j)) throw new Error('"${path}" is not an object') } catch (e) {
    const err = N.codeError(Error, 'ERR_INVALID_PACKAGE_CONFIG', `Invalid package config ${path}.`);
    if (isESM && base !== undefined) { let b = base; try { b = text(base) } catch {} err.message = `Invalid package config ${path} while importing "${specifier}" from ${b}.` } throw nodeError(err);
  }
  const type = j.type === 'module' || j.type === 'commonjs' ? j.type : 'none';
  const str = (v) => typeof v === 'string' ? v : undefined;
  const exp = (v) => v === undefined ? undefined : v === null ? undefined : typeof v === 'string' ? JSON.stringify(v).slice(1, -1) === v ? v : v : JSON.stringify(v);
  const r = [str(j.name), str(j.main), type, plain(j.imports), exp(j.exports), path];
  r.scripts = j.scripts; r.json = j; cache.set(path, r); return r;
};
const nodeError = (e) => { const s = e.stack; Object.defineProperty(e, 'stack', { value: String(s).replace(/^Error/, `Error [${e.code}]`), writable: true, configurable: true }); return e };
N.nodeError = nodeError;
const give = (r) => r && [r[0], r[1], r[2], r[3], r[4], r[5]];
const nearest = (file) => { let d = file; for (;;) { const at = d.lastIndexOf('/'); if (at < 0) return; d = d.slice(0, at); if (!N.allowed('FileSystemRead', d) || d.endsWith('/node_modules')) return; const r = read(`${d}/package.json`); if (r) return r; if (d === '') return } };
const scope = (url) => { let u = new (N.require('internal/url').URL)('./package.json', url); const { fileURLToPath } = N.require('internal/url'); for (;;) { if (u.pathname.endsWith('/node_modules/package.json')) break; let p; try { p = fileURLToPath(u) } catch { return url } const r = read(p); if (r) return r; const last = u.pathname; u = new (N.require('internal/url').URL)('../package.json', u); if (u.pathname === last) break } try { return fileURLToPath(u) } catch { return url } };
return {
  readPackageJSON: (path, isESM, base, specifier) => (N.permit('FileSystemRead', path), give(read(path, isESM, base, specifier))),
  getNearestParentPackageJSONType: (file) => nearest(file)?.[2] ?? 'none', getNearestParentPackageJSON: (file) => give(nearest(file)),
  getPackageScopeConfig: (url) => { const r = scope(url); return typeof r === 'string' ? r : give(r) },
  getPackageType: (url) => { const r = scope(url); return typeof r === 'string' ? undefined : r[2] === 'none' ? undefined : r[2] },
enableCompileCache: (dir) => { N.need('compile_cache'); return N.compileCache.enable(dir) }, getCompileCacheDir: () => N.compileCache?.dir() ?? '', flushCompileCache(keep) { N.need('compile_cache'); N.compileCache.flush(keep) },
  setLazyPathHelpers(meta, url) { const file = N.require('internal/url').fileURLToPath(url); meta.dirname = file.slice(0, file.lastIndexOf('/')); meta.filename = file },
};
