// Diagnostic reports: what this program and the machine it is on look like right now, as JSON.
const st = { compact: false, network: false, env: false, dir: '', file: '', signal: 'SIGUSR2', fatal: false, onSignal: false, uncaught: false };
N.report = st;
const o = N.option; st.compact = !!o('--report-compact'); st.network = !!o('--report-exclude-network'); st.env = !!o('--report-exclude-env'); st.dir = o('--report-directory') || o('--report-dir') || ''; st.file = o('--report-filename') || ''; st.signal = o('--report-signal') || 'SIGUSR2'; st.fatal = !!o('--report-on-fatalerror'); st.onSignal = !!o('--report-on-signal'); st.uncaught = !!o('--report-uncaught-exception');
const { C, sys } = N, two = (n, w = 2) => String(n).padStart(w, '0');
const text = (path) => { try { return %%readFile(path, true) } catch { return '' } };
const quiet = (f) => { try { return f() } catch (e) { if (%%exiting()) throw e; return undefined } };

N.bind('tcp_wrap');
const header = (event, trigger, filename) => {
  const d = new Date(), { process } = N, os = N.bind('os'), [osName, osVersion, osRelease, osMachine] = os.getOSInformation();
  const h = {
    reportVersion: 5, event, trigger, filename: filename || null, dumpEventTime: `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}Z`, dumpEventTimeStamp: String(d.getTime()),
    processId: C('getpid')(), threadId: N.reportFrom === undefined ? N.worker?.threadId ?? 0 : null, cwd: %%cwd(), commandLine: N.cmdline ??= text('/proc/self/cmdline').split('\0').slice(0, -1),
    nodejsVersion: process.version, glibcVersionRuntime: N.cstr(Number(C('gnu_get_libc_version')())), glibcVersionCompiler: '2.39', wordSize: 64, arch: process.arch, platform: process.platform, componentVersions: { ...process.versions }, release: { ...process.release }, osName, osRelease, osVersion, osMachine, cpus: [],
  };
  const c = os.getCPUs(); for (let i = 0; i < c.length; i += 7) h.cpus.push({ model: c[i], speed: c[i + 1], user: c[i + 2], nice: c[i + 3], sys: c[i + 4], idle: c[i + 5], irq: c[i + 6] });
  if (!st.network) {
    h.networkInterfaces = []; const l = os.getInterfaceAddresses();
    for (let i = 0; i < l.length; i += 7) h.networkInterfaces.push({ name: l[i], internal: l[i + 5], mac: l[i + 4], address: l[i + 1], netmask: l[i + 2], family: l[i + 3], ...l[i + 3] === 'IPv6' && { scopeid: l[i + 6] } });
  }
  h.host = os.getHostname(); return h;
};
// The stack of what was thrown; without one, where the program is.
const none = () => ({ message: 'No stack.', stack: ['Unavailable.'], errorProperties: {} });
const stackOf = (e, trigger) => {
  if (N.reportFrom === 0) return none();
  if (e === undefined) {
    const l = quiet(() => %%sites(null)) ?? []; if (!l.length) return none();
    return { message: trigger, stack: l.map((s) => `at ${s[0] ?? ''} (${s[2] ?? ''}:${s[3]}:${s[4]})`), errorProperties: {} };
  }
  const isObject = e !== null && (typeof e === 'object' || typeof e === 'function'), all = quiet(() => isObject ? e.stack : String(e)); if (typeof all !== 'string') return none();
  const out = {}, at = all.indexOf('\n');
  // The last line is left out when nothing ends it, as it is in Node.
  if (at < 0) out.message = all; else { out.message = all.slice(0, at); out.stack = all.slice(at + 1).split('\n').slice(0, -1).map((s) => s.trimStart()) }
  out.errorProperties = {};
  if (isObject) for (const k of quiet(() => Object.keys(e)) ?? []) { if (k === 'stack' || k === 'message') continue; const v = quiet(() => String(e[k])); if (v !== undefined) out.errorProperties[k] = v }
  return out;
};
const heap = () => {
  const v = N.bind('v8'), h = N.bind('heap_utils') && v.heapStatisticsBuffer; v.updateHeapStatisticsBuffer(); const n = (x) => Math.round(x), g = [...h].map(n), heapSpaces = {};
  v.kHeapSpaces.forEach((name, i) => { v.updateHeapSpaceStatisticsBuffer(i); const [size, used, free, real] = [...v.heapSpaceStatisticsBuffer].map(n); heapSpaces[name] = { memorySize: size, committedMemory: real, capacity: used + free, used, available: free } });
  const cap = N.v8flags.map((f) => /^--max[-_]heap[-_]size=(\d+)/.exec(f)?.[1]).filter(Boolean).pop();
  return { totalMemory: g[0], executableMemory: g[1], totalCommittedMemory: g[2], availableMemory: g[3], totalGlobalHandlesMemory: g[11], usedGlobalHandlesMemory: g[12], usedMemory: g[4], memoryLimit: cap ? cap * 1048576 : g[5], mallocedMemory: g[6], externalMemory: g[13], peakMallocedMemory: g[7], nativeContextCount: g[9], detachedContextCount: g[10], doesZapGarbage: g[8], heapSpaces };
};
const usage = (who) => { const b = N.view(144); C('getrusage')(who, b); return Array.from({ length: 16 }, (_, i) => Number(b.dv.getBigInt64(i * 8, true))) };
const cpu = (r, up) => { const user = r[0] + r[1] / 1e6, kernel = r[2] + r[3] / 1e6, share = (x) => x / up * 100; return { userCpuSeconds: user, kernelCpuSeconds: kernel, cpuConsumptionPercent: share(user + kernel), userCpuConsumptionPercent: share(user), kernelCpuConsumptionPercent: share(kernel) } };
const disk = (r) => ({ fsActivity: { reads: r[11], writes: r[12] } });
const resources = () => {
  const { process } = N, os = N.bind('os'), up = Math.floor(process.uptime?.() ?? 1) || 1, r = usage(0), t = usage(1), limit = quiet(() => process.constrainedMemory()), free = os.getFreeMem();
  return [
    { free_memory: free, total_memory: os.getTotalMem(), rss: +text('/proc/self/statm').split(' ')[1] * 4096, ...limit && { constrained_memory: limit }, available_memory: quiet(() => process.availableMemory()) ?? free, ...cpu(r, up), maxRss: r[4] * 1024, pageFaults: { IORequired: r[9], IONotRequired: r[8] }, ...disk(r) },
    { ...cpu(t, up), ...disk(t) },
  ];
};
// What the loop waits for, in libuv's words.
const place = new WeakMap(); let last = 0x5580_0000_0000;
const address = (h) => { let a = place.get(h); if (!a) place.set(h, a = last += 0x100); return '0x' + a.toString(16).padStart(16, '0') };
const loop = {}, clock = {};
const nameFor = (a) => { const b = N.sockaddr(a.family === 'IPv6' ? 6 : 4, a.address, a.port), h = N.view(1025); return C('getnameinfo')(b, b.length, h, 1025, null, 0, 0) === 0 ? N.text(h, 0, h.indexOf(0)) : a.address };
const end = (h, f) => { const a = {}; if (quiet(() => h[f](a)) !== 0) return null; return { host: st.network ? a.address : nameFor(a), [a.family === 'IPv6' ? 'ip6' : 'ip4']: a.address, port: a.port } };
const pathOf = (fd, f) => { const b = N.view(110), n = N.view(4); n.dv.setUint32(0, 110, true); if (fd < 0 || sys(f)(fd, b, n) < 0) return null; const s = N.text(b, 2, Math.min(n.dv.getUint32(0, true), 110)); return (s[0] === '\0' ? s : s.replace(/\0.*$/s, '')) || null };
const room = (fd, what) => { const v = fd < 0 ? 0 : N.sockopt(fd, 1, what); return v > 0 ? v : 0 };
const handles = () => {
  const out = [];
  const add = (h, type, more = {}) => out.push({ type, is_active: !!(h._on ?? true), is_referenced: !!h.hasRef?.(), address: address(h), ...more });
  for (const h of N.wraps) {
    const fd = h._fd ?? -1, io = () => ({ sendBufferSize: room(fd, 7), recvBufferSize: room(fd, 8), ...where() }), where = () => fd < 0 ? {} : { fd, ...fd < 3 && { stdio: ['stdin', 'stdout', 'stderr'][fd] } };
    const stream = () => { const open = fd >= 0 && !h._listening && !h._connecting; return { writeQueueSize: h.writeQueueSize, readable: open, writable: open && h._writable !== false && !h._ended } };
    if (N.TCP && h instanceof N.TCP) add(h, 'tcp', { localEndpoint: end(h, 'getsockname'), remoteEndpoint: end(h, 'getpeername'), ...io(), ...stream() });
    else if (N.UDP && h instanceof N.UDP) add(h, 'udp', { localEndpoint: end(h, 'getsockname'), remoteEndpoint: end(h, 'getpeername'), ...io(), writeQueueSize: h.getSendQueueSize(), writeQueueCount: h.getSendQueueCount() });
    else if (N.Pipe && h instanceof N.Pipe) add(h, 'pipe', { localEndpoint: pathOf(fd, 'getsockname'), remoteEndpoint: pathOf(fd, 'getpeername'), ...io(), ...stream() });
    else if (N.hidden.FSEvent && h instanceof N.hidden.FSEvent) add(h, 'fs_event', { filename: h._path ?? null });
    else if (h._ttyFd !== undefined) { const s = [0, 0]; h.getWindowSize(s); add(h, 'tty', { width: s[0], height: s[1], ...where(), ...stream() }) }
    else if (h._num !== undefined) add(h, 'signal', { signum: h._num, signal: Object.entries(N.bind('constants').os.signals).find(([, n]) => n === h._num)?.[0] ?? '' });
    else if (h.pid !== undefined) add(h, 'process', { pid: h.pid });
  }
  for (const h of N.handles) if (h._watches !== undefined) add(h, 'fs_poll', { filename: h._watches });
  const [at, ref] = N.nextTimer(); out.push({ type: 'timer', is_active: at >= 0, is_referenced: at >= 0 && ref, address: address(clock), repeat: 0, firesInMsFromNow: at < 0 ? 0 : Math.round(at - N.updateNow()), expired: at >= 0 && at <= N.updateNow() });
  out.push({ type: 'loop', is_active: N.alive(), address: address(loop), loopIdleTimeSeconds: (quiet(() => N.bind('performance').loopIdleTime()) || 0) / 1e3 });
  return out;
};
const LIMITS = { core_file_size_blocks: 4, data_seg_size_bytes: 2, file_size_blocks: 1, max_locked_memory_bytes: 8, max_memory_size_bytes: 5, open_files: 7, stack_size_bytes: 3, cpu_time_seconds: 0, max_user_processes: 6, virtual_memory_bytes: 9 };
const limits = () => { const out = {}, b = N.view(16), one = (i) => { const v = b.dv.getBigUint64(i, true); return v === 0xffffffffffffffffn ? 'unlimited' : Number(v) }; for (const k in LIMITS) if (sys('getrlimit')(LIMITS[k], b) === 0) out[k] = { soft: one(0), hard: one(8) }; return out };
const libraries = () => [...new Set([...text('/proc/self/maps').matchAll(/ (\/\S*\.so\S*)$/gm)].map((m) => m[1]))];

