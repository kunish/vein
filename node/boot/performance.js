// Clocks, histograms and the observers' counters.
const { constants: K, observerCounts: counts, milestones: ms } = B;
const hr = () => Number(N.hr());
let notify, t0;
const begin = () => {
t0 = N.worker?.t0 ?? N.bootTime ?? hr(); N.t0 = t0;
ms[K.NODE_PERFORMANCE_MILESTONE_TIME_ORIGIN_TIMESTAMP] = N.worker?.t1 ?? Date.now() * 1000 - (hr() - t0) / 1000; ms[K.NODE_PERFORMANCE_MILESTONE_TIME_ORIGIN] = t0;
['NODE_START', 'V8_START', 'ENVIRONMENT'].forEach((k, i) => { ms[K['NODE_PERFORMANCE_MILESTONE_' + k]] = t0 + 1000 * (i + 1) }); ms[K.NODE_PERFORMANCE_MILESTONE_LOOP_START] = ms[K.NODE_PERFORMANCE_MILESTONE_LOOP_EXIT] = -1; ms[K.NODE_PERFORMANCE_MILESTONE_BOOTSTRAP_COMPLETE] = -1;
};
begin(); N.onRevive(begin); N.onStill(() => { t0 = N.t0 = 0; N.bootTime = undefined; ms.fill(0) });
N.milestone = (k) => { ms[K['NODE_PERFORMANCE_MILESTONE_' + k]] = hr(); N.trace?.('I', 'node,node.bootstrap', k.toLowerCase().replace(/_(.)/g, (_, c) => c.toUpperCase()), undefined, {}) };
// Counts in buckets that keep `figures` digits, like HdrHistogram.
class Hdr {
  constructor(low = 1, high = 2 ** 53 - 1, figures = 3) { this.low = Number(low); this.high = Number(high); this.figures = figures; this.sub = 2 ** Math.ceil(Math.log2(2 * 10 ** figures)); this.reset() }
  reset() { this.map = new Map(); this.n = 0; this.over = 0; this.lo = Infinity; this.hi = 0; this.keys = null }
  unit(v) { let u = 1; while (v / u >= this.sub) u *= 2; return u }
  record(v, n = 1) { v = Math.trunc(Number(v)); if (v < 1 || v > this.high) { this.over += 1; return false } const u = this.unit(v), k = Math.floor(v / u) * u; const h = this.map.get(k); if (h === undefined) this.keys = null; this.map.set(k, (h ?? 0) + n); this.n += n; if (v < this.lo) this.lo = v; if (v > this.hi) this.hi = v; return true }
  sorted() { return this.keys ??= [...this.map.keys()].sort((a, b) => a - b) }
  top(k) { return k + this.unit(k) - 1 }
  get min() { if (!this.n) return 9223372036854776000; return Math.floor(this.lo / this.unit(this.lo)) * this.unit(this.lo) } get max() { return this.n ? this.top(Math.floor(this.hi / this.unit(this.hi)) * this.unit(this.hi)) : 0 }
  mid(k) { return k + Math.floor(this.unit(k) / 2) }
  get mean() { if (!this.n) return NaN; let s = 0; for (const [k, c] of this.map) s += this.mid(k) * c; return s / this.n }
  get stddev() { if (!this.n) return NaN; const m = this.mean; let s = 0; for (const [k, c] of this.map) s += (this.mid(k) - m) ** 2 * c; return Math.sqrt(s / this.n) }
  percentile(p) { if (!this.n) return 0; const want = Math.max(1, Math.floor(Math.min(p, 100) / 100 * this.n + 0.5)); let c = 0; for (const k of this.sorted()) { c += this.map.get(k); if (c >= want) return this.top(k) } return 0 }
  all() { const l = []; let p = 0, half = 2; if (!this.n) return [[100, 0]]; for (;;) { l.push([p, this.percentile(p)]); if (this.percentile(p) >= this.max) break; const step = 100 / 2 ** (Math.floor(Math.log2(100 / (100 - p))) + 1) / 1; p += step; if (p >= 100) break } if (l.at(-1)[0] !== 100) l.push([100, this.max]); return l }
  add(o) { for (const [k, c] of o.map) { this.keys = null; this.map.set(k, (this.map.get(k) ?? 0) + c) } this.n += o.n; this.over += o.over; this.lo = Math.min(this.lo, o.lo); this.hi = Math.max(this.hi, o.hi) }
}
N.Hdr = Hdr;
const kH = %%private('histogram');
class Histogram {
  constructor(low, high, figures) { this[kH] = low instanceof Hdr ? low : new Hdr(low ?? 1, high ?? 2 ** 53 - 1, figures ?? 3) }
  count() { return this[kH].n } countBigInt() { return BigInt(this[kH].n) } exceeds() { return this[kH].over } exceedsBigInt() { return BigInt(this[kH].over) }
  min() { return this[kH].min } minBigInt() { return this[kH].n ? BigInt(this[kH].min) : 9223372036854775807n } max() { return this[kH].max } maxBigInt() { return BigInt(this[kH].max) } mean() { return this[kH].mean } stddev() { return this[kH].stddev }
  percentile(p) { return this[kH].percentile(p) } percentileBigInt(p) { return BigInt(this[kH].percentile(p)) }
  percentiles(map) { for (const [k, v] of this[kH].all()) map.set(k, v) } percentilesBigInt(map) { for (const [k, v] of this[kH].all()) map.set(k, BigInt(v)) }
  reset() { this[kH].reset(); this[kLast] = undefined } record(v) { this[kH].record(v) } recordDelta() { const n = hr(), l = this[kLast]; this[kLast] = n; if (l !== undefined) this[kH].record(n - l) }
  add(o) { this[kH].add(o[kH]) }
}
const kLast = %%private('last'); N.kHistogram = kH; N.Histogram = Histogram; Object.defineProperty(Histogram.prototype, N.kBlob, { value: true });
class ELD extends Histogram {
  #t; #every; #on = false;
  constructor(every) { super(1, 3.6e12, 3); this.#every = every }
  start(reset) { if (this.#on) return; this.#on = true; if (reset) this.reset(); let last = hr(); const go = () => { this.#t = N.timer(this.#every, () => { const n = hr(), d = n - last; last = n; if (d > 0) this[kH].record(d); if (this.#on) go() }, false) }; go() }
  stop() { if (!this.#on) return; this.#on = false; N.stopTimer(this.#t) }
}
N.sinceOrigin = (t) => (t - t0) / 1e6; const kinds = { gc: K.NODE_PERFORMANCE_ENTRY_TYPE_GC, http2: K.NODE_PERFORMANCE_ENTRY_TYPE_HTTP2 };
N.immediateIf = (type, f) => { if (counts[kinds[type]]) N.immediate(f) };
N.perfNotify = (type, name, start, duration, details) => { if (counts[kinds[type]]) notify?.(name, type, start, duration, details) };
let idle = 0; N.addIdle = (n) => { idle += n }; N.idleTime = () => idle;
N.metrics = { loopCount: 0, events: 0, eventsWaiting: 0 };
return {
  Histogram, setupObservers(f) { notify = f }, installGarbageCollectionTracking() { N.collected = ([at, took], forced) => { const start = N.sinceOrigin(N.fromStart(at)); N.unref_immediate(() => N.perfNotify('gc', 'gc', start, took, { kind: K.NODE_PERFORMANCE_GC_MAJOR, flags: forced ? K.NODE_PERFORMANCE_GC_FLAGS_FORCED : 0 })) } }, removeGarbageCollectionTracking() { N.collected = undefined }, notify(type, entry) { if (counts[type]) notify?.(type, entry) },
  loopIdleTime: () => N.idle / 1e6, createELDHistogram: (every) => new ELD(every), markBootstrapComplete() { N.milestone('BOOTSTRAP_COMPLETE') }, uvMetricsInfo: () => [N.metrics.loopCount, N.metrics.events, N.metrics.eventsWaiting], now: () => (hr() - t0) / 1e6,
};
