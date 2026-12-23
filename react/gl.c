// OpenGL ES 3 for scripts, which is what WebGL is made of. js/gl.js turns it into WebGL contexts.
// Mesa draws it (MIT), on a graphics card or, without one, in software. No display is needed. The libraries are opened when a script first
// asks for WebGL, so nothing here costs anything before that, and each worker opens its own after it starts.
#include <EGL/egl.h>
#include <EGL/eglext.h>
#include <GLES3/gl3.h>
#include <dlfcn.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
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

// Every function a script can have, what it takes and what it gives back. i is a whole number, f a float, o an object's number, s a name and p
// memory. The others are memory, or a place in the buffer that's bound for it: e for indices, a for corners, t for pictures going up, r for
// pixels coming back. Scripts have no say in this, because a wrong type here is a wild pointer.
static const struct { const char *name, *sig, *ret; } TABLE[] = {
  {"ActiveTexture", "i", ""}, {"AttachShader", "oo", ""}, {"BindAttribLocation", "ois", ""}, {"BindBuffer", "io", ""}, {"BindRenderbuffer", "io", ""},
  {"BindTexture", "io", ""}, {"BlendColor", "ffff", ""}, {"BlendEquation", "i", ""}, {"BlendEquationSeparate", "ii", ""}, {"BlendFunc", "ii", ""},
  {"BlendFuncSeparate", "iiii", ""}, {"CheckFramebufferStatus", "i", "u"}, {"Clear", "i", ""}, {"ClearColor", "ffff", ""}, {"ClearStencil", "i", ""},
  {"ColorMask", "iiii", ""}, {"CompileShader", "o", ""}, {"CopyTexImage2D", "iiiiiiii", ""}, {"CopyTexSubImage2D", "iiiiiiii", ""}, {"CullFace", "i", ""},
  {"DepthFunc", "i", ""}, {"DepthMask", "i", ""}, {"DetachShader", "oo", ""}, {"Disable", "i", ""}, {"DisableVertexAttribArray", "i", ""}, {"DrawArrays", "iii", ""},
  {"DrawElements", "iiie", ""}, {"Enable", "i", ""}, {"EnableVertexAttribArray", "i", ""}, {"Finish", "", ""}, {"Flush", "", ""},
  {"FramebufferRenderbuffer", "iiio", ""}, {"FramebufferTexture2D", "iiioi", ""}, {"FrontFace", "i", ""}, {"GenerateMipmap", "i", ""},
  {"GetAttribLocation", "os", "i"}, {"GetError", "", "u"}, {"Hint", "ii", ""}, {"IsBuffer", "o", "b"}, {"IsEnabled", "i", "b"}, {"IsFramebuffer", "o", "b"},
  {"IsProgram", "o", "b"}, {"IsRenderbuffer", "o", "b"}, {"IsShader", "o", "b"}, {"IsTexture", "o", "b"}, {"LineWidth", "f", ""}, {"LinkProgram", "o", ""},
  {"PolygonOffset", "ff", ""}, {"RenderbufferStorage", "iiii", ""}, {"SampleCoverage", "fi", ""}, {"Scissor", "iiii", ""}, {"StencilFunc", "iii", ""},
  {"StencilFuncSeparate", "iiii", ""}, {"StencilMask", "i", ""}, {"StencilMaskSeparate", "ii", ""}, {"StencilOp", "iii", ""}, {"StencilOpSeparate", "iiii", ""},
  {"TexParameterf", "iif", ""}, {"TexParameteri", "iii", ""}, {"Uniform1f", "of", ""}, {"Uniform2f", "off", ""}, {"Uniform3f", "offf", ""}, {"Uniform4f", "offff", ""},
  {"Uniform1i", "oi", ""}, {"Uniform2i", "oii", ""}, {"Uniform3i", "oiii", ""}, {"Uniform4i", "oiiii", ""}, {"Uniform1ui", "oi", ""}, {"Uniform2ui", "oii", ""},
  {"Uniform3ui", "oiii", ""}, {"Uniform4ui", "oiiii", ""}, {"UseProgram", "o", ""}, {"ValidateProgram", "o", ""}, {"VertexAttrib1f", "if", ""},
  {"VertexAttrib2f", "iff", ""}, {"VertexAttrib3f", "ifff", ""}, {"VertexAttrib4f", "iffff", ""}, {"VertexAttribPointer", "iiiiia", ""}, {"Viewport", "iiii", ""},
  {"DrawRangeElements", "iiiiie", ""}, {"CopyTexSubImage3D", "iiiiiiiii", ""}, {"IsQuery", "o", "b"}, {"BeginQuery", "io", ""}, {"EndQuery", "i", ""},
  {"BlitFramebuffer", "iiiiiiiiii", ""}, {"RenderbufferStorageMultisample", "iiiii", ""}, {"FramebufferTextureLayer", "iioii", ""}, {"BindVertexArray", "o", ""},
  {"IsVertexArray", "o", "b"}, {"BeginTransformFeedback", "i", ""}, {"EndTransformFeedback", "", ""}, {"BindBufferRange", "iioii", ""}, {"BindBufferBase", "iio", ""},
  {"VertexAttribIPointer", "iiiia", ""}, {"VertexAttribI4i", "iiiii", ""}, {"VertexAttribI4ui", "iiiii", ""}, {"GetFragDataLocation", "os", "i"},
  {"ClearBufferfi", "iifi", ""}, {"CopyBufferSubData", "iiiii", ""}, {"GetUniformBlockIndex", "os", "u"}, {"UniformBlockBinding", "oii", ""},
  {"DrawArraysInstanced", "iiii", ""}, {"DrawElementsInstanced", "iiiei", ""}, {"IsSampler", "o", "b"}, {"BindSampler", "io", ""}, {"SamplerParameteri", "oii", ""},
  {"SamplerParameterf", "oif", ""}, {"VertexAttribDivisor", "ii", ""}, {"BindTransformFeedback", "io", ""}, {"IsTransformFeedback", "o", "b"},
  {"PauseTransformFeedback", "", ""}, {"ResumeTransformFeedback", "", ""}, {"TexStorage2D", "iiiii", ""}, {"TexStorage3D", "iiiiii", ""}, {"BufferData", "iipi", ""},
  {"BufferSubData", "iiip", ""}, {"TexImage2D", "iiiiiiiit", ""}, {"TexSubImage2D", "iiiiiiiit", ""}, {"TexImage3D", "iiiiiiiiit", ""},
  {"TexSubImage3D", "iiiiiiiiiit", ""}, {"CompressedTexImage2D", "iiiiiiit", ""}, {"CompressedTexSubImage2D", "iiiiiiiit", ""},
  {"CompressedTexImage3D", "iiiiiiiit", ""}, {"CompressedTexSubImage3D", "iiiiiiiiiit", ""}, {"ReadPixels", "iiiiiir", ""}, {"PixelStorei", "ii", ""},
  {"BindFramebuffer", "ii", ""}, {"ClearDepthf", "f", ""}, {"DepthRangef", "ff", ""}, {"CreateProgram", "", "u"}, {"CreateShader", "i", "u"}, {"GenBuffers", "ip", ""},
  {"GenFramebuffers", "ip", ""}, {"GenRenderbuffers", "ip", ""}, {"GenTextures", "ip", ""}, {"GenVertexArrays", "ip", ""}, {"GenQueries", "ip", ""},
  {"GenSamplers", "ip", ""}, {"GenTransformFeedbacks", "ip", ""}, {"DeleteBuffers", "ip", ""}, {"DeleteFramebuffers", "ip", ""}, {"DeleteRenderbuffers", "ip", ""},
  {"DeleteTextures", "ip", ""}, {"DeleteVertexArrays", "ip", ""}, {"DeleteQueries", "ip", ""}, {"DeleteSamplers", "ip", ""}, {"DeleteTransformFeedbacks", "ip", ""},
  {"DeleteProgram", "o", ""}, {"DeleteShader", "o", ""}, {"GetIntegerv", "ip", ""}, {"GetFloatv", "ip", ""}, {"GetProgramiv", "oip", ""}, {"GetShaderiv", "oip", ""},
  {"GetProgramInfoLog", "oipp", ""}, {"GetShaderInfoLog", "oipp", ""}, {"GetActiveUniform", "oiipppp", ""}, {"GetActiveAttrib", "oiipppp", ""},
  {"GetTransformFeedbackVarying", "oiipppp", ""}, {"GetUniformLocation", "os", "i"}, {"GetShaderPrecisionFormat", "iipp", ""}, {"GetUniformfv", "oop", ""},
  {"GetUniformiv", "oop", ""}, {"GetVertexAttribiv", "iip", ""}, {"GetBufferParameteriv", "iip", ""}, {"GetRenderbufferParameteriv", "iip", ""},
  {"GetFramebufferAttachmentParameteriv", "iiip", ""}, {"GetTexParameteriv", "iip", ""}, {"GetTexParameterfv", "iip", ""}, {"GetQueryObjectuiv", "oip", ""},
  {"GetActiveUniformBlockiv", "oiip", ""}, {"GetActiveUniformBlockName", "oiipp", ""}, {"GetActiveUniformsiv", "oipip", ""}, {"GetInternalformativ", "iiiip", ""},
  {"DrawBuffers", "ip", ""}, {"ReadBuffer", "i", ""}, {"InvalidateFramebuffer", "iip", ""}, {"FenceSync", "ii", "l"}, {"DeleteSync", "i", ""},
  {"ClientWaitSync", "iii", "u"}, {"VertexAttrib1fv", "ip", ""}, {"VertexAttrib2fv", "ip", ""}, {"VertexAttrib3fv", "ip", ""}, {"VertexAttrib4fv", "ip", ""},
  {"VertexAttribI4iv", "ip", ""}, {"VertexAttribI4uiv", "ip", ""}, {"ClearBufferiv", "iip", ""}, {"ClearBufferuiv", "iip", ""}, {"ClearBufferfv", "iip", ""},
  {"Uniform1fv", "oip", ""}, {"Uniform1iv", "oip", ""}, {"Uniform1uiv", "oip", ""}, {"Uniform2fv", "oip", ""}, {"Uniform2iv", "oip", ""}, {"Uniform2uiv", "oip", ""},
  {"Uniform3fv", "oip", ""}, {"Uniform3iv", "oip", ""}, {"Uniform3uiv", "oip", ""}, {"Uniform4fv", "oip", ""}, {"Uniform4iv", "oip", ""}, {"Uniform4uiv", "oip", ""},
  {"UniformMatrix2fv", "oiip", ""}, {"UniformMatrix3fv", "oiip", ""}, {"UniformMatrix4fv", "oiip", ""}, {"UniformMatrix2x3fv", "oiip", ""},
  {"UniformMatrix3x2fv", "oiip", ""}, {"UniformMatrix2x4fv", "oiip", ""}, {"UniformMatrix4x2fv", "oiip", ""}, {"UniformMatrix3x4fv", "oiip", ""},
  {"UniformMatrix4x3fv", "oiip", ""}
};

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

