// V8's C++ interface, as far as modules made for Node use it, on top of the functions in `node/boot/v8api.js`.
//
// Modules are compiled against V8's own headers, and some of what those do is compiled into the module: they look into handles,
// values and the isolate. So these have the outside of V8's here. A value is a cell with the type where V8 keeps it, or a small
// integer the way V8 writes it; what the value is JavaScript knows, by the number (`code`) in the cell. There is one cell for an
// object however many handles there are to it. Handles count on their cell; without any it is given back.
#include <node.h>
#include <node_buffer.h>
#include <v8-cppgc.h>
#include <v8-profiler.h>
#include <cppgc/allocation.h>
#include <cppgc/visitor.h>
#include <uv.h>
#include <dlfcn.h>
#include <signal.h>
#include <unistd.h>
#include <string.h>
#include <cxxabi.h>
#include <sys/mman.h>
#include <math.h>
#include <unordered_map>
#include <vector>

using namespace v8;
using internal::Address;
using I = internal::Internals;
typedef unsigned long long u64;
#define OUT extern "C" __attribute__((visibility("default")))

// What a number stands for: sixteen times the place in JavaScript's list, and the type. Small integers have their value there.
enum Type { UNDEF, NIL, YES, NO, HOLE, SMI, STR, NUM, SYM, BIG, OBJ, FUN, DATA, CTX, EXT, FAIL };
static const u64 LOOSE = 1ull << 52;

struct Shape { u64 a; uint32_t b; uint16_t type; uint16_t c; };
struct Node;
struct Cell { Address map; u64 code; int strong, weak; Node* nodes; double num; Address kind; void** slots; bool owed; };
static_assert(offsetof(Cell, kind) == I::kOddballKindOffset && offsetof(Cell, slots) == I::kNativeContextEmbedderDataOffset && offsetof(Shape, type) == I::kMapInstanceTypeOffset);
static Shape maps[16] = { {0,0,0x83,0}, {0,0,0x83,0}, {0,0,0x83,0}, {0,0,0x83,0}, {0,0,0x83,0}, {0,0,0,0}, {0,0,0x08,0}, {0,0,0x82,0}, {0,0,0x80,0}, {0,0,0x81,0}, {0,0,0x900,0}, {0,0,0x901,0}, {0,0,0x90,0}, {0,0,0x91,0}, {0,0,0x902,0}, {0,0,0x83,0} };

// A handle that lasts. The bytes after the value are where V8 has the class and the state.
struct Node { Address v; uint8_t bytes[8]; void* data; WeakCallbackInfo<void>::Callback f; WeakCallbackType type; Address** at; Node* next; };
static const uint8_t NORMAL = 1, WEAK = I::kNodeStateIsWeakValue;

#define OPS(X) X(take) X(loose) X(raise) X(flush) X(hold) X(number) X(string) X(utf8) X(units) X(copy) X(is) X(to) X(get) X(set) X(has) X(del) X(define) X(keys) X(proto) X(setproto) X(same) X(object) X(array) X(length) \
  X(call) X(construct) X(error) X(external) X(at) X(symbol) X(bigint) X(date) X(promise) X(resolve) X(promised) X(promiseState) X(regexp) X(fun) X(tplfun) X(inst) X(prototype) X(classname) X(inherit) X(tplset) X(tplaccessor) X(tplgetset) X(objtpl) X(make) X(count) \
  X(instance) X(fields) X(field) X(setfield) X(pointer) X(setpointer) X(signature) X(context) X(enter) X(leave) X(current) X(global) X(ofnode) X(compile) X(run) X(store) X(over) X(view) X(viewinfo) X(detach) X(buffer) X(bufcopy) X(lend) X(gc) X(memory) \
  X(loop) X(make_callback) X(asyncinit) X(asyncdestroy) X(ids) X(open) X(close) X(fatal) X(addhook) X(drophook) X(asynchook) X(dropasync) X(donehook) X(errno_) X(uverr) X(report) X(encoding) X(snapshot) X(cppgc) X(interrupt) X(setname) X(name) X(json) X(hash) X(clone) X(envnew) X(envload) X(stats) X(encode) X(setargs)
enum Op {
#define X(n) OP_##n,
  OPS(X)
#undef X
};
static const char* const names[] = {
#define X(n) #n,
  OPS(X)
#undef X
};
OUT const char* vein_v8_name(int i) { return i < (int)(sizeof names / sizeof *names) ? names[i] : nullptr; }

struct Frame { Address* ret; Frame* next; std::vector<Cell*> owed; };
struct Iso {
  alignas(16) char raw[4096];
  u64 (**t)(...); double *num, *drops; size_t room;
  std::vector<Address*> blocks; size_t n = 0; std::unordered_map<u64, Cell*> cells;
  TryCatch* top = nullptr; Frame* frame = nullptr;
  // What other threads want to have run in this one.
  uv_mutex_t lock; int* bell = nullptr; uv_async_t* wake = nullptr; std::vector<std::pair<void (*)(void*), void*>> asked;
  bool alone = false; // no engine runs here: the program is another's, and Node a part of it
};
static_assert(I::kIsolateRootsOffset + 64 * 8 < 4096);
static thread_local Iso* iso;
static Cell fixed[5];
static Address tag(const void* p) { return (Address)p + internal::kHeapObjectTag; }
static Cell* cell(Address a) { return (Cell*)(a - internal::kHeapObjectTag); }
static bool heap(Address a) { return I::HasHeapObjectTag(a); }
static Isolate* me() { return (Isolate*)iso; }

template <class... A> static u64 raw(Op op, A... a) { return iso->t[op]((u64)a...); }
static u64 smi(int v) { return ((u64)((long long)v + 2147483648ll)) * 16 + SMI; }
static int smiOf(u64 c) { return (int)((long long)(c / 16) - 2147483648ll); }
static u64 codeOf(Address a) { return heap(a) ? cell(a)->code : smi(I::SmiValue(a)); }

// Cells.
static void later(u64 c) { double* d = iso->drops; if (d[0] + 1 >= iso->room) raw(OP_flush); d[(int)++d[0]] = (double)c; }
static void free_(Cell* c) { later(c->code); iso->cells.erase(c->code); if (c->slots) free((char*)c->slots - 1); delete c; }
static void none(Cell* c) { if (c->weak) later(c->code | LOOSE); else free_(c); }
static Address hold(Address a) { if (heap(a)) { Cell* c = cell(a); if (c->code >= 16 && !c->strong++ && c->weak) raw(OP_hold, c->code); } return a; }
// What a function is about to give has to last until it has.
static void drop(Address a) {
  if (!heap(a)) return; Cell* c = cell(a); if (c->code < 16 || --c->strong) return;
  if (iso->frame && *iso->frame->ret == a && !c->owed) { c->strong = 1; c->owed = true; iso->frame->owed.push_back(c); } else none(c);
}
// The cell for a number JavaScript gave, counted on once.
static Address mk(u64 c, double num) {
  int t = c % 16; if (t == SMI) return I::IntToSmi(smiOf(c)); if (c < 16) return tag(&fixed[t]);
  Cell*& e = iso->cells[c];
  if (!e) { e = new Cell{}; e->map = tag(&maps[t]); e->code = c; e->num = num; if (t == CTX) e->slots = (void**)calloc(66, 8), e->slots = (void**)tag(e->slots); }
  e->strong++; return tag(e);
}
static Address mk(u64 c) { return mk(c, *iso->num); }

// Handles, in blocks that stay where they are.
static const size_t BLOCK = 1024;
static Address* slot(Address a) { size_t n = iso->n++; if (n / BLOCK >= iso->blocks.size()) iso->blocks.push_back((Address*)malloc(BLOCK * 8)); Address* p = &iso->blocks[n / BLOCK][n % BLOCK]; *p = a; return p; }
static void cut(size_t to) { while (iso->n > to) { iso->n--; drop(iso->blocks[iso->n / BLOCK][iso->n % BLOCK]); } }
struct Scope { size_t n = iso->n; ~Scope() { cut(n); } };
template <class T> static Local<T> local(u64 c) { return Local<T>::FromSlot(slot(mk(c))); }
template <class T> static MaybeLocal<T> maybe(u64 c) { return c % 16 == FAIL ? MaybeLocal<T>() : MaybeLocal<T>(local<T>(c)); }
template <class T> static u64 code(Local<T> v) { return v.IsEmpty() ? (u64)FAIL : codeOf(v.ptr()); }
static u64 self(const void* p) { return codeOf(*(const Address*)p); }

// What was thrown goes to the one that catches here, or back to JavaScript.
static void caught() {
  TryCatch* t = iso->top; if (!t) { raw(OP_loose); return; }
  u64 c = raw(OP_take, t->is_verbose_); Address e = mk(c); if (t->exception_) drop((Address)t->exception_); t->exception_ = (void*)e;
}
template <class... A> static u64 J(Op op, A... a) { u64 r = raw(op, a...); if (r % 16 == FAIL) caught(); return r; }
struct List { u64* p; template <class T> List(int n, Local<T>* v) { p = (u64*)malloc(8 * (n + 1)); for (int i = 0; i < n; i++) p[i] = code(v[i]); } ~List() { free(p); } };

OUT void* vein_v8_begin(void* table, double* num, double* drops, long room) {
  static const int kinds[] = { 4, 3, 1, 0, 2 };
  for (int i = 0; i < 5; i++) { fixed[i].map = tag(&maps[i]); fixed[i].code = i; fixed[i].kind = I::IntToSmi(kinds[i]); fixed[i].num = i == YES ? 1 : i == UNDEF ? NAN : 0; }
  Iso* s = iso = new Iso(); memset(s->raw, 0, sizeof s->raw); s->t = (u64 (**)(...))table; s->num = num; s->drops = drops; s->room = room; uv_mutex_init(&s->lock);
  const int at[][2] = { { I::kUndefinedValueRootIndex, UNDEF }, { I::kTheHoleValueRootIndex, HOLE }, { I::kNullValueRootIndex, NIL }, { I::kTrueValueRootIndex, YES }, { I::kFalseValueRootIndex, NO } };
  for (auto& x : at) *I::GetRootSlot(me(), x[0]) = tag(&fixed[x[1]]);
  return s;
}
OUT void vein_v8_ready(u64 empty) { *I::GetRootSlot(me(), I::kEmptyStringRootIndex) = mk(empty); }

