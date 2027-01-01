// Numbers in DataViews and Buffers, hot, and with odd arguments and buffers that shrink now and then.
// @ts-nocheck
let r_ = 7; const R = n => { r_ = r_ * 48271 % 2147483647; return r_ % n }
let h = 0, lines = 0; const say = x => { const t = String(x); for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; if (lines++ % 20000 === 0) console.log(lines, h, t.slice(0, 90)) }
const sh = v => typeof v === 'number' ? Object.is(v, -0) ? '-0' : '' + v : typeof v === 'bigint' ? v + 'n' : String(v)
const T = ['Int8', 'Uint8', 'Int16', 'Uint16', 'Int32', 'Uint32', 'Float32', 'Float64', 'BigInt64', 'BigUint64']
const vals = [0, -0, 1, -1, 127, 128, 255, 256, -128, -129, 32767, 32768, 65535, 65536, -32768, 2147483647, 2147483648, 4294967295, 4294967296, -2147483648, -2147483649, 1.5, -0.5, 254.9, 255.5, 65535.5, NaN, Infinity, -Infinity, 1e20, '12', 'x', null, undefined, true, { valueOf() { return 9 } }, 3n, 0.1, 5e-324, 1e-40, 3.5e38]
const offs = [0, 1, 2, 3, 4, 5, 6, 7, 8, 15, 16, 24, 28, 30, 31, 32, 33, -1, 1.5, NaN, undefined, null, '2', true, -0, 1e10, Infinity]
const lits = [true, false, undefined, null, 0, 1, '', 'a', {}]
const views = [new DataView(new ArrayBuffer(32)), new DataView(new ArrayBuffer(64), 8, 24), new DataView(new ArrayBuffer(40), 4), new DataView(new SharedArrayBuffer(32))]
const res = new ArrayBuffer(32, { maxByteLength: 64 }); views.push(new DataView(res), new DataView(res, 8), new DataView(res, 8, 16))
const mk = (t, get) => new Function('d', 'i', 'v', 'l', get ? `return d.get${t}(i, l)` : `return d.set${t}(i, v, l)`)
const gets = T.map(t => mk(t, true)), sets = T.map(t => mk(t, false)), g2 = T.map(t => new Function('d', 'i', `return d.get${t}(i)`)), g3 = T.map(t => new Function('d', 'i', `return d.get${t}(i, true)`))
const go = f => { try { return sh(f()) } catch (e) { return e.name + ':' + (e.code ?? '') + e.message.replace('prototype.set', 'prototype.get') } }
for (let k = 0; k < 24000; k++) {
  const t = R(10), odd = k > 8000 && R(6) === 0, d = views[odd ? R(7) : k % 3], i = odd ? offs[R(offs.length)] : R(17), l = odd ? lits[R(9)] : R(2) === 0, big = t > 7
  let v = odd ? vals[R(vals.length)] : R(3) ? R(1e9) - 5e8 : R(1000) / 8; if (big && !(odd && R(4) === 0)) v = BigInt(R(1e9)) * 12345678901n - 5n
  say(go(() => sets[t](d, i, v, l))); say(go(() => gets[t](d, i, 0, l))); say(go(() => g2[t](d, i))); say(go(() => g3[t](d, i)))
  if (k === 14000) res.resize(20); if (k === 16000) res.resize(4); if (k === 18000) res.resize(64); if (k === 20000) structuredClone(views[0].buffer, { transfer: [views[0].buffer] })
}
for (const v of views) try { say(Buffer.from(v.buffer).toString('hex')) } catch (e) { say(e.name) }
const N = ['UInt16LE', 'UInt16BE', 'Int16LE', 'Int16BE', 'UInt32LE', 'UInt32BE', 'Int32LE', 'Int32BE', 'FloatLE', 'FloatBE', 'DoubleLE', 'DoubleBE', 'Uint16LE', 'Uint32BE']
const bufs = [Buffer.alloc(32), Buffer.alloc(64).subarray(5, 37), Buffer.from(new ArrayBuffer(40), 4, 30), Buffer.alloc(3), Buffer.alloc(0)]
const rd = N.map(t => new Function('b', 'i', `return b.read${t}(i)`)), rd0 = N.map(t => new Function('b', `return b.read${t}()`)), wr = N.map(t => new Function('b', 'v', 'i', `return b.write${t}(v, i)`)), wr0 = N.map(t => new Function('b', 'v', `return b.write${t}(v)`))
for (let k = 0; k < 24000; k++) {
  const t = R(N.length), odd = k > 8000 && R(6) === 0, b = bufs[odd ? R(5) : k % 3], i = odd ? offs[R(offs.length)] : R(22), v = odd ? vals[R(vals.length)] : R(3) ? R(65536) : R(1000) / 8
  say(go(() => wr[t](b, v, i))); say(go(() => rd[t](b, i))); if (k % 7 === 0) { say(go(() => wr0[t](b, v))); say(go(() => rd0[t](b))) }
}
for (const b of bufs) say(b.toString('hex'))
say(go(() => Buffer.prototype.readUInt32LE.call(new Uint8Array([1, 2, 3, 4, 5]), 1))); say(go(() => Buffer.prototype.readUInt16LE.call([1, 2, 3], 1))); say(go(() => DataView.prototype.getInt8.call({}, 1)))
for (const n of N) { const f = Buffer.prototype['read' + n], g = Buffer.prototype['write' + n]; say([f.name, f.length, g.name, g.length]) } say(Buffer.prototype.readUint32BE === Buffer.prototype.readUInt32BE)
for (const t of T) { const d = Object.getOwnPropertyDescriptor(DataView.prototype, 'set' + t), g = DataView.prototype['get' + t]; say([d.value.name, d.value.length, d.enumerable, d.writable, g.length, g.name]) }
console.log(lines, h)
