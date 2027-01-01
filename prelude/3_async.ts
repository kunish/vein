// Promises. The machine keeps their state and runs reactions; this is the interface over it.
%%resolvers = (q: any) => { let done = false; return [(v: any) => { if (!done) { done = true; %%promiseResolve(q, v) } else %%hiddenHook("settledAgain")?.(3, q, v) }, (e: any) => { if (!done) { done = true; %%promiseReject(q, e) } else %%hiddenHook("settledAgain")?.(2, q, e) }] }
// The same for a promise that only ever has one pair: it knows itself whether they were used.
const yesOf = (q: any) => (v: any) => { %%promiseResolve(q, v, true) }, noOf = (q: any) => (e: any) => { %%promiseReject(q, e, true) }
const isPromise = (v: any) => %%isPromise(v)
function Promise(this: any, run) {
  if (new.target === U) throw new TypeError("Promise constructor cannot be invoked without 'new'")
  if (typeof run !== "function") throw new TypeError(`Promise resolver ${%%short(run)} is not a function`)
  const q = %%promiseInit(this)
  try { run((v: any) => { %%promiseResolve(q, v, true) }, (e: any) => { %%promiseReject(q, e, true) }) } catch (e) { %%promiseReject(q, e, true) }
  return q
}
hidden(global, "Promise", Promise)
{ const proto = %%protoOf(20); Object.defineProperty(Promise, "prototype", { value: proto, writable: false }); hidden(proto, "constructor", Promise) }
Object.defineProperty(Promise, Symbol.species, { get: getOf(Array, Symbol.species), enumerable: false, configurable: true })
// What a subclass's constructor gives: its promise and the functions that settle it.
const capability = (C: any) => {
  if (C === Promise) { const q = %%promiseInit(); return [q, yesOf(q), noOf(q)] }
  if (!%%isCtor(C)) throw new TypeError(`${%%short(C)} is not a constructor`)
  let yes: any, no: any
  const p = new C((a, b) => { if (yes !== U || no !== U) throw new TypeError("Promise executor has already been invoked with non-undefined arguments"); yes = a; no = b })
  callable(yes); callable(no)
  return [p, yes, no]
}
%%def(Promise.prototype, {
  then(yes, no) {
    const quick = %%promiseThen(this, yes, no, null); if (quick !== null) return quick
    if (!isPromise(this)) throw new TypeError(`Method Promise.prototype.then called on incompatible receiver ${%%short(this)}`)
    const C = speciesOf(this, Promise)
    if (C === Promise) return %%promiseThen(this, yes, no)
    const cap = capability(C)
    %%promiseThen(this, typeof yes === "function" ? yes : (v: any) => v, typeof no === "function" ? no : (e: any) => { throw e }, cap)
    return cap[0]
  },
  catch(no) { return this.then(U, no) },
  finally(f) {
    if (!isObject(this)) throw new TypeError("Promise.prototype.finally called on a non-object")
    const C = speciesOf(this, Promise)
    if (typeof f !== "function") return this.then(f, f)
    if (C === Promise) { const quick = %%promiseLast(this, f); if (quick !== null) return quick }
    return this.then((v: any) => { const r = f(); return C.resolve(r).then(() => v) }, (e: any) => { const r = f(); return C.resolve(r).then(() => { throw e }) })
  },
})
%%afterwards = (r: any, v: any, bad: boolean) => Promise.resolve(r).then(bad ? () => { throw v } : () => v)
%%resolver(%%resolvers()[0]); %%resolver(yesOf(U), Promise); new Promise((yes: any) => { %%resolver(yes) })
// `how` says what the machine is to do with promises nobody changed, see `Vm.joined`; the others go through functions.
let plainResolve: any
const allBroken = (l: any[]) => new AggregateError(l, "All promises were rejected")
const gather = (C: any, items: any, st: any, each: (p: any, i: number, cap: any) => void, end: (cap: any, n: number) => void) => {
  const cap = capability(C)
  try {
    const resolve = callable(C.resolve), quick = C === Promise && resolve === plainResolve; st[3] = cap[0]; let i = 0
    for (const v of items) {
      if (st[4] !== 2) { st[2][i] = U; st[1]++ }
      if (!quick || !%%promiseJoin(v, i, st)) each(resolve.call(C, v), i, cap)
      i++
    }
    end(cap, i)
  } catch (e) { cap[2](e) }
  return cap[0]
}
const collect = (name: string, C: any, items: any, one: (put: (v: any) => void, cap: any) => [any, any], finish: (cap: any, out: any[]) => void, how: number) => {
  const out: any[] = [], st: any[] = [name, 1, out, U, how, allBroken]
  return gather(C, items, st, (p, i, cap) => {
    let called = false
    const [yes, no] = one((v) => { if (called) return; called = true; out[i] = v; if (--st[1] === 0) finish(cap, out) }, cap); if (typeof yes === "function") %%oneOf(yes, name, i, cap[0])
    p.then(yes, no)
  }, (cap) => { if (--st[1] === 0) finish(cap, out) })
}
%%def(Promise, {
  resolve(v) { if (this === Promise) { const quick = %%promiseOf(v); if (quick !== null) return quick } if (!isObject(this)) throw new TypeError("PromiseResolve called on non-object"); if (isPromise(v) && v.constructor === this) return v; const c = capability(this); c[1](v); return c[0] },
  reject(e) { if (this === Promise) { const q = %%promiseInit(); %%promiseReject(q, e, true); return q } const c = capability(this); c[2](e); return c[0] },
  all(items) { return collect("Promise.all", this, items, (put, cap) => [put, cap[2]], (cap, out) => cap[1](out), 0) },
  allSettled(items) { return collect("Promise.allSettled", this, items, (put) => [(value: any) => put({ status: "fulfilled", value }), (reason: any) => put({ status: "rejected", reason })], (cap, out) => cap[1](out), 1) },
  any(items) { return collect("Promise.any", this, items, (put, cap) => [cap[1], put], (cap, out) => cap[2](allBroken(out)), 3) },
  race(items) { return gather(this, items, ["", 0, [], U, 2], (p, _, cap) => p.then(cap[1], cap[2]), () => {}) },
  withResolvers() { const [promise, resolve, reject] = capability(this); return { promise, resolve, reject } },
  try(f, ...args) { const c = capability(this); try { c[1](f(...args)) } catch (e) { c[2](e) } return c[0] },
})

