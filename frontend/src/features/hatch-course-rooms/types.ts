/**
 * Hatch Course Rooms — typed Block union and Course/Module shapes.
 * Frontend-only; easy to swap for API types later.
 */

// ---------------------------------------------------------------------------
// Block type discriminants
// ---------------------------------------------------------------------------

export type BlockType = 'intro' | 'read' | 'game_plan' | 'quiz' | 'interactive_call' | 'reflection' | 'debrief';

// ---------------------------------------------------------------------------
// IntroBlock (Introduction — welcome for new hires before Intel)
// ---------------------------------------------------------------------------

export interface IntroBlockContent {
  /** Welcome / intro copy */
  body: string;
  /** Short title override (optional; module title often used) */
  title?: string;
  /** "In this mission you'll" bullets */
  whatYoullDo?: string[];
}

export interface IntroBlock {
  type: 'intro';
  id: string;
  title: string;
  content: IntroBlockContent;
}

// ---------------------------------------------------------------------------
// ReadBlock (Intel — prospect dossier, pain signals)
// ---------------------------------------------------------------------------

export interface ProspectDossier {
  name?: string;
  role?: string;
  company?: string;
  context?: string;
}

export interface ReadBlockContent {
  body: string;
  concepts?: string[];
  examples?: string[];
  keyTakeaway?: string;
  /** Intel: prospect dossier for the scenario */
  prospectDossier?: ProspectDossier;
  /** Intel: pain signals to watch for */
  painSignals?: string[];
}

export interface ReadBlock {
  type: 'read';
  id: string;
  title: string;
  content: ReadBlockContent;
}

// ---------------------------------------------------------------------------
// GamePlanBlock (Coach — good vs bad reply comparisons with reveal)
// ---------------------------------------------------------------------------

export interface GoodBadComparison {
  badReply: string;
  goodReply: string;
  why?: string;
}

export interface GamePlanBlockContent {
  comparisons: GoodBadComparison[];
}

export interface GamePlanBlock {
  type: 'game_plan';
  id: string;
  title: string;
  content: GamePlanBlockContent;
}

// ---------------------------------------------------------------------------
// QuizBlock — scenario-based, single or multiple questions (A/B/C/D)
// ---------------------------------------------------------------------------

export interface QuizQuestion {
  scenario: string;
  options: string[];
  correctIndex: number;
  feedbackRight?: string;
  feedbackWrong?: string;
}

export interface QuizBlockContent {
  /** Single question (legacy) */
  scenario?: string;
  options?: string[];
  correctIndex?: number;
  feedbackRight?: string;
  feedbackWrong?: string;
  /** Multiple scenario-based questions (Checkpoint) */
  questions?: QuizQuestion[];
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
  /** Coaching hints during conversational practice */
  coachingHints?: string[];
}

export interface InteractiveCallBlock {
  type: 'interactive_call';
  id: string;
  title: string;
  content: InteractiveCallBlockContent;
}

// ---------------------------------------------------------------------------
// ReflectionBlock (simple reflect)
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
// DebriefBlock (What Happened — consequence email, skill scores, commitment)
// ---------------------------------------------------------------------------

export interface DebriefBlockContent {
  /** Consequence email: what the prospect took away / what happened */
  consequenceEmail: string;
  /** Skill scores from the call (e.g. { listening: 85, discovery: 72 }) */
  skillScores?: Record<string, number>;
  /** Prompt for real-world commitment */
  commitmentPrompt: string;
  commitmentPlaceholder?: string;
}

export interface DebriefBlock {
  type: 'debrief';
  id: string;
  title: string;
  content: DebriefBlockContent;
}

// ---------------------------------------------------------------------------
// Block union
// ---------------------------------------------------------------------------

export type Block =
  | IntroBlock
  | ReadBlock
  | GamePlanBlock
  | QuizBlock
  | InteractiveCallBlock
  | ReflectionBlock
  | DebriefBlock;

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

export function isIntroBlock(b: Block): b is IntroBlock {
  return b.type === 'intro';
}
export function isReadBlock(b: Block): b is ReadBlock {
  return b.type === 'read';
}
export function isGamePlanBlock(b: Block): b is GamePlanBlock {
  return b.type === 'game_plan';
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
export function isDebriefBlock(b: Block): b is DebriefBlock {
  return b.type === 'debrief';
}

export function getBlockId(block: Block): string {
  return block.id;
}
