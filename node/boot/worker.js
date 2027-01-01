// Threads. Each has a machine of its own; what it shares with the one that started it is this block:
const [KILL, STATE, CODE, PARENT, HUB, WHY, BOX, BOOT, BOOT_SIZE, LOOP_START, IDLE, IDLE_SINCE, CLAIMED, ASK, REPORT, REPORT_SIZE, SIZE] = [0, 4, 8, 12, 16, 24, 32, 48, 56, 64, 72, 80, 88, 92, 96, 104, 128];
const { C, sys } = N, at8 = (at) => %%peek(at, 8), at4 = (at) => %%peek(at, 4), put8 = (at, v) => { %%poke(at, 8, v) }, put4 = (at, v) => { %%poke(at, 4, v) };
const calloc = C('calloc'), free = C('free'), memcpy = C('memcpy'), P = N.providers; let hub = %%hub(); N.onRevive(() => { hub = %%hub() }); N.onStill(() => { hub = 0 });
N.bind('messaging');
// Threads share two heaps of C's: one for each would keep what the threads before have let go.
C('mallopt')(-8, 2);
const running = new Set(), DEFAULTS = [48, 2096, 0, 4], MB = 1048576, STACK = 16 * MB, IDLE_THREADS = 168, LIBRARY = 184;
// What a worker needs to begin is read once for all of them: when there are many no descriptor may be left to read it with.
const keepLibrary = () => {
  if (at8(hub + LIBRARY)) return;
  const files = {}, list = []; let n = 0; const add = (name) => { if (files[name]) return; let b; try { b = new Uint8Array(%%readFile(`${N.home}/${name}`)) } catch { return } files[name] = [n, b.length]; n += b.length; list.push(b) };
  add('spec.json'); for (const [f, isDir] of %%readDir(N.home + '/boot')) if (!isDir && f !== 'main.js') add('boot/' + f);
  for (const id of [...N.loaded(), 'internal/main/worker_thread', 'internal/process/worker_thread_only', 'internal/vm/module', 'internal/bootstrap/switches/is_not_main_thread', 'internal/bootstrap/switches/does_not_own_process_state', 'internal/error_serdes', 'v8', 'internal/v8/startup_snapshot', 'internal/heap_utils', 'internal/promise_hooks']) add(`lib/${id}.js`);
  const main = new Uint8Array(%%readFile(N.home + '/boot/main.js')), index = N.bytes(JSON.stringify(files)), first = 8 + index.length + n, at = calloc(1, 16 + first + main.length); let to = at + 24;
  put8(at, first); put8(at + 8, main.length); put8(at + 16, index.length); for (const b of [index, ...list, main]) { memcpy(to, b, b.length); to += b.length }
  put8(hub + LIBRARY, at);
};
const given = N.worker;
const askers = { heap: P.WORKERHEAPSTATISTICS, cpu: P.WORKERCPUUSAGE, snapshot: P.WORKERHEAPSNAPSHOT, startProfile: P.WORKERCPUPROFILE, stopProfile: P.WORKERCPUPROFILE };
const names = { heap: 'WorkerHeapStatisticsTaker', cpu: 'WorkerCpuUsageTaker', snapshot: 'WorkerHeapSnapshotTaker', startProfile: 'WorkerCpuProfileTaker', stopProfile: 'WorkerCpuProfileTaker' };
// What the options of a worker are: this thread's, unless it is given others.
const optionsFor = (w, env, argv) => {
  if (!(env !== null && typeof env === 'object') && !Array.isArray(argv)) return { options: { ...N.options }, execArgv: N.execArgv.slice() };
  const was = { ...N.options }, flags = N.v8flags, { dashdash } = N, vars = env !== null && typeof env === 'object' ? env : N.env, own = Array.isArray(argv);
  N.v8flags = [];
  try {
    N.ownDefaults();
    if (vars.NODE_PENDING_DEPRECATION === '1') N.options['--pending-deprecation'] = true; if (vars.NODE_PRESERVE_SYMLINKS === '1') N.options['--preserve-symlinks'] = true; if (vars.NODE_PRESERVE_SYMLINKS_MAIN === '1') N.options['--preserve-symlinks-main'] = true;
    if (vars.NODE_NO_WARNINGS === '1') N.options['--warnings'] = false; if (vars.NODE_REDIRECT_WARNINGS) N.options['--redirect-warnings'] = vars.NODE_REDIRECT_WARNINGS;
    const text = vars.NODE_OPTIONS;
    if (text !== undefined && text !== '') {
      const errors = [], l = N.splitOptions(text), same = text === N.env.NODE_OPTIONS, foreign = []; if (!l) errors.push('invalid value for NODE_OPTIONS (unterminated string)'); else N.parseOptions(l, true, errors, foreign);
      if (!same) errors.push(...foreign.map((f) => `${f} is not allowed in NODE_OPTIONS`));
      if (errors.length && vars === env) { w.invalidNodeOptions = errors; return }
    }
    const errors = [], foreign = [], args = (own ? argv : N.execArgv).map(String), used = N.parseOptions(args, false, errors, foreign);
    if (errors.length || foreign.length && own) { w.invalidExecArgv = errors.length ? errors : foreign; return }
    return { options: { ...N.options }, execArgv: used };
  } finally { for (const k in N.options) delete N.options[k]; Object.assign(N.options, was); N.v8flags = flags; N.dashdash = dashdash }
};
// A line between the main thread and another one, for debuggers on either side.
const lines = N.links = new Set();
N.waitWorkers = !!given?.inspect?.wait;
class Line {
  constructor(box, info) { this.info = info; this.out = new Map(); this.served = new Map(); this.ids = 0; this.started = false; lines.add(this); this.box = N.listen(box, (m) => { if (N.agent) N.agent.run(() => this.hear(...m)); else this.hear(...m) }) }
  send(...m) { N.send(this.box, m) }
  connect(hear, over) { const id = ++this.ids; this.out.set(id, { hear, over }); N.agent.sync(); this.send('connect', id); return { dispatch: (t) => this.send('msg', id, t), end: () => { if (this.out.delete(id)) { this.send('end', id); N.agent.sync() } } } }
  over() { for (const id of this.served.keys()) this.send('over', id); this.send('gone') }
  hear(what, id, x) {
    switch (what) {
      case 'started': this.started = true; N.agent?.workerStarted(this, id); break;
      case 'trace': N.takeTrace?.(id); break;
      case 'gone': lines.delete(this); for (const o of [...this.out.values()]) o.over?.(); this.out.clear(); for (const s of this.served.values()) s.end(); this.served.clear(); N.agent?.sync(); break;
      case 'nested': new Line(id, x); break;
      case 'wait': N.waitWorkers = id; break;
      case 'connect': this.served.set(id, new (N.inspector().Session)((m) => this.send('say', id, m), true)); N.agent.sync(); break;
      case 'msg': { const s = this.served.get(id); if (s) N.agent.run(() => s.dispatch(x)); break }
      case 'end': { const s = this.served.get(id); this.served.delete(id); s?.end(); N.agent?.sync(); break }
      case 'say': this.out.get(id)?.hear(x); break;
      case 'over': { const o = this.out.get(id); this.out.delete(id); o?.over?.(); break }
    }
  }
}
class Worker extends N.AsyncWrap {
  _state = 0; _ref = true; _block = 0;
  constructor(url, env, execArgv, limits, track, internal, name) {
    super(P.WORKER); N.hide(this);
    N.permit('WorkerThreads');
    const o = optionsFor(this, env, execArgv); if (!o) return; if (N.option('--addons') === false) o.options['--addons'] = false;
    const [ours, theirs] = N.newPair(), [ask, answer] = N.newPair();
    this._limits = Float64Array.from(limits, (v, i) => v > 0 ? v : DEFAULTS[i]);
    this._about = { id: 0, url: url == null ? '' : String(url), title: '' };
    N.mailbox(); this._thread = N.newThread(); this.threadId = %%peek(hub + N.hubIds, 8) || 1; put8(hub + N.hubIds, this.threadId + 1); this.threadName = name ?? '';
    this._asked = new Map(); this._ask = ask; this._theirs = [theirs, answer];
    this._given = { ...o, argv: [N.execPath], v8flags: N.v8flags, dashdash: N.dashdash, port: theirs, answer, threadId: this.threadId, name: this.threadName, internal, limits: [...this._limits], t0: (N.bind('performance'), N.t0), t1: N.bind('performance').milestones[N.bind('performance').constants.NODE_PERFORMANCE_MILESTONE_TIME_ORIGIN_TIMESTAMP], cap: limits[1] > 0 || limits[0] > 0, track,
      ...env === undefined ? { shared: N.shareEnv() } : { env: env === null ? { ...N.processEnv } : { ...env } }, natives: N.natives, gc: !!N.exposeGc };
    this.messagePort = N.newPort(ours);
  }
  startThread() {
    if (this._state !== 0) return;
    N.mailbox();
    if (!N.permits) {
      const [ours, theirs] = N.newPair(), i = this._about; i.id = this.threadId; i.title = `[worker ${this.threadId}]${this.threadName ? ' ' + this.threadName : ''}`; this._given.inspect = { box: theirs, wait: !!N.waitWorkers, info: i };
      if (N.line) N.line.send('nested', ours, i); else new Line(ours, i);
      if (this._given.internal) for (const k of ['--inspect-brk', '--inspect-wait']) this._given.options[k] = false;
    }
    const block = this._block = calloc(1, SIZE), text = N.bytes(JSON.stringify(this._given)), at = calloc(1, text.length + 1); memcpy(at, text, text.length);
    put4(block + STATE, 1); put4(block + PARENT, at4(N.mailbox())); put8(block + HUB, hub); put8(block + BOX, this._thread); put8(block + BOOT, at); put8(block + BOOT_SIZE, text.length); put8(block + LOOP_START, 0);
    this._ask = N.listen(this._ask, ([id, error, v]) => { const w = this._asked.get(id); if (w) { this._asked.delete(id); this._tell(w, error, v) } });
    // Without what wakes it up there is no use in starting it.
    if ((at4(this._thread) | 0) < 0) { put4(block + WHY, 2); put4(block + STATE, 3); this._state = 1; running.add(this); if (this._ref) N.extra++; N.ringUp(N.mailbox()); return }
    keepLibrary();
    // A thread whose worker is over takes the next one.
    %%lock(true); const idle = at8(hub + IDLE_THREADS); if (idle) put8(hub + IDLE_THREADS, at8(idle)); %%lock(false);
    if (idle) { put8(idle + 8, block); C('sem_post')(idle + 16); this._state = 1; running.add(this); if (this._ref) N.extra++; return }
    // Signals are for the main thread.
    const attr = N.view(64), id = N.view(8), most = new Uint8Array(128).fill(255), old = new Uint8Array(128);
    C('pthread_attr_init')(attr); C('pthread_attr_setstacksize')(attr, STACK); C('pthread_attr_setdetachstate')(attr, 1);
    C('pthread_sigmask')(2, most, old); const r = C('pthread_create')(id, attr, %%threadEntry(), block); C('pthread_sigmask')(2, old, null); C('pthread_attr_destroy')(attr);
    if (r) { this._state = 3; put4(block + STATE, 3); const e = new Error('ERR_WORKER_INIT_FAILED'); e.code = 'ERR_WORKER_INIT_FAILED'; throw e }
    this._state = 1; running.add(this); if (this._ref) N.extra++;
  }
  // For the thread to stop as soon as it can, wherever it is.
  stopThread() { if (this._state !== 1) { this._state = 3; return } put4(this._block + KILL, 1); N.ringUp(this._thread) }
  ref() { if (!this._ref && this._state === 1) { this._ref = true; N.extra++ } } unref() { if (this._ref && this._state === 1) { this._ref = false; N.extra-- } } hasRef() { return this._ref }
  getResourceLimits() { return Float64Array.from(this._limits) }
  loopStartTime() { const t = this._state === 1 ? at8(this._block + LOOP_START) : 0; return t ? t / 1e6 : -1 }
  loopIdleTime() { if (this._state !== 1) return -1; const t = at8(this._block + IDLE_SINCE); return (at8(this._block + IDLE) + (t ? Math.max(0, N.hr() - t) : 0)) / 1e6 }
  _over() {
    if (this._ref) N.extra--; this._state = 3; running.delete(this); if (!at4(this._block + CLAIMED)) for (const b of this._theirs) N.shutBox(b); N.shutMine(this._ask);
    const code = %%peek(this._block + CODE, 4) | 0, why = at4(this._block + WHY), block = this._block; sys('close')(at4(this._thread)); free(this._thread); free(block); this._block = 0;
    for (const w of this._asked.values()) this._tell(w, 'over'); this._asked.clear();
    this.messagePort = undefined;
    N.callback(this, 'onexit', why === 2 ? 0 : code, ...[[null, null], ['ERR_WORKER_OUT_OF_MEMORY', 'JS heap out of memory'], ['ERR_WORKER_INIT_FAILED', 'the library could not be loaded']][why]); N.gone(this); this._ref = undefined;
  }
  _tell(w, error, v) { if (w.how) { const r = w.how(error, v); N.callback(w, 'ondone', ...r) } N.gone(w) }
  _question(what, how, ...more) {
    if (this._state !== 1) return;
    const w = N.causedBy(this, () => new takers[what]()); w.how = how; Object.defineProperty(w, 'how', { enumerable: false }); const id = this._asked.size ? Math.max(...this._asked.keys()) + 1 : 1; this._asked.set(id, w); N.send(this._ask, [id, what, ...more]); return w;
  }
  takeHeapSnapshot(o) { return this._question('snapshot', (e, v) => [(N.bind('heap_utils'), N.snapshotStream(v))], [...o]) }
  getHeapStatistics() { return this._question('heap', (e, v) => [v]) }
  cpuUsage() { return this._question('cpu', (e, v) => e ? [N.codeError(Error, 'ERR_WORKER_NOT_RUNNING', 'Worker instance not running')] : [null, v]) }
  startCpuProfile(name) { return this._question('startProfile', (e, v) => e ? [N.codeError(Error, 'ERR_WORKER_NOT_RUNNING', 'Worker instance not running')] : [null, v], name) }
  stopCpuProfile(id) { return this._question('stopProfile', (e, v) => e ? [N.codeError(Error, 'ERR_WORKER_NOT_RUNNING', 'Worker instance not running')] : [null, v], id) }
}
const takers = {}; for (const k in askers) takers[k] = { [names[k]]: class extends N.AsyncWrap { constructor() { super(askers[k]) } } }[names[k]];
N.endedWorkers = () => running.size ? [...running].filter((w) => at4(w._block + STATE) === 3) : undefined;
// Every thread started here writes a report of itself, also one that is busy; one that does not get to it is left out.
N.workerReports = (trigger) => {
  const l = [...running].filter((w) => at4(w._block + STATE) !== 3 && at4(w._block + CLAIMED)), out = [];
  for (const w of l) { put4(w._block + ASK, 1); N.ringUp(w._thread) }
  for (const w of l) {
    const b = w._block; for (let i = 0; i < 10000 && at4(b + ASK) !== 2 && at4(b + STATE) !== 3; i++) C('usleep')(300);
    if (at4(b + ASK) !== 2) { put4(b + ASK, 0); continue }
    const n = at8(b + REPORT_SIZE), t = at8(b + REPORT); out.push(JSON.parse(N.text(N.peek(t, n)))); free(t); put4(b + ASK, 0);
  }
  return out;
};
// Before this thread ends all it started must have.
N.stopWorkers = () => {
  if (!running.size) return;
  for (const w of running) { put4(w._block + KILL, 1); N.ringUp(w._thread) }
  for (const w of running) while (at4(w._block + STATE) !== 3) C('usleep')(300);
  running.clear();
};
const answers = {
  heap: () => { const s = N.require('v8').getHeapStatistics(); s.does_zap_garbage = !!s.does_zap_garbage; return s }, cpu() { const [user, system] = N.threadTimes(); return { user, system } },
  snapshot: (o) => { N.bind('heap_utils'); return N.snapshotText(o) }, startProfile: (name) => { N.inspector(); return N.startProfile(name) }, stopProfile: (id) => { N.inspector(); return N.stopProfile(id) },
};
return {
  Worker, getEnvMessagePort: () => N.envPort,
  ...given && { threadId: given.threadId, threadName: given.name, isMainThread: false, isInternalThread: !!given.internal, ownsProcessState: false, resourceLimits: Float64Array.from(given.limits) },
  // In a worker, once the library is there.
  begin() {
    delete B.begin; N.mailbox(); N.natives = given.natives; if (N.natives) %%natives(true); if (given.gc) N.exposeGc = true;
    // The end, whatever it was: other threads can still have hold of what this one opened.
    %%setHidden('%over', () => {
      // One thing that goes wrong must not keep the others from being let go.
      for (const f of [() => N.writeTrace?.(), () => N.writeProfiles?.(), () => N.line?.over(), () => N.stopWorkers(), () => N.forgetWaiters(), () => N.shutBoxes(), () => { for (const h of [...N.handles]) try { h._shut?.() } catch {} }, () => N.closeOwn?.(), () => N.endLoop?.()]) try { f() } catch {}
    });
    %%askReport = () => {
      put4(given.at + ASK, 3);
      N.bind('report'); const t = N.bytes(N.makeReport(`Worker thread subreport [${given.name}]`, 'GetReport', '')), b = calloc(1, t.length + 1); memcpy(b, t, t.length);
      put8(given.at + REPORT, b); put8(given.at + REPORT_SIZE, t.length); put4(given.at + ASK, 2);
    };
    N.onRing.push(() => { if (at4(given.at + ASK) === 1) %%askReport() });
    put4(given.at + CLAIMED, 1);
    const answering = N.listen(given.answer, ([id, what, ...more]) => { let v, e = null; try { v = answers[what](...more) } catch (x) { if (%%exiting()) throw x; e = String(x) } N.send(answering, [id, e, v]) });
    if (given.inspect) N.line = new Line(given.inspect.box, given.inspect.info);
    N.envPort = N.newPort(given.port);
    if (given.limits[3] < 1) %%most(given.limits[3]);
    if (given.cap) %%cap(given.limits[1] < 4 ? 1 : (given.limits[1] + given.limits[0]) * MB);
  },
};
