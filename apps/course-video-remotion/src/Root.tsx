import React from 'react';
import { Composition } from 'remotion';
import { CourseModuleVideo, defaultProps } from './CourseModuleVideo';
import { FPS, HEIGHT, WIDTH, totalFrames, type VideoScriptProps } from './types';

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="CourseModuleVideo"
        component={CourseModuleVideo as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={totalFrames(defaultProps.scenes)}
        fps={FPS}
        width={WIDTH}
        height={HEIGHT}
        defaultProps={defaultProps as unknown as Record<string, unknown>}
        calculateMetadata={async ({ props }) => {
          const p = props as unknown as VideoScriptProps;
          const scenes = p.scenes?.length ? p.scenes : defaultProps.scenes;
          return {
            durationInFrames: totalFrames(scenes),
            props: { ...defaultProps, ...p, scenes },
          };
        }}
      />
    </>
  );
};
