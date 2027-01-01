// SQLite over the system's library; the shape of `src/node_sqlite.cc`.
N.need('ffi');
const LIB = 'libsqlite3.so.0', fns = (make) => new Proxy({ __proto__: null }, { get: (o, k) => o[k] ??= make(k, LIB) });
const q = fns((k) => N.C('sqlite3_' + k, LIB)), ses = fns((k) => N.C('sqlite3session_' + k, LIB));
// The ones that may run a function of the program's.
const back = fns((k) => N.CB('sqlite3_' + k, LIB)), applyChanges = N.CB('sqlite3changeset_apply', LIB);
const OK = 0, ABORT = 4, BUSY = 5, LOCKED = 6, ROW = 100, DONE = 101, INTEGER = 1, FLOAT = 2, TEXT = 3, BLOB = 4, NULL = 5, COPY = -1;
const { isPromise } = N.bind('types'), own = (o, k) => Object.prototype.hasOwnProperty.call(o, k), isObject = (v) => v !== null && typeof v === 'object' || typeof v === 'function', isInt32 = (v) => typeof v === 'number' && (v | 0) === v;
const argType = (m) => N.codeError(TypeError, 'ERR_INVALID_ARG_TYPE', m), badState = (m) => N.codeError(Error, 'ERR_INVALID_STATE', m);
// Text and bytes for C: never at address 0, not even when there are none.
const padded = (b) => { const r = new Uint8Array(b.length + 1); r.set(b); return r }, str = (s) => padded(N.bytes(String(s)));
const out = N.view(16), outWord = () => N.get64(out.dv, 0);
const float = (name) => { let at = 0; return (a, f) => N.callAt(at ||= N.fn('sqlite3_' + name, LIB), a, f) };
const bindDouble = float('bind_double'), resultDouble = float('result_double');
const real = (name) => { const f = float(name); return (...a) => { f(a); return N.lastFloat } }, whole = (name) => { const f = float(name); return (...a) => { f(a); return N.lastBig() } };
const reader = (from) => ({ type: q[from + '_type'], int: q[from + '_int64'], big: whole(from + '_int64'), real: real(from + '_double'), text: q[from + '_text'], blob: q[from + '_blob'], bytes: q[from + '_bytes'] });
const ofColumn = reader('column'), ofValue = reader('value');
const read = (r, bigs, a, i) => {
  switch (r.type(a, i)) {
    case INTEGER: {
      const near = r.int(a, i), safe = near >= -9007199254740991 && near <= 9007199254740991;
      if (bigs) return safe ? BigInt(near) : r.big(a, i);
      if (safe) return near;
      throw N.codeError(RangeError, 'ERR_OUT_OF_RANGE', `Value is too large to be represented as a JavaScript number: ${r.big(a, i)}`);
    }
    case FLOAT: return r.real(a, i);
    case TEXT: return N.cstr(r.text(a, i)) ?? '';
    case BLOB: { const at = r.blob(a, i); return N.peek(at, r.bytes(a, i)) }
    default: return null;
  }
};

// Errors.
const failure = (message) => { const e = new Error(message); e.code = 'ERR_SQLITE_ERROR'; return e };
const byCode = (code) => { const s = N.cstr(q.errstr(code)), e = failure(s); e.errcode = code; e.errstr = s; return e };
const ofConnection = (at) => { const code = q.extended_errcode(at), e = failure(N.cstr(q.errmsg(at))); e.errcode = code; e.errstr = N.cstr(q.errstr(code)); return e };
// What a function of the program's threw comes before what SQLite makes of it.
const thrown = (d) => { if (d.pending) { const [e] = d.pending; d.pending = undefined; throw e } };
const check = (d, r, want = OK) => { thrown(d); if (r !== want) throw ofConnection(d.at) };

// What is open, apart from the objects that stand for it, so that those can be collected.
const open = new Set();
const finalize = (s) => { if (s.at) { q.finalize(s.at); s.at = 0 } s.d.statements.delete(s) };
const endSession = (s) => { if (s.at && s.d.at) { ses.delete(s.at); s.d.sessions.delete(s); s.at = 0 } };
const shut = (d) => {
  for (const s of d.statements) finalize(s);
  for (const s of d.sessions) endSession(s);
  return q.close_v2(d.at);
};
const closed = (d) => { d.at = 0; open.delete(d); for (const f of d.functions) N.cbFree(f); d.functions.length = 0 };
const drop = (d) => { for (const b of d.backups) b.cleanup(); d.backups.clear(); if (d.at) { shut(d); closed(d) } };
const quiet = (f) => { f.quiet = true; return f };
const lostDatabases = new FinalizationRegistry(quiet(drop)), lostStatements = new FinalizationRegistry(quiet(finalize)), lostSessions = new FinalizationRegistry(quiet(endSession));
N.atExit = ((was) => () => { was?.(); for (const d of [...open]) drop(d) })(N.atExit);

