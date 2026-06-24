import type { Module } from '@/store/hatchCourseStore'

/** Prefer the module copy that has the richest `content_blocks` (avoids stale editor cache). */
export function pickEditorModule(
  courseModules: Module[] | undefined,
  currentModule: Module | null,
  moduleId: string,
): Module | null {
  const fromCourse = courseModules?.find((m) => m.id === moduleId) ?? null
  const fromCurrent = currentModule?.id === moduleId ? currentModule : null
  if (!fromCourse && !fromCurrent) return null

  const courseBlocks = fromCourse?.content_blocks?.length ?? 0
  const currentBlocks = fromCurrent?.content_blocks?.length ?? 0
  if (courseBlocks >= currentBlocks) return fromCourse ?? fromCurrent
  return fromCurrent ?? fromCourse
}
