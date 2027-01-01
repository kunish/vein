// `Intl`, on top of ICU: options are read the way ECMA-402 says and errors are worded the way V8 words them; `native/intl.cc` does the rest.
// Compiled once for each realm that asks for it.
const LIB = 'libveinintl.so', { C } = N, call = {}, fnOf = (n) => call[n] ??= N.C('vi_' + n, LIB), int = (n, ...a) => fnOf(n)(...a) | 0, at = (n, ...a) => fnOf(n)(...a);
const { defineProperty: define, create, getPrototypeOf: protoOf, assign } = Object, { apply, construct } = Reflect, toNumber = (v) => +v, str = (v) => `${v}`, { isFinite: finite, isInteger } = Number, { floor, trunc, min, max, abs } = Math;
const wm = WeakMap.prototype, states = new WeakMap(), get = (o) => o !== null && typeof o === 'object' ? apply(wm.get, states, [o]) : undefined;
const u16 = (s) => new Uint8Array(%%bufBytes(s + '\0', 3));
const text = () => { const n = int('length'); return n ? N.text(N.peek(at('text'), n * 2), 0, n * 2, 3) : '' };
const numbers = () => { const n = int('count'); return n ? new Int32Array(new Uint8Array(N.peek(at('spans'), n * 4)).slice().buffer) : new Int32Array(0) };
const lines = () => { const l = text().split('\n'); if (l[l.length - 1] === '') l.length--; return l };
N.intlReady ??= (() => { let ready = false, lang = ''; N.intlEpoch = 1; const read = () => { ready = false; const e = N.processEnv; lang = e.LC_ALL || e.LC_MESSAGES || e.LANG || '' }; read(); N.onRevive(() => { N.intlEpoch++; read() });
  return { start() { if (ready) return; ready = true; fnOf('set_default')(/^(C|POSIX)([.@]|$)/.test(lang) || !lang ? 'en_US' : lang) } } })();
N.intlReady.start();
const memo = (f) => { const m = new Map(); return (k) => { let v = m.get(k); if (v === undefined) m.set(k, v = f(k)); return v } };

// Something of ICU's that belongs to an object here. After a snapshot it has to be made again.
const gone = new FinalizationRegistry(([what, h, epoch]) => { if (epoch === N.intlEpoch) at('free', what, h) });
const handle = (o, name, what, make) => { const had = o[name]; if (had && had.epoch === N.intlEpoch) return had.h; const h = make(); if (!h) throw new RangeError('Internal error. Icu error.'); o[name] = { h, epoch: N.intlEpoch }; gone.register(o, [what, h, N.intlEpoch]); return h };

// Language tags.
const AL = '[a-z0-9]', LANG_ID = `(?:[a-z]{2,3}|[a-z]{5,8})(?:-[a-z]{4})?(?:-(?:[a-z]{2}|[0-9]{3}))?(?:-(?:${AL}{5,8}|[0-9]${AL}{3}))*`;
const LANGUAGE = new RegExp(`^${LANG_ID}$`, 'i'), TAG = new RegExp(`^${LANG_ID}(?:-u(?:(?:-${AL}{3,8})+(?:-${AL}[a-z](?:-${AL}{3,8})*)*|(?:-${AL}[a-z](?:-${AL}{3,8})*)+)|-t(?:-${LANG_ID}(?:-[a-z][0-9](?:-${AL}{3,8})+)*|(?:-[a-z][0-9](?:-${AL}{3,8})+)+)|-[0-9a-svwyz](?:-${AL}{2,8})+)*(?:-x(?:-${AL}{1,8})+)?$`, 'i');
const TYPE = /^[a-z0-9]{3,8}(-[a-z0-9]{3,8})*$/i;
const wrong = () => new RangeError('Incorrect locale information provided');
const twice = (l) => new Set(l).size !== l.length;
const valid = (tag) => {
  if (!TAG.test(tag)) return false; const l = tag.toLowerCase().split('-x-')[0].split('-'), singles = []; let i = 1; const variants = (to) => { const v = []; for (; i < to && l[i].length > 1; i++) if (l[i].length >= 5 || l[i].length === 4 && /^\d/.test(l[i])) add(v, l[i]); else if (v.length) break; return v };
  if (twice(variants(l.length))) return false; for (let k = 1; k < l.length; k++) if (l[k].length === 1) { add(singles, l[k]); if (l[k] === 't') { i = k + 2; if (twice(variants(l.length))) return false } } return !twice(singles);
};
const canon = memo((tag) => valid(tag) && int('canon', tag) ? text() : null);
const STARTS = new RegExp(`^${LANG_ID}(-|-[a-z0-9](-.*)?)?$`, 'i');
const canonical = (tag) => { const s = canon(tag); if (s === null) throw STARTS.test(tag) ? new RangeError(`Invalid language tag: ${tag.toLowerCase()}`) : wrong(); return s };
const canonicalList = (locales) => {
  if (locales === undefined) return []; if (typeof locales === 'string') return [canonical(locales)]; const me = get(locales); if (me?.kind === 'Locale') return [me.tag];
  if (locales === null) throw new TypeError('Cannot convert undefined or null to object'); const o = Object(locales), n = min(max(trunc(toNumber(o.length)) || 0, 0), 9007199254740991), out = [], seen = new Set();
  for (let k = 0; k < n; k++) if (k in o) { const v = o[k]; if (typeof v !== 'string' && (v === null || typeof v !== 'object' && typeof v !== 'function')) throw new TypeError('Language ID should be string or object.'); const s = get(v)?.kind === 'Locale' ? get(v).tag : canonical(str(v)); if (!seen.has(s)) { seen.add(s); define(out, out.length, { value: s, writable: true, enumerable: true, configurable: true }) } }
  return out;
};
let available, collating, counting; const localesFor = (kind) => { if (kind === 'PluralRules') { if (!counting) { int('available', 2); counting = new Set(lines()) } return counting } if (kind === 'Collator') { if (!collating) { int('available', 1); collating = new Set(lines()) } return collating } if (!available) { int('available', 0); available = new Set(lines()) } return available };
let standard; const defaultLocale = () => { if (standard?.epoch === N.intlEpoch) return standard.tag; int('default'); let s = text().replace(/-u-.*$/, ''); if (s === 'und' || s === '') s = 'en-US'; if (!best(localesFor(''), s)) s = 'en-US'; standard = { epoch: N.intlEpoch, tag: s }; return s };
const bare = (tag) => tag.replace(/-(?:[0-9a-wyz]-.*|x-.*)$/i, '');
const best = (set, tag) => { let s = bare(tag); for (;;) { if (set.has(s)) return s; let i = s.lastIndexOf('-'); if (i < 0) return undefined; if (i >= 2 && s[i - 2] === '-') i -= 2; s = s.slice(0, i) } };
const wordsOf = (tag) => { const out = create(null), m = /-u-(.*?)(?=-[0-9a-z]-|$)/i.exec(tag.split('-x-')[0]); if (!m) return out; let key; for (const w of m[1].split('-')) if (w.length === 2) { key = w; if (!(key in out)) out[key] = ''; else key = '--' } else if (key && key !== '--') out[key] += (out[key] ? '-' : '') + w; return out };
const systems = memo(() => { int('list', 2, 'en', 0); return new Set(lines()) }), calendars = memo(() => { int('list', 7, 'en', 0); return new Set(lines()) }), collations = memo((tag) => { int('list', 1, tag, 0); return new Set(lines().filter((x) => x !== 'standard' && x !== 'search')) });
const allowed = (key, v, tag) => { switch (key) { case 'nu': return systems('').has(v); case 'ca': return calendars('').has(v); case 'co': return collations(tag).has(v); case 'hc': return v === 'h11' || v === 'h12' || v === 'h23' || v === 'h24'; case 'kn': return v === 'true' || v === 'false'; case 'kf': return v === 'upper' || v === 'lower' || v === 'false' } };
const extended = (tag, words) => { let s = ''; for (const k of Object.keys(words).sort()) if (words[k] !== undefined) s += `-${k}${words[k] === '' || words[k] === 'true' ? '' : '-' + words[k]}`; return s ? `${tag}-u${s}` : tag };
// The best of the locales asked for, with what it or the options say about `keys`.
const resolve = (kind, list, keys, options) => {
  const set = localesFor(kind); let tag, asked; for (const x of list) { const f = best(set, x); if (f) { tag = f; asked = x; break } } tag ??= defaultLocale();
  const words = asked ? wordsOf(asked) : create(null), out = { __proto__: null, tag, words, all: create(null) }, kept = create(null);
  for (const k of keys) { let v, keep = false; if (k in words) { const w = words[k] || 'true'; if (allowed(k, w, tag)) { v = w; keep = true } } const o = options[k]; if (o !== undefined && o !== null && allowed(k, o, tag) && o !== v) { v = o; keep = false } if (o === null) keep = false; out.all[k] = v; if (keep) kept[k] = v }
  out.locale = extended(tag, kept); return out;
};
const supported = (kind) => ({ supportedLocalesOf(locales) {
  const list = canonicalList(locales), options = arguments[1]; if (options !== undefined) option(Object(options === null ? toObject(null) : options), 'localeMatcher', 'string', MATCHERS, 'best fit', 'Intl.' + kind);
  const set = localesFor(kind); return list.filter((x) => best(set, x) !== undefined);
} }.supportedLocalesOf);

