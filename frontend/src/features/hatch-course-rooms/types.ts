/**
 * Hatch Course Rooms — typed Block union and Course/Module shapes.
 * Frontend-only; easy to swap for API types later.
 */

// ---------------------------------------------------------------------------
// Block type discriminants
// ---------------------------------------------------------------------------

export type BlockType = 'read' | 'quiz' | 'interactive_call' | 'reflection';

// ---------------------------------------------------------------------------
// ReadBlock
// ---------------------------------------------------------------------------

export interface ReadBlockContent {
  body: string;
  concepts?: string[];
  examples?: string[];
  keyTakeaway?: string;
}

export interface ReadBlock {
  type: 'read';
  id: string;
  title: string;
  content: ReadBlockContent;
}

// ---------------------------------------------------------------------------
// QuizBlock — "choose the best reply" style
// ---------------------------------------------------------------------------

export interface QuizBlockContent {
  scenario: string;
  options: string[];
  correctIndex: number;
  feedbackRight?: string;
  feedbackWrong?: string;
}

export interface QuizBlock {
  type: 'quiz';
  id: string;
  title: string;
  content: QuizBlockContent;
}

// ---------------------------------------------------------------------------
// InteractiveCallBlock
// ---------------------------------------------------------------------------

export type CallPhase = 'discovery' | 'pitch' | 'objection' | 'close';
export type EmotionPill = 'skeptical' | 'curious' | 'rushed' | 'neutral';

export interface InteractiveCallBlockContent {
  scenario?: string;
  persona?: string;
  emotion?: EmotionPill;
  phases?: CallPhase[];
}

export interface InteractiveCallBlock {
  type: 'interactive_call';
  id: string;
  title: string;
  content: InteractiveCallBlockContent;
}

// ---------------------------------------------------------------------------
// ReflectionBlock
// ---------------------------------------------------------------------------

export interface ReflectionBlockContent {
  prompt: string;
  placeholder?: string;
}

export interface ReflectionBlock {
  type: 'reflection';
  id: string;
  title: string;
  content: ReflectionBlockContent;
}

// ---------------------------------------------------------------------------
// Block union
// ---------------------------------------------------------------------------

export type Block =
  | ReadBlock
  | QuizBlock
  | InteractiveCallBlock
  | ReflectionBlock;

// ---------------------------------------------------------------------------
// Module
// ---------------------------------------------------------------------------

export type ModuleDifficulty = 'easy' | 'medium' | 'hard';

export interface Module {
  id: string;
  title: string;
  description: string;
  difficulty: ModuleDifficulty;
  estMinutes: number;
  blocks: Block[];
}

// ---------------------------------------------------------------------------
// Course
// ---------------------------------------------------------------------------

export interface Course {
  id: string;
  title: string;
  description: string;
  modules: Module[];
}

// ---------------------------------------------------------------------------
// Type guards
// ---------------------------------------------------------------------------

export function isReadBlock(b: Block): b is ReadBlock {
  return b.type === 'read';
}
export function isQuizBlock(b: Block): b is QuizBlock {
  return b.type === 'quiz';
}
export function isInteractiveCallBlock(b: Block): b is InteractiveCallBlock {
  return b.type === 'interactive_call';
}
export function isReflectionBlock(b: Block): b is ReflectionBlock {
  return b.type === 'reflection';
}

export function getBlockId(block: Block): string {
  return block.id;
}
