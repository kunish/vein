// What an addon written in C links against: the functions of Node-API, each of which asks the JavaScript in
// `node/boot/napi.js` through the table its environment points to. What other threads may call is all here.
#define _GNU_SOURCE
#include <dlfcn.h>
#include <errno.h>
#include <fcntl.h>
#include <pthread.h>
#include <signal.h>
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <termios.h>
#include <unistd.h>
#include <uv.h>

#define EXPORT __attribute__((visibility("default")))
typedef uint64_t u64;
typedef int status;
typedef u64 (*fn)(u64, ...);
enum { OK, INVALID_ARG, GENERIC_FAILURE = 9, QUEUE_FULL = 15, CLOSING = 16 };

typedef struct env {
  fn* t;                    // the functions of this thread
  struct { const char* message; void* reserved; uint32_t engine; status code; } last;
  const char* file;
} env;

// The functions, by what they take after the environment: P a pointer or a size, U and I 32 bits, B a bool.
// D and L are a double and 64 bits, for which JavaScript gets the place they are at.
#define P u64
#define U uint32_t
#define I int32_t
#define B bool
#define EACH(X) \
  X(napi_get_undefined, 1, P) X(napi_get_null, 1, P) X(napi_get_global, 1, P) X(napi_get_boolean, 2, B, P) X(napi_create_object, 1, P) X(napi_create_array, 1, P) \
  X(napi_create_array_with_length, 2, P, P) X(napi_create_int32, 2, I, P) X(napi_create_uint32, 2, U, P) \
  X(napi_create_string_latin1, 3, P, P, P) X(napi_create_string_utf8, 3, P, P, P) X(napi_create_string_utf16, 3, P, P, P) \
  X(node_api_create_property_key_latin1, 3, P, P, P) X(node_api_create_property_key_utf8, 3, P, P, P) X(node_api_create_property_key_utf16, 3, P, P, P) \
  X(node_api_create_external_string_latin1, 6, P, P, P, P, P, P) X(node_api_create_external_string_utf16, 6, P, P, P, P, P, P) \
  X(napi_create_symbol, 2, P, P) X(node_api_symbol_for, 3, P, P, P) X(napi_create_function, 5, P, P, P, P, P) \
  X(napi_create_error, 3, P, P, P) X(napi_create_type_error, 3, P, P, P) X(napi_create_range_error, 3, P, P, P) X(node_api_create_syntax_error, 3, P, P, P) \
  X(napi_typeof, 2, P, P) X(napi_get_value_double, 2, P, P) X(napi_get_value_int32, 2, P, P) X(napi_get_value_uint32, 2, P, P) X(napi_get_value_int64, 2, P, P) X(napi_get_value_bool, 2, P, P) \
  X(napi_get_value_string_latin1, 4, P, P, P, P) X(napi_get_value_string_utf8, 4, P, P, P, P) X(napi_get_value_string_utf16, 4, P, P, P, P) \
  X(napi_coerce_to_bool, 2, P, P) X(napi_coerce_to_number, 2, P, P) X(napi_coerce_to_object, 2, P, P) X(napi_coerce_to_string, 2, P, P) \
  X(napi_get_prototype, 2, P, P) X(napi_get_property_names, 2, P, P) X(napi_set_property, 3, P, P, P) X(napi_has_property, 3, P, P, P) X(napi_get_property, 3, P, P, P) \
  X(napi_delete_property, 3, P, P, P) X(napi_has_own_property, 3, P, P, P) X(napi_set_named_property, 3, P, P, P) X(napi_has_named_property, 3, P, P, P) X(napi_get_named_property, 3, P, P, P) \
  X(napi_set_element, 3, P, U, P) X(napi_has_element, 3, P, U, P) X(napi_get_element, 3, P, U, P) X(napi_delete_element, 3, P, U, P) X(napi_define_properties, 3, P, P, P) \
  X(napi_is_array, 2, P, P) X(napi_get_array_length, 2, P, P) X(napi_strict_equals, 3, P, P, P) X(napi_call_function, 5, P, P, P, P, P) X(napi_new_instance, 4, P, P, P, P) X(napi_instanceof, 3, P, P, P) \
  X(napi_get_cb_info, 5, P, P, P, P, P) X(napi_get_new_target, 2, P, P) X(napi_define_class, 7, P, P, P, P, P, P, P) \
  X(napi_wrap, 5, P, P, P, P, P) X(napi_unwrap, 2, P, P) X(napi_remove_wrap, 2, P, P) X(napi_create_external, 4, P, P, P, P) X(napi_get_value_external, 2, P, P) \
  X(napi_create_reference, 3, P, U, P) X(napi_delete_reference, 1, P) X(napi_reference_ref, 2, P, P) X(napi_reference_unref, 2, P, P) X(napi_get_reference_value, 2, P, P) \
  X(napi_open_handle_scope, 1, P) X(napi_close_handle_scope, 1, P) X(napi_open_escapable_handle_scope, 1, P) X(napi_close_escapable_handle_scope, 1, P) X(napi_escape_handle, 3, P, P, P) \
  X(napi_throw, 1, P) X(napi_throw_error, 2, P, P) X(napi_throw_type_error, 2, P, P) X(napi_throw_range_error, 2, P, P) X(node_api_throw_syntax_error, 2, P, P) \
  X(napi_is_error, 2, P, P) X(napi_is_exception_pending, 1, P) X(napi_get_and_clear_last_exception, 1, P) \
  X(napi_is_arraybuffer, 2, P, P) X(napi_create_arraybuffer, 3, P, P, P) X(napi_create_external_arraybuffer, 5, P, P, P, P, P) X(node_api_create_external_sharedarraybuffer, 5, P, P, P, P, P) \
  X(napi_get_arraybuffer_info, 3, P, P, P) X(node_api_is_sharedarraybuffer, 2, P, P) X(node_api_create_sharedarraybuffer, 3, P, P, P) \
  X(napi_is_typedarray, 2, P, P) X(napi_create_typedarray, 5, U, P, P, P, P) X(napi_get_typedarray_info, 6, P, P, P, P, P, P) \
  X(napi_create_dataview, 4, P, P, P, P) X(napi_is_dataview, 2, P, P) X(napi_get_dataview_info, 5, P, P, P, P, P) X(napi_get_version, 1, P) \
  X(napi_create_promise, 2, P, P) X(napi_resolve_deferred, 2, P, P) X(napi_reject_deferred, 2, P, P) X(napi_is_promise, 2, P, P) X(napi_run_script, 2, P, P) \
  X(napi_is_date, 2, P, P) X(napi_get_date_value, 2, P, P) X(napi_add_finalizer, 5, P, P, P, P, P) X(node_api_post_finalizer, 3, P, P, P) \
  X(napi_create_bigint_words, 4, I, P, P, P) X(napi_get_value_bigint_int64, 3, P, P, P) X(napi_get_value_bigint_uint64, 3, P, P, P) X(napi_get_value_bigint_words, 4, P, P, P, P) \
  X(napi_get_all_property_names, 5, P, U, U, U, P) X(napi_set_instance_data, 3, P, P, P) X(napi_get_instance_data, 1, P) X(napi_detach_arraybuffer, 1, P) X(napi_is_detached_arraybuffer, 2, P, P) \
  X(napi_type_tag_object, 2, P, P) X(napi_check_object_type_tag, 3, P, P, P) X(napi_object_freeze, 1, P) X(napi_object_seal, 1, P) \
  X(napi_async_init, 3, P, P, P) X(napi_async_destroy, 1, P) X(napi_make_callback, 6, P, P, P, P, P, P) X(napi_open_callback_scope, 3, P, P, P) X(napi_close_callback_scope, 1, P) \
  X(napi_create_buffer, 3, P, P, P) X(napi_create_external_buffer, 5, P, P, P, P, P) X(node_api_create_buffer_from_arraybuffer, 4, P, P, P, P) X(napi_create_buffer_copy, 4, P, P, P, P) X(napi_is_buffer, 2, P, P) X(napi_get_buffer_info, 3, P, P, P) \
  X(napi_create_async_work, 6, P, P, P, P, P, P) X(napi_delete_async_work, 1, P) X(napi_queue_async_work, 1, P) X(napi_cancel_async_work, 1, P) \
  X(napi_get_uv_event_loop, 1, P) X(napi_fatal_exception, 1, P) X(napi_add_env_cleanup_hook, 2, P, P) X(napi_remove_env_cleanup_hook, 2, P, P) X(napi_add_async_cleanup_hook, 3, P, P, P) \
  X(napi_create_threadsafe_function, 10, P, P, P, P, P, P, P, P, P, P)