// Options.
const MATCHERS = ['lookup', 'best fit'];
const toObject = (o) => { if (o === null || o === undefined) throw new TypeError('Cannot convert undefined or null to object'); return Object(o) };
const loose = (o) => o === undefined ? create(null) : toObject(o), strict = (o) => { if (o === undefined) return create(null); if (o !== null && (typeof o === 'object' || typeof o === 'function')) return o; throw new TypeError('invalid_argument') };
const option = (o, name, type, values, fallback, who) => { let v = o[name]; if (v === undefined) return fallback; if (type === 'boolean') return !!v; v = str(v); if (values && !values.includes(v)) throw new RangeError(`Value ${v} out of range for ${who} options property ${name}`); return v };
const inRange = (v, low, high, fallback, name) => { if (v === undefined) return fallback; const n = toNumber(v); if (!(n >= low && n <= high)) throw new RangeError(`${name} value is out of range.`); return floor(n) };
const numberOption = (o, name, low, high, fallback) => inRange(o[name], low, high, fallback, name);
const typeOption = (o, name, who) => { const v = option(o, name, 'string', undefined, undefined, who); if (v === undefined) return undefined; if (!TYPE.test(v)) throw new RangeError(`Invalid ${name} : ${v}`); return v.toLowerCase() };
const calendarAlias = (v) => v === undefined ? undefined : { gregorian: 'gregory', 'ethiopic-amete-alem': 'ethioaa', islamicc: 'islamic-civil' }[v] ?? v;

const brand = (o, kind, method) => { const s = get(o); if (s?.kind !== kind) { let shown; try { shown = o === null || typeof o !== 'object' && typeof o !== 'function' ? String(o) : typeof o === 'function' ? Function.prototype.toString.call(o) : '#<' + (o.constructor?.name || 'Object') + '>' } catch { shown = '#<Object>' } throw new TypeError(`Method ${method} called on incompatible receiver ${shown}`) } return s };
const LEGACY = Symbol('IntlLegacyConstructedSymbol');
const unwrap = (o, kind, F, method) => { if (o !== null && typeof o === 'object' && !get(o)) { let ours; try { ours = instance(F, o) } catch (e) { throw e } if (ours) o = o[LEGACY] } return brand(o, kind, method) };
const instance = (F, o) => apply(Function.prototype[Symbol.hasInstance], F, [o]);
const born = (F, nt, state) => { const p = nt.prototype, o = create(p !== null && (typeof p === 'object' || typeof p === 'function') ? p : F.prototype); apply(wm.set, states, [o, state]); return o };
const Intl = {}; define(Intl, Symbol.toStringTag, { value: 'Intl', configurable: true });
// `make(locales, options)` gives the state; `free` ones can be called without `new`.
const service = (kind, length, make, methods, { free = false, legacy = false, list = true } = {}) => {
  const F = { [kind]: function() {
    const nt = new.target; if (nt === undefined && !free) throw new TypeError(`Constructor Intl.${kind} requires 'new'`);
    let p; if (nt !== undefined && nt !== F) p = nt.prototype; const o = create(p !== null && (typeof p === 'object' || typeof p === 'function') ? p : F.prototype), s = quietly(make, arguments[0], arguments[1]); s.kind = kind; apply(wm.set, states, [o, s]);
    if (nt === undefined && legacy && this !== null && typeof this === 'object' && instance(F, this)) { define(this, LEGACY, { value: o }); return this } return o;
  } }[kind];
  define(F, 'length', { value: length, configurable: true }); define(F, 'prototype', { writable: false, enumerable: false, configurable: false });
  if (list) define(F, 'supportedLocalesOf', { value: supported(kind), writable: true, enumerable: false, configurable: true });
  const d = Object.getOwnPropertyDescriptors(methods); for (const k of Reflect.ownKeys(d)) define(F.prototype, k, { ...d[k], enumerable: false }); define(F.prototype, Symbol.toStringTag, { value: 'Intl.' + kind, configurable: true });
  define(Intl, kind, { value: F, writable: true, enumerable: false, configurable: true }); return F;
};
const put = (o, k, v) => define(o, k, { __proto__: null, value: v, writable: true, enumerable: true, configurable: true }), add = (l, v) => { put(l, l.length, v) }, more = (l, ...v) => { for (let i = 0; i < v.length; i++) add(l, v[i]) };
const plain = (l) => { const o = {}; for (const [k, v] of l) if (v !== undefined) put(o, k, v); return o };
const quietly = (f, ...a) => { const was = %%lastMatch(); try { return f(...a) } finally { %%putMatch(was) } };
const bound = (s, name, make) => s[name] ??= (() => { const f = make(); define(f, 'name', { value: '', configurable: true }); return f })();

// Cuts text up by the parts ICU told of: of several the smallest counts.
const cut = (s, spans, naming, sourceOf) => {
  const l = []; for (let i = 0; i < spans.length; i += 4) if (spans[i + 3] > spans[i + 2]) add(l, [spans[i], spans[i + 1], spans[i + 2], spans[i + 3]]);
  const marks = new Set([0, s.length]); for (const x of l) if (x[0] < 0x1000) { marks.add(x[2]); marks.add(x[3]) } const edges = [...marks].sort((a, b) => a - b), out = []; let had;
  for (let i = 0; i + 1 < edges.length; i++) {
    const a = edges[i], b = edges[i + 1]; let who = null, src = 'shared'; for (const x of l) if (x[2] <= a && x[3] >= b) { if (x[0] >= 0x1000) src = sourceOf ? sourceOf(x[1]) : src; else if (!who || x[3] - x[2] < who[3] - who[2]) who = x }
    if (had && had.who === who && had.src === src) { had.part.value += s.slice(a, b); continue }
    const part = { type: who ? naming(who, s.slice(who[2], who[3])) : 'literal', value: s.slice(a, b) }; if (sourceOf) part.source = src; add(out, part); had = { who, src, part };
  }
  return out;
};
const side = (f) => f === 0 ? 'startRange' : 'endRange';

