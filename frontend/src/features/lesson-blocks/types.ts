/**
 * Lesson Block Library , data contract for AI-generated lesson content.
 *
 * Supports: read (content), quiz (single question), call_practice (interactive call).
 */

// ---------------------------------------------------------------------------
// Block type discriminants
// ---------------------------------------------------------------------------

export type LessonBlockType = 'read' | 'quiz' | 'call_practice' | 'reflection';

export type SectionKey = 'learn' | 'coach' | 'quick_check' | 'practice_time' | 'reflect';

// ---------------------------------------------------------------------------
// ReadBlock , title + body (markdown) + optional key takeaways
// ---------------------------------------------------------------------------

export interface ReadBlock {
  type: 'read';
  id?: string;
  title?: string;
  /** Optional short coach note shown above the content (e.g. "Here's why this matters.") */
  coachNote?: string;
  body: string;
  key_takeaways?: string[];
}

// ---------------------------------------------------------------------------
// QuizBlock , single question, choices, correct answer, explanation
// ---------------------------------------------------------------------------

export interface QuizBlock {
  type: 'quiz';
  id?: string;
  /** Optional short coach note (e.g. "Quick check , what would you do?") */
  coachNote?: string;
  question: string;
  choices: string[];
  correct_answer: string;
  explanation?: string;
}

// ---------------------------------------------------------------------------
// CallPracticeBlock , scenario/persona/objective + CTA to start call
// ---------------------------------------------------------------------------

export interface CallPracticeBlock {
  type: 'call_practice';
  id?: string;
  /** Optional short coach note (e.g. "Time to put it into practice.") */
  coachNote?: string;
  scenario: string;
  persona?: string;
  objective: string;
  difficulty?: 'easy' | 'medium' | 'hard';
  title?: string;
}

// ---------------------------------------------------------------------------
// ReflectionBlock , prompt + text response (local state)
// ---------------------------------------------------------------------------

export interface ReflectionBlock {
  type: 'reflection';
  id?: string;
  /** Optional short coach note (e.g. "Take a moment to reflect.") */
  coachNote?: string;
  prompt: string;
  placeholder?: string;
  title?: string;
}

// ---------------------------------------------------------------------------
// Union and Lesson
// ---------------------------------------------------------------------------

export type LessonBlock = ReadBlock | QuizBlock | CallPracticeBlock | ReflectionBlock;

export interface Lesson {
  title?: string;
  blocks: LessonBlock[];
}

// ---------------------------------------------------------------------------
// Type guards
// ---------------------------------------------------------------------------

export function isReadBlock(b: LessonBlock): b is ReadBlock {
  return b.type === 'read';
}
export function isQuizBlock(b: LessonBlock): b is QuizBlock {
  return b.type === 'quiz';
}
export function isCallPracticeBlock(b: LessonBlock): b is CallPracticeBlock {
  return b.type === 'call_practice';
}
export function isReflectionBlock(b: LessonBlock): b is ReflectionBlock {
  return b.type === 'reflection';
}

/** Returns a stable id for a block (for keys and callbacks). */
export function getBlockId(block: LessonBlock, index: number): string {
  if ('id' in block && typeof block.id === 'string' && block.id) {
    return block.id;
  }
  return `block-${index}`;
}
