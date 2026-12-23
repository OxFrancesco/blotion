// Shows a picture through one of Remotion's effects or transitions, chosen by props.
import React from 'react';
import {AbsoluteFill, CanvasImage, Composition, registerRoot, staticFile, Sequence} from 'remotion';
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
const Change = ({name, options}) => (
  <TransitionSeries>
    <TransitionSeries.Sequence durationInFrames={30}><Pic src="a.png" /></TransitionSeries.Sequence>
    <TransitionSeries.Transition presentation={pick(transitions, name)(options)} timing={linearTiming({durationInFrames: 20})} />
    <TransitionSeries.Sequence durationInFrames={30}><Pic src="b.png" /></TransitionSeries.Sequence>
  </TransitionSeries>
);
const Clear = () => (
  <AbsoluteFill>
    <svg width="640" height="360"><path d="M160 40 L195 140 L300 140 L215 200 L245 300 L160 240 L75 300 L105 200 L20 140 L125 140 Z" fill="#e8b840" /><circle cx="430" cy="110" r="70" fill="#3a7bdc" /></svg>
    <div style={{position: 'absolute', left: 310, top: 215, fontFamily: 'DejaVu Sans', fontWeight: 700, fontSize: 90, color: '#dc1f3a'}}>Star</div>
  </AbsoluteFill>
);
registerRoot(() => (<>
  <Composition id="fx" component={Effect} width={640} height={360} fps={30} durationInFrames={60} defaultProps={{name: '', options: {}, src: 'a.png', bg: 'transparent'}} />
  <Composition id="tr" component={Change} width={640} height={360} fps={30} durationInFrames={40} defaultProps={{name: 'crosswarp', options: {}}} />
  <Composition id="clear" component={Clear} width={640} height={360} fps={30} durationInFrames={1} />
</>));
