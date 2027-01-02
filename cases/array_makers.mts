// The ways to make an array, with what is odd about each.
const a = Array.of(1, 2), b = Array.of(); a.push(3); console.log(a, b, Array.of.length, Array.of.call(Object, 1), Array.of(...a) !== a)
class Q extends Array {} ; console.log(Q.of(1, 2), Q.from({ length: 2 }, (_, i) => i), Array.from({ length: 3 }), Array.from({ length: 2, 0: 'a', 1: 'b' }, function (x, i) { return this.k + x + i }, { k: 'z' }))
try { Array.from({ length: 2 ** 33 }) } catch (e) { console.log(e.name, e.message) }
for (const n of [0, 1, 20, 256, 257, 1.5, -1, 2 ** 32]) { try { const x = new Array(n); console.log(n, x.length, 0 in x, x[0], x.fill(7).length, x[n - 1]) } catch (e) { console.log(n, e.message) } }
const made = []; for (let i = 0; i < 20000; i++) made[i % 50] = new Array(i % 40); console.log(made.every((x, i) => Object.keys(x).length === 0 && x.length < 40))
console.log(new Array(3), new Array('3'), Array(2).length, Reflect.construct(Array, [4], Q) instanceof Q)
