// What becomes of plain assignments when the prototype changes after the code for them was compiled.
const L=(...a)=>console.log(a.map(x=>typeof x==='object'?JSON.stringify(x):String(x)).join(' ')), N=40000;
const each=(name,mk,C,change)=>{const run=n=>{let r;for(let i=0;i<n;i++)r=mk(C,i);return r}; run(N);run(N); change(C); let r; try{r=run(3)}catch(e){r=e.name+' '+e.message} let own; try{own=Object.keys(mk(C,1))}catch(e){own=e.name} let t; try{t=run(N)}catch(e){t=e.name} L(name,r,own,t); if(typeof r==='object')L(r.x,r.y)};
const cl=()=>class{constructor(x){this.y=1;this.x=x}}, fn=()=>function(x){this.y=1;this.x=x}, set=(C,x)=>{const o=new C(x);o.z=x;return o};
const mks=[(C,i)=>new C(i),set]; let seen=0;
for(const [k,mk] of mks.entries()) for(const [j,g] of [cl,fn].entries()) for(const key of ['x','y','z']) {
 const n=`${k}${j}${key}`;
 each(n+' setter',mk,g(),C=>Object.defineProperty(C.prototype,key,{set(v){seen++},get(){return 'got'},configurable:true}));
 each(n+' readonly',mk,g(),C=>Object.defineProperty(C.prototype,key,{value:'ro',configurable:true}));
 each(n+' plain',mk,g(),C=>{C.prototype[key]=7});
 each(n+' freeze',mk,g(),C=>{C.prototype[key]=7;Object.freeze(C.prototype)});
 each(n+' proto',mk,g(),C=>Object.setPrototypeOf(C.prototype,{set [key](v){seen++}}));
 each(n+' proxy',mk,g(),C=>Object.setPrototypeOf(C.prototype,new Proxy({}, {set(t,k,v,r){seen++;return Reflect.set(t,k,v,r)}})));
 each(n+' high',mk,g(),C=>{const q={};Object.setPrototypeOf(C.prototype,q);mk(C,1);Object.defineProperty(q,key,{set(v){seen+=2}})});
 L(seen);
}
{ let o; const f=()=>{o={};o.k1=1;o.k2=2;return o}; for(let i=0;i<N;i++)f(); Object.defineProperty(Object.prototype,'k2',{set(){seen++},configurable:true}); f(); L(Object.keys(o),seen); delete Object.prototype.k2; f(); L(Object.keys(o)) }
export {}
