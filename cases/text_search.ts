// Strings and regular expressions, each often enough to be machine code, with whatever the fast ways must leave to the slow ones.
const words = ["alpha", "beta", "Gamma-9", "", " ", "x", "\t tabs and spaces \n", "a longer text than fits into itself", "naïve", "中文字符", "😀 smile", "12:30:59", "key=value; other=thing", "aaaaaaaaab", "foo.bar@example.com", "0123456789abcdef0123456"]
let h = 0, count = 0
const eat = (x: unknown) => { const s = typeof x === "string" ? x : JSON.stringify(x) ?? "undefined"; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) >>> 0; count++ }
const show = (name: string) => { console.log(name, count, h); h = 0; count = 0 }

for (let i = 0; i < 6000; i++) {
  const s = words[i % 16], t = words[(i * 7 + 3) % 16], a = i % 29 - 6, b = (i >> 3) % 31 - 5
  eat(s.slice(a, b)); eat(s.slice(a)); eat(s.substring(a, b)); eat(s.substring(b)); eat(s.trim()); eat(s.trimStart()); eat(s.trimEnd())
  eat(s.toUpperCase()); eat(s.toLowerCase()); eat(s.indexOf(t)); eat(s.includes("a")); eat(s.padStart(b, "-=")); eat(s.padEnd(a))
}
// Words that come from the engine, which are not kept the way others are.
const own = [typeof 1, typeof own0, typeof "", typeof null, String(true), String(undefined), new TypeError().name, Array.name, [].map.name, Object.keys({ constructor: 1 })[0], Symbol.iterator.description!, RegExp("a", "gi").flags, JSON.stringify(null), `${{}}`, Object.prototype.toString.call([])]
function own0() {}
for (let i = 0; i < 9000; i++) {
  const s = own[i % 15], t = own[(i * 4 + 1) % 15], a = i % 13 - 4, b = i % 17
  eat(s.toUpperCase()); eat(s.toLowerCase()); eat(s.slice(a, b)); eat(s.substring(a, b)); eat(s.trim()); eat(s.indexOf(t[1])); eat(t.includes(s)); eat(s < t); eat(s + t); eat(`${s} ${i}`); eat(s.replace("e", "E")); eat(/([a-z]+)[a-z]/i.exec(s)?.[1]); eat(s.padEnd(b)); eat(s.toUpperCase().toLowerCase() === s)
}
show("parts")

const before = (a: any, b: any) => { let r = ""; if (a < b) r += "<"; if (a <= b) r += "≤"; if (a > b) r += ">"; if (a >= b) r += "≥"; return r + (a < b) + (a >= b) }
for (let i = 0; i < 6000; i++) { eat(before(words[i % 16], words[(i * 5 + 1) % 16])); eat(before(words[i % 16], words[i % 16].slice(0))); if (i % 50 === 0) { eat(before(i, i + 1)); eat(before(NaN, 1)); eat(before("7", 8)); eat(before(undefined, "x")) } }
eat([...words, ...words.map((w) => w + "!")].sort())
show("order")

for (let i = 0; i < 6000; i++) {
  const n = i % 5 === 0 ? -i * 1000 : i % 7 === 0 ? i / 8 : i % 11 === 0 ? i * 1e15 : i * 37
  eat(`${n}`); eat(`<${words[i % 16]}|${n}|${i % 10}>`); eat("n" + n); eat(n + "n"); eat(n + words[i % 16]); eat(`${i % 3 ? i : null}${i % 4 === 0}`)
}
eat(`${-0}${1e21}${2 ** 53}${999999999999999}${1000000000000000}${-999999999999999}`)
show("numbers")

for (let i = 0; i < 3000; i++) { const s = words[i % 16]; eat(s.replace("a", "[$&]")); eat(s.replace("e", "3")); eat(s.replaceAll("a", "")); eat(s.replaceAll("", "_")); eat(s.replace("", ">")); eat(s.replace("t", (m, at) => m + at)); eat(s.replaceAll("=", " is ")) }
show("replace")

const many: RegExp[] = [/^(\w+)@(\w+)\.com$/, /(a+)+b/, /\bs\w*/g, /(\d+):(\d+)(?::(\d+))?/, /[^\x00-\x7f]+/g, /(?<k>\w+)=(?<v>\w+)/g, /^\s+|\s+$/g, /(.)\1/, /(?=.*a)(?!.*z).{3,}/, /(?<=b)a|a(?=l)/gi, /a{2,4}?/g, /x*?$/m, /\p{L}+/gu, /./su, /[\u4e00-\u9fff]/, /()|/g, /(?:a|ab)(?:c|bcd)(d*)/, /[-+\w.]+@/y, /ALPHA|gamma/i, /ı|ſ/iu]
for (let i = 0; i < 12000; i++) {
  const r = many[i % 20], s = words[(i * 3 + (i >> 5)) % 16]
  r.lastIndex = i % 9 === 0 ? 2 : 0
  const m = r.exec(s); eat(m && [m.index, ...m, m.groups]); eat(r.lastIndex); r.lastIndex = 0
  eat(r.test(s)); r.lastIndex = 0; eat(s.match(r)); r.lastIndex = 0; eat(s.replace(r, "($&)")); eat(s.replace(r, "")); eat(s.split(r, 5)); eat(s.search(r))
}
show("patterns")

// Many ways to go back, more than one kind of end, and a loop that matches nothing.
const deep = "a".repeat(20000); console.log(/^(?:a|b)*$/.test(deep), /^(a|ab)*c/.test(deep.slice(0, 500)), /(?:)*x/.exec("abx")!.index, /(z)((a+)?(b+)?(c))*/.exec("zaacbbbcac"))
const big = /^(?:(a)|b|c)*$/; for (let i = 0; i < 40; i++) eat(big.test("abc".repeat(20000)))
eat(RegExp.$1); show("deep")
class Mine extends RegExp { exec(s: string) { const m = super.exec(s); if (m) m[0] = "mine"; return m } }
for (let i = 0; i < 100; i++) { eat("one two".replace(new Mine("o", "g"), "0").length); eat(new Mine("t").test("two")) }
const found = /b(c)?/.exec("abd")!; found.push("more"); (found as any).extra = 1; eat([found.length, found.index, found.input, Object.keys(found), 1 in found]); show("own")