// Memory behind a buffer or a view of one. False for what's neither. What only looks like a DataView can't lead outside its buffer.
static bool pointer(JSContext *ctx, JSValueConst v, int64_t *to) {
  size_t off = 0, len, el, whole; uint8_t *p = NULL; bool is = true;
  if (JS_IsArrayBuffer(v)) p = JS_GetArrayBuffer(ctx, &whole, v);
  else if (JS_GetTypedArrayType(v) >= 0) { JSValue ab = JS_GetTypedArrayBuffer(ctx, v, &off, &len, &el); if (!JS_IsException(ab)) p = JS_GetArrayBuffer(ctx, &whole, ab); JS_FreeValue(ctx, ab); }
  else {
    JSValue b = JS_GetPropertyStr(ctx, v, "buffer"), o = JS_GetPropertyStr(ctx, v, "byteOffset"); int64_t at = -1;
    is = JS_IsArrayBuffer(b) && !JS_ToInt64(ctx, &at, o);
    if (is) { p = JS_GetArrayBuffer(ctx, &whole, b); is = at >= 0 && (size_t)at <= whole; off = at; }
    JS_FreeValue(ctx, b); JS_FreeValue(ctx, o);
  }
  *to = is && p ? (intptr_t)(p + off) : 0;
  return is;
}

