// @remotion/transitions, @remotion/motion-blur and @remotion/animation-utils, from their documentation.
// The simple transitions are styles, as in Remotion. The ones it draws with shaders go to Blotion's own transitions, by way of <blot-mix>.
import React, {createElement as h, Fragment, useMemo} from 'react';
import {AbsoluteFill, Easing, Freeze, interpolate, measureSpring, Sequence, spring, useCurrentFrame, useVideoConfig} from './remotion.js';
import {makeCircle, makePie, translatePath} from './paths.js';

export const linearTiming = ({durationInFrames, easing}) => ({getDurationInFrames: () => durationInFrames, getProgress: ({frame}) => interpolate(frame, [0, durationInFrames], [0, 1], {easing, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})});
export const springTiming = ({config, durationInFrames, durationRestThreshold, reverse} = {}) => ({getDurationInFrames: ({fps}) => durationInFrames ?? measureSpring({config, threshold: durationRestThreshold, fps}), getProgress: ({frame, fps}) => { const f = durationInFrames ?? (reverse ? measureSpring({config, threshold: durationRestThreshold, fps}) : undefined); return spring({fps, frame, config, durationInFrames: f, durationRestThreshold, reverse}); }});

const Entry = React.createContext(null);
export const useTransitionProgress = () => React.useContext(Entry) ?? {entering: 1, exiting: 0, isInTransitionSeries: false};
const flat = (c) => React.Children.toArray(c).flatMap((k) => (React.isValidElement(k) && k.type === Fragment ? flat(k.props.children) : [k]));
const Scene = ({children}) => h(Fragment, null, children), Change = () => null, Over = () => null;

const Inner = ({children}) => {
  const frame = useCurrentFrame(), {fps} = useVideoConfig(), parts = flat(children).filter(React.isValidElement), scenes = [], overlays = [];
  let at = 0, before = null;
  for (const c of parts) {
    if (c.type === Change) { if (before) throw new TypeError('two <TransitionSeries.Transition> elements in a row'); const t = c.props.timing, len = t.getDurationInFrames({fps}); before = {len, timing: t, how: c.props.presentation ?? slide()}; if (scenes.length) scenes[scenes.length - 1].after = before; at -= len; continue; }
    if (c.type === Over) { overlays.push({c, at: at - Math.floor(c.props.durationInFrames / 2) + (c.props.offset ?? 0)}); continue; }
    if (c.type !== Scene) throw new TypeError('<TransitionSeries> only takes its own .Sequence, .Transition and .Overlay elements');
    const {durationInFrames, offset = 0, children: kids, ...rest} = c.props, from = at + offset;
    scenes.push({key: c.key ?? scenes.length, from, len: durationInFrames, before, kids, rest}); at = from + durationInFrames; before = null;
  }
  const part = (s, p) => Math.min(1, Math.max(0, p)), seen = [];
  scenes.forEach((s, i) => {
    const f = frame - s.from; if (f < 0 || f >= s.len) return;
    const inn = s.before && f < s.before.len ? {t: s.before, p: s.before.timing.getProgress({frame: f, fps})} : null, out = s.after && f >= s.len - s.after.len ? {t: s.after, p: s.after.timing.getProgress({frame: f - (s.len - s.after.len), fps})} : null;
    seen.push({s, i, inn, out});
  });
  const draw = ({s, inn, out}) => {
    const value = {entering: inn ? inn.p : 1, exiting: out ? out.p : 0, isInTransitionSeries: true};
    let el = h(Entry.Provider, {value}, s.kids);
    for (const [x, dir] of [[out, 'exiting'], [inn, 'entering']]) if (x && !x.t.how.mix) { const {component: C, props} = x.t.how; el = h(C, {passedProps: props ?? {}, presentationDirection: dir, presentationProgress: x.p, presentationDurationInFrames: x.t.len, bothEnteringAndExiting: !!(inn && out)}, el); }
    return h(Sequence, {key: s.key, from: s.from, durationInFrames: s.len, ...s.rest}, el);
  };
  const o = [];
  for (let i = 0; i < seen.length; i++) {
    const a = seen[i], b = seen[i + 1];
    if (a.out?.t.how.mix && b && b.inn?.t === a.out.t) { o.push(h('blot-mix', {key: `mix${a.i}`, name: a.out.t.how.mix, options: JSON.stringify(a.out.t.how.props ?? {}), progress: String(part(0, a.out.p)), style: FILL}, h('div', {key: 'a', style: FILL}, draw(a)), h('div', {key: 'b', style: FILL}, draw(b)))); i++; continue; }
    o.push(draw(a));
  }
  overlays.forEach(({c, at: from}, i) => o.push(h(Sequence, {key: `over${i}`, from, durationInFrames: c.props.durationInFrames}, c.props.children)));
  return h(Fragment, null, o);
};
const FILL = {position: 'absolute', top: 0, left: 0, width: '100%', height: '100%'};
export const TransitionSeries = ({children, name, layout, ...rest}) => h(Sequence, {layout: layout ?? 'absolute-fill', ...rest}, h(Inner, null, children));
TransitionSeries.Sequence = Scene; TransitionSeries.Transition = Change; TransitionSeries.Overlay = Over;

