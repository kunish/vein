// Buffers to text and back, and searching in them, for all small lengths and some large ones.
let h = 5381; let s = 5; const R = n => (s = (s * 48271) % 2147483647) % n; const out = (x: any) => { const t = String(x) + '|'; for (let i = 0; i < t.length; i++) h = h * 33 + t.charCodeAt(i) | 0 };
for (let n = 0; n < 200; n++) { const b = Buffer.from(Array.from({ length: n }, () => R(256))); const a = Buffer.from(Array.from({ length: n }, () => 32 + R(95)));
  for (const e of ['hex', 'base64', 'base64url', 'latin1', 'ascii', 'utf8', 'ucs2']) { out(b.toString(e)); out(a.toString(e)); out(a.toString(e, R(n + 1), R(n + 1))); out(Buffer.from(a.toString(e), e).toString('latin1')); out(Buffer.from(b.toString(e), e).toString('hex')) }
  const c = Buffer.from(Array.from({ length: n }, () => 97 + R(2))); for (let i = 0; i < 20; i++) { const w = 'ab'.repeat(1 + R(3)).slice(R(2)); const at = R(n + 5) - 3; out(c.indexOf(w, at)); out(c.lastIndexOf(w, at)); out(c.includes(w, at)); out(c.subarray(R(n + 1)).indexOf(Buffer.from(w), at)); out(c.indexOf(97 + R(3), at)) } }
for (const n of [3000, 65536, 100001]) { const b = Buffer.alloc(n, 'xyz\xe9q'); for (const e of ['hex', 'base64', 'base64url', 'utf8', 'latin1']) out(b.toString(e)); out(b.indexOf('nothing')); out(b.indexOf(b.subarray(n - 9), 5)) }
out(btoa('\xff\x00abc')); console.log(h);
