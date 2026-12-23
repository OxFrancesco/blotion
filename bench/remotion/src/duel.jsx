// The benchmark's scenes that aren't in index.jsx. Each has a twin with the same name in ../../duel/scenes/main.blood.
import React from 'react';
import {AbsoluteFill, CanvasImage, Easing, Img, Sequence, interpolate, staticFile, useCurrentFrame} from 'remotion';
import {blur} from '@remotion/effects/blur';
import {chromaticAberration} from '@remotion/effects/chromatic-aberration';
import {vignette} from '@remotion/effects/vignette';
import {Clip} from './clip';

const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'};
const clips = ['a.mp4', 'b.mp4', 'c.mp4'];
const names = ['Colour bars', 'Fractal', 'Life'];

const Shot = ({i, tag}) => {
  const t = useCurrentFrame();
  return (
    <AbsoluteFill style={{backgroundColor: 'black', overflow: 'hidden'}}>
      <Clip tag={tag} src={staticFile(clips[i])} style={{position: 'absolute', left: 0, top: 0, width: 1920, height: 1080, transform: `scale(${1 + 0.12 * t / 200})`}} />
      <div style={{position: 'absolute', left: 1340, top: 90, width: 480, height: 270, borderRadius: 24, overflow: 'hidden'}}><Clip tag={tag} src={staticFile(clips[(i + 1) % 3])} style={{width: 480, height: 270}} /></div>
      <div style={{position: 'absolute', left: 100, bottom: 90, background: 'rgba(17,18,20,.82)', color: '#fff', fontFamily: 'Bold', fontSize: 54, padding: '22px 40px', borderRadius: 20, opacity: interpolate(t, [0, 20], [0, 1], clamp), transform: `translateX(${interpolate(t, [0, 20], [-60, 0], {...clamp, easing: Easing.out(Easing.cubic)})}px)`}}>{names[i]}</div>
    </AbsoluteFill>
  );
};
export const Footage = ({tag}) => <>{[0, 1, 2].map((i) => <Sequence key={i} from={i * 200} durationInFrames={200}><Shot i={i} tag={tag} /></Sequence>)}</>;

const jobs = ['Direction', 'Camera', 'Light', 'Sound', 'Colour', 'Edit'];
// Built once, as Remotion's performance page advises: only the scroll changes.
const rows = Array.from({length: 90}, (_, i) => (
  <div key={i} style={{display: 'flex', justifyContent: 'space-between', fontSize: 32, lineHeight: '60px'}}><span style={{color: '#8a93a8'}}>{jobs[i % 6]} {i + 1}</span><span>Person number {(i * 37 + 11) % 997}</span></div>
));
export const Credits = () => (
  <div style={{position: 'absolute', inset: 0, background: '#0d0f14', color: '#e9ecf2', fontFamily: 'Bold', overflow: 'hidden'}}>
    <div style={{position: 'absolute', left: 360, width: 1200, top: 0, transform: `translateY(${1080 - useCurrentFrame() * 9}px)`}}>{rows}</div>
  </div>
);

export const Dots = () => {
  const n = useCurrentFrame();
  const t = n / 30;
  return (
    <AbsoluteFill style={{backgroundColor: '#101218'}}>
      <svg width="1920" height="1080" viewBox="0 0 1920 1080">
        {Array.from({length: 1200}, (_, i) => {
          const a = i * 2.399963 + t * 0.5;
          const r = 15 * Math.sqrt(i) * (1 + 0.25 * Math.sin(t * 1.5 + i * 0.01));
          return <circle key={i} cx={960 + r * Math.cos(a)} cy={540 + r * Math.sin(a)} r={4 + (i % 5)} fill={`hsl(${(Math.floor(i * 360 / 1200) + n) % 360}, 70%, 60%)`} />;
        })}
      </svg>
    </AbsoluteFill>
  );
};

export const Effects = () => {
  const t = useCurrentFrame();
  return <CanvasImage src={staticFile('s3.png')} width={1920} height={1080} effects={[blur({radius: interpolate(t, [0, 90], [40, 0], clamp)}), chromaticAberration({amount: 6 + 6 * Math.sin(t / 10)}), vignette()]} />;
};

export const Slides = () => {
  const n = useCurrentFrame();
  const i = Math.floor(n / 180);
  const t = n % 180;
  const all = {position: 'absolute', left: 0, top: 0, width: 1920, height: 1080};
  return <AbsoluteFill>{i > 0 && t < 15 ? <Img src={staticFile(`s${i - 1}.png`)} style={all} /> : null}<Img src={staticFile(`s${i}.png`)} style={{...all, opacity: i > 0 && t < 15 ? t / 15 : 1}} /></AbsoluteFill>;
};
