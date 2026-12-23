// The same scene as ../mix/main.blood, written the way Remotion's docs suggest.
import React, {useMemo} from 'react';
import {AbsoluteFill, Audio, Composition, Easing, OffthreadVideo, continueRender, delayRender, interpolate, registerRoot, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {TransitionSeries, linearTiming} from '@remotion/transitions';
import {fade} from '@remotion/transitions/fade';
import {slide} from '@remotion/transitions/slide';
import {createTikTokStyleCaptions} from '@remotion/captions';
import captions from '../public/captions.json';

const wait = delayRender('font');
const font = new FontFace('Bold', `url(${staticFile('bold.ttf')})`);
font.load().then(() => { document.fonts.add(font); continueRender(wait); });

const Scene = ({clip, title}) => {
  const t = useCurrentFrame();
  const {fps} = useVideoConfig();
  const s = 0.9 + 0.1 * spring({frame: t, fps, config: {damping: 14}});
  const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'};
  const rise = interpolate(t, [0, 18], [60, 0], {...clamp, easing: Easing.bezier(0.22, 1, 0.36, 1)});
  return (
    <AbsoluteFill style={{backgroundColor: 'black', overflow: 'hidden'}}>
      <OffthreadVideo muted src={staticFile(clip)} style={{position: 'absolute', left: -90, top: -90, width: 1260, height: 2100, maxWidth: 'none', objectFit: 'cover', filter: 'blur(30px) brightness(0.6)'}} />
      <div style={{position: 'absolute', left: 60, top: 690, width: 960, height: 540, borderRadius: 36, overflow: 'hidden', transform: `scale(${s})`, boxShadow: '0 24px 60px rgba(0,0,0,0.5)'}}>
        <OffthreadVideo muted src={staticFile(clip)} style={{width: '100%', height: '100%'}} />
      </div>
      <div style={{position: 'absolute', left: 60, width: 960, top: 500, textAlign: 'center', fontFamily: 'Bold', fontSize: 96, lineHeight: '120px', letterSpacing: -2, color: 'white', opacity: interpolate(t, [0, 18], [0, 1], clamp), transform: `translateY(${rise}px)`}}>{title}</div>
    </AbsoluteFill>
  );
};

const Captions = () => {
  const ms = (useCurrentFrame() * 1000) / 30;
  const {pages} = useMemo(() => createTikTokStyleCaptions({captions, combineTokensWithinMilliseconds: 1200}), []);
  const p = pages.find((q) => ms >= q.startMs && ms < q.startMs + q.durationMs);
  if (!p) return null;
  return (
    <div style={{position: 'absolute', left: 80, width: 920, top: 1500, transform: 'translateY(-50%)', textAlign: 'center', fontFamily: 'Bold', fontSize: 72, lineHeight: 1.2, whiteSpace: 'pre-wrap', color: 'white', WebkitTextStroke: '16px black', paintOrder: 'stroke'}}>
      {p.tokens.map((k) => <span key={k.fromMs} style={{color: ms >= k.fromMs && ms < k.toMs ? '#ffd400' : 'white'}}>{k.text}</span>)}
    </div>
  );
};

const Mix = () => (
  <AbsoluteFill style={{backgroundColor: 'black'}}>
    <TransitionSeries>
      <TransitionSeries.Sequence durationInFrames={210}><Scene clip="a.mp4" title="Colour bars" /></TransitionSeries.Sequence>
      <TransitionSeries.Transition presentation={fade()} timing={linearTiming({durationInFrames: 20})} />
      <TransitionSeries.Sequence durationInFrames={210}><Scene clip="b.mp4" title="Fractal" /></TransitionSeries.Sequence>
      <TransitionSeries.Transition presentation={slide({direction: 'from-right'})} timing={linearTiming({durationInFrames: 20, easing: Easing.inOut(Easing.cubic)})} />
      <TransitionSeries.Sequence durationInFrames={220}><Scene clip="c.mp4" title="Life" /></TransitionSeries.Sequence>
    </TransitionSeries>
    <Captions />
    <Audio src={staticFile('tone.wav')} volume={(f) => interpolate(f, [0, 30, 570, 599], [0, 1, 1, 0], {extrapolateRight: 'clamp'})} />
  </AbsoluteFill>
);

// The same as ../../examples/titles.
const Titles = () => {
  const n = useCurrentFrame();
  const card = Math.floor(n / 120);
  const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.16, 1, 0.3, 1)};
  const grow = interpolate(n % 120, [0, 40], [0, 1], clamp);
  const rise = interpolate(n % 120, [10, 50], [200, 0], clamp);
  return (
    <AbsoluteFill style={{backgroundColor: '#111214'}}>
      <div style={{position: 'absolute', left: 240, top: 640, width: 1440 * grow, height: 16, borderRadius: 8, backgroundColor: ['#dc1f3a', '#3a7bdc', '#e8b840'][card]}} />
      <div style={{position: 'absolute', left: 200, top: 440, width: 1600, height: 196, overflow: 'hidden'}}>
        <div style={{position: 'absolute', left: 40, fontFamily: 'Bold', fontSize: 150, lineHeight: '200px', letterSpacing: -3, whiteSpace: 'nowrap', color: '#eeeff1', transform: `translateY(${rise}px)`}}>{['Video from code', 'Drawn in Blood', 'On every core'][card]}</div>
      </div>
    </AbsoluteFill>
  );
};

registerRoot(() => (
  <>
    <Composition id="mix" component={Mix} width={1080} height={1920} fps={30} durationInFrames={600} />
    <Composition id="titles" component={Titles} width={1920} height={1080} fps={60} durationInFrames={360} />
  </>
));
