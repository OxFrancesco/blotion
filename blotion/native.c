// The part of Blotion that talks to other people's libraries: ffmpeg's for files, FreeType and HarfBuzz for type,
// and the kernel for worker processes. Every picture and every decision is made in Blood.
#define _GNU_SOURCE
#include <errno.h>
#include <math.h>
#include <pthread.h>
#include <signal.h>
#include <stdint.h>
#include <limits.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <sys/mman.h>
#include <sys/prctl.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

#include <libavcodec/avcodec.h>
#include <libavfilter/avfilter.h>
#include <libavfilter/buffersink.h>
#include <libavfilter/buffersrc.h>
#include <libavformat/avformat.h>
#include <libavutil/channel_layout.h>
#include <libavutil/display.h>
#include <libavutil/imgutils.h>
#include <libavutil/opt.h>
#include <libavutil/pixdesc.h>
#include <libswscale/swscale.h>

#include <dlfcn.h>
#include <libswresample/swresample.h>
#include <ft2build.h>
#include FT_FREETYPE_H
#include FT_OUTLINE_H
#include FT_TRUETYPE_TABLES_H
#include FT_MULTIPLE_MASTERS_H
#include <hb-ft.h>
#include <hb.h>

static _Thread_local char why[512];
#define FAIL(...) do { snprintf(why, sizeof why, __VA_ARGS__); return -1; } while (0)
#define P(h) ((void *)(intptr_t)(h))
#define H(p) ((int64_t)(intptr_t)(p))

static char *text_of(const uint8_t *s, size_t n) {
  char *t = malloc(n + 1);
  if (t) { memcpy(t, s, n); t[n] = 0; }
  return t;
}

// Asked before a file is opened, when a program sets it: 0 keeps the file shut, and `real` gets the path that was looked at, with no links left
// in it. The React player sets it, because there scripts say what to open.
int (*blot_gate)(const char *path, int font, char *real);
// The path to open for `p`, or null. Whoever opens a file opens what comes from here and never the words it was asked with: those may mean one
// file to the check and another to the library that reads it.
static char *checked(const char *p, int font) {
  char real[PATH_MAX];
  if (!blot_gate) return strdup(p);
  if (blot_gate(p, font, real)) return strdup(real);
  snprintf(why, sizeof why, "the project may not open %.300s", p);
  return NULL;
}
static char *checked_text(const uint8_t *path, size_t n, int font) { char *p = text_of(path, n), *r = checked(p, font); free(p); return r; }
// The same for Blood: how long the path is, or -1.
int64_t blot_may_open(const uint8_t *path, size_t n, uint8_t *out, size_t room) {
  char *r = checked_text(path, n, 0); if (!r) return -1;
  size_t k = strlen(r); if (k > room) { free(r); FAIL("a path is too long"); }
  memcpy(out, r, k); free(r);
  return k;
}

// ffmpeg opens the one file it was given. Some formats look for others beside it, or take a % in a name for a number.
static int only_this(AVFormatContext *f, AVIOContext **b, const char *url, int flags, AVDictionary **more) {
  if (!f->url || strcmp(url, f->url) || (flags & AVIO_FLAG_WRITE)) return AVERROR(EACCES);
  AVDictionary *o = NULL; av_dict_set(&o, "protocol_whitelist", "file", 0);
  int e = avio_open2(b, url, flags, &f->interrupt_callback, &o);
  av_dict_free(&o);
  return e;
}
// Opens a file with ffmpeg. Formats that are lists of other files or addresses stay out, and so do scripts: a file from somewhere else could
// otherwise name any file here. A web address is ffmpeg's own business, but only in programs that open what they like.
int blot_open_media(AVFormatContext **f, const char *p) {
  static char *ok;
  if (!blot_gate && (!strncasecmp(p, "http://", 7) || !strncasecmp(p, "https://", 8))) return avformat_open_input(f, p, NULL, NULL);
  if (!ok) {
    static const char *const lists[] = {"hls", "dash", "concat", "concatf", "webm_dash_manifest", "imf", "sdp", "rtsp", "rtp", "sap", "avisynth", "vapoursynth", "lavfi", "tty", "bin", "xbin", "mlv", "vobsub", "dvdvideo"};
    char *b = NULL; size_t n = 0; FILE *o = open_memstream(&b, &n); void *at = NULL; const AVInputFormat *d;
    while ((d = av_demuxer_iterate(&at))) {
      int bad = 0;
      for (size_t i = 0; i < sizeof lists / sizeof *lists; i++) { size_t k = strlen(lists[i]); if (!strncmp(d->name, lists[i], k) && (!d->name[k] || d->name[k] == ',')) bad = 1; }
      if (!bad) fprintf(o, "%s,", d->name);
    }
    fclose(o); if (n) b[n - 1] = 0;
    ok = b;
  }
  AVDictionary *o = NULL;
  av_dict_set(&o, "format_whitelist", ok, 0); av_dict_set(&o, "protocol_whitelist", "file", 0);
  if (blot_gate) {
    if (*p != '/' || !(*f = avformat_alloc_context())) { av_dict_free(&o); return AVERROR(EACCES); }
    (*f)->io_open = only_this; av_dict_set(&o, "pattern_type", "none", 0);
  }
  int e = avformat_open_input(f, p, NULL, &o);
  av_dict_free(&o);
  return e;
}

__attribute__((constructor)) static void hush(void) { av_log_set_level(AV_LOG_FATAL); }

// Why the last call failed.
uint64_t blot_why(uint8_t *out, size_t n) {
  size_t k = strlen(why);
  if (k > n) k = n;
  memcpy(out, why, k);
  return k;
}

// ---------------------------------------------------------------- reading video

typedef struct {
  AVFormatContext *f;
  AVCodecContext *c;
  AVPacket *pkt;
  AVFrame *cur, *next;  // `cur` is on screen until `next` is due
  struct SwsContext *sws;
  AVFrame *conv;
  int st, turn, alpha, have_cur, have_next, eof, pic;
  int64_t start;
  double tb;
  AVFilterGraph *tone;  // HDR footage goes through here
  AVFilterContext *in, *out;
  struct Anim *anim;    // an animated WebP, which ffmpeg doesn't read
} Video;

// Animated WebP, through libwebpdemux when the machine has it. Its declarations, so building needs no headers.
typedef struct { const uint8_t *bytes; size_t size; } WebBytes;
typedef struct { int mode, threads; uint32_t pad[7]; } WebOptions;
typedef struct { uint32_t w, h, loops, back, frames, pad[4]; } WebInfo;
typedef struct Anim {
  void *lib, *d;
  uint8_t *file;
  WebInfo info;
  int (*next)(void *, uint8_t **, int *);
  void (*reset)(void *), (*done)(void *);
  int from, to, shown, length;  // milliseconds
} Anim;

static void anim_free(Anim *a) { if (!a) return; if (a->d) a->done(a->d); if (a->lib) dlclose(a->lib); free(a->file); free(a); }

// NULL when the file isn't an animated WebP. `bad` is set when it is and can't be read.
static Anim *anim_open(const char *path, int *bad) {
  uint8_t head[21];
  FILE *f = fopen(path, "rb");
  *bad = 0;
  if (!f) return NULL;
  if (fread(head, 1, 21, f) != 21 || memcmp(head, "RIFF", 4) || memcmp(head + 8, "WEBPVP8X", 8) || !(head[20] & 2)) { fclose(f); return NULL; }
  *bad = 1;
  Anim *a = calloc(1, sizeof *a);
  fseek(f, 0, SEEK_END);
  size_t n = ftell(f);
  rewind(f);
  a->file = malloc(n);
  size_t got = a->file ? fread(a->file, 1, n, f) : 0;
  fclose(f);
  a->lib = dlopen("libwebpdemux.so.2", RTLD_NOW);
  if (!a->lib || got != n) { snprintf(why, sizeof why, a->lib ? "cannot read %.300s" : "animated WebP needs libwebpdemux: %.300s", path); anim_free(a); return NULL; }
  int (*init)(WebOptions *, int) = dlsym(a->lib, "WebPAnimDecoderOptionsInitInternal");
  void *(*make)(const WebBytes *, const WebOptions *, int) = dlsym(a->lib, "WebPAnimDecoderNewInternal");
  int (*info)(void *, WebInfo *) = dlsym(a->lib, "WebPAnimDecoderGetInfo");
  a->next = dlsym(a->lib, "WebPAnimDecoderGetNext"); a->reset = dlsym(a->lib, "WebPAnimDecoderReset"); a->done = dlsym(a->lib, "WebPAnimDecoderDelete");
  WebOptions o;
  WebBytes b = {a->file, n};
  if (!init || !make || !info || !a->next || !a->reset || !a->done || !init(&o, 0x0107)) { snprintf(why, sizeof why, "this libwebpdemux is too old"); a->d = NULL; anim_free(a); return NULL; }
  o.mode = 1; o.threads = 0;
  if (!(a->d = make(&b, &o, 0x0107)) || !info(a->d, &a->info)) { snprintf(why, sizeof why, "cannot read %.300s", path); anim_free(a); return NULL; }
  uint8_t *px; int t = 0;
  while (a->next(a->d, &px, &t)) a->length = t;
  a->reset(a->d);
  a->from = a->to = 0;
  a->shown = -1;
  *bad = 0;
  return a;
}

static void video_free(Video *v) {
  if (!v) return;
  avcodec_free_context(&v->c);
  avformat_close_input(&v->f);
  av_packet_free(&v->pkt);
  av_frame_free(&v->cur);
  av_frame_free(&v->next);
  av_frame_free(&v->conv);
  sws_freeContext(v->sws);
  avfilter_graph_free(&v->tone);
  anim_free(v->anim);
  free(v);
}

