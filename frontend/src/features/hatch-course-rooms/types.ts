/**
 * Hatch Course Rooms — typed Block union and Course/Module shapes.
 * Frontend-only; easy to swap for API types later.
 */

// ---------------------------------------------------------------------------
// Block type discriminants
// ---------------------------------------------------------------------------

export type BlockType =
  | 'debrief'
  | 'intro'
  | 'read'
  | 'key_takeaway'
  | 'quiz'
  | 'quick_answer'
  | 'game_plan'
  | 'interactive_call'
  | 'flashcard'
  | 'icp_profile_highlight'
  | 'signal_match'
  | 'phrase_picker';

// ---------------------------------------------------------------------------
// DebriefBlock (reflect-style: question + input with example)
// ---------------------------------------------------------------------------

export interface DebriefBlockContent {
  /** Reflection-style (and legacy): question text */
  prompt?: string;
  /** Reflection-style: example text in placeholder */
  placeholder?: string;
  /** Debrief-style: commitment question (shown as main question if present) */
  commitmentPrompt?: string;
  /** Debrief-style: example commitment (shown as placeholder if present) */
  commitmentPlaceholder?: string;
  consequenceEmail?: string;
  skillScores?: Record<string, number>;
}

export interface DebriefBlock {
  type: 'debrief';
  id: string;
  title: string;
  content: DebriefBlockContent;
}

// ---------------------------------------------------------------------------
// Block taxonomy (intro, concept, key_takeaway, quiz, game_plan, etc.)
// ---------------------------------------------------------------------------

export interface IntroBlockContent {
  body: string;
  whatYoullDo?: string[];
}

export interface IntroBlock {
  type: 'intro';
  id: string;
  title: string;
  content: IntroBlockContent;
}

export interface ReadBlockContent {
  body: string;
  /** Short bullet-style points */
  concepts?: string[];
  /** Longer paragraph-style sections (rendered as separate blocks) */
  paragraphs?: string[];
  examples?: string[];
  keyTakeaway?: string;
}

export interface ReadBlock {
  type: 'read';
  id: string;
  title: string;
  content: ReadBlockContent;
}

export interface KeyTakeawayBlockContent {
  headline: string;
  body: string;
  /** Optional list of key points; when present, first is shown with icon, rest as bullets */
  points?: string[];
}

export interface KeyTakeawayBlock {
  type: 'key_takeaway';
  id: string;
  title: string;
  content: KeyTakeawayBlockContent;
}

export interface QuizQuestion {
  scenario: string;
  options: string[];
  correctIndex: number;
  feedbackRight?: string;
  feedbackWrong?: string;
}

export interface QuizBlockContent {
  questions: QuizQuestion[];
}

export interface QuizBlock {
  type: 'quiz';
  id: string;
  title: string;
  content: QuizBlockContent;
}

export interface QuickAnswerBlockContent {
  scenario: string;
  criteria?: string[];
  exampleGood?: string;
  placeholder?: string;
  instruction?: string;
  /** Countdown timer in seconds (e.g. 15 for 00:15) */
  timeLimitSeconds?: number;
}

export interface QuickAnswerBlock {
  type: 'quick_answer';
  id: string;
  title: string;
  content: QuickAnswerBlockContent;
}

export interface GamePlanItem {
  /** Optional shared setup line (e.g. "Your price is too high.") shown in both columns */
  prospectLine?: string;
  weakReply: string;
  consequence?: string;
  strongReply: string;
  why?: string;
}

export interface GamePlanBlockContent {
  items: GamePlanItem[];
}

export interface GamePlanBlock {
  type: 'game_plan';
  id: string;
  title: string;
  content: GamePlanBlockContent;
}

export interface InteractiveCallPersona {
  name: string;
  description?: string;
  difficulty?: string;
  emoji?: string;
  traits?: string[];
}

export interface InteractiveCallBlockContent {
  scenario: string;
  persona?: string;
  coachingHints?: string[];
  /** Optional grid of selectable personas (overrides single persona) */
  personas?: InteractiveCallPersona[];
  /** For dialogue-style UI: prospect name, role, trait, and first line they say */
  prospectName?: string;
  prospectRole?: string;
  prospectTrait?: string;
  prospectFirstLine?: string;
  /** Recording time limit in seconds (e.g. 30) */
  timeLimit?: number;
}

export interface InteractiveCallBlock {
  type: 'interactive_call';
  id: string;
  title: string;
  content: InteractiveCallBlockContent;
}

export interface FlashcardItem {
  front: string;
  back: string;
}

export interface FlashcardBlockContent {
  cards: FlashcardItem[];
  /** Optional tip, e.g. "Practice saying the response out loud." */
  tip?: string;
}

export interface FlashcardBlock {
  type: 'flashcard';
  id: string;
  title: string;
  content: FlashcardBlockContent;
}

