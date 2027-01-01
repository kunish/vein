// Promises: what those that wait for several give, in which order, and who is told what.
const log=[],L=(...a)=>log.push(a.map(x=>x instanceof Error?x.name+':'+x.message:typeof x==='object'?JSON.stringify(x):String(x)).join(' '));
const tick=async n=>{for(let i=0;i<n;i++)await null}; const D=(ms,v)=>new Promise(r=>setTimeout(r,ms,v));
// order against plain ticks
Promise.all([1,Promise.resolve(2),{then(r){L('thenable');r(3)}}]).then(v=>L('all',v)); (async()=>{for(let i=0;i<8;i++){L('t',i);await null}})(); await tick(12);
Promise.all([]).then(v=>L('empty',v)); L('sync'); await tick(3);
Promise.all([Promise.reject(1),Promise.reject(2),3]).catch(e=>L('rej',e)); await tick(5);
Promise.allSettled([1,Promise.reject('x'),{then(a,b){b('y')}},D(3,'d')]).then(v=>L('settled',v,Object.keys(v[0]))); await D(6);
Promise.race([D(5,'slow'),D(1,'fast'),Promise.reject('r')]).then(v=>L('race',v),e=>L('race rej',e)); Promise.race([]).then(()=>L('never')); await D(9);
Promise.any([Promise.reject(1),Promise.reject(2)]).catch(e=>L('any',e,e.errors)); Promise.any([Promise.reject(1),7]).then(v=>L('any',v)); await tick(6);
new Promise((y,n)=>{y(1);y(2);n(3)}).then(v=>L('once',v)); new Promise((y,n)=>{y(D(1,'in'));n('ignored');throw 5}).then(v=>L('adopt',v)); await D(4);
new Promise(()=>{throw new RangeError('ex')}).catch(e=>L(e)); { const w=Promise.withResolvers(); w.resolve(w.promise); w.promise.catch(e=>L(e)) } await tick(4);
class P extends Promise{ static made=0; constructor(f){super(f);P.made++} } const q=P.all([1,P.resolve(2)]); L(q instanceof P, await q, P.made>2); L(P.reject(1).catch(()=>0) instanceof P);
{ const p=Promise.resolve(5); p.then=function(a,b){L('own then');return Promise.prototype.then.call(this,a,b)}; L(await Promise.all([p])); }
{ const o=Promise.prototype.then; let n=0; Promise.prototype.then=function(a,b){n++;return o.call(this,a,b)}; const r=Promise.all([1,2]); Promise.prototype.then=o; L(await r,'then calls',n) }
{ const o=Promise.resolve; let n=0; Promise.resolve=function(v){n++;return o.call(this,v)}; const r=Promise.all([1,2]); Promise.resolve=o; L(await r,'resolve calls',n) }
{ const o=Object.getOwnPropertyDescriptor(Array.prototype,Symbol.iterator); L(await Promise.all(new Set([1,2])), await Promise.all('ab')); await Promise.all(5).catch(e=>L(e)); await Promise.all([1].values().map(()=>{throw new Error('it')})).catch(e=>L(e)); }
const f=[]; new Promise((y,n)=>f.push(y,n)); L(f[0].name===''&&f[1].length,Object.getOwnPropertyNames(f[0]));
{ const arr=[1,2,3]; const r=Promise.all(arr); arr.length=0; L(await r) }
console.log(log.join('\n'));
export {}