// Classes as templates make them: methods can be listed and are for their own kind only.
const kept = Symbol('state');
const define = (C, methods, getters = {}) => {
  const guard = (f, name) => ({ [name](...a) { if (!isObject(this) || !own(this, kept) || !(this instanceof C)) throw new TypeError('Illegal invocation'); return Reflect.apply(f, this[kept], [a, this]) } })[name];
  for (const k of Object.keys(methods)) Object.defineProperty(C.prototype, k, { value: guard(methods[k], k), writable: true, enumerable: true, configurable: true });
  const got = Object.keys(getters).map((k) => [k, { get: guard(getters[k], k), enumerable: true, configurable: false }]);
  return (o, state) => { for (const [k, d] of got) Object.defineProperty(o, k, d); Object.defineProperty(o, kept, { value: state }); return o };
};
const made = Symbol('made'), sealed = (name) => ({ [name]: class { constructor(key) { if (key !== made) throw N.codeError(TypeError, 'ERR_ILLEGAL_CONSTRUCTOR', 'Illegal constructor') } } })[name];
const record = (keys, values) => { const o = { __proto__: null }; for (let i = 0; i < keys.length; i++) o[keys[i]] = values[i]; return o };
const flag = (o, name, was, note = `The "options.${name}" argument must be a boolean.`) => { const v = o[name]; if (v === undefined) return was; if (typeof v !== 'boolean') throw argType(note); return v };

const pathOf = (path, name) => {
  if (typeof path === 'string') { if (!path.includes('\0')) return path } else if (path instanceof Uint8Array) { const b = N.bytes(path); if (!b.includes(0)) return b } else if (isObject(path)) {
    const { href } = path;
    if (typeof href === 'string' && !href.includes('\0')) { if (!href.startsWith('file:')) throw N.codeError(TypeError, 'ERR_INVALID_URL_SCHEME', 'The URL must be of scheme file:'); return href }
  }
  throw argType(`The "${name}" argument must be a string, Uint8Array, or URL without null bytes.`);
};
const pathBytes = (p) => typeof p === 'string' ? str(p) : padded(p);

// Databases.
const connect = (d) => {
  if (d.at) throw badState('database is already open');
  const { o } = d, r = q.open_v2(pathBytes(o.location), out, (o.readOnly ? 1 : 6) | 64, 0); d.at = outWord();
  try {
    check(d, r);
    check(d, q.db_config(d.at, 1013, +o.dqs, 0)); check(d, q.db_config(d.at, 1014, +o.dqs, 0)); check(d, q.db_config(d.at, 1002, +o.foreignKeys, out));
    q.busy_timeout(d.at, o.timeout);
    if (d.extensions) { if (N.option('--permission')) throw N.codeError(Error, 'ERR_LOAD_SQLITE_EXTENSION', 'Cannot load SQLite extensions when the permission model is enabled.'); check(d, q.db_config(d.at, 1005, 1, 0)) }
  } finally { open.add(d) }
};
const isOpen = (d) => { if (!d.at) throw badState('database is not open') };
const text = (v, name) => { if (typeof v !== 'string') throw argType(`The "${name}" argument must be a string.`); return str(v) };
// Gives a JavaScript value to SQLite as what a function came to.
const answer = (ctx, v) => {
  const bad = (m) => q.result_error(ctx, m, -1);
  if (v === null || v === undefined) q.result_null(ctx);
  else if (typeof v === 'number') resultDouble([ctx], [v]);
  else if (typeof v === 'string') { const b = str(v); q.result_text(ctx, b, b.length - 1, COPY) } else if (ArrayBuffer.isView(v)) { const b = padded(N.bytes(v)); q.result_blob(ctx, b, b.length - 1, COPY) } else if (typeof v === 'bigint') { if (BigInt.asIntN(64, v) !== v) bad('BigInt value is too large for SQLite'); else q.result_int64(ctx, v) } else if (isPromise(v)) bad('Asynchronous user-defined functions are not supported');
  else bad('Returned JavaScript value cannot be converted to a SQLite value');
};
// Runs what a function has to do. SQLite is told that it failed, and what was thrown is kept for the call that led here.
const within = (d, ctx, f) => { try { f() } catch (e) { d.pending ??= [e]; q.result_error(ctx, '', 0) } };
const argsAt = (n, at, bigs) => { const l = []; for (let i = 0; i < (n | 0); i++) l.push(read(ofValue, bigs, N.word(at + i * 8))); return l };
const callable = (d, f) => { const at = N.cb(f); d.functions.push(at); return at };