// Numbers.
const digits = (s, o, least, most, compact) => {
  const int = numberOption(o, 'minimumIntegerDigits', 1, 21, 1); let lowF = o.minimumFractionDigits, highF = o.maximumFractionDigits, lowS = o.minimumSignificantDigits, highS = o.maximumSignificantDigits; s.minimumIntegerDigits = int;
  const inc = numberOption(o, 'roundingIncrement', 1, 5000, 1); if (![1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000].includes(inc)) throw new RangeError('roundingIncrement value is out of range.');
  s.roundingMode = option(o, 'roundingMode', 'string', ['ceil', 'floor', 'expand', 'trunc', 'halfCeil', 'halfFloor', 'halfExpand', 'halfTrunc', 'halfEven'], 'halfExpand', s.who); const priority = option(o, 'roundingPriority', 'string', ['auto', 'morePrecision', 'lessPrecision'], 'auto', s.who);
  s.trailingZeroDisplay = option(o, 'trailingZeroDisplay', 'string', ['auto', 'stripIfInteger'], 'auto', s.who); s.roundingIncrement = inc;
  const hasS = lowS !== undefined || highS !== undefined, hasF = lowF !== undefined || highF !== undefined; let needS = true, needF = true; if (priority === 'auto') { needS = hasS; if (needS || !hasF && compact) needF = false }
  if (needS) { if (hasS) { s.minimumSignificantDigits = inRange(lowS, 1, 21, 1, 'minimumSignificantDigits'); s.maximumSignificantDigits = inRange(highS, s.minimumSignificantDigits, 21, 21, 'maximumSignificantDigits') } else { s.minimumSignificantDigits = 1; s.maximumSignificantDigits = 21 } }
  if (needF) { if (hasF) { lowF = inRange(lowF, 0, 100, undefined, 'minimumFractionDigits'); highF = inRange(highF, 0, 100, undefined, 'maximumFractionDigits'); if (lowF === undefined) lowF = min(least, highF); else if (highF === undefined) highF = max(most, lowF); else if (lowF > highF) throw new RangeError('maximumFractionDigits value is out of range.'); s.minimumFractionDigits = lowF; s.maximumFractionDigits = highF } else { s.minimumFractionDigits = least; s.maximumFractionDigits = most } }
  if (!needS && !needF) { s.minimumFractionDigits = s.maximumFractionDigits = 0; s.minimumSignificantDigits = 1; s.maximumSignificantDigits = 2; s.rounding = 'morePrecision'; s.roundingPriority = 'morePrecision' } else { s.rounding = priority !== 'auto' ? priority : hasS ? 'significant' : 'fraction'; s.roundingPriority = priority }
  if (s.trailingZeroDisplay === 'stripIfInteger') s.roundingPriority = 'auto';
  if (inc !== 1) { if (s.rounding !== 'fraction') throw new TypeError('RoundingType is not fractionDigits'); if (s.maximumFractionDigits !== s.minimumFractionDigits) throw new RangeError('maximumFractionDigits value is out of range.') }
};
const MODES = { ceil: 'ceiling', floor: 'floor', expand: 'up', trunc: 'down', halfCeil: 'half-ceiling', halfFloor: 'half-floor', halfExpand: 'half-up', halfTrunc: 'half-down', halfEven: 'half-even' };
const precise = (s) => {
  const { rounding: r } = s, low = s.minimumFractionDigits, high = s.maximumFractionDigits, sig = r !== 'fraction' && '@'.repeat(s.minimumSignificantDigits) + '#'.repeat(s.maximumSignificantDigits - s.minimumSignificantDigits); let p;
  if (r === 'significant') p = sig; else if (s.roundingIncrement !== 1) { const d = String(s.roundingIncrement).padStart(high + 1, '0'); p = 'precision-increment/' + (high ? d.slice(0, -high) + '.' + d.slice(-high) : d) } else p = high === 0 ? 'precision-integer' : '.' + '0'.repeat(low) + '#'.repeat(high - low);
  if (r === 'morePrecision' || r === 'lessPrecision') p += '/' + sig + (r === 'morePrecision' ? 'r' : 's'); if (s.trailingZeroDisplay === 'stripIfInteger') p += '/w'; return `${p} rounding-mode-${MODES[s.roundingMode]} integer-width/*${'0'.repeat(s.minimumIntegerDigits)}`;
};
const UNITS = new Set('acre bit byte celsius centimeter day degree fahrenheit fluid-ounce foot gallon gigabit gigabyte gram hectare hour inch kilobit kilobyte kilogram kilometer liter megabit megabyte meter microsecond mile mile-scandinavian milliliter millimeter millisecond minute month nanosecond ounce percent petabyte pound second stone terabit terabyte week yard year'.split(' '));
const okUnit = (u) => { if (UNITS.has(u)) return true; const i = u.indexOf('-per-'); return i > 0 && UNITS.has(u.slice(0, i)) && UNITS.has(u.slice(i + 5)) };
const skeleton = (s) => {
  let k = precise(s); if (s.style === 'currency') k += ` currency/${s.currency} unit-width-${{ code: 'iso-code', symbol: 'short', narrowSymbol: 'narrow', name: 'full-name' }[s.currencyDisplay]}`; else if (s.style === 'percent') k += ' percent scale/100'; else if (s.style === 'unit') k += ` unit/${s.unit} unit-width-${{ short: 'short', narrow: 'narrow', long: 'full-name' }[s.unitDisplay]}`;
  if (s.notation === 'compact') k += ' compact-' + s.compactDisplay; else if (s.notation !== 'standard') k += ' ' + s.notation;
  const books = s.currencySign === 'accounting', sign = { auto: '', always: 'always', never: 'never', exceptZero: 'except-zero', negative: 'negative' }[s.signDisplay]; if (s.signDisplay === 'never') k += ' sign-never'; else if (books || sign) k += ' sign' + (books ? '-accounting' : '') + (sign ? '-' + sign : '');
  return k + { false: ' group-off', always: ' group-on-aligned', min2: ' group-min2', auto: ' group-auto' }[s.useGrouping];
};
const numbering = (s, r) => { s.nu = r.all.nu; s.icu = extended(r.tag, { nu: s.nu }); s.numberingSystem = () => s.nu ??= (int('list', 3, r.tag, 0), text()) };
const makeNumber = (locales, options) => {
  const list = canonicalList(locales), who = 'Intl.NumberFormat', o = loose(options), s = { __proto__: null, who }; option(o, 'localeMatcher', 'string', MATCHERS, 'best fit', who); const nu = typeOption(o, 'numberingSystem', who), r = resolve('NumberFormat', list, ['nu'], { nu }); s.locale = r.locale; numbering(s, r);
  s.style = option(o, 'style', 'string', ['decimal', 'percent', 'currency', 'unit'], 'decimal', who); const cur = option(o, 'currency', 'string', undefined, undefined, who);
  if (cur !== undefined && !/^[a-z]{3}$/i.test(cur)) throw new RangeError(`Invalid currency code : ${cur}`); if (s.style === 'currency' && cur === undefined) throw new TypeError('Currency code is required with currency style.');
  const display = option(o, 'currencyDisplay', 'string', ['code', 'symbol', 'narrowSymbol', 'name'], 'symbol', who), sign = option(o, 'currencySign', 'string', ['standard', 'accounting'], 'standard', who), unit = option(o, 'unit', 'string', undefined, undefined, who);
  if (unit === undefined ? s.style === 'unit' : !okUnit(unit)) throw new (unit === undefined ? TypeError : RangeError)(`Invalid unit argument for Intl.NumberFormat() '${unit ?? ''}'`); const unitDisplay = option(o, 'unitDisplay', 'string', ['short', 'narrow', 'long'], 'short', who);
  let least = 0, most = s.style === 'percent' ? 0 : 3; if (s.style === 'currency') { s.currency = cur.toUpperCase(); s.currencyDisplay = display; s.currencySign = sign } if (s.style === 'unit') { s.unit = unit; s.unitDisplay = unitDisplay }
  s.notation = option(o, 'notation', 'string', ['standard', 'scientific', 'engineering', 'compact'], 'standard', who); if (s.style === 'currency') least = most = int('currency_digits', u16(s.currency)); digits(s, o, least, most, s.notation === 'compact');
  const compact = option(o, 'compactDisplay', 'string', ['short', 'long'], 'short', who); if (s.notation === 'compact') s.compactDisplay = compact;
  const g = o.useGrouping, usual = s.notation === 'compact' ? 'min2' : 'auto'; if (g === undefined) s.useGrouping = usual; else if (g === true) s.useGrouping = 'always'; else if (g === false || g === null || !g) s.useGrouping = false; else { const t = str(g); if (t === 'true' || t === 'false') s.useGrouping = usual; else if (['min2', 'auto', 'always'].includes(t)) s.useGrouping = t; else throw new RangeError(`Value ${t} out of range for ${who} options property useGrouping`) }
  s.signDisplay = option(o, 'signDisplay', 'string', ['auto', 'never', 'always', 'exceptZero', 'negative'], 'auto', who); s.skeleton = skeleton(s); return s;
};
const numberHandle = (s) => handle(s, '$n', 0, () => { const k = u16(s.skeleton); return at('number', s.icu, k, s.skeleton.length) }), rangeHandle = (s) => handle(s, '$r', 1, () => { const k = u16(s.skeleton); return at('number_range', s.nu !== undefined && s.nu !== 'latn' ? s.icu : s.locale, k, s.skeleton.length) });
const cellA = new Float64Array(1), cellB = new Float64Array(1), one = (cell, x) => { cell[0] = x; return new Uint8Array(cell.buffer) };
// A number, or the digits of one too exact to be one.
const amount = (v) => { if (v !== null && typeof v === 'object' || typeof v === 'function') { const f = v[Symbol.toPrimitive]; v = f === undefined || f === null ? ordinary(v) : prim(apply(f, v, ['number'])) } if (typeof v === 'bigint') return { x: 0, d: v.toString() }; if (typeof v !== 'string') return { x: toNumber(v), d: 0 }; const t = v.trim(), n = toNumber(t); if (finite(n) && /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d{1,4})?$/i.test(t)) return { x: n, d: t.replace(/^\+/, '') }; if (/^0[xob]/i.test(t) && n === n) return { x: n, d: BigInt(t).toString() }; return { x: n, d: 0 } };
const prim = (v) => { if (v !== null && typeof v === 'object' || typeof v === 'function') throw new TypeError('Cannot convert object to primitive value'); return v };
const ordinary = (v) => { for (const k of ['valueOf', 'toString']) { const f = v[k]; if (typeof f === 'function') { const r = apply(f, v, []); if (r === null || typeof r !== 'object' && typeof r !== 'function') return r } } throw new TypeError('Cannot convert object to primitive value') };
const formatNumber = (s, v) => { const { x, d } = amount(v); int('format', numberHandle(s), one(cellA, x), d); return { x, d } };
const NUMBER = ['integer', 'fraction', 'decimal', 'exponentSeparator', 'exponentMinusSign', 'exponentInteger', 'group', 'currency', 'percentSign', 'percentSign', 'sign', 'unit', 'compact', 'approximatelySign'];
const minus = (t) => /[-\u2212\uff0d\u2010]|\u061c-/.test(t);
const numberPart = (s) => ([, f], t) => { if (f === 0) return /^\D*$/.test(t) && !/\p{Nd}|[〇一二三四五六七八九]/u.test(t) ? t.includes('∞') ? 'infinity' : 'nan' : 'integer'; if (f === 10) return minus(t) ? 'minusSign' : 'plusSign'; if (f === 8 && s.style === 'unit') return 'unit'; return NUMBER[f] ?? 'literal' };
const formatRange = (s, a, b, F) => { if (a === undefined || b === undefined) throw new TypeError(`Invalid ${a === undefined ? 'start' : 'end'} : undefined`); const x = amount(a), y = amount(b); if (!x.d && x.x !== x.x) throw new RangeError('Invalid start : NaN'); if (!y.d && y.x !== y.x) throw new RangeError('Invalid end : NaN'); int('format_range', rangeHandle(s), one(cellA, x.x), x.d, one(cellB, y.x), y.d) };
const DIGITS = ['minimumIntegerDigits', 'minimumFractionDigits', 'maximumFractionDigits', 'minimumSignificantDigits', 'maximumSignificantDigits'], rows = (s, l) => l.map((k) => [k, s[k]]);
const numberOf = (o, m) => unwrap(o, 'NumberFormat', NumberFormat, m);
const NumberFormat = service('NumberFormat', 0, makeNumber, {
  resolvedOptions() { const s = numberOf(this, 'UnwrapNumberFormat'); return plain([['locale', s.locale], ['numberingSystem', s.numberingSystem()], ...rows(s, ['style', 'currency', 'currencyDisplay', 'currencySign', 'unit', 'unitDisplay']), ...rows(s, DIGITS), ...rows(s, ['useGrouping', 'notation', 'compactDisplay', 'signDisplay', 'roundingIncrement', 'roundingMode', 'roundingPriority', 'trailingZeroDisplay'])]) },
  formatToParts(n) { const s = brand(this, 'NumberFormat', 'Intl.NumberFormat.prototype.formatToParts'); formatNumber(s, n); return cut(text(), numbers(), numberPart(s)) },
  get format() { const s = numberOf(this, 'get Intl.NumberFormat.prototype.format'); return bound(s, 'bound', () => (n) => { formatNumber(s, n); return text() }) },
  formatRange(a, b) { const s = brand(this, 'NumberFormat', 'Intl.NumberFormat.prototype.formatRange'); formatRange(s, a, b); return text() },
  formatRangeToParts(a, b) { const s = brand(this, 'NumberFormat', 'Intl.NumberFormat.prototype.formatRangeToParts'); formatRange(s, a, b); return cut(text(), numbers(), numberPart(s), side) },
}, { free: true, legacy: true });

