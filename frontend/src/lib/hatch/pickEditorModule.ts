import type { Module } from '@/store/hatchCourseStore'
import { moduleEditorContentScore } from '@/lib/hatch/normalizeBlockContent'

/** Prefer the module copy with the richest block payloads (avoids stale editor cache). */
export function pickEditorModule(
  courseModules: Module[] | undefined,
  currentModule: Module | null,
  moduleId: string,
): Module | null {
  const fromCourse = courseModules?.find((m) => m.id === moduleId) ?? null
  const fromCurrent = currentModule?.id === moduleId ? currentModule : null
  if (!fromCourse && !fromCurrent) return null

  const courseScore = moduleEditorContentScore(fromCourse)
  const currentScore = moduleEditorContentScore(fromCurrent)
  if (courseScore >= currentScore) return fromCourse ?? fromCurrent
  return fromCurrent ?? fromCourse
}
