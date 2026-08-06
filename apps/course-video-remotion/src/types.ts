/** Shared types — mirrors API VideoScript JSON. */

export type SceneType =
  | 'title'
  | 'bullets'
  | 'diagram'
  | 'quote'
  | 'comparison'
  | 'key_stat'
  | 'recap';

export type WordTimestamp = { word: string; start: number; end: number };

export type SceneVisual =
  | { kind: 'title'; headline: string; subhead?: string; badge?: string }
  | { kind: 'bullets'; headline: string; bullets: string[] }
  | {
      kind: 'diagram';
      headline: string;
      nodes: { id: string; label: string }[];
      edges: { from: string; to: string; label?: string }[];
    }
  | { kind: 'quote'; quote: string; attribution?: string }
  | {
      kind: 'comparison';
      headline: string;
      left_label: string;
      right_label: string;
      left_points: string[];
      right_points: string[];
    }
  | { kind: 'key_stat'; stat: string; label: string; context?: string }
  | { kind: 'recap'; headline: string; takeaways: string[] };

export type VideoScene = {
  id: string;
  type: SceneType;
  narration: string;
  duration_hint_seconds: number;
  visuals: SceneVisual;
  audio_path?: string | null;
  audio_duration_seconds?: number | null;
  words?: WordTimestamp[];
};

export type VideoScriptProps = {
  version: '1';
  module_id: string;
  module_title: string;
  course_title?: string | null;
  brand_accent?: string;
  scenes: VideoScene[];
};

export const FPS = 30;
export const WIDTH = 1280;
export const HEIGHT = 720;

export function sceneDurationFrames(scene: VideoScene): number {
  const sec = scene.audio_duration_seconds || scene.duration_hint_seconds || 8;
  return Math.max(FPS * 3, Math.round(sec * FPS));
}

export function totalFrames(scenes: VideoScene[]): number {
  return scenes.reduce((sum, s) => sum + sceneDurationFrames(s), 0);
}
