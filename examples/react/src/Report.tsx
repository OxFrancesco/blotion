// A small chart video written for Remotion. Nothing in it knows about Blotion:
//   ./blotion.sh react examples/react/src/index.tsx render out/report.mp4 --props '{"title": "Our year"}'
import React from 'react';
import {AbsoluteFill, Easing, interpolate, Sequence, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {TransitionSeries, linearTiming} from '@remotion/transitions';
import {slide} from '@remotion/transitions/slide';
import {evolvePath} from '@remotion/paths';
import {curveMonotoneX, line} from 'd3-shape';
import styles from './report.module.css';

const Title: React.FC<{text: string}> = ({text}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return (
    <AbsoluteFill className={styles.title} style={{flexDirection: 'row'}}>
      {text.split(' ').map((word, i) => {
        const up = spring({frame, fps, delay: i * 4, config: {damping: 14}});
        return <span key={i} style={{display: 'inline-block', opacity: up, transform: `translateY(${(1 - up) * 80}px)`}}>{word}</span>;
      })}
    </AbsoluteFill>
  );
};

const Chart: React.FC<{values: number[]}> = ({values}) => {
  const frame = useCurrentFrame();
  const top = Math.max(...values);
  const x = (i: number) => 80 + (i * 1440) / (values.length - 1);
  const y = (v: number) => 620 - (v / top) * 520;
  const path = line<number>().x((_, i) => x(i)).y(y).curve(curveMonotoneX)(values)!;
  const drawn = interpolate(frame, [15, 15 + values.length * 8], [0, 1], {easing: Easing.inOut(Easing.quad), extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return (
    <AbsoluteFill className={styles.page}>
      <div className={styles.card}>
        <svg width={1600} height={700}>
          {[0, 1, 2, 3].map((i) => <line key={i} x1={80} x2={1520} y1={100 + i * 173} y2={100 + i * 173} className={styles.rule} />)}
          <path d={path} fill="none" stroke="#3a7bdc" strokeWidth={12} strokeLinecap="round" {...evolvePath(drawn, path)} />
          {values.map((v, i) => (
            <Sequence key={i} from={15 + i * 8} layout="none">
              <Dot x={x(i)} y={y(v)} label={v.toLocaleString()} />
            </Sequence>
          ))}
        </svg>
      </div>
    </AbsoluteFill>
  );
};

const Dot: React.FC<{x: number; y: number; label: string}> = ({x, y, label}) => {
  const size = spring({frame: useCurrentFrame(), fps: 30, config: {damping: 10}});
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <circle r={16} fill="#fff" stroke="#3a7bdc" strokeWidth={8} />
      <text y={-34} textAnchor="middle" className={styles.label}>{label}</text>
    </g>
  );
};

export const Report: React.FC<{title: string; values: number[]}> = ({title, values}) => (
  <TransitionSeries>
    <TransitionSeries.Sequence durationInFrames={50}><Title text={title} /></TransitionSeries.Sequence>
    <TransitionSeries.Transition presentation={slide({direction: 'from-bottom'})} timing={linearTiming({durationInFrames: 20, easing: Easing.inOut(Easing.cubic)})} />
    <TransitionSeries.Sequence durationInFrames={60 + values.length * 8}><Chart values={values} /></TransitionSeries.Sequence>
  </TransitionSeries>
);