// ---------------------------------------------------------------------------
// IcpProfileHighlightBlock (ICP — identify key points from a prospect profile)
// ---------------------------------------------------------------------------

export interface IcpProfileHighlightBlockProfile {
  name?: string;
  role?: string;
  company?: string;
  /** Short quote or context line */
  quote?: string;
  /** Bullet points (e.g. from research or call notes) */
  bullets?: string[];
}

export interface IcpProfileHighlightBlockContent {
  instruction: string;
  profile: IcpProfileHighlightBlockProfile;
  /** Options user can select as "key points I see" (multi-select) */
  keyPointOptions: string[];
  /** Optional: expert take — key points we'd flag (shown after Continue) */
  suggestedKeys?: string[];
}

export interface IcpProfileHighlightBlock {
  type: 'icp_profile_highlight';
  id: string;
  title: string;
  content: IcpProfileHighlightBlockContent;
}

// ---------------------------------------------------------------------------
// SignalMatchBlock (ICP — pattern recognition: signal → meaning)
// ---------------------------------------------------------------------------

export interface SignalMatchPair {
  signal: string;
  meaning: string;
}

export interface SignalMatchBlockContent {
  instruction: string;
  /** Pairs to match; user selects meaning for each signal */
  pairs: SignalMatchPair[];
}

export interface SignalMatchBlock {
  type: 'signal_match';
  id: string;
  title: string;
  content: SignalMatchBlockContent;
}

// ---------------------------------------------------------------------------
// PhrasePickerBlock (multi-select: which phrases would you say?)
// ---------------------------------------------------------------------------

export interface PhrasePickerBlockContent {
  /** e.g. "Prospect says: 'This is more than we planned to spend.'" */
  scenario: string;
  /** e.g. "Which of these would you say? Select all that apply." */
  instruction?: string;
  /** Phrase options (user can select multiple) */
  phrases: string[];
  /** Indices of phrases that are good/acceptable to say */
  correctIndices: number[];
  feedbackRight?: string;
  feedbackWrong?: string;
}

export interface PhrasePickerBlock {
  type: 'phrase_picker';
  id: string;
  title: string;
  content: PhrasePickerBlockContent;
}

// ---------------------------------------------------------------------------
// Block union
// ---------------------------------------------------------------------------

export type Block =
  | DebriefBlock
  | IntroBlock
  | ReadBlock
  | KeyTakeawayBlock
  | QuizBlock
  | QuickAnswerBlock
  | GamePlanBlock
  | InteractiveCallBlock
  | FlashcardBlock
  | IcpProfileHighlightBlock
  | SignalMatchBlock
  | PhrasePickerBlock;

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

export function isDebriefBlock(b: Block): b is DebriefBlock {
  return b.type === 'debrief';
}
export function isIntroBlock(b: Block): b is IntroBlock {
  return b.type === 'intro';
}
export function isReadBlock(b: Block): b is ReadBlock {
  return b.type === 'read';
}
export function isKeyTakeawayBlock(b: Block): b is KeyTakeawayBlock {
  return b.type === 'key_takeaway';
}
export function isQuizBlock(b: Block): b is QuizBlock {
  return b.type === 'quiz';
}
export function isQuickAnswerBlock(b: Block): b is QuickAnswerBlock {
  return b.type === 'quick_answer';
}
export function isGamePlanBlock(b: Block): b is GamePlanBlock {
  return b.type === 'game_plan';
}
export function isInteractiveCallBlock(b: Block): b is InteractiveCallBlock {
  return b.type === 'interactive_call';
}
export function isFlashcardBlock(b: Block): b is FlashcardBlock {
  return b.type === 'flashcard';
}
export function isIcpProfileHighlightBlock(b: Block): b is IcpProfileHighlightBlock {
  return b.type === 'icp_profile_highlight';
}
export function isSignalMatchBlock(b: Block): b is SignalMatchBlock {
  return b.type === 'signal_match';
}
export function isPhrasePickerBlock(b: Block): b is PhrasePickerBlock {
  return b.type === 'phrase_picker';
}

/** True if block is from the new block taxonomy (Sales Fundamentals). */
export function isNewBlockType(b: Block): boolean {
  return (
    isDebriefBlock(b) ||
    isIntroBlock(b) ||
    isReadBlock(b) ||
    isKeyTakeawayBlock(b) ||
    isQuizBlock(b) ||
    isQuickAnswerBlock(b) ||
    isGamePlanBlock(b) ||
    isInteractiveCallBlock(b) ||
    isFlashcardBlock(b) ||
    isIcpProfileHighlightBlock(b) ||
    isSignalMatchBlock(b) ||
    isPhrasePickerBlock(b)
  );
}

export function getBlockId(block: Block): string {
  return block.id;
}