// Plurals.
const rules = (s) => handle(s, '$p', 2, () => at('plural', s.icu, s.type === 'ordinal' ? 1 : 0));
service('PluralRules', 0, (locales, options) => {
  const list = canonicalList(locales), who = 'Intl.PluralRules', o = loose(options), s = { __proto__: null, who, useGrouping: 'auto', signDisplay: 'auto', notation: 'standard', style: 'decimal' }; option(o, 'localeMatcher', 'string', MATCHERS, 'best fit', who); s.type = option(o, 'type', 'string', ['cardinal', 'ordinal'], 'cardinal', who); digits(s, o, 0, 3, false);
  const r = resolve('PluralRules', list, [], {}); s.locale = r.locale; s.icu = r.tag; s.skeleton = skeleton(s); return s;
}, {
  resolvedOptions() { const s = brand(this, 'PluralRules', 'Intl.PluralRules.prototype.resolvedOptions'); int('keywords', rules(s)); const l = lines(); return plain([['locale', s.locale], ['type', s.type], ...rows(s, DIGITS), ['pluralCategories', l], ...rows(s, ['roundingIncrement', 'roundingMode', 'roundingPriority', 'trailingZeroDisplay'])]) },
  select(n) { const s = brand(this, 'PluralRules', 'Intl.PluralRules.prototype.select'), x = toNumber(n); if (!finite(x)) return 'other'; int('select', rules(s), numberHandle(s), one(cellA, x), 0); return text() },
  selectRange(a, b) { const s = brand(this, 'PluralRules', 'Intl.PluralRules.prototype.selectRange'); if (a === undefined || b === undefined) throw new TypeError(`Invalid ${a === undefined ? 'start' : 'end'} : undefined`); const x = toNumber(a), y = toNumber(b); if (x !== x) throw new RangeError('Invalid start : NaN'); if (y !== y) throw new RangeError('Invalid end : NaN'); int('select_range', rules(s), rangeHandle(s), one(cellA, x), 0, one(cellB, y), 0); return text() },
});

// How far away a time is.
const SPANS = ['year', 'quarter', 'month', 'week', 'day', 'hour', 'minute', 'second'], WIDTHS = ['long', 'short', 'narrow'];
const relate = (s, v, unit, who) => { v = toNumber(v); unit = str(unit); const u = SPANS.indexOf(unit.replace(/s$/, '')); if (u < 0 || !/^[a-z]+$/.test(unit) || /ss$/.test(unit)) throw new RangeError(`Invalid unit argument for ${who} '${unit}'`); if (!finite(v)) throw new RangeError(`Value need to be finite number for ${who}`); int('relate', handle(s, '$t', 3, () => at('relative', s.icu, WIDTHS.indexOf(s.style))), one(cellA, v), u, s.numeric === 'auto' ? 1 : 0); return SPANS[u] };
service('RelativeTimeFormat', 0, (locales, options) => {
  const list = canonicalList(locales), who = 'Intl.RelativeTimeFormat', o = loose(options), s = { __proto__: null, who }; option(o, 'localeMatcher', 'string', MATCHERS, 'best fit', who); const nu = typeOption(o, 'numberingSystem', who), r = resolve('RelativeTimeFormat', list, ['nu'], { nu }); s.locale = r.locale; numbering(s, r); s.style = option(o, 'style', 'string', WIDTHS, 'long', who); s.numeric = option(o, 'numeric', 'string', ['always', 'auto'], 'always', who); return s;
}, {
  resolvedOptions() { const s = brand(this, 'RelativeTimeFormat', 'Intl.RelativeTimeFormat.prototype.resolvedOptions'); return { locale: s.locale, style: s.style, numeric: s.numeric, numberingSystem: s.numberingSystem() } },
  format(value, unit) { const s = brand(this, 'RelativeTimeFormat', 'Intl.RelativeTimeFormat.prototype.format'); relate(s, value, unit, 'Intl.RelativeTimeFormat.prototype.format()'); return text() },
  formatToParts(value, unit) { const s = brand(this, 'RelativeTimeFormat', 'Intl.RelativeTimeFormat.prototype.formatToParts'), u = relate(s, value, unit, 'Intl.RelativeTimeFormat.prototype.formatToParts()'), sp = numbers(), l = []; for (let i = 0; i < sp.length; i += 4) if (sp[i] === 2) more(l, sp[i], sp[i + 1], sp[i + 2], sp[i + 3]); const out = cut(text(), l, numberPart(s)); for (const p of out) if (p.type !== 'literal') p.unit = u; return out },
});