#define EACH64(X) X(napi_create_double, double) X(napi_create_int64, int64_t) X(napi_create_date, double) X(napi_create_bigint_int64, int64_t) X(napi_create_bigint_uint64, u64) X(napi_adjust_external_memory, int64_t)

enum {
#define X(name, ...) T_##name,
  EACH(X) EACH64(X)
#undef X
  T_removeHook, T_workDone, T_tsfnCall, T_tsfnFinal, T_tsfnGone, T_fatal, T_COUNT
};
static const char* const names[] = {
#define X(name, ...) #name,
  EACH(X) EACH64(X)
#undef X
  "removeHook", "workDone", "tsfnCall", "tsfnFinal", "tsfnGone", "fatal", 0
};
EXPORT const char* vein_name(int i) { return i < T_COUNT ? names[i] : 0; }

static __thread env* here;    // some environment of this thread
static status done(env* e, status r) { e->last.code = r; e->last.engine = 0; e->last.reserved = 0; e->last.message = 0; return r; }

#define D1(a) a p1
#define D2(a, b) D1(a), b p2
#define D3(a, b, c) D2(a, b), c p3
#define D4(a, b, c, d) D3(a, b, c), d p4
#define D5(a, b, c, d, e) D4(a, b, c, d), e p5
#define D6(a, b, c, d, e, f) D5(a, b, c, d, e), f p6
#define D7(a, b, c, d, e, f, g) D6(a, b, c, d, e, f), g p7
#define D10(a, b, c, d, e, f, g, h, i, j) D7(a, b, c, d, e, f, g), h p8, i p9, j p10
#define A1 (u64)p1
#define A2 A1, (u64)p2
#define A3 A2, (u64)p3
#define A4 A3, (u64)p4
#define A5 A4, (u64)p5
#define A6 A5, (u64)p6
#define A7 A6, (u64)p7
#define A10 A7, (u64)p8, (u64)p9, (u64)p10
#define X(name, n, ...) EXPORT status name(env* e0, D##n(__VA_ARGS__)) { if (!e0) return INVALID_ARG; return done(e0, (status)e0->t[T_##name]((u64)e0, A##n)); }
EACH(X)
#undef X
#define X(name, T) EXPORT status name(env* e0, T v, u64 result) { if (!e0) return INVALID_ARG; T here_ = v; return done(e0, (status)e0->t[T_##name]((u64)e0, (u64)&here_, result)); }
EACH64(X)
#undef X
#undef P
#undef U
#undef I
#undef B

