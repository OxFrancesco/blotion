// One small composition for each thing a React project may lean on. ../../stills.mjs draws them with Remotion and with Blotion and scores them.
import './style.css';
import React from 'react';
import {Composition} from 'remotion';
import * as Plain from './plain';
import * as Libs from './libs';
import * as Draw from './draw';
import * as Kit from './kit';
import * as Sound from './sound';
import * as Boxes from './boxes';
import * as More from './more';

const all = {...Plain, ...Libs, ...Draw, ...Kit, ...Sound, ...Boxes, ...More} as unknown as Record<string, React.FC>;
export const Root = () => <>{Object.entries(all).filter(([n]) => /^[A-Z]/.test(n)).map(([id, C]) => <Composition key={id} id={id} component={C} width={1280} height={720} fps={30} durationInFrames={90} />)}</>;
