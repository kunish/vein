// Copies of values for other places, message ports and broadcast channels.
const P = N.privateSymbols, S = N.symbols, U = N.bind('util').constants;
const kind = %%kind, mode = P.transfer_mode_private_symbol;
let deserializer;
const DOMException = N.contextExports.DOMException;
const cloneError = (text, code = 'DataCloneError') => new ErrorHere(text, code);
const describe = (v) => typeof v === 'symbol' ? v.toString() : typeof v === 'function' ? Function.prototype.toString.call(v) : `#<${Object.getPrototypeOf(v)?.constructor?.name ?? 'Object'}>`;
const errorNames = ['EvalError', 'RangeError', 'ReferenceError', 'SyntaxError', 'TypeError', 'URIError'];
const portState = new WeakMap();
// Takes a value apart into a plan that `rebuild` can follow anywhere, in the order `src/node_messaging.cc` has.
const U0 = { u: 1 }, sliceOf = ArrayBuffer.prototype.slice, hasOwn = Object.prototype.hasOwnProperty;
const UNSUPPORTED = 'Cannot clone object of unsupported type.', NEEDED = 'Object that needs transfer was found in message but not listed in transferList', NOT_VALID = 'Found invalid value in transferList.', NO_TRANSFER = 'Cannot transfer object of unsupported type.';
const isNative = (v) => portState.has(v) || v instanceof N.HandleWrap || v instanceof N.AsyncWrap || N.isExternal(v) || !!v[N.kBlob] || !!N.nativeKey?.(v);
const marked = (v) => typeof v[mode] === 'number' && hasOwn.call(v, mode);
const modeOf = (v) => portState.has(v) ? isShut(portState.get(v)) ? 0 : U.kTransferable : N.FileHandle && v instanceof N.FileHandle ? N.FileHandle.free(v) ? U.kTransferable : 0 : v[N.kBlob] || N.nativeKey?.(v) ? U.kCloneable : isNative(v) ? 0 : v[mode];
let ErrorHere = DOMException;
const plan = N.plan = (value, transfer = [], from, realm) => { const was = ErrorHere; if (realm) ErrorHere = realm.parts.exports.DOMException; try { return planned(value, transfer, from) } finally { ErrorHere = was } };
const planned = (value, transfer, from) => {
  const seen = new Map(), buffers = new Set(), hosts = [], out = [], bufs = [], sabs = [], natives = [];
  for (const t of transfer) {
    if (t === null || typeof t !== 'object' && typeof t !== 'function') throw cloneError(NOT_VALID);
    if (t[P.untransferable_object_private_symbol] !== undefined) throw cloneError(NO_TRANSFER);
    if (kind(t) === 'ArrayBuffer' && !%%isShared(t)) { if (t.detached || %%wasmOwned(t)) throw cloneError(NO_TRANSFER); if (buffers.has(t)) throw cloneError('Transfer list contains duplicate ArrayBuffer'); buffers.add(t); continue }
    if (t === from) throw cloneError('Transfer list contains source port');
    if (!isNative(t) && !marked(t)) throw cloneError(NOT_VALID);
    if (portState.has(t) && isShut(portState.get(t))) throw cloneError('MessagePort in transfer list is already detached');
    if (hosts.includes(t)) throw cloneError(`Transfer list contains duplicate ${t.constructor?.name ?? 'Object'}`);
    if (modeOf(t) !== U.kTransferable) throw cloneError(NOT_VALID);
    hosts.push(t);
  }
  for (let i = 0; i < hosts.length; i++) { if (isNative(hosts[i])) continue; const f = hosts[i][S.messaging_transfer_list_symbol]; if (typeof f !== 'function') continue; const l = f.call(hosts[i]); if (Array.isArray(l)) for (const x of l) if (x !== null && typeof x === 'object' && (isNative(x) || marked(x)) && !hosts.includes(x)) hosts.push(x) }
  const moving = hosts.length, places = hosts.map((h) => { out.push({}); return out.length - 1 });
  const props = (v, o) => { const l = []; o.p = l; for (const k of Object.keys(v)) if (hasOwn.call(v, k)) l.push(k, walk(v[k])) };
  const walk = (v) => {
    const t = typeof v;
    if (v === null || t === 'boolean' || t === 'string') return { v }; if (t === 'number') return Number.isFinite(v) && !Object.is(v, -0) ? { v } : { n: Object.is(v, -0) ? '-0' : String(v) }; if (t === 'undefined') return U0; if (t === 'bigint') return { b: String(v) };
    if (t === 'symbol') throw cloneError(`${describe(v)} could not be cloned.`);
    if (seen.has(v)) return { r: seen.get(v) };
    const common = N.sharedAddress?.(v); if (common) { const id = out.push({ t: 'struct', x: common }) - 1; seen.set(v, id); return { r: id } }
    const k = kind(v), plain = k !== 'Array' && k !== 'ArrayBuffer' && k !== 'Typed' && k !== 'DataView';
    if (plain && (isNative(v) || marked(v))) {
      const m = modeOf(v); if (m === 0) throw cloneError(UNSUPPORTED);
      let i = hosts.indexOf(v);
      if (i < 0 || i >= moving) { if (m & U.kTransferable) throw cloneError(NEEDED); if (i < 0) { i = hosts.push(v) - 1; places.push(out.push({}) - 1) } }
      seen.set(v, places[i]); return { r: places[i] };
    }
    if (t === 'function') throw cloneError(`${describe(v)} could not be cloned.`);
    const id = out.length, o = {}, w = k === 'Object' && %%wasmParcel(v); out.push(o); seen.set(v, id);
    if (w) {
      if (w.kind === 'Module') { o.t = 'wasm'; o.x = walk(%%wasmBytes(w.id)); return { r: id } }
      if (w.kind !== 'Memory' || !%%wasmLimits(w.id)[2]) throw cloneError(`${describe(v)} could not be cloned.`);
      o.t = 'pages'; o.x = { id: w.id, most: w.most }; return { r: id };
    }
    switch (k) {
      case 'Array': o.t = 'array'; o.n = v.length; props(v, o); break;
      case 'Object': case 'Arguments': case 'Global': o.t = 'object'; props(v, o); break;
      case 'Date': o.t = 'date'; o.a = String(Date.prototype.getTime.call(v)); break;
      case 'RegExp': o.t = 'regexp'; o.a = [v.source, v.flags]; break;
      case 'Boxed': { const u = %%unbox(v); if (typeof u === 'symbol') throw cloneError('#<Symbol> could not be cloned.'); o.t = 'boxed'; o.a = walk(u); break }
      case 'Map': { o.t = 'map'; const l = []; Map.prototype.forEach.call(v, (b, a) => l.push(a, b)); o.x = l.map(walk); break }
      case 'Set': { o.t = 'set'; const l = []; Set.prototype.forEach.call(v, (a) => l.push(a)); o.x = l.map(walk); break }
      case 'ArrayBuffer': if (%%isShared(v)) { o.t = 'same'; o.x = sabs.push(v) - 1; break } o.t = 'buffer'; if (buffers.has(v)) { o.b = bufs.push(v) - 1; break } if (v.detached) throw cloneError('An ArrayBuffer is detached and could not be cloned.'); o.b = bufs.push(sliceOf.call(v, 0)) - 1; break;
      case 'Typed': case 'DataView': { const name = k === 'DataView' ? 'DataView' : Object.getOwnPropertyDescriptor(Object.getPrototypeOf(Uint8Array.prototype), Symbol.toStringTag).get.call(v); o.t = 'view'; o.name = name; o.at = v.byteOffset; o.n = k === 'DataView' ? v.byteLength : v.length; o.x = walk(v.buffer); break }
      case 'Error': { o.t = 'error'; let name; try { name = String(v.name) } catch {} o.name = errorNames.includes(name) ? name : 'Error'; const m = Object.getOwnPropertyDescriptor(v, 'message'); if (m && 'value' in m) o.message = String(m.value); const c = Object.getOwnPropertyDescriptor(v, 'cause'); o.stack = typeof v.stack === 'string' ? v.stack : undefined; if (c && 'value' in c) o.cause = walk(c.value); break }
      case 'Proxy': if (N.isEnv(v)) { o.t = 'object'; props({ ...v }, o); break }
      default: throw cloneError(`${describe(v)} could not be cloned.`);
    }
    return { r: id };
  };
  // What travels by moving goes last, so that a value that can not be copied leaves everything as it was.
  const root = walk(value), left = [];
  for (const b of buffers) { const m = N.takeBuffer(b), i = bufs.indexOf(b); if (i >= 0) bufs[i] = m }
  for (let i = 0; i < hosts.length; i++) {
    const v = hosts[i], o = out[places[i]];
    if (portState.has(v)) { if (isShut(portState.get(v))) throw cloneError(UNSUPPORTED); o.t = 'port'; o.port = N.detachPort(v) } else if (N.FileHandle && v instanceof N.FileHandle) { o.t = 'fd'; o.fd = v.releaseFD() } else if (v[N.kBlob] || N.nativeKey?.(v)) { o.t = 'native'; o.x = natives.push(v) - 1 } else {
      const f = v[i < moving ? S.messaging_transfer_symbol : S.messaging_clone_symbol], r = typeof f === 'function' ? f.call(v) : undefined;
      if (r === null || typeof r !== 'object') { if (typeof v[i < moving ? S.messaging_clone_symbol : S.messaging_transfer_symbol] === 'function' || i >= moving) props(Object.assign(o, { t: 'object' }) && v, o); else throw cloneError(UNSUPPORTED); continue }
      o.t = 'host'; o.info = String(r.deserializeInfo); o.x = walk(r.data);
    }
  }
  return { root, out, hosts: places, bufs, sabs, natives };
};
N.TypeErrorClass = TypeError;
N.takeBuffer = (v) => { const b = v.transfer(); return b };
const elsewhere = () => N.codeError(Error, 'ERR_MESSAGE_TARGET_CONTEXT_UNAVAILABLE', 'A message object could not be deserialized successfully in the target vm.Context');
N.rebuild = (p, rec) => {
  const realm = rec ? rec.global : globalThis, made = [], ports = rec ? new realm.Array() : [];
  if (p.more) { p.natives = N.rebuild(p.more)[0].map(N.unpackNative); p.more = null }
  const get = (x) => 'v' in x ? x.v : 'r' in x ? make(x.r) : 'n' in x ? +x.n : 'b' in x ? BigInt(x.b) : undefined;
  const fill = (o, l) => { for (let i = 0; i < l.length; i += 2) Object.defineProperty(o, l[i], { value: get(l[i + 1]), writable: true, enumerable: true, configurable: true }) };
  const make = (id) => {
    if (id in made) return made[id];
    const o = p.out[id]; let v;
    const keep = (x) => made[id] = v = x;
    switch (o.t) {
      case 'object': fill(keep(new realm.Object()), o.p); break;
      case 'wasm': keep(%%wasmUnparcel('Module', get(o.x))); break; case 'pages': keep(%%wasmUnparcel('Memory', o.x)); break;
      case 'array': { const a = keep(new realm.Array()); a.length = o.n; fill(a, o.p); break }
      case 'date': keep(new realm.Date(+o.a)); break; case 'regexp': keep(new realm.RegExp(...o.a)); break; case 'boxed': keep(realm.Object(get(o.a))); break;
      case 'map': { const m = keep(new realm.Map()); for (let i = 0; i < o.x.length; i += 2) m.set(get(o.x[i]), get(o.x[i + 1])); break } case 'set': { const s = keep(new realm.Set()); for (const x of o.x) s.add(get(x)); break }
      case 'buffer': { const b = p.bufs[o.b]; if (rec) Object.setPrototypeOf(b, realm.ArrayBuffer.prototype); keep(b); break } case 'same': keep(%%sharedAt(%%sharedTo(p.sabs[o.x]), realm.SharedArrayBuffer.prototype)); break;
      case 'view': { const b = get(o.x); keep(new realm[o.name](b, o.at, o.n)); break }
      case 'error': { const e = keep(new realm[o.name]()); if ('message' in o) Object.defineProperty(e, 'message', { value: o.message, writable: true, configurable: true, enumerable: false }); if (o.cause) Object.defineProperty(e, 'cause', { value: get(o.cause), writable: true, configurable: true, enumerable: false }); Object.defineProperty(e, 'stack', { value: o.stack, writable: true, configurable: true, enumerable: false }); break }
      case 'port': { const q = keep(newPort(o.port, rec)); o.t = 'gone'; ports.push(q); break } case 'fd': N.bind('fs'); keep(new N.FileHandle(o.fd)); o.t = 'gone'; break; case 'native': if (rec) throw elsewhere(); keep(p.natives[o.x]); break;
      case 'struct': keep(N.sharedFrom(o.x)); break; case 'host': if (rec) throw elsewhere(); keep(deserializer(o.info)); break;
    }
    return v;
  };
  try {
    for (const i of p.hosts) make(i);
    const value = get(p.root);
    for (const i of p.hosts) if (p.out[i].t === 'host') { const f = made[i][S.messaging_deserialize_symbol]; if (typeof f === 'function') f.call(made[i], get(p.out[i].x)) }
    return [value, ports];
  } catch (e) { for (const q of ports) q.close(); discard(p); throw e }
};
// What a message that nobody will read carries is closed.
const discard = (m) => { for (const o of m.out) if (o.t === 'port') { o.t = 'gone'; shut(o.port) } else if (o.t === 'fd') { o.t = 'gone'; N.sys('close')(o.fd) } };

