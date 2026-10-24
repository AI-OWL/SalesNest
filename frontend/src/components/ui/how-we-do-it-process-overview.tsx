'use client'

import type { ElementType } from 'react'
import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export type ProcessTone = 'sky' | 'emerald' | 'amber' | 'rose' | 'indigo' | 'blue'

const CARD_SHELL =
  'group relative z-0 overflow-hidden rounded-2xl border border-slate-200/55 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-10px_rgba(15,23,42,0.1)] transition-[transform,box-shadow,border-color] duration-300 ease-[cubic-bezier(0.19,1,0.22,1)] hover:z-10 hover:-translate-y-2 hover:scale-[1.025] hover:border-slate-300/65 hover:shadow-[0_22px_50px_-18px_rgba(15,23,42,0.2),0_10px_24px_-12px_rgba(79,142,247,0.14)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:hover:scale-100'

const CARD_ICON =
  'transition-transform duration-300 ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:scale-110 motion-reduce:group-hover:scale-100'

const TONES: Record<
  ProcessTone,
  { icon: string; chip: string; title: string }
> = {
  sky: {
    icon: 'text-sky-600',
    chip: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200/80',
    title: 'text-slate-900',
  },
  emerald: {
    icon: 'text-emerald-600',
    chip: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80',
    title: 'text-slate-900',
  },
  amber: {
    icon: 'text-amber-600',
    chip: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80',
    title: 'text-slate-900',
  },
  rose: {
    icon: 'text-rose-600',
    chip: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/80',
    title: 'text-slate-900',
  },
  indigo: {
    icon: 'text-indigo-600',
    chip: 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80',
    title: 'text-slate-900',
  },
  blue: {
    icon: 'text-[#2563eb]',
    chip: 'bg-[#eff6ff] text-[#2563eb] ring-1 ring-[#bfdbfe]/90',
    title: 'text-slate-900',
  },
}

export type ProcessCardProps = {
  icon: ElementType
  title: string
  description: string
  tone?: ProcessTone
  className?: string
  revealDelay?: string
}

function ProcessCard({
  icon: Icon,
  title,
  description,
  tone = 'blue',
  className,
  revealDelay,
}: ProcessCardProps) {
  const t = TONES[tone]

  return (
    <article className={cn('reveal min-h-0', revealDelay, className)}>
      <div className={cn('flex h-full flex-col p-4 sm:p-5', CARD_SHELL)}>
        <div
          className={cn(
            'mb-3 inline-flex size-11 shrink-0 items-center justify-center rounded-xl',
            CARD_ICON,
            t.chip,
          )}
        >
          <Icon className={cn('size-5', t.icon)} aria-hidden />
        </div>

        <h3 className={cn('text-[0.98rem] font-semibold leading-snug tracking-tight sm:text-[1.02rem]', t.title)}>
          {title}
        </h3>
        <p className="mt-1.5 text-[0.82rem] leading-snug text-slate-600 sm:text-[0.88rem]">{description}</p>
      </div>
    </article>
  )
}

export type ProcessSectionProps = {
  subtitle: string
  title: string
  description: string
  buttonText: string
  items: ProcessCardProps[]
  onButtonClick?: () => void
  buttonHref?: string
  className?: string
  compact?: boolean
}

const REVEAL_DELAYS = [
  'reveal-delay-1',
  'reveal-delay-2',
  'reveal-delay-3',
  'reveal-delay-4',
  'reveal-delay-5',
  'reveal-delay-6',
] as const

export function ProcessSection({
  subtitle,
  title,
  description,
  buttonText,
  items,
  onButtonClick,
  buttonHref,
  className,
  compact = false,
}: ProcessSectionProps) {
  const cta = (
    <>
      {buttonText}
      <ArrowUpRight className="ml-2 h-5 w-5" aria-hidden />
    </>
  )

  return (
    <section
      className={cn(
        'w-full bg-transparent',
        compact ? 'py-4 sm:py-5' : 'py-16 md:py-24',
        className,
      )}
    >
      <div
        className={cn(
          'mx-auto grid w-full max-w-6xl grid-cols-1 px-[clamp(16px,4vw,40px)]',
          compact
            ? 'gap-6 md:grid-cols-[minmax(0,0.95fr)_minmax(0,1.35fr)] md:items-center md:gap-8 lg:gap-10'
            : 'gap-10 md:grid-cols-3 md:gap-8 lg:gap-14',
        )}
      >
        <div className="flex flex-col items-start justify-center text-left">
          <span
            className="reveal reveal-delay-1 mb-2 font-mono text-[0.7rem] font-semibold uppercase tracking-[0.28em] text-[#3b82f6]"
          >
            {subtitle}
          </span>
          <h2
            className={cn(
              'reveal reveal-delay-2 font-[family-name:var(--font-display)] font-bold leading-[1.12] tracking-tight text-slate-900',
              compact
                ? 'mb-3 text-[clamp(1.45rem,2.6vw,2.1rem)]'
                : 'mb-4 text-[clamp(1.5rem,3vw,2.35rem)] leading-[1.15]',
            )}
          >
            {title}
          </h2>
          <p
            className={cn(
              'reveal reveal-delay-3 text-slate-600',
              compact
                ? 'mb-4 max-w-md text-[0.92rem] leading-relaxed sm:text-[0.95rem]'
                : 'mb-6 text-base leading-relaxed text-slate-500',
            )}
          >
            {description}
          </p>
          <div className="reveal reveal-delay-4">
            {onButtonClick ? (
              <Button
                type="button"
                size={compact ? 'default' : 'lg'}
                className="cursor-pointer shadow-sm transition-all duration-300 hover:scale-[1.03] hover:shadow-md"
                onClick={onButtonClick}
              >
                {cta}
              </Button>
            ) : (
              <Button
                asChild
                size={compact ? 'default' : 'lg'}
                className="cursor-pointer shadow-sm transition-all duration-300 hover:scale-[1.03] hover:shadow-md"
              >
                <Link href={buttonHref ?? '/lp/request-demo'}>{cta}</Link>
              </Button>
            )}
          </div>
        </div>

        <div
          className={cn(
            'grid grid-cols-1 gap-3 sm:grid-cols-2',
            compact ? 'min-h-0 md:col-span-1' : 'md:col-span-2 md:gap-x-6 md:gap-y-7',
          )}
        >
          {items.map((item, i) => (
            <ProcessCard key={item.title} {...item} revealDelay={REVEAL_DELAYS[i]} />
          ))}
        </div>
      </div>
    </section>
  )
}

export default ProcessSection
