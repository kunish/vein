// Names of the global object in loops, while what they stand for changes.
const M0 = Math; globalThis.gx = 1; globalThis.gf = 0.5
const f = n => { let t = 0; for (let i = 0; i < n; i++) t += Math.sqrt(i) * gx + Math.floor(i / 3) + gf; return t }
const g = n => { let t = 0; for (let i = 0; i < n; i++) t += typeof gx === 'number' ? gx : gx.length; return t }
const out = []
for (let r = 0; r < 60; r++) { if (r === 30) gx = 2.5; if (r === 40) globalThis['new' + r] = r; if (r === 45) gx = 'abc'; if (r === 50) Math.sqrt = x => x; if (r === 55) globalThis.Math = { sqrt: () => 1, floor: () => 2 }; out.push(f(300) + '/' + g(300)) }
globalThis.Math = M0; delete globalThis.gf; for (let r = 0; r < 3; r++) try { out.push(f(300)) } catch (e) { out.push(e.message) }
globalThis.gf = 7; out.push(f(300)); console.log(out.join('\n'))
