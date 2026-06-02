/** New-hire course wizard defaults — aligned with backend `NEW_HIRE_MODULE_SPECS`. */

export const STANDARD_NEW_HIRE_MODULE_COUNT = 13

/** Shorter custom ramp when admins choose a condensed path. */
export const NEW_HIRE_SHORTENED_MODULE_COUNT = 8

/** Upper bound when extending beyond the standard program (custom library job). */
export const NEW_HIRE_EXTENDED_MODULE_COUNT = 16

export const NEW_HIRE_STANDARD_LESSONS_PER_MODULE = 3
export const NEW_HIRE_STANDARD_MINUTES_PER_LESSON = 10

/** Default scope for experienced hire / existing employee custom courses. */
export const CUSTOM_COURSE_DEFAULT_MODULE_COUNT = 5
export const CUSTOM_COURSE_MAX_MODULE_COUNT = 8

export type NewHireScopeMode = 'standard' | 'custom'

export function isBrandNewHireAudience(audienceType: string, audienceCustom: string): boolean {
  return audienceType === 'new_hire' && !audienceCustom.trim()
}

export function standardNewHireScopeLabel(): string {
  return `Standard Sales Ramp · ${STANDARD_NEW_HIRE_MODULE_COUNT} modules (from Company DNA)`
}

export function customScopeLabel(
  numModules: number,
  lessonsPerModule: number,
  durationPerLesson: number,
): string {
  return `${numModules} modules · ${lessonsPerModule} lessons each · ${durationPerLesson} min/lesson`
}