int64_t blot_video_open(const uint8_t *path, size_t n, int32_t threads) {
  char *p = checked_text(path, n, 0); if (!p) return -1;
  Video *v = calloc(1, sizeof *v);
  const AVCodec *dec = NULL;
  int e, bad;
  if ((v->anim = anim_open(p, &bad)) || bad) {
    free(p);
    if (bad) { video_free(v); return -1; }
    v->alpha = 1; v->conv = av_frame_alloc();
    return H(v);
  }
  if ((e = blot_open_media(&v->f, p)) < 0 || (e = avformat_find_stream_info(v->f, NULL)) < 0 ||
      (e = av_find_best_stream(v->f, AVMEDIA_TYPE_VIDEO, -1, -1, &dec, 0)) < 0) {
    snprintf(why, sizeof why, "cannot open video %.300s: %s", p, av_err2str(e));
    free(p); video_free(v);
    return -1;
  }
  v->st = e;
  AVStream *s = v->f->streams[v->st];
  // VP8 and VP9 carry transparency in a side stream that only libvpx reads.
  AVDictionaryEntry *a = av_dict_get(s->metadata, "alpha_mode", NULL, 0);
  if (a && a->value[0] == '1') {
    const AVCodec *x = avcodec_find_decoder_by_name(s->codecpar->codec_id == AV_CODEC_ID_VP8 ? "libvpx" : "libvpx-vp9");
    if (x) dec = x;
  }
  for (unsigned i = 0; i < v->f->nb_streams; i++) if ((int)i != v->st) v->f->streams[i]->discard = AVDISCARD_ALL;
  v->c = avcodec_alloc_context3(dec);
  avcodec_parameters_to_context(v->c, s->codecpar);
  v->c->thread_count = threads > 0 ? threads : 1;
  v->c->pkt_timebase = s->time_base;
  if ((e = avcodec_open2(v->c, dec, NULL)) < 0) {
    snprintf(why, sizeof why, "cannot decode %.300s: %s", p, av_err2str(e));
    free(p); video_free(v);
    return -1;
  }
  free(p);
  const AVPacketSideData *m = av_packet_side_data_get(s->codecpar->coded_side_data, s->codecpar->nb_coded_side_data, AV_PKT_DATA_DISPLAYMATRIX);
  if (m) v->turn = ((int)lround(-av_display_rotation_get((const int32_t *)m->data) / 90.0) % 4 + 4) % 4;
  v->tb = av_q2d(s->time_base);
  v->start = s->start_time == AV_NOPTS_VALUE ? 0 : s->start_time;
  enum AVPixelFormat pf = (enum AVPixelFormat)s->codecpar->format;
  const AVPixFmtDescriptor *d = av_pix_fmt_desc_get(a && a->value[0] == '1' ? AV_PIX_FMT_YUVA420P : pf);
  v->alpha = d && (d->flags & AV_PIX_FMT_FLAG_ALPHA) != 0;
  v->pkt = av_packet_alloc(); v->cur = av_frame_alloc(); v->next = av_frame_alloc(); v->conv = av_frame_alloc();
  return H(v);
}

// Width, height, has transparency, has sound, duration in microseconds, frames per second times 1000.
int32_t blot_video_info(int64_t h, int64_t *out, size_t n) {
  Video *v = P(h);
  if (n < 6) return -1;
  if (v->anim) { out[0] = v->anim->info.w & ~1; out[1] = v->anim->info.h & ~1; out[2] = 1; out[3] = 0; out[4] = v->anim->length * 1000LL; out[5] = v->anim->length ? v->anim->info.frames * 1000000LL / v->anim->length : 0; return 0; }
  AVStream *s = v->f->streams[v->st];
  int w = s->codecpar->width & ~1, g = s->codecpar->height & ~1;
  out[0] = v->turn & 1 ? g : w;
  out[1] = v->turn & 1 ? w : g;
  out[2] = v->alpha;
  out[3] = av_find_best_stream(v->f, AVMEDIA_TYPE_AUDIO, -1, -1, NULL, 0) >= 0;
  out[4] = s->duration != AV_NOPTS_VALUE ? (int64_t)(s->duration * v->tb * 1e6) : v->f->duration == AV_NOPTS_VALUE ? 0 : v->f->duration;
  AVRational r = av_guess_frame_rate(v->f, s, NULL);
  out[5] = r.den ? (int64_t)(av_q2d(r) * 1000 + .5) : 0;
  return 0;
}

static double when(Video *v, AVFrame *f) {
  int64_t t = f->best_effort_timestamp == AV_NOPTS_VALUE ? f->pts : f->best_effort_timestamp;
  return (t - v->start) * v->tb;
}

// The next picture out of the decoder, in the order they're shown.
static int pull(Video *v, AVFrame *f) {
  for (;;) {
    int e = avcodec_receive_frame(v->c, f);
    if (e == 0) return 1;
    if (e != AVERROR(EAGAIN)) return 0;
    for (;;) {
      e = av_read_frame(v->f, v->pkt);
      if (e < 0) { avcodec_send_packet(v->c, NULL); break; }
      if (v->pkt->stream_index == v->st) { avcodec_send_packet(v->c, v->pkt); av_packet_unref(v->pkt); break; }
      av_packet_unref(v->pkt);
    }
  }
}

// Seconds of the last keyframe at or before `t`, from the file's index. Below zero when the file has none.
double blot_video_key(int64_t h, double t) {
  Video *v = P(h);
  if (v->anim) return -1;
  AVStream *s = v->f->streams[v->st];
  int i = av_index_search_timestamp(s, (int64_t)(t / v->tb) + v->start, AVSEEK_FLAG_BACKWARD);
  if (i < 0) return -1;
  const AVIndexEntry *x = avformat_index_get_entry(s, i);
  return x ? (x->timestamp - v->start) * v->tb : -1;
}

static void turn_plane(uint8_t *d, const uint8_t *s, int stride, int w, int h, int turn) {
  if (turn == 0) { for (int y = 0; y < h; y++) memcpy(d + (size_t)y * w, s + (ptrdiff_t)y * stride, w); return; }
  if (turn == 2) { for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) d[(size_t)(h - 1 - y) * w + w - 1 - x] = s[(ptrdiff_t)y * stride + x]; return; }
  for (int y = 0; y < h; y++) for (int x = 0; x < w; x++)  // turned pictures are h wide
    d[turn == 1 ? (size_t)x * h + (h - 1 - y) : (size_t)(w - 1 - x) * h + y] = s[(ptrdiff_t)y * stride + x];
}

// HDR colours squeezed into what BT.709 can show.
static AVFrame *tone_map(Video *v, AVFrame *f) {
  if (!v->tone) {
    char a[400];
    snprintf(a, sizeof a, "video_size=%dx%d:pix_fmt=%d:time_base=1/1000:pixel_aspect=1/1:colorspace=%d:range=%d", f->width, f->height, f->format, f->colorspace, f->color_range);
    v->tone = avfilter_graph_alloc();
    v->tone->nb_threads = v->c ? v->c->thread_count : 1;
    AVFilterInOut *in = avfilter_inout_alloc(), *out = avfilter_inout_alloc();
    if (avfilter_graph_create_filter(&v->in, avfilter_get_by_name("buffer"), "in", a, NULL, v->tone) < 0 || avfilter_graph_create_filter(&v->out, avfilter_get_by_name("buffersink"), "out", NULL, NULL, v->tone) < 0) goto bad;
    out->name = av_strdup("in"); out->filter_ctx = v->in; in->name = av_strdup("out"); in->filter_ctx = v->out;
    if (avfilter_graph_parse_ptr(v->tone, "zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p", &in, &out, NULL) < 0 || avfilter_graph_config(v->tone, NULL) < 0) goto bad;
    avfilter_inout_free(&in); avfilter_inout_free(&out);
  }
  av_frame_unref(v->conv);
  if (av_buffersrc_add_frame_flags(v->in, f, AV_BUFFERSRC_FLAG_KEEP_REF) < 0 || av_buffersink_get_frame(v->out, v->conv) < 0) return NULL;
  return v->conv;
bad:
  avfilter_graph_free(&v->tone);
  return NULL;
}

static void turn_plane(uint8_t *d, const uint8_t *s, int stride, int w, int h, int turn);
static int32_t anim_frame(Video *v, double t, uint8_t *px, size_t n, uint8_t *al, size_t an) {
  Anim *a = v->anim;
  int ms = (int)(t * 1000 + .5), w = a->info.w & ~1, g = a->info.h & ~1;
  size_t k = (size_t)w * g;
  if (n < k * 3 / 2) FAIL("no room for the picture");
  if (ms >= a->length) ms = a->length - 1;
  if (a->shown >= 0 && ms >= a->from && ms < a->to) return 0;
  if (a->shown < 0 || ms < a->from) { a->reset(a->d); a->to = 0; }
  uint8_t *p = NULL;
  do { a->from = a->to; if (!a->next(a->d, &p, &a->to)) FAIL("this WebP is damaged"); } while (ms >= a->to);
  a->shown = 1;
  if (!v->sws) {
    v->sws = sws_getContext(w, g, AV_PIX_FMT_RGBA, w, g, AV_PIX_FMT_YUVA420P, SWS_BICUBIC | SWS_ACCURATE_RND | SWS_FULL_CHR_H_INP, NULL, NULL, NULL);
    sws_setColorspaceDetails(v->sws, sws_getCoefficients(SWS_CS_ITU709), 1, sws_getCoefficients(SWS_CS_ITU709), 0, 0, 1 << 16, 1 << 16);
    v->conv->format = AV_PIX_FMT_YUVA420P; v->conv->width = w; v->conv->height = g;
    av_frame_get_buffer(v->conv, 0);
  }
  const uint8_t *s[4] = {p};
  int ls[4] = {(int)a->info.w * 4};
  sws_scale(v->sws, s, ls, 0, g, v->conv->data, v->conv->linesize);
  AVFrame *f = v->conv;
  turn_plane(px, f->data[0], f->linesize[0], w, g, 0);
  turn_plane(px + k, f->data[1], f->linesize[1], w / 2, g / 2, 0);
  turn_plane(px + k + k / 4, f->data[2], f->linesize[2], w / 2, g / 2, 0);
  if (an >= k) turn_plane(al, f->data[3], f->linesize[3], w, g, 0);
  return 1;
}

// Moves the decoder until `cur` is the picture on screen at `t` seconds. 1 when that's another one than before.
static int video_reach(Video *v, double t) {
  const double slack = 1e-4;
  int fresh = 0;
  if (v->have_cur && t + slack < when(v, v->cur)) v->have_cur = v->have_next = 0, fresh = 2;
  else if (v->have_next && t > when(v, v->next) + 1.0) {
    double k = blot_video_key(H(v), t);
    if (k > when(v, v->next)) v->have_cur = v->have_next = 0, fresh = 2;
  } else if (!v->have_cur && !v->have_next && t > 0.5) fresh = 2;
  if (fresh == 2) {
    if (av_seek_frame(v->f, v->st, (int64_t)(t / v->tb) + v->start, AVSEEK_FLAG_BACKWARD) < 0) av_seek_frame(v->f, v->st, 0, AVSEEK_FLAG_BACKWARD);
    avcodec_flush_buffers(v->c);
    v->eof = 0;
  }
  if (!v->have_cur) {
    if (!pull(v, v->cur)) FAIL("no picture at %.3f s", t);
    v->have_cur = 1; fresh = 1; v->eof = 0;
  }
  while (!v->eof) {
    if (!v->have_next) { if (!pull(v, v->next)) { v->eof = 1; break; } v->have_next = 1; }
    if (when(v, v->next) > t + slack) break;
    AVFrame *x = v->cur; v->cur = v->next; v->next = x;
    av_frame_unref(v->next); v->have_next = 0; fresh = 1;
  }
  return fresh != 0;
}

