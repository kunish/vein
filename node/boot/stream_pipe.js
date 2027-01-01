// Moves data from one stream to another without the program seeing it.
class StreamPipe extends N.AsyncWrap {
  _pending = 0; _closed = true; _eof = false; _reading = false;
  constructor(source, sink) { super(N.providers.STREAMPIPE); N.hide(this); this._from = source; this._to = sink; this.source = source; source.pipeTarget = this; this.sink = sink; sink.pipeSource = this }
  start() { this._closed = false; this._from._tap = (b) => this._data(b); this._more() }
  _more() { if (this._reading || this._closed) return; this._reading = true; this._from.readStart() }
  _data(b) {
    const from = this._from, to = this._to;
    if (typeof b === 'number') { this._eof = true; from.readStop(); from._tap = undefined; from._got(b); if (this._pending === 0 && !this._closed) { this._finish(); this.unpipe() } return }
    from._in += b.length; this._pending++;
    const req = { oncomplete: (status) => this._wrote(status, req) }, r = to._push([b], req, b.length); to._out += b.length;
    if (r === 1) { this._reading = false; if (!this._closed) from.readStop() } else this._wrote(r, req);
  }
  _finish() { const req = { oncomplete: () => {} }; this._to._end(req) }
  _wrote(status, req) {
    this._pending--; if (this._closed) { if (this._pending === 0) N.callback(this, 'oncomplete'); return }
    if (this._eof) { this._finish(); this.unpipe(); return }
    if (status !== 0) { this.unpipe(); N.callback(this._to, 'onerror', status); return } this._more();
  }
  unpipe() {
    if (this._closed) return; this._closed = true; this._reading = false; if (!this._eof) this._from.readStop(); if (this._from._tap) this._from._tap = undefined;
    N.unref_immediate(() => { if (typeof this.onunpipe === 'function') N.callback(this, 'onunpipe'); if (!this.source || !this.sink) return; const { source, sink } = this; this.source = this.sink = null; source.pipeTarget = null; sink.pipeSource = null });
  }
  isClosed() { return this._closed } pendingWrites() { return this._pending }
}
return { StreamPipe };
