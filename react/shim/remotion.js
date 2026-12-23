// Remotion's public API over Blotion, written from its documentation and from what it draws. It holds none of Remotion's code.
import React, {createContext, createElement as h, Fragment, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {bezierAt, springAt, springLength} from './motion.js';

const W = globalThis.__web, N = globalThis.__native;
export const VERSION = '4.0.550';
export const state = (globalThis.__state ??= {root: null, handles: new Map(), next: 1, sounds: new Map(), artifacts: new Map(), input: {}, comp: null, failed: null, tasks: 0});

// ---- where we are

const Now = createContext(0), Part = createContext({from: 0, length: Infinity, depth: 0}), Setup = createContext(null), Collect = createContext(null), LoopCtx = createContext(null);
export const useCurrentFrame = () => useContext(Now) - useContext(Part).from;
export const useVideoConfig = () => {
  const c = useContext(Setup), p = useContext(Part);
  if (!c) throw new Error('useVideoConfig() only works inside a composition');
  return useMemo(() => ({...c, width: p.width ?? c.width, height: p.height ?? c.height, durationInFrames: p.length === Infinity ? c.durationInFrames : Math.min(p.length, c.durationInFrames)}), [c, p.width, p.height, p.length]);
};
export const Stage = ({frame, config, children}) => h(Setup.Provider, {value: config}, h(Now.Provider, {value: frame}, children));
export const Gather = ({into, children}) => h(Collect.Provider, {value: into}, children);

// Everything this file passes down, for trees that React's contexts don't reach.
export const bridge = () => { const all = [Now, Part, Setup, LoopCtx], v = all.map((c) => useContext(c)), keep = useRef(null); keep.current = v; const [B] = useState(() => ({children}) => all.reduceRight((k, c, i) => h(c.Provider, {value: keep.current[i]}, k), children)); return B; };

// ---- waiting for things

export const delayRender = (label, options) => { const id = state.next++; state.handles.set(id, typeof label === 'string' ? label : options?.label ?? ''); return id; };
export const continueRender = (id) => { state.handles.delete(id); };
export const cancelRender = (e) => { state.failed = e instanceof Error ? e : new Error(typeof e === 'string' ? e : e?.message ?? String(e)); throw state.failed; };
export const useDelayRender = () => useMemo(() => ({delayRender, continueRender, cancelRender}), []);
export const useBufferState = () => useMemo(() => ({delayPlayback: () => ({unblock() {}})}), []);
export const getInputProps = () => state.input;
export const getRemotionEnvironment = () => ({isStudio: false, isRendering: true, isPlayer: false, isReadOnlyStudio: false, isClientSideRendering: false});
export const useRemotionEnvironment = getRemotionEnvironment;
export const registerRoot = (C) => { state.root = C; };
export const staticFile = (p) => { if (/^(https?:)?\/\//.test(p)) throw new TypeError(`staticFile() is for files in the public folder, not ${p}`); return `${W.place.public}/${p.replace(/^\/+/, '')}`.split('/').map((s) => encodeURIComponent(s).replace(/['()]/g, (c) => '%' + c.charCodeAt(0).toString(16))).join('/'); };
export const getStaticFiles = () => (N.run(['find', '-L', W.place.public, '-type', 'f', '-printf', '%P\t%s\t%T@\n']) ?? '').split('\n').filter(Boolean).map((l) => { const [name, size, at] = l.split('\t'); return {name, src: staticFile(name), sizeInBytes: +size, lastModified: Math.round(+at * 1000)}; });
export const watchStaticFile = () => ({cancel() {}}); export const prefetch = () => ({free() {}, waitUntilDone: async () => ''});
export const useCurrentScale = () => 1; export const usePixelDensity = () => 1;
export const Config = new Proxy({}, {get: () => () => {}});
export const InteractivitySchema = {}; export const enableTailwind = (c) => c;

// ---- compositions

export const Composition = (p) => { const c = useContext(Collect), f = useContext(FolderCtx); if (c && !c.some((x) => x.id === p.id)) c.push({...p, folder: f}); return null; };
export const Still = (p) => h(Composition, {fps: 30, durationInFrames: 1, ...p, still: true});
const FolderCtx = createContext(null);
export const Folder = ({name, children}) => { const f = useContext(FolderCtx); return h(FolderCtx.Provider, {value: f ? `${f}/${name}` : name}, children); };
export const Artifact = ({filename, content}) => { useLayoutEffect(() => { state.artifacts.set(filename, content); return () => state.artifacts.delete(filename); }, [filename, content]); return null; };
Artifact.Thumbnail = {};

// ---- layout

const FILL = {position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%', display: 'flex', flexDirection: 'column'};
// A class that places the element itself, such as Tailwind's `relative` or `flex-row`, wins over the style that would.
const byClass = (c) => { if (!c) return FILL; const o = {...FILL}, l = c.split(/\s+/), any = (re) => l.some((x) => re.test(x)); if (any(/^(-?top-|-?inset-)/)) delete o.top; if (any(/^(-?left-|-?inset-)/)) delete o.left; if (any(/^(-?right-|-?inset-)/)) delete o.right; if (any(/^(-?bottom-|-?inset-)/)) delete o.bottom; if (any(/^w-/)) delete o.width; if (any(/^h-/)) delete o.height; if (any(/^(block|inline-block|inline|flex|inline-flex|flow-root|grid|inline-grid|contents|list-item|hidden)$/)) delete o.display; if (any(/^(flex-row|flex-col|flex-row-reverse|flex-col-reverse)$/)) delete o.flexDirection; return o; };
export const AbsoluteFill = React.forwardRef(({style, effects, ...p}, ref) => withEffects(effects, h('div', {ref, ...p, style: {...byClass(p.className), ...style}})));
AbsoluteFill.displayName = 'AbsoluteFill';

export const Sequence = React.forwardRef(({from = 0, durationInFrames = Infinity, layout = 'absolute-fill', style, className, width, height, children, freeze}, ref) => {
  const now = useContext(Now), up = useContext(Part), start = up.from + from, room = up.length - Math.max(0, from), length = Math.min(durationInFrames, from < 0 ? up.length - from : room);
  if (typeof from !== 'number' || Number.isNaN(from)) throw new TypeError(`"from" of a <Sequence> has to be a number, not ${from}`);
  const part = useMemo(() => ({from: start, length, width: width ?? up.width, height: height ?? up.height, depth: up.depth + 1}), [start, length, width, height, up.width, up.height, up.depth]);
  const at = now - start;
  if (at < 0 || at > length - 0.5 || (up.length !== Infinity && now - up.from >= up.length)) return null;
  let kids = h(Part.Provider, {value: part}, children);
  if (typeof freeze === 'number') kids = h(Now.Provider, {value: start + freeze}, kids);
  return layout === 'none' ? kids : h(AbsoluteFill, {ref, className, style: {flexDirection: /(^|\s)flex-(row|col)/.test(className ?? '') ? undefined : 'row', ...(width ? {width} : {}), ...(height ? {height} : {}), ...style}}, kids);
});
Sequence.displayName = 'Sequence';

const flat = (c) => React.Children.toArray(c).flatMap((k) => (React.isValidElement(k) && k.type === Fragment ? flat(k.props.children) : [k]));
export const Series = ({children, ...rest}) => {
  let at = 0;
  const l = flat(children).filter((c) => React.isValidElement(c)).map((c, i) => {
    if (c.type !== Series.Sequence) throw new TypeError('<Series> only takes <Series.Sequence> elements');
    const {durationInFrames, offset = 0, ...p} = c.props, from = at + offset; at = from + durationInFrames;
    return h(Sequence, {key: c.key ?? i, from, durationInFrames, ...p});
  });
  return Object.keys(rest).length ? h(Sequence, rest, l) : h(Fragment, null, l);
};
Series.Sequence = React.forwardRef(({children}, ref) => h(Fragment, null, children));

export const Loop = ({durationInFrames, times = Infinity, layout, style, name, children}) => {
  const at = useCurrentFrame(), turn = Math.floor(at / durationInFrames), value = useMemo(() => ({iteration: turn, durationInFrames}), [turn, durationInFrames]);
  if (turn < 0 || turn >= times) return null;
  return h(LoopCtx.Provider, {value}, h(Sequence, {from: turn * durationInFrames, durationInFrames, layout, style, name}, children));
};
Loop.useLoop = () => useContext(LoopCtx);
export const Freeze = ({frame, active = true, children}) => { const at = useCurrentFrame(), from = useContext(Part).from, now = useContext(Now), on = typeof active === 'function' ? active(at) : active; return h(Now.Provider, {value: on ? frame + from : now}, children); };
export const Marker = () => null; export const Track = ({children}) => h(Fragment, null, children);

// ---- pictures, footage and sound

export const withEffects = (effects, el) => {
  const l = (effects ?? []).flat().filter(Boolean); if (!l.length) return el;
  const s = el.props.style ?? {}, out = {}, own = {...s};
  for (const k of ['position', 'top', 'left', 'right', 'bottom', 'inset', 'transform', 'transformOrigin', 'opacity', 'zIndex', 'margin', 'marginTop', 'marginLeft', 'marginRight', 'marginBottom', 'flex', 'alignSelf', 'scale', 'rotate', 'translate', 'mixBlendMode', 'filter']) if (own[k] !== undefined) { out[k] = own[k]; delete own[k]; }
  for (const k of ['width', 'height']) { const v = own[k] ?? el.props[k]; if (v !== undefined) { out[k] = v; if (typeof own[k] === 'string' && own[k].endsWith('%')) own[k] = '100%'; } }
  return h('blot-fx', {effects: JSON.stringify(l.map((e) => [e.name, e.options ?? {}])), style: {display: 'block', ...out}}, React.cloneElement(el, {style: own}));
};
export const Img = React.forwardRef(({effects, maxRetries, pauseWhenLoading, delayRenderRetries, delayRenderTimeoutInMilliseconds, onImageFrame, src, ...p}, ref) => {
  if (!src) throw new Error('<Img> needs a "src"');
  return withEffects(effects, h('img', {ref, ...p, src}));
});
Img.displayName = 'Img';
export const CanvasImage = React.forwardRef(({fit = 'fill', style, width, height, ...p}, ref) => h(Img, {ref, width, height, ...p, style: {objectFit: fit, ...style}}));
export const Solid = React.forwardRef(({color, width, height, effects, style, ...p}, ref) => withEffects(effects, h('div', {ref, ...p, style: {backgroundColor: color ?? 'transparent', width, height, ...style}})));
export const HtmlInCanvas = React.forwardRef(({width, height, effects, style, children, ...p}, ref) => withEffects(effects, h('div', {ref, style: {width, height, ...style}}, children)));
export const isHtmlInCanvasSupported = () => false;
export const IFrame = () => { throw new Error('<IFrame> needs a browser, which Blotion does without'); };

let ids = 1;
// Tells the frame what's heard. `at` is a second in the file.
const useSound = (s) => { const [id] = useState(() => ids++); useLayoutEffect(() => { if (s) state.sounds.set(id, s); else state.sounds.delete(id); }); useLayoutEffect(() => () => { state.sounds.delete(id); }, [id]); };
const volumeAt = (v, f) => { const x = typeof v === 'function' ? v(f) : v ?? 1; if (typeof x !== 'number' || Number.isNaN(x)) throw new TypeError(`"volume" gave ${x} on frame ${f}, and it has to be a number`); return Math.max(0, x); };

// Which second of a file is on now, or null when it's over.
const useMoment = ({src, trimBefore, trimAfter, startFrom, endAt, playbackRate = 1, loop, kind}) => {
  const f = useCurrentFrame(), {fps} = useVideoConfig(), from = trimBefore ?? startFrom ?? 0, to = trimAfter ?? endAt;
  if (f < 0) return null;
  let on = f, whole = to !== undefined && to !== null ? (to - from) / playbackRate : Infinity;
  if (loop) { if (whole === Infinity) { const i = W.probe(src); const d = kind === 'video' ? i?.videoDuration ?? i?.duration : i?.audioDuration ?? i?.duration; if (d) whole = (d * fps - from) / playbackRate; } if (whole > 0 && whole !== Infinity) { const n = Math.floor(whole + 1e-6); on = f % Math.max(1, kind === 'video' ? n : whole); } }
  else if (on >= whole - 1e-6) return null;
  return {at: (from + on * playbackRate) / fps, on, f};
};
const asHeard = (p, m) => { const v = p.muted ? 0 : volumeAt(p.volume, p.loop && p.loopVolumeCurveBehavior !== 'extend' ? Math.floor(m.on) : m.f); if (v <= 0) return null; const file = W.fileOf(p.src); if (!file) { if (globalThis.__blot?.still) return null; throw new Error(`cannot read sound ${p.src}`); } return {path: file, at: m.at, volume: v, rate: p.playbackRate ?? 1, tone: p.toneFrequency ?? 1}; };

export const Audio = React.forwardRef((p, ref) => { const m = useMoment({...p, kind: 'audio'}); if (!p.src) throw new TypeError('<Audio> needs a "src"'); useSound(m ? asHeard(p, m) : null); return null; });
Audio.displayName = 'Audio';
const NOT_PASSED = new Set('src trimBefore trimAfter startFrom endAt playbackRate loop muted volume toneFrequency toneMapped transparent effects onVideoFrame onError onAutoPlayError pauseWhenBuffering pauseWhenLoading delayRenderRetries delayRenderTimeoutInMilliseconds acceptableTimeShiftInSeconds acceptableTimeshift crossOrigin allowAmplificationDuringRender useWebAudioApi audioStreamIndex loopVolumeCurveBehavior showInTimeline name stack preservePitch disallowFallbackToOffthreadVideo disallowFallbackToHtml5Audio fallbackOffthreadVideoProps fallbackHtml5AudioProps logLevel headless onVideoTrack objectFit credentials controls autoPlay playsInline preload poster volumePropFrame'.split(' '));
export const OffthreadVideo = React.forwardRef((p, ref) => {
  const m = useMoment({...p, kind: 'video'}); if (!p.src) throw new TypeError('a video needs a "src"');
  // A script that takes the picture itself, to put on a canvas or a 3D object, gets it once a frame.
  useLayoutEffect(() => { if (!p.onVideoFrame || !m) return; const v = document.createElement('video'); v._t = m.at; v._attrs.set('src', p.src); p.onVideoFrame(v); });
  const quiet = p.muted || (m && !W.probe(p.src)?.hasAudio); useSound(m && !quiet ? asHeard(p, m) : null);
  if (!m) return null;
  const rest = {}; for (const k in p) if (!NOT_PASSED.has(k)) rest[k] = p[k];
  if (p.headless) return null;
  return withEffects(p.effects, h('video', {ref, ...rest, style: p.objectFit ? {objectFit: p.objectFit, ...p.style} : {objectFit: 'contain', ...p.style}, src: p.src, at: m.at}));
});
OffthreadVideo.displayName = 'OffthreadVideo';
export const Video = OffthreadVideo, Html5Video = OffthreadVideo, Html5Audio = Audio;
export const AnimatedImage = React.forwardRef(({src, width, height, fit = 'fill', playbackRate = 1, loopBehavior = 'loop', style, id, className, effects, onError}, ref) => {
  const f = useCurrentFrame(), {fps} = useVideoConfig(), i = W.probe(src), d = i?.duration || i?.videoDuration || 0; let at = (f / fps) * playbackRate;
  if (d) { if (loopBehavior === 'loop') at %= d; else if (at >= d) { if (loopBehavior === 'clear-after-finish') return null; at = Math.max(0, d - 0.001); } }
  return withEffects(effects, h('video', {ref, src, at, id, className, style: {width: width ?? i?.width, height: height ?? i?.height, objectFit: fit, ...style}}));
});

// ---- numbers

const CURVES = {step0: (t) => (t > 0 ? 1 : 0), step1: (t) => (t >= 1 ? 1 : 0), linear: (t) => t, ease: (t) => bezierAt(0.42, 0, 1, 1, t), quad: (t) => t * t, cubic: (t) => t * t * t, poly: (n) => (t) => t ** n, sin: (t) => 1 - Math.cos((t * Math.PI) / 2), circle: (t) => 1 - Math.sqrt(1 - t * t), exp: (t) => 2 ** (10 * (t - 1)), elastic: (b = 1) => (t) => 1 - Math.cos((t * Math.PI) / 2) ** 3 * Math.cos(t * b * Math.PI), back: (s = 1.70158) => (t) => t * t * ((s + 1) * t - s), bounce: (t) => { if (t < 1 / 2.75) return 7.5625 * t * t; if (t < 2 / 2.75) { const u = t - 1.5 / 2.75; return 7.5625 * u * u + 0.75; } if (t < 2.5 / 2.75) { const u = t - 2.25 / 2.75; return 7.5625 * u * u + 0.9375; } const u = t - 2.625 / 2.75; return 7.5625 * u * u + 0.984375; }};
export const Easing = {...CURVES, bezier: (a, b, c, d) => (t) => bezierAt(a, b, c, d, t), in: (e) => e, out: (e) => (t) => 1 - e(1 - t), inOut: (e) => (t) => (t < 0.5 ? e(t * 2) / 2 : 1 - e((1 - t) * 2) / 2), spring: ({durationRestThreshold, ...c} = {}) => (t) => (t <= 0 ? 0 : t >= 1 && !c.allowTail ? 1 : springAt({...c, frames: 30, rest: durationRestThreshold}, t * 30, 30))};

const text = /-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;
export const interpolate = (x, xs, ys, o = {}) => {
  if (x === undefined) throw new Error('interpolate() needs an input, and got undefined'); if (!xs || !ys) throw new Error('interpolate() needs an input range and an output range');
  const n = xs.length; if (n !== ys.length) throw new Error(`inputRange (${n}) and outputRange (${ys.length}) must have the same length`);
  if (typeof x !== 'number' || Number.isNaN(x)) throw new TypeError(`interpolate() needs a number, not ${x}`);
  for (let i = 1; i < n; i++) if (!(xs[i] > xs[i - 1])) throw new Error(`inputRange must be strictly monotonically increasing but got [${xs.join(',')}]`);
  if (typeof ys[0] === 'string') return words(x, xs, ys, o);
  if (o.posterize) x = Math.floor(x / o.posterize) * o.posterize;
  if (n === 1) return ys[0];
  let i = 1; while (i < n - 1 && x >= xs[i]) i++;
  const a = xs[i - 1], b = xs[i]; let c = ys[i - 1], d = ys[i]; const L = o.extrapolateLeft ?? 'extend', R = o.extrapolateRight ?? 'extend';
  if (x < a) { if (L === 'identity') return x; if (L === 'clamp') x = a; else if (L === 'wrap') { const w = xs[n - 1] - xs[0]; x = ((((x - xs[0]) % w) + w) % w) + xs[0]; return interpolate(x, xs, ys, o); } }
  if (x > b) { if (R === 'identity') return x; if (R === 'clamp') x = b; else if (R === 'wrap') { const w = xs[n - 1] - xs[0]; x = ((((x - xs[0]) % w) + w) % w) + xs[0]; return interpolate(x, xs, ys, o); } }
  const e = Array.isArray(o.easing) ? o.easing[i - 1] : o.easing, sq = o.output === 'perceptual-scale'; if (c === d) return c;
  if (sq) { c *= Math.abs(c); d *= Math.abs(d); }
  let t = (x - a) / (b - a); if (e) t = e(t);
  const v = t * (d - c) + c; return sq ? Math.sign(v) * Math.sqrt(Math.abs(v)) : v;
};
const words = (x, xs, ys, o) => {
  if (ys.every((y) => W.toRgba(y))) return interpolateColors(x, xs, ys, o);
  const parts = ys.map((y) => y.match(text)?.map(Number) ?? []), most = Math.max(...parts.map((p) => p.length)), base = ys.reduce((a, b) => ((b.match(text)?.length ?? 0) > (a.match(text)?.length ?? 0) ? b : a)); let k = 0;
  return base.replace(text, () => { const j = k++; return String(interpolate(x, xs, parts.map((p) => p[Math.min(j, p.length - 1)] ?? 0), o)); }) + (most ? '' : '');
};
export const interpolateColors = (x, xs, cs, o = {}) => {
  if (xs.length !== cs.length) throw new TypeError(`inputRange (${xs.length}) and outputRange (${cs.length}) must have the same length`);
  const v = cs.map((c) => { let r = W.toRgba(c); if (r) r = [r[0], r[1], r[2], Math.round(r[3] * 255) / 255]; if (!r) throw new Error(`invalid color string ${c} provided`); return r; }), q = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: o.easing};
  const c = [0, 1, 2].map((i) => Math.min(255, Math.max(0, Math.round(interpolate(x, xs, v.map((k) => Math.round(k[i] * 255)), q))))), a = interpolate(x, xs, v.map((k) => k[3]), q);
  return `rgba(${c.join(', ')}, ${Math.min(1, Math.max(0, +a.toFixed(3)))})`;
};
export const spring = ({frame, fps, config = {}, from = 0, to = 1, durationInFrames, durationRestThreshold, delay = 0, reverse = false}) => {
  if (typeof fps !== 'number') throw new TypeError('spring() needs "fps"'); if (typeof frame !== 'number') throw new TypeError(`spring() needs a "frame", and got ${frame}`);
  return from + (to - from) * springAt({mass: config.mass, damping: config.damping, stiffness: config.stiffness, clamp: config.overshootClamping, frames: durationInFrames, delay, reverse, rest: durationRestThreshold}, frame, fps);
};
export const measureSpring = ({fps, config = {}, threshold}) => springLength({mass: config.mass, damping: config.damping, stiffness: config.stiffness, clamp: config.overshootClamping, rest: threshold}, fps);

const mulberry = (a) => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const random = (seed) => {
  if (seed === null) return Math.random();
  if (typeof seed === 'string') { let k = 0; for (let i = 0; i < seed.length; i++) k = (Math.imul(31, k) + seed.charCodeAt(i)) | 0; return mulberry(k); }
  if (typeof seed === 'number') return mulberry(seed * 10000000000);
  throw new Error('random() needs a number or a string');
};
export const Internals = {};
void useCallback; void useEffect;
export default {};