// A decoded picture as planar 4:2:0, BT.709, limited range, plus its transparency when there's room for it.
// `v` only needs its size, turn, transparency and converters here, not a decoder.
static int32_t video_pixels(Video *v, AVFrame *f, int w, int g, uint8_t *px, size_t n, uint8_t *al, size_t an) {
  w &= ~1; g &= ~1;
  if (n < (size_t)w * g * 3 / 2) FAIL("no room for the picture");
  int full = f->color_range == AVCOL_RANGE_JPEG || f->format == AV_PIX_FMT_YUVJ420P;
  int rgb = (av_pix_fmt_desc_get(f->format)->flags & AV_PIX_FMT_FLAG_RGB) != 0;
  int old = f->colorspace == AVCOL_SPC_BT470BG || f->colorspace == AVCOL_SPC_SMPTE170M || (f->colorspace == AVCOL_SPC_UNSPECIFIED && g < 720 && !rgb);
  if ((f->color_trc == AVCOL_TRC_SMPTE2084 || f->color_trc == AVCOL_TRC_ARIB_STD_B67) && !v->alpha) {
    AVFrame *m = tone_map(v, f);
    if (m) { f = m; full = old = 0; }
  }
  if ((f->format != AV_PIX_FMT_YUV420P && f->format != AV_PIX_FMT_YUVA420P) || full || old) {
    enum AVPixelFormat to = v->alpha ? AV_PIX_FMT_YUVA420P : AV_PIX_FMT_YUV420P;
    if (!v->sws) {
      v->sws = sws_getContext(f->width, f->height, f->format, w, g, to, SWS_BICUBIC | SWS_ACCURATE_RND | SWS_FULL_CHR_H_INP, NULL, NULL, NULL);
      if (!v->sws) FAIL("cannot convert this pixel format");
      sws_setColorspaceDetails(v->sws, sws_getCoefficients(old ? SWS_CS_ITU601 : SWS_CS_ITU709), full || rgb, sws_getCoefficients(SWS_CS_ITU709), 0, 0, 1 << 16, 1 << 16);
      v->conv->format = to; v->conv->width = w; v->conv->height = g;
      av_frame_get_buffer(v->conv, 0);
    }
    sws_scale(v->sws, (const uint8_t *const *)f->data, f->linesize, 0, f->height, v->conv->data, v->conv->linesize);
    f = v->conv;
  }
  size_t a = (size_t)w * g;
  turn_plane(px, f->data[0], f->linesize[0], w, g, v->turn);
  turn_plane(px + a, f->data[1], f->linesize[1], w / 2, g / 2, v->turn);
  turn_plane(px + a + a / 4, f->data[2], f->linesize[2], w / 2, g / 2, v->turn);
  if (v->alpha && an >= a) { if (f->data[3]) turn_plane(al, f->data[3], f->linesize[3], w, g, v->turn); else memset(al, 255, a); }
  return 1;
}

// Copies the picture on screen at `t` seconds. Returns 1 for a new picture, 0 when it's the same one as last time and nothing was copied.
int32_t blot_video_frame(int64_t h, double t, uint8_t *px, size_t n, uint8_t *al, size_t an) {
  Video *v = P(h);
  if (v->anim) return anim_frame(v, t, px, n, al, an);
  int r = video_reach(v, t);
  return r <= 0 ? r : video_pixels(v, v->cur, v->c->width, v->c->height, px, n, al, an);
}

void blot_video_close(int64_t h) { video_free(P(h)); }

// ---------------------------------------------------------------- writing video

// What the file says about its colours: 0 for BT.709, 1 for BT.601, 2 for BT.2020. Only the numbers change, not the colours seen.
static int space;
int32_t blot_space(int32_t k) { space = k; return 0; }
static enum AVColorSpace space_tag(int rgb) { return rgb ? AVCOL_SPC_RGB : space == 1 ? AVCOL_SPC_SMPTE170M : space == 2 ? AVCOL_SPC_BT2020_NCL : AVCOL_SPC_BT709; }

// Whether an encoder is there and starts, for hardware ones that need the right card.
int32_t blot_enc_works(const uint8_t *name, size_t n, const uint8_t *pix, size_t pn, int32_t w, int32_t h) {
  char *t = text_of(name, n), *pf = text_of(pix, pn);
  enum AVPixelFormat fm = av_get_pix_fmt(pf);
  free(pf);
  const AVCodec *k = avcodec_find_encoder_by_name(t);
  free(t);
  if (!k) return 0;
  AVCodecContext *c = avcodec_alloc_context3(k);
  c->width = w; c->height = h; c->time_base = (AVRational){1, 30}; c->pix_fmt = fm;
  int e = avcodec_open2(c, k, NULL);
  avcodec_free_context(&c);
  return e >= 0;
}

typedef struct { AVCodecContext *c; AVFrame *f; AVPacket *p; struct SwsContext *sws; FILE *out; int w, h, alpha; uint8_t *held; } Enc;

static void put_nothing(void *o, uint8_t *d) { (void)o; (void)d; }

static int enc_flush(Enc *e) {
  for (;;) {
    int r = avcodec_receive_packet(e->c, e->p);
    if (r == AVERROR(EAGAIN) || r == AVERROR_EOF) return 0;
    if (r < 0) FAIL("encoding failed: %s", av_err2str(r));
    // WebM keeps transparency beside the picture.
    size_t extra = 0;
    const uint8_t *side = av_packet_get_side_data(e->p, AV_PKT_DATA_MATROSKA_BLOCKADDITIONAL, &extra);
    int64_t m[5] = {e->p->pts, e->p->dts, e->p->flags, e->p->size, side ? (int64_t)extra : 0};
    if (fwrite(m, sizeof m, 1, e->out) != 1 || fwrite(e->p->data, 1, e->p->size, e->out) != (size_t)e->p->size || (m[4] && fwrite(side, 1, extra, e->out) != extra)) FAIL("cannot write the video: %s", strerror(errno));
    av_packet_unref(e->p);
  }
}

// Opens an encoder whose packets go to `part`, to be joined by `blot_join`. `opts` is ffmpeg's own `key=value:key=value`.
int64_t blot_enc_open(const uint8_t *part, size_t pn, const uint8_t *codec, size_t cn, const uint8_t *pix, size_t xn, const uint8_t *opts, size_t on,
                      int32_t w, int32_t h, int32_t fps, int32_t every, int32_t threads, int32_t alpha) {
  char *path = text_of(part, pn), *name = text_of(codec, cn), *pf = text_of(pix, xn), *o = text_of(opts, on);
  Enc *e = calloc(1, sizeof *e);
  const AVCodec *k = avcodec_find_encoder_by_name(name);
  if (!k) FAIL("this ffmpeg has no encoder called %.60s", name);
  e->w = w; e->h = h; e->alpha = alpha;
  e->c = avcodec_alloc_context3(k);
  e->c->width = w; e->c->height = h;
  e->c->time_base = (AVRational){every, fps}; e->c->framerate = (AVRational){fps, every};
  e->c->pix_fmt = av_get_pix_fmt(pf);
  if (e->c->pix_fmt == AV_PIX_FMT_NONE) FAIL("unknown pixel format %.60s", pf);
  int rgb = (av_pix_fmt_desc_get(e->c->pix_fmt)->flags & AV_PIX_FMT_FLAG_RGB) != 0;
  e->c->colorspace = space_tag(rgb);
  e->c->color_primaries = AVCOL_PRI_BT709; e->c->color_trc = AVCOL_TRC_BT709;
  e->c->color_range = rgb ? AVCOL_RANGE_JPEG : AVCOL_RANGE_MPEG;
  e->c->thread_count = threads;
  e->c->flags |= AV_CODEC_FLAG_GLOBAL_HEADER;
  if (!strncmp(name, "prores", 6)) e->c->flags |= AV_CODEC_FLAG_BITEXACT;
  AVDictionary *d = NULL;
  av_dict_parse_string(&d, o, "=", ":", 0);
  int r = avcodec_open2(e->c, k, &d);
  if (r < 0) FAIL("the %.60s encoder refused its settings (%.200s): %s", name, o, av_err2str(r));
  const AVDictionaryEntry *left = av_dict_get(d, "", NULL, AV_DICT_IGNORE_SUFFIX);
  if (left) FAIL("the %.60s encoder has no option %.60s", name, left->key);
  av_dict_free(&d);
  e->f = av_frame_alloc(); e->p = av_packet_alloc();
  e->f->format = e->c->pix_fmt; e->f->width = w; e->f->height = h;
  e->f->colorspace = e->c->colorspace; e->f->color_range = e->c->color_range; e->f->color_primaries = e->c->color_primaries; e->f->color_trc = e->c->color_trc;
  enum AVPixelFormat have = alpha ? AV_PIX_FMT_YUVA420P : AV_PIX_FMT_YUV420P;
  if (e->c->pix_fmt != have || (space && !rgb)) {
    e->sws = sws_getContext(w, h, have, w, h, e->c->pix_fmt, SWS_BICUBIC | SWS_ACCURATE_RND | SWS_FULL_CHR_H_INT, NULL, NULL, NULL);
    if (!e->sws) FAIL("cannot turn pictures into %.60s", pf);
    const int *m = sws_getCoefficients(SWS_CS_ITU709), *to = space == 1 ? sws_getCoefficients(SWS_CS_ITU601) : space == 2 ? sws_getCoefficients(SWS_CS_BT2020) : m;
    sws_setColorspaceDetails(e->sws, m, 0, to, rgb, 0, 1 << 16, 1 << 16);
  }
  if (!(e->out = fopen(path, "wb"))) FAIL("cannot write %.300s: %s", path, strerror(errno));
  setvbuf(e->out, NULL, _IOFBF, 1 << 20);
  int64_t m[11] = {k->id, w, h, e->c->pix_fmt, e->c->profile, e->c->level, e->c->extradata_size, fps, e->c->codec_tag, e->c->bits_per_coded_sample, every};
  fwrite(m, sizeof m, 1, e->out);
  if (e->c->extradata_size) fwrite(e->c->extradata, 1, e->c->extradata_size, e->out);
  free(path); free(name); free(pf); free(o);
  return H(e);
}

int32_t blot_enc_frame(int64_t h, const uint8_t *px, size_t n, const uint8_t *al, size_t an, int64_t pts) {
  Enc *e = P(h);
  size_t a = (size_t)e->w * e->h;
  if (n < a * 3 / 2 || (e->alpha && an < a)) FAIL("the picture is too small");
  uint8_t *d[4] = {(uint8_t *)px, (uint8_t *)px + a, (uint8_t *)px + a + a / 4, e->alpha ? (uint8_t *)al : NULL};
  int ls[4] = {e->w, e->w / 2, e->w / 2, e->alpha ? e->w : 0};
  AVFrame *f = e->f;
  if (e->sws) {
    // Encoders with frame threads keep a picture for a while, so each gets its own.
    av_frame_unref(f);
    f->format = e->c->pix_fmt; f->width = e->w; f->height = e->h;
    f->colorspace = e->c->colorspace; f->color_range = e->c->color_range; f->color_primaries = e->c->color_primaries; f->color_trc = e->c->color_trc;
    if (av_frame_get_buffer(f, 0) < 0) FAIL("out of memory");
    sws_scale(e->sws, (const uint8_t *const *)d, ls, 0, e->h, f->data, f->linesize);
  } else {
    memcpy(f->data, d, sizeof d); memcpy(f->linesize, ls, sizeof ls);
    // x264 and x265 copy the picture before they return. Everyone else is handed a copy by ffmpeg.
    if (!strncmp(e->c->codec->name, "libx26", 6)) f->buf[0] = av_buffer_create(d[0], a * 3 / 2, put_nothing, NULL, AV_BUFFER_FLAG_READONLY);
  }
  f->pts = pts;
  f->pict_type = AV_PICTURE_TYPE_NONE;
  int r = avcodec_send_frame(e->c, f);
  if (!e->sws) av_buffer_unref(&f->buf[0]);
  if (r < 0) FAIL("encoding failed: %s", av_err2str(r));
  return enc_flush(e);
}