// JavaScript calls: pairs of number and, for numbers, value.
struct Enter {
  TryCatch* top; size_t n; Frame f;
  Enter(Address* ret) : top(iso->top), n(iso->n), f{ ret, iso->frame, {} } { iso->top = nullptr; if (f.next) hold(*f.next->ret); iso->frame = &f; }
  u64 done() {
    cut(n); Address r = *f.ret; if (heap(r) && cell(r)->code >= 16) cell(r)->strong++;
    iso->top = top; iso->frame = f.next; for (Cell* c : f.owed) { c->owed = false; drop(tag(c)); } if (f.next) drop(*f.next->ret);
    return r == tag(&fixed[HOLE]) ? (u64)UNDEF : codeOf(r);
  }
};
OUT u64 vein_v8_call(FunctionCallback f, double* p, long n) {
  Address some[24], *a = n + 9 > 24 ? (Address*)malloc((n + 9) * 8) : some; Address* v = a + 7;
  Address in[6] = { 0, (Address)iso, 0, tag(&fixed[HOLE]), mk((u64)p[0], p[1]), mk((u64)p[2], p[3]) };
  for (long i = 0; i < n + 1; i++) v[i - 1] = mk((u64)p[4 + 2 * i], p[5 + 2 * i]);
  in[0] = v[-1]; Enter e(&in[3]);
  { struct { Address *in, *v; int n; } info = { in, v, (int)n }; f(*(FunctionCallbackInfo<Value>*)&info); }
  u64 r = e.done(); drop(in[4]); drop(in[5]); for (long i = -1; i < n; i++) drop(v[i]);
  if (a != some) free(a);
  return r;
}
// The value given above has been taken.
OUT void vein_v8_taken(u64 c) { auto i = iso->cells.find(c); if (i != iso->cells.end()) drop(tag(i->second)); }
// How: 0 to read, 1 to write.
OUT u64 vein_v8_property(void* f, double* p, int how) {
  Address in[7] = { I::IntToSmi(I::kInferShouldThrowMode), mk((u64)p[0], p[1]), (Address)iso, 0, tag(&fixed[HOLE]), mk((u64)p[2], p[3]), mk((u64)p[0], p[1]) };
  Enter e(&in[4]); u64 r; Address* info = in;
  { Local<Name> k = Local<Name>::FromSlot(slot(mk((u64)p[4], p[5])));
    if (how == 0) ((AccessorNameGetterCallback)f)(k, *(PropertyCallbackInfo<Value>*)&info);
    else ((AccessorNameSetterCallback)f)(k, Local<Value>::FromSlot(slot(mk((u64)p[6], p[7]))), *(PropertyCallbackInfo<void>*)&info); }
  r = e.done(); drop(in[1]); drop(in[5]); drop(in[6]);
  return r;
}
OUT void vein_v8_load(void* f, u64 exports, u64 module, u64 context, void* data, int how) {
  Address hole = tag(&fixed[HOLE]); Enter e(&hole);
  { Local<Object> x = local<Object>(exports); Local<Value> m = local<Value>(module);
    if (how == 1) ((node::addon_register_func)f)(x, m, data); else ((node::addon_context_register_func)f)(x, m, local<Context>(context), data); }
  e.done();
}
// Runs `f(a, b)` with room for handles.
OUT void vein_v8_plain(void (*f)(void*, void*), void* a, void* b) { Address hole = tag(&fixed[HOLE]); Enter e(&hole); f(a, b); e.done(); }

// An object nobody but weak handles knows is gone.
OUT void vein_v8_dead(u64 id, void* f0, void* f1) {
  auto i = iso->cells.find(id); if (i == iso->cells.end()) return; Cell* c = i->second; if (c->strong) return;
  std::vector<WeakCallbackInfo<void>> second; std::vector<WeakCallbackInfo<void>::Callback> then; void* fields[2] = { f0, f1 };
  Address hole = tag(&fixed[HOLE]); Enter e(&hole);
  while (Node* n = c->nodes) {
    c->nodes = n->next; c->weak--; n->bytes[3] = 0; n->next = nullptr;
    if (n->at) { *n->at = nullptr; delete n; continue; }
    WeakCallbackInfo<void>::Callback next = nullptr; void* data = n->data; void* none[2] = {}; n->v = 0;
    n->f(WeakCallbackInfo<void>(me(), data, n->type == WeakCallbackType::kInternalFields ? fields : none, &next));
    if (next) { WeakCallbackInfo<void>::Callback more = nullptr; next(WeakCallbackInfo<void>(me(), data, n->type == WeakCallbackType::kInternalFields ? fields : none, &more)); }
  }
  e.done(); free_(c);
}