// Lists.
const texts = (v) => { const l = []; if (v === undefined) return l; if (v === null || typeof v[Symbol.iterator] !== 'function') throw new TypeError(`${v === null ? 'object null' : typeof v === 'object' ? '#<Object>' : typeof v + ' ' + String(v)} is not iterable (cannot read property Symbol(Symbol.iterator))`); for (const x of v) { if (typeof x !== 'string') throw new TypeError(`Iterable yielded ${typeof x === 'symbol' ? x.toString() : x} which is not a string`); add(l, x) } return l };
const join = (s, v) => { const l = texts(v), ends = new Int32Array(max(1, l.length)); let n = 0; l.forEach((x, i) => { ends[i] = n += x.length }); int('join', handle(s, '$l', 4, () => at('joiner', s.icu, ['conjunction', 'disjunction', 'unit'].indexOf(s.type), WIDTHS.indexOf(s.style))), u16(l.join('')), new Uint8Array(ends.buffer), l.length) };
service('ListFormat', 0, (locales, options) => {
  const list = canonicalList(locales), who = 'Intl.ListFormat', o = strict(options), s = { __proto__: null }; option(o, 'localeMatcher', 'string', MATCHERS, 'best fit', who); const r = resolve('ListFormat', list, [], {}); s.locale = r.locale; s.icu = r.tag; s.type = option(o, 'type', 'string', ['conjunction', 'disjunction', 'unit'], 'conjunction', who); s.style = option(o, 'style', 'string', WIDTHS, 'long', who); return s;
}, {
  resolvedOptions() { const s = brand(this, 'ListFormat', 'Intl.ListFormat.prototype.resolvedOptions'); return { locale: s.locale, type: s.type, style: s.style } },
  format(list) { const s = brand(this, 'ListFormat', 'Intl.ListFormat.prototype.format'); join(s, list); return text() },
  formatToParts(list) { const s = brand(this, 'ListFormat', 'Intl.ListFormat.prototype.formatToParts'); join(s, list); const t = text(), sp = numbers(), out = []; let end = 0; for (let i = 0; i < sp.length; i += 4) if (sp[i] === 3 && sp[i + 1] === 1) { if (sp[i + 2] > end) add(out, { type: 'literal', value: t.slice(end, sp[i + 2]) }); add(out, { type: 'element', value: t.slice(sp[i + 2], end = sp[i + 3]) }) } if (end < t.length) add(out, { type: 'literal', value: t.slice(end) }); return out },
});

// Names of things.
const KINDS = ['language', 'region', 'script', 'currency', 'calendar', 'dateTimeField'], FIELDS = { era: 0, year: 1, quarter: 2, month: 3, weekOfYear: 4, weekday: 6, day: 9, dayPeriod: 10, hour: 11, minute: 12, second: 13, timeZoneName: 15 };
const codeOf = (type, c) => { let ok; switch (type) { case 'language': if (!LANGUAGE.test(c)) break; return canonical(c); case 'region': ok = /^([a-z]{2}|\d{3})$/i.test(c) && c.toUpperCase(); break; case 'script': ok = /^[a-z]{4}$/i.test(c) && c[0].toUpperCase() + c.slice(1).toLowerCase(); break; case 'currency': ok = /^[a-z]{3}$/i.test(c) && c.toUpperCase(); break; case 'calendar': ok = TYPE.test(c) && c.toLowerCase(); break; default: ok = Object.hasOwn(FIELDS, c) && c } if (!ok) throw new RangeError('invalid_argument'); return ok };
service('DisplayNames', 2, (locales, options) => {
  const list = canonicalList(locales), who = 'Intl.DisplayNames'; if (options === undefined) throw new TypeError('invalid_argument'); const o = strict(options), s = { __proto__: null }; option(o, 'localeMatcher', 'string', MATCHERS, 'best fit', who); s.style = option(o, 'style', 'string', WIDTHS, 'long', who); s.type = option(o, 'type', 'string', KINDS, undefined, who); if (s.type === undefined) throw new TypeError('Required option "type" must not be undefined');
  s.fallback = option(o, 'fallback', 'string', ['code', 'none'], 'code', who); const r = resolve('DisplayNames', list, [], {}); s.locale = r.locale; s.icu = r.tag; const d = option(o, 'languageDisplay', 'string', ['dialect', 'standard'], 'dialect', who); if (s.type === 'language') s.languageDisplay = d; return s;
}, {
  resolvedOptions() { const s = brand(this, 'DisplayNames', 'Intl.DisplayNames.prototype.resolvedOptions'); return plain(rows(s, ['locale', 'style', 'type', 'fallback', 'languageDisplay'])) },
  of(code) { const s = brand(this, 'DisplayNames', 'Intl.DisplayNames.prototype.of'), c = codeOf(s.type, str(code)), k = KINDS.indexOf(s.type), ok = int('name', handle(s, '$d', 5, () => at('names', s.icu, WIDTHS.indexOf(s.style), s.languageDisplay === 'standard' ? 0 : 1)), s.icu, k, WIDTHS.indexOf(s.style), k === 5 ? String(FIELDS[c]) : c); return ok ? text() : s.fallback === 'code' ? c : undefined },
});

// Order.
const SENSITIVITY = ['base', 'accent', 'case', 'variant'];
const collator = (s) => handle(s, '$c', 6, () => at('collator', s.icu, new Uint8Array(new Int32Array(s.set).buffer), s.set.length));
const makeCollator = (locales, options) => {
  const list = canonicalList(locales), who = 'Intl.Collator', o = loose(options), s = { __proto__: null }; s.usage = option(o, 'usage', 'string', ['sort', 'search'], 'sort', who); option(o, 'localeMatcher', 'string', MATCHERS, 'best fit', who); const co = typeOption(o, 'collation', who), kn = option(o, 'numeric', 'boolean', undefined, undefined, who), kf = option(o, 'caseFirst', 'string', ['upper', 'lower', 'false'], undefined, who);
  const r = resolve('Collator', list, ['co', 'kf', 'kn'], { co: s.usage === 'search' ? null : co, kn: kn === undefined ? undefined : String(kn), kf }); s.locale = r.locale; if (s.usage === 'sort' && co !== undefined && r.all.co === co && !/-co-/.test(s.locale)) { const w = wordsOf(s.locale); w.co = co; s.locale = extended(bare(s.locale), w) } s.collation = s.usage === 'search' ? 'default' : r.all.co ?? 'default'; s.icu = extended(r.tag, { co: s.usage === 'search' ? 'search' : r.all.co });
  const sens = option(o, 'sensitivity', 'string', SENSITIVITY, undefined, who), quiet = option(o, 'ignorePunctuation', 'boolean', undefined, undefined, who), set = s.set = [4, 17];
  if (r.all.kn !== undefined) more(set, 7, r.all.kn === 'true' ? 17 : 16); if (r.all.kf !== undefined) more(set, 2, { upper: 25, lower: 24, false: 16 }[r.all.kf]); const how = sens ?? (s.usage === 'sort' ? 'variant' : undefined); if (how !== undefined) { more(set, -1, { base: 0, accent: 1, case: 0, variant: 2 }[how]); if (how === 'case') more(set, 3, 17) } if (quiet !== undefined) more(set, 1, quiet ? 20 : 21);
  return s;
};
// Plain text in English, with nothing asked for, needs no library.
const easy = (s) => s.easy ??= /^en(-US|-GB)?$/.test(s.locale) && s.set.length === 4 && s.set[0] === 4 && s.set[1] === 17 && s.set[2] === -1 && s.set[3] === 2 && s.icu === s.locale;
const compare = (s, a, b) => { a = str(a); b = str(b); if (a === b) return 0; if (easy(s)) { const r = %%compareText(a, b); if (r !== undefined) return r } return int('compare', collator(s), u16(a), a.length, u16(b), b.length) };
const Collator = service('Collator', 0, makeCollator, {
  resolvedOptions() { const s = brand(this, 'Collator', 'Intl.Collator.prototype.resolvedOptions'), h = collator(s), q = (n) => int('collation', h, n), strength = q(5); return { locale: s.locale, usage: s.usage, sensitivity: strength === 0 ? q(3) === 17 ? 'case' : 'base' : strength === 1 ? 'accent' : 'variant', ignorePunctuation: q(1) === 20, collation: s.collation, numeric: q(7) === 17, caseFirst: { 24: 'lower', 25: 'upper' }[q(2)] ?? 'false' } },
  get compare() { const s = brand(this, 'Collator', 'get Intl.Collator.prototype.compare'); return bound(s, 'bound', () => (x, y) => compare(s, x, y)) },
}, { free: true });

