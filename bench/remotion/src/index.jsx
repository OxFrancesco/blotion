// The same scene as ../mix/main.blood, written the way Remotion's docs suggest.
import React, {useMemo} from 'react';
import {AbsoluteFill, Composition, Easing, continueRender, delayRender, interpolate, registerRoot, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {TransitionSeries, linearTiming} from '@remotion/transitions';
import {fade} from '@remotion/transitions/fade';
import {slide} from '@remotion/transitions/slide';
import {createTikTokStyleCaptions} from '@remotion/captions';
import {Audio} from '@remotion/media';
import {Clip} from './clip';
import {Credits, Dots, Effects, Footage, Slides} from './duel';
import captions from '../public/captions.json';

const wait = delayRender('font');
const font = new FontFace('Bold', `url(${staticFile('bold.ttf')})`);
font.load().then(() => { document.fonts.add(font); continueRender(wait); });

const Scene = ({clip, title, tag}) => {
  const t = useCurrentFrame();
  const {fps} = useVideoConfig();
  const s = 0.9 + 0.1 * spring({frame: t, fps, config: {damping: 14}});
  const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'};
  const rise = interpolate(t, [0, 18], [60, 0], {...clamp, easing: Easing.bezier(0.22, 1, 0.36, 1)});
  return (
    <AbsoluteFill style={{backgroundColor: 'black', overflow: 'hidden'}}>
      <Clip tag={tag} src={staticFile(clip)} style={{position: 'absolute', left: -90, top: -90, width: 1260, height: 2100, maxWidth: 'none', objectFit: 'cover', filter: 'blur(30px) brightness(0.6)'}} />
      <div style={{position: 'absolute', left: 60, top: 690, width: 960, height: 540, borderRadius: 36, overflow: 'hidden', transform: `scale(${s})`, boxShadow: '0 24px 60px rgba(0,0,0,0.5)'}}>
        <Clip tag={tag} src={staticFile(clip)} style={{width: '100%', height: '100%'}} />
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

const Mix = ({tag}) => (
  <AbsoluteFill style={{backgroundColor: 'black'}}>
    <TransitionSeries>
      <TransitionSeries.Sequence durationInFrames={210}><Scene clip="a.mp4" title="Colour bars" tag={tag} /></TransitionSeries.Sequence>
      <TransitionSeries.Transition presentation={fade()} timing={linearTiming({durationInFrames: 20})} />
      <TransitionSeries.Sequence durationInFrames={210}><Scene clip="b.mp4" title="Fractal" tag={tag} /></TransitionSeries.Sequence>
      <TransitionSeries.Transition presentation={slide({direction: 'from-right'})} timing={linearTiming({durationInFrames: 20, easing: Easing.inOut(Easing.cubic)})} />
      <TransitionSeries.Sequence durationInFrames={220}><Scene clip="c.mp4" title="Life" tag={tag} /></TransitionSeries.Sequence>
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

// The same page as ../page/main.blood.
const Card = ({n, i, name, value, part}) => {
  const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'};
  const s = spring({frame: n, fps: 30, config: {damping: 14}, delay: i * 6});
  const p = interpolate(n, [20, 80], [0, 1], {...clamp, easing: Easing.out(Easing.cubic)});
  return (
    <div style={{flex: 1, background: '#fff', borderRadius: 28, padding: 36, boxShadow: '0 10px 30px rgba(20,30,60,.12)', opacity: interpolate(n, [i * 6, i * 6 + 12], [0, 1], clamp), transform: `translateY(${(1 - s) * 80}px)`}}>
      <div style={{fontSize: 26, color: '#7a8296', textTransform: 'uppercase', letterSpacing: 2}}>{name}</div>
      <div style={{fontSize: 76, marginTop: 10}}>{Math.round(value * p)}</div>
      <div style={{height: 14, borderRadius: 7, background: '#e9ecf4', marginTop: 24, overflow: 'hidden'}}><div style={{width: `${part * p * 100}%`, height: '100%', borderRadius: 7, background: 'linear-gradient(90deg,#3f7cff,#8a5bff)'}} /></div>
    </div>
  );
};
const card = '0 10px 30px rgba(20,30,60,.12)';
const Page = () => {
  const n = useCurrentFrame();
  const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'};
  return (
    <div style={{position: 'absolute', inset: 0, background: 'linear-gradient(135deg,#eef2ff,#fdf1f7)', fontFamily: 'Bold', color: '#1a2133', padding: 70, display: 'flex', flexDirection: 'column', gap: 44}}>
      <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end'}}>
        <div style={{fontSize: 64, letterSpacing: -2}}>This week</div>
        <div style={{background: '#1a2133', color: '#fff', fontSize: 26, padding: '14px 30px', borderRadius: 99, transform: `rotate(${Math.sin(n / 20) * 3}deg)`}}>Live</div>
      </div>
      <div style={{display: 'flex', gap: 36}}><Card n={n} i={0} name="Views" value={128400} part={0.82} /><Card n={n} i={1} name="Likes" value={9830} part={0.55} /><Card n={n} i={2} name="Shares" value={1247} part={0.31} /></div>
      <div style={{display: 'flex', gap: 36, flex: 1}}>
        <div style={{flex: 2, background: '#fff', borderRadius: 28, padding: 30, boxShadow: card}}>
          <svg width="1040" height="400" viewBox="0 0 1040 400">
            <g stroke="#e3e7f2" strokeWidth="2"><line x1="0" x2="1040" y1="100" y2="100" /><line x1="0" x2="1040" y1="200" y2="200" /><line x1="0" x2="1040" y1="300" y2="300" /></g>
            <path d="M0 340 C120 320 180 180 300 210 S480 330 600 240 S820 60 1040 40" fill="none" stroke="#8a5bff" strokeWidth="10" strokeLinecap="round" pathLength="1" strokeDasharray="1" strokeDashoffset={interpolate(n, [40, 160], [1, 0], {...clamp, easing: Easing.inOut(Easing.quad)})} />
          </svg>
        </div>
        <div style={{flex: 1, display: 'flex', flexDirection: 'column', gap: 18, fontSize: 30}}>
          {['Opening shot', 'Second scene', 'Interview', 'End card'].map((t, i) => (
            <div key={t} style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px 28px', borderRadius: 18, background: '#f3f5fb', opacity: interpolate(n, [60 + i * 8, 74 + i * 8], [0, 1], clamp), transform: `translateX(${interpolate(n, [60 + i * 8, 84 + i * 8], [120, 0], {...clamp, easing: Easing.bezier(0.22, 1, 0.36, 1)})}px)`}}><span>{t}</span><span style={{color: '#3f7cff'}}>{(i + 2) * 7} s</span></div>
          ))}
        </div>
      </div>
    </div>
  );
};

registerRoot(() => (
  <>
    <Composition id="mix" component={Mix} width={1080} height={1920} fps={30} durationInFrames={600} defaultProps={{tag: 'media'}} />
    <Composition id="footage" component={Footage} width={1920} height={1080} fps={30} durationInFrames={600} defaultProps={{tag: 'media'}} />
    <Composition id="credits" component={Credits} width={1920} height={1080} fps={30} durationInFrames={600} />
    <Composition id="dots" component={Dots} width={1920} height={1080} fps={30} durationInFrames={300} />
    <Composition id="effects" component={Effects} width={1920} height={1080} fps={30} durationInFrames={150} />
    <Composition id="slides" component={Slides} width={1920} height={1080} fps={30} durationInFrames={1800} />
    <Composition id="page" component={Page} width={1920} height={1080} fps={30} durationInFrames={300} />
    <Composition id="titles" component={Titles} width={1920} height={1080} fps={60} durationInFrames={360} />
  </>
));