namespace v8 {
bool V8::Initialize(int) { return true; } void V8::InitializePlatform(Platform*) {} bool V8::Dispose() { return true; } void V8::DisposePlatform() {}
namespace internal { Isolate* IsolateFromNeverReadOnlySpaceObject(Address) { return (Isolate*)iso; } bool ShouldThrowOnError(Isolate*) { return false; } }
namespace api_internal {
void ToLocalEmpty() { node::OnFatalError("v8::ToLocalChecked", "Empty MaybeLocal"); }
void FromJustIsNothing() { node::OnFatalError("v8::FromJust", "Maybe value is Nothing"); }
Address* GlobalizeReference(internal::Isolate*, Address v) { Node* n = new Node{}; n->v = hold(v); n->bytes[3] = NORMAL; return &n->v; }
Address* CopyGlobalReference(Address* from) { return GlobalizeReference(nullptr, *from); }
void MoveGlobalReference(Address** from, Address** to) { Node* n = (Node*)*from; if (n && n->at) n->at = to; }
static void unlink(Node* n) { Cell* c = cell(n->v); c->weak--; for (Node** p = &c->nodes; *p; p = &(*p)->next) if (*p == n) { *p = n->next; break; } }
void DisposeGlobal(Address* at) {
  if (!at) return; Node* n = (Node*)at;
  if (iso && n->v) { if (n->bytes[3] == WEAK) { Cell* c = cell(n->v); unlink(n); if (!c->strong && !c->weak) free_(c); } else drop(n->v); }
  delete n;
}
static void weaken(Node* n) {
  if (!heap(n->v) || cell(n->v)->code % 16 < OBJ) return; Cell* c = cell(n->v);
  if (n->bytes[3] == WEAK) return; n->bytes[3] = WEAK; n->next = c->nodes; c->nodes = n; c->weak++; drop(n->v);
}
void MakeWeak(Address* at, void* data, WeakCallbackInfo<void>::Callback f, WeakCallbackType type) { Node* n = (Node*)at; n->data = data; n->f = f; n->type = type; n->at = nullptr; weaken(n); }
void MakeWeak(Address** at) { Node* n = (Node*)*at; n->at = at; weaken(n); }
void* ClearWeak(Address* at) { Node* n = (Node*)at; void* d = n->data; if (n->bytes[3] == WEAK) { hold(n->v); unlink(n); n->bytes[3] = NORMAL; n->data = nullptr; n->at = nullptr; } return d; }
void AnnotateStrongRetainer(Address*, const char*) {}
}

HandleScope::HandleScope(Isolate* i) : i_isolate_((internal::Isolate*)i), prev_next_((Address*)iso->n), prev_limit_(nullptr) {}
HandleScope::~HandleScope() { cut((size_t)prev_next_); }
int HandleScope::NumberOfHandles(Isolate*) { return (int)iso->n; }
Address* HandleScope::CreateHandle(internal::Isolate*, Address v) { return slot(hold(v)); }
EscapableHandleScopeBase::EscapableHandleScopeBase(Isolate* i) : HandleScope((slot(tag(&fixed[HOLE])), i)) { size_t n = (size_t)prev_next_ - 1; escape_slot_ = &iso->blocks[n / BLOCK][n % BLOCK]; }
Address* EscapableHandleScopeBase::EscapeSlot(Address* v) { if (!v) return nullptr; *escape_slot_ = hold(*v); return escape_slot_; }
SealHandleScope::SealHandleScope(Isolate* i) : i_isolate_((internal::Isolate*)i) {} SealHandleScope::~SealHandleScope() {}

TryCatch::TryCatch(Isolate* i) : i_isolate_((internal::Isolate*)i), next_(iso->top), exception_(nullptr), message_obj_(nullptr), js_stack_comparable_address_(0), is_verbose_(false), can_continue_(true), capture_message_(true), rethrow_(false) { iso->top = this; }
TryCatch::~TryCatch() { iso->top = next_; Address e = (Address)exception_; if (rethrow_ && e) J(OP_raise, codeOf(e)); if (e) drop(e); }
bool TryCatch::HasCaught() const { return exception_ != nullptr; } bool TryCatch::CanContinue() const { return true; } bool TryCatch::HasTerminated() const { return false; }
Local<Value> TryCatch::ReThrow() { if (!exception_) return {}; rethrow_ = true; return Undefined(me()); }
Local<Value> TryCatch::Exception() const { return exception_ ? Local<Value>::FromSlot(slot(hold((Address)exception_))) : Local<Value>(); }
MaybeLocal<Value> TryCatch::StackTrace(Local<Context> c, Local<Value> e) { if (!e->IsObject()) return {}; return e.As<Object>()->Get(c, String::NewFromUtf8Literal(me(), "stack")); }
MaybeLocal<Value> TryCatch::StackTrace(Local<Context> c) const { return exception_ ? StackTrace(c, Exception()) : MaybeLocal<Value>(); }
void TryCatch::Reset() { if (exception_) drop((Address)exception_); exception_ = nullptr; rethrow_ = false; } void TryCatch::SetVerbose(bool v) { is_verbose_ = v; } bool TryCatch::IsVerbose() const { return is_verbose_; } void TryCatch::SetCaptureMessage(bool v) { capture_message_ = v; }
Local<Value> Exception::Error(Local<String> m, Local<Value> o) { return local<Value>(J(OP_error, 0, code(m), code(o))); } Local<Value> Exception::TypeError(Local<String> m, Local<Value> o) { return local<Value>(J(OP_error, 1, code(m), code(o))); }
Local<Value> Exception::RangeError(Local<String> m, Local<Value> o) { return local<Value>(J(OP_error, 2, code(m), code(o))); } Local<Value> Exception::SyntaxError(Local<String> m, Local<Value> o) { return local<Value>(J(OP_error, 3, code(m), code(o))); }
Local<Value> Exception::ReferenceError(Local<String> m, Local<Value> o) { return local<Value>(J(OP_error, 4, code(m), code(o))); }

// The isolate and its contexts.
Isolate* Isolate::GetCurrent() { return me(); } Isolate* Isolate::TryGetCurrent() { return me(); } bool Isolate::IsCurrent() const { return this == me(); }
void Isolate::Enter() {} void Isolate::Exit() {} bool Isolate::InContext() { return raw(OP_current, 1); }
Local<Context> Isolate::GetCurrentContext() { return maybe<Context>(raw(OP_current, 0)).FromMaybe(Local<Context>()); } Local<Context> Isolate::GetEnteredOrMicrotaskContext() { return GetCurrentContext(); }
Local<Value> Isolate::ThrowException(Local<Value> v) { J(OP_raise, code(v)); return Undefined(me()); }
void Isolate::RequestGarbageCollectionForTesting(GarbageCollectionType) { raw(OP_gc); } void Isolate::RequestGarbageCollectionForTesting(GarbageCollectionType, StackState) { raw(OP_gc); } void Isolate::LowMemoryNotification() { raw(OP_gc); }
int64_t Isolate::AdjustAmountOfExternalAllocatedMemory(int64_t n) { double d = (double)n; return (int64_t)raw(OP_memory, &d); }
bool Isolate::IsExecutionTerminating() { return false; } bool Isolate::IsDead() { return false; } bool Isolate::IsInUse() { return true; }
void Isolate::PerformMicrotaskCheckpoint() { raw(OP_gc, 1); }
HeapProfiler* Isolate::GetHeapProfiler() { return (HeapProfiler*)this; }
void Isolate::GetHeapStatistics(HeapStatistics* s) { raw(OP_stats); *(size_t*)&s->used_heap_size_ = (size_t)iso->num[0]; s->total_heap_size_ = (size_t)iso->num[0]; s->external_memory_ = (size_t)iso->num[1]; }
HeapStatistics::HeapStatistics() { memset((void*)this, 0, sizeof *this); }
void Locker::Initialize(Isolate*) {} Locker::~Locker() {} void Unlocker::Initialize(Isolate*) {} Unlocker::~Unlocker() {} bool Locker::IsLocked(Isolate*) { return true; }
Local<Context> Context::New(Isolate*, ExtensionConfiguration*, MaybeLocal<ObjectTemplate> t, MaybeLocal<Value>, DeserializeInternalFieldsCallback, MicrotaskQueue*, DeserializeContextDataCallback) { return local<Context>(J(OP_context, code(t.FromMaybe(Local<ObjectTemplate>())))); }
Isolate* Context::GetIsolate() { return me(); } void Context::Enter() { raw(OP_enter, self(this)); } void Context::Exit() { raw(OP_leave); } Local<Object> Context::Global() { return local<Object>(J(OP_global, self(this))); }
Local<Value> Context::SlowGetEmbedderData(int) { return Undefined(me()); }
void* Context::SlowGetAlignedPointerFromEmbedderData(int i) { return ((void**)((Address)cell(*(Address*)this)->slots - 1))[2 + i]; }
void Context::SetAlignedPointerInEmbedderData(int i, void* p) { if (i < 64) ((void**)((Address)cell(*(Address*)this)->slots - 1))[2 + i] = p; }
MaybeLocal<Script> Script::Compile(Local<Context> c, Local<String> s, ScriptOrigin* o) { return maybe<Script>(J(OP_compile, code(c), code(s), o ? code(o->ResourceName()) : (u64)FAIL, o ? o->LineOffset() : 0, o ? o->ColumnOffset() : 0)); }
MaybeLocal<Value> Script::Run(Local<Context> c) { return maybe<Value>(J(OP_run, self(this), code(c))); }

// Primitives.
Local<Number> Number::New(Isolate*, double v) { if (v == (int)v && !(v == 0 && signbit(v))) return Local<Number>::FromSlot(slot(I::IntToSmi((int)v))); return local<Number>(raw(OP_number, &v)); }
Local<Integer> Integer::New(Isolate*, int32_t v) { return Local<Integer>::FromSlot(slot(I::IntToSmi(v))); }
Local<Integer> Integer::NewFromUnsigned(Isolate* i, uint32_t v) { return Number::New(i, v).template UnsafeAs<Integer>(); }
static double num(const void* p) { Address a = *(const Address*)p; return heap(a) ? cell(a)->num : I::SmiValue(a); }
static int64_t whole(double d) { return isnan(d) ? 0 : d >= 9223372036854775808.0 ? INT64_MAX : d <= -9223372036854775808.0 ? INT64_MIN : (int64_t)d; }
static uint32_t wrap32(double d) { if (!isfinite(d)) return 0; d = fmod(trunc(d), 4294967296.0); if (d < 0) d += 4294967296.0; return (uint32_t)d; }
double Number::Value() const { return num(this); } int64_t Integer::Value() const { return whole(num(this)); } int32_t Int32::Value() const { return (int32_t)num(this); } uint32_t Uint32::Value() const { return (uint32_t)num(this); }
bool Boolean::Value() const { return self(this) == YES; }
MaybeLocal<String> String::NewFromUtf8(Isolate*, const char* p, NewStringType, int n) { size_t m = n < 0 ? strlen(p) : n; if (m > (size_t)kMaxLength) return {}; return maybe<String>(J(OP_string, p, m, 0)); }
Local<String> String::NewFromUtf8Literal(Isolate* i, const char* p, NewStringType t, int n) { return NewFromUtf8(i, p, t, n).ToLocalChecked(); }
MaybeLocal<String> String::NewFromOneByte(Isolate*, const uint8_t* p, NewStringType, int n) { size_t m = n < 0 ? strlen((const char*)p) : n; if (m > (size_t)kMaxLength) return {}; return maybe<String>(J(OP_string, p, m, 1)); }
MaybeLocal<String> String::NewFromTwoByte(Isolate*, const uint16_t* p, NewStringType, int n) { size_t m = n; if (n < 0) for (m = 0; p[m]; m++); if (m > (size_t)kMaxLength) return {}; return maybe<String>(J(OP_string, p, m, 2)); }
Local<String> String::Concat(Isolate*, Local<String> a, Local<String> b) { return local<String>(J(OP_string, code(a), code(b), 3)); }
MaybeLocal<String> String::NewExternalOneByte(Isolate* i, ExternalOneByteStringResource* r) { auto s = NewFromOneByte(i, (const uint8_t*)r->data(), NewStringType::kNormal, (int)r->length()); r->Dispose(); return s; }
MaybeLocal<String> String::NewExternalTwoByte(Isolate* i, ExternalStringResource* r) { auto s = NewFromTwoByte(i, r->data(), NewStringType::kNormal, (int)r->length()); r->Dispose(); return s; }
int String::Length() const { return (int)raw(OP_units, self(this), 0); } int String::Utf8Length(Isolate*) const { return (int)raw(OP_utf8, self(this), -1); }
bool String::IsExternal() const { return false; } bool String::IsExternalOneByte() const { return false; } bool String::IsExternalTwoByte() const { return false; } bool String::ContainsOnlyOneByte() const { return raw(OP_units, self(this), 1); } bool String::IsOneByte() const { return ContainsOnlyOneByte(); }
String::ExternalStringResourceBase* String::GetExternalStringResourceBaseSlow(Encoding* e) const { *e = ONE_BYTE_ENCODING; return nullptr; } String::ExternalStringResource* String::GetExternalStringResourceSlow() const { return nullptr; } const String::ExternalOneByteStringResource* String::GetExternalOneByteStringResource() const { return nullptr; }
int String::WriteUtf8(Isolate*, char* to, int n, int* chars, int how) const { int m = (int)raw(OP_utf8, self(this), n); raw(OP_copy, to); if (chars) *chars = (int)iso->num[1]; if (!(how & NO_NULL_TERMINATION) && (n < 0 || m < n)) to[m++] = 0; return m; }
int String::WriteOneByte(Isolate*, uint8_t* to, int from, int n, int how) const { int m = (int)raw(OP_units, self(this), 2, from, n); raw(OP_copy, to); if (!(how & NO_NULL_TERMINATION) && (n < 0 || m < n)) to[m] = 0; return m; }
int String::Write(Isolate*, uint16_t* to, int from, int n, int how) const { int m = (int)raw(OP_units, self(this), 3, from, n); raw(OP_copy, to); if (!(how & NO_NULL_TERMINATION) && (n < 0 || m < n)) to[m] = 0; return m; }
bool String::StringEquals(Local<String> s) const { return raw(OP_same, self(this), code(s), 0); }
String::Utf8Value::Utf8Value(Isolate*, Local<v8::Value> v) : str_(nullptr), length_(0) { if (v.IsEmpty()) return; TryCatch t(me()); u64 s = J(OP_to, code(v), 0); if (s % 16 == FAIL) return; Address a = mk(s); length_ = (int)raw(OP_utf8, s, -1); str_ = (char*)malloc(length_ + 1); raw(OP_copy, str_); str_[length_] = 0; drop(a); }
String::Utf8Value::~Utf8Value() { free(str_); }
String::Value::Value(Isolate*, Local<v8::Value> v) : str_(nullptr), length_(0) { if (v.IsEmpty()) return; TryCatch t(me()); u64 s = J(OP_to, code(v), 0); if (s % 16 == FAIL) return; Address a = mk(s); length_ = (int)raw(OP_units, s, 3, 0, -1); str_ = (uint16_t*)malloc(2 * length_ + 2); raw(OP_copy, str_); str_[length_] = 0; drop(a); }
String::Value::~Value() { free(str_); }
Local<Symbol> Symbol::New(Isolate*, Local<String> d) { return local<Symbol>(J(OP_symbol, code(d), 0)); } Local<Symbol> Symbol::For(Isolate*, Local<String> d) { return local<Symbol>(J(OP_symbol, code(d), 1)); }
Local<Private> Private::New(Isolate*, Local<String> d) { return local<Private>(J(OP_symbol, code(d), 2)); } Local<Private> Private::ForApi(Isolate*, Local<String> d) { return local<Private>(J(OP_symbol, code(d), 3)); }
Local<BigInt> BigInt::New(Isolate*, int64_t v) { return local<BigInt>(J(OP_bigint, &v, 1)); } Local<BigInt> BigInt::NewFromUnsigned(Isolate*, uint64_t v) { return local<BigInt>(J(OP_bigint, &v, 0)); }
int64_t BigInt::Int64Value(bool* ok) const { int64_t v; bool b = raw(OP_bigint, &v, 2, self(this)); if (ok) *ok = b; return v; } uint64_t BigInt::Uint64Value(bool* ok) const { uint64_t v; bool b = raw(OP_bigint, &v, 3, self(this)); if (ok) *ok = b; return v; }

// What a value is, and other kinds made of it.
static bool is(const void* p, const char* what) { return raw(OP_is, self(p), what); }
static int type(const void* p) { return self(p) % 16; }
bool Value::FullIsUndefined() const { return self(this) == UNDEF; } bool Value::FullIsNull() const { return self(this) == NIL; } bool Value::FullIsTrue() const { return self(this) == YES; } bool Value::FullIsFalse() const { return self(this) == NO; } bool Value::FullIsString() const { return type(this) == STR; }
bool Value::IsName() const { return type(this) == STR || type(this) == SYM; } bool Value::IsSymbol() const { return type(this) == SYM; } bool Value::IsFunction() const { return type(this) == FUN; } bool Value::IsObject() const { int t = type(this); return t == OBJ || t == FUN || t == EXT; }
bool Value::IsBigInt() const { return type(this) == BIG; } bool Value::IsBoolean() const { return self(this) == YES || self(this) == NO; } bool Value::IsNumber() const { return type(this) == SMI || type(this) == NUM; } bool Value::IsExternal() const { return type(this) == EXT; }
bool Value::IsInt32() const { return type(this) == SMI; } bool Value::IsUint32() const { if (!IsNumber()) return false; double d = num(this); return d >= 0 && d <= 4294967295.0 && d == (uint32_t)d && !(d == 0 && signbit(d)); }
#define IS(X) bool Value::Is##X() const { int t = type(this); return (t == OBJ || t == FUN) && is(this, #X); }
IS(Array) IS(Date) IS(ArgumentsObject) IS(BigIntObject) IS(BooleanObject) IS(NumberObject) IS(StringObject) IS(SymbolObject) IS(NativeError) IS(RegExp) IS(AsyncFunction) IS(GeneratorFunction) IS(GeneratorObject) IS(Promise) IS(Map) IS(Set) IS(MapIterator) IS(SetIterator) IS(WeakMap) IS(WeakSet)
IS(WeakRef) IS(ArrayBuffer) IS(ArrayBufferView) IS(TypedArray) IS(Uint8Array) IS(Uint8ClampedArray) IS(Int8Array) IS(Uint16Array) IS(Int16Array) IS(Uint32Array) IS(Int32Array) IS(Float32Array) IS(Float64Array) IS(BigInt64Array) IS(BigUint64Array) IS(DataView) IS(SharedArrayBuffer) IS(Proxy) IS(ModuleNamespaceObject)
MaybeLocal<String> Value::ToString(Local<Context>) const { return maybe<String>(J(OP_to, self(this), 0)); } MaybeLocal<String> Value::ToDetailString(Local<Context>) const { return maybe<String>(J(OP_to, self(this), 4)); } MaybeLocal<Number> Value::ToNumber(Local<Context>) const { return maybe<Number>(J(OP_to, self(this), 1)); }
MaybeLocal<Object> Value::ToObject(Local<Context>) const { return maybe<Object>(J(OP_to, self(this), 2)); } MaybeLocal<BigInt> Value::ToBigInt(Local<Context>) const { return maybe<BigInt>(J(OP_to, self(this), 3)); } Local<Boolean> Value::ToBoolean(Isolate* i) const { return Boolean::New(i, BooleanValue(i)); }
MaybeLocal<Integer> Value::ToInteger(Local<Context>) const { return maybe<Integer>(J(OP_to, self(this), 5)); } MaybeLocal<Int32> Value::ToInt32(Local<Context>) const { return maybe<Int32>(J(OP_to, self(this), 6)); } MaybeLocal<Uint32> Value::ToUint32(Local<Context>) const { return maybe<Uint32>(J(OP_to, self(this), 7)); }
bool Value::BooleanValue(Isolate*) const { return raw(OP_is, self(this), "true"); }
Maybe<double> Value::NumberValue(Local<Context>) const { if (IsNumber()) return Just(num(this)); u64 r = J(OP_to, self(this), 1); if (r % 16 == FAIL) return Nothing<double>(); Address a = mk(r); double d = num(&a); drop(a); return Just(d); }
Maybe<int64_t> Value::IntegerValue(Local<Context> c) const { double d; if (!NumberValue(c).To(&d)) return Nothing<int64_t>(); return Just(whole(d)); } Maybe<uint32_t> Value::Uint32Value(Local<Context> c) const { double d; if (!NumberValue(c).To(&d)) return Nothing<uint32_t>(); return Just(wrap32(d)); }
Maybe<int32_t> Value::Int32Value(Local<Context> c) const { double d; if (!NumberValue(c).To(&d)) return Nothing<int32_t>(); return Just((int32_t)wrap32(d)); }
static Maybe<bool> yes(u64 r) { return r % 16 == FAIL ? Nothing<bool>() : Just(r == YES); }
Maybe<bool> Value::Equals(Local<Context>, Local<Value> v) const { return yes(J(OP_same, self(this), code(v), 3)); } bool Value::StrictEquals(Local<Value> v) const { return raw(OP_same, self(this), code(v), 0); } bool Value::SameValue(Local<Value> v) const { return raw(OP_same, self(this), code(v), 1); }
Local<String> Value::TypeOf(Isolate*) { return local<String>(raw(OP_to, self(this), 8)); } Maybe<bool> Value::InstanceOf(Local<Context>, Local<Object> o) { return yes(J(OP_same, self(this), code(o), 2)); }

// Objects.
static u64 index(uint32_t i) { if (i <= 0x7fffffff) return smi((int)i); double d = i; return raw(OP_number, &d); }
Local<Object> Object::New(Isolate*) { return local<Object>(raw(OP_object, FAIL)); } Isolate* Object::GetIsolate() { return me(); }
Local<Object> Object::New(Isolate* i, Local<Value> proto, Local<Name>* k, Local<Value>* v, size_t n) { Local<Object> o = local<Object>(raw(OP_object, code(proto))); for (size_t j = 0; j < n; j++) J(OP_define, code(o), code(k[j]), code(v[j]), 0); return o; }
Maybe<bool> Object::Set(Local<Context>, Local<Value> k, Local<Value> v) { return yes(J(OP_set, self(this), code(k), code(v))); } Maybe<bool> Object::Set(Local<Context>, uint32_t i, Local<Value> v) { return yes(J(OP_set, self(this), index(i), code(v))); }
MaybeLocal<Value> Object::Get(Local<Context>, Local<Value> k) { return maybe<Value>(J(OP_get, self(this), code(k))); } MaybeLocal<Value> Object::Get(Local<Context>, uint32_t i) { return maybe<Value>(J(OP_get, self(this), index(i))); }
Maybe<bool> Object::Has(Local<Context>, Local<Value> k) { return yes(J(OP_has, self(this), code(k), 0)); } Maybe<bool> Object::Has(Local<Context>, uint32_t i) { return yes(J(OP_has, self(this), index(i), 0)); } Maybe<bool> Object::HasOwnProperty(Local<Context>, Local<Name> k) { return yes(J(OP_has, self(this), code(k), 1)); } Maybe<bool> Object::HasOwnProperty(Local<Context>, uint32_t i) { return yes(J(OP_has, self(this), index(i), 1)); }
Maybe<bool> Object::HasRealNamedProperty(Local<Context>, Local<Name> k) { return yes(J(OP_has, self(this), code(k), 1)); } MaybeLocal<Value> Object::GetRealNamedProperty(Local<Context> c, Local<Name> k) { return Has(c, k).FromMaybe(false) ? Get(c, k) : MaybeLocal<Value>(); }
Maybe<bool> Object::Delete(Local<Context>, Local<Value> k) { return yes(J(OP_del, self(this), code(k))); } Maybe<bool> Object::Delete(Local<Context>, uint32_t i) { return yes(J(OP_del, self(this), index(i))); }
Maybe<bool> Object::CreateDataProperty(Local<Context>, Local<Name> k, Local<Value> v) { return yes(J(OP_define, self(this), code(k), code(v), 0)); } Maybe<bool> Object::CreateDataProperty(Local<Context>, uint32_t i, Local<Value> v) { return yes(J(OP_define, self(this), index(i), code(v), 0)); } Maybe<bool> Object::DefineOwnProperty(Local<Context>, Local<Name> k, Local<Value> v, PropertyAttribute a) { return yes(J(OP_define, self(this), code(k), code(v), a)); }
void Object::SetAccessorProperty(Local<Name> k, Local<Function> g, Local<Function> s, PropertyAttribute a) { J(OP_tplgetset, self(this), code(k), code(g), code(s), a); }
Maybe<bool> Object::SetAccessor(Local<Context>, Local<Name> k, AccessorNameGetterCallback g, AccessorNameSetterCallback s, MaybeLocal<Value> d, AccessControl, PropertyAttribute a, SideEffectType, SideEffectType) { return yes(J(OP_tplaccessor, self(this), code(k), g, s, code(d.FromMaybe(Local<Value>())), a)); }
Maybe<bool> Object::SetNativeDataProperty(Local<Context>, Local<Name> k, AccessorNameGetterCallback g, AccessorNameSetterCallback s, Local<Value> d, PropertyAttribute a, SideEffectType, SideEffectType) { return yes(J(OP_tplaccessor, self(this), code(k), g, s, code(d), a)); }
Maybe<bool> Object::HasPrivate(Local<Context>, Local<Private> k) { return yes(J(OP_has, self(this), code(k), 1)); } Maybe<bool> Object::SetPrivate(Local<Context>, Local<Private> k, Local<Value> v) { return yes(J(OP_define, self(this), code(k), code(v), DontEnum)); } Maybe<bool> Object::DeletePrivate(Local<Context>, Local<Private> k) { return yes(J(OP_del, self(this), code(k))); } MaybeLocal<Value> Object::GetPrivate(Local<Context>, Local<Private> k) { return maybe<Value>(J(OP_get, self(this), code(k))); }
MaybeLocal<Array> Object::GetPropertyNames(Local<Context>) { return maybe<Array>(J(OP_keys, self(this), 1, ONLY_ENUMERABLE | SKIP_SYMBOLS, 0)); } MaybeLocal<Array> Object::GetPropertyNames(Local<Context>, KeyCollectionMode m, PropertyFilter f, IndexFilter i, KeyConversionMode c) { return maybe<Array>(J(OP_keys, self(this), m == KeyCollectionMode::kIncludePrototypes, f, c == KeyConversionMode::kConvertToString, i == IndexFilter::kSkipIndices)); }
MaybeLocal<Array> Object::GetOwnPropertyNames(Local<Context>) { return maybe<Array>(J(OP_keys, self(this), 0, ONLY_ENUMERABLE | SKIP_SYMBOLS, 0)); } MaybeLocal<Array> Object::GetOwnPropertyNames(Local<Context>, PropertyFilter f, KeyConversionMode c) { return maybe<Array>(J(OP_keys, self(this), 0, f, c == KeyConversionMode::kConvertToString)); }
Local<Value> Object::GetPrototype() { return local<Value>(J(OP_proto, self(this))); } Maybe<bool> Object::SetPrototype(Local<Context>, Local<Value> v) { return yes(J(OP_setproto, self(this), code(v))); }
Local<String> Object::GetConstructorName() { return local<String>(J(OP_name, self(this), 1)); } MaybeLocal<String> Object::ObjectProtoToString(Local<Context>) { return maybe<String>(J(OP_name, self(this), 2)); } int Object::GetIdentityHash() { return (int)raw(OP_hash, self(this)); } Local<Object> Object::Clone() { return local<Object>(J(OP_clone, self(this))); }
int Object::InternalFieldCount() const { return (int)raw(OP_fields, self(this)); } Local<Data> Object::SlowGetInternalField(int i) { return local<Data>(raw(OP_field, self(this), i)); } void Object::SetInternalField(int i, Local<Data> v) { raw(OP_setfield, self(this), i, code(v)); }
void Object::SetAlignedPointerInInternalField(int i, void* p) { raw(OP_setpointer, self(this), i, p); } void Object::SetAlignedPointerInInternalFields(int n, int at[], void* p[]) { for (int i = 0; i < n; i++) SetAlignedPointerInInternalField(at[i], p[i]); }
void* Object::SlowGetAlignedPointerFromInternalField(int i) { return (void*)raw(OP_pointer, self(this), i); } void* Object::SlowGetAlignedPointerFromInternalField(Isolate*, int i) { return (void*)raw(OP_pointer, self(this), i); }
MaybeLocal<Context> Object::GetCreationContext() { return me()->GetCurrentContext(); } Local<Context> Object::GetCreationContextChecked() { return me()->GetCurrentContext(); } bool Object::IsCallable() const { return type(this) == FUN; } bool Object::IsConstructor() const { return is(this, "Constructor"); }
MaybeLocal<Value> Object::CallAsFunction(Local<Context>, Local<Value> r, int n, Local<Value> v[]) { List l(n, v); return maybe<Value>(J(OP_call, self(this), code(r), n, l.p)); } MaybeLocal<Value> Object::CallAsConstructor(Local<Context>, int n, Local<Value> v[]) { List l(n, v); return maybe<Value>(J(OP_construct, self(this), n, l.p)); }
Local<Array> Array::New(Isolate*, int n) { return local<Array>(raw(OP_array, n < 0 ? 0 : n, 0)); } Local<Array> Array::New(Isolate*, Local<Value>* v, size_t n) { List l((int)n, v); return local<Array>(raw(OP_array, n, l.p)); } uint32_t Array::Length() const { return (uint32_t)raw(OP_length, self(this)); }
MaybeLocal<Value> Function::Call(Local<Context>, Local<Value> r, int n, Local<Value> v[]) { List l(n, v); return maybe<Value>(J(OP_call, self(this), code(r), n, l.p)); } MaybeLocal<Object> Function::NewInstance(Local<Context>, int n, Local<Value> v[]) const { List l(n, v); return maybe<Object>(J(OP_construct, self(this), n, l.p)); }
MaybeLocal<Object> Function::NewInstanceWithSideEffectType(Local<Context> c, int n, Local<Value> v[], SideEffectType) const { return NewInstance(c, n, v); } void Function::SetName(Local<String> s) { J(OP_setname, self(this), code(s)); } Local<Value> Function::GetName() const { return local<Value>(J(OP_name, self(this), 0)); }
MaybeLocal<Function> Function::New(Local<Context> c, FunctionCallback f, Local<Value> d, int n, ConstructorBehavior b, SideEffectType) { u64 t = J(OP_fun, f, code(d), FAIL, n, b == ConstructorBehavior::kThrow); Address a = mk(t); u64 r = J(OP_tplfun, t); auto x = maybe<Function>(r); drop(a); return x; }
Local<External> External::New(Isolate*, void* p) { return local<External>(raw(OP_external, p)); } void* External::Value() const { return (void*)raw(OP_at, self(this)); }
MaybeLocal<Value> Date::New(Local<Context>, double v) { return maybe<Value>(raw(OP_date, FAIL, &v)); } double Date::ValueOf() const { raw(OP_date, self(this), 0); return iso->num[0]; }
MaybeLocal<Promise::Resolver> Promise::Resolver::New(Local<Context>) { return maybe<Resolver>(raw(OP_promise)); } Local<Promise> Promise::Resolver::GetPromise() { return local<Promise>(raw(OP_promised, self(this))); } Maybe<bool> Promise::Resolver::Resolve(Local<Context>, Local<Value> v) { return yes(J(OP_resolve, self(this), code(v), 0)); } Maybe<bool> Promise::Resolver::Reject(Local<Context>, Local<Value> v) { return yes(J(OP_resolve, self(this), code(v), 1)); }
Promise::PromiseState Promise::State() { return (PromiseState)raw(OP_promiseState, self(this)); } Local<Value> Promise::Result() { raw(OP_promiseState, self(this)); return local<Value>((u64)iso->num[1]); }
MaybeLocal<Value> JSON::Parse(Local<Context>, Local<String> s) { return maybe<Value>(J(OP_json, code(s), 0)); } MaybeLocal<String> JSON::Stringify(Local<Context>, Local<Value> v, Local<String> gap) { return maybe<String>(J(OP_json, code(v), 1, code(gap))); }

// Templates.
Local<FunctionTemplate> FunctionTemplate::New(Isolate*, FunctionCallback f, Local<Value> d, Local<Signature> s, int n, ConstructorBehavior b, SideEffectType, const CFunction*, uint16_t, uint16_t, uint16_t) { return local<FunctionTemplate>(raw(OP_fun, f, code(d), code(s), n, b == ConstructorBehavior::kThrow)); }
MaybeLocal<Function> FunctionTemplate::GetFunction(Local<Context>) { return maybe<Function>(J(OP_tplfun, self(this))); } Local<ObjectTemplate> FunctionTemplate::InstanceTemplate() { return local<ObjectTemplate>(raw(OP_inst, self(this))); } Local<ObjectTemplate> FunctionTemplate::PrototypeTemplate() { return local<ObjectTemplate>(raw(OP_prototype, self(this), 0)); }
void FunctionTemplate::SetClassName(Local<String> s) { raw(OP_classname, self(this), code(s)); } void FunctionTemplate::Inherit(Local<FunctionTemplate> p) { raw(OP_inherit, self(this), code(p)); } bool FunctionTemplate::HasInstance(Local<Value> v) { return raw(OP_instance, self(this), code(v)); } void FunctionTemplate::SetLength(int n) { raw(OP_classname, self(this), smi(n)); } void FunctionTemplate::RemovePrototype() { raw(OP_prototype, self(this), 1); } void FunctionTemplate::ReadOnlyPrototype() {}
void FunctionTemplate::SetCallHandler(FunctionCallback f, Local<Value> d, SideEffectType, const MemorySpan<const CFunction>&) { raw(OP_setargs, self(this), f, code(d)); }
void Template::Set(Local<Name> k, Local<Data> v, PropertyAttribute a) { raw(OP_tplset, self(this), code(k), code(v), a); } void Template::SetAccessorProperty(Local<Name> k, Local<FunctionTemplate> g, Local<FunctionTemplate> s, PropertyAttribute a) { raw(OP_tplgetset, self(this), code(k), code(g), code(s), a); }
void Template::SetNativeDataProperty(Local<Name> k, AccessorNameGetterCallback g, AccessorNameSetterCallback s, Local<Value> d, PropertyAttribute a, SideEffectType, SideEffectType) { raw(OP_tplaccessor, self(this), code(k), g, s, code(d), a); } void ObjectTemplate::SetAccessor(Local<Name> k, AccessorNameGetterCallback g, AccessorNameSetterCallback s, Local<Value> d, PropertyAttribute a, SideEffectType, SideEffectType) { raw(OP_tplaccessor, self(this), code(k), g, s, code(d), a); }
Local<ObjectTemplate> ObjectTemplate::New(Isolate*, Local<FunctionTemplate> f) { return local<ObjectTemplate>(raw(OP_objtpl, code(f))); } MaybeLocal<Object> ObjectTemplate::NewInstance(Local<Context>) { return maybe<Object>(J(OP_make, self(this))); } int ObjectTemplate::InternalFieldCount() const { return (int)raw(OP_count, self(this), -1); } void ObjectTemplate::SetInternalFieldCount(int n) { raw(OP_count, self(this), n); }
Local<Signature> Signature::New(Isolate*, Local<FunctionTemplate> f) { return local<Signature>(raw(OP_signature, code(f))); }

// Memory.
struct Store { void* data; size_t n; BackingStore::DeleterCallback f; void* with; Address* keeps; Iso* of; bool shared; };
static BackingStore* store(void* p, size_t n, BackingStore::DeleterCallback f, void* with, bool shared, Address* keeps = nullptr) { Store* s = (Store*)::operator new(sizeof(Store)); *s = { p, n, f, with, keeps, iso, shared }; return (BackingStore*)s; }
static void freed(void* p, size_t, void*) { free(p); }
BackingStore::~BackingStore() { Store* s = (Store*)this; if (s->f) s->f(s->data, s->n, s->with); if (s->keeps && s->of == iso) api_internal::DisposeGlobal(s->keeps); }
void* BackingStore::Data() const { return ((Store*)this)->data; } size_t BackingStore::ByteLength() const { return ((Store*)this)->n; } size_t BackingStore::MaxByteLength() const { return ((Store*)this)->n; } bool BackingStore::IsShared() const { return ((Store*)this)->shared; } bool BackingStore::IsResizableByUserJavaScript() const { return false; } void BackingStore::EmptyDeleter(void*, size_t, void*) {}
static std::shared_ptr<BackingStore> storeOf(const void* p, bool shared) { raw(OP_store, self(p)); return std::shared_ptr<BackingStore>(store((void*)(u64)iso->num[0], (size_t)iso->num[1], nullptr, nullptr, shared, api_internal::GlobalizeReference(nullptr, *(const Address*)p))); }
static u64 over(std::shared_ptr<BackingStore> b, bool shared) { void* d = b->Data(); size_t n = b->ByteLength(); return J(OP_over, d, n, shared, new std::shared_ptr<BackingStore>(std::move(b))); }
OUT void vein_v8_unhold(std::shared_ptr<BackingStore>* p) { delete p; }
std::shared_ptr<BackingStore> ArrayBuffer::GetBackingStore() { return storeOf(this, false); } std::shared_ptr<BackingStore> SharedArrayBuffer::GetBackingStore() { return storeOf(this, true); }
std::unique_ptr<BackingStore> ArrayBuffer::NewBackingStore(void* p, size_t n, BackingStore::DeleterCallback f, void* with) { return std::unique_ptr<BackingStore>(store(p, n, f, with, false)); } std::unique_ptr<BackingStore> ArrayBuffer::NewBackingStore(Isolate*, size_t n) { return std::unique_ptr<BackingStore>(store(calloc(n ? n : 1, 1), n, freed, nullptr, false)); }
std::unique_ptr<BackingStore> SharedArrayBuffer::NewBackingStore(void* p, size_t n, BackingStore::DeleterCallback f, void* with) { return std::unique_ptr<BackingStore>(store(p, n, f, with, true)); } std::unique_ptr<BackingStore> SharedArrayBuffer::NewBackingStore(Isolate*, size_t n) { return std::unique_ptr<BackingStore>(store(calloc(n ? n : 1, 1), n, freed, nullptr, true)); }
Local<ArrayBuffer> ArrayBuffer::New(Isolate*, std::shared_ptr<BackingStore> b) { return local<ArrayBuffer>(over(std::move(b), false)); } Local<SharedArrayBuffer> SharedArrayBuffer::New(Isolate*, std::shared_ptr<BackingStore> b) { return local<SharedArrayBuffer>(over(std::move(b), true)); }
Local<ArrayBuffer> ArrayBuffer::New(Isolate*, size_t n) { return local<ArrayBuffer>(J(OP_view, 100, FAIL, 0, n)); } Local<SharedArrayBuffer> SharedArrayBuffer::New(Isolate*, size_t n) { return local<SharedArrayBuffer>(J(OP_view, 101, FAIL, 0, n)); }
void* ArrayBuffer::Data() const { raw(OP_store, self(this)); return (void*)(u64)iso->num[0]; } size_t ArrayBuffer::ByteLength() const { raw(OP_store, self(this)); return (size_t)iso->num[1]; } void* SharedArrayBuffer::Data() const { raw(OP_store, self(this)); return (void*)(u64)iso->num[0]; } size_t SharedArrayBuffer::ByteLength() const { raw(OP_store, self(this)); return (size_t)iso->num[1]; }
bool ArrayBuffer::IsDetachable() const { return true; } bool ArrayBuffer::WasDetached() const { return raw(OP_detach, self(this), 1) == YES; } Maybe<bool> ArrayBuffer::Detach(Local<v8::Value>) { return yes(J(OP_detach, self(this), 0)); } void ArrayBuffer::Detach() { J(OP_detach, self(this), 0); }
Local<ArrayBuffer> ArrayBufferView::Buffer() { return local<ArrayBuffer>(raw(OP_viewinfo, self(this))); } size_t ArrayBufferView::ByteOffset() { raw(OP_viewinfo, self(this), 1); return (size_t)iso->num[0]; } size_t ArrayBufferView::ByteLength() { raw(OP_viewinfo, self(this), 1); return (size_t)iso->num[1]; } bool ArrayBufferView::HasBuffer() const { return true; }
size_t ArrayBufferView::CopyContents(void* to, size_t n) { raw(OP_viewinfo, self(this), 1); size_t m = std::min(n, (size_t)iso->num[1]); memcpy(to, (void*)(u64)iso->num[2], m); return m; } size_t TypedArray::Length() { raw(OP_viewinfo, self(this), 1); return (size_t)iso->num[3]; }
#define VIEW(T, i) Local<T> T::New(Local<ArrayBuffer> b, size_t from, size_t n) { return local<T>(J(OP_view, i, code(b), from, n)); } Local<T> T::New(Local<SharedArrayBuffer> b, size_t from, size_t n) { return local<T>(J(OP_view, i, code(b), from, n)); }
VIEW(Int8Array, 0) VIEW(Uint8Array, 1) VIEW(Uint8ClampedArray, 2) VIEW(Int16Array, 3) VIEW(Uint16Array, 4) VIEW(Int32Array, 5) VIEW(Uint32Array, 6) VIEW(Float32Array, 7) VIEW(Float64Array, 8) VIEW(BigInt64Array, 9) VIEW(BigUint64Array, 10) VIEW(DataView, 11)

// The picture of the heap, as text.
struct Shot { char* p; size_t n; };
const HeapSnapshot* HeapProfiler::TakeHeapSnapshot(const HeapSnapshotOptions&) { Shot* s = new Shot; s->n = raw(OP_snapshot); s->p = (char*)malloc(s->n); raw(OP_copy, s->p); return (HeapSnapshot*)s; }
const HeapSnapshot* HeapProfiler::TakeHeapSnapshot(ActivityControl*, ObjectNameResolver*, bool, bool) { return TakeHeapSnapshot(HeapSnapshotOptions()); }
void HeapSnapshot::Delete() { Shot* s = (Shot*)this; free(s->p); delete s; }
void HeapSnapshot::Serialize(OutputStream* o, SerializationFormat) const { Shot* s = (Shot*)this; size_t k = o->GetChunkSize(); for (size_t i = 0; i < s->n; i += k) if (o->WriteAsciiChunk(s->p + i, (int)std::min(k, s->n - i)) == OutputStream::kAbort) return; o->EndOfStream(); }

// Objects of C++ that are collected with those of JavaScript.
CppHeap* Isolate::GetCppHeap() const { return (CppHeap*)this; } cppgc::AllocationHandle& CppHeap::GetAllocationHandle() { return *(cppgc::AllocationHandle*)this; } WrapperDescriptor CppHeap::wrapper_descriptor() const { return WrapperDescriptor(0, 1, 0x90de); }
}
struct Kind { cppgc::TraceCallback trace; cppgc::internal::FinalizationCallback end; };
static std::vector<Kind> kinds(1); static uv_once_t once = UV_ONCE_INIT; static uv_mutex_t kindsLock;
struct Head { u64 kind; uint8_t before[8]; };
namespace cppgc::internal {
GCInfoIndex EnsureGCInfoIndexTrait::EnsureGCInfoIndex(std::atomic<uint16_t>& at, TraceCallback t, FinalizationCallback f) { uv_once(&once, [] { uv_mutex_init(&kindsLock); }); uv_mutex_lock(&kindsLock); if (!at) { kinds.push_back({ t, f }); at = (uint16_t)(kinds.size() - 1); } uv_mutex_unlock(&kindsLock); return at; }
GCInfoIndex EnsureGCInfoIndexTrait::EnsureGCInfoIndex(std::atomic<uint16_t>& at, TraceCallback t) { return EnsureGCInfoIndex(at, t, (FinalizationCallback)nullptr); }
GCInfoIndex EnsureGCInfoIndexTrait::EnsureGCInfoIndex(std::atomic<uint16_t>& at, TraceCallback t, FinalizationCallback f, NameCallback) { return EnsureGCInfoIndex(at, t, f); }
GCInfoIndex EnsureGCInfoIndexTrait::EnsureGCInfoIndex(std::atomic<uint16_t>& at, TraceCallback t, NameCallback) { return EnsureGCInfoIndex(at, t, (FinalizationCallback)nullptr); }
void* MakeGarbageCollectedTraitInternal::Allocate(cppgc::AllocationHandle&, size_t n, GCInfoIndex i) { Head* h = (Head*)calloc(1, sizeof(Head) + n); h->kind = i; return h + 1; }
}
struct Follow : cppgc::Visitor { Follow() : cppgc::Visitor(*(Key*)this) {} };
OUT void vein_v8_follow(void* p) { alignas(16) char v[64] = {}; cppgc::Visitor* f = new (v) Follow(); auto t = kinds[((Head*)p)[-1].kind].trace; if (t) t(f, p); }
OUT void vein_v8_collected(void* p) { auto f = kinds[((Head*)p)[-1].kind].end; if (f) f(p); free((Head*)p - 1); }