// Ports. A pair shares two boxes; each side reads its own and fills the other's.
const callable = N.codeError;
let making = false;
const illegal = () => { const e = new TypeError('Illegal constructor'); e.code = 'ERR_ILLEGAL_CONSTRUCTOR'; return Object.assign(new TypeError('Constructor cannot be called'), { code: 'ERR_CONSTRUCT_CALL_INVALID' }) };
function MessagePort() { if (!making) throw illegal(); return making }
const portProto = N.portProto = MessagePort.prototype; N.isPort = (p) => portState.has(p);
let onMade;
class PortWrap extends N.AsyncWrap { constructor() { super(N.providers.MESSAGEPORT, true); const f = onMade; onMade = null; f(this); N.AsyncWrap.prototype.asyncReset.call(this) } }
Object.setPrototypeOf(portProto, N.HandleWrap.prototype);
// What the loop has of a port that listens.
class Listening { constructor(box) { this.box = box } isRef() { return this.box.ref } get resourceName() { return 'MessagePort' } _shut() {} }
const listen = (box) => { N.handles.add(box.loop ??= new Listening(box)) }, unlisten = (box) => { if (box.loop) N.handles.delete(box.loop) };
// Closing a port: 1 while it still gets what is there, 2 when it is over, 3 when nothing is left of it.
const closePort = (port, box, cb, moved) => {
  if (box.state) return; box.state = 1; unlisten(box); if (typeof cb === 'function') port[S.handle_onclose] = cb;
  N.closeLater(() => { box.state = 2; box.on = false; box.closed = true; if (box.at) { const { at } = box; box.at = 0; shut(at) } const f = port[S.handle_onclose]; try { if (typeof f === 'function') N.callback(port, f) } finally { box.state = 3; N.gone(port) } });
};

