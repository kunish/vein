// Long numbers in 2, 4, 8, 16 and 32 are rounded once.
// @ts-nocheck
let r = 7; const R = n => { r = r * 48271 % 2147483647; return r % n }; const o = [];
for (let i = 0; i < 4000; i++) { const [p, b] = [['0x', 16], ['0b', 2], ['0o', 8]][R(3)], n = 1 + R(b === 2 ? 80 : b === 8 ? 30 : 22); let s = ''; for (let k = 0; k < n; k++) s += (R(3) ? R(b) : k % 5 ? 0 : b - 1).toString(b); o.push(Number(p + s), parseInt(s, b), eval(p + s), parseInt('0x' + s), parseInt(s, 32), parseInt(s, 4)) }
o.push(Number('0x' + 'f'.repeat(300)), parseInt('0x' + 'f'.repeat(256)), Number('0x' + '0'.repeat(400) + '1'), eval('0' + '7'.repeat(40)), 0xffffffffffffffffn, Number('0x'), parseInt('0x'));
let sum = 0; for (const x of o) for (const c of String(x)) sum = (Math.imul(sum, 31) + c.charCodeAt(0)) | 0; console.log(o.length, sum, o.slice(-7).join())