// Node's own.
namespace node {
class InternalCallbackScope { public: u64 id; };
struct ACHHandle { u64 id; };
static Environment* env() { return (Environment*)iso; }
Environment* GetCurrentEnvironment(Local<Context> c) { if (!raw(OP_ofnode, code(c))) return nullptr; if (!iso->bell) raw(OP_interrupt); return env(); }
OUT void vein_v8_bell(int* bell, uv_async_t* wake) { iso->bell = bell; iso->wake = wake; }
void RequestInterrupt(Environment* e, void (*f)(void*), void* a) { Iso* s = (Iso*)e; uv_mutex_lock(&s->lock); s->asked.push_back({ f, a }); uv_mutex_unlock(&s->lock); __atomic_store_n(s->bell, 1, __ATOMIC_SEQ_CST); uv_async_send(s->wake); }
OUT void vein_v8_answer() { for (;;) { uv_mutex_lock(&iso->lock); auto l = std::move(iso->asked); iso->asked.clear(); uv_mutex_unlock(&iso->lock); if (l.empty()) return; for (auto& x : l) { Scope s; x.first(x.second); } } }
// Another environment: a thread that runs the program given, for which this one waits.
// Where there is no engine yet this is a program that has Node as a part; then the engine runs here, from the first turn of the
// loop to the last, and what is loaded only is remembered.
struct Other { v8::Global<Context> context; u64 id = 0; bool alone = false, building = false, bare = false; std::vector<std::string> args, exec; std::string code; int from = -1, to = -1; };
struct CommonEnvironmentSetup::Impl { Other o; };
#define ONE(n) +1
static constexpr int COUNT = 0 OPS(ONE);
struct SnapshotData { std::vector<char> b; };
static bool noOptions = false;
static u64 nothing(...) { return 0; }
static void standIn() {
  if (iso) return; static thread_local u64 (*table[COUNT])(...); static thread_local double num[8], drops[64]; for (auto& f : table) f = nothing;
  vein_v8_begin(table, num, drops, 32); iso->alone = true;
}
static int memory(const std::vector<char>* b) { int fd = memfd_create("snapshot", 0); for (size_t at = 0; b && at < b->size();) { ssize_t n = write(fd, b->data() + at, b->size() - at); if (n <= 0) abort(); at += n; } return fd; }
static std::string quoted(const std::string& s) { std::string r = "\""; char b[8]; for (unsigned char c : s) if (c < 32 || c == '"' || c == '\\') { snprintf(b, 8, "\\u%04x", c); r += b; } else r += c; return r + "\""; }
static int runAlone(Other* o) {
  Dl_info i; dladdr((void*)runAlone, &i); char path[4096], exe[4096]; if (!realpath(i.dli_fname, path) || !realpath("/proc/self/exe", exe)) abort();
  std::string home = path; for (int k = 0; k < 2; k++) home.resize(home.rfind('/'));
  void* lib = dlopen((home + "/libs/libvein-engine.so").c_str(), RTLD_NOW | RTLD_GLOBAL); if (!lib) { fprintf(stderr, "%s\n", dlerror()); abort(); }
  std::string job = "{\"noOptions\":" + std::string(noOptions ? "true" : "false") + ",\"code\":" + quoted(o->code);
  if (o->building) job += ",\"build\":\"/proc/self/fd/" + std::to_string(o->to = memory(nullptr)) + "\",\"withoutCodeCache\":" + (o->bare ? "true" : "false"); else if (o->from >= 0) job += ",\"from\":\"/proc/self/fd/" + std::to_string(o->from) + "\"";
  job += "}"; std::vector<const char*> words = { exe }; for (auto& s : o->exec) words.push_back(s.c_str()); words.push_back("--"); for (size_t k = 1; k < o->args.size(); k++) words.push_back(o->args[k].c_str());
  Iso* mine = iso; iso = nullptr; int code = (int)((u64 (*)(u64, const char**, const char*, const char*))dlsym(lib, "vein_node"))(words.size(), words.data(), home.c_str(), job.c_str()); iso = mine; return code;
}
CommonEnvironmentSetup::CommonEnvironmentSetup(MultiIsolatePlatform*, std::vector<std::string>*, std::function<Environment*(const CommonEnvironmentSetup*)> f) : impl_(new Impl) { standIn(); impl_->o.alone = iso->alone; Scope s; impl_->o.context.Reset(me(), Context::New(me())); f(this); }
CommonEnvironmentSetup::CommonEnvironmentSetup(MultiIsolatePlatform* p, std::vector<std::string>* e, const EmbedderSnapshotData* d, uint32_t flags, std::function<Environment*(const CommonEnvironmentSetup*)> f, const SnapshotConfig* c) : CommonEnvironmentSetup(p, e, f) {
  if (!impl_->o.alone) OnFatalError("node::CommonEnvironmentSetup", "Snapshots are for programs that Node is a part of"); if (d) impl_->o.from = memory(&d->impl_->b); impl_->o.building = flags & kIsForSnapshotting; impl_->o.bare = c && ((uint32_t)c->flags & (uint32_t)SnapshotFlags::kWithoutCodeCache);
}
std::unique_ptr<CommonEnvironmentSetup> CommonEnvironmentSetup::CreateForSnapshotting(MultiIsolatePlatform* p, std::vector<std::string>* e, const std::vector<std::string>& args, const std::vector<std::string>& exec, const SnapshotConfig& c) {
  return std::unique_ptr<CommonEnvironmentSetup>(new CommonEnvironmentSetup(p, e, nullptr, kIsForSnapshotting, [&](const CommonEnvironmentSetup* s) { return CreateEnvironment(s->isolate_data(), s->context(), args, exec, EnvironmentFlags::kDefaultFlags, {}, nullptr); }, &c));
}
EmbedderSnapshotData::Pointer CommonEnvironmentSetup::CreateSnapshot() { int fd = impl_->o.to; if (fd < 0) return nullptr; auto d = new SnapshotData; d->b.resize(lseek(fd, 0, SEEK_END)); if (pread(fd, d->b.data(), d->b.size(), 0) != (ssize_t)d->b.size() || d->b.empty()) { delete d; return nullptr; } return EmbedderSnapshotData::Pointer(new EmbedderSnapshotData(d, true)); }
EmbedderSnapshotData::EmbedderSnapshotData(const SnapshotData* d, bool own) : impl_(d), owns_impl_(own) {}
void EmbedderSnapshotData::DeleteSnapshotData::operator()(const EmbedderSnapshotData* d) const { if (d->owns_impl_) delete d->impl_; delete d; }
EmbedderSnapshotData::Pointer EmbedderSnapshotData::FromBlob(std::string_view s) { if (!s.starts_with("vein snapshot")) return nullptr; return Pointer(new EmbedderSnapshotData(new SnapshotData{ std::vector<char>(s.begin(), s.end()) }, true)); }
EmbedderSnapshotData::Pointer EmbedderSnapshotData::FromBlob(const std::vector<char>& b) { return FromBlob(std::string_view(b.data(), b.size())); }
EmbedderSnapshotData::Pointer EmbedderSnapshotData::FromFile(FILE* f) { std::vector<char> b; char part[65536]; for (size_t n; (n = fread(part, 1, sizeof part, f)) > 0;) b.insert(b.end(), part, part + n); return FromBlob(b); }
void EmbedderSnapshotData::ToFile(FILE* f) const { if (fwrite(impl_->b.data(), impl_->b.size(), 1, f) != 1) abort(); } std::vector<char> EmbedderSnapshotData::ToBlob() const { return impl_->b; } bool EmbedderSnapshotData::CanUseCustomSnapshotPerIsolate() { return false; }
std::string GetAnonymousMainPath() { return "__node_anonymous_main"; }
class Result : public InitializationResult { public: std::vector<std::string> a, x, e; int code = 0; bool over = false; MultiIsolatePlatform* p = nullptr;
  int exit_code() const override { return code; } bool early_return() const override { return over; } const std::vector<std::string>& args() const override { return a; } const std::vector<std::string>& exec_args() const override { return x; } const std::vector<std::string>& errors() const override { return e; } MultiIsolatePlatform* platform() const override { return p; } };
struct OwnPlatform : MultiIsolatePlatform {
  bool FlushForegroundTasks(Isolate*) override { return false; } void DrainTasks(Isolate*) override {} void RegisterIsolate(Isolate*, uv_loop_s*) override {} void RegisterIsolate(Isolate*, IsolatePlatformDelegate*) override {} void UnregisterIsolate(Isolate*) override {} void AddIsolateFinishedCallback(Isolate*, void (*f)(void*), void* d) override { f(d); }
  PageAllocator* GetPageAllocator() override { return nullptr; } int NumberOfWorkerThreads() override { return 0; } std::shared_ptr<TaskRunner> GetForegroundTaskRunner(Isolate*, TaskPriority) override { return nullptr; } double MonotonicallyIncreasingTime() override { return uv_hrtime() / 1e9; } double CurrentClockTimeMillis() override { return time(nullptr) * 1e3; } TracingController* GetTracingController() override { static TracingController c; return &c; }
  std::unique_ptr<JobHandle> CreateJobImpl(TaskPriority, std::unique_ptr<JobTask>, const SourceLocation&) override { return nullptr; } void PostTaskOnWorkerThreadImpl(TaskPriority, std::unique_ptr<Task>, const SourceLocation&) override {} void PostDelayedTaskOnWorkerThreadImpl(TaskPriority, std::unique_ptr<Task>, double, const SourceLocation&) override {}
};
std::unique_ptr<MultiIsolatePlatform> MultiIsolatePlatform::Create(int, TracingController*, PageAllocator*) { return std::make_unique<OwnPlatform>(); }
// Node's own options stand before the first word that is none.
std::shared_ptr<InitializationResult> InitializeOncePerProcess(const std::vector<std::string>& args, ProcessInitializationFlags::Flags flags) {
  auto r = std::make_shared<Result>(); size_t k = 1; noOptions = flags & ProcessInitializationFlags::kDisableNodeOptionsEnv; if (!args.empty()) r->a.push_back(args[0]);
  for (; k < args.size() && args[k].size() > 1 && args[k][0] == '-'; k++) { if (args[k] == "--") { k++; break; } r->x.push_back(args[k]); } for (; k < args.size(); k++) r->a.push_back(args[k]);
  if (noOptions && getenv("NODE_REPL_EXTERNAL_MODULE")) { r->e.push_back("NODE_REPL_EXTERNAL_MODULE can't be used with kDisableNodeOptionsEnv"); r->code = 9; r->over = true; }
  if (!(flags & ProcessInitializationFlags::kNoInitializeNodeV8Platform)) r->p = MultiIsolatePlatform::Create(4).release(); return r;
}
void TearDownOncePerProcess() {}
CommonEnvironmentSetup::~CommonEnvironmentSetup() { delete impl_; }
Isolate* CommonEnvironmentSetup::isolate() const { return me(); } IsolateData* CommonEnvironmentSetup::isolate_data() const { return (IsolateData*)impl_; } Environment* CommonEnvironmentSetup::env() const { return (Environment*)&impl_->o; } Local<Context> CommonEnvironmentSetup::context() const { return impl_->o.context.Get(me()); }
Environment* CreateEnvironment(IsolateData* d, Local<Context>, const std::vector<std::string>& args, const std::vector<std::string>& exec, EnvironmentFlags::Flags, ThreadId, std::unique_ptr<InspectorParentHandle>) { Other* o = (Other*)d; o->args = args; o->exec = exec; return (Environment*)d; }
MaybeLocal<Value> LoadEnvironment(Environment* e, std::string_view p, EmbedderPreloadCallback) { Other* o = (Other*)e; if (o->alone) { o->code = p; return Undefined(me()); } u64 r = J(OP_envload, code(o->context.Get(me())), p.data(), p.size()); if (r % 16 == FAIL) return {}; o->id = r / 16; return Undefined(me()); }
MaybeLocal<Value> LoadEnvironment(Environment* e, StartExecutionCallback f, EmbedderPreloadCallback) { if (f || !((Other*)e)->alone) OnFatalError("node::LoadEnvironment", "Only a program's text can be loaded"); return Undefined(me()); }
Maybe<int> SpinEventLoop(Environment* e) { if (((Other*)e)->alone) return Just(runAlone((Other*)e)); return Just((int)raw(OP_envnew, ((Other*)e)->id)); } int Stop(Environment*, StopFlags::Flags) { return 0; } int Stop(Environment*) { return 0; }
uv_loop_t* GetCurrentEventLoop(Isolate*) { return (uv_loop_t*)raw(OP_loop); }
[[noreturn]] void OnFatalError(const char* where, const char* what) { void (*f)(const char*, size_t, const char*, size_t) = (decltype(f))dlsym(RTLD_DEFAULT, "napi_fatal_error"); if (iso) raw(OP_fatal, FAIL, where, what); if (f) f(where, -1, what, -1); abort(); }
void FatalException(Isolate*, const TryCatch& t) { if (t.IsVerbose()) return; Scope s; raw(OP_fatal, code(t.Exception())); }
static MaybeLocal<Value> made(Local<Object> o, u64 f, int n, Local<Value>* v, async_context c) { List l(n, v); iso->num[2] = c.async_id; iso->num[3] = c.trigger_async_id; u64 r = J(OP_make_callback, code(o), f, n, l.p, iso->top && !iso->top->is_verbose_); if (r % 16 == FAIL && iso->num[4] == 0) return Undefined(me()); return maybe<Value>(r); }
MaybeLocal<Value> MakeCallback(Isolate*, Local<Object> o, Local<Function> f, int n, Local<Value>* v, async_context c) { return made(o, code(f), n, v, c); } MaybeLocal<Value> MakeCallback(Isolate*, Local<Object> o, Local<String> f, int n, Local<Value>* v, async_context c) { return made(o, code(f), n, v, c); } MaybeLocal<Value> MakeCallback(Isolate* i, Local<Object> o, const char* f, int n, Local<Value>* v, async_context c) { return made(o, code(String::NewFromUtf8(i, f).ToLocalChecked()), n, v, c); }
async_id AsyncHooksGetExecutionAsyncId(Isolate*) { raw(OP_ids); return iso->num[0]; } async_id AsyncHooksGetExecutionAsyncId(Local<Context>) { raw(OP_ids); return iso->num[0]; } async_id AsyncHooksGetTriggerAsyncId(Isolate*) { raw(OP_ids); return iso->num[1]; }
async_context EmitAsyncInit(Isolate*, Local<Object> o, Local<String> name, async_id trigger) { iso->num[2] = trigger; raw(OP_asyncinit, code(o), code(name)); return { iso->num[0], iso->num[1] }; } async_context EmitAsyncInit(Isolate* i, Local<Object> o, const char* name, async_id trigger) { return EmitAsyncInit(i, o, String::NewFromUtf8(i, name).ToLocalChecked(), trigger); }
void EmitAsyncDestroy(Isolate*, async_context c) { raw(OP_asyncdestroy, &c.async_id); } void EmitAsyncDestroy(Environment*, async_context c) { raw(OP_asyncdestroy, &c.async_id); }
CallbackScope::CallbackScope(Isolate* i, Local<Object> o, async_context c) : private_(new InternalCallbackScope), try_catch_(i) { iso->num[2] = c.async_id; iso->num[3] = c.trigger_async_id; private_->id = raw(OP_open, code(o)); try_catch_.SetVerbose(true); } CallbackScope::CallbackScope(Environment*, Local<Object> o, async_context c) : CallbackScope(me(), o, c) {}
CallbackScope::~CallbackScope() { raw(OP_close, private_->id, try_catch_.HasCaught()); delete private_; }
AsyncResource::AsyncResource(Isolate* i, Local<Object> o, const char* name, async_id trigger) : env_(env()), resource_(i, o) { async_context_ = EmitAsyncInit(i, o, name, trigger); } AsyncResource::~AsyncResource() { EmitAsyncDestroy(me(), async_context_); }
MaybeLocal<Value> AsyncResource::MakeCallback(Local<Function> f, int n, Local<Value>* v) { return node::MakeCallback(me(), get_resource(), f, n, v, async_context_); } MaybeLocal<Value> AsyncResource::MakeCallback(const char* f, int n, Local<Value>* v) { return node::MakeCallback(me(), get_resource(), f, n, v, async_context_); } MaybeLocal<Value> AsyncResource::MakeCallback(Local<String> f, int n, Local<Value>* v) { return node::MakeCallback(me(), get_resource(), f, n, v, async_context_); }
Local<Object> AsyncResource::get_resource() { return resource_.Get(me()); } async_id AsyncResource::get_async_id() const { return async_context_.async_id; } async_id AsyncResource::get_trigger_async_id() const { return async_context_.trigger_async_id; } AsyncResource::CallbackScope::CallbackScope(AsyncResource* r) : node::CallbackScope(me(), r->resource_.Get(me()), r->async_context_) {}
void AddEnvironmentCleanupHook(Isolate*, void (*f)(void*), void* a) { raw(OP_addhook, f, a); } void RemoveEnvironmentCleanupHook(Isolate*, void (*f)(void*), void* a) { raw(OP_drophook, f, a); }
ACHHandle* AddEnvironmentCleanupHookInternal(Isolate*, void (*f)(void*, void (*)(void*), void*), void* a) { return new ACHHandle{ raw(OP_asynchook, f, a) }; } void RemoveEnvironmentCleanupHookInternal(ACHHandle* h) { raw(OP_dropasync, h->id); } void DeleteACHHandle::operator()(ACHHandle* h) const { delete h; }
OUT void vein_v8_asynchook(void (*f)(void*, void (*)(void*), void*), void* a, void* id) { Scope s; f(a, [](void* id) { raw(OP_donehook, id); }, id); }
Local<Value> ErrnoException(Isolate*, int e, const char* call, const char* msg, const char* path) { return local<Value>(J(OP_errno_, e, call, msg && *msg ? msg : strerror(e), path)); } Local<Value> UVException(Isolate*, int e, const char* call, const char* msg, const char* path, const char* dest) { return local<Value>(J(OP_uverr, e, call, msg && *msg ? msg : nullptr, path, dest)); }
encoding ParseEncoding(Isolate*, Local<Value> v, encoding d) { return (encoding)raw(OP_encoding, code(v), d); }
std::string TriggerNodeReport(Isolate* i, const char* msg, const char* trigger, const std::string& name, Local<Value> e) { size_t n = raw(OP_report, msg, trigger, name.c_str(), code(e), i != nullptr); std::string r(n, 0); raw(OP_copy, &r[0]); return r; } std::string TriggerNodeReport(Environment* v, const char* msg, const char* trigger, const std::string& name, Local<Value> e) { return TriggerNodeReport((Isolate*)v, msg, trigger, name, e); }
void RegisterSignalHandler(int sig, void (*f)(int, siginfo_t*, void*), bool reset) { struct sigaction a; memset(&a, 0, sizeof a); a.sa_sigaction = f; a.sa_flags = SA_SIGINFO | (reset ? SA_RESETHAND : 0); sigfillset(&a.sa_mask); if (sigaction(sig, &a, nullptr)) abort(); }
void SetCppgcReference(Isolate*, Local<Object> o, void* p) { raw(OP_cppgc, code(o), p); }
void AtExit(Environment*, void (*f)(void*), void* a) { raw(OP_addhook, f, a); }
Local<Value> Encode(Isolate*, const char* p, size_t n, encoding e) { return local<Value>(J(OP_encode, p, n, e)); }
MultiIsolatePlatform* GetMultiIsolatePlatform(Environment*) { return (MultiIsolatePlatform*)iso; }

namespace Buffer {
static size_t info(Local<Value> v, int i) { raw(OP_viewinfo, code(v), 1); return (size_t)iso->num[i]; }
bool HasInstance(Local<Value> v) { return v->IsArrayBufferView(); } bool HasInstance(Local<Object> v) { return v->IsArrayBufferView(); } char* Data(Local<Value> v) { return (char*)info(v, 2); } char* Data(Local<Object> v) { return (char*)info(v, 2); } size_t Length(Local<Value> v) { return info(v, 1); } size_t Length(Local<Object> v) { return info(v, 1); }
MaybeLocal<Object> New(Isolate*, size_t n) { return maybe<Object>(J(OP_buffer, 0, n)); } MaybeLocal<Object> Copy(Isolate*, const char* p, size_t n) { return maybe<Object>(J(OP_buffer, p, n)); } MaybeLocal<Object> New(Isolate* i, char* p, size_t n) { return New(i, p, n, [](char* p, void*) { free(p); }, nullptr); }
MaybeLocal<Object> New(Isolate*, char* p, size_t n, FreeCallback f, void* hint) { return maybe<Object>(J(OP_lend, p, n, f, hint)); } MaybeLocal<Uint8Array> New(Isolate*, Local<ArrayBuffer> b, size_t from, size_t n) { return maybe<Uint8Array>(J(OP_bufcopy, code(b), from, n)); } MaybeLocal<Object> New(Isolate*, Local<String> s, enum encoding e) { return maybe<Object>(J(OP_encode, code(s), 0, e + 100)); }
}
}

