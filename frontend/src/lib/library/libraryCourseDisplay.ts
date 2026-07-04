/** Shared copy and formatting for library course surfaces. */

export const LIBRARY_COURSE_EDITOR_LABEL = 'Edit with Hatch AI'

export const LIBRARY_COURSE_EDITOR_TITLE =
  'Use AI to reorder, rename, add, or restructure your course modules.'

export const LIBRARY_COURSE_EDITOR_OPEN_TITLE =
  'Open this course in Hatch AI to add, edit, and arrange lessons.'

export const LIBRARY_LESSON_EDITOR_OPEN_TITLE =
  'Open this lesson in Hatch AI to edit its content and blocks.'

export function libraryCourseEditorAriaLabel(): string {
  return `${LIBRARY_COURSE_EDITOR_LABEL} — ${LIBRARY_COURSE_EDITOR_TITLE}`
}

export function libraryCourseEditorOpenAriaLabel(): string {
  return `${LIBRARY_COURSE_EDITOR_LABEL} — add, edit, and arrange this course's lessons`
}

export function libraryLessonEditorOpenAriaLabel(): string {
  return `${LIBRARY_COURSE_EDITOR_LABEL} — edit this lesson's content and blocks`
}

const SMALL_WORDS = new Set(['a', 'an', 'the', 'and', 'or', 'for', 'of', 'in', 'on', 'to', 'vs'])

/**
 * Normalize course titles for display — fixes ALL CAPS / all lower from imports and AI.
 * Leaves mixed-case titles unchanged so proper nouns stay intact.
 */
export function formatLibraryCourseTitle(raw: string | null | undefined): string {
  const t = (raw ?? '').trim()
  if (!t) return 'Untitled course'
  const letters = t.replace(/[^A-Za-z]/g, '')
  if (!letters) return t
  const isAllUpper = letters === letters.toUpperCase()
  const isAllLower = letters === letters.toLowerCase()
  if (!isAllUpper && !isAllLower) return t

  return t
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word, index) => {
      const core = word.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '')
      const lower = core.toLowerCase()
      if (index > 0 && SMALL_WORDS.has(lower)) return word
      return word.replace(core, (m) => m.charAt(0).toUpperCase() + m.slice(1).toLowerCase())
    })
    .join(' ')
}
