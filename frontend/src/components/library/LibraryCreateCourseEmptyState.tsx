'use client'

import { LIBRARY_CREATE_BASE } from '@/lib/library/courseCreateEntry'
import { LibraryPrimaryCtaLink } from '@/components/library/libraryPrimaryCta'

export function LibraryCreateCourseEmptyState() {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)]/60 px-6 py-14 text-center sm:px-10 sm:py-16">
      <LibraryPrimaryCtaLink href={LIBRARY_CREATE_BASE} size="lg" showChevron className="min-w-[220px]">
        Create your first course
      </LibraryPrimaryCtaLink>
    </div>
  )
}