int32_t blot_enc_close(int64_t h) {
  Enc *e = P(h);
  avcodec_send_frame(e->c, NULL);
  int r = enc_flush(e);
  if (fclose(e->out)) { snprintf(why, sizeof why, "cannot finish the video: %s", strerror(errno)); r = -1; }
  avcodec_free_context(&e->c); av_frame_free(&e->f); av_packet_free(&e->p); sws_freeContext(e->sws); free(e->held); free(e);
  return r;
}

// Joins parts (paths split by newlines, in order) and the sound into one file. `audio` is stereo floats at `rate`.
int64_t blot_join(const uint8_t *out, size_t on, const uint8_t *parts, size_t pn, const float *audio, size_t an, uint64_t samples, int32_t rate, const uint8_t *acodec, size_t kn, int64_t abits, const uint8_t *comment, size_t mn) {
  if (an < samples * 2) FAIL("the sound is shorter than it says");
  char *path = text_of(out, on), *list = text_of(parts, pn), *ac = text_of(acodec, kn), *note = text_of(comment, mn);
  float *made = NULL;
  const char *hz = strstr(note, "-rate=");
  if (hz && samples && atoi(hz + 6) > 0 && atoi(hz + 6) != rate) {
    // Another sample rate than the one sounds are mixed at.
    int to = atoi(hz + 6);
    SwrContext *s = NULL;
    AVChannelLayout two = AV_CHANNEL_LAYOUT_STEREO;
    int64_t room = av_rescale_rnd(samples, to, rate, AV_ROUND_UP) + 4096;
    made = malloc(room * 2 * sizeof(float));
    if (swr_alloc_set_opts2(&s, &two, AV_SAMPLE_FMT_FLT, to, &two, AV_SAMPLE_FMT_FLT, rate, 0, NULL) < 0 || swr_init(s) < 0 || !made) FAIL("cannot change the sample rate");
    uint8_t *o = (uint8_t *)made;
    const uint8_t *in = (const uint8_t *)audio;
    int got = swr_convert(s, &o, (int)room, &in, (int)samples);
    o = (uint8_t *)(made + (size_t)got * 2);
    got += swr_convert(s, &o, (int)(room - got), NULL, 0);
    swr_free(&s);
    audio = made; samples = got; rate = to;
  }
  AVFormatContext *f = NULL;
  int e = avformat_alloc_output_context2(&f, NULL, NULL, path);
  if (e < 0) FAIL("cannot tell what kind of file %.300s should be", path);
  AVStream *vs = NULL, *as = NULL;
  AVCodecContext *a = NULL;
  AVPacket *p = av_packet_alloc();
  AVFrame *af = NULL;
  size_t at = 0;
  int64_t shift = 0, seen = 0, vend = 0;
  double fps = 1;
  AVRational tick = {1, 1};
  if (*list) vs = avformat_new_stream(f, NULL);
  if (samples) {
    const AVCodec *k = avcodec_find_encoder_by_name(ac);
    if (!k) FAIL("this ffmpeg has no encoder called %.60s", ac);
    a = avcodec_alloc_context3(k);
    a->sample_rate = rate; a->bit_rate = abits;
    const enum AVSampleFormat *fm = NULL;
#if LIBAVCODEC_VERSION_INT >= AV_VERSION_INT(61, 13, 100)
    avcodec_get_supported_config(a, k, AV_CODEC_CONFIG_SAMPLE_FORMAT, 0, (const void **)&fm, NULL);
#else
    fm = k->sample_fmts; // ffmpeg before 7.1, such as Ubuntu 24.04's
#endif
    a->sample_fmt = fm ? fm[0] : AV_SAMPLE_FMT_FLTP;
    av_channel_layout_default(&a->ch_layout, 2);
    a->time_base = (AVRational){1, rate};
    if (f->oformat->flags & AVFMT_GLOBALHEADER) a->flags |= AV_CODEC_FLAG_GLOBAL_HEADER;
    a->strict_std_compliance = FF_COMPLIANCE_EXPERIMENTAL;
    if ((e = avcodec_open2(a, k, NULL)) < 0) FAIL("the sound encoder would not start: %s", av_err2str(e));
    as = avformat_new_stream(f, NULL);
    as->time_base = a->time_base;
    avcodec_parameters_from_context(as->codecpar, a);
    af = av_frame_alloc();
  }
  int open = 0;
  char *save = NULL, *one = *list ? strtok_r(list, "\n", &save) : NULL;
  do {
    FILE *in = NULL;
    int64_t m[11];
    if (one) {
      if (!(in = fopen(one, "rb")) || fread(m, sizeof m, 1, in) != 1) FAIL("a part of the video is missing: %.300s", one);
      setvbuf(in, NULL, _IOFBF, 1 << 20);
      uint8_t *x = av_mallocz(m[6] + AV_INPUT_BUFFER_PADDING_SIZE);
      if (m[6] && fread(x, 1, m[6], in) != (size_t)m[6]) FAIL("a part of the video is cut short");
      if (!open) {
        AVCodecParameters *c = vs->codecpar;
        c->codec_type = AVMEDIA_TYPE_VIDEO; c->codec_id = m[0]; c->width = m[1]; c->height = m[2]; c->format = m[3]; c->profile = m[4]; c->level = m[5];
        c->codec_tag = av_codec_get_id(f->oformat->codec_tag, m[8]) == (enum AVCodecID)m[0] ? m[8] : 0;
        if (c->codec_id == AV_CODEC_ID_HEVC) c->codec_tag = MKTAG('h', 'v', 'c', '1');
        c->bits_per_coded_sample = m[9];
        int rgb = (av_pix_fmt_desc_get(m[3])->flags & AV_PIX_FMT_FLAG_RGB) != 0;
        c->color_space = space_tag(rgb); c->color_primaries = AVCOL_PRI_BT709; c->color_trc = AVCOL_TRC_BT709; c->color_range = rgb ? AVCOL_RANGE_JPEG : AVCOL_RANGE_MPEG;
        c->extradata = x; c->extradata_size = m[6];
        tick = (AVRational){(int)m[10], (int)m[7]};
        fps = av_q2d(av_inv_q(tick));
        vs->time_base = tick; vs->avg_frame_rate = vs->r_frame_rate = av_inv_q(tick);
        if (strchr(av_get_pix_fmt_name(m[3]), 'a') && (c->codec_id == AV_CODEC_ID_VP9 || c->codec_id == AV_CODEC_ID_VP8)) av_dict_set(&vs->metadata, "alpha_mode", "1", 0);
      } else av_free(x);
    }
    if (!open) {
      // Lines of key=value. Those that start with a dash are for us.
      char *keep = NULL;
      for (char *q = strtok_r(note, "\n", &keep); q; q = strtok_r(NULL, "\n", &keep)) {
        char *v = strchr(q, '=');
        if (!v) continue;
        *v = 0;
        if (*q != '-') av_dict_set(&f->metadata, q, v + 1, 0);
      }
      if (!(f->oformat->flags & AVFMT_NOFILE) && (e = avio_open(&f->pb, path, AVIO_FLAG_WRITE)) < 0) FAIL("cannot write %.300s: %s", path, av_err2str(e));
      AVDictionary *d = NULL;
      if (!strcmp(f->oformat->name, "mp4") || !strcmp(f->oformat->name, "mov")) av_dict_set(&d, "movflags", "+faststart+use_metadata_tags", 0);
      if ((e = avformat_write_header(f, &d)) < 0) FAIL("%.300s can't hold this video: %s", path, av_err2str(e));
      av_dict_free(&d);
      open = 1;
    }
    for (;;) {
      int64_t q[5];
      int got = in && fread(q, sizeof q, 1, in) == 1;
      double vt = got ? (double)(q[1] + shift) / fps : in ? (double)vend / fps : 1e18;
      // Sound goes in just ahead of the pictures it belongs to.
      while (a && at < samples && (double)at / rate <= vt + .5) {
        int want = a->frame_size ? a->frame_size : 1024;
        size_t left = samples - at;
        av_frame_unref(af);
        af->nb_samples = left < (size_t)want ? (int)left : want; af->format = a->sample_fmt; af->sample_rate = rate;
        av_channel_layout_copy(&af->ch_layout, &a->ch_layout);
        av_frame_get_buffer(af, 0);
        for (int i = 0; i < af->nb_samples; i++) for (int c = 0; c < 2; c++) {
          float s = audio[(at + i) * 2 + c];
          s = s > 1 ? 1 : s < -1 ? -1 : s;
          switch (a->sample_fmt) {
            case AV_SAMPLE_FMT_FLTP: ((float *)af->data[c])[i] = s; break;
            case AV_SAMPLE_FMT_FLT: ((float *)af->data[0])[i * 2 + c] = s; break;
            case AV_SAMPLE_FMT_S16: ((int16_t *)af->data[0])[i * 2 + c] = lrintf(s * 32767); break;
            case AV_SAMPLE_FMT_S16P: ((int16_t *)af->data[c])[i] = lrintf(s * 32767); break;
            case AV_SAMPLE_FMT_S32: ((int32_t *)af->data[0])[i * 2 + c] = (int32_t)lrint(s * 2147483647.0); break;
            case AV_SAMPLE_FMT_S32P: ((int32_t *)af->data[c])[i] = (int32_t)lrint(s * 2147483647.0); break;
            default: FAIL("the sound encoder wants an unusual format");
          }
        }
        af->pts = at; at += af->nb_samples;
        if (avcodec_send_frame(a, af) < 0) FAIL("the sound could not be encoded");
        if (at >= samples) avcodec_send_frame(a, NULL);
        while (avcodec_receive_packet(a, p) == 0) {
          p->stream_index = as->index;
          av_packet_rescale_ts(p, a->time_base, as->time_base);
          if ((e = av_interleaved_write_frame(f, p)) < 0) FAIL("cannot write the sound: %s", av_err2str(e));
        }
      }
      if (!got) break;
      if (av_new_packet(p, q[3]) < 0 || fread(p->data, 1, q[3], in) != (size_t)q[3]) FAIL("a part of the video is cut short");
      if (q[4]) { uint8_t *x = av_packet_new_side_data(p, AV_PKT_DATA_MATROSKA_BLOCKADDITIONAL, q[4]); if (!x || fread(x, 1, q[4], in) != (size_t)q[4]) FAIL("a part of the video is cut short"); }
      p->pts = q[0]; p->dts = q[1]; p->flags = q[2]; p->duration = 1; p->stream_index = vs->index;
      if (q[0] + 1 > vend) vend = q[0] + 1;
      av_packet_rescale_ts(p, tick, vs->time_base);
      if ((e = av_interleaved_write_frame(f, p)) < 0) FAIL("cannot write the video: %s", av_err2str(e));
      seen++;
    }
    if (in) fclose(in);
    one = one ? strtok_r(NULL, "\n", &save) : NULL;
  } while (one);
  if ((e = av_write_trailer(f)) < 0) FAIL("cannot finish %.300s: %s", path, av_err2str(e));
  if (f->pb) avio_closep(&f->pb);
  avformat_free_context(f); av_packet_free(&p); av_frame_free(&af); avcodec_free_context(&a);
  free(path); free(list); free(ac); free(note); free(made);
  return seen;
}

