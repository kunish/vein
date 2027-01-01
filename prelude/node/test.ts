// A small `node:test`: tests run in order and report as they finish.
type Test = { name: string; f: any; o: any; kids: Test[] | null; hooks: any }
const fresh = () => ({ before: [] as any[], after: [] as any[], beforeEach: [] as any[], afterEach: [] as any[] })
const root: Test = { name: "", f: null, o: {}, kids: [], hooks: fresh() }
let here = root, passed = 0, failed = 0, skipped = 0, planned = false
const add = (args: any[], suite: boolean, extra: any = {}) => { let [name, o, f] = args; if (typeof name === "function") { f = name; name = f.name || "<anonymous>"; o = {} } else if (typeof o === "function") { f = o; o = {} } const t: Test = { name, f, o: { ...o, ...extra }, kids: suite ? [] : null, hooks: fresh() }; here.kids!.push(t); if (suite && !t.o.skip) { const up = here; here = t; try { f?.() } finally { here = up } } if (!planned) { planned = true; %%timer(() => run(), 0, false, true) } return Promise.resolve() }
const say = (depth: number, s: string) => console.log("  ".repeat(depth) + s)
const all = async (l: any[]) => { for (const f of l) await f() }
const one = async (t: Test, depth: number, ups: Test[]): Promise<boolean> => {
  const t0 = performance.now(), time = () => `(${(performance.now() - t0).toFixed(2)}ms)`
  if (t.o.skip || t.o.todo && !t.f) { skipped++; say(depth, `﹣ ${t.name} # SKIP`); return true }
  let good = true, err: any
  if (t.kids) { say(depth, `▶ ${t.name}`); try { await all(t.hooks.before); for (const k of t.kids) if (!await one(k, depth + 1, [...ups, t])) good = false; await all(t.hooks.after) } catch (e) { good = false; err = e } say(depth, `${good ? "✔" : "✖"} ${t.name} ${time()}`); if (err) console.error(err); return good }
  const cleanup: any[] = [], ctx: any = { name: t.name, after: (f: any) => cleanup.push(f), diagnostic: (m: string) => say(depth + 1, `ℹ ${m}`), skip() { t.o.skip = true }, mock, assert: null, test: async (n: any, f: any) => { const ok = await one({ name: n, f: typeof f === "function" ? f : undefined, o: {}, kids: null, hooks: fresh() }, depth + 1, []); if (!ok) throw new Error("1 subtest failed") } }
  try { for (const u of ups) await all(u.hooks.beforeEach); if (t.f?.length >= 2) await new Promise((yes, no) => t.f(ctx, (e: any) => e ? no(e) : yes(null))); else await t.f?.(ctx) } catch (e) { good = false; err = e }
  try { await all(cleanup); for (const u of [...ups].reverse()) await all(u.hooks.afterEach) } catch (e) { good = false; err ??= e }
  if (good) passed++; else failed++
  say(depth, `${good ? "✔" : "✖"} ${t.name} ${time()}`); if (!good) say(depth + 1, %%inspect(err).replaceAll("\n", "\n" + "  ".repeat(depth + 1)))
  return good
}
const run = async () => { const t0 = performance.now(); await all(root.hooks.before); for (const t of root.kids!) await one(t, 0, [root]); await all(root.hooks.after); console.log(`ℹ tests ${passed + failed + skipped}\nℹ pass ${passed}\nℹ fail ${failed}\nℹ skipped ${skipped}\nℹ duration_ms ${(performance.now() - t0).toFixed(3)}`); if (failed) process.exitCode = 1 }
const maker = (suite: boolean): any => Object.assign((...a: any[]) => add(a, suite), { skip: (...a: any[]) => add(a, suite, { skip: true }), todo: (...a: any[]) => add(a, suite, { skip: true }), only: (...a: any[]) => add(a, suite) })
export const mock = { fn: (f: any = () => undefined) => { const calls: any[] = []; return Object.assign(function (this: any, ...args: any[]) { const c: any = { arguments: args, this: this }; calls.push(c); try { return c.result = f.apply(this, args) } catch (e) { c.error = e; throw e } }, { mock: { calls, callCount: () => calls.length, resetCalls: () => { calls.length = 0 } } }) }, method(o: any, k: string, f?: any) { const was = o[k], m: any = mock.fn(f ?? was); m.mock.restore = () => { o[k] = was }; o[k] = m; return m } }
export const test = maker(false), it = test, describe = maker(true), suite = describe
export const before = (f: any) => { here.hooks.before.push(f) }, after = (f: any) => { here.hooks.after.push(f) }, beforeEach = (f: any) => { here.hooks.beforeEach.push(f) }, afterEach = (f: any) => { here.hooks.afterEach.push(f) }
Object.assign(test, { test, it, describe, suite, before, after, beforeEach, afterEach, mock })
export default test
