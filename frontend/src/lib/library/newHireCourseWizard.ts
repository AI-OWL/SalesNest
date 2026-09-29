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

/** Optional tweaks from the standard Sales Ramp on the Scope step. */
export type NewHireScopeAdjustmentId = 'customize' | 'shorten' | 'extend'

export type NewHireScopeAdjustmentOption = {
  id: NewHireScopeAdjustmentId
  label: string
  /** One-line outcome shown under the button label. */
  description: string
  beforeLabel: string
  afterLabel: string
  /** When set, switches to custom mode and applies this module count. */
  targetModules: number | null
}

export const NEW_HIRE_SCOPE_ADJUSTMENTS: readonly NewHireScopeAdjustmentOption[] = [
  {
    id: 'customize',
    label: 'Customize structure',
    description:
      'Unlock module, lesson, and duration controls so you can shape the course to your team.',
    beforeLabel: `${STANDARD_NEW_HIRE_MODULE_COUNT} modules (Sales Ramp)`,
    afterLabel: 'You choose (1–16 modules)',
    targetModules: null,
  },
  {
    id: 'shorten',
    label: 'Shorten course',
    description: `Condensed to ${NEW_HIRE_SHORTENED_MODULE_COUNT} modules — core Company Information, ICP, and practice for a faster ramp.`,
    beforeLabel: `${STANDARD_NEW_HIRE_MODULE_COUNT} modules`,
    afterLabel: `${NEW_HIRE_SHORTENED_MODULE_COUNT} modules`,
    targetModules: NEW_HIRE_SHORTENED_MODULE_COUNT,
  },
  {
    id: 'extend',
    label: 'Add additional modules',
    description: `Extended to ${NEW_HIRE_EXTENDED_MODULE_COUNT} modules with extra practice beyond the standard Sales Ramp.`,
    beforeLabel: `${STANDARD_NEW_HIRE_MODULE_COUNT} modules`,
    afterLabel: `${NEW_HIRE_EXTENDED_MODULE_COUNT} modules`,
    targetModules: NEW_HIRE_EXTENDED_MODULE_COUNT,
  },
]

export function isBrandNewHireAudience(audienceType: string, audienceCustom: string): boolean {
  return audienceType === 'new_hire' && !audienceCustom.trim()
}

export function standardNewHireScopeLabel(): string {
  return `Standard Sales Ramp · ${STANDARD_NEW_HIRE_MODULE_COUNT} modules (from Company Information)`
}

export function customScopeLabel(
  numModules: number,
  lessonsPerModule: number,
  durationPerLesson: number,
): string {
  return `${numModules} modules · ${lessonsPerModule} lessons each · ${durationPerLesson} min/lesson`
}
