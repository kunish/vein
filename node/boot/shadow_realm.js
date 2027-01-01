// ShadowRealm: a realm with a library of its own that only primitives and functions pass into and out of.
N.bind('contextify'); N.bind('module_wrap');
// Kept on the realm's own global object, so that they go with it.
const kHooks = %%private('hooks'), globals = new Map(), gone = (realm) => { globals.delete(realm) }; gone.quiet = true; const ending = new FinalizationRegistry(gone);
const hooks = N.realmHooks = { get: (realm) => globals.get(realm)?.deref()?.[kHooks] };
// What says something to the one library that runs the program is not for the others to say.
const ownBindings = (realm, g) => {
  const got = { __proto__: null };
  return (name) => got[name] ??= (() => {
    const base = N.bind(name), b = Object.defineProperties({}, Object.getOwnPropertyDescriptors(base));
    for (const k of Object.keys(b)) if (/^set[A-Zu]/.test(k) && typeof b[k] === 'function') Object.defineProperty(b, k, { value() {}, writable: true, enumerable: true, configurable: true });
    if (name === 'module_wrap') {
      const h = {}; g[kHooks] = h; globals.set(realm, new WeakRef(g)); ending.register(g, realm);
      b.setImportModuleDynamicallyCallback = (f) => { h.import = f }; b.setInitializeImportMetaObjectCallback = (f) => { h.meta = f };
      b.ModuleWrap = function ModuleWrap(url, context, ...a) { return Reflect.construct(base.ModuleWrap, [url, context ?? g, ...a], new.target) }; b.ModuleWrap.prototype = base.ModuleWrap.prototype;
    }
    if (name === 'builtins') b.compileFunction = (id) => N.builtin(id, realm);
    return b;
  })();
};
const make = () => {
  const realm = %%realm(), g = %%realmGlobal(realm); N.intlFor(g, realm); N.trim(g); N.restrict(g);
  const rec = { realm, global: g }; N.contexts.set(g, rec); N.errorHomes.set(g.Error.prototype, rec);
  const { primordials, exports } = N.setUpContext(realm), bind = ownBindings(realm, g);
  Object.defineProperties(bind('messaging'), Object.getOwnPropertyDescriptors({ exposeLazyDOMExceptionProperty: (o) => Object.defineProperty(o, 'DOMException', { value: exports.DOMException, writable: true, enumerable: false, configurable: true }) }));
  const inner = g.Object, process = inner.create(inner.create(inner.prototype)), from = N.process;
  for (const k of ['version', 'versions', 'arch', 'platform', 'release', 'env', '_rawDebug']) { const d = Object.getOwnPropertyDescriptor(from, k); if (d) Object.defineProperty(process, k, d) }
  let binding, require;
  Object.defineProperty(bind('builtins'), 'setInternalLoaders', { value(a, b) { binding = a; require = b } });
  N.builtin('internal/bootstrap/realm', realm)(process, (name) => { throw N.codeError(Error, 'ERR_INVALID_MODULE', `No such binding: ${name}`) }, bind, primordials);
  for (const id of ['internal/bootstrap/web/exposed-wildcard', 'internal/bootstrap/switches/does_not_own_process_state', 'internal/bootstrap/shadow_realm']) N.builtin(id, realm)(process, require, binding, primordials);
  N.giveShadow(g);
  return { realm, g };
};
// Runs in each realm, so that the functions it makes and the errors they throw are that realm's.
const KIT = `'use strict'; (({ make, enter, importValue, describe, exiting, apply, }) => {
  const states = new WeakMap(), getState = WeakMap.prototype.get.bind(states), setState = WeakMap.prototype.set.bind(states), { defineProperty, getOwnPropertyDescriptor } = Object, own = Object.prototype.hasOwnProperty, hasOwn = Function.prototype.call.bind(own), P = Promise, then = Function.prototype.call.bind(Promise.prototype.then), T = TypeError, S = SyntaxError;
  const callable = (v) => typeof v === 'function';
  // A function of the realm \`there\` as this one sees it.
  const wrap = (v, there) => {
    if (v === null || typeof v !== 'object' && typeof v !== 'function') return v;
    if (!callable(v)) throw new T('value passing between realms must be callable or primitive');
    const f = { wrapped(...args) {
      const inside = []; for (let i = 0; i < args.length; i++) defineProperty(inside, i, { value: there.wrap(args[i], kit), writable: true, enumerable: true, configurable: true });
      const self = there.wrap(this, kit);
      let r; try { r = enter(there, v, self, inside) } catch (e) { if (exiting()) throw e; throw new T('WrappedFunction threw (' + describe(e) + ')') }
      return wrap(r, there);
    } }.wrapped;
    let length = 0, name;
    try { if (hasOwn(v, 'length')) { const n = v.length; if (typeof n === 'number') length = n === Infinity ? n : n === -Infinity ? 0 : Math.max(Math.trunc(n) || 0, 0) } name = v.name } catch (e) { if (exiting()) throw e; throw new T('WrappedFunction threw (' + describe(e) + ')') }
    defineProperty(f, 'length', { value: length, configurable: true }); defineProperty(f, 'name', { value: typeof name === 'string' ? name : '', configurable: true });
    return f;
  };
  const kit = { wrap }, of = (o, what) => getState(o) ?? (() => { throw new T('Method ShadowRealm.prototype.' + what + ' called on incompatible receiver ' + describe(o)) })();
  class ShadowRealm {
    constructor() { setState(this, make()) }
    evaluate(sourceText) {
      const s = of(this, 'evaluate'); if (typeof sourceText !== 'string') throw new T('Invalid value used as source text');
      let r; try { r = s.evaluate(sourceText) } catch (e) { if (exiting()) throw e; if (s.early(e)) throw new S(e.message); throw new T('ShadowRealm evaluate threw (' + describe(e) + ')') }
      return wrap(r, s.kit);
    }
    importValue(specifier, exportName) {
      const s = of(this, 'importValue'), at = \`\${specifier}\`; if (typeof exportName !== 'string') throw new T('Invalid value used as export name');
      return new P((yes, no) => s.import(at, (space) => { try { if (!hasOwn(space, exportName)) throw new T(\`The requested module '\${at}' does not provide an export named '\${exportName}'\`); yes(wrap(space[exportName], s.kit)) } catch (e) { no(e) } }, (e) => no(new T('Cannot import in the ShadowRealm (' + describe(e) + ')'))));
    }
  }
  defineProperty(ShadowRealm.prototype, Symbol.toStringTag, { value: 'ShadowRealm', configurable: true });
  return { kit, ShadowRealm };
})`;
const describe = (e) => { try { return e !== null && typeof e === 'object' ? e instanceof Object || 'message' in e ? String(e) : '[object Object]' : typeof e === 'string' ? e : String(e) } catch { return '[object Object]' } };
const kits = new WeakMap();
const kitOf = (g, realm) => { let k = kits.get(g); if (!k) { const src = KIT, f = realm === undefined ? %%compile(src, 'node:shadow_realm', undefined, 0, 0, true)() : %%inRealm(realm, %%compile(src, 'node:shadow_realm', undefined, 0, 0, true)); kits.set(g, k = f({ make: begin, enter: (there, f, self, args) => Reflect.apply(f, self, args), describe, exiting: () => %%exiting() })) } return k };
const begun = []; N.shadows = () => begun.map((w) => w.deref()).filter((x) => x !== undefined);
const begin = () => {
  const { realm, g } = make(), run = g.eval, { kit } = kitOf(g, realm);
  let running = false;
  const state = {
    kit, realm, evaluate(src) { running = false; try { g.Function; %%inRealm(realm, %%compile, src, 'eval', undefined, 0, 0, false) } catch (e) { throw e } running = true; return run(src) }, early: () => !running,
    import(at, yes, no) { let p; try { p = hooks.get(realm).import(N.symbols.vm_dynamic_import_default_internal, at, { __proto__: null }, null) } catch (e) { no(e); return } Promise.resolve(p).then(yes, no) },
  };
  begun.push(new WeakRef(state)); return state;
};
N.giveShadow = (g) => {
  const realm = N.contexts.get(g)?.realm; let C;
  Object.defineProperty(g, 'ShadowRealm', { get() { return C ??= kitOf(g, realm).ShadowRealm }, set(v) { Object.defineProperty(g, 'ShadowRealm', { value: v, writable: true, enumerable: false, configurable: true }) }, enumerable: false, configurable: true });
};
