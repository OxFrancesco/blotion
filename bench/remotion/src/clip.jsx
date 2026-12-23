// The video tag under test. The newer one takes `objectFit` as a setting of its own and ignores the CSS. `media` is the one Remotion recommends for speed, `offthread` the older one.
import React from 'react';
import {OffthreadVideo} from 'remotion';
import {Video} from '@remotion/media';
export const Clip = ({tag, ...rest}) => tag === 'offthread' ? <OffthreadVideo muted {...rest} /> : <Video muted objectFit={rest.style?.objectFit} {...rest} />;
