// String.fromCharCode in loops where the code stays the same and is asked about first: nothing may be looked up before that.
function often(c: number, n: number) { let s = "", t = 0; for (let i = 0; i < n; i++) { if (c >= 0) { s = String.fromCharCode(c); t += s.length } else t-- } return s + t }
function other(c: number, n: number, yes: boolean) { let t = 0; for (let i = 0; i < n; i++) { if (yes) t += String.fromCharCode(c).charCodeAt(0); t++ } return t }
let all = ""
for (let r = 0; r < 400; r++) { all = often(65 + r % 26, 300); all += other(97, 300, true) + other(97, 300, false) } console.log(all)
for (const c of [-1, -2, -1000000, 127, 128, 255, 0xd800, 65536 + 66, 2147483647, -2147483648, 4294967295, 1e10, 1.5, NaN, Infinity]) console.log(c, JSON.stringify(often(c, 300)), other(c, 300, false), other(c, 300, true))
const texts = ["abc", "", "é", "z"]; let n = 0
for (let r = 0; r < 3000; r++) for (const s of texts) for (let k = 0; k < 4; k++) { const c = k < s.length ? s.charCodeAt(k) : -1; for (let j = 0; j < 3; j++) if (c !== -1) n += String.fromCharCode(c) === s[k] ? 1 : 100000; else n += 2 } console.log(n)