static const char* const messages[] = { 0, "Invalid argument", "An object was expected", "A string was expected", "A string or symbol was expected", "A function was expected", "A number was expected", "A boolean was expected", "An array was expected", "Unknown failure", "An exception is pending", "The async work item was cancelled", "napi_escape_handle already called on scope", "Invalid handle scope usage", "Invalid callback scope usage", "Thread-safe function queue is full", "Thread-safe function handle is closing", "A bigint was expected", "A date was expected", "An arraybuffer was expected", "A detachable arraybuffer was expected", "Main thread would deadlock", "External buffers are not allowed", "Cannot run JavaScript" };
EXPORT status napi_get_last_error_info(env* e, const void** out) {
  if (!e) return INVALID_ARG;
  if (!out) return done(e, INVALID_ARG);
  e->last.message = messages[e->last.code];
  *out = &e->last;
  return OK;
}
static struct { uint32_t major, minor, patch; const char* release; } version;
EXPORT void vein_version(uint32_t a, uint32_t b, uint32_t c) { version.major = a; version.minor = b; version.patch = c; version.release = "node"; }
EXPORT status napi_get_node_version(env* e, const void** out) { if (!e) return INVALID_ARG; if (!out) return done(e, INVALID_ARG); *out = &version; return done(e, OK); }
EXPORT status node_api_get_module_file_name(env* e, const char** out) { if (!e) return INVALID_ARG; if (!out) return done(e, INVALID_ARG); *out = e->file; return done(e, OK); }

