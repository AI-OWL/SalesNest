import { LibraryCourseDetailClient } from '@/components/library/LibraryCourseDetailClient'

export default async function LibraryCourseDetailPage({
  params,
}: {
  params: Promise<{ courseId: string }>
}) {
  const { courseId } = await params
  return <LibraryCourseDetailClient courseId={courseId} />
}
