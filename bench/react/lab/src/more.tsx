// Packages that Blotion draws with its own code: effects, shader transitions, Lottie, GIFs. And sound turned into pictures.
import React, {useEffect, useState} from 'react';
import {AbsoluteFill, CanvasImage, continueRender, delayRender, Solid, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {linearTiming, TransitionSeries} from '@remotion/transitions';
import {dissolve} from '@remotion/transitions/dissolve';
import {cube} from '@remotion/transitions/cube';
import {crosswarp} from '@remotion/transitions/crosswarp';
import {halftone} from '@remotion/effects/halftone';
import {duotone} from '@remotion/effects/duotone';
import {Gif} from '@remotion/gif';
import {Lottie, LottieAnimationData} from '@remotion/lottie';
import {createSmoothSvgPath, useAudioData, visualizeAudio, visualizeAudioWaveform} from '@remotion/media-utils';
import {makeTransform, rotate, translateY} from '@remotion/animation-utils';
import {Page} from './plain';

export const Effects: React.FC = () => <Page><CanvasImage src={staticFile('a.png')} width={640} height={360} effects={[halftone({dotSize: 12, dotSpacing: 12})]} /><Solid width={400} height={120} color="#3a7bdc" /></Page>;
export const EffectList: React.FC = () => <Page><CanvasImage src={staticFile('a.png')} width={640} height={360} effects={[duotone({darkColor: '#1a2133', lightColor: '#e8b840'})]} style={{transform: 'rotate(4deg)'}} /></Page>;
const Full: React.FC<{c: string; t: string}> = ({c, t}) => <AbsoluteFill style={{background: c, alignItems: 'center', justifyContent: 'center', color: '#fff', fontFamily: 'DejaVu Sans', fontSize: 120}}>{t}</AbsoluteFill>;
const change = (how: () => unknown): React.FC => () => <TransitionSeries><TransitionSeries.Sequence durationInFrames={60}><Full c="#3a7bdc" t="First" /></TransitionSeries.Sequence><TransitionSeries.Transition presentation={how() as never} timing={linearTiming({durationInFrames: 30})} /><TransitionSeries.Sequence durationInFrames={60}><Full c="#dc1f3a" t="Second" /></TransitionSeries.Sequence></TransitionSeries>;
export const Dissolve = change(() => dissolve({})), Cube = change(() => cube()), Crosswarp = change(() => crosswarp({}));
export const Animated: React.FC = () => <Page><Gif src={staticFile('move.gif')} width={480} height={270} fit="contain" /></Page>;
export const Json: React.FC = () => { const [wait] = useState(() => delayRender('lottie')), [data, set] = useState<LottieAnimationData | null>(null); useEffect(() => { fetch(staticFile('spin.json')).then((r) => r.json()).then((d) => { set(d); continueRender(wait); }); }, [wait]); return <Page>{data && <Lottie animationData={data} style={{width: 500}} />}</Page>; };
export const Bars: React.FC = () => { const frame = useCurrentFrame(), {fps} = useVideoConfig(), audioData = useAudioData(staticFile('beat.wav')); if (!audioData) return null; const v = visualizeAudio({fps, frame, audioData, numberOfSamples: 32}), w = visualizeAudioWaveform({fps, frame, audioData, numberOfSamples: 64, windowInSeconds: 0.1}); return <Page><div style={{display: 'flex', gap: 8, alignItems: 'flex-end', height: 300}}>{v.map((x, i) => <div key={i} style={{width: 24, height: 10 + x * 500, background: '#3a7bdc', borderRadius: 6}} />)}</div><svg width={1000} height={200}><path d={createSmoothSvgPath({points: w.map((y, i) => ({x: i * 16, y: 100 + y * 300}))})} fill="none" stroke="#dc1f3a" strokeWidth={5} /></svg><div style={{fontSize: 40, transform: makeTransform([rotate(-4), translateY(10)])}}>tilted</div></Page>; };
