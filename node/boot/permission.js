// What the program may do, with --permission (`src/permission/`).
const parts = { fs: ['FileSystem', ''], 'fs.read': ['FileSystemRead', '--allow-fs-read'], 'fs.write': ['FileSystemWrite', '--allow-fs-write'], child: ['ChildProcess', '--allow-child-process'], wasi: ['WASI', '--allow-wasi'], worker: ['WorkerThreads', '--allow-worker'], inspector: ['Inspector', ''], addon: ['Addon', '--allow-addons'] };
const flags = { __proto__: null }; for (const k in parts) flags[parts[k][0]] = parts[k][1];
const on = N.permits = !!N.option('--permission'), o = N.option;
const resolved = N.fullPath = (p) => { const out = []; if (!p.startsWith('/')) p = %%cwd() + '/' + p; for (const x of p.split('/')) if (x === '..') out.pop(); else if (x && x !== '.') out.push(x); return '/' + out.join('/') };

// A tree of beginnings, one letter apart, as Node has it down to its oddities.
class Node {
  kids = new Map(); any = null; leaf = false; constructor(prefix = '') { this.prefix = prefix }
  child(p) {
    if (!p && !this.leaf) { this.leaf = true; return this }
    const k = this.kids.get(p[0]); if (!k) { const n = new Node(p); this.kids.set(p[0], n); return n }
    const was = k.end; let i = 0;
    for (; i < k.prefix.length; i++) if (i >= p.length || p[i] !== k.prefix[i]) {
      const mine = k.prefix.slice(0, i), rest = k.prefix.slice(i); k.prefix = rest; const n = new Node(mine); n.kids.set(rest[0], k); this.kids.set(mine[0], n); return n.child(p.slice(i));
    }
    if (was) k.leaf = true; return k.child(p.slice(i));
  }
  next(path, at) {
    if (at >= path.length) return null; if (this.kids.size > 1 && this.kids.has('*')) return this.kids.get('*');
    const k = this.kids.get(path[at]); if (!k) return null;
    for (const c of k.prefix) { if (c === '*') return k; if (at >= path.length && c === '/') continue; if (path[at++] !== c) return null } return k;
  }
  get end() { return !this.kids.size || this.leaf }
}
class Tree {
  root = new Node();
  has(path, empty) {
    let n = this.root, at = 0; if (!n.kids.size) return empty;
    while (true) { if (at === path.length && n.end) return true; n = n.next(path, at); if (!n) return false; at += n.prefix.length; if (n.any && path.length >= at - 2) return true }
  }
  add(path) { let n = this.root, at = 0; for (let i = 1; i <= path.length; i++) { const star = path[i - 1] === '*'; if (star || i === path.length) n = n.child(path.substr(at, i)); if (star) { n = n.any ??= new Node(); at = i } } }
}
const isFolder = (p) => { const b = N.view(256); return N.sys('stat')(p, b) === 0 && (b.dv.getUint32(24, true) & 0xf000) === 0x4000 };
class Files {
  none = true; all = false; tree = new Tree();
  allow(list) { for (const x of list) { if (x === '*') { this.none = false; this.all = true; return } let p = resolved(x); if (isFolder(p)) p += p.endsWith('/') ? '*' : '/*'; if (!this.tree.has(p, false)) { this.tree.add(p); this.none = false } } }
  ok(p) { if (!p) return this.all; return !this.none && (this.all || this.tree.has(resolved(p), true)) }
}
const reads = new Files(), writes = new Files();
const allowed = N.allowed = (scope, what = '') => {
  if (!on) return true;
  switch (scope) {
    case 'FileSystem': return reads.all && writes.all; case 'FileSystemRead': return reads.ok(what); case 'FileSystemWrite': return writes.ok(what);
    case 'ChildProcess': return !!o('--allow-child-process'); case 'WASI': return !!o('--allow-wasi'); case 'WorkerThreads': return !!o('--allow-worker'); case 'Addon': return !!o('--allow-addons');
  }
  return false;
};
const textOf = (p) => typeof p === 'string' ? p : ArrayBuffer.isView(p) ? N.text(new Uint8Array(p.buffer, p.byteOffset, p.byteLength), 0, p.byteLength, 1) : String(p);
const denied = N.denied = (scope, what = '') => { const f = flags[scope], e = N.codeError(Error, 'ERR_ACCESS_DENIED', `Access to this API has been restricted. ${f ? `Use ${f} to manage permissions.` : ''}`); e.permission = scope; e.resource = what; return e };
const check = N.permit = (scope, what = '') => { if (on && !allowed(scope, what)) throw denied(scope, what) };