// One GL function, by what its arguments are: i a whole number, f a float, o an object's number, p memory, s a name.
// Whole numbers and floats travel in registers of their own on x86-64, so this one shape fits every function of the library.
static JSValue js_gl(JSContext *ctx, JSValueConst self, int argc, JSValueConst *argv, int magic) {
  Call *c = &calls[magic];
  int64_t n[14] = {0}; float f[8] = {0}; int ni = 0, nf = 0; const char *s = NULL;
  bool ok = true; int memory[14], slot[14], many = 0;
  // Numbers and names first. Reading them can run the script's own code, and that could take away memory whose place is already known.
  for (int i = 0; c->sig[i]; i++) {
    JSValueConst v = i < argc ? argv[i] : JS_UNDEFINED;
    switch (c->sig[i]) {
      case 'p': case 'e': case 'a': case 't': case 'r': {
        int64_t k = 0; if (c->sig[i] != 'p' && !JS_IsObject(v) && !JS_IsNull(v) && !JS_IsUndefined(v)) JS_ToInt64(ctx, &k, v);
        memory[many] = i; slot[many++] = ni; n[ni++] = k; break;
      }
      case 'f': { double d = 0; JS_ToFloat64(ctx, &d, v); f[nf++] = d; break; }
      case 'o': { int64_t k = 0; if (JS_IsObject(v)) { JSValue q = JS_GetPropertyStr(ctx, v, "id"); JS_ToInt64(ctx, &k, q); JS_FreeValue(ctx, q); } n[ni++] = k; break; }
      case 's': n[ni++] = (intptr_t)(s = JS_ToCString(ctx, v)); break;
      default: { int64_t k = 0; if (!JS_IsUndefined(v) && !JS_IsNull(v)) JS_ToInt64(ctx, &k, v); n[ni++] = k; }
    }
  }
  for (int i = 0; i < many; i++) {
    JSValueConst v = memory[i] < argc ? argv[memory[i]] : JS_UNDEFINED; char kind = c->sig[memory[i]]; int64_t *k = &n[slot[i]];
    if (JS_IsObject(v) && !pointer(ctx, v, k)) ok = false;
    if (kind == 'p') continue;
    static void (*ask)(GLenum, GLint *);
    if (!ask) ask = (void (*)(GLenum, GLint *))proc("glGetIntegerv");
    GLint has = 0; ask(kind == 'e' ? 0x8895 : kind == 'a' ? 0x8894 : kind == 't' ? 0x88ef : 0x88ed, &has);
    // Memory only when no buffer is bound, a number only when one is. Pictures may be empty.
    if (JS_IsObject(v) ? has || (kind == 'r' && !*k) : !has && (*k || kind != 't')) ok = false;
  }
  if (JS_HasException(ctx)) { if (s) JS_FreeCString(ctx, s); return JS_EXCEPTION; }
  // As in a browser, a call that makes no sense does nothing.
  if (!ok) { if (s) JS_FreeCString(ctx, s); return JS_UNDEFINED; }
  int64_t r = ((int64_t (*)(int64_t, int64_t, int64_t, int64_t, int64_t, int64_t, float, float, float, float, float, float, float, float, int64_t, int64_t, int64_t, int64_t, int64_t, int64_t))c->f)(n[0], n[1], n[2], n[3], n[4], n[5], f[0], f[1], f[2], f[3], f[4], f[5], f[6], f[7], n[6], n[7], n[8], n[9], n[10], n[11]);
  if (s) JS_FreeCString(ctx, s);
  return c->ret == 'i' ? JS_NewInt32(ctx, (int32_t)r) : c->ret == 'u' ? JS_NewUint32(ctx, (uint32_t)r) : c->ret == 'b' ? JS_NewBool(ctx, (r & 255) != 0) : c->ret == 'l' ? JS_NewInt64(ctx, r) : JS_UNDEFINED;
}
// glBind("BindBuffer"): that function for scripts, if it's in the table.
static JSValue js_bind(JSContext *ctx, JSValueConst self, int argc, JSValueConst *argv) {
  const char *n = JS_ToCString(ctx, argv[0]);
  if (!n) return JS_EXCEPTION;
  JSValue v = JS_NULL;
  for (size_t i = 0; proc && i < sizeof TABLE / sizeof *TABLE; i++) if (!strcmp(TABLE[i].name, n)) {
    char b[80]; snprintf(b, sizeof b, "gl%s", n); void *f = proc(b);
    if (f && n_calls < 320) { calls[n_calls] = (Call){.f = f, .ret = *TABLE[i].ret}; strcpy(calls[n_calls].sig, TABLE[i].sig); v = JS_NewCFunctionMagic(ctx, js_gl, n, strlen(TABLE[i].sig), JS_CFUNC_generic_magic, n_calls++); }
  }
  JS_FreeCString(ctx, n);
  return v;
}
static JSValue js_source(JSContext *ctx, JSValueConst self, int argc, JSValueConst *argv) {
  static void (*f)(unsigned, int, const char *const *, const int *);
  if (!f) f = proc("glShaderSource");
  int32_t id = 0; JS_ToInt32(ctx, &id, argv[0]);
  const char *s = JS_ToCString(ctx, argv[1]);
  if (!s) return JS_EXCEPTION;
  f(id, 1, &s, NULL); JS_FreeCString(ctx, s);
  return JS_UNDEFINED;
}

int rjs_gl_init(JSContext *ctx, JSValue native) {
  JS_SetPropertyStr(ctx, native, "glOpen", JS_NewCFunction(ctx, js_open, "glOpen", 0));
  JS_SetPropertyStr(ctx, native, "glCurrent", JS_NewCFunction(ctx, js_current, "glCurrent", 1));
  JS_SetPropertyStr(ctx, native, "glBind", JS_NewCFunction(ctx, js_bind, "glBind", 1));
  JS_SetPropertyStr(ctx, native, "glSource", JS_NewCFunction(ctx, js_source, "glSource", 2));
  return 0;
}
