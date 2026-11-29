import React from 'react';
import {Composition, type CalculateMetadataFunction} from 'remotion';
import {BlogShorts} from './BlogShorts';
import {defaultProps, type BlogShortProps} from './props';
import {buildTimeline} from './timeline';

/** 음성 길이가 바뀌면 영상 길이도 같이 늘어난다. */
const calculateMetadata: CalculateMetadataFunction<BlogShortProps> = ({props}) => ({
  durationInFrames: buildTimeline({...defaultProps, ...props}).total,
});

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="BlogShorts"
      component={BlogShorts}
      durationInFrames={buildTimeline(defaultProps).total}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={defaultProps}
      calculateMetadata={calculateMetadata}
    />
  );
};
