// The video tag under test. `media` is the one Remotion recommends for speed, `offthread` the older one.
import React from 'react';
import {OffthreadVideo} from 'remotion';
import {Video} from '@remotion/media';
export const Clip = ({tag, ...rest}) => tag === 'offthread' ? <OffthreadVideo muted {...rest} /> : <Video muted {...rest} />;