// Every port has a box in memory that all threads see, and so has its peer. A message in a box is a plan of this
// thread's own while the box is here too, and bytes otherwise. All of it is done holding the one lock.
let hub = %%hub(); N.onStill(() => { hub = T = 0 });
const { C, sys } = N, at8 = (at) => %%peek(at, 8), at4 = (at) => %%peek(at, 4), put8 = (at, v) => { %%poke(at, 8, v) }, put4 = (at, v) => { %%poke(at, 4, v) };
const calloc = C('calloc'), free = C('free'), memcpy = C('memcpy'), ringUp = C('eventfd_write'), JSONof = JSON.stringify, parse = JSON.parse;
const [IDS, GROUPS, WAITERS, LAST_WAITER] = [128, 136, 152, 160];
const [PEER, HEAD, TAIL, OWNER, CLOSED, REFS, COUNT, NEWS, NEXT, GROUP, GNEXT] = [0, 8, 16, 24, 32, 36, 40, 44, 48, 56, 64];   // A box.
const [M_NEXT, M_SIZE, M_LOCAL, M_DATA] = [0, 8, 16, 24];   // A message.
const [T_FD, T_NEWS, T_LAST] = [0, 8, 16];   // A thread: what wakes it, and its boxes that got something.
N.hubIds = IDS; N.newThread = () => { const t = calloc(1, 64); put4(t + T_FD, sys('eventfd')(0, 0x80800)); return t }; N.ringUp = (t) => { ringUp(at4(t + T_FD), 1) };
const mine = new Map(), locals = new Map(), word = N.view(8); let T = 0, seq = 0; N.onRevive(() => { hub = %%hub(); T = 0; mine.clear(); locals.clear() });
const me = N.mailbox = () => { if (!T) { T = N.worker ? N.worker.box : N.newThread(); N.watch({ fd: at4(T + T_FD), events: 1, call: ring }) } return T };
const locked = (f) => { %%lock(true); try { return f() } finally { %%lock(false) } };
const ring = () => {
  // What waited for a word in memory comes first, as in libuv: what the ports get meanwhile is still for this round.
  sys('read')(at4(T + T_FD), word, 8); for (const f of N.onRing) f(); const l = [];
  // Whose thread has ended has sent all it ever will: that is read before its end is told.
  const ended = N.endedWorkers?.();
  locked(() => { for (let b = at8(T + T_NEWS); b;) { const n = at8(b + NEXT); put4(b + NEWS, 0); put8(b + NEXT, 0); l.push(b); b = n } put8(T + T_NEWS, 0); put8(T + T_LAST, 0) });
  // In the order the ports were made in, which is the one `mine` has.
  if (l.length > 1) { const s = new Set(l); l.length = 0; for (const b of mine.keys()) if (s.has(b)) l.push(b) }
  for (const b of l) { const box = mine.get(b); if (box) take(box) }
  ended?.forEach((w) => N.guard(() => w._over()));
};
N.onRing = [];
// With the lock: tells the owner of a box that something is there; takes a box off its list of those.
const kick = (b) => { const t = at8(b + OWNER); if (!t || at4(b + NEWS)) return; put4(b + NEWS, 1); const last = at8(t + T_LAST); if (last) put8(last + NEXT, b); else put8(t + T_NEWS, b); put8(t + T_LAST, b); if (!last) ringUp(at4(t + T_FD), 1) };
const unlink = (b) => { if (!at4(b + NEWS)) return; const t = at8(b + OWNER); let was = 0; for (let x = at8(t + T_NEWS); x; was = x, x = at8(x + NEXT)) if (x === b) { const n = at8(b + NEXT); if (was) put8(was + NEXT, n); else put8(t + T_NEWS, n); if (!n) put8(t + T_LAST, was); break } put4(b + NEWS, 0); put8(b + NEXT, 0) };
const unref = (b) => { const n = at4(b + REFS) - 1; put4(b + REFS, n); if (!n) free(b) };
// Messages as bytes: a text for the plan, then its buffers.
const pack = (m) => {
  const more = m.natives.length ? plan(m.natives.map(N.packNative)) : null, bufs = [];
  const say = (p, more) => { for (const b of p.bufs) bufs.push(b); return { root: p.root, out: p.out, hosts: p.hosts, bufs: p.bufs.map((b) => b.byteLength), sabs: p.sabs.map((s) => %%sharedTo(s)), more: more && say(more, null) } };
  const text = N.bytes(JSONof(say(m, more))); let n = text.length; for (const b of bufs) n += b.byteLength;
  const at = calloc(1, M_DATA + 8 + n); put8(at + M_SIZE, n + 8); put8(at + M_DATA, text.length); let to = at + M_DATA + 8;
  memcpy(to, text, text.length); to += text.length; for (const b of bufs) if (b.byteLength) { memcpy(to, new Uint8Array(b), b.byteLength); to += b.byteLength }
  return at;
};
// Gives the plan and lets go of the message.
const open = (at) => {
  const id = at8(at + M_LOCAL); if (id) { const m = locals.get(id); locals.delete(id); free(at); return m }
  const n = at8(at + M_DATA); let from = at + M_DATA + 8; const b = new Uint8Array(n); memcpy(b, from, n); from += n;
  const whole = (p) => { p.bufs = p.bufs.map((n) => { const x = new ArrayBuffer(n); if (n) memcpy(new Uint8Array(x), from, n); from += n; return x }); p.sabs = p.sabs.map((a) => %%sharedAt(a, SharedArrayBuffer.prototype)); p.natives = []; if (p.more) p.more = whole(p.more); return p };
  const m = whole(parse(N.text(b, 0, n, 1))); free(at); return m;
};
const drop = (at) => discard(open(at));
const post = (b, m, always) => {
  let at; if (!always && T && at8(b + OWNER) === T) { at = calloc(1, M_DATA); locals.set(++seq, m); put8(at + M_LOCAL, seq) } else at = pack(m);
  if (!locked(() => { if (at4(b + CLOSED)) return false; const last = at8(b + TAIL); if (last) put8(last + M_NEXT, at); else put8(b + HEAD, at); put8(b + TAIL, at); put4(b + COUNT, at4(b + COUNT) + 1); kick(b); return true })) drop(at);
};
const next = (b) => locked(() => { const m = at8(b + HEAD); if (m) { const n = at8(m + M_NEXT); put8(b + HEAD, n); if (!n) put8(b + TAIL, 0); put4(b + COUNT, at4(b + COUNT) - 1) } return m });
const all = (b) => { const l = []; for (let m = at8(b + HEAD); m; m = at8(m + M_NEXT)) l.push(m); return l };
const left = (b) => { const q = at8(b + PEER); return q !== 0 && at4(q + CLOSED) !== 0 };
// Ends a box, from its own side.
const shut = (b) => {
  const box = mine.get(b); if (box) { box.at = 0; box.closed = true; if (box.port) unlisten(box) } mine.delete(b);
  const l = locked(() => {
    if (at4(b + CLOSED)) return []; unlink(b); const l = all(b), q = at8(b + PEER), g = at8(b + GROUP); put4(b + CLOSED, 1); put8(b + OWNER, 0); put8(b + HEAD, 0); put8(b + TAIL, 0);
    if (g) { let was = 0; for (let x = at8(g + 24); x; was = x, x = at8(x + GNEXT)) if (x === b) { if (was) put8(was + GNEXT, at8(b + GNEXT)); else put8(g + 24, at8(b + GNEXT)); break } if (!at8(g + 24)) { was = 0; for (let x = at8(hub + GROUPS); x; was = x, x = at8(x)) if (x === g) { if (was) put8(was, at8(g)); else put8(hub + GROUPS, at8(g)); break } free(at8(g + 8)); free(g) } }
    if (q) { kick(q); unref(q) } unref(b); return l;
  });
  for (const m of l) drop(m);
};
N.shutBoxes = () => { for (const b of [...mine.keys()]) shut(b) };
N.newPair = () => { const a = calloc(1, 88), b = calloc(1, 88); put8(a + PEER, b); put8(b + PEER, a); put4(a + REFS, 2); put4(b + REFS, 2); return [a, b] };
const own1 = (at, box) => { const t = me(); mine.set(at, box); locked(() => { put8(at + OWNER, t); if (at8(at + HEAD) || left(at)) kick(at) }); return box };
const newPort = N.newPort = (at, realm) => {
  const box = { at, on: false, closed: false, port: null, realm, state: 0, ref: false, loop: null }; let port; onMade = (p) => { port = box.port = p; portState.set(p, box); Object.setPrototypeOf(p, realm ? realm.portProto : portProto) };
  new PortWrap(); own1(at, box);
  port[S.oninit]?.();
  return port;
};
// A box whose messages a function of ours gets. It is known by what this returns: its address may be another's once it is gone.
N.listen = (at, hear) => own1(at, { at, on: true, closed: false, hear });
N.takeNow = (box) => { if (box.at) take(box) }; N.shutMine = (box) => { if (box.at) shut(box.at) }; N.send = (box, value) => { if (box.at) post(at8(box.at + PEER), plan(value)) }; N.shutBox = shut;
const again = (box) => locked(() => { if (at8(box.at + HEAD) || left(box.at)) kick(box.at) });
// What a turn delivers: the messages that were there when it began; what comes meanwhile has to wait.
const take = (box, forced) => {
  let n = Math.max(at4(box.at + COUNT), 1000), m;
  while (!box.closed && (box.on || forced) && n-- > 0 && (m = next(box.at))) { const x = m; if (box.hear) N.guard(() => box.hear(N.rebuild(open(x))[0])); else N.guard(() => deliver(box, open(x))) }
  if (box.closed) return;
  // Both at once: the other side may send its last message and close between two looks.
  const [more, over] = locked(() => [at8(box.at + HEAD) !== 0, left(box.at)]);
  if (more) { if (box.on && !box.state) again(box) } else if (over) { if (box.port) closePort(box.port, box); else { box.closed = true; shut(box.at) } }
};
const deliver = ({ port, realm }, m) => { let value, ports, type = 'message'; try { [value, ports] = N.rebuild(m, realm) } catch (e) { if (%%exiting()) throw e; type = 'messageerror'; value = e; ports = [] } N.inside(port[N.kId], 0, port, () => (realm ? realm.parts.exports : N.contextExports).emitMessage.call(port, value, ports, type)) };
N.detachPort = (port) => {
  const old = portState.get(port), { at } = old; mine.delete(at); unlisten(old); old.closed = true; old.at = 0; old.on = false;
  const l = locked(() => { unlink(at); put8(at + OWNER, 0); const l = all(at); put8(at + HEAD, 0); put8(at + TAIL, 0); return l });
  if (l.length) { const l2 = l.map((m) => at8(m + M_LOCAL) ? pack(open(m)) : m); locked(() => { const h = at8(at + HEAD); l2.forEach((m, i) => put8(m + M_NEXT, l2[i + 1] ?? h)); put8(at + HEAD, l2[0]); if (!h) put8(at + TAIL, l2.at(-1)) }) }
  closePort(port, old); return at;
};
const own = (name, f) => Object.defineProperty(portProto, name, { value: f, writable: true, configurable: true, enumerable: true });
const mustBe = (p) => { const b = portState.get(p); if (!b) throw new TypeError('Illegal invocation'); return b };