// ---- presentations

const make = (component) => (props = {}) => ({component, props});
const Fade = ({children, presentationDirection: d, presentationProgress: p, passedProps: o}) => h(AbsoluteFill, null, h(AbsoluteFill, {style: {opacity: d === 'entering' ? p : o.shouldFadeOutExitingScene ? 1 - p : 1, ...(d === 'entering' ? o.enterStyle : o.exitStyle)}}, children));
export const fade = make(Fade);
const WAY = {'from-left': [-1, 0], 'from-right': [1, 0], 'from-top': [0, -1], 'from-bottom': [0, 1]};
const Slide = ({children, presentationDirection: d, presentationProgress: p, passedProps: o}) => { const [x, y] = WAY[o.direction ?? 'from-left'], k = d === 'entering' ? 1 - p : -p; return h(AbsoluteFill, null, h(AbsoluteFill, {style: {transform: x ? `translateX(${x * k * 100}%)` : `translateY(${y * k * 100}%)`, ...(d === 'entering' ? o.enterStyle : o.exitStyle)}}, children)); };
export const slide = make(Slide);
const cutFor = (dir, p) => { const q = p * 100, r = 100 - q, d = p * 200, e = 200 - d; const poly = (...l) => `polygon(${l.map(([x, y]) => `${x}% ${y}%`).join(', ')})`; switch (dir) { case 'from-left': return poly([0, 0], [q, 0], [q, 100], [0, 100]); case 'from-right': return poly([100, 0], [r, 0], [r, 100], [100, 100]); case 'from-top': return poly([0, 0], [100, 0], [100, q], [0, q]); case 'from-bottom': return poly([0, 100], [100, 100], [100, r], [0, r]); case 'from-top-left': return poly([0, 0], [d, 0], [0, d]); case 'from-top-right': return poly([100, 0], [100, d], [e - 100, 0]); case 'from-bottom-right': return poly([100, 100], [e - 100, 100], [100, e - 100]); default: return poly([0, 100], [0, e - 100], [d, 100]); } };
const Wipe = ({children, presentationDirection: d, presentationProgress: p, passedProps: o}) => h(AbsoluteFill, null, h(AbsoluteFill, {style: {...(d === 'entering' ? {clipPath: cutFor(o.direction ?? 'from-left', p), ...o.outerEnterStyle, ...o.innerEnterStyle} : {...o.outerExitStyle, ...o.innerExitStyle})}}, children));
export const wipe = make(Wipe);
const Flip = ({children, presentationDirection: d, presentationProgress: p, passedProps: o}) => { const [x, y] = WAY[o.direction ?? 'from-left'], a = (d === 'entering' ? p * 180 - 180 : p * 180) * (x ? (x < 0 ? 1 : -1) : y < 0 ? -1 : 1); return h(AbsoluteFill, {style: {perspective: o.perspective ?? 1000, ...(Math.abs(a) >= 90 ? {display: 'none'} : {})}}, h(AbsoluteFill, {style: {transform: `${x ? 'rotateY' : 'rotateX'}(${a}deg)`, ...(d === 'entering' ? o.outerEnterStyle : o.outerExitStyle)}}, children)); };
export const flip = make(Flip);
const Clock = ({children, presentationDirection: d, presentationProgress: p, passedProps: {width: w, height: z, outerEnterStyle, outerExitStyle}}) => { const r = Math.hypot(w, z) / 2; return h(AbsoluteFill, {style: d === 'entering' ? outerEnterStyle : outerExitStyle}, h(AbsoluteFill, {style: d === 'entering' && p < 1 ? {clipPath: `path("${translatePath(makePie({radius: r, progress: p}).path, w / 2 - r, z / 2 - r)}")`} : {}}, children)); };
export const clockWipe = make(Clock);
const Iris = ({children, presentationDirection: d, presentationProgress: p, passedProps: {width: w, height: z, outerEnterStyle, outerExitStyle}}) => { const r = (Math.hypot(w, z) / 2) * p; return h(AbsoluteFill, {style: d === 'entering' ? outerEnterStyle : outerExitStyle}, h(AbsoluteFill, {style: d === 'entering' && p < 1 ? {clipPath: `path("${translatePath(makeCircle({radius: Math.max(r, 0.001)}).path, w / 2 - r, z / 2 - r)}")`} : {}}, children)); };
export const iris = make(Iris);
export const none = make(({children}) => h(AbsoluteFill, null, children));
export const mixed = (name) => (props = {}) => ({mix: name, props, component: ({children}) => children});
export const cube = mixed('cube');