// Where text may be divided.
const Segments = create(Object.prototype), Walk = create(protoOf(protoOf((function*() {}).prototype))), GRAINS = ['grapheme', 'word', 'sentence'];
const cutUp = (s) => { if (s.places) return s.places; int('segments', s.icu, GRAINS.indexOf(s.granularity), u16(s.string), s.string.length); return s.places = numbers() };
const piece = (s, k) => { const p = cutUp(s), a = p[k * 2], b = p[k * 2 + 2], out = { segment: s.string.slice(a, b), index: a, input: s.string }; if (s.granularity === 'word') out.isWordLike = p[k * 2 + 3] >= 100; return out };
const hide = (o, methods) => { for (const k of Reflect.ownKeys(methods)) define(o, k, { value: methods[k], writable: true, enumerable: false, configurable: true }) };
hide(Segments, {
  containing(index) { const s = brand(this, 'Segments', '%SegmentsPrototype%.containing'), n = trunc(toNumber(index)) || 0; if (n < 0 || n >= s.string.length) return undefined; const p = cutUp(s); let lo = 0, hi = p.length / 2 - 1; while (lo < hi - 1) { const m = (lo + hi) >> 1; if (p[m * 2] <= n) lo = m; else hi = m } return piece(s, lo) },
  [Symbol.iterator]() { const s = brand(this, 'Segments', '%SegmentsPrototype%[Symbol.iterator]'), o = create(Walk); apply(wm.set, states, [o, { __proto__: null, kind: 'Walk', s, k: 0 }]); return o },
});
hide(Walk, { next() { const w = brand(this, 'Walk', '%SegmentIterator.prototype%.next'), p = w.s.string.length ? cutUp(w.s) : []; if (w.k * 2 + 2 >= p.length) return { value: undefined, done: true }; return { value: piece(w.s, w.k++), done: false } } }); define(Walk, Symbol.toStringTag, { value: 'Segmenter String Iterator', configurable: true });
service('Segmenter', 0, (locales, options) => { const list = canonicalList(locales), who = 'Intl.Segmenter', o = strict(options), s = { __proto__: null }; option(o, 'localeMatcher', 'string', MATCHERS, 'best fit', who); const r = resolve('Segmenter', list, [], {}); s.locale = r.locale; s.icu = r.tag; s.granularity = option(o, 'granularity', 'string', GRAINS, 'grapheme', who); return s }, {
  resolvedOptions() { const s = brand(this, 'Segmenter', 'Intl.Segmenter.prototype.resolvedOptions'); return { locale: s.locale, granularity: s.granularity } },
  segment(string) { const s = brand(this, 'Segmenter', 'Intl.Segmenter.prototype.segment'), o = create(Segments); apply(wm.set, states, [o, { __proto__: null, kind: 'Segments', string: str(string), icu: s.icu, granularity: s.granularity }]); return o },
});

// Locales as objects.
const parsed = (tag) => { const l = bare(tag).split('-'), out = { language: l[0] }; let i = 1; if (l[i]?.length === 4 && /^[a-z]/i.test(l[i])) out.script = l[i++]; if (l[i] && /^([a-z]{2}|\d{3})$/i.test(l[i])) out.region = l[i++]; out.rest = l.slice(i); return out };
const localeOf = (o, name) => brand(o, 'Locale', 'get Intl.Locale.prototype.' + name), listed = (s, what, key) => { const own = wordsOf(s.tag)[key]; if (own) return [own]; int('list', what, s.tag, 0); return lines() };
const Locale = service('Locale', 1, (tag, options) => {
  if (tag === undefined) throw new TypeError("First argument to Intl.Locale constructor can't be empty or missing"); if (typeof tag !== 'string' && (tag === null || typeof tag !== 'object' && typeof tag !== 'function')) throw new TypeError('Incorrect locale information provided'); const mine = get(tag); tag = mine?.kind === 'Locale' ? mine.tag : str(tag); if (tag === '') throw new RangeError("First argument to Intl.Locale constructor can't be empty or missing"); const o = loose(options); if (!valid(tag)) throw wrong();
  const who = 'Intl.Locale', part = (name, re) => { const v = option(o, name, 'string', undefined, undefined, who); if (v !== undefined && !re.test(v)) throw wrong(); return v }, lang = part('language', /^([a-z]{2,3}|[a-z]{5,8})$/i), script = part('script', /^[a-z]{4}$/i), region = part('region', /^([a-z]{2}|\d{3})$/i);
  if (lang !== undefined || script !== undefined || region !== undefined) { const p = parsed(tag), end = tag.slice(bare(tag).length); tag = [lang ?? p.language, script ?? p.script, region ?? p.region, ...p.rest].filter((x) => x !== undefined).join('-') + end } tag = canonical(tag);
  const words = create(null), word = (key, v) => { if (v !== undefined) words[key] = v }; word('ca', part('calendar', TYPE)); word('co', part('collation', TYPE)); word('hc', option(o, 'hourCycle', 'string', ['h11', 'h12', 'h23', 'h24'], undefined, who)); word('kf', option(o, 'caseFirst', 'string', ['upper', 'lower', 'false'], undefined, who)); const kn = option(o, 'numeric', 'boolean', undefined, undefined, who); word('kn', kn === undefined ? undefined : kn ? '' : 'false'); word('nu', part('numberingSystem', TYPE));
  if (Object.keys(words).length) { const [head, own] = (() => { const i = tag.indexOf('-x-'); return i < 0 ? [tag, ''] : [tag.slice(0, i), tag.slice(i)] })(), m = /-u-(.*?)(?=-[0-9a-z]-|$)/.exec(head), had = wordsOf(head), attrs = m ? m[1].split('-').slice(0, (() => { const l = m[1].split('-'), i = l.findIndex((x) => x.length === 2); return i < 0 ? l.length : i })()) : []; for (const k in words) had[k] = words[k]; let u = '-u' + attrs.map((x) => '-' + x).join(''); for (const k of Object.keys(had).sort()) u += '-' + k + (had[k] && had[k] !== 'true' ? '-' + had[k] : ''); tag = canonical((m ? head.slice(0, m.index) + head.slice(m.index + m[0].length) : head) + u + own) }
  return { __proto__: null, tag };
}, {
  toString() { return brand(this, 'Locale', 'Intl.Locale.prototype.toString').tag },
  maximize() { const s = brand(this, 'Locale', 'Intl.Locale.prototype.maximize'); return new Locale(int('likely', s.tag, 0) ? text() : s.tag) }, minimize() { const s = brand(this, 'Locale', 'Intl.Locale.prototype.minimize'); return new Locale(int('likely', s.tag, 1) ? text() : s.tag) },
  get language() { return parsed(localeOf(this, 'language').tag).language }, get script() { return parsed(localeOf(this, 'script').tag).script }, get region() { return parsed(localeOf(this, 'region').tag).region }, get baseName() { return bare(localeOf(this, 'baseName').tag) },
  get calendar() { return wordsOf(localeOf(this, 'calendar').tag).ca }, get caseFirst() { return wordsOf(localeOf(this, 'caseFirst').tag).kf }, get collation() { return wordsOf(localeOf(this, 'collation').tag).co }, get hourCycle() { return wordsOf(localeOf(this, 'hourCycle').tag).hc },
  get numeric() { const v = wordsOf(localeOf(this, 'numeric').tag).kn; return v === '' || v === 'true' }, get numberingSystem() { return wordsOf(localeOf(this, 'numberingSystem').tag).nu },
  get calendars() { return listed(localeOf(this, 'calendars'), 0, 'ca') }, get collations() { const s = localeOf(this, 'collations'), l = listed(s, 1, 'co'); return wordsOf(s.tag).co ? l : l.filter((x) => x !== 'standard' && x !== 'search').sort() },
  get hourCycles() { const s = localeOf(this, 'hourCycles'), own = wordsOf(s.tag).hc; return [own || CYCLES[int('hour_cycle', s.tag)]] }, get numberingSystems() { const s = localeOf(this, 'numberingSystems'), own = wordsOf(s.tag).nu; if (own) return [own]; int('list', 3, s.tag, 0); return [text()] },
  get textInfo() { return { direction: int('rtl', localeOf(this, 'textInfo').tag) === 1 ? 'rtl' : 'ltr' } }, get timeZones() { const r = parsed(localeOf(this, 'timeZones').tag).region; if (!r) return undefined; int('list', 4, 'en', r); return lines().sort() },
  get weekInfo() { const s = localeOf(this, 'weekInfo'); int('week', s.tag); const [first, days, ...off] = numbers(), day = (d) => d === 1 ? 7 : d - 1; return { firstDay: day(first), weekend: off.map(day).sort((a, b) => a - b), minimalDays: days } },
}, { list: false });