const DatabaseSync = { DatabaseSync: function(path, options) {
  if (!new.target) throw N.codeError(TypeError, 'ERR_CONSTRUCT_CALL_REQUIRED', 'Cannot call constructor without `new`');
  const o = { location: pathOf(path, 'path'), readOnly: false, foreignKeys: true, dqs: false, timeout: 0, bigs: false, arrays: false, bare: true, unknown: false };
  let start = true, extensions = false;
  if (arguments.length > 1) {
    if (!isObject(options)) throw argType('The "options" argument must be an object.');
    start = flag(options, 'open', true); o.readOnly = flag(options, 'readOnly', false); o.foreignKeys = flag(options, 'enableForeignKeyConstraints', true); o.dqs = flag(options, 'enableDoubleQuotedStringLiterals', false); extensions = flag(options, 'allowExtension', false);
    const { timeout } = options; if (timeout !== undefined) { if (!isInt32(timeout)) throw argType('The "options.timeout" argument must be an integer.'); o.timeout = timeout }
    o.bigs = flag(options, 'readBigInts', false); o.arrays = flag(options, 'returnArrays', false); o.bare = flag(options, 'allowBareNamedParameters', true); o.unknown = flag(options, 'allowUnknownNamedParameters', false);
  }
  const d = { at: 0, o, extensions, loading: extensions, statements: new Set(), sessions: new Set(), backups: new Set(), functions: [], pending: undefined };
  asDatabase(this, d); Object.defineProperty(this, Symbol.for('sqlite-type'), { value: 'node:sqlite', writable: true, enumerable: true, configurable: true }); lostDatabases.register(this, d);
  if (start) connect(d);
} }.DatabaseSync;
Object.defineProperty(DatabaseSync, 'prototype', { writable: false });
const asDatabase = define(DatabaseSync, {
  open() { connect(this) },
  close() { isOpen(this); const r = shut(this); check(this, r); closed(this) },
  prepare([sql], db) { isOpen(this); const b = text(sql, 'sql'), r = back.prepare_v2(this.at, b, -1, out, 0), at = outWord(); check(this, r); return statement(db, this, at) },
  exec([sql]) { isOpen(this); check(this, back.exec(this.at, text(sql, 'sql'), 0, 0, 0)) },
  function(a) {
    isOpen(this); const name = text(a[0], 'name'), i = a.length < 3 ? 1 : 2; let bigs = false, any = false, how = 1;
    if (i > 1) { const o = a[1]; if (!isObject(o)) throw argType('The "options" argument must be an object.'); bigs = flag(o, 'useBigIntArguments', false); any = flag(o, 'varargs', false); if (flag(o, 'deterministic', false)) how |= 0x800; if (flag(o, 'directOnly', false)) how |= 0x80000 }
    const f = a[i]; if (typeof f !== 'function') throw argType('The "function" argument must be a function.');
    const run = callable(this, (ctx, n, at) => within(this, ctx, () => answer(ctx, Reflect.apply(f, undefined, argsAt(n, at, bigs)))));
    check(this, q.create_function_v2(this.at, name, any ? -1 : f.length | 0, how, 0, run, 0, 0, 0));
  },
  location([name]) { isOpen(this); let b = str('main'); if (name !== undefined) b = text(name, 'dbName'); return N.cstr(q.db_filename(this.at, b)) || null },
  aggregate([name, o]) {
    isOpen(this); name = str(name); const { start } = o; if (start === undefined) throw argType('The "options.start" argument must be a function or a primitive value.');
    const { step } = o; if (typeof step !== 'function') throw argType('The "options.step" argument must be a function.');
    const { result } = o, bigs = flag(o, 'useBigIntArguments', false), any = flag(o, 'varargs', false), direct = flag(o, 'directOnly', false), { inverse } = o;
    if (inverse !== undefined && typeof inverse !== 'function') throw argType('The "options.inverse" argument must be a function.');
    const n = any ? -1 : Math.max(step.length - 1, inverse ? inverse.length - 1 : 0, 0), values = new Map();
    const at = (ctx) => { const k = q.aggregate_context(ctx, 8); let v = values.get(k); if (!v) values.set(k, v = { value: typeof start === 'function' ? Reflect.apply(start, null, []) : start, window: false, k }); return v };
    const stepping = (f) => callable(this, (ctx, n, args) => within(this, ctx, () => { const v = at(ctx); v.value = Reflect.apply(f, undefined, [v.value, ...argsAt(n, args, bigs)]) }));
    const valued = (last) => callable(this, (ctx) => within(this, ctx, () => {
      const v = at(ctx); if (!last) v.window = true; else values.delete(v.k); if (last && v.window) return;
      answer(ctx, typeof result === 'function' ? Reflect.apply(result, null, [v.value]) : v.value);
    }));
    check(this, q.create_window_function(this.at, name, n, 1 | (direct ? 0x80000 : 0), 0, stepping(step), valued(true), inverse ? valued(false) : 0, inverse ? stepping(inverse) : 0, 0));
  },
  createSession(a, db) {
    let table = '', name = 'main';
    if (a.length > 0) { const [o] = a; if (!isObject(o)) throw argType('The "options" argument must be an object.'); for (const k of ['table', 'db']) if (own(o, k)) { const v = o[k]; if (typeof v !== 'string') throw argType(`The "options.${k}" argument must be a string.`); if (k === 'db') name = v; else table = v } }
    isOpen(this); check(this, ses.create(this.at, str(name), out)); const s = { at: outWord(), d: this }; this.sessions.add(s);
    check(this, ses.attach(s.at, table === '' ? 0 : str(table))); const o = asSession(new Session(made), s); lostSessions.register(o, s); return o;
  },
  applyChangeset([changes, o]) {
    isOpen(this); if (!(changes instanceof Uint8Array)) throw argType('The "changeset" argument must be a Uint8Array.');
    let onConflict, filter;
    if (o !== undefined) {
      if (!isObject(o)) throw argType('The "options" argument must be an object.');
      ({ onConflict } = o); if (onConflict !== undefined && typeof onConflict !== 'function') throw argType('The "options.onConflict" argument must be a function.');
      if (own(o, 'filter')) { ({ filter } = o); if (typeof filter !== 'function') throw argType('The "options.filter" argument must be a function.') }
    }
    const b = padded(N.bytes(changes)), x = N.cb((_, table) => !filter || !!Reflect.apply(filter, null, [N.cstr(table)])), y = N.cb((_, kind) => { if (!onConflict) return 2; const r = Reflect.apply(onConflict, null, [kind | 0]); return isInt32(r) ? r : -1 }, 2);
    let r; try { r = applyChanges(this.at, b.length - 1, b, x, y, 0) } finally { N.cbFree(x); N.cbFree(y) }
    thrown(this); if (r === OK) return true; if (r === ABORT) return false; const e = failure(N.cstr(q.errstr(r))); e.errcode = r; throw e;
  },
  enableLoadExtension([allow]) {
    if (typeof allow !== 'boolean') throw argType('The "allow" argument must be a boolean.');
    if (!this.extensions && allow) throw badState('Cannot enable extension loading because it was disabled at database creation.');
    this.loading = allow; check(this, q.db_config(this.at, 1005, +allow, 0));
  },
  loadExtension([path, entry]) {
    isOpen(this); if (!this.extensions || !this.loading) throw badState('extension loading is not allowed');
    const b = text(path, 'path'); N.permit('FileSystemRead', path); const r = back.load_extension(this.at, b, entry === undefined ? 0 : str(entry), out);
    if (r !== OK) { const at = outWord(), m = N.cstr(at); q.free(at); throw N.codeError(Error, 'ERR_LOAD_SQLITE_EXTENSION', m) }
  },
}, { isOpen() { return this.at !== 0 }, isTransaction() { isOpen(this); return q.get_autocommit(this.at) === 0 } });

