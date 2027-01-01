const k = %%kind, box = (v, T) => k(v) === 'Boxed' && typeof %%unbox(v) === T;
const info = (v) => k(v) === 'Function' ? %%funInfo(v) : [];
const shared = (v) => k(v) === 'ArrayBuffer' && %%isShared(v);
const o = {
  isExternal: (v) => N.isExternal(v), isDate: (v) => k(v) === 'Date', isArgumentsObject: (v) => k(v) === 'Arguments', isBigIntObject: (v) => box(v, 'bigint'), isBooleanObject: (v) => box(v, 'boolean'), isNumberObject: (v) => box(v, 'number'), isStringObject: (v) => box(v, 'string'), isSymbolObject: (v) => box(v, 'symbol'),
  isBoxedPrimitive: (v) => k(v) === 'Boxed', isNativeError: (v) => k(v) === 'Error', isRegExp: (v) => k(v) === 'RegExp', isAsyncFunction: (v) => info(v)[1] === true, isGeneratorFunction: (v) => info(v)[2] === true, isGeneratorObject: (v) => k(v) === 'Generator', isPromise: (v) => k(v) === 'Promise',
  isMap: (v) => k(v) === 'Map', isSet: (v) => k(v) === 'Set', isMapIterator: (v) => k(v) === 'MapIterator', isSetIterator: (v) => k(v) === 'SetIterator', isWeakMap: (v) => k(v) === 'WeakMap', isWeakSet: (v) => k(v) === 'WeakSet',
  isArrayBuffer: (v) => k(v) === 'ArrayBuffer' && !shared(v), isDataView: (v) => k(v) === 'DataView', isSharedArrayBuffer: shared, isProxy: (v) => k(v) === 'Proxy' && v !== N.processEnv && !N.sharedAddress?.(v), isModuleNamespaceObject: (v) => k(v) === 'Module', isAnyArrayBuffer: (v) => k(v) === 'ArrayBuffer', isCryptoKey: undefined, isKeyObject: undefined, isEventTarget: undefined,
};
// A pointer of the program below, which JavaScript can only hold.
const externals = new WeakMap(); let place = 0x55e0c0de0000n;
N.External = class External { constructor() { const o = { __proto__: null }; externals.set(o, place += 0x40n); return o } };
N.makeExternal = (at) => { const o = { __proto__: null }; externals.set(o, BigInt(at)); return o };
N.isExternal = (v) => externals.has(v); N.externalAt = (v) => externals.get(v) ?? 0n;
delete o.isCryptoKey; delete o.isKeyObject; delete o.isEventTarget;
return o;