// Writes one picture as PNG, JPEG or WebP, by the file's ending. Returns the bytes written into `mem` when there's no path.
int64_t blot_still(const uint8_t *path, size_t pn, const uint8_t *kind, size_t kn, const uint8_t *px, size_t n, const uint8_t *al, size_t an, int32_t w, int32_t h, int32_t quality, uint8_t *mem, size_t cap) {
  char *p = text_of(path, pn), *k = text_of(kind, kn);
  int jpg = !strcmp(k, "jpeg") || !strcmp(k, "jpg"), webp = !strcmp(k, "webp");
  int alpha = an > 0 && !jpg;
  const AVCodec *c = avcodec_find_encoder_by_name(jpg ? "mjpeg" : webp ? "libwebp" : "png");
  if (!c) FAIL("this ffmpeg can't write %.20s", k);
  AVCodecContext *x = avcodec_alloc_context3(c);
  x->width = w; x->height = h; x->time_base = (AVRational){1, 1};
  x->pix_fmt = jpg ? AV_PIX_FMT_YUVJ420P : webp ? (alpha ? AV_PIX_FMT_YUVA420P : AV_PIX_FMT_YUV420P) : alpha ? AV_PIX_FMT_RGBA : AV_PIX_FMT_RGB24;
  x->thread_count = 1;
  if (jpg) { x->flags |= AV_CODEC_FLAG_QSCALE; x->global_quality = FF_QP2LAMBDA * (quality >= 100 ? 1 : 1 + (100 - quality) * 30 / 100); x->color_range = AVCOL_RANGE_JPEG; }
  if (webp) av_opt_set_double(x->priv_data, "quality", quality, 0);
  if (!jpg && !webp) x->compression_level = 3;
  int e = avcodec_open2(x, c, NULL);
  if (e < 0) FAIL("cannot write %.20s: %s", k, av_err2str(e));
  AVFrame *f = av_frame_alloc();
  f->format = x->pix_fmt; f->width = w; f->height = h;
  if (jpg) f->quality = x->global_quality;
  av_frame_get_buffer(f, 0);
  enum AVPixelFormat have = alpha ? AV_PIX_FMT_YUVA420P : AV_PIX_FMT_YUV420P;
  struct SwsContext *s = sws_getContext(w, h, have, w, h, x->pix_fmt, SWS_BICUBIC | SWS_ACCURATE_RND | SWS_FULL_CHR_H_INT, NULL, NULL, NULL);
  const int *m = sws_getCoefficients(SWS_CS_ITU709), *old = sws_getCoefficients(SWS_CS_ITU601);
  // JPEG and WebP readers assume the older colour matrix.
  sws_setColorspaceDetails(s, m, 0, jpg || webp ? old : m, !webp, 0, 1 << 16, 1 << 16);
  size_t a = (size_t)w * h;
  const uint8_t *d[4] = {px, px + a, px + a + a / 4, alpha ? al : NULL};
  int ls[4] = {w, w / 2, w / 2, alpha ? w : 0};
  if (n < a * 3 / 2) FAIL("the picture is too small");
  sws_scale(s, d, ls, 0, h, f->data, f->linesize);
  AVPacket *q = av_packet_alloc();
  if ((e = avcodec_send_frame(x, f)) < 0 || (e = avcodec_send_frame(x, NULL)) < 0 || (e = avcodec_receive_packet(x, q)) < 0) FAIL("cannot write %.20s: %s", k, av_err2str(e));
  int64_t size = q->size;
  if (*p) {
    FILE *o = fopen(p, "wb");
    if (!o || fwrite(q->data, 1, size, o) != (size_t)size || fclose(o)) FAIL("cannot write %.300s: %s", p, strerror(errno));
  } else if ((size_t)size > cap) FAIL("the picture doesn't fit");
  else memcpy(mem, q->data, size);
  av_packet_free(&q); av_frame_free(&f); avcodec_free_context(&x); sws_freeContext(s); free(p); free(k);
  return size;
}

// ---------------------------------------------------------------- reading sound

typedef struct { float *s; size_t n, cap; } Sound;

static int sink_all(AVFilterContext *sink, AVFrame *o, Sound *out) {
  int e;
  while ((e = av_buffersink_get_frame(sink, o)) >= 0) {
    size_t k = (size_t)o->nb_samples * 2;
    if (out->n + k > out->cap) { out->cap = (out->n + k) * 2; out->s = realloc(out->s, out->cap * sizeof(float)); if (!out->s) return -1; }
    memcpy(out->s + out->n, o->data[0], k * sizeof(float));
    out->n += k;
    av_frame_unref(o);
  }
  return e == AVERROR(EAGAIN) || e == AVERROR_EOF ? 0 : e;
}

// Reads sound from `from` for `len` seconds (all of it when below zero) as stereo floats at `rate`, through ffmpeg's `filter` when it isn't empty.
int64_t blot_audio_open(const uint8_t *path, size_t n, const uint8_t *filter, size_t fn, double from, double len, int32_t rate) {
  char *p = checked_text(path, n, 0); if (!p) return -1;
  char *fl = text_of(filter, fn);
  AVFormatContext *f = NULL;
  const AVCodec *d = NULL;
  int e, st;
  if ((e = blot_open_media(&f, p)) < 0 || (e = avformat_find_stream_info(f, NULL)) < 0) FAIL("cannot open sound %.300s: %s", p, av_err2str(e));
  if ((st = av_find_best_stream(f, AVMEDIA_TYPE_AUDIO, -1, -1, &d, 0)) < 0) { avformat_close_input(&f); FAIL("%.300s has no sound", p); }
  for (unsigned i = 0; i < f->nb_streams; i++) if ((int)i != st) f->streams[i]->discard = AVDISCARD_ALL;
  AVStream *s = f->streams[st];
  AVCodecContext *c = avcodec_alloc_context3(d);
  avcodec_parameters_to_context(c, s->codecpar);
  c->pkt_timebase = s->time_base;
  if ((e = avcodec_open2(c, d, NULL)) < 0) FAIL("cannot decode sound %.300s: %s", p, av_err2str(e));
  if (from > 1) av_seek_frame(f, st, (int64_t)((from - .5) / av_q2d(s->time_base)) + (s->start_time == AV_NOPTS_VALUE ? 0 : s->start_time), AVSEEK_FLAG_BACKWARD);
  AVFilterGraph *g = avfilter_graph_alloc();
  g->nb_threads = 1;
  AVFilterContext *src = NULL, *sink = NULL;
  char lay[128], arg[512], chain[1400], cut[128] = "";
  if (c->ch_layout.order == AV_CHANNEL_ORDER_UNSPEC) av_channel_layout_default(&c->ch_layout, c->ch_layout.nb_channels);
  av_channel_layout_describe(&c->ch_layout, lay, sizeof lay);
  snprintf(arg, sizeof arg, "time_base=1/%d:sample_rate=%d:sample_fmt=%s:channel_layout=%s", c->sample_rate, c->sample_rate, av_get_sample_fmt_name(c->sample_fmt), lay);
  if (len >= 0) snprintf(cut, sizeof cut, ":duration=%.6f", len);
  // A file whose sound starts late keeps its silence, so times stay true.
  snprintf(chain, sizeof chain, "aresample=async=1:first_pts=0,atrim=start=%.6f%s,asetpts=PTS-STARTPTS%s%s,aresample=%d,aformat=sample_fmts=flt:channel_layouts=stereo", from, cut, *fl ? "," : "", fl, rate);
  if (from > 1) snprintf(chain, sizeof chain, "atrim=start=%.6f%s,asetpts=PTS-STARTPTS%s%s,aresample=%d,aformat=sample_fmts=flt:channel_layouts=stereo", from, cut, *fl ? "," : "", fl, rate);
  if (avfilter_graph_create_filter(&src, avfilter_get_by_name("abuffer"), "in", arg, NULL, g) < 0 || avfilter_graph_create_filter(&sink, avfilter_get_by_name("abuffersink"), "out", NULL, NULL, g) < 0) FAIL("cannot set up the sound");
  AVFilterInOut *in = avfilter_inout_alloc(), *ou = avfilter_inout_alloc();
  ou->name = av_strdup("in"); ou->filter_ctx = src; in->name = av_strdup("out"); in->filter_ctx = sink;
  if ((e = avfilter_graph_parse_ptr(g, chain, &in, &ou, NULL)) < 0 || (e = avfilter_graph_config(g, NULL)) < 0) FAIL("ffmpeg refused the sound filter %.200s: %s", fl, av_err2str(e));
  AVPacket *pk = av_packet_alloc();
  AVFrame *a = av_frame_alloc(), *o = av_frame_alloc();
  Sound *out = calloc(1, sizeof *out);
  double base = s->start_time == AV_NOPTS_VALUE ? 0 : s->start_time * av_q2d(s->time_base);
  if (f->start_time != AV_NOPTS_VALUE && f->start_time / 1e6 < base) base = f->start_time / 1e6;
  int done = 0;
  while (!done) {
    e = av_read_frame(f, pk);
    if (e >= 0 && pk->stream_index != st) { av_packet_unref(pk); continue; }
    avcodec_send_packet(c, e < 0 ? NULL : pk);
    av_packet_unref(pk);
    while (avcodec_receive_frame(c, a) == 0) {
      double t = a->best_effort_timestamp == AV_NOPTS_VALUE ? 0 : a->best_effort_timestamp * av_q2d(s->time_base) - base;
      a->pts = llround(t * c->sample_rate);
      if (len >= 0 && t > from + len + 1) done = 1;
      if (av_buffersrc_add_frame(src, a) < 0) { done = 1; break; }
      if (sink_all(sink, o, out) < 0) { done = 1; break; }
    }
    if (e < 0) done = 1;
  }
  if (av_buffersrc_add_frame(src, NULL) >= 0) sink_all(sink, o, out);
  av_packet_free(&pk); av_frame_free(&a); av_frame_free(&o);
  avfilter_graph_free(&g); avcodec_free_context(&c); avformat_close_input(&f);
  avfilter_inout_free(&in); avfilter_inout_free(&ou);
  free(p); free(fl);
  return H(out);
}

uint64_t blot_audio_len(int64_t h) { return ((Sound *)P(h))->n / 2; }

void blot_audio_take(int64_t h, float *out, size_t n) {
  Sound *s = P(h);
  memcpy(out, s->s, (n < s->n ? n : s->n) * sizeof(float));
  free(s->s); free(s);
}

// ---------------------------------------------------------------- type

static FT_Library ft;
typedef struct { FT_Face face; hb_font_t *hb; double size, weight, optical, slant, bold; double set; char tune[256], had[128]; hb_feature_t tags[24]; unsigned count; int back; } Face;

