// Other people's libraries, straight from npm.
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {continueRender, delayRender, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import * as d3 from 'd3';
import gsap from 'gsap';
import _ from 'lodash';
import {addDays, format} from 'date-fns';
import {createNoise2D} from 'simplex-noise';
import {z} from 'zod';
import styled from 'styled-components';
import {motion, useMotionValue, useTransform} from 'framer-motion';
import {Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, Pie, PieChart, XAxis, YAxis} from 'recharts';
import {FaRocket, FaHeart, FaReact} from 'react-icons/fa';
import {Bot, Sparkles} from 'lucide-react';
import {Page} from './plain';
import rows from '../public/data.json';

export const D3: React.FC = () => {
  const f = useCurrentFrame(), w = 1000, h = 480, x = d3.scaleBand().domain(rows.map((r) => r.name)).range([0, w]).padding(0.3), y = d3.scaleLinear().domain([0, 100]).range([h, 0]).nice(), line = d3.line<(typeof rows)[0]>().x((r) => x(r.name)! + x.bandwidth() / 2).y((r) => y(r.other)).curve(d3.curveCatmullRom), arc = d3.arc<d3.PieArcDatum<number>>().innerRadius(40).outerRadius(80), k = Math.min(1, f / 45), color = d3.interpolateRgb('#3a7bdc', '#dc1f3a');
  return <Page><svg width={w} height={h} style={{overflow: 'visible'}}>{y.ticks(5).map((t) => <g key={t}><line x2={w} y1={y(t)} y2={y(t)} stroke="#cfd5e3" /><text x={-14} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize={20}>{t}</text></g>)}{rows.map((r, i) => <g key={r.name}><rect x={x(r.name)} width={x.bandwidth()} y={y(r.value * k)} height={h - y(r.value * k)} fill={color(i / 5)} rx={8} /><text x={x(r.name)! + x.bandwidth() / 2} y={h + 34} textAnchor="middle" fontSize={22}>{r.name}</text></g>)}<path d={line(rows)!} fill="none" stroke="#1a2133" strokeWidth={5} /><g transform="translate(120 100)">{d3.pie()([3, 5, 2]).map((p, i) => <path key={i} d={arc(p as never)!} fill={d3.schemeTableau10[i]} />)}</g></svg></Page>;
};
// D3 changing the page itself, through a ref.
export const D3Dom: React.FC = () => {
  const ref = useRef<SVGSVGElement>(null), f = useCurrentFrame();
  useEffect(() => { const s = d3.select(ref.current); s.selectAll('*').remove(); s.selectAll('circle').data(d3.range(24)).join('circle').attr('cx', (i) => 60 + i * 40).attr('cy', (i) => 200 + 120 * Math.sin((i + f / 4) / 3)).attr('r', (i) => 8 + (i % 5) * 3).style('fill', (i) => d3.interpolateViridis(i / 24)); s.append('g').attr('transform', 'translate(40,380)').call(d3.axisBottom(d3.scaleLinear([0, 10], [0, 940])).ticks(6)).style('font-size', '20px'); }, [f]);
  return <Page><svg ref={ref} width={1020} height={440} /></Page>;
};
export const Recharts: React.FC = () => {
  const k = Math.min(1, useCurrentFrame() / 40), data = rows.map((r) => ({...r, value: r.value * k}));
  return <Page bg="#fff"><div style={{display: 'grid', gridTemplateColumns: '580px 580px', gap: 20, fontSize: 18}}><BarChart width={580} height={320} data={data}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis domain={[0, 100]} /><Bar dataKey="value" fill="#3a7bdc" radius={8} isAnimationActive={false} /></BarChart><LineChart width={580} height={320} data={data}><XAxis dataKey="name" /><YAxis domain={[0, 100]} /><Line dataKey="value" stroke="#dc1f3a" strokeWidth={4} isAnimationActive={false} /><Line dataKey="other" stroke="#1a2133" isAnimationActive={false} type="monotone" /></LineChart><AreaChart width={580} height={300} data={data}><Area dataKey="other" fill="#8a5bff" stroke="#8a5bff" isAnimationActive={false} type="monotone" /></AreaChart><PieChart width={580} height={300}><Pie data={rows} dataKey="value" nameKey="name" innerRadius={50} outerRadius={110} fill="#e8b840" isAnimationActive={false} /></PieChart></div></Page>;
};
// A paused timeline moved to the frame, on plain values and on elements.
export const Gsap: React.FC = () => {
  const ref = useRef<HTMLDivElement>(null), f = useCurrentFrame(), {fps} = useVideoConfig(), tl = useRef<gsap.core.Timeline>(null), v = useMemo(() => { const o = {x: 0}; return {o, t: gsap.timeline({paused: true}).to(o, {x: 600, duration: 2, ease: 'power3.inOut'})}; }, []);
  useEffect(() => { tl.current = gsap.timeline({paused: true}).to('.gs', {x: 300, rotation: 90, duration: 1.5, stagger: 0.2, ease: 'back.out(1.7)'}).to('.gs', {backgroundColor: '#dc1f3a', duration: 0.5}, 1); return () => { tl.current?.kill(); }; }, []);
  useEffect(() => { tl.current?.seek(f / fps); }, [f, fps]); v.t.seek(f / fps);
  return <Page><div ref={ref} style={{width: 900}}>{[0, 1, 2].map((i) => <div key={i} className="gs" style={{width: 90, height: 90, margin: 20, borderRadius: 18, background: '#3a7bdc'}} />)}</div><div style={{width: v.o.x, height: 30, background: '#1a2133'}} /></Page>;
};
const Big = styled.div<{$hot: boolean}>`font-size: 64px; padding: 20px 50px; border-radius: 20px; color: ${(p) => (p.$hot ? '#fff' : '#1a2133')}; background: ${(p) => (p.$hot ? '#dc1f3a' : '#fff')}; span { opacity: .6; }`;
export const Styled: React.FC = () => <Page><Big $hot={false}>styled <span>components</span></Big><Big $hot>hot <span>one</span></Big></Page>;
export const Motion: React.FC = () => { const f = useCurrentFrame(), x = useMotionValue(0), o = useTransform(x, [0, 400], [0.2, 1]); x.set(interpolate(f, [0, 60], [0, 400], {extrapolateRight: 'clamp'})); return <Page><div style={{width: 800}}><motion.div style={{x: interpolate(f, [0, 60], [0, 400], {extrapolateRight: 'clamp'}), rotate: f, opacity: o.get(), width: 160, height: 160, borderRadius: 30, background: '#8a5bff'}} /></div></Page>; };
const Shape = z.object({title: z.string(), n: z.number().default(4)});
export const Helpers: React.FC = () => { const p = Shape.parse({title: 'parsed'}), noise = createNoise2D(() => 0.42), groups = _.chunk(_.range(12), 4), day = new Date(2026, 11, 23); return <Page><div style={{fontSize: 40}}>{p.title} {p.n} {_.startCase('some words here')}</div><div style={{fontSize: 36}}>{format(addDays(day, 9), 'EEEE d MMMM yyyy')}</div>{groups.map((g, i) => <div key={i} style={{display: 'flex', gap: 12}}>{g.map((n) => <div key={n} style={{width: 90, height: 60, background: `hsl(${200 + noise(n * 0.3, i) * 80} 70% 50%)`}} />)}</div>)}</Page>; };
export const Icons: React.FC = () => <Page><div style={{display: 'flex', gap: 40, fontSize: 120, color: '#3a7bdc'}}><FaRocket /><FaHeart color="#dc1f3a" /><FaReact /><Bot size={120} strokeWidth={1.5} /><Sparkles size={120} color="#e8b840" /></div></Page>;
void useState; void delayRender; void continueRender; void staticFile;
