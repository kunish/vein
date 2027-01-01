// What is said when something with only a getter is set.
{
class B { m() {} } class C extends B { n() {} } const c = new C
Object.defineProperty(B.prototype, 'm', { get() { return 1 }, configurable: true })
const t = f => { try { (0, f)() } catch (e) { console.log(e.message) } }
'use strict'; t(() => { 'use strict'; C.prototype.m = 1 }); t(() => { 'use strict'; c.m = 1 }); t(() => { 'use strict'; B.prototype.m = 1 }); t(() => { 'use strict'; Object.create(c).m = 1 }); t(() => { 'use strict'; Object.create(C.prototype).m = 1 })
t(() => { 'use strict'; new Map().size = 1 }); t(() => { 'use strict'; new Uint8Array(2).length = 1 }); t(() => { 'use strict'; Map.prototype.size = 1 }); t(() => { 'use strict'; ({ __proto__: { get a() { return 1 } } }).a = 2 }); t(() => { 'use strict'; /a/.flags = 2 }); t(() => { 'use strict'; Symbol().description = 2 }); t(() => { 'use strict'; (class { static get x() { return 1 } }).x = 1 }); t(() => { 'use strict'; const K = class Q { static get x() { return 1 } }; class R extends K {} R.x = 1 })
}
export {}
