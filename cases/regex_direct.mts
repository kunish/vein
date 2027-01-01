// What match, search, replace and split of ordinary expressions skip has to be noticed as soon as somebody changes it.
const log = (...a: any[]) => console.log(JSON.stringify(a)), P: any = RegExp.prototype
const go = (r: any, s = 'a1,b22,$') => [s.match(r), s.search(r), s.replace(r, 'x'), s.replace(r, '[$&]'), s.replace(r, (m: string) => m + '!'), s.split(r), s.split(r, 1), s.split(r, 0), r.global ? s.replaceAll(r, '_') : 0, r.lastIndex]
const warm = () => { for (let i = 0; i < 300; i++) { go(/\d+/); go(/\d+/g) } }; warm(); log(go(/\d+/), go(/\d+/g), go(/(\d)(\d)?/), go(/,/y), go(/(?<n>\d)/g), go(/é/u, 'né\u{1f600}é'), go(/\$/g))
for (const k of [Symbol.match, Symbol.search, Symbol.replace, Symbol.split]) { const was = P[k]; P[k] = function (...a: any[]) { return 'mine' }; log(String(k), go(/\d+/), go(/\d+/g)); P[k] = was; log(go(/\d+/)); warm() }
const r: any = /\d/; r[Symbol.match] = () => 'own'; log(go(r)); warm(); const q: any = /\d/g; q.exec = () => null; log(go(q)); const d: any = /\d/; Object.defineProperty(d, 'flags', { value: '' }); log(go(d))
const exec = P.exec; let n = 0; P.exec = function (s: string) { n++; return exec.call(this, s) }; log(go(/\d+/), go(/\d+/g), n); P.exec = exec; warm(); log(go(/\d+/), n)
const fl = Object.getOwnPropertyDescriptor(P, 'flags')!; Object.defineProperty(P, 'flags', { get(this: any) { return (fl.get as any).call(this) }, configurable: true }); log(go(/\d+/g).slice(0, 3)); Object.defineProperty(P, 'flags', fl); warm(); log(go(/\d+/g))
const c = P.constructor; P.constructor = class extends RegExp { }; log(go(/,/)[5]); P.constructor = c; log(go(/,/)[5])
for (const s of [new String('a1'), 12, { toString: () => 'b2' }] as any[]) log(String.prototype.match.call(s, /\d/), String.prototype.split.call(s, /\d/), String.prototype.replace.call(s, /\d/, 7 as any), String.prototype.search.call(s, /\d/))
for (const s of [null, undefined] as any[]) for (const f of ['match', 'search', 'replace', 'split', 'replaceAll'] as const) try { (String.prototype as any)[f].call(s, /x/g, 'y'); log('no') } catch (e: any) { log(e.message) }
const last = /\d/g; last.lastIndex = 3; log(last.lastIndex, 'a1b2'.search(last), last.lastIndex, 'a1b2'.split(last), last.lastIndex, 'a1b2'.match(last), last.lastIndex); last.lastIndex = 2; log('zz'.match(last), last.lastIndex)
const fixed = Object.freeze(/\d/g); for (const f of ['match', 'search', 'split', 'replace'] as const) try { log(f, ('a1b2' as any)[f](fixed, 'x')) } catch (e: any) { log(f, e.constructor.name) }
try { 'a'.replaceAll(/a/, 'b'); log('no') } catch (e: any) { log(e.message) } log('a-b'.split('-'), 'a-b'.replace('-', '$&$&'), 'a'.match('b'), 'a.b'.search('.'), 'x'.split(/x/, -1), 'axbxc'.split(/x/, 2 ** 32 + 1), 'axb'.split(/x/, '1' as any), 'axb'.split(/x/, 2 ** 32))
