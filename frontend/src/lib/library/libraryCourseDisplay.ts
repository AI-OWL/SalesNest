/** Shared copy and formatting for library course surfaces. */

import { PRODUCT_NAME } from '@/lib/branding/productCopy'
import { humanizeDisplayText } from '@/lib/copy/humanize'

export const LIBRARY_COURSE_EDITOR_LABEL = 'Edit with Hatch AI'

export const LIBRARY_COURSE_EDITOR_TITLE =
  'Use AI to reorder, rename, add, or restructure your course modules.'

export const LIBRARY_COURSE_EDITOR_OPEN_TITLE =
  'Open this course in Hatch AI to add, edit, and arrange lessons.'

export const LIBRARY_LESSON_EDITOR_OPEN_TITLE =
  'Open this lesson in Hatch AI to edit its content and blocks.'

export function libraryCourseEditorAriaLabel(): string {
<<<<<<< HEAD
  return `${LIBRARY_COURSE_EDITOR_LABEL} , ${LIBRARY_COURSE_EDITOR_TITLE}`
}

export function libraryCourseEditorOpenAriaLabel(): string {
  return `${LIBRARY_COURSE_EDITOR_LABEL} , add, edit, and arrange this course's lessons`
}

export function libraryLessonEditorOpenAriaLabel(): string {
  return `${LIBRARY_COURSE_EDITOR_LABEL} , edit this lesson's content and blocks`
=======
  return `${LIBRARY_COURSE_EDITOR_LABEL}. ${LIBRARY_COURSE_EDITOR_TITLE}`
}

export function libraryCourseEditorOpenAriaLabel(): string {
  return `${LIBRARY_COURSE_EDITOR_LABEL}. Add, edit, and arrange this course's lessons`
}

export function libraryLessonEditorOpenAriaLabel(): string {
  return `${LIBRARY_COURSE_EDITOR_LABEL}. Edit this lesson's content and blocks`
>>>>>>> 25f913dc10f71e06cd6fa20a6b805fe9fa0ca3c2
}

const SMALL_WORDS = new Set(['a', 'an', 'the', 'and', 'or', 'for', 'of', 'in', 'on', 'to', 'vs'])

/** Known product/brand tokens when normalizing slug-style course titles. */
const DISPLAY_WORD_OVERRIDES: Record<string, string> = {
  salesnest: PRODUCT_NAME,
}

function normalizeCourseTitleSeparators(raw: string): string {
  return humanizeDisplayText(raw.replace(/[_-]+/g, ' '))
}

function titleCaseWord(word: string, index: number): string {
  const core = word.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '')
  const lower = core.toLowerCase()
  const override = DISPLAY_WORD_OVERRIDES[lower]
  if (override) return override
  if (index > 0 && SMALL_WORDS.has(lower)) return lower
  return word.replace(core, (m) => m.charAt(0).toUpperCase() + m.slice(1).toLowerCase())
}

/**
<<<<<<< HEAD
 * Normalize course titles for display , fixes ALL CAPS / all lower from imports and AI,
 * and turns underscore/hyphen slugs (e.g. `Salesnest_new_hire`) into readable titles.
=======
 * Normalize course titles for display: fixes ALL CAPS / all lower from imports and AI,
 * turns underscore/hyphen slugs into readable titles, and strips decorative dashes.
>>>>>>> 25f913dc10f71e06cd6fa20a6b805fe9fa0ca3c2
 * Leaves already-mixed-case titles unchanged unless they use `_` / `-` word separators.
 */
export function formatLibraryCourseTitle(raw: string | null | undefined): string {
  const t = (raw ?? '').trim()
  if (!t) return 'Untitled course'

  const normalized = normalizeCourseTitleSeparators(t)
  const letters = normalized.replace(/[^A-Za-z]/g, '')
  if (!letters) return normalized

  const isAllUpper = letters === letters.toUpperCase()
  const isAllLower = letters === letters.toLowerCase()
  const hadSlugSeparators = /[_-]/.test(t)
  if (!isAllUpper && !isAllLower && !hadSlugSeparators) return normalized

  return normalized
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map(titleCaseWord)
    .join(' ')
}