EXPORT env* vein_env(fn* table, const char* file) { env* e = calloc(1, sizeof *e); e->t = table; e->file = strdup(file); here = e; return e; }
EXPORT void vein_env_free(env* e) { if (here == e) here = 0; free((char*)e->file); free(e); }

// A thread that JavaScript runs in tells it there, and may write a report; any other one just says it and stops.
static struct { int bell, wanted; const char *where, *what; } fatal;
// Tracing is a best effort: that nothing takes what it writes is no error of the connection.
static int (*mark)(void), (*pop)(void); static void (*trace)(int, int, int, const void*, size_t, void*, void*);
static void traced(int out, int version, int type, const void* buf, size_t len, void* ssl, void* arg) { mark(); trace(out, version, type, buf, len, ssl, arg); pop(); }
EXPORT void* vein_tls_trace(void* m, void* p, void* t) { mark = m; pop = p; trace = t; return traced; }

EXPORT void* vein_bell(void) { return &fatal; }
EXPORT void* vein_report(void) { fatal.wanted = 1; return &fatal; }
EXPORT _Noreturn void napi_fatal_error(const char* where, size_t nw, const char* what, size_t n) {
  char* a = nw == SIZE_MAX ? strdup(where ? where : "") : strndup(where, nw), *b = n == SIZE_MAX ? strdup(what ? what : "") : strndup(what, n);
  if (here) here->t[T_fatal]((u64)here, (u64)a, (u64)b);
  if (fatal.wanted) { fatal.where = a; fatal.what = b; __atomic_store_n(&fatal.bell, 1, __ATOMIC_SEQ_CST); usleep(2000000); }
  fprintf(stderr, "FATAL ERROR: %s %s\n", a, b);
  fflush(stderr);
  abort();
}

// Loading. A module registers itself while it is loaded, or says with a function of a known name how to begin.
struct module { int version; unsigned flags; const char* file; void* init; const char* name; void* priv; void* reserved[4]; };
static __thread void* registered; static __thread int kind;
static struct loaded { void* handle; void* module; int kind; struct loaded* next; int uses; } * all;
static pthread_mutex_t loading = PTHREAD_MUTEX_INITIALIZER;
EXPORT void napi_module_register(void* m) { registered = m; kind = 1; }
EXPORT void node_module_register(void* m) { registered = m; kind = 2; }
EXPORT int vein_open(const char* path, int flags, void** out) {
  pthread_mutex_lock(&loading);
  registered = 0; kind = 0;
  void* h = dlopen(path, flags);
  if (!h) { pthread_mutex_unlock(&loading); return 1; }
  struct loaded* l = all;
  if (registered) { l = malloc(sizeof *l); *l = (struct loaded){ h, registered, kind, all, 1 }; all = l; } else { while (l && l->handle != h) l = l->next; if (l) l->uses++; }
  pthread_mutex_unlock(&loading);
  out[0] = h; out[1] = l ? l->module : 0; out[2] = (void*)(intptr_t)(l ? l->kind : 0); out[3] = (void*)(intptr_t)(registered != 0);
  return 0;
}

// When a thread that loaded it ends. The last one to let go of a module takes it out of memory.
EXPORT void vein_close(void* h) {
  pthread_mutex_lock(&loading);
  for (struct loaded** p = &all; *p; p = &(*p)->next) if ((*p)->handle == h) { struct loaded* l = *p; if (--l->uses == 0) { *p = l->next; free(l); } break; }
  dlclose(h);
  pthread_mutex_unlock(&loading);
}

