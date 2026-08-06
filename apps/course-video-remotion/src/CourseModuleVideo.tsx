import React from 'react';
import { AbsoluteFill, Audio, Sequence, staticFile } from 'remotion';
import { SceneView } from './scenes/SceneView';
import {
  FPS,
  sceneDurationFrames,
  type VideoScriptProps,
  type VideoScene,
} from './types';

function sceneAudioSrc(scene: VideoScene): string | null {
  if (!scene.audio_path) return null;
  // Remotion staticFile expects files under public/. Pipeline can copy WAVs there,
  // or pass absolute file:// via Audio src when rendering headless with --props.
  if (scene.audio_path.startsWith('/') || scene.audio_path.includes(':')) {
    return scene.audio_path;
  }
  try {
    return staticFile(scene.audio_path);
  } catch {
    return scene.audio_path;
  }
}

export const CourseModuleVideo: React.FC<VideoScriptProps> = (props) => {
  const accent = props.brand_accent || '#2563EB';
  let from = 0;
  return (
    <AbsoluteFill>
      {props.scenes.map((scene) => {
        const dur = sceneDurationFrames(scene);
        const start = from;
        from += dur;
        const audioSrc = sceneAudioSrc(scene);
        return (
          <Sequence key={scene.id} from={start} durationInFrames={dur}>
            <SceneView visuals={scene.visuals} accent={accent} words={scene.words} />
            {audioSrc ? <Audio src={audioSrc} /> : null}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};

export const defaultProps: VideoScriptProps = {
  version: '1',
  module_id: 'demo',
  module_title: 'Demo Module',
  brand_accent: '#2563EB',
  scenes: [
    {
      id: 'scene_01',
      type: 'title',
      narration: 'Welcome to the demo.',
      duration_hint_seconds: 5,
      visuals: { kind: 'title', headline: 'Demo Module', subhead: 'Structured scenes', badge: 'SalesNest' },
    },
    {
      id: 'scene_02',
      type: 'bullets',
      narration: 'JSON drives every frame.',
      duration_hint_seconds: 6,
      visuals: {
        kind: 'bullets',
        headline: 'Why this works',
        bullets: ['LLM emits structure', 'Code paints pixels', 'Byte-for-byte reproducible'],
      },
    },
    {
      id: 'scene_03',
      type: 'recap',
      narration: 'Ship the pipeline.',
      duration_hint_seconds: 5,
      visuals: {
        kind: 'recap',
        headline: 'Next',
        takeaways: ['Wire Kokoro', 'Add WhisperX', 'Render on workers'],
      },
    },
  ],
};

// silence unused FPS lint in some tooling
void FPS;
