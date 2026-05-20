'use client'

import { cn } from '@/lib/utils'
import { getCourseHeaderIcon } from '@/components/library/courseCardHeaderTheme'

type CourseCardHeroProps = {
  audienceTag?: string | null
  className?: string
}

/** Library course header — soft blue stage with a centered icon mark. */
export function CourseCardHero({ audienceTag, className }: CourseCardHeroProps) {
  const Icon = getCourseHeaderIcon(audienceTag)

  return (
    <div
      className={cn(
        'relative h-full w-full overflow-hidden bg-[color:var(--bt)]',
        className,
      )}
      aria-hidden
    >
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[color:var(--bt)] via-[color:color-mix(in_oklab,var(--bt)_45%,var(--s3))] to-[color:var(--s3)]" />

      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 65% 55% at 50% 50%, color-mix(in oklab, var(--blue) 14%, transparent), transparent 68%)',
        }}
      />

      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[38%] bg-gradient-to-t from-[color:var(--s2)] to-transparent" />

      <div className="absolute inset-0 flex items-center justify-center">
        <div
          className={cn(
            'flex size-16 items-center justify-center rounded-2xl border border-[color:var(--bb)]',
            'bg-[color:var(--s1)] text-[color:var(--blue)] shadow-[0_8px_24px_rgba(0,0,0,0.28)]',
            'transition-transform duration-300 group-hover:scale-[1.03]',
          )}
        >
          <Icon className="size-8" strokeWidth={1.5} aria-hidden />
        </div>
      </div>
    </div>
  )
}