// Work for other threads, done by those of libuv.
struct work { uv_work_t req; env* e; void* id; void (*run)(env*, void*); void* data; };
static void work_run(uv_work_t* r) { struct work* w = (struct work*)r; w->run(w->e, w->data); }
static void work_done(uv_work_t* r, int s) { struct work* w = (struct work*)r; w->e->t[T_workDone]((u64)w->e, (u64)w->id, (u64)(s == UV_ECANCELED ? 11 : s ? GENERIC_FAILURE : OK)); }
EXPORT struct work* vein_work(env* e, void* id, void* run, void* data) { struct work* w = calloc(1, sizeof *w); w->e = e; w->id = id; w->run = run; w->data = data; return w; }
EXPORT int vein_queue(uv_loop_t* loop, struct work* w) { return uv_queue_work(loop, &w->req, work_run, work_done); }
EXPORT int vein_cancel(struct work* w) { int r = uv_cancel((uv_req_t*)&w->req); return r == 0 ? OK : r == UV_EINVAL ? INVALID_ARG : r == UV_ECANCELED ? 11 : GENERIC_FAILURE; }

// Opens a file on a thread, however long that takes. `uv_fs_open` may leave it to io_uring, which does not wait for the other end of
// a named pipe.
struct opening { uv_work_t req; void (*told)(u64, u64); int flags, mode, r; char path[]; };
static void open_run(uv_work_t* w) { struct opening* o = (struct opening*)w; do o->r = open(o->path, o->flags, o->mode); while (o->r < 0 && errno == EINTR); if (o->r < 0) o->r = -errno; }
static void open_done(uv_work_t* w, int s) { struct opening* o = (struct opening*)w; o->told((u64)o, (u64)(int64_t)(s ? s : o->r)); free(o); }
EXPORT struct opening* vein_open_file(uv_loop_t* loop, const char* path, int flags, int mode, void* told) {
  size_t n = strlen(path) + 1; struct opening* o = calloc(1, sizeof *o + n); if (!o) return NULL;
  memcpy(o->path, path, n); o->flags = flags; o->mode = mode; o->told = told; if (uv_queue_work(loop, &o->req, open_run, open_done)) { free(o); return NULL; } return o;
}

