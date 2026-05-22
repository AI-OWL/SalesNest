export function libraryLessonDetailHref(
  courseId: string,
  moduleId: string,
  lessonId: string,
): string {
  return `/library/courses/${encodeURIComponent(courseId)}/modules/${encodeURIComponent(moduleId)}/lessons/${encodeURIComponent(lessonId)}`
}
