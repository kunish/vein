const out=[],log=(...a)=>out.push(a.map(x=>typeof x==='bigint'?x+'n':typeof x==='object'&&x?JSON.stringify(x,(k,v)=>typeof v==='bigint'?v+'n':v):String(x)).join(' ')), t=f=>{try{return f()}catch(e){return e.name+': '+e.message}}
let seed=11; const r=n=>(seed=(seed*1103515245+12345)&0x7fffffff)%n
const T=[Int8Array,Uint8Array,Uint8ClampedArray,Int16Array,Uint16Array,Int32Array,Uint32Array,Float32Array,Float64Array,BigInt64Array,BigUint64Array]
const val=C=>C.name.startsWith('Big')?BigInt(r(1000)-500):r(1000)-500
const parts=u=>[u.byteLength,u.byteOffset,u.length,u.buffer.byteLength]
for(let i=0;i<4000;i++){const C=T[r(11)],n=r(20),a=new C(n);for(let k=0;k<n;k++)a[k]=val(C);const f=r(30)-10,e=r(30)-10;const s=a.slice(f,e),q=a.subarray(f,e);log(C.name,parts(a),parts(s),parts(q),[...s],[...q],s instanceof C,q instanceof Uint8Array,s.buffer===a.buffer,q.buffer===a.buffer);const D=r(3)?C:T[r(11)],b=new D(r(12));for(let k=0;k<b.length;k++)b[k]=val(D);log(t(()=>{a.set(b,r(12));return [...a]}));if(q.length>2){log(t(()=>{a.set(q,1);return [...a]}))}}
// Bad lengths, subclasses, species.
for(const n of [-1,1.5,'3',NaN,null,undefined,true,2**53,Infinity,1e300]) log(t(()=>new Uint8Array(n).length),t(()=>new Float64Array(n).length))
class M extends Uint8Array{ get byteLength(){return 'mine'} } const m=new M([1,2,3]);for(let i=0;i<300;i++){log(m.byteLength,m.slice(1).constructor===M,m instanceof M,m.length)}
class Q extends Uint8Array{ static get [Symbol.species](){return Uint16Array} } log(new Q([1,2,300]).slice(1).constructor.name,parts(new Q([1,2]).slice()))
{const u=new Uint8Array([1,2,3]);u.constructor={[Symbol.species]:Int16Array};log(u.slice().constructor.name);let n=0;const w=new Uint8Array([1,2]);Object.defineProperty(w,'constructor',{get(){n++;return Uint8Array}});w.slice();log(n)}
{const u=new Uint8Array(4),v=new Uint8Array([9,8]);Object.defineProperty(v,'length',{value:1});u.set(v);log([...u]);log(t(()=>u.set([1,2,3,4,5])),t(()=>u.set(new Uint8Array(3),2)),t(()=>u.set(new Uint8Array(0),9)),t(()=>u.set(new Uint8Array(1),-1)),t(()=>u.set(new Uint8Array(1),NaN)))}
// Buffers that change.
{const b=new ArrayBuffer(8,{maxByteLength:32}),a=new Uint16Array(b),c=new Uint8Array(b,2,4);const f=x=>[x.byteLength,x.byteOffset,x.length];for(let i=0;i<300;i++){b.resize([8,20,0,4,32,6][i%6]);log(f(a),f(c),[...a.slice()].length)}}
{const f=x=>[x.byteLength,x.byteOffset,x.length,x.buffer.byteLength];const l=[];for(let i=0;i<200;i++){const u=new Uint32Array(5);if(i>150){(u.buffer as any).transfer()}l.push(f(u).join());if(i>150)l.push(t(()=>u.slice()),t(()=>{u.set(new Uint32Array(1));return 'ok'}))}log(l)}
for(let i=0;i<300;i++){const g=x=>t(()=>Object.getOwnPropertyDescriptor(Object.getPrototypeOf(Uint8Array.prototype),'byteLength').get.call(x));log(g(new Uint8Array(3)),g([1]),g({}))}
// instanceof.
function A(){} class B{} class Sub extends B{} const list=[new A,new B,new Sub,{},[],null,1,'s',Object.create(null),()=>1,new Proxy(new B,{}),new Proxy({},{getPrototypeOf(){return B.prototype}}),Object.create(new Sub)]
const isB=x=>x instanceof B,isA=x=>x instanceof A;for(let k=0;k<3;k++){for(let i=0;i<400;i++)log(isB(list[i%(k?list.length:1)]),isA(list[i%(k?list.length:1)]));if(k==1){A.prototype=B.prototype}}
for(let i=0;i<300;i++){log(isA(list[0]),isB(list[3]));if(i==150)Object.setPrototypeOf(list[3],B.prototype);if(i==200)Object.defineProperty(B,Symbol.hasInstance,{value:()=>i%2,configurable:true});if(i==250)delete B[Symbol.hasInstance]}
const isF=(x,F)=>x instanceof F;for(let i=0;i<300;i++)log(isF(list[1],[A,B,Sub,Object][i%4]),t(()=>isF(list[1],i>290?{}:B)))
// Accessors of the global object.
let gn=0;Object.defineProperty(globalThis,'gg',{get(){return ++gn},configurable:true});const rd=()=>gg;for(let i=0;i<300;i++){log(rd());if(i==100)Object.defineProperty(globalThis,'gg',{get(){return 'two'},configurable:true});if(i==150)Object.defineProperty(globalThis,'gg',{value:7,configurable:true,writable:true});if(i==200)globalThis.gg=8;if(i==250)Object.defineProperty(globalThis,'gg',{get(){return typeof this},configurable:true})}
log(typeof Buffer,Buffer.name);const st=function(){return typeof this};for(let i=0;i<300;i++)log(st.call(i%3?{}:i%2?5:undefined));const sl=function(){return this};log(sl.call(5) instanceof Number,sl()===undefined)
let h=5381;for(const s of out)for(let i=0;i<s.length;i++)h=(h*33+s.charCodeAt(i))|0;if(process.argv[2])console.log(out.join('\n'));else console.log(out.length,h)
export {};
