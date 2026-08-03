'use client'

import { cn } from '@/lib/utils'
import { getCourseHeaderIcon } from '@/components/library/courseCardHeaderTheme'

type CourseCardHeroProps = {
  audienceTag?: string | null
  className?: string
  /** Larger icon mark for program cards where the header dominates the layout. */
  prominent?: boolean
  /** Match parent card surface (`--s3`) , no contrasting header panel. */
  unifiedSurface?: boolean
}

/** Course card header , neutral stage with a centered icon mark. */
export function CourseCardHero({
  audienceTag,
  className,
  prominent = false,
  unifiedSurface = false,
}: CourseCardHeroProps) {
  const Icon = getCourseHeaderIcon(audienceTag)

  return (
    <div
      className={cn(
        'relative h-full w-full overflow-hidden',
        unifiedSurface ? 'bg-[color:var(--s3)]' : 'bg-[color:var(--s2)]',
        className,
      )}
      aria-hidden
    >
      <div
        className={cn(
          'pointer-events-none absolute inset-0',
          unifiedSurface
            ? 'bg-gradient-to-b from-[color:var(--s3)] via-[color:var(--s3)] to-[color:color-mix(in_oklab,var(--s3)_88%,var(--s2))]'
            : 'bg-gradient-to-br from-[color:var(--s3)] via-[color:var(--s2)] to-[color:color-mix(in_oklab,var(--s2)_85%,var(--s1))]',
        )}
      />

      <div className="absolute inset-0 flex items-center justify-center">
        <div
          className={cn(
            'flex items-center justify-center rounded-2xl border border-[color:var(--line2)]',
            'bg-[color:var(--s1)]/90 text-[color:var(--blue)] shadow-[0_4px_20px_rgba(0,0,0,0.24)]',
            'transition-transform duration-300 group-hover:scale-[1.02]',
            prominent ? 'size-[6rem] rounded-[1.25rem]' : 'size-16',
          )}
        >
          <Icon className={cn(prominent ? 'size-11' : 'size-8')} strokeWidth={1.5} aria-hidden />
        </div>
      </div>
    </div>
  )
}
