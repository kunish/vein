abstract class Shape { static count = 0; protected readonly name: string; constructor(name: string) { this.name = name; Shape.count++ } abstract area(): number; toString(): string { return `${this.name}(${this.area().toFixed(2)})` } }
class Circle extends Shape { #r: number; constructor(r: number) { super("circle"); this.#r = r } area() { return Math.PI * this.#r ** 2 } get radius() { return this.#r } set radius(v) { if (v < 0) throw new RangeError("negative"); this.#r = v } static is(x: unknown): x is Circle { return typeof x === "object" && x !== null && #r in x } }
class Sq extends Shape { constructor(private side: number, public tag?: string) { super("sq") } area() { return this.side ** 2 } }
const shapes: Shape[] = [new Circle(1), new Sq(2, "t")]
console.log(shapes.map(String), Shape.count, shapes)
const c = new Circle(3); c.radius = 5; console.log(c.radius, Circle.is(c), Circle.is({}))
try { c.radius = -1 } catch (e) { console.log((e as Error).name, (e as Error).message) }
class A { x = 1; ["y" + 1] = 2; static { console.log("static block", this.name) } static #p = 7; static get p() { return A.#p } #m() { return this.x } m() { return this.#m() } static async *g() { yield 1 } }
class B extends A { x = 10; constructor() { super(); console.log("in B", this.x, new.target.name) } m() { return super.m() + 1 } }
console.log(new B(), new B().m(), A.p, Object.getOwnPropertyNames(A.prototype), A.name, A.length)
class Stack<T> extends Array<T> { top() { return this[this.length - 1] } }
const s = new Stack<number>(); s.push(1, 2, 3); console.log(s, s.top(), s.length, s.map((x) => x * 2) instanceof Stack, s instanceof Array)
class E1 extends Error { constructor(m: string, public code: number) { super(m); this.name = "E1" } }
try { throw new E1("bad", 42) } catch (e: any) { console.log(e instanceof E1, e instanceof Error, e.code, String(e)) }
const Mix = <T extends new (...a: any[]) => object>(Base: T) => class extends Base { mixed = true }
console.log(new (Mix(class Foo { a = 1 }))())
interface P { x: number } type Q = P & { y?: string }; const q: Q = { x: 1 }; console.log(q satisfies P)
enum Color { Red, Green = 5, Blue } enum S2 { A = "a", B = "b" } const enum K { X = 1 << 3, Y = X | 1 }
console.log(Color, Color[5], Color.Blue, S2, K.Y)
namespace N { export const v = 1; export function f() { return v + 1 } export namespace M { export const w = 9 } }
console.log(N.f(), N.M.w, N)
const o = { get a() { return 1 }, set a(v) {}, b() {}, async c() {}, *d() {}, [Symbol("k")]: 1, "quoted-key": 2, 3: 4 }; console.log(o)
console.log(class {}, class X extends A {}, function () {}, () => {}, async () => {}, function* g() {}, Math.max, Symbol("s"))
