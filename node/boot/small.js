// Bindings of a few lines each.
let telling = false; const debug = () => { if (!N.agent) { N.need('debug'); N.agent.installer = N.installer; N.agent.asyncHooks = N.asyncHooks } return N.agent }; N.inspector = debug;
const ports = () => { N.inspectPort = { host: N.option('--inspect-port')?.host || '127.0.0.1', port: N.option('--inspect-port')?.port ?? 9229 } };
const framed = () => { N.framed = !!N.option('--experimental-async-context-frame') }; framed(); N.onRevive(framed);
ports(); N.onRevive(ports);
const vmConsole = {}; for (const k of [...Object.keys(N.spec.inspector.console), 'createTask']) vmConsole[k] = { [k](...a) { return N.agent?.console[k](...a) } }[k];
const { C, sys, UV } = N;
const small = {
  uv: { errname(n) { if (N.option('--pending-deprecation') && !N.toldErrName) { N.toldErrName = true; N.process.emitWarning("Directly calling process.binding('uv').errname(<val>) is being deprecated. Please make sure to use util.getSystemErrorName() instead.", 'DeprecationWarning', 'DEP0119') } return N.errName(n) }, getErrorMap: () => new Map(N.spec.uv.errmap?.v ?? N.uvMap ?? []), getErrorMessage: (n) => N.uvMessage(n) },
  mksnapshot: { setSerializeCallback() {}, setDeserializeCallback() {}, setDeserializeMainFunction() {}, runEmbedderPreload() {}, compileSerializeMain() {} },
  wasm_web_api: { setImplementation(f) { %%setHidden('wasmStreaming', f) } },
  profiler: { setCoverageDirectory(d) { N.coverageDir = d }, setSourceMapCacheGetter(f) { N.mapCache = f }, takeCoverage() { N.agent?.take?.() }, stopCoverage() { N.agent?.leave?.() }, endCoverage() { N.agent?.take?.(); if (N.agent) N.agent.take = undefined } },
  async_context_frame: { getContinuationPreservedEmbedderData: () => %%frame(), setContinuationPreservedEmbedderData(f) { %%frame(f) } },
  inspector: {
    isEnabled: () => !!N.agent?.listening(), url: () => N.agent?.url(), console: vmConsole, setConsoleExtensionInstaller(f) { N.installer = f; if (N.agent) N.agent.installer = f },
    open(port, host) { if (typeof port === 'number' && port >>> 0 === port) N.inspectPort.port = port; if (typeof host === 'string') N.inspectPort.host = host; N.permit('Inspector', 'StartIoThread'); debug().start(N.inspectPort.host, N.inspectPort.port) },
    waitForDebugger() { N.permit('Inspector', 'WaitForConnect'); if (!N.agent?.active()) return false; N.agent.wait(); return N.agent.active() },
    consoleCall(a, b, ...args) { if (N.agent?.active() && !telling) { telling = true; try { a.apply(this, args) } finally { telling = false } } b.apply(this, args) },
    callAndPauseOnStart: (f, self, ...args) => (N.permit('Inspector', 'PauseOnNextJavascriptStatement'), debug().pauseOnStart(f, self, args)),
    registerAsyncHook(on, off) { N.asyncHooks = [on, off]; if (N.agent) { N.agent.asyncHooks = N.asyncHooks; if (N.agent.wantHooks) on() } },
    asyncTaskScheduled(name, id, again) { N.agent?.taskScheduled(name, id, again) }, asyncTaskCanceled(id) { N.agent?.taskCanceled(id) }, asyncTaskStarted(id) { N.agent?.taskStarted(id) }, asyncTaskFinished(id) { N.agent?.taskFinished(id) },
    emitProtocolEvent(name, params) { N.agent?.emitted?.(name, params) }, setupNetworkTracking(on, off) { N.tracking = [on, off]; N.agent?.tracked?.() }, putNetworkResource(url, data) { (N.resources ??= new Map()).set(String(url), String(data)) },
    Connection: class Connection { constructor(f) { N.permit('Inspector', 'Connect'); (N.connections ??= new Map()).set(this, f); N.hide(this); Object.defineProperty(this, '_s', { value: new (debug().Session)((m) => { f.call(this, m) }, false), writable: true, enumerable: false }) } dispatch(m) { this._s?.dispatch(m) } disconnect() { N.connections.delete(this); const s = this._s; this._s = null; s?.end() } },
    MainThreadConnection: class MainThreadConnection { constructor(f) { N.permit('Inspector', 'ConnectToMainThread'); Object.defineProperty(this, '_s', { value: debug().toMain((m) => { debug().run(() => { f.call(this, m) }) }), writable: true, enumerable: false }) } dispatch(m) { this._s?.dispatch(m) } disconnect() { const s = this._s; this._s = null; s?.end() } },
  },
};
for (const name in small) if (N.spec[name] && N.spec[name].$ !== 'missing') N.define(name, small[name]);
