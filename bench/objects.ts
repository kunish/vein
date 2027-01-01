type Node = { left: Node | null, right: Node | null }
const make = (d: number): Node => d === 0 ? { left: null, right: null } : { left: make(d - 1), right: make(d - 1) }
const check = (n: Node): number => n.left ? 1 + check(n.left) + check(n.right!) : 1
let sum = 0
for (let i = 0; i < 40; i++) sum += check(make(14))
console.log(sum)