// Statements.
const StatementSync = sealed('StatementSync'), StatementSyncIterator = sealed('StatementSyncIterator'), Session = sealed('Session');
const alive = (s) => { if (!s.at) throw badState('statement has been finalized') };
const bindOne = (s, v, i) => {
  let r;
  if (typeof v === 'number') r = bindDouble([s.at, i], [v]);
  else if (typeof v === 'string') { const b = str(v); r = q.bind_text(s.at, i, b, b.length - 1, COPY) } else if (v === null) r = q.bind_null(s.at, i);
  else if (ArrayBuffer.isView(v)) { const b = padded(N.bytes(v)); r = q.bind_blob(s.at, i, b, b.length - 1, COPY) } else if (typeof v === 'bigint') { if (BigInt.asIntN(64, v) !== v) throw N.codeError(TypeError, 'ERR_INVALID_ARG_VALUE', 'BigInt value is too large to bind.'); r = q.bind_int64(s.at, i, v) } else throw argType(`Provided value cannot be bound to SQLite parameter ${i}.`);
  check(s.d, r);
};
const bind = (s, a) => {
  check(s.d, q.reset(s.at)); check(s.d, q.clear_bindings(s.at)); let next = 1, from = 0; const o = a[0];
  if (isObject(o) && !ArrayBuffer.isView(o)) {
    if (s.bare && !s.names) {
      s.names = new Map(); const n = q.bind_parameter_count(s.at);
      for (let i = 1; i <= n; i++) {
        const full = N.cstr(q.bind_parameter_name(s.at, i)); if (full === null) continue; const short = full.slice(1), was = s.names.get(short);
        if (was === undefined) s.names.set(short, full); else if (was !== full) throw badState(`Cannot create bare named parameter '${short}' because of conflicting names '${was}' and '${full}'.`);
      }
    }
    for (const k of Object.keys(o)) {
      let i = q.bind_parameter_index(s.at, str(k)); if (i === 0 && s.bare) { const full = s.names?.get(k); if (full !== undefined) i = q.bind_parameter_index(s.at, str(full)) }
      if (i === 0) { if (s.unknown) continue; throw badState(`Unknown named parameter '${k}'`) }
      bindOne(s, o[k], i);
    }
    from = 1;
  }
  for (let i = from; i < a.length; i++) { for (;;) { const at = q.bind_parameter_name(s.at, next); if (!at || N.cstr(at)[0] === '?') break; next++ } bindOne(s, a[i], next++) }
};
const nameOf = (s, i) => { const at = q.column_name(s.at, i); if (!at) throw badState(`Cannot get name of column ${i}`); return N.cstr(at) };
const names = (s) => { const n = q.column_count(s.at), l = []; for (let i = 0; i < n; i++) l.push(nameOf(s, i)); return l };
const row = (s, keys) => { const n = q.column_count(s.at), l = []; for (let i = 0; i < n; i++) l.push(read(ofColumn, s.bigs, s.at, i)); return s.arrays ? l : record(keys ?? names(s), l) };
const step = (s) => back.step(s.at);
const statement = (db, d, at) => { const s = { at, d, bigs: d.o.bigs, arrays: d.o.arrays, bare: d.o.bare, unknown: d.o.unknown, names: undefined }; d.statements.add(s); const o = asStatement(new StatementSync(made), s); holders.set(o, db); lostStatements.register(o, s); return o };
const holders = new WeakMap();
const setting = (key, name) => function([v]) { alive(this); if (typeof v !== 'boolean') throw argType(`The "${name}" argument must be a boolean.`); this[key] = v };
const asStatement = define(StatementSync, {
  iterate(a, o) { alive(this); bind(this, a); const it = asIterator(new StatementSyncIterator(made), { s: this, o, done: false }); Object.setPrototypeOf(StatementSyncIterator.prototype, globalThis.Iterator.prototype); return it },
  all(a) { alive(this); bind(this, a); try { const l = []; let keys, r; while ((r = step(this)) === ROW) { thrown(this.d); if (!this.arrays) keys ??= names(this); l.push(row(this, keys)) } check(this.d, r, DONE); return l } finally { q.reset(this.at) } },
  get(a) { alive(this); bind(this, a); try { const r = step(this); thrown(this.d); if (r === DONE) return; if (r !== ROW) throw ofConnection(this.d.at); if (q.column_count(this.at) !== 0) return row(this) } finally { q.reset(this.at) } },
  run(a) { alive(this); bind(this, a); step(this); check(this.d, q.reset(this.at)); const { at } = this.d; return this.bigs ? { lastInsertRowid: lastRow(at), changes: BigInt(q.changes64(at)) } : { lastInsertRowid: q.last_insert_rowid(at), changes: q.changes64(at) } },
  columns() { alive(this); const n = q.column_count(this.at), l = [], a = (f, i) => N.cstr(f(this.at, i)); for (let i = 0; i < n; i++) l.push(record(['column', 'database', 'name', 'table', 'type'], [a(q.column_origin_name, i), a(q.column_database_name, i), nameOf(this, i), a(q.column_table_name, i), a(q.column_decltype, i)])); return l },
  setAllowBareNamedParameters: setting('bare', 'allowBareNamedParameters'), setAllowUnknownNamedParameters: setting('unknown', 'enabled'), setReadBigInts: setting('bigs', 'readBigInts'), setReturnArrays: setting('arrays', 'returnArrays'),
}, {
  sourceSQL() { alive(this); return N.cstr(q.sql(this.at)) },
  expandedSQL() { alive(this); const at = q.expanded_sql(this.at); if (!at) throw failure('Expanded SQL text would exceed configured limits'); const t = N.cstr(at); q.free(at); return t },
});
const lastRow = whole('last_insert_rowid');
const result = (done, value) => record(['done', 'value'], [done, value]);
const asIterator = define(StatementSyncIterator, {
  next() { const { s } = this; alive(s); if (this.done) return result(true, null); const r = step(s); if (r !== ROW) { check(s.d, r, DONE); q.reset(s.at); return result(true, null) } thrown(s.d); return result(false, row(s)) },
  return() { alive(this.s); q.reset(this.s.at); this.done = true; return result(true, null) },
});

