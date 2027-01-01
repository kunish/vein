let h=0x811c9dc5; const add=s=>{for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)>>>0}}
let seed=7; const r=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff
for(let i=0;i<60000;i++){const x=(r()-0.4)*+("1e"+(Math.floor(r()*24)-4)),d=Math.floor(r()*21); add(x.toFixed(d)); add(String(parseInt(String(Math.floor(r()*1e17)).slice(0,Math.floor(r()*18)))))}
for(const x of [0,-0,0.5,1.5,2.5,1.005,-0.001,1e21,-1e21,0.01,0.999,9.995,99.99,NaN,Infinity,-Infinity,123.456,1e-7]) for(const d of [0,1,2,5,10,20]) add(x.toFixed(d))
for(const s of ['','0','-1','+1','007','0x1f','1e3','12px',' 42','42 ','9007199254740993','123456789012345','1234567890123456','é1','1é','٣','4_2']) for(const b of [undefined,10,16,0,2,'10',10.5]) add(String(parseInt(s,b)))
Number.prototype.foo=function(){'use strict';return typeof this}; for(let i=0;i<200;i++){add((5).foo()); if(i==100)Number.prototype.foo=()=> 'changed'; add(['a','b',i+''].join('-')); add([1,'x',null].join('é'))}
Object.prototype.zz='obj'; for(let i=0;i<50;i++){add((3).zz); if(i==25)Number.prototype.zz='num'; if(i==40)delete Number.prototype.zz} Object.defineProperty(Number.prototype,'g',{get(){return this+1},configurable:true}); for(let i=0;i<50;i++)add(String((i).g))
for(let i=0;i<60;i++){add(String("ab".z3));add(String("ab".at));if(i==20)Object.prototype.z3=1;if(i==35)String.prototype.z3=2;if(i==45)Object.defineProperty(String.prototype,"z3",{get(){return this.length}});if(i==50)Object.setPrototypeOf(String.prototype,{z4:1,at:9});} console.log(h)
