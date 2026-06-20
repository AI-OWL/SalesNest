'use client'

import { useId, useState } from 'react'
import Link from 'next/link'
import { BookOpen } from 'lucide-react'
import { LibraryPrimaryCtaButton } from '@/components/library/libraryPrimaryCta'

type LibraryCreateCourseEmptyStateProps = {
  busy?: boolean
  error?: string | null
  onCreate: (title: string) => void | Promise<void>
}

export function LibraryCreateCourseEmptyState({
  busy = false,
  error = null,
  onCreate,
}: LibraryCreateCourseEmptyStateProps) {
  const titleId = useId()
  const [title, setTitle] = useState('')

  const submit = () => {
    if (busy) return
    void onCreate(title)
  }

  return (
    <div className="flex flex-col items-center rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)]/60 px-6 py-10 text-center sm:px-10 sm:py-12">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[color:var(--s3)]">
        <BookOpen className="size-6 text-[color:var(--t3)]" aria-hidden />
      </div>
      <p className="mt-4 text-[15px] font-semibold tracking-tight text-[color:var(--t1)]">No courses yet</p>
      <p className="mt-2 max-w-[42ch] text-[13px] leading-relaxed text-[color:var(--t2)]">
        Name your program, then continue into the course shell. Or generate a full outline from Company DNA.
      </p>

      <form
        className="mt-6 flex w-full max-w-md flex-col items-stretch gap-3 text-left"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <label htmlFor={titleId} className="text-[12px] font-medium text-[color:var(--t2)]">
          Course title
        </label>
        <input
          id={titleId}
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. New hire ramp"
          autoComplete="off"
          disabled={busy}
          className="w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-2.5 text-[14px] text-[color:var(--t1)] placeholder:text-[color:var(--t3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 disabled:opacity-60"
        />
        {error ? (
          <p className="text-[12px] leading-relaxed text-[color:var(--r)]" role="alert">
            {error}
          </p>
        ) : null}
        <div className="flex flex-col items-center gap-3 pt-1 sm:flex-row sm:justify-center">
          <LibraryPrimaryCtaButton
            type="submit"
            size="lg"
            disabled={busy}
            showChevron
            className="w-full sm:w-auto"
          >
            {busy ? 'Creating…' : 'Create lesson'}
          </LibraryPrimaryCtaButton>
          <Link
            href="/library/create"
            className="text-[12px] font-medium text-[color:var(--blue)] underline-offset-2 hover:underline"
          >
            Generate from Company DNA
          </Link>
        </div>
      </form>
    </div>
  )
}
