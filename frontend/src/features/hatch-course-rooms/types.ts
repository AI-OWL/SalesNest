/**
 * Hatch Course Rooms — typed Block union and Course/Module shapes.
 * Frontend-only; easy to swap for API types later.
 */

// ---------------------------------------------------------------------------
// Block type discriminants
// ---------------------------------------------------------------------------

export type BlockType =
  | 'reflection'
  | 'module_intro'
  | 'read'
  | 'concept'
  | 'key_takeaway'
  | 'intel'
  | 'checkpoint'
  | 'quick_answer'
  | 'good_bad'
  | 'roleplay'
  | 'flashcard'
  | 'red_flag_detector'
  | 'drag_drop_features'
  | 'icp_profile_highlight'
  | 'signal_match';

// ---------------------------------------------------------------------------
// Shared (used by intel, etc.)
// ---------------------------------------------------------------------------

export interface ProspectDossier {
  name?: string;
  role?: string;
  company?: string;
  context?: string;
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
// Block taxonomy (module_intro, concept, key_takeaway, intel, checkpoint, etc.)
// ---------------------------------------------------------------------------

export interface ModuleIntroBlockContent {
  body: string;
  whatYoullDo?: string[];
}

export interface ModuleIntroBlock {
  type: 'module_intro';
  id: string;
  title: string;
  content: ModuleIntroBlockContent;
}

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

export interface ConceptBlockContent {
  body: string;
  /** Short bullet-style points */
  concepts?: string[];
  /** Longer paragraph-style sections (rendered as separate blocks) */
  paragraphs?: string[];
}

export interface ConceptBlock {
  type: 'concept';
  id: string;
  title: string;
  content: ConceptBlockContent;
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

export interface IntelBlockContent {
  prospectDossier?: ProspectDossier;
  painSignals?: string[];
  context?: string;
}

export interface IntelBlock {
  type: 'intel';
  id: string;
  title: string;
  content: IntelBlockContent;
}

export interface CheckpointQuestion {
  scenario: string;
  options: string[];
  correctIndex: number;
  feedbackRight?: string;
  feedbackWrong?: string;
}

export interface CheckpointBlockContent {
  questions: CheckpointQuestion[];
}

export interface CheckpointBlock {
  type: 'checkpoint';
  id: string;
  title: string;
  content: CheckpointBlockContent;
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

export interface GoodBadItem {
  /** Optional shared setup line (e.g. "Your price is too high.") shown in both columns */
  prospectLine?: string;
  weakReply: string;
  consequence?: string;
  strongReply: string;
  why?: string;
}

export interface GoodBadBlockContent {
  items: GoodBadItem[];
}

export interface GoodBadBlock {
  type: 'good_bad';
  id: string;
  title: string;
  content: GoodBadBlockContent;
}

export interface RoleplayPersona {
  name: string;
  description?: string;
  difficulty?: string;
  emoji?: string;
  traits?: string[];
}

export interface RoleplayBlockContent {
  scenario: string;
  persona?: string;
  coachingHints?: string[];
  /** Optional grid of selectable personas (overrides single persona) */
  personas?: RoleplayPersona[];
  /** For dialogue-style UI: prospect name, role, trait, and first line they say */
  prospectName?: string;
  prospectRole?: string;
  prospectTrait?: string;
  prospectFirstLine?: string;
  /** Recording time limit in seconds (e.g. 30) */
  timeLimit?: number;
}

export interface RoleplayBlock {
  type: 'roleplay';
  id: string;
  title: string;
  content: RoleplayBlockContent;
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

export interface RedFlagDetectorBlockContent {
  /** e.g. "Which option sounds generic or like a red flag to a prospect?" */
  scenario: string;
  options: string[];
  /** Index of the option that is the "generic" / red flag answer */
  genericIndex: number;
  feedbackRight?: string;
  feedbackWrong?: string;
}

export interface RedFlagDetectorBlock {
  type: 'red_flag_detector';
  id: string;
  title: string;
  content: RedFlagDetectorBlockContent;
}

export interface DragDropFeaturesBlockContent {
  instruction: string;
  /** Features to drag and reorder (most important at top) or to sort into categories */
  features: string[];
  /** Optional: max items to select if using "pick top N" - not used when reordering */
  maxSelections?: number;
  /** If both set, render "Interactive Sort" with two drop zones instead of reorder */
  categoryA?: string;
  categoryB?: string;
}

export interface DragDropFeaturesBlock {
  type: 'drag_drop_features';
  id: string;
  title: string;
  content: DragDropFeaturesBlockContent;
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
  | ReflectionBlock
  | ModuleIntroBlock
  | ReadBlock
  | ConceptBlock
  | KeyTakeawayBlock
  | IntelBlock
  | CheckpointBlock
  | QuickAnswerBlock
  | GoodBadBlock
  | RoleplayBlock
  | FlashcardBlock
  | RedFlagDetectorBlock
  | DragDropFeaturesBlock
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

export function isReflectionBlock(b: Block): b is ReflectionBlock {
  return b.type === 'reflection';
}
export function isModuleIntroBlock(b: Block): b is ModuleIntroBlock {
  return b.type === 'module_intro';
}
export function isReadBlock(b: Block): b is ReadBlock {
  return b.type === 'read';
}
export function isConceptBlock(b: Block): b is ConceptBlock {
  return b.type === 'concept';
}
export function isKeyTakeawayBlock(b: Block): b is KeyTakeawayBlock {
  return b.type === 'key_takeaway';
}
export function isIntelBlock(b: Block): b is IntelBlock {
  return b.type === 'intel';
}
export function isCheckpointBlock(b: Block): b is CheckpointBlock {
  return b.type === 'checkpoint';
}
export function isQuickAnswerBlock(b: Block): b is QuickAnswerBlock {
  return b.type === 'quick_answer';
}
export function isGoodBadBlock(b: Block): b is GoodBadBlock {
  return b.type === 'good_bad';
}
export function isRoleplayBlock(b: Block): b is RoleplayBlock {
  return b.type === 'roleplay';
}
export function isFlashcardBlock(b: Block): b is FlashcardBlock {
  return b.type === 'flashcard';
}
export function isRedFlagDetectorBlock(b: Block): b is RedFlagDetectorBlock {
  return b.type === 'red_flag_detector';
}
export function isDragDropFeaturesBlock(b: Block): b is DragDropFeaturesBlock {
  return b.type === 'drag_drop_features';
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
    isModuleIntroBlock(b) ||
    isReadBlock(b) ||
    isConceptBlock(b) ||
    isKeyTakeawayBlock(b) ||
    isIntelBlock(b) ||
    isCheckpointBlock(b) ||
    isQuickAnswerBlock(b) ||
    isGoodBadBlock(b) ||
    isRoleplayBlock(b) ||
    isFlashcardBlock(b) ||
    isRedFlagDetectorBlock(b) ||
    isDragDropFeaturesBlock(b) ||
    isIcpProfileHighlightBlock(b) ||
    isSignalMatchBlock(b) ||
    isPhrasePickerBlock(b)
  );
}

export function getBlockId(block: Block): string {
  return block.id;
}