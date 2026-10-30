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
  return `${LIBRARY_COURSE_EDITOR_LABEL}. ${LIBRARY_COURSE_EDITOR_TITLE}`
}

export function libraryCourseEditorOpenAriaLabel(): string {
  return `${LIBRARY_COURSE_EDITOR_LABEL}. Add, edit, and arrange this course's lessons`
}

export function libraryLessonEditorOpenAriaLabel(): string {
  return `${LIBRARY_COURSE_EDITOR_LABEL}. Edit this lesson's content and blocks`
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

/** Applies known brand-token fixes (e.g. stray lowercase "salesnest") word-by-word, regardless of overall casing. */
function applyBrandOverrides(text: string): string {
  return text
    .split(/(\s+)/)
    .map((segment) => {
      if (/^\s+$/.test(segment)) return segment
      const core = segment.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '')
      const override = DISPLAY_WORD_OVERRIDES[core.toLowerCase()]
      return override ? segment.replace(core, override) : segment
    })
    .join('')
}

/**
 * Normalize course titles for display: fixes ALL CAPS / all lower from imports and AI,
 * turns underscore/hyphen slugs into readable titles, and strips decorative dashes.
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
  if (!isAllUpper && !isAllLower && !hadSlugSeparators) {
    // Mixed-case titles are left alone word-for-word (e.g. preserves "DNA"), but every
    // word still needs to start with a capital letter, and brand tokens still normalize.
    return applyBrandOverrides(normalized)
      .split(/(\s+)/)
      .map((segment) => {
        if (/^\s+$/.test(segment)) return segment
        return segment.replace(/^[^A-Za-z0-9]*[a-z]/, (m) => m.toUpperCase())
      })
      .join('')
  }

  return normalized
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map(titleCaseWord)
    .join(' ')
}