// `workers` tells what the threads started here say of themselves.
const make = (event, trigger, filename, e, workers = () => N.workerReports?.(trigger) ?? []) => {
  const [resourceUsage, uvthreadResourceUsage] = resources();
  return {
    header: header(event, trigger, filename), javascriptStack: stackOf(e, trigger), javascriptHeap: heap(), nativeStack: [], resourceUsage, uvthreadResourceUsage, libuv: handles(), workers: workers(),
    ...!st.env && { environmentVariables: Object.fromEntries(Object.entries(N.processEnv).map(([k, v]) => [k, String(v)])) }, userLimits: limits(), sharedObjects: libraries(),
  };
};
N.makeReport = (...a) => JSON.stringify(make(...a), null, 2);
N.writeReport = (event, trigger, name, e) => {
  let file = name || st.file, d = new Date();
  file ||= `report.${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}.${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.${C('getpid')()}.${N.worker?.threadId ?? 0}.${two(N.reports = (N.reports ?? 0) + 1, 3)}.json`;
  const std = file === 'stdout' ? 1 : file === 'stderr' ? 2 : 0; let fd = std;
  if (!std) {
    const path = st.dir ? st.dir + '/' + file : file; N.permit('FileSystemWrite', path);
    fd = sys('open')(path, 0x80241, 0o666);
    if (fd < 0) { N.stderr(`\nFailed to open Node.js report file: ${file}${st.dir ? ' directory: ' + st.dir : ''} (errno: ${-fd})\n`); return '' }
    N.stderr(`\nWriting Node.js report to file: ${file}`);
  }
  const b = N.bytes(JSON.stringify(make(event, trigger, file, e), null, st.compact ? 0 : 2) + '\n');
  for (let at = 0; at < b.length;) { const n = sys('write')(fd, b.subarray(at), b.length - at); if (n === -11) { C('usleep')(500); continue } if (n <= 0) break; at += n }
  if (!std) sys('close')(fd);
  if (std !== 2) N.stderr('\nNode.js report completed\n');
  return file;
};
return {
  writeReport: (event, trigger, name, e) => N.writeReport(event, trigger, name, e), getReport: (e) => N.makeReport('JavaScript API', 'GetReport', '', e),
  getCompact: () => st.compact, setCompact(v) { st.compact = v }, getExcludeNetwork: () => st.network, setExcludeNetwork(v) { st.network = v }, getExcludeEnv: () => st.env, setExcludeEnv(v) { st.env = v }, getDirectory: () => st.dir, setDirectory(v) { st.dir = v }, getFilename: () => st.file, setFilename(v) { st.file = v }, getSignal: () => st.signal, setSignal(v) { st.signal = v },
  shouldReportOnFatalError: () => st.fatal, setReportOnFatalError(v) { st.fatal = v }, shouldReportOnSignal: () => st.onSignal, setReportOnSignal(v) { st.onSignal = v }, shouldReportOnUncaughtException: () => st.uncaught, setReportOnUncaughtException(v) { st.uncaught = v },
};
