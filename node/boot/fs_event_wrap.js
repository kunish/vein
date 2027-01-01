// Watching files: one inotify descriptor each.
const { sys, UV } = N, init = sys('inotify_init1'), add = sys('inotify_add_watch'), read = sys('read'), close = sys('close');
const FSEvent = N.hidden.FSEvent = class FSEvent extends N.HandleWrap {
  _fd = -1; _begun = false;
  constructor() { super(N.providers.FSEVENTWRAP); N.hide(this) }
  start(path, persistent, recursive, encoding) {
    if (N.permits) { const { isBuffer } = N.require('buffer').Buffer; N.permit('FileSystemRead', isBuffer(path) ? path.toString() : String(path)) }
    const p = N.bytes(path instanceof Uint8Array ? path : new Uint8Array(%%bufBytes(String(path), 1))), z = new Uint8Array(p.length + 1); z.set(p); const fd = init(0x80800); this._begun = true; this._path = N.text(p); N.hide(this); if (fd < 0) return fd;
    const r = add(fd, z, 0xfc6); if (r < 0) { close(fd); this.close(); return r }
    this._fd = fd; this._enc = encoding === undefined || encoding === null ? 'utf8' : String(encoding).toLowerCase(); const at = p.lastIndexOf(47, p.length - 2), base = p.slice(at + 1, p[p.length - 1] === 47 ? -1 : undefined);
    this._poll = { fd, events: 1, call: () => this._read(base) }; N.watch(this._poll); this._start(); if (persistent !== true) this._ref = false; return 0;
  }
  _read(base) {
    const b = N.view(65536), n = read(this._fd, b, b.length); if (n <= 0) return;
    for (let at = 0; at < n && this._fd >= 0;) { const mask = b.dv.getUint32(at + 4, true), len = b.dv.getUint32(at + 12, true); let name = len ? b.slice(at + 16, b.indexOf(0, at + 16)) : base; at += 16 + len; if (mask & 0x8000) continue; N.callback(this, 'onchange', 0, mask & ~6 & 0xfff ? 'rename' : 'change', N.encoded(name, this._enc)) }
  }
  _shut() { if (this._fd >= 0) { N.unwatch(this._poll); close(this._fd); this._fd = -1 } }
};
Object.defineProperty(FSEvent.prototype, 'initialized', { get() { return this._begun && this._state === 0 }, enumerable: false, configurable: false });
for (const k of ['start']) Object.defineProperty(FSEvent.prototype, k, { enumerable: true });
return { FSEvent };
