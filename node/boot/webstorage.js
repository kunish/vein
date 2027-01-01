// Web storage: a table of UTF-16 keys and values; the shape of `src/node_webstorage.cc`.
N.bind('sqlite'); const { q, exec, step, prepare, str, padded } = N.sqlite, OK = 0, CONSTRAINT = 19, ROW = 100, DONE = 101;
const BEGIN = `PRAGMA encoding = 'UTF-16le';
PRAGMA busy_timeout = 3000;
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA temp_store = memory;
PRAGMA optimize;
CREATE TABLE IF NOT EXISTS nodejs_webstorage( key BLOB NOT NULL, value BLOB NOT NULL, PRIMARY KEY(key)) STRICT;
CREATE TABLE IF NOT EXISTS nodejs_webstorage_state( max_size INTEGER NOT NULL DEFAULT 10485760, total_size INTEGER NOT NULL, schema_version INTEGER NOT NULL DEFAULT 0, single_row_ INTEGER NOT NULL DEFAULT 1 CHECK(single_row_ = 1), PRIMARY KEY(single_row_)) STRICT;
CREATE TRIGGER IF NOT EXISTS nodejs_quota_insert AFTER INSERT ON nodejs_webstorage FOR EACH ROW BEGIN UPDATE nodejs_webstorage_state SET total_size = total_size + OCTET_LENGTH(NEW.key) + OCTET_LENGTH(NEW.value);
 SELECT RAISE(ABORT, 'QuotaExceeded') WHERE EXISTS ( SELECT 1 FROM nodejs_webstorage_state WHERE total_size > max_size );
END;
CREATE TRIGGER IF NOT EXISTS nodejs_quota_update AFTER UPDATE ON nodejs_webstorage FOR EACH ROW BEGIN UPDATE nodejs_webstorage_state SET total_size = total_size + ((OCTET_LENGTH(NEW.key) + OCTET_LENGTH(NEW.value)) - (OCTET_LENGTH(OLD.key) + OCTET_LENGTH(OLD.value)));
 SELECT RAISE(ABORT, 'QuotaExceeded') WHERE EXISTS ( SELECT 1 FROM nodejs_webstorage_state WHERE total_size > max_size );
END;
CREATE TRIGGER IF NOT EXISTS nodejs_quota_delete AFTER DELETE ON nodejs_webstorage FOR EACH ROW BEGIN UPDATE nodejs_webstorage_state SET total_size = total_size - (OCTET_LENGTH(OLD.key) + OCTET_LENGTH(OLD.value));
END;
INSERT OR IGNORE INTO nodejs_webstorage_state (total_size) VALUES (0);`;
const out = N.view(8), failed = (r) => { throw N.sqlite.thrown(r) }, check = (r, want = OK) => { if (r !== want) failed(r) };
const wide = (s) => padded(new Uint8Array(%%bufBytes(s, 3))), open = new Set();
N.atExit = ((was) => () => { was?.(); for (const s of open) q.close_v2(s.at) })(N.atExit);
const query = (s, sql, args, f) => { check(prepare(s.at, str(sql), -1, out, 0)); const at = N.get64(out.dv, 0); try { let i = 0; for (const v of args) check(typeof v === 'number' ? q.bind_int(at, ++i, v) : q.bind_blob(at, ++i, v, v.length - 1, -1)); return f(at) } finally { q.finalize(at) } };
const connect = (s) => {
  if (s.at) return; const r = q.open(str(s.location), out), at = N.get64(out.dv, 0); check(r); s.at = at;
  try {
    check(exec(at, str(BEGIN), 0, 0, 0)); const v = query(s, 'SELECT schema_version FROM nodejs_webstorage_state', [], (at) => { check(step(at), ROW); return q.column_int(at, 0) });
    if (v > 1) throw N.codeError(Error, 'ERR_INVALID_STATE', 'localStorage was created with a newer version of Node.js');
    if (v < 1) check(exec(at, str('UPDATE nodejs_webstorage_state SET schema_version = 1;'), 0, 0, 0));
    open.add(s);
  } catch (e) { s.at = 0; q.close_v2(at); throw e }
};
const first = (at) => N.text(N.peek(q.column_blob(at, 0), q.column_bytes(at, 0)), 0, undefined, 3);
const one = (at) => { const r = step(at); if (r === ROW) return first(at); if (r !== DONE) failed(r); return null }, done = (at) => check(step(at), DONE);
const load = (s, k) => { if (typeof k === 'symbol') return s.symbols.get(k); connect(s); return query(s, 'SELECT value FROM nodejs_webstorage WHERE key = ? LIMIT 1', [wide(k)], one) };
const store = (s, k, v) => {
  if (typeof k === 'symbol') { s.symbols.set(k, v); return } v = `${v}`; connect(s);
  query(s, 'INSERT INTO nodejs_webstorage (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value WHERE EXCLUDED.key = key', [wide(k), wide(v)], (at) => {
    const r = step(at); if (r === CONSTRAINT) throw new (N.require('internal/util').lazyDOMExceptionClass())('Setting the value exceeded the quota', 'QuotaExceededError'); check(r, DONE);
  });
};
const remove = (s, k) => { if (typeof k === 'symbol') { s.symbols.delete(k); return } connect(s); query(s, 'DELETE FROM nodejs_webstorage WHERE key = ?', [wide(k)], done) };
const list = (s) => { connect(s); return query(s, 'SELECT key FROM nodejs_webstorage', [], (at) => { const l = []; let r; while ((r = step(at)) === ROW) l.push(first(at)); check(r, DONE); return l }) };
const states = new WeakMap(), of = (o) => states.get(o) ?? (() => { throw new TypeError('Illegal invocation') })(), needs = (a, n, name) => { if (a.length < n) throw N.codeError(TypeError, 'ERR_MISSING_ARGS', `Failed to execute '${name}' on 'Storage': ${n} argument${n === 1 ? '' : 's'} required`) };
// What the prototype has is not looked for in the table.
const inherited = (t, k) => { const p = Reflect.getPrototypeOf(t); return p !== null && Reflect.has(p, k) };
const found = (t, k) => { if (inherited(t, k)) return; const v = load(states.get(t), k); return v === null || v === undefined ? undefined : { value: v, writable: true, enumerable: true, configurable: true } };
const traps = {
  get(t, k, r) { return inherited(t, k) ? Reflect.get(t, k, r) : found(t, k)?.value }, has: (t, k) => inherited(t, k) || found(t, k) !== undefined,
  set(t, k, v) { store(states.get(t), k, v); return true }, deleteProperty(t, k) { remove(states.get(t), k); return true },
  defineProperty(t, k, d) { if ('value' in d) store(states.get(t), k, d.value); return true }, getOwnPropertyDescriptor: found, ownKeys: (t) => list(states.get(t)),
};
class Storage {
  constructor(key, location) { if (key !== B.kConstructorKey) throw N.codeError(TypeError, 'ERR_ILLEGAL_CONSTRUCTOR', 'Illegal constructor'); const s = { at: 0, location, symbols: new Map() }, p = new Proxy(this, traps); states.set(this, s); states.set(p, s); return p }
  get length() { const s = of(this); connect(s); return query(s, 'SELECT count(*) FROM nodejs_webstorage', [], (at) => { check(step(at), ROW); return q.column_int(at, 0) }) }
  clear() { const s = of(this); connect(s); query(s, 'DELETE FROM nodejs_webstorage', [], done) }
  getItem(k) { const s = of(this); needs(arguments, 1, 'getItem'); return load(s, `${k}`) }
  key(i) { const s = of(this); needs(arguments, 1, 'key'); i |= 0; if (i < 0) return null; connect(s); return query(s, 'SELECT key FROM nodejs_webstorage LIMIT 1 OFFSET ?', [i], one) }
  removeItem(k) { const s = of(this); needs(arguments, 1, 'removeItem'); remove(s, `${k}`) }
  setItem(k, v) { const s = of(this); needs(arguments, 2, 'setItem'); store(s, `${k}`, v) }
}
for (const k of ['clear', 'getItem', 'key', 'removeItem', 'setItem', 'length']) Object.defineProperty(Storage.prototype, k, { enumerable: true });
Object.defineProperty(Storage.prototype, 'length', { configurable: false });
return { Storage };
