// A stream whose other side is written in JavaScript.
class JSStream extends N.StreamBase(N.AsyncWrap) {
  constructor() { super(N.providers.JSSTREAM); N.hide(this) }
  _ask(name, ...a) { try { const r = N.callback(this, name, ...a); return typeof r === 'number' ? r | 0 : N.UV.EPROTO } catch (e) { N.fatal(e); return N.UV.EPROTO } }
  readStart() { return this._ask('onreadstart') } readStop() { return this._ask('onreadstop') }
  _push(list, req) { const r = this._ask('onwrite', req, list.map((b) => N.buffer(b.slice()))); return r === 0 ? 1 : r }
  _end(req) { const r = this._ask('onshutdown', req); return r }
  finishWrite(req, status) { this._told(req, status) } finishShutdown(req, status) { this._told(req, status) }
  readBuffer(b) { this._got(N.bytes(b).slice()) } emitEOF() { this._got(N.UV.EOF) }
  isClosing() { return this._ask('isclosing') }
  get fd() { return -1 }
}
N.counters(JSStream.prototype);
return { JSStream };