int64_t blot_font_open(const uint8_t *path, size_t n) {
  if (!ft && FT_Init_FreeType(&ft)) FAIL("FreeType would not start");
  char *p = checked_text(path, n, 1); if (!p) return -1;
  Face *f = calloc(1, sizeof *f);
  if (FT_New_Face(ft, p, 0, &f->face)) FAIL("cannot open font %.300s", p);
  free(p);
  f->hb = hb_ft_font_create_referenced(f->face);
  hb_ft_font_set_load_flags(f->hb, FT_IS_SCALABLE(f->face) ? FT_LOAD_NO_HINTING | FT_LOAD_NO_BITMAP : FT_LOAD_COLOR);
  return H(f);
}

// Size in pixels, and a weight for fonts that hold a range of them.
static void face_set(Face *f, double size, double weight) {
  double optical = f->optical > 0 ? f->optical : size;
  const char *axes = strchr(f->tune, '|');
  axes = axes ? axes + 1 : "";
  if (f->size == size && f->weight == weight && f->set == optical && !strcmp(f->had, axes)) return;
  if (!FT_IS_SCALABLE(f->face) && FT_HAS_FIXED_SIZES(f->face)) FT_Select_Size(f->face, f->face->num_fixed_sizes - 1);
  if (FT_IS_SCALABLE(f->face)) FT_Set_Char_Size(f->face, 0, (FT_F26Dot6)lround(size * 64), 72, 72);
  FT_MM_Var *mm = NULL;
  if ((weight > 0 || *axes || *f->had) && FT_HAS_MULTIPLE_MASTERS(f->face) && !FT_Get_MM_Var(f->face, &mm)) {
    FT_Fixed at[16];
    for (FT_UInt i = 0; i < mm->num_axis && i < 16; i++) {
      FT_Var_Axis *x = &mm->axis[i];
      at[i] = x->def;
      double v = x->tag == FT_MAKE_TAG('w', 'g', 'h', 't') && weight > 0 ? weight : x->tag == FT_MAKE_TAG('o', 'p', 's', 'z') ? optical : x->def / 65536.0;
      // An axis asked for by name, as in `wdth=80,`.
      char tag[6] = {(char)(x->tag >> 24), (char)(x->tag >> 16), (char)(x->tag >> 8), (char)x->tag, '=', 0};
      const char *own = strstr(axes, tag);
      if (own) v = strtod(own + 5, NULL);
      FT_Fixed w = (FT_Fixed)(v * 65536);
      at[i] = w < x->minimum ? x->minimum : w > x->maximum ? x->maximum : w;
    }
    FT_Set_Var_Design_Coordinates(f->face, mm->num_axis, at);
    FT_Done_MM_Var(ft, mm);
  }
  hb_ft_font_changed(f->hb);
  f->size = size; f->weight = weight; f->set = optical;
  snprintf(f->had, sizeof f->had, "%s", axes);
}

// Font features in HarfBuzz's words, then a bar and axes: `tnum=1,ss01=1,|wdth=80,`. `back` shapes from right to left.
int32_t blot_tune(int64_t h, const uint8_t *s, size_t n, int32_t back) {
  Face *f = P(h);
  f->back = back;
  if (n >= sizeof f->tune) n = sizeof f->tune - 1;
  if (strlen(f->tune) == n && !memcmp(f->tune, s, n)) return 0;
  memcpy(f->tune, s, n); f->tune[n] = 0; f->count = 0;
  for (char *p = f->tune; *p && *p != '|' && f->count < 24;) {
    size_t k = strcspn(p, ",|");
    if (k && hb_feature_from_string(p, (int)k, &f->tags[f->count])) f->count++;
    p += k; if (*p == ',') p++;
  }
  return 0;
}

// How much a font that only holds pictures at one size has to grow. 1 for the others.
static double face_scale(Face *f, double size) { return FT_IS_SCALABLE(f->face) || !f->face->size->metrics.y_ppem ? 1 : size / f->face->size->metrics.y_ppem; }

// What the next calls draw with: the optical size (0 for the real one), a lean for fonts without an italic, and extra weight for fonts without a bold.
int32_t blot_dress(int64_t h, double optical, double slant, double bold) {
  Face *f = P(h);
  f->optical = optical; f->slant = slant; f->bold = bold;
  return 0;
}
static void face_dress(Face *f, double size) {
  FT_Outline *o = &f->face->glyph->outline;
  // As thick as browsers make it: a 24th of a small size, a 32nd of a large one.
  if (f->bold > 0) { double k = size <= 9 ? 1.0 / 24 : size >= 36 ? 1.0 / 32 : 1.0 / 24 + (size - 9) / 27 * (1.0 / 32 - 1.0 / 24), g = size * k * 64; FT_Outline_Embolden(o, lround(g)); FT_Outline_Translate(o, -lround(g / 2), -lround(g / 2)); }
  if (f->slant > 0) { FT_Matrix m = {65536, (FT_Fixed)(f->slant * 65536), 0, 65536}; FT_Outline_Transform(o, &m); }
}

// Ascent and descent in pixels.
int32_t blot_font_box(int64_t h, double size, double weight, double *out, size_t n) {
  Face *f = P(h);
  if (n < 3) return -1;
  face_set(f, size, weight);
  if (n >= 5) { double u = f->face->units_per_EM ? size / f->face->units_per_EM : 0; out[3] = -f->face->underline_position * u; out[4] = f->face->underline_thickness * u; }
  double k = f->face->units_per_EM ? size / f->face->units_per_EM : 0;
  out[0] = f->face->ascender * k; out[1] = -f->face->descender * k; out[2] = f->face->height * k;
  if (n >= 6) { TT_OS2 *t = FT_Get_Sfnt_Table(f->face, FT_SFNT_OS2); out[5] = t && t->version >= 2 && t->sxHeight > 0 ? t->sxHeight * k : size / 2; }
  return 0;
}

// Whether a font holds coloured pictures rather than outlines.
int32_t blot_in_color(int64_t h) { FT_Face f = ((Face *)P(h))->face; return FT_HAS_COLOR(f) && !FT_IS_SCALABLE(f); }

// Whether a font can draw a character.
int32_t blot_covers(int64_t h, uint32_t c) { return FT_Get_Char_Index(((Face *)P(h))->face, c) != 0; }

// Shapes a line. For every glyph: its number, x, y and the byte of the text it came from. Returns how many, and the line's width in the last slot.
int64_t blot_shape(int64_t h, double size, double weight, double tracking, const uint8_t *s, size_t n, double *out, size_t cap) {
  Face *f = P(h);
  face_set(f, size, weight);
  hb_buffer_t *b = hb_buffer_create();
  hb_buffer_add_utf8(b, (const char *)s, (int)n, 0, (int)n);
  hb_buffer_guess_segment_properties(b);
  hb_buffer_set_direction(b, f->back ? HB_DIRECTION_RTL : HB_DIRECTION_LTR);
  // CSS turns ligatures off when letters are spaced.
  hb_feature_t off[26] = {{HB_TAG('l', 'i', 'g', 'a'), 0, 0, (unsigned)-1}, {HB_TAG('c', 'l', 'i', 'g'), 0, 0, (unsigned)-1}};
  unsigned m = tracking != 0 ? 2 : 0;
  for (unsigned i = 0; i < f->count; i++) off[m++] = f->tags[i];
  hb_shape(f->hb, b, off, m);
  unsigned k = 0;
  hb_glyph_info_t *g = hb_buffer_get_glyph_infos(b, &k);
  hb_glyph_position_t *p = hb_buffer_get_glyph_positions(b, &k);
  if (cap < (size_t)k * 4 + 1) { hb_buffer_destroy(b); FAIL("the line is too long"); }
  double x = 0, z = face_scale(f, size) / 64;
  for (unsigned i = 0; i < k; i++) {
    out[i * 4] = g[i].codepoint;
    out[i * 4 + 1] = x + p[i].x_offset * z;
    out[i * 4 + 2] = -p[i].y_offset * z;
    out[i * 4 + 3] = g[i].cluster;
    x += p[i].x_advance * z;
    if (i + 1 == k || g[i + 1].cluster != g[i].cluster) x += tracking;
  }
  out[cap - 1] = x;
  hb_buffer_destroy(b);
  return k;
}

// Adds one glyph's coverage to a mask, its origin at (x, y).
int32_t blot_glyph(int64_t h, double size, double weight, uint32_t glyph, double x, double y, uint8_t *mask, size_t n, uint32_t w, uint32_t hh) {
  Face *f = P(h);
  face_set(f, size, weight);
  if ((size_t)w * hh > n || FT_Load_Glyph(f->face, glyph, FT_LOAD_NO_HINTING | FT_LOAD_NO_BITMAP)) return -1;
  if (f->face->glyph->format != FT_GLYPH_FORMAT_OUTLINE) return -1;
  FT_Outline *o = &f->face->glyph->outline;
  face_dress(f, size);
  double fx = floor(x), fy = floor(y);
  FT_Outline_Translate(o, lround((x - fx) * 64), -lround((y - fy) * 64));
  if (FT_Render_Glyph(f->face->glyph, FT_RENDER_MODE_NORMAL)) return -1;
  FT_Bitmap *b = &f->face->glyph->bitmap;
  int left = (int)fx + f->face->glyph->bitmap_left, top = (int)fy - f->face->glyph->bitmap_top;
  for (int j = 0; j < (int)b->rows; j++) {
    int r = top + j;
    if (r < 0 || r >= (int)hh) continue;
    for (int i = 0; i < (int)b->width; i++) {
      int c = left + i;
      if (c < 0 || c >= (int)w) continue;
      unsigned v = mask[(size_t)r * w + c] + b->buffer[j * b->pitch + i];
      mask[(size_t)r * w + c] = v > 255 ? 255 : v;
    }
  }
  return 0;
}

typedef struct { double *d; size_t n, cap; double x, y; int over; } Pen;
static void pen(Pen *p, int k, const FT_Vector *a, const FT_Vector *b, const FT_Vector *c) {
  if (p->n + 7 > p->cap) { p->over = 1; return; }
  double *d = p->d + p->n;
  const FT_Vector *v[3] = {a, b, c};
  d[0] = k;
  for (int i = 0; i < 3; i++) { d[1 + i * 2] = v[i] ? p->x + v[i]->x / 64.0 : 0; d[2 + i * 2] = v[i] ? p->y - v[i]->y / 64.0 : 0; }
  p->n += 7;
}
static int pen_m(const FT_Vector *a, void *u) { pen(u, 0, a, 0, 0); return 0; }
static int pen_l(const FT_Vector *a, void *u) { pen(u, 1, a, 0, 0); return 0; }
static int pen_q(const FT_Vector *a, const FT_Vector *b, void *u) { pen(u, 2, a, b, 0); return 0; }
static int pen_c(const FT_Vector *a, const FT_Vector *b, const FT_Vector *c, void *u) { pen(u, 3, a, b, c); return 0; }