// Waiting for a place in shared memory. Who waits is in one list, in the order they came.
const futex = C('syscall'), [W_NEXT, W_AT, W_WORD, W_ASYNC, W_THREAD] = [0, 8, 16, 20, 24], waiting = new Map();
const enlist = (at, async) => { const w = calloc(1, 32); put8(w + W_AT, at); put4(w + W_ASYNC, async); put8(w + W_THREAD, me()); const last = at8(hub + LAST_WAITER); if (last) put8(last, w); else put8(hub + WAITERS, w); put8(hub + LAST_WAITER, w); return w };
const strike = (test) => { let was = 0, n = 0; for (let w = at8(hub + WAITERS); w;) { const more = at8(w); if (test(w)) { if (was) put8(was, more); else put8(hub + WAITERS, more); if (!more) put8(hub + LAST_WAITER, was); put8(w, 0); n++ } else was = w; w = more } return n };
const place = (a, k) => N.addr(a) + k * a.BYTES_PER_ELEMENT;
%%setHidden('notify', (a, k, most) => { if (!%%isShared(a.buffer)) return 0; const at = place(a, k); let n = 0; return locked(() => strike((w) => { if (n >= most || at8(w + W_AT) !== at) return false; n++; put4(w + W_WORD, 1); if (at4(w + W_ASYNC)) N.ringUp(at8(w + W_THREAD)); else futex(202, w + W_WORD, 1, 1, null, null, 0); return true })) });
const slice = N.view(16);
%%setHidden('wait', (a, k, v, ms) => {
  const w = locked(() => a[k] !== v ? 0 : enlist(place(a, k), 0)); if (!w) return 'not-equal';
  const until = N.hr() + ms * 1e6;
  while (!at4(w + W_WORD)) { const rest = until - N.hr(); if (!(rest > 0)) break; const n = Math.min(rest, 5e7); slice.dv.setBigInt64(0, 0n, true); slice.dv.setBigInt64(8, BigInt(Math.ceil(n)), true); futex(202, w + W_WORD, 0, 0, slice, null, 0) }
  return locked(() => { const woken = at4(w + W_WORD); if (!woken) strike((x) => x === w); free(w); return woken ? 'ok' : 'timed-out' });
});
const traced = () => {
  if (!N.option('--trace-atomics-wait')) return;
  const how = { started: 'started', ok: 'was woken up by another thread', 'timed-out': 'timed out', 'not-equal': 'did not wait because the values mismatched' };
  %%setHidden('waits', (a, k, v, ms, r) => N.stderr(`(node:${N.C('getpid')()}) [Thread ${N.worker?.threadId ?? 0}] Atomics.wait(0x${N.addr(new Uint8Array(a.buffer)).toString(16)} + ${(a.byteOffset + k * a.BYTES_PER_ELEMENT).toString(16)}, ${v}, ${ms === Infinity ? 'inf' : ms.toFixed(0)}) ${how[r]}\n`));
};
traced(); N.onRevive(traced);
// Who strikes a waiter off still writes to it after having told it: it is only given back under the lock.
const settle = () => { for (const [w, f] of waiting) if (at4(w + W_WORD)) { waiting.delete(w); locked(() => free(w)); f('ok') } }; N.onRing.push(settle);
%%setHidden('waitAsync', (a, k, v, ms) => {
  const w = locked(() => a[k] !== v ? 0 : enlist(place(a, k), 1)); if (!w) return { async: false, value: 'not-equal' };
  return { async: true, value: new Promise((resolve) => { let t; waiting.set(w, (r) => { if (t) N.stopTimer(t); N.inside(0, 0, N.process, () => resolve(r)) }); if (ms !== undefined && ms < 2 ** 40) { N.updateNow(); t = N.timer(Math.max(0, Math.ceil(ms)), () => { t = undefined; const gone = locked(() => at4(w + W_WORD) ? 0 : strike((x) => x === w)); if (gone) { const f = waiting.get(w); waiting.delete(w); free(w); f('timed-out') } }, false) } }) };
});
N.forgetWaiters = () => { if (T) locked(() => strike((w) => at8(w + W_THREAD) === T)) };
const iterated = (o) => {
  if (o === null || typeof o !== 'object' && typeof o !== 'function') return; if (Array.isArray(o)) return [...o];
  const f = o[Symbol.iterator]; if (typeof f !== 'function') return; const it = f.call(o); if (it === null || typeof it !== 'object') return; const { next } = it; if (typeof next !== 'function') return;
  const l = []; for (;;) { const r = next.call(it); if (r === null || typeof r !== 'object') return; if (r.done) return l; l.push(r.value) }
};
own('postMessage' , { postMessage(value, transfer) {
  const box = mustBe(this);
  if (arguments.length === 0) throw N.codeError(TypeError, 'ERR_MISSING_ARGS', 'Not enough arguments to MessagePort.postMessage');
  let list = []; const notArgs = (m) => N.codeError(TypeError, 'ERR_INVALID_ARG_TYPE', m);
  if (transfer !== undefined && transfer !== null) {
    if (typeof transfer !== 'object' && typeof transfer !== 'function') throw notArgs('Optional transferList argument must be an iterable');
    list = iterated(transfer); if (!list) { list = []; const t = transfer.transfer; if (t !== undefined) { list = iterated(t); if (!list) throw notArgs('Optional options.transfer argument must be an iterable') } }
  }
  const other = box.at && at8(box.at + PEER), target = other && mine.get(other)?.port; const own = list && target && list.includes(target);
  const m = plan(value, list ?? [], this, box.realm);
  if (own) { N.process.emitWarning('The target port was posted to itself, and the communication channel was lost'); discard(m); this.close(); return true }
  if (isShut(box)) { discard(m); return } if (box.cast) return box.cast(m); post(other, m); return true;
} }.postMessage);
own('start', { start() { const b = mustBe(this); if (b.closed || b.state) return; b.on = true; listen(b); again(b) } }.start);
own('close', { close(cb) { closePort(this, mustBe(this), cb) } }.close);
own('ref', { ref() { const b = mustBe(this); if (b.state < 2) b.ref = true } }.ref); own('unref', { unref() { const b = mustBe(this); if (b.state < 2) b.ref = false } }.unref);
own('hasRef', { hasRef() { const b = mustBe(this); return b.state === 3 ? undefined : b.state === 2 ? false : b.ref } }.hasRef);
const isShut = (b) => b.closed || b.state !== 0;
// Things of Node's own that can go elsewhere: what they are made of, and back. On the same thread they stay themselves.
class Never {}
const packers = [
  [() => (N.bind('crypto'), N.keyClasses?.[0] ?? Never), (v) => [['secret', 'public', 'private'].indexOf(v.type) + 1, N.keyData(N.nativeKey(v))], ([type, d]) => { N.require('internal/crypto/keys'); const C = N.keyClasses[type]; return new C(N.keyFrom(d)) }],
  [() => N.Blob, (v) => v[N.kBlob].map((p) => p.path ? { ...p } : { bytes: p.bytes.slice(), size: p.size }), (d) => { N.bind('blob'); return new N.Blob(d) }],
  [() => N.bind('block_list').BlockList, (v) => v[N.kBlob].map((r) => r.data), (d) => { const { BlockList } = N.bind('block_list'), l = new BlockList(); for (const [k, a, b] of d.reverse()) l[k](N.newAddress(a), typeof b === 'object' ? N.newAddress(b) : b); return l }],
  [() => N.bind('block_list').SocketAddress, (v) => N.addressData(v), (d) => N.newAddress(d)],
  [() => N.bind('performance').Histogram, (v) => ({ ...v[N.kHistogram], keys: null }), (d) => { const h = Object.assign(new N.Hdr(d.low, d.high, d.figures), d); return new N.Histogram(h) }],
  [() => N.bind('crypto').KeyObjectHandle, (v) => N.keyData(v), (d) => N.keyFrom(d)], [() => N.bind('crypto').X509Certificate, (v) => N.certData(v), (d) => N.certFrom(d)],
];
N.packNative = (v) => { for (let i = 0; i < packers.length; i++) if (v instanceof packers[i][0]()) return [i, packers[i][1](v)]; throw cloneError(`${describe(v)} could not be cloned.`) };
N.unpackNative = ([i, d]) => packers[i][2](d);
// Ports in another context are of that context through and through.
const intoRealm = (rec) => {
  if (rec.portProto) return;
  rec.parts = N.setUpContext(rec.realm); const names = ['postMessage', 'start', 'close', 'ref', 'unref', 'hasRef', 'getAsyncId', 'getProviderType', 'asyncReset'];
  rec.portProto = %%inRealm(rec.realm, %%compile, "function MessagePort() { throw new TypeError('Illegal constructor') } const p = MessagePort.prototype; for (const k of names) { const f = { [k](...a) { return call(this, k, a) } }[k]; Object.defineProperty(p, k, { value: f, enumerable: true, writable: true, configurable: true }) } return p", 'node:boot/port', ['names', 'call'], 0, 0, true)(names, (port, k, a) => (portProto[k] ?? N.HandleWrap.prototype[k]).apply(port, a));
};
const pick = (making_, f) => { making = making_; try { return f() } finally { making = false } };
function MessageChannel() { if (!new.target) throw N.codeError(TypeError, 'ERR_CONSTRUCT_CALL_REQUIRED', "Class constructor MessageChannel cannot be invoked without `new`"); const [a, b] = N.newPair(); this.port1 = newPort(a); this.port2 = newPort(b) }
return {
  MessagePort, MessageChannel, DOMException,
  setDeserializerCreateObjectFunction(f) { deserializer = f },
  stopMessagePort(p) { const b = portState.get(p); if (b) { b.on = false; unlisten(b) } }, checkMessagePort: (p) => portState.has(p),
  drainMessagePort(p) { const b = portState.get(p); if (b && !b.closed) take(b, true) },
  receiveMessageOnPort(p) { const b = portState.get(p); if (!b) throw N.codeError(TypeError, 'ERR_INVALID_ARG_TYPE', 'The "port" argument must be a MessagePort instance'); if (b.closed) return S.no_message_symbol; const m = next(b.at); if (!m) { if (left(b.at)) closePort(p, b); return S.no_message_symbol } return N.rebuild(open(m), b.realm)[0] },
  moveMessagePortToContext(port, context) { N.bind('contextify'); if (!portState.has(port)) throw N.codeError(TypeError, 'ERR_INVALID_ARG_TYPE', 'The "port" argument must be a MessagePort instance'); if (isShut(portState.get(port))) throw N.codeError(Error, 'ERR_CLOSED_MESSAGE_PORT', 'Cannot send data on closed MessagePort'); const rec = N.contextRecord(context); if (!rec) throw N.codeError(TypeError, 'ERR_INVALID_ARG_TYPE', 'Invalid context argument'); intoRealm(rec); return newPort(N.detachPort(port), rec) },
  broadcastChannel(name) {
    const text = N.bytes(JSONof(String(name))), at = calloc(1, 88); put4(at + REFS, 1);
    locked(() => {
      let g = at8(hub + GROUPS); for (; g; g = at8(g)) if (at8(g + 16) === text.length && N.peek(at8(g + 8), text.length).every((x, i) => x === text[i])) break;
      if (!g) { g = calloc(1, 32); const t = calloc(1, text.length); memcpy(t, text, text.length); put8(g + 8, t); put8(g + 16, text.length); put8(g, at8(hub + GROUPS)); put8(hub + GROUPS, g) }
      put8(at + GROUP, g); let last = 0; for (let x = at8(g + 24); x; x = at8(x + GNEXT)) last = x; if (last) put8(last + GNEXT, at); else put8(g + 24, at);
    });
    const port = newPort(at), box = portState.get(port);
    box.cast = (m) => { const to = locked(() => { const l = []; for (let x = at8(at8(at + GROUP) + 24); x; x = at8(x + GNEXT)) if (x !== at) { put4(x + REFS, at4(x + REFS) + 1); l.push(x) } return l }); for (const x of to) { post(x, m, true); locked(() => unref(x)) } return true };
    const { close } = port; Object.defineProperty(port, 'close', { value: function(cb) { return close.call(this, cb) }, enumerable: false, configurable: true, writable: true }); return port;
  },
  structuredClone(v, options) { if (!options?.transfer?.length) { const r = %%cloned(v); if (r !== undefined) return r } const t = options?.transfer; const m = plan(v, t ? [...t] : []); return N.rebuild(m)[0] },
  exposeLazyDOMExceptionProperty(g) { Object.defineProperty(g, 'DOMException', { __proto__: null, value: DOMException, writable: true, enumerable: false, configurable: true }) },
};
