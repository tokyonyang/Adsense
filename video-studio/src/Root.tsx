import React from 'react';
import {Composition} from 'remotion';
import {BlogShorts, TOTAL_DUR} from './BlogShorts';
import {defaultProps} from './props';

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="BlogShorts"
      component={BlogShorts}
      durationInFrames={TOTAL_DUR}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={defaultProps}
    />
  );
};
