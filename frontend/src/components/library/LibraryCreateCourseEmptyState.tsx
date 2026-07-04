'use client'

import { BookOpen } from 'lucide-react'
import { LIBRARY_CREATE_BASE } from '@/lib/library/courseCreateEntry'
import { LibraryPrimaryCtaLink } from '@/components/library/libraryPrimaryCta'

export function LibraryCreateCourseEmptyState() {
  return (
    <div
      className="flex flex-col items-center justify-center rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)]/60 px-6 py-14 text-center sm:px-10 sm:py-16"
      role="status"
    >
      <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s3)]">
        <BookOpen className="size-6 text-[color:var(--blue)]" aria-hidden />
      </div>
      <h3 className="text-[16px] font-semibold tracking-tight text-[color:var(--t1)]">
        Your library is empty
      </h3>
      <p className="mx-auto mt-2 max-w-[44ch] text-[14px] leading-relaxed text-[color:var(--t2)]">
        Create your first course to organize lessons, onboard new reps, and track how your team progresses.
      </p>
      <LibraryPrimaryCtaLink
        href={LIBRARY_CREATE_BASE}
        size="lg"
        showChevron
        className="mt-6 min-w-[220px]"
      >
        Create your first course
      </LibraryPrimaryCtaLink>
    </div>
  )
}