// ---- motion blur: earlier moments of the same thing on top of each other

export const Trail = ({children, layers = 50, lagInFrames = 0.3, trailOpacity = 0.5}) => { const f = useCurrentFrame(); return h(AbsoluteFill, null, Array.from({length: layers}, (_, k) => { const i = layers - k; return h(AbsoluteFill, {key: i, style: {opacity: interpolate(i, [0, layers], [trailOpacity, 0])}}, h(Freeze, {frame: f - lagInFrames * i}, children)); }), h(AbsoluteFill, {key: 'now'}, h(Freeze, {frame: f}, children))); };
export const CameraMotionBlur = ({children, shutterAngle = 180, samples = 10}) => { const f = useCurrentFrame(), open = shutterAngle / 360; return h(AbsoluteFill, {style: {isolation: 'isolate'}}, Array.from({length: samples}, (_, i) => h(AbsoluteFill, {key: i, style: {mixBlendMode: 'plus-lighter', filter: `opacity(${1 / samples})`}}, h(Freeze, {frame: f - open + (open * (i + 1)) / samples}, children)))); };
export const MotionBlur = Trail;

// ---- animation utilities

const unit = (n, u) => (typeof n === 'string' ? n : n === 0 ? '0' : `${n}${u}`), one = (name, u) => (n, v = u) => `${name}(${unit(n, v)})`, len = (name) => one(name, 'px'), ang = (name) => one(name, 'deg'), num = (name) => (n) => `${name}(${n})`;
export const makeTransform = (l) => l.join(' ');
export const translateX = len('translateX'), translateY = len('translateY'), translateZ = len('translateZ'), rotate = ang('rotate'), rotateX = ang('rotateX'), rotateY = ang('rotateY'), rotateZ = ang('rotateZ'), skewX = ang('skewX'), skewY = ang('skewY'), scaleX = num('scaleX'), scaleY = num('scaleY'), scaleZ = num('scaleZ'), perspective = len('perspective');
export const translate = (x, a, b, c) => (typeof x === 'string' ? `translate(${x})` : b === undefined && (a === undefined || typeof a === 'string') ? `translate(${unit(x, a ?? 'px')})` : typeof a === 'number' && (b === undefined || typeof b === 'string') ? `translate(${unit(x, 'px')}, ${unit(a, b ?? 'px')})` : `translate(${unit(x, a)}, ${unit(b, c ?? 'px')})`);
export const translate3d = (x, y, z) => `translate3d(${unit(x, 'px')}, ${unit(y, 'px')}, ${unit(z, 'px')})`, scale = (x, y = x) => `scale(${x}, ${y})`, scale3d = (x, y, z) => `scale3d(${x}, ${y}, ${z})`, skew = (x, y) => (y === undefined ? `skew(${unit(x, 'deg')})` : `skew(${unit(x, 'deg')}, ${unit(y, 'deg')})`), rotate3d = (x, y, z, a) => `rotate3d(${x}, ${y}, ${z}, ${unit(a, 'deg')})`, matrix = (...a) => `matrix(${a.join(', ')})`, matrix3d = (...a) => `matrix3d(${a.join(', ')})`;
export const interpolateStyles = (x, xs, styles, o) => { let i = 1; while (i < xs.length - 1 && x >= xs[i]) i++; const a = styles[i - 1], b = styles[i], out = {...a, ...b}; for (const k of Object.keys(b)) if (a[k] !== undefined && a[k] !== b[k]) out[k] = interpolate(x, [xs[i - 1], xs[i]], typeof a[k] === 'number' && typeof b[k] === 'number' ? [a[k], b[k]] : [String(a[k]), String(b[k])], o); return out; };
void useMemo; void Easing;