plainResolve = Promise.resolve

%%asyncFromSync = (it: any, next: any) => {
  const settle = (r: any, close: boolean) => { if (!isObject(r)) throw new TypeError(`Iterator result ${%%short(r)} is not an object`); const done = !!r.done; return Promise.resolve(r.value).then((value) => ({ value, done }), (e) => { if (!done && close) try { it.return?.() } catch {} throw e }) }
  return {
    __proto__: AsyncIteratorPrototype,
    next(v: any) { try { return settle(next.call(it, v), true) } catch (e) { return Promise.reject(e) } },
    return(v: any) { try { const f = it.return; return f == null ? Promise.resolve({ value: v, done: true }) : settle(f.call(it, v), false) } catch (e) { return Promise.reject(e) } },
    throw(e: any) { try { const f = it.throw; if (f == null) { it.return?.(); throw new TypeError("The iterator does not provide a 'throw' method.") } return settle(f.call(it, e), true) } catch (e) { return Promise.reject(e) } },
  }
}
%%def(AsyncIteratorPrototype, { async [Symbol.asyncDispose]() { await this.return?.() } })
%%def(IteratorPrototype, { [Symbol.dispose]() { this.return?.() } })

// Disposable stacks.
const stackOf = (wait: boolean) => {
  const D = wait ? Symbol.asyncDispose : Symbol.dispose
  const C: any = class {
    #list: any[] = []; #over = false
    get disposed() { return this.#over }
    #open() { if (this.#over) throw new ReferenceError("Cannot add values to a disposed stack!") }
    use(v: any) { this.#open(); if (v != null) { const f = v[D] ?? v[Symbol.dispose]; if (typeof f !== "function") throw new TypeError(`Symbol(${wait ? "Symbol.asyncDispose" : "Symbol.dispose"}) is not a function`); this.#list.push(() => f.call(v)) } return v }
    adopt(v: any, f: any) { this.#open(); callable(f); this.#list.push(() => f(v)); return v }
    defer(f: any) { this.#open(); callable(f); this.#list.push(() => f()) }
    move() { this.#open(); const n = new C(); n.#list = this.#list; this.#list = []; this.#over = true; return n }
    [wait ? "disposeAsync" : "dispose"]() { return this[D]() }
    [Symbol.dispose]() {
      if (this.#over) return; this.#over = true; let bad = false, err: any
      while (this.#list.length) try { this.#list.pop()() } catch (e) { err = bad ? %%suppressed(e, err) : e; bad = true }
      if (bad) throw err
    }
    async [Symbol.asyncDispose]() {
      if (this.#over) return; this.#over = true; let bad = false, err: any
      while (this.#list.length) try { await this.#list.pop()() } catch (e) { err = bad ? %%suppressed(e, err) : e; bad = true }
      if (bad) throw err
    }
  }
  delete C.prototype[wait ? Symbol.dispose : Symbol.asyncDispose]
  const name = wait ? "AsyncDisposableStack" : "DisposableStack"
  Object.defineProperty(C, "name", { value: name, configurable: true }); tag(C.prototype, name); hidden(global, name, C)
}
stackOf(false); stackOf(true)
