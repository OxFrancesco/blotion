// React itself, and styles.
import React, {createContext, lazy, Suspense, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {AbsoluteFill, continueRender, delayRender, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import s from './card.module.css';

export const Page: React.FC<{children: React.ReactNode; bg?: string}> = ({children, bg = '#f4f1ea'}) => <AbsoluteFill style={{backgroundColor: bg, alignItems: 'center', justifyContent: 'center', fontFamily: 'DejaVu Sans', color: '#1a2133', gap: 24}}>{children}</AbsoluteFill>;
const Theme = createContext('#000');
const Badge = () => <span style={{background: useContext(Theme), color: '#fff', padding: '8px 20px', borderRadius: 99, fontSize: 28}}>from context</span>;

export const Hooks: React.FC = () => {
  const frame = useCurrentFrame(), {fps} = useVideoConfig(), [start] = useState(() => 10), twice = useMemo(() => frame * 2, [frame]), say = useCallback((x: number) => `value ${x}`, []), seen = useRef(0), [n, add] = useReducer((a: number, b: number) => a + b, 5);
  useEffect(() => { add(3); }, []); seen.current = 7;
  return <Page><Theme.Provider value="#3a7bdc"><Badge /></Theme.Provider><div style={{fontSize: 44}}>{say(twice)} at {(frame / fps).toFixed(2)} s</div><div style={{fontSize: 30}}>{start} {seen.current} {n}</div></Page>;
};
export const Loads: React.FC = () => {
  const [data, set] = useState<{name: string; value: number}[] | null>(null), [wait] = useState(() => delayRender('data'));
  useEffect(() => { fetch(staticFile('data.json')).then((r) => r.json()).then((d) => { set(d); continueRender(wait); }); }, [wait]);
  return <Page>{data?.map((d) => <div key={d.name} style={{display: 'flex', alignItems: 'center', width: 900, gap: 20, fontSize: 28}}><div style={{width: 90}}>{d.name}</div><div style={{height: 36, width: d.value * 8, background: '#dc1f3a', borderRadius: 8}} /></div>)}</Page>;
};
// Sizes a line to its box after measuring it.
export const Measures: React.FC = () => {
  const ref = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null), [k, set] = useState(1), [w, setW] = useState(0);
  useLayoutEffect(() => { const a = ref.current!.getBoundingClientRect().width, b = box.current!.offsetWidth; set(b / a); setW(Math.round(b)); }, []);
  return <Page><div ref={box} style={{width: 900, height: 160, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center'}}><div ref={ref} style={{fontSize: 60, whiteSpace: 'nowrap', transform: `scale(${k})`}}>Fits its box</div></div><div style={{fontSize: 30}}>{w} wide</div></Page>;
};
class Counter extends React.Component<{to: number}, {n: number}> { state = {n: 0}; static getDerivedStateFromProps(p: {to: number}) { return {n: p.to * 3}; } render() { return <div style={{fontSize: 90}}>{this.state.n}</div>; } }
const Late = lazy(async () => ({default: () => <div style={{fontSize: 40}}>came later</div>}));
const Over = () => { const [el, set] = useState<HTMLElement | null>(null); return <><div ref={set} style={{position: 'absolute', right: 40, top: 40}} />{el && createPortal(<b style={{fontSize: 34}}>through a portal</b>, el)}</>; };
export const Classic: React.FC = () => <Page><Counter to={useCurrentFrame()} /><Suspense fallback={null}><Late /></Suspense><Over /></Page>;
export const Modules: React.FC = () => <Page bg="#dfe6f5"><div className={s.card}><h2>CSS module</h2><div className={s.big}>{useCurrentFrame()}</div></div></Page>;
export const Sheets: React.FC = () => <Page><div className="ticket wide" style={{fontSize: 34}}><div className="cell">One</div><div className="cell">Two</div><div className="cell">Three</div></div><div className="ticket dark" style={{fontSize: 34}}><div className="cell tag">dark</div><div className="cell">variables</div></div></Page>;
export const Tailwind: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill className="bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 items-center justify-center" style={{fontFamily: 'DejaVu Sans'}}>
      <div className="bg-white/90 rounded-3xl shadow-2xl p-10 w-[640px] flex flex-col gap-6">
        <div className="flex items-center justify-between"><h1 className="text-5xl font-bold text-slate-900 tracking-tight">Tailwind</h1><span className="px-4 py-2 rounded-full bg-emerald-500 text-white text-xl font-semibold">live</span></div>
        <p className="text-2xl text-slate-500 leading-relaxed">Classes become styles when the project is bundled.</p>
        <div className="grid grid-cols-3 gap-4">{[1, 2, 3].map((n) => <div key={n} className="h-24 rounded-xl bg-slate-100 border-2 border-slate-300 flex items-center justify-center text-3xl text-slate-700">{n * f}</div>)}</div>
        <div className="h-3 rounded-full bg-slate-200 overflow-hidden"><div className="h-full bg-indigo-500" style={{width: `${interpolate(f, [0, 90], [0, 100])}%`}} /></div>
      </div>
    </AbsoluteFill>
  );
};
export const Numbers: React.FC = () => <Page>{[(1234567.891).toLocaleString(), new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'}).format(9876.5), new Intl.NumberFormat('de-DE', {style: 'currency', currency: 'EUR'}).format(1234.5), new Intl.NumberFormat('en-US', {notation: 'compact', maximumFractionDigits: 1}).format(1264000), (0.4567).toLocaleString('en-US', {style: 'percent', maximumFractionDigits: 1}), new Date(Date.UTC(2026, 11, 23)).toLocaleDateString('en-US', {dateStyle: 'full', timeZone: 'UTC'} as Intl.DateTimeFormatOptions)].map((t) => <div key={t} style={{fontSize: 44}}>{t}</div>)}</Page>;
export const Parts: React.FC = () => <Page>{[0, 1, 2].map((i) => <Sequence key={i} from={i * 20} layout="none"><Bar i={i} /></Sequence>)}</Page>;
const Bar = ({i}: {i: number}) => <div style={{width: interpolate(useCurrentFrame(), [0, 30], [0, 800], {extrapolateRight: 'clamp'}), height: 80, borderRadius: 16, background: ['#dc1f3a', '#3a7bdc', '#e8b840'][i]}} />;
