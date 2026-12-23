// OpenGL ES 3 for scripts, which is what WebGL is made of. js/gl.js turns it into WebGL contexts.
// Mesa draws it (MIT), on a graphics card or, without one, in software. No display is needed. The libraries are opened when a script first
// asks for WebGL, so nothing here costs anything before that, and each worker opens its own after it starts.
#include <EGL/egl.h>
#include <EGL/eglext.h>
#include <dlfcn.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

#include "quickjs/quickjs.h"

static void *(*proc)(const char *);
static EGLDisplay dpy;
static EGLBoolean (*make_current)(EGLDisplay, EGLSurface, EGLSurface, EGLContext);
static EGLContext (*create)(EGLDisplay, EGLConfig, EGLContext, const EGLint *);

typedef struct { void *f; char sig[20]; char ret; } Call;
static Call calls[320];
static int n_calls;

// glOpen(): a new context, as a number.
static JSValue js_open(JSContext *ctx, JSValueConst self, int argc, JSValueConst *argv) {
  if (!proc) {
    void *e = dlopen("libEGL.so.1", RTLD_NOW | RTLD_GLOBAL);
    if (!e || !dlopen("libGLESv2.so.2", RTLD_NOW | RTLD_GLOBAL)) return JS_ThrowInternalError(ctx, "WebGL needs Mesa: run setup.sh react");
    // Without this Mesa starts a thread for every core in every worker, and they only get in each other's way.
    setenv("LP_NUM_THREADS", "1", 0);
    proc = dlsym(e, "eglGetProcAddress");
    EGLDisplay (*get)(EGLenum, void *, const EGLint *) = dlsym(e, "eglGetPlatformDisplayEXT") ?: proc("eglGetPlatformDisplayEXT");
    EGLBoolean (*init)(EGLDisplay, EGLint *, EGLint *) = dlsym(e, "eglInitialize");
    EGLBoolean (*bind)(EGLenum) = dlsym(e, "eglBindAPI");
    make_current = dlsym(e, "eglMakeCurrent"); create = dlsym(e, "eglCreateContext");
    dpy = get ? get(EGL_PLATFORM_SURFACELESS_MESA, EGL_DEFAULT_DISPLAY, NULL) : EGL_NO_DISPLAY;
    if (dpy == EGL_NO_DISPLAY || !init(dpy, NULL, NULL) || !bind(EGL_OPENGL_ES_API)) { proc = NULL; return JS_ThrowInternalError(ctx, "Mesa can't start without a display on this computer"); }
  }
  static const EGLint at[] = {EGL_CONTEXT_MAJOR_VERSION, 3, EGL_NONE};
  EGLContext c = create(dpy, EGL_NO_CONFIG_KHR, EGL_NO_CONTEXT, at);
  if (c == EGL_NO_CONTEXT) return JS_ThrowInternalError(ctx, "no OpenGL ES 3 here");
  make_current(dpy, EGL_NO_SURFACE, EGL_NO_SURFACE, c);
  return JS_NewInt64(ctx, (int64_t)(intptr_t)c);
}
static JSValue js_current(JSContext *ctx, JSValueConst self, int argc, JSValueConst *argv) {
  int64_t c = 0; JS_ToInt64(ctx, &c, argv[0]);
  return JS_NewBool(ctx, make_current(dpy, EGL_NO_SURFACE, EGL_NO_SURFACE, (EGLContext)(intptr_t)c));
}

// Memory behind a buffer or a view of one. Anything else is a number: a place in a bound buffer, or null.
static intptr_t pointer(JSContext *ctx, JSValueConst v) {
  if (!JS_IsObject(v)) { int64_t n = 0; if (!JS_IsNull(v) && !JS_IsUndefined(v)) JS_ToInt64(ctx, &n, v); return n; }
  size_t off, len, el, whole;
  if (JS_IsArrayBuffer(v)) return (intptr_t)JS_GetArrayBuffer(ctx, &whole, v);
  JSValue ab = JS_GetTypedArrayBuffer(ctx, v, &off, &len, &el);
  if (JS_IsException(ab)) {
    // A DataView.
    JS_FreeValue(ctx, JS_GetException(ctx));
    JSValue b = JS_GetPropertyStr(ctx, v, "buffer"), o = JS_GetPropertyStr(ctx, v, "byteOffset"); int64_t at = 0; JS_ToInt64(ctx, &at, o);
    uint8_t *p = JS_GetArrayBuffer(ctx, &whole, b); JS_FreeValue(ctx, b); JS_FreeValue(ctx, o);
    return p ? (intptr_t)(p + at) : 0;
  }
  uint8_t *p = JS_GetArrayBuffer(ctx, &whole, ab);
  JS_FreeValue(ctx, ab);
  return p ? (intptr_t)(p + off) : 0;
}

