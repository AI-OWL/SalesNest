/**
 * Sandbox-only checkpoint resolution — never used by production TutorReadShell.
 */

import type { SectionCheckpoint } from '@/features/hatch-course-rooms/screenFlow/tutorShell/objectionCheckpoints';
import { resolveSectionCheckpoint } from '@/features/hatch-course-rooms/screenFlow/tutorShell/objectionCheckpoints';
import type { TutorReadSection } from '@/features/hatch-course-rooms/screenFlow/tutorShell/tutorReadSections';

export type FillInTheBlankConfig = {
  kind: 'fill-in-the-blank';
  sentence: string;
  options: string[];
  correct: string;
};

export type TrafficLightConfig = {
  kind: 'traffic-light';
  prompt?: string;
  greenLabel: string;
  yellowLabel: string;
  redLabel: string;
  items: { id: string; text: string; zone: 'green' | 'yellow' | 'red' }[];
};

export type PredictThenRevealConfig = {
  kind: 'predict-then-reveal';
  question: string;
  options: [string, string];
  correctIndex: 0 | 1;
  reveal: string;
};

export type RotaryDialConfig = {
  kind: 'rotary-dial';
  leftLabel: string;
  rightLabel: string;
  variants: string[];
  correctMin: number;
  correctMax: number;
};

export type ConnectPairsConfig = {
  kind: 'connect-pairs';
  prompt?: string;
  pairs: { id: string; left: string; right: string }[];
};

export type BuildTheResponseConfig = {
  kind: 'build-the-response';
  prompt?: string;
  /** Chips in correct order; UI shuffles for display. */
  chips: string[];
};

export type SpotTheFlawConfig = {
  kind: 'spot-the-flaw';
  prompt?: string;
  lines: string[];
  flawIndex: number;
  explanation: string;
};

export type CircleTheCategoryConfig = {
  kind: 'circle-the-category';
  buyerLine: string;
  categories: string[];
  correct: string;
};

export type RankByPriorityConfig = {
  kind: 'rank-by-priority';
  prompt?: string;
  /** Items in correct top→bottom order. */
  items: { id: string; text: string }[];
};

export type SandboxCheckpointConfig =
  | FillInTheBlankConfig
  | TrafficLightConfig
  | PredictThenRevealConfig
  | RotaryDialConfig
  | ConnectPairsConfig
  | BuildTheResponseConfig
  | SpotTheFlawConfig
  | CircleTheCategoryConfig
  | RankByPriorityConfig;

export type SandboxSectionCheckpoint =
  | SectionCheckpoint
  | SandboxCheckpointConfig;

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function extractSandboxCheckpoint(
  rawContent: Record<string, unknown>,
  sectionIndex: number,
): SandboxCheckpointConfig | null {
  const root = asRecord(rawContent.sandboxCheckpoint);
  if (typeof root.kind === 'string') {
    return root as unknown as SandboxCheckpointConfig;
  }

  const sections = Array.isArray(rawContent.sections) ? rawContent.sections : [];
  const sec = asRecord(sections[sectionIndex]);
  const local = asRecord(sec.sandboxCheckpoint);
  if (typeof local.kind === 'string') {
    return local as unknown as SandboxCheckpointConfig;
  }
  return null;
}

export function resolveSandboxSectionCheckpoint(
  blockType: string,
  sectionIndex: number,
  section: TutorReadSection,
  allSections: TutorReadSection[],
  rawContent: Record<string, unknown>,
): SandboxSectionCheckpoint | null {
  const authored = extractSandboxCheckpoint(rawContent, sectionIndex);
  if (authored) return authored;

  return resolveSectionCheckpoint(blockType, sectionIndex, section, allSections);
}
