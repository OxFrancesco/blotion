import React from 'react';
import {Composition} from 'remotion';
import {Report} from './Report';

export const Root: React.FC = () => (
  <Composition
    id="Report"
    component={Report}
    width={1920}
    height={1080}
    fps={30}
    durationInFrames={150}
    defaultProps={{title: 'A good year', values: [12, 19, 15, 28, 34, 31, 46, 58]}}
    // As long as there is something to show.
    calculateMetadata={({props}) => ({durationInFrames: 90 + props.values.length * 8})}
  />
);