// A glyph's outline as steps of seven numbers: move 0, line 1, quad 2 or cubic 3, then up to three points.
int64_t blot_outline(int64_t h, double size, double weight, uint32_t glyph, double x, double y, double *out, size_t cap) {
  Face *f = P(h);
  face_set(f, size, weight);
  if (FT_Load_Glyph(f->face, glyph, FT_LOAD_NO_HINTING | FT_LOAD_NO_BITMAP) || f->face->glyph->format != FT_GLYPH_FORMAT_OUTLINE) return 0;
  face_dress(f, size);
  FT_Outline_Funcs fn = {pen_m, pen_l, pen_q, pen_c, 0, 0};
  Pen p = {out, 0, cap, x, y, 0};
  FT_Outline_Decompose(&f->face->glyph->outline, &fn, &p);
  if (p.over) FAIL("the outline is too long");
  return p.n / 7;
}

// A colour glyph, such as an emoji, as straight RGBA at the size the font holds. Writes width, height, left and top into `dim`.
int64_t blot_emoji(int64_t h, uint32_t glyph, uint8_t *out, size_t cap, int32_t *dim, size_t dn) {
  Face *f = P(h);
  if (dn < 5) return -1;
  if (FT_HAS_FIXED_SIZES(f->face)) FT_Select_Size(f->face, f->face->num_fixed_sizes - 1); else FT_Set_Pixel_Sizes(f->face, 0, 128);
  f->size = -1;
  if (FT_Load_Glyph(f->face, glyph, FT_LOAD_COLOR | FT_LOAD_RENDER)) FAIL("the font can't draw this emoji");
  FT_GlyphSlot g = f->face->glyph;
  if (g->bitmap.pixel_mode != FT_PIXEL_MODE_BGRA) FAIL("this font has no colour");
  size_t w = g->bitmap.width, r = g->bitmap.rows;
  if (w * r * 4 > cap) FAIL("the emoji is too large");
  for (size_t j = 0; j < r; j++) for (size_t i = 0; i < w; i++) {
    const uint8_t *s = g->bitmap.buffer + j * g->bitmap.pitch + i * 4;
    uint8_t *d = out + (j * w + i) * 4;
    unsigned a = s[3];
    for (int c = 0; c < 3; c++) d[c] = a ? (s[2 - c] * 255 + a / 2) / a : 0;
    d[3] = a;
  }
  dim[0] = w; dim[1] = r; dim[2] = g->bitmap_left; dim[3] = g->bitmap_top; dim[4] = f->face->size->metrics.y_ppem;
  return w * r * 4;
}

// ---------------------------------------------------------------- workers

// Counters that parent and children share.
int64_t blot_shared(void) {
  int64_t *m = mmap(NULL, 4096, PROT_READ | PROT_WRITE, MAP_SHARED | MAP_ANONYMOUS, -1, 0);
  if (m == MAP_FAILED) FAIL("no shared memory: %s", strerror(errno));
  return H(m);
}
int64_t blot_add(int64_t h, uint32_t slot, int64_t by) { return slot < 512 ? __atomic_fetch_add((int64_t *)P(h) + slot, by, __ATOMIC_SEQ_CST) : -1; }

static pid_t helper[1024]; static int helpers;
// 0 in the child. A child dies with its parent.
int64_t blot_fork(void) {
  fflush(NULL);
  pid_t me = getpid(), p = fork();
  if (p < 0) FAIL("no worker process: %s", strerror(errno));
  if (p == 0) { prctl(PR_SET_PDEATHSIG, SIGTERM); if (getppid() != me) _exit(1); }
  else if (helpers < 1024) helper[helpers++] = p;
  return p;
}
void blot_leave(int32_t code) { fflush(NULL); _exit(code); }

// ---------------------------------------------------------------- the line
// Workers draw, one encoder takes their pictures in order, one reader decodes footage once for everybody.
// An encoder keeps about twenty pictures, so one for each worker would hold most of the memory a render takes.

enum { LANES = 8, SLOTS = 64, SHOWN = 16, PICS = 512, CLIPS = 512 };
typedef struct { int32_t clip, pic; double at; } Shown;
typedef struct { int32_t refs, w, h, format, cw, ch, turn, alpha, range, space, trc, prim; int64_t serial; } Shot;
typedef struct {
  int64_t from, to, draw, enc, read, seg; int32_t closed;
  int64_t ready[SLOTS]; int32_t shows[SLOTS]; Shown shown[SLOTS][SHOWN]; Shot shot[PICS];
} Lane;
typedef struct {
  pthread_mutex_t mu; pthread_cond_t cv[1 + 2 * LANES]; // for the workers, then each lane's encoder and reader
  int32_t dead, lanes, slots, pics, reads; int64_t count, serial; size_t frame, pic, all;
  Lane lane[LANES];
} Line;
static Line *line;
static int lane_now = -1; static int64_t n_now = -1;
static size_t page_up(size_t n) { return (n + 4095) & ~(size_t)4095; }
static uint8_t *line_same(void) { return (uint8_t *)line + page_up(sizeof(Line)); }
static uint8_t *line_slot(int l, int64_t n) { return line_same() + page_up(line->count + 1) + ((size_t)l * line->slots + n % line->slots) * line->frame; }
static uint8_t *line_pic(int l, int k) { return line_same() + page_up(line->count + 1) + (size_t)line->lanes * line->slots * line->frame + ((size_t)l * line->pics + k) * line->pic; }
// Waits a moment at `c`. Nobody is woken for nothing: a worker for each picture that can be drawn, the encoder for the one it needs.
static int line_wait(int c) {
  struct timespec t;
  clock_gettime(CLOCK_MONOTONIC, &t);
  t.tv_nsec += 250000000; if (t.tv_nsec >= 1000000000) t.tv_nsec -= 1000000000, t.tv_sec++;
  pthread_cond_timedwait(&line->cv[c], &line->mu, &t);
  return line->dead;
}
#define LOCK pthread_mutex_lock(&line->mu)
#define OPEN pthread_mutex_unlock(&line->mu)
#define DRAWERS 0
#define ENCODER(l) (1 + 2 * (l))
#define READER(l) (2 + 2 * (l))
#define TELL(c) pthread_cond_signal(&line->cv[c])
#define WAIT_FOR(c, ok) while (!(ok)) if (line_wait(c)) { OPEN; FAIL("another worker stopped"); }

// `frame` bytes for a drawn picture, `pic` for a decoded one, or 0 without footage. Memory is only taken once it's touched.
int32_t blot_line_open(int32_t lanes, int32_t slots, int64_t count, int64_t frame, int32_t pics, int64_t pic) {
  if (lanes < 1 || lanes > LANES || slots < 2 || slots > SLOTS || pics > PICS) FAIL("the line can't be that long");
  frame = page_up(frame); pic = page_up(pic);
  size_t all = page_up(sizeof(Line)) + page_up(count + 1) + (size_t)lanes * (slots * (size_t)frame + pics * (size_t)pic);
  line = mmap(NULL, all, PROT_READ | PROT_WRITE, MAP_SHARED | MAP_ANONYMOUS | MAP_NORESERVE, -1, 0);
  if (line == MAP_FAILED) { line = NULL; FAIL("no shared memory: %s", strerror(errno)); }
  line->lanes = lanes; line->slots = slots; line->count = count; line->frame = frame; line->pics = pics; line->pic = pic; line->reads = pic > 0; line->all = all;
  pthread_mutexattr_t m; pthread_mutexattr_init(&m); pthread_mutexattr_setpshared(&m, PTHREAD_PROCESS_SHARED); pthread_mutex_init(&line->mu, &m);
  pthread_condattr_t c; pthread_condattr_init(&c); pthread_condattr_setpshared(&c, PTHREAD_PROCESS_SHARED); pthread_condattr_setclock(&c, CLOCK_MONOTONIC); for (int i = 0; i < 1 + 2 * LANES; i++) pthread_cond_init(&line->cv[i], &c);
  return 0;
}
// Picture `n` looks just like the one before.
void blot_line_same(int64_t n) { if (n >= 0 && n < line->count) line_same()[n] = 1; }

// An encoder starts on a stretch.
int32_t blot_line_begin(int32_t l, int64_t from, int64_t to) {
  Lane *a = &line->lane[l];
  LOCK; a->from = a->draw = a->enc = a->read = from; a->to = to; a->seg++; TELL(DRAWERS); TELL(READER(l)); OPEN;
  return 0;
}
int32_t blot_line_close(int32_t l) { LOCK; line->lane[l].closed = 1; pthread_cond_broadcast(&line->cv[DRAWERS]); TELL(READER(l)); OPEN; return 0; }

// A worker asks what to draw next, where the encoder will need it soonest. Below zero: -2 when all is drawn, -1 when something broke.
int64_t blot_line_take(void) {
  LOCK;
  for (;;) {
    int best = -1, open = 0; int64_t near = INT64_MAX;
    for (int l = 0; l < line->lanes; l++) {
      Lane *a = &line->lane[l];
      while (a->draw < a->to && a->draw > a->from && line_same()[a->draw]) a->draw++;
      if (!a->closed || a->draw < a->to) open = 1;
      if (a->seg && a->draw < a->to && a->draw < a->enc + line->slots && (!line->reads || a->draw < a->read) && a->draw - a->enc < near) best = l, near = a->draw - a->enc;
    }
    if (best >= 0) { lane_now = best; n_now = line->lane[best].draw++; TELL(DRAWERS); OPEN; return n_now; }
    if (!open) { pthread_cond_broadcast(&line->cv[DRAWERS]); OPEN; return -2; }
    if (line_wait(DRAWERS)) { OPEN; FAIL("another worker stopped"); }
  }
}
// The worker hands its picture over.
int32_t blot_line_give(const uint8_t *px, size_t n) {
  if (n > line->frame) FAIL("the picture is too large");
  memcpy(line_slot(lane_now, n_now), px, n);
  Lane *a = &line->lane[lane_now];
  int s = n_now % line->slots;
  LOCK;
  a->ready[s] = n_now + 1;
  if (line->reads) { for (int i = 0; i < a->shows[s]; i++) a->shot[a->shown[s][i].pic].refs--; a->shows[s] = 0; TELL(READER(lane_now)); }
  if (n_now == a->enc) TELL(ENCODER(lane_now));
  OPEN;
  return 0;
}

