import { LibraryLessonDetailClient } from '@/components/library/LibraryLessonDetailClient'

export default async function LibraryLessonDetailPage({
  params,
}: {
  params: Promise<{ courseId: string; moduleId: string; lessonId: string }>
}) {
  const { courseId, moduleId, lessonId } = await params
  return (
    <LibraryLessonDetailClient
      courseId={courseId}
      moduleId={moduleId}
      lessonId={lessonId}
    />
  )
}
