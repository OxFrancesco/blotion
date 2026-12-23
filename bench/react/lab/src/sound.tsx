// Sound: volumes as numbers and as functions, trimming, speed, loops and sequences.
import React from 'react';
import {AbsoluteFill, Audio, interpolate, Loop, OffthreadVideo, Sequence, staticFile} from 'remotion';
const tone = staticFile('tone.wav');
export const Heard: React.FC = () => <AbsoluteFill style={{backgroundColor: '#fff'}}><Audio src={tone} volume={(f) => interpolate(f, [0, 30, 60, 89], [0, 1, 1, 0.2])} /><Sequence from={20} durationInFrames={40}><Audio src={staticFile('beat.wav')} volume={0.5} startFrom={15} playbackRate={1.25} /></Sequence></AbsoluteFill>;
export const Looped: React.FC = () => <AbsoluteFill style={{backgroundColor: '#fff'}}><Loop durationInFrames={25}><Audio src={staticFile('beat.wav')} volume={(f) => interpolate(f, [0, 24], [1, 0])} /></Loop></AbsoluteFill>;
export const Talks: React.FC = () => <AbsoluteFill style={{backgroundColor: '#fff'}}><Sequence from={10}><OffthreadVideo src={staticFile('talk.mp4')} startFrom={20} volume={0.8} style={{width: 640}} /></Sequence></AbsoluteFill>;
