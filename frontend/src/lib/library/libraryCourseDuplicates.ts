import type { LibraryCourse } from '@/types/module'
import { isUntitledPlaceholderTitle } from '@/lib/library/hatchCoursesForLibrary'

/** Case-insensitive title key with collapsed whitespace (matches API idempotency). */
export function courseTitleMatchKey(title: string | undefined | null): string {
  return (title ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
}

function isIgnorableDuplicateTitle(title: string | undefined | null): boolean {
  const trimmed = (title ?? '').trim()
  if (!trimmed || isUntitledPlaceholderTitle(trimmed)) return true
  return /^generating course/i.test(trimmed)
}

export type DuplicateCourseTitleInfo = {
  /** Course ids that share a normalized title with at least one other course. */
  duplicateCourseIds: Set<string>
  /** Human-readable titles that appear more than once. */
  duplicateTitleNames: string[]
}

export function findDuplicateCourseTitles(courses: LibraryCourse[]): DuplicateCourseTitleInfo {
  const byKey = new Map<string, { ids: string[]; displayTitle: string }>()

  for (const course of courses) {
    if (isIgnorableDuplicateTitle(course.title)) continue
    const key = courseTitleMatchKey(course.title)
    if (!key) continue
    const existing = byKey.get(key)
    if (existing) {
      existing.ids.push(course.id)
    } else {
      byKey.set(key, { ids: [course.id], displayTitle: (course.title ?? '').trim() })
    }
  }

  const duplicateCourseIds = new Set<string>()
  const duplicateTitleNames: string[] = []

  for (const group of byKey.values()) {
    if (group.ids.length < 2) continue
    duplicateTitleNames.push(group.displayTitle)
    for (const id of group.ids) duplicateCourseIds.add(id)
  }

  duplicateTitleNames.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))

  return { duplicateCourseIds, duplicateTitleNames }
}
