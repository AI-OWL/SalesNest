'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/store/authStore'
import { LibraryCourseDetailAdminClient } from '@/components/library/LibraryCourseDetailAdminClient'
import { LibraryCourseDetailRepClient } from '@/components/library/LibraryCourseDetailRepClient'

function isInvalidLibraryCourseId(courseId: string): boolean {
  const id = courseId.trim()
  return !id || id === 'undefined' || id === 'null'
}

/** Routes library course detail by role: develop UI for admins/owners, rep UI for sales reps. */
export function LibraryCourseDetailClient({ courseId }: { courseId: string }) {
  const router = useRouter()
  const role = useAuthStore((s) => s.role)

  useEffect(() => {
    if (isInvalidLibraryCourseId(courseId)) {
      router.replace('/library?tab=courses')
    }
  }, [courseId, router])

  if (isInvalidLibraryCourseId(courseId)) {
    return null
  }
  if (role === 'salesrep') {
    return <LibraryCourseDetailRepClient courseId={courseId} />
  }
  return <LibraryCourseDetailAdminClient courseId={courseId} />
}