// Sessions, which record what changes.
const changes = (f) => function() { isOpen(this.d); if (!this.at) throw badState('session is not open'); const o = N.view(16); check(this.d, f(this.at, o, N.addr(o) + 8)); const at = N.get64(o.dv, 8), b = N.peek(at, o.dv.getInt32(0, true)); q.free(at); return b };
const asSession = define(Session, { changeset: changes(ses.changeset), patchset: changes(ses.patchset), close() { isOpen(this.d); if (!this.at) throw badState('session is not open'); endSession(this) } });

const backup = { backup(sourceDb, destination, options) {
  if (arguments.length < 1 || !isObject(sourceDb)) throw argType('The "sourceDb" argument must be an object.');
  if (!(sourceDb instanceof DatabaseSync) || !own(sourceDb, kept)) throw new TypeError('Illegal invocation');
  const d = sourceDb[kept]; isOpen(d); if (typeof destination !== 'string') throw argType('The "destination" argument must be a string.');
  let rate = 100, source = 'main', target = 'main', progress;
  if (arguments.length > 2) {
    if (!isObject(options)) throw argType('The "options" argument must be an object.');
    const name = (k, was) => { const v = options[k]; if (v === undefined) return was; if (typeof v !== 'string') throw argType(`The "options.${k}" argument must be a string.`); return v };
    const r = options.rate; if (r !== undefined) { if (!isInt32(r)) throw argType('The "options.rate" argument must be an integer.'); rate = r }
    source = name('source', source); target = name('target', target);
    ({ progress } = options); if (progress !== undefined && typeof progress !== 'function') throw argType('The "options.progress" argument must be a function.');
  }
  const { promise, resolve, reject } = Promise.withResolvers(); let dest = 0, job = 0; const b = N.view(16);
  const me = { cleanup() { if (job) { q.backup_finish(job); job = 0 } if (dest) { q.close_v2(dest); dest = 0 } } }, over = () => { me.cleanup(); d.backups.delete(me) }, bad = (e) => { over(); reject(e); return promise };
  d.backups.add(me);
  const r = q.open_v2(str(destination), b, 6, 0); dest = N.get64(b.dv, 0); if (r !== OK) return bad(ofConnection(dest));
  job = q.backup_init(dest, str(target), d.at, str(source)); if (!job) return bad(ofConnection(dest));
  const go = () => N.inside(0, 0, {}, () => {
    if (!job) return; const r = q.backup_step(job, rate); if (r !== OK && r !== DONE && r !== BUSY && r !== LOCKED) return void bad(byCode(r));
    const totalPages = q.backup_pagecount(job), remainingPages = q.backup_remaining(job);
    if (remainingPages !== 0) { if (progress) try { Reflect.apply(progress, null, [{ totalPages, remainingPages }]) } catch (e) { return void bad(e) } sourceDb; N.work(go); return }
    if (r !== DONE) return void bad(ofConnection(dest));
    over(); resolve(totalPages);
  });
  N.work(go); return promise;
} }.backup;
Object.defineProperty(backup, 'length', { value: 2, configurable: true });
// For web storage.
N.sqlite = { q, exec: back.exec, step: back.step, prepare: back.prepare_v2, str, padded, thrown: byCode, argsOf: (at) => ofConnection(at) };
return { DatabaseSync, StatementSync, backup };
