'use client'

import { BookOpen, GraduationCap, Layers, Users } from 'lucide-react'
import { cn } from '@/lib/utils'

type CourseCardHeroProps = {
  audienceTag?: string | null
  moduleCount: number
  className?: string
}

const AUDIENCE_THEME: Record<
  string,
  { gradient: string; glow: string; icon: typeof BookOpen }
> = {
  new_hire: {
    gradient:
      'from-[color:color-mix(in_oklab,var(--pu)_42%,var(--s2))] via-[color:var(--s3)] to-[color:color-mix(in_oklab,var(--blue)_38%,var(--s2))]',
    glow: 'bg-[color:var(--pu)]',
    icon: GraduationCap,
  },
  experienced: {
    gradient:
      'from-[color:color-mix(in_oklab,var(--blue)_35%,var(--s2))] via-[color:var(--s3)] to-[color:var(--s2)]',
    glow: 'bg-[color:var(--blue)]',
    icon: Layers,
  },
  existing: {
    gradient:
      'from-[color:color-mix(in_oklab,var(--pu)_28%,var(--s2))] via-[color:var(--s3)] to-[color:var(--s2)]',
    glow: 'bg-[color:var(--pu)]',
    icon: BookOpen,
  },
  manager: {
    gradient:
      'from-[color:color-mix(in_oklab,var(--a)_22%,var(--s2))] via-[color:var(--s3)] to-[color:var(--s2)]',
    glow: 'bg-[color:var(--a)]',
    icon: Users,
  },
  all_reps: {
    gradient:
      'from-[color:color-mix(in_oklab,var(--blue)_32%,var(--s2))] to-[color:var(--s3)]',
    glow: 'bg-[color:var(--blue)]',
    icon: Layers,
  },
  mixed: {
    gradient: 'from-[color:var(--s3)] via-[color:var(--s2)] to-[color:var(--s3)]',
    glow: 'bg-[color:var(--t3)]',
    icon: BookOpen,
  },
}

const DEFAULT_THEME = {
  gradient:
    'from-[color:color-mix(in_oklab,var(--blue)_30%,var(--s2))] via-[color:var(--s3)] to-[color:var(--s2)]',
  glow: 'bg-[color:var(--blue)]',
  icon: BookOpen,
}

/** Theme-aligned hero art — no stock photos. */
export function CourseCardHero({ audienceTag, moduleCount, className }: CourseCardHeroProps) {
  const tag = (audienceTag || '').trim()
  const theme = AUDIENCE_THEME[tag] ?? DEFAULT_THEME
  const Icon = theme.icon

  return (
    <div
      className={cn(
        'relative h-full w-full overflow-hidden bg-gradient-to-br',
        theme.gradient,
        className,
      )}
      aria-hidden
    >
      {/* Soft orbs */}
      <div
        className={cn(
          'pointer-events-none absolute -left-8 -top-10 size-32 rounded-full opacity-25 blur-2xl',
          theme.glow,
        )}
      />
      <div
        className={cn(
          'pointer-events-none absolute -bottom-12 -right-6 size-40 rounded-full opacity-20 blur-3xl',
          'bg-[color:var(--blue)]',
        )}
      />

      {/* Grid texture */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'linear-gradient(var(--line2) 1px, transparent 1px), linear-gradient(90deg, var(--line2) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />

      {/* Center mark */}
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="flex size-16 items-center justify-center rounded-2xl border border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--s1)_75%,transparent)] shadow-[0_8px_32px_rgba(0,0,0,0.35)] backdrop-blur-sm">
          <Icon className="size-8 text-[color:var(--blue)]" strokeWidth={1.5} />
        </div>
      </div>

      {/* Module count chip */}
      <div className="absolute bottom-3 right-3 rounded-lg border border-[color:var(--bb)] bg-[color:var(--bt)] px-2.5 py-1 text-[11px] font-semibold text-[color:var(--blue)] backdrop-blur-sm">
        {moduleCount} module{moduleCount === 1 ? '' : 's'}
      </div>
    </div>
  )
}
