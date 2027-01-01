// What a context leaves behind must not keep it: `for…in` within one, a loop over its objects, functions of its own.
import vm from 'node:vm'; import v8 from 'node:v8'
v8.setFlagsFromString('--expose-gc'); const gc = vm.runInNewContext('gc'), gone: string[] = [], ends = new FinalizationRegistry((x: string) => { gone.push(x) })
const make = (name: string, code: string, use = (_: any) => { }) => { const c = vm.createContext({}); use(vm.runInContext(code, c)); ends.register(c, name) }
make('plain', '1'); make('loop', 'let s = ""; for (const k in { a: 1, b: 2 }) s += k; s'); make('read', '({ p: 1, q: 2 })', o => { for (const k in o) k }); make('lists', '[1, 2, 3].map(x => x + 1)', l => { for (const x of l) x; [...l] })
make('tables', 'new Map([[1, 2]])', m => { for (const x of m) x; new Map(m) }); make('class', '(class { a = 1 })', C => new C())
for (let i = 0; i < 20 && gone.length < 6; i++) { gc(); await new Promise(r => setTimeout(r, 5)) }
console.log(gone.sort().join())
