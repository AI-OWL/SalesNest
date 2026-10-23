'use client'

import type { ElementType } from 'react'
import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export type ProcessTone = 'sky' | 'emerald' | 'amber' | 'rose' | 'indigo' | 'blue'

const TONES: Record<
  ProcessTone,
  { card: string; border: string; icon: string; accent: string; line: string }
> = {
  sky: {
    card: 'bg-[#eff6ff]',
    border: 'border-sky-200/80 hover:border-sky-400/70',
    icon: 'border-sky-200 bg-sky-100 text-sky-700 group-hover:border-sky-500 group-hover:bg-sky-600 group-hover:text-white',
    accent: 'text-sky-800',
    line: 'bg-sky-200 group-hover:bg-sky-500/70',
  },
  emerald: {
    card: 'bg-[#ecfdf5]',
    border: 'border-emerald-200/80 hover:border-emerald-400/70',
    icon: 'border-emerald-200 bg-emerald-100 text-emerald-700 group-hover:border-emerald-500 group-hover:bg-emerald-600 group-hover:text-white',
    accent: 'text-emerald-900',
    line: 'bg-emerald-200 group-hover:bg-emerald-500/70',
  },
  amber: {
    card: 'bg-[#fffbeb]',
    border: 'border-amber-200/80 hover:border-amber-400/70',
    icon: 'border-amber-200 bg-amber-100 text-amber-700 group-hover:border-amber-500 group-hover:bg-amber-500 group-hover:text-white',
    accent: 'text-amber-900',
    line: 'bg-amber-200 group-hover:bg-amber-500/70',
  },
  rose: {
    card: 'bg-[#fff5f5]',
    border: 'border-rose-200/80 hover:border-rose-400/70',
    icon: 'border-rose-200 bg-rose-100 text-rose-700 group-hover:border-rose-500 group-hover:bg-rose-500 group-hover:text-white',
    accent: 'text-rose-900',
    line: 'bg-rose-200 group-hover:bg-rose-500/70',
  },
  indigo: {
    card: 'bg-[#eef2ff]',
    border: 'border-indigo-200/80 hover:border-indigo-400/70',
    icon: 'border-indigo-200 bg-indigo-100 text-indigo-700 group-hover:border-indigo-500 group-hover:bg-indigo-600 group-hover:text-white',
    accent: 'text-indigo-900',
    line: 'bg-indigo-200 group-hover:bg-indigo-500/70',
  },
  blue: {
    card: 'bg-[#f0f7ff]',
    border: 'border-[#bfdbfe]/90 hover:border-[#4f8ef7]/70',
    icon: 'border-[#bfdbfe] bg-[#dbeafe] text-[#2563eb] group-hover:border-[#4f8ef7] group-hover:bg-[#4f8ef7] group-hover:text-white',
    accent: 'text-[#1e3a8a]',
    line: 'bg-[#bfdbfe] group-hover:bg-[#4f8ef7]/70',
  },
}

export type ProcessCardProps = {
  icon: ElementType
  title: string
  description: string
  tone?: ProcessTone
  className?: string
}

function ProcessCard({
  icon: Icon,
  title,
  description,
  tone = 'blue',
  className,
}: ProcessCardProps) {
  const t = TONES[tone]

  return (
    <div
      className={cn(
        'group relative w-full cursor-pointer rounded-xl border p-5 transition-all duration-300 hover:shadow-md sm:p-6',
        t.card,
        t.border,
        className,
      )}
    >
      <div
        className={cn(
          'absolute -left-px top-1/2 hidden h-1/2 w-px -translate-y-1/2 transition-colors md:block',
          t.line,
        )}
      />
      <div
        className={cn(
          'absolute left-1/2 top-0 h-px w-1/2 -translate-x-1/2 transition-colors md:hidden',
          t.line,
        )}
      />

      <div
        className={cn(
          'mb-4 flex h-12 w-12 items-center justify-center rounded-lg border shadow-sm transition-colors duration-300',
          t.icon,
        )}
      >
        <Icon className="h-6 w-6" aria-hidden />
      </div>

      <div className="flex flex-col">
        <h3 className={cn('mb-1 text-lg font-semibold', t.accent)}>{title}</h3>
        <p className="text-sm leading-relaxed text-slate-600">{description}</p>
      </div>
    </div>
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
        'w-full bg-white',
        compact ? 'py-6 sm:py-8' : 'py-16 md:py-24',
        className,
      )}
    >
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-10 px-[clamp(16px,4vw,40px)] md:grid-cols-3 md:gap-8 lg:gap-14">
        <div className="flex flex-col items-start justify-center text-left md:col-span-1">
          <span className="mb-2 font-mono text-[0.7rem] font-semibold uppercase tracking-[0.28em] text-[#2563eb]">
            {subtitle}
          </span>
          <h2 className="mb-4 font-[family-name:var(--font-display)] text-[clamp(1.5rem,3vw,2.35rem)] font-bold leading-[1.15] tracking-tight text-slate-900">
            {title}
          </h2>
          <p className="mb-6 text-base leading-relaxed text-slate-500">{description}</p>
          {onButtonClick ? (
            <Button
              type="button"
              size="lg"
              className="cursor-pointer transition-all duration-300 hover:scale-[1.03]"
              onClick={onButtonClick}
            >
              {cta}
            </Button>
          ) : (
            <Button asChild size="lg" className="cursor-pointer transition-all duration-300 hover:scale-[1.03]">
              <Link href={buttonHref ?? '/lp/request-demo'}>{cta}</Link>
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-x-6 gap-y-6 sm:grid-cols-2 md:col-span-2 md:gap-y-7">
          {items.map((item) => (
            <ProcessCard key={item.title} {...item} />
          ))}
        </div>
      </div>
    </section>
  )
}

export default ProcessSection
