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
  if (scene.audio_path.startsWith('http://') || scene.audio_path.startsWith('https://')) {
    return scene.audio_path;
  }
  if (scene.audio_path.startsWith('file://')) {
    return scene.audio_path;
  }
  if (scene.audio_path.startsWith('/')) {
    return null;
  }
  try {
    return staticFile(scene.audio_path);
  } catch {
    return scene.audio_path;
  }
}

export const CourseModuleVideo: React.FC<VideoScriptProps> = (props) => {
  const accent = props.brand_accent || '#22D3EE';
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
            <SceneView
              visuals={scene.visuals}
              accent={accent}
              words={scene.words}
              phase={scene.phase}
            />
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
  module_title: 'Studio Lecture Demo',
  brand_accent: '#22D3EE',
  scenes: [
    {
      id: 'scene_01',
      type: 'title',
      phase: 'hook',
      narration: 'Here is the core question this lesson answers — and why it matters on your next call.',
      duration_hint_seconds: 7,
      visuals: {
        kind: 'title',
        headline: 'Lead with their world',
        subhead: 'Three deliverables you will leave with',
        badge: 'SalesNest',
      },
    },
    {
      id: 'scene_02',
      type: 'bullets',
      phase: 'hook',
      narration: 'You will learn the mental model, a worked dialogue, and how to spot the common miss.',
      duration_hint_seconds: 8,
      visuals: {
        kind: 'bullets',
        headline: 'Learning objectives',
        bullets: [
          'Name the buyer friction in one sentence',
          'Open with diagnosis before pitch',
          'Anchor claims to a measurable outcome',
        ],
      },
    },
    {
      id: 'scene_03',
      type: 'diagram',
      phase: 'model',
      narration: 'The architecture is simple: their world, our proof, then the ask.',
      duration_hint_seconds: 9,
      visuals: {
        kind: 'diagram',
        headline: 'Call architecture',
        nodes: [
          { id: 'a', label: 'Their world' },
          { id: 'b', label: 'Proof' },
          { id: 'c', label: 'Ask' },
        ],
        edges: [],
      },
    },
    {
      id: 'scene_04',
      type: 'role_play',
      phase: 'application',
      narration: 'Listen to the strong open — notice how the rep stays in the buyer world.',
      duration_hint_seconds: 10,
      visuals: {
        kind: 'role_play',
        setting: 'Discovery',
        beat: 'Diagnose first',
        left: { name: 'Alex', role: 'rep', line: 'What changed that made ramp a priority now?' },
        right: { name: 'Jordan', role: 'buyer', line: 'New hires take months — we are bleeding time.' },
      },
    },
    {
      id: 'scene_05',
      type: 'recap',
      phase: 'synthesis',
      narration: 'Lock the takeaways, then skim the written theory if you want the notes.',
      duration_hint_seconds: 8,
      visuals: {
        kind: 'recap',
        headline: 'What you learned',
        takeaways: ['Open on their world', 'Proof before pitch', 'Reread notes next'],
      },
    },
  ],
};

void FPS;
