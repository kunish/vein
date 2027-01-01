// A picture of the heap in the format of the browser's tools. The machine draws it; what Node itself holds is told here.
const C_NAMES = { Zlib: 'ZlibStream', BrotliEncoder: 'BrotliEncoderStream', BrotliDecoder: 'BrotliDecoderStream', ZstdCompress: 'ZstdCompressStream', ZstdDecompress: 'ZstdDecompressStream', Pipe: 'PipeWrap', TTY: 'TTYWrap', UDP: 'UDPWrap', Process: 'ProcessWrap', Signal: 'SignalWrap' };
const parts = { __proto__: null,
  ChannelWrap: (h) => ['task_list', 'Node / NodeAresTask::List'], TLSWrap: () => ['enc_in', 'Node / NodeBIO', 'enc_out', 'Node / NodeBIO'], MessagePort: () => ['data', 'Node / MessagePortData'],
  FSReqPromise: () => ['stats_field_array', 'Node / AliasedFloat64Array'], Http2Session: (h) => ['nghttp2_memory', 'Node / nghttp2_memory', 'streams', 'Node / streams'],
};
for (const k of ['Zlib', 'BrotliEncoder', 'BrotliDecoder', 'ZstdCompress', 'ZstdDecompress']) parts[k] = (h) => h._used ? ['zlib_memory', 'Node / zlib_memory'] : [];
const port = (h) => N.portProto !== undefined && Object.getPrototypeOf(h) === N.portProto && N.isPort(h);
const extras = N.held = () => {
  const rows = [], seen = new Set(), add = (h) => {
    if (seen.has(h) || !Object.prototype.hasOwnProperty.call(h, N.kId) && !port(h)) return; seen.add(h); const name = h.constructor?.name; if (!name) return;
    let c = C_NAMES[name] ?? name; if (name === 'TCP') c = h._server || h._listening ? 'TCPServerWrap' : 'TCPSocketWrap';
    rows.push([`Node / ${c}`, name === 'ChannelWrap' ? 2 : 0, 'native_to_javascript', h, ...parts[name]?.(h) ?? []]);
  };
  for (const h of N.handles) add(h); for (const h of %%heapOf(N.AsyncWrap.prototype)) add(h); if (N.portProto) for (const h of %%heapOf(N.portProto)) add(h);
  for (const [c, f] of N.connections ?? []) rows.push(['Node / JSBindingsConnection', 0, 'native_to_javascript', c, 'session', 'Node / InspectorSession', 'callback', f]);
  const n = rows.length, shadows = N.shadows?.() ?? [];
  rows.push(['Node / Environment', 0, 'cleanup_queue', n + 1, 'isolate_data', 'Node / IsolateData', 'principal_realm', n + 2, ...shadows.length ? ['shadow_realms', n + 3] : []], ['Node / CleanupQueue', 0], ['Node / PrincipalRealm', 0, 'process_object', N.process, 'base_object_list', 'Node / BaseObjectList']);
  if (shadows.length) { rows.push(['Node / shadow_realms', 0, ...shadows.flatMap((_, i) => [String(i), n + 4 + i])]); for (const _ of shadows) rows.push(['Node / ShadowRealm', 0]) }
  return rows;
};
const take = (options) => (%%scrub(), N.collect(), %%heapPicture)(options?.[1] === 1 || options?.[1] === true, extras());
N.snapshotText = take;
const graph = () => {
  const rows = extras(), made = rows.map((r) => ({ name: r[0], isRootNode: false, size: 64, edges: [] })), all = made.slice();
  rows.forEach((r, i) => { for (let k = 2; k < r.length; k += 2) { const e = r[k + 1]; let to; if (typeof e === 'number') to = made[e]; else { to = typeof e === 'string' ? { name: e, isRootNode: false, size: 64, edges: [] } : { name: e?.constructor?.name ?? 'Object', value: e, isRootNode: false, size: 32, edges: [] }; all.push(to) } made[i].edges.push({ name: r[k], to }) } });
  return all;
};
class HeapSnapshotStream extends N.StreamBase(N.AsyncWrap) { constructor(o) { super(N.providers.HEAPSNAPSHOT); N.hide(this); Object.defineProperty(this, '_opts', { value: o }) } readStart() { if (this._sent) return 0; Object.defineProperty(this, '_sent', { value: true }); this._got(new Uint8Array(%%bufBytes(typeof this._opts === 'string' ? this._opts : take(this._opts), 1))); this._got(N.UV.EOF); return 0 } readStop() { return 0 } }
N.snapshotStream = (text) => new HeapSnapshotStream(text);
return {
  buildEmbedderGraph: graph, createHeapSnapshotStream: (o) => new HeapSnapshotStream(o),
  triggerHeapSnapshot(name, o) { N.permit('FileSystemWrite', name === undefined ? %%cwd() : String(name)); if (name === undefined) { const d = new Date(), p = (x, n = 2) => String(x).padStart(n, '0'); name = `Heap.${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}.${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.${N.process.pid}.0.${p(N.snapshots = (N.snapshots ?? 0) + 1, 3)}.heapsnapshot` } const b = new Uint8Array(%%bufBytes(take(o), 1)), fd = N.sys('open')(String(name), 0x80241, 0o666); if (fd < 0) { const { UVException } = N.require('internal/errors'); throw new UVException({ errno: fd, syscall: 'open', path: String(name) }) } for (let at = 0; at < b.length;) { const n = N.sys('write')(fd, b.subarray(at), b.length - at); if (n <= 0) break; at += n } N.sys('close')(fd); return String(name) },
};
