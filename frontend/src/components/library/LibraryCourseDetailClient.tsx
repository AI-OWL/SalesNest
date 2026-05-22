'use client'

import { useAuthStore } from '@/store/authStore'
import { LibraryCourseDetailAdminClient } from '@/components/library/LibraryCourseDetailAdminClient'
import { LibraryCourseDetailRepClient } from '@/components/library/LibraryCourseDetailRepClient'

/** Routes library course detail by role: develop UI for admins/owners, rep UI for sales reps. */
export function LibraryCourseDetailClient({ courseId }: { courseId: string }) {
  const role = useAuthStore((s) => s.role)
  if (role === 'salesrep') {
    return <LibraryCourseDetailRepClient courseId={courseId} />
  }
  return <LibraryCourseDetailAdminClient courseId={courseId} />
}