// Dates.
const CYCLES = ['h11', 'h12', 'h23', 'h24'], LETTER = { h11: 'K', h12: 'h', h23: 'H', h24: 'k' }, STYLES = ['full', 'long', 'medium', 'short'];
const PARTS = [
  ['weekday', { narrow: 'EEEEE', long: 'EEEE', short: 'EEE' }], ['era', { narrow: 'GGGGG', long: 'GGGG', short: 'GGG' }], ['year', { '2-digit': 'yy', numeric: 'y' }], ['month', { narrow: 'MMMMM', long: 'MMMM', short: 'MMM', '2-digit': 'MM', numeric: 'M' }], ['day', { '2-digit': 'dd', numeric: 'd' }],
  ['dayPeriod', { narrow: 'BBBBB', long: 'BBBB', short: 'B' }], ['hour', { '2-digit': 'jj', numeric: 'j' }], ['minute', { '2-digit': 'mm', numeric: 'm' }], ['second', { '2-digit': 'ss', numeric: 's' }], ['fractionalSecondDigits'], ['timeZoneName', { long: 'zzzz', short: 'z', longOffset: 'OOOO', shortOffset: 'O', longGeneric: 'vvvv', shortGeneric: 'v' }],
];
const READ = { long: ['narrow', 'short', 'long'], digit: ['2-digit', 'numeric'] }, VALUES = { weekday: READ.long, era: READ.long, dayPeriod: READ.long, year: READ.digit, day: READ.digit, hour: READ.digit, minute: READ.digit, second: READ.digit, month: ['2-digit', 'numeric', 'narrow', 'short', 'long'], timeZoneName: ['short', 'long', 'shortOffset', 'longOffset', 'shortGeneric', 'longGeneric'] };
const outside = (p, f) => p.replace(/'[^']*'|[^']+/g, (x) => x[0] === "'" ? x : f(x)), withCycle = (p, hc) => outside(p, (x) => x.replace(/[KhHk]/g, LETTER[hc]));
let zones; const zoneList = () => { if (!zones) { zones = new Map(); int('list', 5, 'en', 0); for (const x of lines()) zones.set(x.toLowerCase(), x) } return zones };
const zoneNamed = memo((name) => { const m = /^([+-])([01]\d|2[0-3])(?::?([0-5]\d))?$/.exec(name); if (m) return m[2] === '00' && !(+m[3]) ? '+00:00' : `${m[1]}${m[2]}:${m[3] ?? '00'}`; if (!/^[\w\/+-]+$/.test(name)) return null; const known = zoneList().get(name.toLowerCase()); if (!known || known === 'Etc/Unknown') return null; if (!int('zone', known)) return null; const c = text(); return c === 'Etc/UTC' || c === 'Etc/GMT' || c === 'GMT' ? 'UTC' : c });
const zoneId = (z) => /^[+-]/.test(z) ? 'GMT' + z : z;
const systemZone = N.intlZone ??= (() => { let link; return () => { const tz = N.processEnv.TZ; if (tz !== undefined && tz !== '') { const z = zoneNamed(String(tz).replace(/^:/, '')); if (z) return z; if (tz) return 'UTC' } if (tz === '') return 'UTC'; if (link === undefined) { try { link = N.realpath?.('/etc/localtime') ?? N.require('fs').readlinkSync('/etc/localtime') } catch { link = '' } } return zoneNamed(link.replace(/^.*zoneinfo\/(posix\/|right\/)?/, '')) ?? 'UTC' } })();
const shorter = memo((key) => { const [tag, k] = key.split('\n'); return int('best_pattern', tag, u16(k), k.length) ? text() : '' });
const makeDate = (locales, options, required = 'any', defaults = 'date') => {
  const list = canonicalList(locales), who = 'Intl.DateTimeFormat', o = loose(options), s = { __proto__: null }; option(o, 'localeMatcher', 'string', MATCHERS, 'best fit', who); const ca = calendarAlias(typeOption(o, 'calendar', who)), nu = typeOption(o, 'numberingSystem', who), h12 = option(o, 'hour12', 'boolean', undefined, undefined, who); let hc = option(o, 'hourCycle', 'string', CYCLES, undefined, who); if (h12 !== undefined) hc = null;
  const r = resolve('DateTimeFormat', list, ['ca', 'hc', 'nu'], { ca, hc, nu }); s.locale = r.locale; numbering(s, r); { const own = r.words.hc; s.icu = extended(r.tag, { ca: r.all.ca, nu: r.all.nu, hc: allowed('hc', own) ? own : undefined }) } s.ca = r.all.ca; s.tag = r.tag;
  let tz = o.timeZone; if (tz === undefined) tz = systemZone(); else { tz = str(tz); const z = zoneNamed(tz); if (z === null) throw new RangeError(`Invalid time zone specified: ${tz}`); tz = z } s.timeZone = tz;
  const usual = CYCLES[int('hour_cycle', s.icu)], twelve = usual === 'h11' || usual === 'h12' ? usual : /-JP\b/.test(r.tag) ? 'h11' : 'h12', cycle = h12 === true ? twelve : h12 === false ? 'h23' : r.all.hc ?? usual;
  let k = '', any = false, dates = false, times = false; const chosen = create(null);
  for (const [name, letters] of PARTS) { const v = name === 'fractionalSecondDigits' ? numberOption(o, name, 1, 3, undefined) : option(o, name, 'string', VALUES[name], undefined, who); if (v === undefined) continue; any = true; chosen[name] = v; if (name === 'weekday' || name === 'year' || name === 'month' || name === 'day') dates = true; if (name === 'dayPeriod' || name === 'hour' || name === 'minute' || name === 'second' || name === 'fractionalSecondDigits') times = true }
  option(o, 'formatMatcher', 'string', ['basic', 'best fit'], 'best fit', who); s.dateStyle = option(o, 'dateStyle', 'string', STYLES, undefined, who); s.timeStyle = option(o, 'timeStyle', 'string', STYLES, undefined, who); let pattern;
  if (s.dateStyle !== undefined || s.timeStyle !== undefined) {
    if (any) throw new TypeError(`Invalid option : ${PARTS.find(([n]) => n in chosen)[0] === undefined ? '' : 'option'}`); if (required === 'date' && s.timeStyle !== undefined) throw new TypeError('Invalid option : timeStyle'); if (required === 'time' && s.dateStyle !== undefined) throw new TypeError('Invalid option : dateStyle');
    int('style_pattern', s.icu, STYLES.indexOf(s.dateStyle), STYLES.indexOf(s.timeStyle)); pattern = text();
    if (s.timeStyle !== undefined) { const m = /[KhHk]/.exec(pattern.replace(/'[^']*'/g, '')); if (m && m[0] !== LETTER[cycle]) { int('skeleton', u16(pattern), pattern.length); const sk = text().replace(/[abB]/g, '').replace(/[hHKk]/g, LETTER[cycle]); pattern = withCycle(shorter(s.icu + '\n' + sk), cycle) } }
  } else {
    let need = true; if ((required === 'date' || required === 'any') && dates) need = false; if ((required === 'time' || required === 'any') && times) need = false;
    if (need) { if (defaults === 'date' || defaults === 'all') for (const n of ['year', 'month', 'day']) chosen[n] = 'numeric'; if (defaults === 'time' || defaults === 'all') for (const n of ['hour', 'minute', 'second']) chosen[n] = 'numeric' }
    for (const [name, letters] of PARTS) { const v = chosen[name]; if (v === undefined) continue; if (name === 'hour') k += LETTER[cycle].repeat(v === '2-digit' ? 2 : 1); else k += letters ? letters[v] : 'S'.repeat(v) }
    pattern = withCycle(shorter(s.icu + '\n' + k), cycle);
  }
  s.pattern = pattern; if (/[KhHk]/.test(pattern.replace(/'[^']*'/g, ''))) { s.hourCycle = cycle; if (r.words.hc === cycle && !/-hc-/.test(s.locale)) { const w = wordsOf(s.locale); w.hc = cycle; s.locale = extended(bare(s.locale), w) } } return s;
};
const dateHandle = (s) => handle(s, '$f', 7, () => at('dates', s.icu, u16(s.pattern), s.pattern.length, zoneId(s.timeZone)));
const timeOf = (v) => { const t = v === undefined ? Date.now() : toNumber(v); if (!(abs(t) <= 8.64e15)) throw new RangeError('Invalid time value'); return trunc(t) + 0 };
const formatDate = (s, t) => { int('date', dateHandle(s), one(cellA, t)) };
// A whole text gets a plain space where its parts have a narrow one.
const dateText = (s, t) => { formatDate(s, t); return text().replaceAll('\u202f', ' ') };
const DATE = { 0: 'era', 1: 'year', 2: 'month', 3: 'day', 4: 'hour', 5: 'hour', 6: 'minute', 7: 'second', 8: 'fractionalSecond', 9: 'weekday', 14: 'dayPeriod', 15: 'hour', 16: 'hour', 17: 'timeZoneName', 19: 'weekday', 20: 'year', 23: 'timeZoneName', 24: 'timeZoneName', 25: 'weekday', 26: 'month', 29: 'timeZoneName', 30: 'yearName', 31: 'timeZoneName', 32: 'timeZoneName', 33: 'timeZoneName', 34: 'relatedYear', 35: 'dayPeriod', 36: 'dayPeriod' }, datePart = ([, f]) => DATE[f] ?? 'literal';
// Gives whether the two differ in anything that is shown; when they don't there is but one to show.
const dateRange = (s, a, b) => { if (a === undefined || b === undefined) throw new TypeError('Invalid time value'); const x = timeOf(toNumber(a)), y = timeOf(toNumber(b)); if (!s.interval) { int('skeleton', u16(s.pattern), s.pattern.length); s.interval = text() } int('date_range', dateHandle(s), extended(s.tag, { ca: s.ca, nu: s.nu, hc: s.hourCycle }), u16(s.interval), s.interval.length, one(cellA, x), one(cellB, y)); const sp = numbers(); for (let i = 0; i < sp.length; i += 4) if (sp[i] >= 0x1000) return true; formatDate(s, x); return false };
// Looks for the letters anywhere in the pattern, what is between quotes included.
const FOUND = [['weekday', 'EEEEE narrow EEEE long EEE short ccccc narrow cccc long ccc short'], ['era', 'GGGGG narrow GGGG long GGG short'], ['year', 'yy 2-digit y numeric'], ['month', 'MMMMM narrow MMMM long MMM short MM 2-digit M numeric LLLLL narrow LLLL long LLL short LL 2-digit L numeric'], ['day', 'dd 2-digit d numeric'], ['dayPeriod', 'BBBBB narrow bbbbb narrow BBBB long bbbb long B short b short'], ['hour', 'HH 2-digit H numeric hh 2-digit h numeric kk 2-digit k numeric KK 2-digit K numeric'], ['minute', 'mm 2-digit m numeric'], ['second', 'ss 2-digit s numeric'], ['timeZoneName', 'zzzz long z short OOOO longOffset O shortOffset vvvv longGeneric v shortGeneric']].map(([n, l]) => [n, l.split(' ')]);
const shown = (s) => { const out = create(null); for (const [n, l] of FOUND) for (let i = 0; i < l.length; i += 2) if (s.pattern.includes(l[i])) { out[n] = l[i + 1]; break } const m = /S+/.exec(s.pattern); if (m) out.fractionalSecondDigits = min(m[0].length, 3); return out };
const calendarOf = (s) => s.ca ?? (int('list', 0, s.tag, 0), lines()[0]);
const dateOf = (o, m) => unwrap(o, 'DateTimeFormat', DateTimeFormat, m);
const DateTimeFormat = service('DateTimeFormat', 0, makeDate, {
  resolvedOptions() { const s = dateOf(this, 'UnwrapDateTimeFormat'), f = shown(s), styled = s.dateStyle !== undefined || s.timeStyle !== undefined, h = s.hourCycle; return plain([['locale', s.locale], ['calendar', calendarOf(s)], ['numberingSystem', s.numberingSystem()], ['timeZone', s.timeZone], ['hourCycle', h], ['hour12', h === undefined ? undefined : h === 'h11' || h === 'h12'], ...styled ? [] : PARTS.map(([n]) => [n, f[n]]), ['dateStyle', s.dateStyle], ['timeStyle', s.timeStyle]]) },
  formatToParts(date) { const s = brand(this, 'DateTimeFormat', 'Intl.DateTimeFormat.prototype.formatToParts'); formatDate(s, timeOf(date)); return cut(text(), numbers(), datePart) },
  get format() { const s = dateOf(this, 'get Intl.DateTimeFormat.prototype.format'); return bound(s, 'bound', () => (date) => dateText(s, timeOf(date))) },
  formatRange(startDate, endDate) { const s = brand(this, 'DateTimeFormat', 'Intl.DateTimeFormat.prototype.formatRange'); const two = dateRange(s, startDate, endDate), t = text(); return two ? t : t.replaceAll('\u202f', ' ') },
  formatRangeToParts(startDate, endDate) { const s = brand(this, 'DateTimeFormat', 'Intl.DateTimeFormat.prototype.formatRangeToParts'), two = dateRange(s, startDate, endDate), sp = numbers(); return cut(text(), sp, datePart, two ? side : () => 'shared') },
}, { free: true, legacy: true });

const units = [...UNITS].sort();
const supportedValues = { calendar: () => [...calendars('')].sort(), collation: () => { int('list', 6, 'en', 0); return lines().filter((x) => x !== 'standard' && x !== 'search').sort() }, currency: () => { int('currencies'); const l = lines(), names = at('names', 'en', 0, 1); try { return [...new Set(l)].filter((x) => int('name', names, 'en', 3, 0, x) && text() !== x).sort() } finally { at('free', 5, names) } }, numberingSystem: () => [...systems('')].sort(), timeZone: () => [...new Set([...zoneList().values()].map((x) => zoneNamed(x)).filter((x) => x && (/^(Africa|America|Antarctica|Arctic|Asia|Atlantic|Australia|Europe|Indian|Pacific)\//.test(x))))].sort(), unit: () => units.slice() };
hide(Intl, { getCanonicalLocales(locales) { return canonicalList(locales) }, supportedValuesOf(key) { key = str(key); if (!Object.hasOwn(supportedValues, key)) throw new RangeError(`Invalid key : ${key}`); return supportedValues[key]() } });

// What the prototypes of numbers, texts and dates have of it.
const usual = create(null), kept = (name, l, o, make) => { if (o !== undefined || l !== undefined && typeof l !== 'string') return make(); const key = `${name} ${l ?? ''} ${name[0] === 'd' ? N.processEnv.TZ : ''}`, had = usual[key]; if (had) return had; return usual[key] = quietly(make) };
return { Intl,
  number: (v, l, o) => { formatNumber(kept('number', l, o, () => makeNumber(l, o)), v); return text() },
  date: (t, l, o, what) => { const s = kept('d' + what, l, o, () => makeDate(l, o, what === 'both' ? 'any' : what, what === 'both' ? 'all' : what)); if (t !== t) return 'Invalid Date'; return dateText(s, t) },
  cased: (s, l, up) => { const list = canonicalList(l), tag = (list.length ? list[0] : defaultLocale()).split('-')[0]; int('cased', tag, up ? 1 : 0, u16(s), s.length); return text() },
  compare: (a, b, l, o) => { const s = kept('collator', l, o, () => makeCollator(l, o)); if (l === undefined && o === undefined && easy(s)) %%setHidden('%plainOrder', true); return compare(s, a, b) }, list: canonicalList, defaultLocale,
  zone: (t) => int('zone_name', zoneId(systemZone()), one(cellA, t)) ? text() : 'Coordinated Universal Time',
};
