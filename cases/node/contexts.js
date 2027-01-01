// Texts, and what the engine keeps for itself, belong to the context whose code asks. Prints "bad 0".
const {createContext:C,runInContext:R}=require("node:vm"); const cs=[C({}),C({}),C({})]; let bad=0;
const src='String.prototype.own=ID; const f=(s,n)=>{let r=0;for(let i=0;i<n;i++){r+=s.own+s.charCodeAt(i%s.length)*0} return r}; const g=(s)=>s.own; const h=()=>[JSON.parse("[1,{}]") instanceof Array, "a,b".split(",") instanceof Array,/a/.exec("a") instanceof Array,new Error("x") instanceof Error]; ({f,g,h})';
const fs=cs.map((c,i)=>{c.ID=i+1;return R(src,c)}); String.prototype.own=9;
const mine=(s)=>s.own;
for(let k=0;k<300;k++){ for(let i=0;i<3;i++){ if(fs[i].f("hello",50)!==(i+1)*50)bad++; if(fs[i].g("x")!==i+1)bad++; if(mine("x")!==9)bad++; if(!fs[i].h().every(Boolean))bad++; } }
console.log('bad',bad);
// The same text in two contexts gives each its own.
const same = []
for (const s of ['[].constructor', '"".constructor', 'JSON.parse("[1]").constructor', 'new Map().constructor', '/x/.constructor', '(()=>{}).constructor', '[1].map(x=>x).constructor']) if (R(s, cs[0]) === R(s, cs[1])) same.push(s)
console.log("shared", same)
const W = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])
const make = (o) => { try { R("new WebAssembly.Module(W)", C({ W }, o)); return "made" } catch (e) { return e.name } }
console.log(make({}), make({ codeGeneration: { wasm: false } }), make({}))
