// Getters of the global object in more than one realm, in code that is compiled.
// @ts-nocheck
import vm from 'node:vm'
const s = new vm.Script("(() => { let r; for (let i = 0; i < 30000; i++) r = Named; return r })")
let v = 'main'; Object.defineProperty(globalThis, 'Named', { get() { return v }, configurable: true })
const c = vm.createContext({}); vm.runInContext("let q = 'inner'; Object.defineProperty(globalThis, 'Named', { get() { return q }, configurable: true })", c)
const f = s.runInThisContext(), h = s.runInContext(c); const o = []
for (let i = 0; i < 6; i++) o.push(f(), h()); v = 'later'; o.push(f(), h()); console.log(o.join())
