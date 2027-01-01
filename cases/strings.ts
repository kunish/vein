export {}
const s = "The quick brown fox"; console.log(s.split(" "), s.replace(/(\w+) (\w+)/, "$2 $1"), s.match(/o/g), s.search(/quick/), s.slice(-3), s.at(-1), s.padStart(22, "*"), s.toUpperCase())
console.log([..."a1b22c333".matchAll(/([a-z])(\d+)/g)].map((m) => [m[1], m[2], m.index]), "2024-01-15".match(/(?<y>\d{4})-(?<m>\d\d)/)!.groups)
console.log("a-b-c".replaceAll("-", (m, i) => `[${i}]`), "x".repeat(3), " trim ".trim() + "|", "abc".includes("b"), "abcabc".lastIndexOf("b"), "abc".charCodeAt(1), "a,b,,c".split(","), "abc".split(""))
console.log("aBc".replace(/b/i, (x) => x + x), /(\d+)(?=px)/.exec("12px"), /^(?!foo)\w+$/.test("bar"), "aaa".replace(/a*?/g, "-"), "abab".replace(/(?<=a)b/g, "X"), /(a)|(b)/.exec("b"))
console.log("ß".toUpperCase(), "İ".toLowerCase().length, "é".normalize("NFD").length, "z".localeCompare("a"), ["b", "a", "C", "ä"].sort((a, b) => a.localeCompare(b)), "\u{1F600}".codePointAt(0), String.fromCodePoint(128512))
console.log(encodeURIComponent("a b&c/é😀"), decodeURIComponent("%E2%82%AC"), escape("ü"), encodeURI("http://x/a b?q=é"))
console.log((255).toString(16), (0.1).toString(3).slice(0, 12), (1e21).toString(), (123.456).toFixed(1), (0.000001234).toString(), (1234.5678).toExponential(2), (1234.5678).toPrecision(6), 1e-7, 0.1 + 0.2, 5e-324, 1.7976931348623157e308, -0, [-0], 100, 1e100)
console.log(parseInt("12abc"), parseInt("0x1f"), parseFloat("3.14xyz"), Number(""), Number("0b101"), Number("1_000"), +"  42 ", Number(null), Number(undefined), parseInt("z", 36), 0b11, 0o17, 1_000_000)
console.log(12345678901234567890n * 98765432109876543210n, 2n ** 100n, -7n / 2n, -7n % 2n, BigInt("0xff"), BigInt.asIntN(8, 255n), 5n > 4, 1n + BigInt(2), (123n).toString(2), typeof 1n)
console.log((1234567.891).toLocaleString(), (0.256).toLocaleString("en-US", { style: "percent" }), new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(1234.5))
console.log("%s is %d years and %i, %f, %j %o %O %%", "Bob", 42.5, 42.5, "1.5", { a: 1 }, [1], { b: { c: {} } }, "extra")
console.log(JSON.stringify({ a: [1, "x", null, undefined, () => 1], b: undefined, c: new Date(0), d: NaN, e: { toJSON() { return "j" } } }), JSON.stringify([1, { a: 2 }], null, 2), JSON.stringify("\u2028\ud800\n"), JSON.parse('{"a":[1,2,{"b":null}]}', (k, v) => typeof v === "number" ? v + 1 : v))
try { JSON.parse('{"a":1,}') } catch (e: any) { console.log(e.name, e.message) } try { const c: any = {}; c.c = c; JSON.stringify(c) } catch (e: any) { console.log(e.message) }
console.log(String.raw`\n${1}`, `multi
line`, "\x41\u0042\u{43}", 'it\'s', "a\
b")
console.log("abc" < "abd", "a" + 1 + 2, 1 + 2 + "a", [] + {} as any, [1, 2] + "", null + 1 as any, true + true as any, "3" - 1 as any, [2] * [3] as any)
console.log("𝒳y".split(/(?:)/u), "aXbX".split("X"), "test".split("t"), "a1b2".split(/\d/), "a1b2".split(/(\d)/), "abc".split("", 2), "".split(""), "".split(","))
console.log(/\p{Lu}/u.test("É"), /[\p{L}--[a-z]]/v.test("a"), /^\S+@\S+\.\w+$/.test("a@b.co"), /a.c/s.test("a\nc"), /\bfoo\b/.test("a foo b"))

// Words, not single letters: walking a string that has characters outside Latin-1 or ASCII.
for (const w of ['münchen', 'STRAßE', 'ΟΔΥΣΣΕΥΣ ΣΑΣ', 'İstanbul', 'Привет Мир', 'a😀b😀C', '𝔘𝔫𝔦', 'ΑΣ.Β', 'Ἀθῆναι', 'ﬁn', 'Dž']) console.log(w.toLowerCase(), w.toUpperCase(), w.length, [...w].length, w.normalize('NFKD').length)
for (const u of ['http://[::1]/', 'http://[::ffff:192.168.0.1]', 'http://[2001:db8::1:0:0:1]:80/x', 'http://[:::1]', 'http://[1::2::3]', 'http://[12345::]', 'http://[1:2:3:4:5:6:7:8]', 'http://1.2.3.256', 'http://münchen.de/ü', 'http://0x7f.1/'])
  try { console.log(new URL(u).href) } catch (e: any) { console.log(e.code) }