if (on) {
  if (!o('--allow-addons')) { N.options['--addons'] = false; N.options['--no-addons'] = true }
  const list = [...o('--allow-fs-read') ?? []];
  if (!N.hasEval && !o('--interactive')) { const first = N.rest[0] ?? ''; list.push(...o('--require') ?? []); if (first !== 'inspect') list.push(first) }
  reads.allow(list); writes.allow(o('--allow-fs-write') ?? []);
}
// Which arguments of what `fs` calls are paths to read or to write. In the first list a call with a request is told of it there.
const R = 'FileSystemRead', W = 'FileSystemWrite';
const quiet = { access: [[R, 0]], stat: [[R, 0]], statfs: [[R, 0]], link: [[R, 0], [W, 0], [W, 1]], rename: [[R, 0], [W, 0], [W, 1]], unlink: [[W, 0]], realpath: [[R, 0]], readdir: [[R, 0]], open: 1, openFileHandle: 1, copyFile: [[R, 0], [W, 1]], chown: [[W, 0]], lchown: [[W, 0]], mkdtemp: [[W, 0]], opendir: [[R, 0]] };
const loud = { existsSync: [[R, 0]], symlink: [[R, 0], [W, 0], [W, 1]], readlink: [[R, 0]], rmdir: [[W, 0]], mkdir: [[W, 0]], chmod: [[W, 0]], utimes: [[W, 0]], lutimes: [[W, 0]], getFormatOfExtensionlessFile: [[R, 0]], cpSyncCheckPaths: [[R, 0], [W, 1]], cpSyncOverrideFile: [[R, 0], [W, 1]], cpSyncCopyDir: [[R, 0], [W, 1]], readFileUtf8: 1, writeFileUtf8: 2, opendirSync: [[R, 0]] };
const opening = (flag) => { const l = [], how = flag & 3; if (how !== 1) l.push([R, 0]); if (how !== 0 || flag & 0x640) l.push([W, 0]); return l };
N.guardFiles = (out) => {
  if (!on) return out;
  for (const [table, asks] of [[quiet, true], [loud, false]]) for (const k in table) {
    const f = out[k]; if (typeof f !== 'function') continue;
    const guarded = { [k](...a) {
      const list = table[k] === 1 ? opening(+a[1]) : table[k] === 2 ? opening(+a[2]) : table[k];
      if (typeof a[0] !== 'number') for (const [scope, i] of list) { const what = textOf(a[i]) + (k === 'mkdtemp' ? 'XXXXXX' : ''); if (allowed(scope, what)) continue; const e = denied(scope, what); const req = asks ? a.find((x) => x === out.kUsePromises || x !== null && typeof x === 'object' && typeof x.oncomplete === 'function') : undefined; if (req === undefined) throw e; if (req === out.kUsePromises) return Promise.reject(e); N.callback(req, 'oncomplete', e); return }
      return Reflect.apply(f, this, a);
    } }[k];
    Object.defineProperty(guarded, 'length', { value: f.length, configurable: true }); out[k] = guarded;
  }
  return out;
};
return Object.freeze({ has(scope, what) { const p = parts[scope]; return p ? allowed(p[0], what === undefined ? '' : String(what)) : false } });