// One GL function, by what its arguments are: i a whole number, f a float, o an object's number, p memory, s a name.
// Whole numbers and floats travel in registers of their own on x86-64, so this one shape fits every function of the library.
static JSValue js_gl(JSContext *ctx, JSValueConst self, int argc, JSValueConst *argv, int magic) {
  Call *c = &calls[magic];
  int64_t n[14] = {0}; float f[8] = {0}; int ni = 0, nf = 0; const char *s = NULL;
  for (int i = 0; c->sig[i]; i++) {
    JSValueConst v = i < argc ? argv[i] : JS_UNDEFINED;
    switch (c->sig[i]) {
      case 'f': { double d = 0; JS_ToFloat64(ctx, &d, v); f[nf++] = d; break; }
      case 'o': { int64_t k = 0; if (JS_IsObject(v)) { JSValue q = JS_GetPropertyStr(ctx, v, "id"); JS_ToInt64(ctx, &k, q); JS_FreeValue(ctx, q); } n[ni++] = k; break; }
      case 'p': n[ni++] = pointer(ctx, v); break;
      case 's': n[ni++] = (intptr_t)(s = JS_ToCString(ctx, v)); break;
      default: { int64_t k = 0; if (!JS_IsUndefined(v) && !JS_IsNull(v)) JS_ToInt64(ctx, &k, v); n[ni++] = k; }
    }
  }
  int64_t r = ((int64_t (*)(int64_t, int64_t, int64_t, int64_t, int64_t, int64_t, float, float, float, float, float, float, float, float, int64_t, int64_t, int64_t, int64_t, int64_t, int64_t))c->f)(n[0], n[1], n[2], n[3], n[4], n[5], f[0], f[1], f[2], f[3], f[4], f[5], f[6], f[7], n[6], n[7], n[8], n[9], n[10], n[11]);
  if (s) JS_FreeCString(ctx, s);
  return c->ret == 'i' ? JS_NewInt32(ctx, (int32_t)r) : c->ret == 'u' ? JS_NewUint32(ctx, (uint32_t)r) : c->ret == 'b' ? JS_NewBool(ctx, (r & 255) != 0) : c->ret == 'l' ? JS_NewInt64(ctx, r) : JS_UNDEFINED;
}
// glBind("BindBuffer", "io", ""): that function for scripts.
static JSValue js_bind(JSContext *ctx, JSValueConst self, int argc, JSValueConst *argv) {
  const char *n = JS_ToCString(ctx, argv[0]), *s = JS_ToCString(ctx, argv[1]), *r = JS_ToCString(ctx, argv[2]);
  char b[80] = "gl"; strncat(b, n, 70);
  JSValue v = JS_NULL; void *f = proc(b);
  if (f && n_calls < 320 && strlen(s) < 20) { calls[n_calls] = (Call){.f = f, .ret = *r}; strcpy(calls[n_calls].sig, s); v = JS_NewCFunctionMagic(ctx, js_gl, n, strlen(s), JS_CFUNC_generic_magic, n_calls++); }
  JS_FreeCString(ctx, n); JS_FreeCString(ctx, s); JS_FreeCString(ctx, r);
  return v;
}
static JSValue js_source(JSContext *ctx, JSValueConst self, int argc, JSValueConst *argv) {
  static void (*f)(unsigned, int, const char *const *, const int *);
  if (!f) f = proc("glShaderSource");
  int32_t id = 0; JS_ToInt32(ctx, &id, argv[0]);
  const char *s = JS_ToCString(ctx, argv[1]);
  f(id, 1, &s, NULL); JS_FreeCString(ctx, s);
  return JS_UNDEFINED;
}

int rjs_gl_init(JSContext *ctx, JSValue native) {
  JS_SetPropertyStr(ctx, native, "glOpen", JS_NewCFunction(ctx, js_open, "glOpen", 0));
  JS_SetPropertyStr(ctx, native, "glCurrent", JS_NewCFunction(ctx, js_current, "glCurrent", 1));
  JS_SetPropertyStr(ctx, native, "glBind", JS_NewCFunction(ctx, js_bind, "glBind", 3));
  JS_SetPropertyStr(ctx, native, "glSource", JS_NewCFunction(ctx, js_source, "glSource", 2));
  return 0;
}
