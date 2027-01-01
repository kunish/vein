const { sys } = N, open = sys('open');
class DirHandle extends N.AsyncWrap {
  #fd; #left = []; #end = false; #path;
  constructor(fd, path) { super(N.providers.DIRHANDLE); this.#fd = fd; this.#path = path }
  #next(encoding, size) {
    while (!this.#left.length && !this.#end) { const l = N.entries(this.#fd); if (typeof l === 'number') throw N.uvError(l, 'scandir', undefined, this.#path); if (l) this.#left = l; else this.#end = true }
    if (!this.#left.length) return null; const out = []; for (const [n, t] of this.#left.splice(0, size)) out.push(N.encoded(n, encoding), t); return out;
  }
  read(encoding, size, req) { if (!req) return this.#next(encoding, size); N.fsCall(req, (done) => { let v; try { v = this.#next(encoding, size) } catch (e) { return done(e) } done(null, v) }) }
  close(req) { const fd = this.#fd; this.#fd = -1; if (!req) { if (fd >= 0) N.close(fd); return } N.fsCall(req, (done) => { if (fd >= 0) N.close(fd); done(null) }) }
}
const FA = 'node,node.fs_dir,node.fs_dir.async';
const make = (path) => { const fd = open(N.path(path), 0x90000, 0); if (fd < 0) throw N.uvError(fd, 'opendir', undefined, path); return new DirHandle(fd, path) };
N.bind('fs');
const out = { opendir(path, encoding, req) { if (!req) return make(path); const over = N.traceOn?.(FA) && N.traceLong(FA, 'opendir', { path: String(path) }); return N.fsCall(req, (done) => { over && over({}); let h; try { h = make(path) } catch (e) { return done(e) } done(null, h) }) }, opendirSync: (path) => N.traced ? N.traced('node,node.fs_dir,node.fs_dir.sync', 'fs_dir.sync.opendir', () => make(path)) : make(path), DirHandle };
return N.permits ? N.guardFiles(out) : out;