// Functions other threads may call: what they pass waits in a queue until the loop gets to it.
struct item { void* data; struct item* next; };
typedef struct tsfn {
  uv_async_t async; pthread_mutex_t m; pthread_cond_t c;
  struct item *first, **last; size_t size, most, threads;
  bool closing, closed; unsigned char state;
  env* e; void* id; void *context, *data, *final, *call;
} tsfn;
enum { RUNNING = 1, PENDING = 2 };
static void ts_send(tsfn* f) { if (!(__atomic_fetch_or(&f->state, PENDING, __ATOMIC_SEQ_CST) & RUNNING)) uv_async_send(&f->async); }
static void ts_closed(uv_handle_t* h) {
  tsfn* f = (tsfn*)h; env* e = f->e;
  if (f->final) e->t[T_tsfnFinal]((u64)e, (u64)f->id, (u64)f->final, (u64)f->data, (u64)f->context);
  while (f->first) { struct item* i = f->first; f->first = i->next; if (f->call) ((void (*)(env*, void*, void*, void*))f->call)(0, 0, f->context, i->data); free(i); }
  void* id = f->id; pthread_mutex_destroy(&f->m); pthread_cond_destroy(&f->c); free(f);
  e->t[T_tsfnGone]((u64)e, (u64)id);
}
static void ts_close(tsfn* f) { if (f->closed) return; f->closed = true; uv_close((uv_handle_t*)&f->async, ts_closed); }
static bool ts_one(tsfn* f) {
  struct item* i = 0; bool more = false;
  pthread_mutex_lock(&f->m);
  if (f->closing) ts_close(f);
  else {
    size_t n = f->size;
    if (n) { i = f->first; f->first = i->next; if (!f->first) f->last = &f->first; if (n == f->most && f->most) pthread_cond_signal(&f->c); f->size = --n; }
    if (n) more = true; else if (!f->threads) { f->closing = true; if (f->most) pthread_cond_signal(&f->c); ts_close(f); }
  }
  pthread_mutex_unlock(&f->m);
  if (i) { void* data = i->data; free(i); f->e->t[T_tsfnCall]((u64)f->e, (u64)f->id, (u64)f->call, (u64)f->context, (u64)data); }
  return more;
}
static void ts_run(uv_async_t* a) {
  tsfn* f = (tsfn*)a; bool more = true;
  for (int left = 1000; more && --left;) { __atomic_store_n(&f->state, RUNNING, __ATOMIC_SEQ_CST); more = ts_one(f); if (__atomic_exchange_n(&f->state, 0, __ATOMIC_SEQ_CST) != RUNNING) more = true; }
  if (more) ts_send(f);
}
EXPORT tsfn* vein_tsfn(uv_loop_t* loop, env* e, void* id, u64* p) {
  tsfn* f = calloc(1, sizeof *f); pthread_mutex_init(&f->m, 0); pthread_cond_init(&f->c, 0); f->last = &f->first;
  f->e = e; f->id = id; f->most = p[0]; f->threads = p[1]; f->data = (void*)p[2]; f->final = (void*)p[3]; f->context = (void*)p[4]; f->call = (void*)p[5];
  if (uv_async_init(loop, &f->async, ts_run)) { free(f); return 0; }
  return f;
}
EXPORT void vein_tsfn_close(tsfn* f) { pthread_mutex_lock(&f->m); f->closing = true; if (f->most) pthread_cond_signal(&f->c); pthread_mutex_unlock(&f->m); ts_close(f); }
EXPORT status napi_get_threadsafe_function_context(tsfn* f, void** out) { *out = f->context; return OK; }
EXPORT status napi_call_threadsafe_function(tsfn* f, void* data, int blocking) {
  status r = OK;
  pthread_mutex_lock(&f->m);
  while (f->most && f->size >= f->most && !f->closing) { if (!blocking) { pthread_mutex_unlock(&f->m); return QUEUE_FULL; } pthread_cond_wait(&f->c, &f->m); }
  if (f->closing) { if (!f->threads) r = INVALID_ARG; else { f->threads--; r = CLOSING; } }
  else { struct item* i = malloc(sizeof *i); i->data = data; i->next = 0; *f->last = i; f->last = &i->next; f->size++; ts_send(f); }
  pthread_mutex_unlock(&f->m);
  return r;
}
EXPORT status napi_acquire_threadsafe_function(tsfn* f) { status r = OK; pthread_mutex_lock(&f->m); if (f->closing) r = CLOSING; else f->threads++; pthread_mutex_unlock(&f->m); return r; }
EXPORT status napi_release_threadsafe_function(tsfn* f, int mode) {
  status r = OK;
  pthread_mutex_lock(&f->m);
  if (!f->threads) r = INVALID_ARG;
  else if ((--f->threads == 0 || mode == 1) && !f->closing) { f->closing = mode == 1; if (f->closing && f->most) pthread_cond_signal(&f->c); ts_send(f); }
  pthread_mutex_unlock(&f->m);
  return r;
}
EXPORT status napi_unref_threadsafe_function(env* e, tsfn* f) { (void)e; uv_unref((uv_handle_t*)&f->async); return OK; }
EXPORT status napi_ref_threadsafe_function(env* e, tsfn* f) { (void)e; uv_ref((uv_handle_t*)&f->async); return OK; }

struct hook { env* e; void* id; };
EXPORT struct hook* vein_hook(env* e, void* id) { struct hook* h = malloc(sizeof *h); h->e = e; h->id = id; return h; }
EXPORT status napi_remove_async_cleanup_hook(struct hook* h) { if (!h) return INVALID_ARG; h->e->t[T_removeHook]((u64)h->e, (u64)h->id); free(h); return OK; }

// A terminal goes back to how it was when a signal ends the program.
static int tty = -1; static struct termios before;
static void restore(int sig) { if (tty >= 0) tcsetattr(tty, TCSANOW, &before); signal(sig, SIG_DFL); raise(sig); }
EXPORT void vein_tty(int fd, const struct termios* t) {
  bool first = tty < 0; before = *t; tty = fd;
  if (!first) return;
  int sigs[] = { SIGINT, SIGTERM };
  for (int i = 0; i < 2; i++) { struct sigaction a; if (!sigaction(sigs[i], 0, &a) && a.sa_handler == SIG_DFL) { memset(&a, 0, sizeof a); a.sa_handler = restore; a.sa_flags = SA_RESETHAND; sigaction(sigs[i], &a, 0); } }
}
