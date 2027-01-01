// Constructors that machine code has right where they are called: what they give, exits from inside, collections, stacks and changes.
const out=[]; const L=(...a)=>out.push(a.map(x=>typeof x==='object'?JSON.stringify(x):String(x)).join(' '));
class P{constructor(x,y){this.x=x;this.y=y} add(o){return new P(this.x+o.x,this.y+o.y)} get len(){return this.x*this.x+this.y*this.y}}
class Big{constructor(a){this.a=a;this.b=a+1;this.c=a*2;this.d='s'+a;this.e=null;this.f=[a];this.g=true;this.h=a;this.i=a;this.j=a}}
class Few{constructor(a,b,c){this.a=a;this.b=b;this.c=c}} function Old(x){this.x=x;if(x%1000===7)return {other:x};} function Sl(x){if(!(this instanceof Sl))return 5;this.x=x}
class Cond{constructor(x){if(x&1){this.odd=x}else{this.even=x}this.t=1}} class Nest{constructor(x){this.p=new P(x,x);this.q=new Few(x);this.s=this.p.len}}
class Thr{constructor(x){this.x=x;if(x===29999)throw new Error('at '+x);this.y=x}} class Getter{constructor(x){this.x=x;this.v=x.valueOf()+1;this.z=this.x}}
class Al{constructor(x){const t=this;t.x=x;this.y=x;t.z=x;this.w=t.z+this.y}} class Dyn{constructor(k,v){this[k]=v;this.n=k}} class Fr{constructor(x){this.a=x;Object.freeze(this);try{this.b=1}catch(e){fz++}}} let fz=0;
class Str{constructor(x){this.s='a'+x;this.t=this.s+this.s}} class Cl{constructor(x){this.f=()=>x+this.g;this.g=1}} class Fl{q=3;r=[];constructor(x){this.x=x}}
class Acc{set v(x){this._v=x*2} constructor(x){this.v=x;this.k=x}} class De extends P{constructor(x){super(x,x);this.w=x}}
const f=(n,g)=>{let r=0;for(let i=0;i<n;i++)r+=g(i);return r}; const N=60000;
for(let round=0;round<3;round++){
 L('p',f(N,i=>new P(i,1).add(new P(1,i)).len)); L('big',f(N,i=>{const b=new Big(i);return b.a+b.b+b.c+b.d.length+b.f[0]+b.h+b.j})); L(new Big(3));
 L('few',f(N,i=>new Few(i).c===undefined?1:0)); L('old',f(N,i=>{const o=new Old(i);return o.other??o.x})); L('sl',f(N,i=>new Sl(i).x)); L('cond',f(N,i=>{const c=new Cond(i);return (c.odd??0)-(c.even??0)+c.t}),Object.keys(new Cond(1)),Object.keys(new Cond(2)));
 L('nest',f(N,i=>new Nest(i).s)); try{f(N,i=>new Thr(i).y)}catch(e){L(e.message,e.stack.split('\n')[1].trim().replace(/\(.*[:](\d+):(\d+)\)/,'$1:$2'))}
 L('get',f(N,i=>new Getter(i%5000===3?{valueOf(){globalThis.gc?.();return 1}}:i).v)); L('al',f(N,i=>new Al(i).w)); L('dyn',f(3000,i=>new Dyn('k'+(i%7),i)['k'+(i%7)])); L('fr',f(3000,i=>new Fr(i).a),fz);
 L('str',f(N,i=>new Str(i).t.length)); L('cl',f(N,i=>new Cl(i).f())); L('fl',f(N,i=>{const o=new Fl(i);o.r.push(i);return o.r[0]+o.q+o.x})); L('acc',f(N,i=>new Acc(i)._v)); L('de',f(N,i=>new De(i).w));
 { let keep=[]; for(let i=0;i<200000;i++){const o=new P({v:i},'x'+i);if(i%10===0)keep.push(o)} let s=0;for(const k of keep)s+=k.x.v+k.y.length; L('keep',s) }
 { let l=null;for(let i=0;i<200000;i++){l=new Few(i,l,null)} let s=0;while(l){s+=l.a;l=l.b} L('list',s) }
}
const mk=C=>new C(1,2); for(let i=0;i<N;i++)mk(P); Old.prototype={z:1}; L(new Old(1).z, mk(Few).b, mk(Old).z); L(f(N,i=>new Old(i).z??0)); { const o=new Old(2); L(Object.getPrototypeOf(o)===Old.prototype) }
P.prototype.extra=5; L(new P(1,2).extra,f(N,i=>new P(i,1).extra)); Object.defineProperty(P.prototype,'x',{set(v){this._x=v},get(){return 100},configurable:true}); L(new P(1,2).x,f(N,i=>new P(i,1).x)); try{P(1)}catch(e){L(e.message)}
Object.defineProperty(Object.prototype,'e',{set(){L('set e once');delete Object.prototype.e},configurable:true}); L(new Big(1));
console.log(out.join('\n'));
export {}
