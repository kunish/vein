// Private names belong to an object itself: neither a changed prototype nor inheriting from one that has them makes a difference.
const t=(n,f) => {try{console.log(n,f())}catch(e){console.log(n,e.name+': '+e.message)}};
class A{ #x=1; #m(){return 'm'+this.#x} get #g(){return 'g'+this.#x} call(){return this.#m()} get(){return this.#g} has(o){return #m in o} static has(o){return #m in o} static #s(){return 's'} static s(){return this.#s()} }
class B extends A{}
t('plain',()=>new A().call()); t('sub',()=>new B().call());
const c=A.prototype.call,g=A.prototype.get;
const a=Object.setPrototypeOf(new A(),null); t('no proto method',()=>c.call(a)); t('no proto getter',()=>g.call(a)); t('no proto in',()=>A.has(a));
class C extends A{constructor(){super()}} Object.setPrototypeOf(C.prototype,null); const k=new C(); t('safe',()=>c.call(k));
t('fake method',()=>c.call(Object.create(A.prototype))); t('fake in',()=>A.has(Object.create(A.prototype))); t('proto itself',()=>A.has(A.prototype));
t('static sub',()=>B.s());
class D{constructor(o){return o}} class E2 extends D{ #q(){return 'q'} static q(o){return o.#q()} static has(o){return #q in o}} const plain={}; new E2(plain); t('stamped',()=>E2.q(plain)); t('stamped in',()=>E2.has(plain)); t('twice',()=>{new E2(plain);return 'no error'});
class F{ #m(){return 1} constructor(){this.#m()} static w(o){o.#m=1} } t('write',()=>F.w(new F()));
