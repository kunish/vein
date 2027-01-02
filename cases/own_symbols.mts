// hasOwn with symbols, texts and numbers in turn, of objects that change their looks in between.
const has = Function.prototype.call.bind(Object.prototype.hasOwnProperty) as (o: any, k: any) => boolean
const s1 = Symbol("one"), s2 = Symbol("two"), s3 = Symbol.for("three")
class A { [s1] = 1; x = 2 } class B extends A { [s2] = 3; get [s3]() { return 4 } }
const things: any[] = [{ [s1]: 1 }, new A(), new B(), {}, [1, 2], Object.assign([1], { [s2]: 1 }), new Map(), () => {}, Object.create({ [s1]: 1 }), Object.create(null, { [s3]: { value: 1 } }), { 0: 1, 7: 2 }, new Uint8Array(3), Object.setPrototypeOf([5, 6], Object.prototype), new Proxy({ [s1]: 1 }, {}), B.prototype, new String("ab")]
const keys: any[] = [s1, s2, s3, "x", "size", 0, 1, 7, "0", "length", Symbol.iterator, -1, 1.5, null, undefined, true]
const look = () => things.map(o => keys.map(k => +has(o, k)).join("") + keys.map(k => +Object.hasOwn(o, k)).join("")).join(" ")
const first = look(); console.log(first); for (let i = 0; i < 1500; i++) if (look() !== first) throw new Error("at " + i)
const only = (o: any) => has(o, s1); let n = 0
for (let i = 0; i < 20000; i++) { const o: any = {}; if (i % 3) o[s1] = i; n += +only(o); if (i % 3 === 1) { delete o[s1]; n += +only(o) * 1000 } } console.log(n)
things[3][s1] = 1; things[10][s2] = 1; delete things[1][s1]; (Object.prototype as any)[s2] = 1; const then = look(); console.log(then); for (let i = 0; i < 500; i++) if (look() !== then) throw new Error("then " + i)