// The loop of a thread that ends has to be empty, as Node has it; what is left of a module's handles is told about.
static std::string named(void* at) {
  Dl_info i; if (!dladdr(at, &i)) return ""; std::string s;
  if (i.dli_sname) { char* d = abi::__cxa_demangle(i.dli_sname, nullptr, nullptr, nullptr); s = d ? d : i.dli_sname; free(d); }
  return i.dli_fname ? s + " [" + i.dli_fname + "]" : s;
}
extern "C" __attribute__((visibility("default"))) void vein_loop_close(uv_loop_t* loop) {
  for (int i = 0; i < 1000 && uv_run(loop, UV_RUN_NOWAIT) && loop->closing_handles; i++);
  while (loop->active_reqs.count) uv_run(loop, UV_RUN_ONCE);
  if (uv_loop_close(loop) == 0) return;
  size_t n = 0; fprintf(stderr, "uv loop at [%p] has open handles:\n", loop);
  uv_walk(loop, [](uv_handle_t* h, void* n) {
    ++*(size_t*)n; fprintf(stderr, "[%p] %s%s\n", h, uv_handle_type_name(h->type), uv_is_active(h) ? " (active)" : "");
    fprintf(stderr, "\tClose callback: %p %s\n\tData: %p %s\n", (void*)h->close_cb, named((void*)h->close_cb).c_str(), h->data, named(h->data).c_str());
    if (msync((void*)((uintptr_t)h->data & ~4095ul), 4096, MS_ASYNC) == 0) if (void* f = *(void**)h->data) fprintf(stderr, "\t(First field): %p %s\n", f, named(f).c_str());
  }, &n);
  fprintf(stderr, "uv loop at [%p] has %zu open handles in total\n\n  #  node[%d]: void node::CheckedUvLoopClose(uv_loop_t *)\n  #  Assertion failed: \"Unreachable code reached\" \": \" \"uv_loop_close() while having open handles\"\n\n", loop, n, getpid());
  fflush(stderr); abort();
}