// The reader waits for the encoder's next stretch. 0 when there's none left.
int64_t blot_line_stretch(int32_t l, int64_t seen, int64_t *out, size_t n) {
  Lane *a = &line->lane[l];
  if (n < 2) return -1;
  LOCK; WAIT_FOR(READER(l), a->seg > seen || a->closed);
  int64_t r = a->seg > seen ? a->seg : 0; out[0] = a->from; out[1] = a->to;
  OPEN; return r;
}
// The reader waits until picture `n` is close enough to the encoder.
int32_t blot_line_room(int32_t l, int64_t n) { Lane *a = &line->lane[l]; LOCK; WAIT_FOR(READER(l), n < a->enc + line->slots); a->shows[n % line->slots] = 0; OPEN; return 0; }
int32_t blot_line_read(int32_t l, int64_t n) { LOCK; line->lane[l].read = n + 1; TELL(DRAWERS); OPEN; return 0; }
// Bytes one decoded picture takes, or 0 for files that every worker reads by itself, such as animated WebP.
int64_t blot_video_size(int64_t h) { Video *v = P(h); return v->anim ? 0 : av_image_get_buffer_size(v->f->streams[v->st]->codecpar->format, v->c->width, v->c->height, 32); }
// Decodes what `h` shows at `t` and gives it to picture `n`, as clip `clip` at `at`.
int32_t blot_line_show(int32_t l, int64_t n, int32_t clip, double at, int64_t h, double t) {
  Video *v = P(h); Lane *a = &line->lane[l];
  int s = n % line->slots;
  if (v->anim) return 0;
  int r = video_reach(v, t > 0 ? t : 0);
  if (r < 0) return -1;
  AVFrame *f = v->cur;
  int size = av_image_get_buffer_size(f->format, f->width, f->height, 32);
  if (size < 0 || (size_t)size > line->pic || a->shows[s] >= SHOWN) return 0;
  int k = v->pic - 1;
  if (r || k < 0) {
    LOCK;
    if (k >= 0) { a->shot[k].refs--; v->pic = 0; }
    for (;;) { for (k = 0; k < line->pics && a->shot[k].refs; k++) {} if (k < line->pics) break; if (line_wait(READER(l))) { OPEN; FAIL("another worker stopped"); } }
    Shot *q = &a->shot[k];
    *q = (Shot){1, f->width, f->height, f->format, v->c->width, v->c->height, v->turn, v->alpha, f->color_range, f->colorspace, f->color_trc, f->color_primaries, ++line->serial};
    OPEN;
    av_image_copy_to_buffer(line_pic(l, k), line->pic, (const uint8_t *const *)f->data, f->linesize, f->format, f->width, f->height, 32);
    v->pic = k + 1;
  }
  LOCK; a->shot[k].refs++; a->shown[s][a->shows[s]++] = (Shown){clip, k, at}; OPEN;
  return 1;
}
// The reader lets go of the picture it kept of a clip. Kept pictures would fill the pool when clips change fast.
void blot_line_drop(int32_t l, int64_t h) { Video *v = P(h); if (v->pic) { LOCK; line->lane[l].shot[v->pic - 1].refs--; v->pic = 0; OPEN; } }
void blot_line_shut(int32_t l, int64_t h) { blot_line_drop(l, h); video_free(P(h)); }

// The decoded picture of clip `clip` at `at` for the picture being drawn. 1 new, 0 the same as last time, -2 nobody read it.
int32_t blot_line_clip(int32_t clip, double at, uint8_t *px, size_t n, uint8_t *al, size_t an) {
  static Video *own[CLIPS]; static int64_t had[CLIPS];
  if (!line || !line->reads || lane_now < 0 || clip < 0 || clip >= CLIPS) return -2;
  Lane *a = &line->lane[lane_now];
  int s = n_now % line->slots;
  // Nobody changes this entry until the picture is handed over.
  for (int i = 0; i < a->shows[s]; i++) if (a->shown[s][i].clip == clip && a->shown[s][i].at == at) {
    int k = a->shown[s][i].pic; Shot q = a->shot[k];
    if (had[clip] == q.serial) return 0;
    if (!own[clip]) { own[clip] = calloc(1, sizeof(Video)); own[clip]->conv = av_frame_alloc(); }
    Video *v = own[clip];
    v->turn = q.turn; v->alpha = q.alpha;
    AVFrame *f = av_frame_alloc();
    f->width = q.w; f->height = q.h; f->format = q.format; f->color_range = q.range; f->colorspace = q.space; f->color_trc = q.trc; f->color_primaries = q.prim;
    av_image_fill_arrays(f->data, f->linesize, line_pic(lane_now, k), q.format, q.w, q.h, 32);
    f->buf[0] = av_buffer_create(f->data[0], line->pic, put_nothing, NULL, AV_BUFFER_FLAG_READONLY);
    int r = video_pixels(v, f, q.cw, q.ch, px, n, al, an);
    av_frame_free(&f);
    had[clip] = r > 0 ? q.serial : 0;
    return r;
  }
  return -2;
}

// The encoder waits for picture `n` and encodes it where it lies.
int32_t blot_line_encode(int32_t l, int64_t n, int64_t h) {
  Enc *e = P(h); Lane *a = &line->lane[l];
  size_t size = (size_t)e->w * e->h * 3 / 2;
  const uint8_t *same = line_same(), *px;
  if (n > a->from && same[n]) px = e->held;
  else {
    LOCK; WAIT_FOR(ENCODER(l), a->ready[n % line->slots] == n + 1); OPEN;
    px = line_slot(l, n);
    if (n + 1 < a->to && same[n + 1]) { if (!e->held && !(e->held = malloc(size))) FAIL("out of memory"); memcpy(e->held, px, size); }
  }
  int r = blot_enc_frame(h, px, size, NULL, 0, n);
  LOCK; a->enc = n + 1; TELL(DRAWERS); if (line->reads) TELL(READER(l)); OPEN;
  return r;
}

// Waits for every worker. The number that failed.
int32_t blot_gather(void) {
  int s, bad = 0;
  pid_t p;
  while ((p = waitpid(-1, &s, 0)) > 0 || errno == EINTR) if (p > 0 && !(WIFEXITED(s) && WEXITSTATUS(s) == 0)) { bad++; if (line && bad == 1) for (int i = 0; i < helpers; i++) kill(helper[i], SIGTERM); }
  if (line) { munmap(line, line->all); line = NULL; }
  helpers = 0;
  return bad;
}

uint32_t blot_cores(void) { long n = sysconf(_SC_NPROCESSORS_ONLN); return n > 0 ? n : 1; }
int64_t blot_me(void) { return getpid(); }
double blot_clock(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec + t.tv_nsec / 1e9; }

static int64_t number_in(const char *path, const char *key) {
  char line[256];
  int64_t v = -1;
  FILE *f = fopen(path, "r");
  if (!f) return -1;
  while (fgets(line, sizeof line, f)) {
    if (!key) { v = strncmp(line, "max", 3) ? atoll(line) : INT64_MAX; break; }
    if (!strncmp(line, key, strlen(key))) { v = atoll(line + strlen(key)); break; }
  }
  fclose(f);
  return v;
}

// Bytes this program can still use: what the machine has free, or what its container or control group allows, whichever is less.
int64_t blot_memory(void) {
  int64_t least = number_in("/proc/meminfo", "MemAvailable:") * 1024;
  if (least <= 0) return INT64_MAX;
  char own[400] = "";
  FILE *f = fopen("/proc/self/cgroup", "r");
  if (f) { char line[400]; while (fgets(line, sizeof line, f)) if (!strncmp(line, "0::", 3)) { line[strcspn(line, "\n")] = 0; snprintf(own, sizeof own, "%s", line + 3); } fclose(f); }
  // Every group above counts too.
  for (;;) {
    char p[520];
    snprintf(p, sizeof p, "/sys/fs/cgroup%s/memory.max", own);
    int64_t most = number_in(p, NULL);
    if (most > 0 && most < INT64_MAX) {
      snprintf(p, sizeof p, "/sys/fs/cgroup%s/memory.current", own);
      int64_t used = number_in(p, NULL);
      snprintf(p, sizeof p, "/sys/fs/cgroup%s/memory.stat", own);
      int64_t files = number_in(p, "inactive_file ");
      int64_t left = most - (used > 0 ? used : 0) + (files > 0 ? files : 0);
      if (left < least) least = left > 0 ? left : 0;
    }
    char *cut = strrchr(own, '/');
    if (!cut || !own[0]) break;
    *cut = 0;
  }
  return least;
}

// A new directory for the parts, next to the output so nothing big lands in memory.
int64_t blot_workdir(const uint8_t *near, size_t n, uint8_t *out, size_t cap) {
  char *p = text_of(near, n), *cut = strrchr(p, '/'), t[600];
  if (cut) *cut = 0;
  snprintf(t, sizeof t, "%.500s/.blotion.XXXXXX", cut ? (*p ? p : "/") : ".");
  free(p);
  if (!mkdtemp(t)) FAIL("cannot make %.300s: %s", t, strerror(errno));
  size_t k = strlen(t);
  if (k > cap) FAIL("the path is too long");
  memcpy(out, t, k);
  return k;
}
void blot_unlink(const uint8_t *path, size_t n) { char *p = text_of(path, n); if (remove(p)) { /* already gone */ } free(p); }

// ---------------------------------------------------------------- preview server, for this computer only

#include <arpa/inet.h>
#include <netinet/in.h>
#include <sys/socket.h>
static int door = -1, caller = -1;

// Sixteen random letters, so only who started the preview can open it.
int32_t blot_secret(uint8_t *out, size_t n) {
  if (getentropy(out, n > 256 ? 256 : n)) FAIL("no random numbers: %s", strerror(errno));
  for (size_t i = 0; i < n; i++) out[i] = "abcdefghijklmnopqrstuvwxyz234567"[out[i] & 31];
  return 0;
}

int32_t blot_serve(uint32_t port) {
  signal(SIGPIPE, SIG_IGN);
  int on = 1;
  struct sockaddr_in a = {.sin_family = AF_INET, .sin_port = htons(port), .sin_addr.s_addr = htonl(INADDR_LOOPBACK)};
  door = socket(AF_INET, SOCK_STREAM | SOCK_CLOEXEC, 0);
  setsockopt(door, SOL_SOCKET, SO_REUSEADDR, &on, sizeof on);
  if (door < 0 || bind(door, (struct sockaddr *)&a, sizeof a) || listen(door, 16)) FAIL("cannot listen on port %u: %s", port, strerror(errno));
  return 0;
}

// Waits for a request and returns the path it asks for.
int64_t blot_request(uint8_t *out, size_t cap) {
  for (;;) {
    caller = accept4(door, NULL, NULL, SOCK_CLOEXEC);
    if (caller < 0) { if (errno == EINTR) continue; FAIL("the preview stopped: %s", strerror(errno)); }
    struct timeval t = {.tv_sec = 2};
    setsockopt(caller, SOL_SOCKET, SO_RCVTIMEO, &t, sizeof t);
    char b[4096];
    size_t n = 0;
    while (n < sizeof b - 1) {
      ssize_t r = recv(caller, b + n, sizeof b - 1 - n, 0);
      if (r <= 0) break;
      n += r; b[n] = 0;
      if (strstr(b, "\r\n\r\n")) break;
    }
    b[n] = 0;
    char *p = strncmp(b, "GET ", 4) ? NULL : b + 4, *e = p ? strchr(p, ' ') : NULL;
    if (e && (size_t)(e - p) <= cap) { memcpy(out, p, e - p); return e - p; }
    close(caller);
  }
}

void blot_reply(const uint8_t *kind, size_t kn, const uint8_t *body, size_t n) {
  char h[300];
  int k = snprintf(h, sizeof h, "HTTP/1.1 %s\r\nContent-Type: %.*s\r\nContent-Length: %zu\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n", kn ? "200 OK" : "404 Not Found", (int)(kn ? kn : 10), kn ? (const char *)kind : "text/plain", n);
  const struct { const char *p; size_t n; } part[2] = {{h, k}, {(const char *)body, n}};
  for (int i = 0; i < 2; i++) for (size_t at = 0; at < part[i].n;) {
    ssize_t r = send(caller, part[i].p + at, part[i].n - at, 0);
    if (r <= 0) { close(caller); return; }
    at += r;
  }
  close(caller);
}
