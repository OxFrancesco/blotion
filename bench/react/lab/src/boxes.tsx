// How large footage and pictures get in different surroundings. The backgrounds show their boxes.
import React from 'react';
import {AbsoluteFill, Html5Video, Img, OffthreadVideo, Sequence, Series, staticFile} from 'remotion';
import {Video as Media} from '@remotion/media';
const kinds = [OffthreadVideo, Html5Video, Media, Img] as unknown as React.FC<{src: string; muted?: boolean; style?: React.CSSProperties}>[];
const make = (box: React.CSSProperties, style?: React.CSSProperties): React.FC => () => <AbsoluteFill style={{backgroundColor: '#fff', flexDirection: 'row', flexWrap: 'wrap', gap: 20, padding: 20}}>{kinds.map((K, i) => <div key={i} style={{width: 580, height: 320, background: '#cfd8ee', overflow: 'hidden', position: 'relative', ...box}}><K src={staticFile(i === 3 ? 'a.png' : 'talk.mp4')} muted={i < 3 ? true : undefined} style={{background: '#dc1f3a', ...style}} /></div>)}</AbsoluteFill>;
export const BoxBlock = make({}, {width: 300}), BoxColumn = make({display: 'flex', flexDirection: 'column'}, {width: 300}), BoxRow = make({display: 'flex'}, {width: 300}), BoxBare = make({}), BoxBareRow = make({display: 'flex'}), BoxBareColumn = make({display: 'flex', flexDirection: 'column'}), BoxHigh = make({}, {height: 250}), BoxBoth = make({}, {width: 300, height: 300});
const two = <><div style={{width: 200, height: 120, background: '#dc1f3a'}} /><div style={{width: 200, height: 120, background: '#3a7bdc'}} /></>;
export const SeqTwo: React.FC = () => <AbsoluteFill style={{backgroundColor: '#fff'}}><Sequence>{two}</Sequence><Series><Series.Sequence durationInFrames={90} style={{top: 400}}>{two}</Series.Sequence></Series></AbsoluteFill>;
