/** Shared types — mirrors API VideoScript JSON (studio professor + glass board). */

export type SceneType =
  | 'title'
  | 'bullets'
  | 'diagram'
  | 'quote'
  | 'comparison'
  | 'key_stat'
  | 'recap'
  | 'role_play'
  | 'glimpse';

export type LessonPhase = 'hook' | 'model' | 'deep_dive' | 'application' | 'synthesis';

export type CharacterRole = 'rep' | 'buyer' | 'manager' | 'mentor' | 'peer';

export type WordTimestamp = { word: string; start: number; end: number };

export type RolePlayCharacter = {
  name: string;
  role: CharacterRole;
  line: string;
};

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
  | { kind: 'recap'; headline: string; takeaways: string[] }
  | {
      kind: 'role_play';
      setting: string;
      beat?: string;
      left: RolePlayCharacter;
      right: RolePlayCharacter;
    }
  | {
      kind: 'glimpse';
      headline: string;
      character_name: string;
      character_role: CharacterRole;
      thought: string;
      action?: string;
    };

export type VideoScene = {
  id: string;
  type: SceneType;
  narration: string;
  duration_hint_seconds: number;
  visuals: SceneVisual;
  phase?: LessonPhase | null;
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

/** HD studio lecture (4K/60 deferred). */
export const FPS = 30;
export const WIDTH = 1920;
export const HEIGHT = 1080;

export const PHASES: LessonPhase[] = [
  'hook',
  'model',
  'deep_dive',
  'application',
  'synthesis',
];

export const PHASE_LABELS: Record<LessonPhase, string> = {
  hook: 'Hook',
  model: 'Model',
  deep_dive: 'Deep dive',
  application: 'Apply',
  synthesis: 'Synthesis',
};

export function sceneDurationFrames(scene: VideoScene): number {
  const sec = scene.audio_duration_seconds || scene.duration_hint_seconds || 8;
  return Math.max(FPS * 3, Math.round(sec * FPS));
}

export function totalFrames(scenes: VideoScene[]): number {
  return scenes.reduce((sum, s) => sum + sceneDurationFrames(s), 0);
}
