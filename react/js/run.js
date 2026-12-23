// Shows the project one frame at a time and hands each to Blotion as markup. Blotion calls `__blot.list`, `open` and `frame`.
// The page stays up between frames, as it does in Remotion: state, refs and effects work, and React only touches what changed.
import React from 'react';
import * as DOM from 'react-dom';
import {createRoot} from 'react-dom/client';
import {Gather, Stage, state} from '../shim/remotion.js';
import {N} from './native.js';
import {due, fontLine, fonts, now, place, setClock, settle, sheetFor, systemFonts, tick, wrapped} from './web-api.js';

const h = React.createElement;
const page = document.createElement('div'); document.body.appendChild(page);
let root = null, comp = null, props = {}, config = null, broken = null, show = () => {}, first = -1, fresh = false;

class Catch extends React.Component { constructor(p) { super(p); this.state = {bad: false}; } static getDerivedStateFromError() { return {bad: true}; } componentDidCatch(e, i) { broken ??= e; if (i?.componentStack && broken && typeof broken === 'object') broken.where = i.componentStack; } render() { return this.state.bad ? null : this.props.children; } }
const options = {onUncaughtError: (e) => { broken ??= e; }, onCaughtError: (e) => { broken ??= e; }, onRecoverableError() {}};
const check = () => { const e = broken ?? state.failed; if (e) { broken = state.failed = null; const x = e instanceof Error ? e : new Error(String(e)); if (e.where) x.stack = `in${e.where.split('\n').slice(0, 6).join('\n')}\n${x.stack ?? ''}`; throw x; } };

// Goes on until nothing is due and nobody waits. A wait that no timer can end is reported, with its name.
// How far timers may run ahead is settled at the start: an interval, or an animation that asks for its next frame, never runs out of them.
const LONG = 120000, MOST = 200000;
const count = (i, what) => { if (i > MOST) throw new Error(`${what} never settles: something sets a new timer each time`); };
const calm = (what) => {
  const soon = now() + 500, late = now() + LONG;
  for (let i = 0; ; i++) {
    N.jobs(); settle(); check(); count(i, what);
    if (due()) { tick(0); continue; }
    // What came late while the page went up, such as a lazy component: React shows it within a third of a second.
    if (!state.handles.size && !state.tasks) { if (fresh && tick(soon - now())) continue; fresh = false; return; }
    if (!tick(late - now())) { N.jobs(); check(); if (due() || !state.handles.size) continue; throw new Error(`${what} waits for delayRender(${[...state.handles.values()].map((s) => JSON.stringify(s)).join(', ')}), and no timer of the next two minutes calls continueRender()`); }
  }
};
// A promise, run to its end.
const wait = (p, what) => { const late = now() + LONG; let r, e, done = false; Promise.resolve(p).then((v) => { r = v; done = true; }, (x) => { e = x ?? new Error('failed'); done = true; }); for (let i = 0; !done; i++) { count(i, what); N.jobs(); if (!done && !tick(late - now())) { N.jobs(); if (!done) throw new Error(`${what} never finishes`); } } if (e) throw e; return r; };

const flush = DOM.flushSync ?? ((f) => f());
const Main = ({C}) => { const [n, set] = React.useState(first); show = set; return h(Stage, {frame: n, config}, h(React.Suspense, {fallback: null}, h(C, props))); };

const all = () => {
  if (!state.root) throw new Error('the project never calls registerRoot()');
  const list = [], box = document.createElement('div'), r = createRoot(box, options);
  flush(() => r.render(h(Catch, null, h(Gather, {into: list}, h(state.root)))));
  calm('the list of compositions');
  // A project may wait for data before it names its compositions.
  flush(() => r.unmount());
  if (!list.length) throw new Error('the project has no <Composition>');
  return list;
};
const whole = (n, what, id) => { if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) throw new Error(`the composition ${id} has no ${what}`); return n; };
const resolve = (c) => {
  const base = c.defaultProps ?? {}; let p = {...base, ...state.input}, o = {};
  if (c.calculateMetadata) { o = wait(c.calculateMetadata({defaultProps: base, props: p, abortSignal: new AbortController().signal, compositionId: c.id, isRendering: true}), `calculateMetadata() of ${c.id}`) ?? {}; if (o.props) p = o.props; }
  const v = (k) => o[k] ?? c[k];
  return {id: c.id, width: whole(v('width'), 'width', c.id), height: whole(v('height'), 'height', c.id), fps: whole(v('fps'), 'fps', c.id), durationInFrames: Math.floor(whole(v('durationInFrames'), 'durationInFrames', c.id)), props: p, defaultProps: base, defaultCodec: o.defaultCodec ?? null, defaultOutName: o.defaultOutName ?? null};
};

const size = (w, h_) => { sheetFor.size.w = globalThis.innerWidth = globalThis.outerWidth = w; sheetFor.size.h = globalThis.innerHeight = globalThis.outerHeight = h_; };
const found = new Map();
globalThis.__blot = {
  page, worker: 0, quiet: false,
  // The compositions, or only the one asked for: working one out may mean fetching things.
  list: (json) => { const {props: input, comp: only} = JSON.parse(json); state.input = input ?? {}; const l = all(); const some = only ? l.filter((c) => c.id === only) : l; if (!some.length) throw new Error(`there is no composition called ${only}, only ${l.map((c) => c.id).join(', ')}`); return JSON.stringify(some.map((c) => { const r = resolve(c); found.set(c.id, {c, r}); return {id: r.id, w: r.width, h: r.height, fps: r.fps, frames: r.durationInFrames}; })); },
  // Puts one up. `w`, `h`, `fps` and `frames` may differ from what the project says.
  open: (json) => {
    const o = JSON.parse(json), {c, r} = found.get(o.id); globalThis.__blot.worker = o.worker ?? 0; globalThis.__blot.still = !!o.still; props = r.props;
    config = {...r, width: o.w, height: o.h, fps: o.fps, durationInFrames: o.frames}; size(o.w, o.h); comp = c.component ?? React.lazy(c.lazyComponent);
    page.style.cssText = `position:absolute;top:0;left:0;width:${o.w}px;height:${o.h}px`;
    root = createRoot(page, options); globalThis.__web.rebuild();
    return '';
  },
  frame: (s) => {
    const n = +s; setClock((n / config.fps) * 1000);
    if (first < 0) { first = n; fresh = true; flush(() => root.render(h(Catch, null, h(Main, {C: comp})))); } else flush(() => show(n));
    calm(`frame ${n}`);
    const html = page._write();
    let o = ''; for (const x of state.sounds.values()) o += `${x.at}\t${x.volume}\t${x.rate}\t${x.tone}\t${x.path}\n`;
    systemFonts();
    return `${o}\n${wrapped(html)}`;
  },
  // Every font used so far, a line for each.
  fonts: () => fonts.map(fontLine).join('\n'),
  // Pictures made for single frames have been used.
  tidy: () => { N.tidy(); return ''; },
  artifacts: () => JSON.stringify([...state.artifacts].map(([name, c]) => { const p = `${place.cache}/artifact-${name.replace(/[^\w.]/g, '_').slice(-150)}`; N.writeBytes(p, typeof c === 'string' ? new TextEncoder().encode(c) : c); return [name, p]; }))
};
