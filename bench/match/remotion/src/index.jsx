// Shows a picture through one of Remotion's effects or transitions, chosen by props.
import React from 'react';
import {AbsoluteFill, continueRender, delayRender, CanvasImage, Composition, registerRoot, staticFile, Sequence} from 'remotion';
import {TransitionSeries, linearTiming} from '@remotion/transitions';
import {effects, transitions} from './list.js';
const camel = (s) => s.replace(/-(.)/g, (_, c) => c.toUpperCase());
const pick = (all, name) => { const m = all[name] ?? Object.values(all).find((x) => x[camel(name)]); return m[camel(name)] ?? Object.values(m).find((f) => typeof f === 'function'); };
const Effect = ({name, options, src, bg}) => (
  <AbsoluteFill style={{backgroundColor: bg}}>
    <CanvasImage src={staticFile(src)} width={640} height={360} effects={name ? [pick(effects, name)(options)] : []} />
  </AbsoluteFill>
);
const Pic = ({src}) => <AbsoluteFill style={{backgroundColor: 'black'}}><img src={staticFile(src)} style={{width: 640, height: 360}} /></AbsoluteFill>;
const Change = ({name, options, from = "a.png", to = "b.png"}) => (
  <TransitionSeries>
    <TransitionSeries.Sequence durationInFrames={30}><Pic src={from} /></TransitionSeries.Sequence>
    <TransitionSeries.Transition presentation={pick(transitions, name)(options)} timing={linearTiming({durationInFrames: 20})} />
    <TransitionSeries.Sequence durationInFrames={30}><Pic src={to} /></TransitionSeries.Sequence>
  </TransitionSeries>
);
const Clear = () => (
  <AbsoluteFill>
    <svg width="640" height="360"><path d="M160 40 L195 140 L300 140 L215 200 L245 300 L160 240 L75 300 L105 200 L20 140 L125 140 Z" fill="#e8b840" /><circle cx="430" cy="110" r="70" fill="#3a7bdc" /></svg>
    <div style={{position: 'absolute', left: 310, top: 215, fontFamily: 'DejaVu Sans', fontWeight: 700, fontSize: 90, color: '#dc1f3a'}}>Star</div>
  </AbsoluteFill>
);
// A page of plain HTML, shown once its fonts and pictures are there. `time` is the second its CSS and SVG animations are stopped at.
const Page = ({html, time}) => {
  const [handle] = React.useState(() => delayRender());
  const ref = React.useRef(null);
  React.useEffect(() => { (async () => {
    for (const [name, file, range] of [['Inter', 'sans.ttf', '100 900'], ['Emoji', 'emoji.ttf', '400']]) document.fonts.add(await new FontFace(name, `url(${staticFile(file)})`, {weight: range}).load());
    await Promise.all([...ref.current.querySelectorAll('img')].map((i) => i.decode()));
    await Promise.all(['a.png', 'b.png', 'c.png'].map((f) => { const i = new Image(); i.src = staticFile(f); return i.decode(); }));
    if (document.fonts.status !== 'loaded') await document.fonts.ready;
    for (const a of document.getAnimations()) { if (a.playState !== 'paused') { a.pause(); a.currentTime = time * 1000; } }
    for (const v of ref.current.querySelectorAll('svg')) { v.pauseAnimations(); v.setCurrentTime(time); }
    requestAnimationFrame(() => requestAnimationFrame(() => continueRender(handle)));
  })(); }, []);
  const here = html.replace(/src="([abc]\.png)"/g, (_, f) => `src="${staticFile(f)}"`).replace(/url\(([abc]\.png)\)/g, (_, f) => `url(${staticFile(f)})`).replace(/url\((sans\.ttf)\)/g, (_, f) => `url(${staticFile(f)})`).replaceAll('font-family:Inter', 'font-family:Inter,Emoji');
  return <div ref={ref} style={{position: 'absolute', inset: 0}} dangerouslySetInnerHTML={{__html: here}} />;
};
registerRoot(() => (<>
  <Composition id="fx" component={Effect} width={640} height={360} fps={30} durationInFrames={60} defaultProps={{name: '', options: {}, src: 'a.png', bg: 'transparent'}} />
  <Composition id="tr" component={Change} width={640} height={360} fps={30} durationInFrames={40} defaultProps={{name: 'crosswarp', options: {}}} />
  <Composition id="html" component={Page} width={640} height={360} fps={30} durationInFrames={1} defaultProps={{html: '', time: 0}} />
  <Composition id="clear" component={Clear} width={640} height={360} fps={30} durationInFrames={1} />
</>));
