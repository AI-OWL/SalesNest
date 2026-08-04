/**
 * Tutor-read shell gate for Hatch learner reads.
 *
 * Coach TTS / spokenBeats activate when the block payload has beats.
 * The shell itself (short lessons, Continue pagination, XP, say-this UI)
 * is the default for every learner course path — new-hire and custom/Sales Ramp.
 */

export const TUTOR_READ_SHELL_ORDER_INDEX = 7;

/** @deprecated Kept for older diagnostics; shell is no longer title-gated. */
export const TUTOR_READ_SHELL_COURSE_TITLE = 'salesnest_new_hire';

/** @deprecated Kept for older diagnostics; shell is no longer id-gated. */
export const TUTOR_READ_SHELL_COURSE_IDS: readonly string[] = [
  '97d1df3f-65f0-4495-b7d8-de715e89c1ab',
];

/**
 * Whether this module should use TutorReadShell for read blocks.
 * Always on for the learner path — coach player still requires spokenBeats.
 */
export function isTutorReadShellModule(_opts: {
  orderIndex?: number | null;
  courseTitle?: string | null;
  courseId?: string | null;
}): boolean {
  return true;
}
