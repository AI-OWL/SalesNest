'use client'

import * as React from 'react'
import Image from 'next/image'
import { CalendarDays, CheckCircle2, Dna, Sparkles } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'

import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

/** Curated portrait — hostname allowed in `next.config.js` `images.remotePatterns`. */
export const COMPANY_DNA_DEFAULT_STEWARD_AVATAR =
  'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=160&h=160&fit=crop&q=80'

export interface CompanyDnaSteward {
  name: string
  subtitle: string
  avatarUrl: string
}

export interface CompanyDnaHeroCardProps {
  /** e.g. Strong, Needs attention */
  statusLabel: string
  statusTone: 'strong' | 'progress' | 'attention'
  companyName: string
  industry?: string | null
  /** Hero metric — typically overall DNA health 0–100 */
  strengthPercent: number
  lastUpdatedLabel: string
  /** Secondary metric line, e.g. “6 modules ready” */
  readinessLine: string
  /** Short chips: industry, ICP, Pricing, … */
  tags: string[]
  summary: string
  steward?: CompanyDnaSteward
  onAddContent: () => void
  onRegenerate: () => void
  className?: string
}

const statusBadgeClass: Record<CompanyDnaHeroCardProps['statusTone'], string> = {
  strong:
    'border-emerald-500/35 bg-emerald-500/10 text-emerald-200 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300',
  progress:
    'border-amber-500/35 bg-amber-500/10 text-amber-100 dark:border-amber-800/50 dark:bg-amber-950/40 dark:text-amber-200',
  attention:
    'border-red-500/35 bg-red-500/10 text-red-200 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300',
}

export const CompanyDnaHeroCard = React.forwardRef<HTMLDivElement, CompanyDnaHeroCardProps>(
  (
    {
      statusLabel,
      statusTone,
      companyName,
      industry,
      strengthPercent,
      lastUpdatedLabel,
      readinessLine,
      tags,
      summary,
      steward,
      onAddContent,
      onRegenerate,
      className,
    },
    ref,
  ) => {
    const reduceMotion = useReducedMotion()
    const stewardResolved = steward ?? {
      name: 'Workspace team',
      subtitle: 'Curate DNA in SalesNest',
      avatarUrl: COMPANY_DNA_DEFAULT_STEWARD_AVATAR,
    }

    const cardVariants = {
      hidden: { opacity: 0, y: 16 },
      visible: { opacity: 1, y: 0, transition: { duration: 0.38, ease: [0.22, 1, 0.36, 1] as const } },
    }

    const surface = cn(
      'w-full max-w-md rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s3)] p-6 text-[color:var(--t1)] shadow-[0_2px_14px_rgba(0,0,0,0.2)]',
      className,
    )

    const inner = (
      <>
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[color:color-mix(in_oklab\,var(--blue)_14%\,transparent)] text-[color:var(--blue)]">
              <Dna className="size-[18px]" strokeWidth={2} aria-hidden />
            </span>
            <h2 className="truncate text-base font-semibold tracking-[-0.02em] text-[color:var(--t1)]">DNA snapshot</h2>
          </div>
          <Badge variant="outline" className={cn('shrink-0 border font-medium', statusBadgeClass[statusTone])}>
            {statusLabel}
          </Badge>
        </div>

        <hr className="my-4 border-[color:var(--line2)]" />

        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s4)] text-lg" aria-hidden>
              🧬
            </div>
            <div className="min-w-0">
              <p className="truncate font-medium text-[color:var(--t1)]">{companyName}</p>
              <p className="truncate text-sm text-[color:var(--t3)]">
                {industry?.trim() ? `${industry} · Company profile` : 'Company profile'}
              </p>
            </div>
          </div>

          <div>
            <p className="mb-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">Overall strength</p>
            <p className="text-3xl font-bold tracking-tight tabular-nums text-[color:var(--t1)]">{Math.round(strengthPercent)}%</p>
          </div>

          <div className="grid grid-cols-1 gap-2 text-sm text-[color:var(--t3)] sm:grid-cols-2 sm:gap-x-4 sm:gap-y-2">
            <div className="flex items-center gap-2">
              <CalendarDays className="size-4 shrink-0 opacity-80" aria-hidden />
              <span className="min-w-0 leading-snug">{lastUpdatedLabel}</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="size-4 shrink-0 text-[color:var(--g)]" aria-hidden />
              <span className="min-w-0 font-medium leading-snug text-[color:var(--g)]">{readinessLine}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="secondary"
              className="border-0 bg-[color:color-mix(in_oklab\,var(--blue)_16%\,transparent)] text-[color:var(--blue)] hover:bg-[color:color-mix(in_oklab\,var(--blue)_22%\,transparent)]"
            >
              <Sparkles className="mr-1 size-3.5" aria-hidden />
              Hatch-ready
            </Badge>
            {tags.slice(0, 5).map((tag) => (
              <Badge
                key={tag}
                variant="secondary"
                className="border border-[color:var(--line2)] bg-[color:var(--s4)] text-[color:var(--t2)] hover:bg-[color:var(--s2)]"
              >
                {tag}
              </Badge>
            ))}
          </div>

          <p className="text-sm leading-relaxed text-[color:var(--t3)]">{summary}</p>
        </div>

        <div className="mt-6 flex items-center gap-3">
          <Image
            src={stewardResolved.avatarUrl}
            alt=""
            width={32}
            height={32}
            className="size-8 shrink-0 rounded-full object-cover ring-1 ring-[color:var(--line2)]"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-[color:var(--t1)]">{stewardResolved.name}</p>
            <p className="truncate text-xs text-[color:var(--t3)]">{stewardResolved.subtitle}</p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Button type="button" onClick={onAddContent} className="w-full" size="lg">
            Add content
          </Button>
          <Button type="button" onClick={onRegenerate} variant="outline" className="w-full" size="lg">
            Regenerate
          </Button>
        </div>
      </>
    )

    if (reduceMotion) {
      return (
        <div ref={ref} className={surface}>
          {inner}
        </div>
      )
    }

    return (
      <motion.div
        ref={ref}
        className={surface}
        variants={cardVariants}
        initial="hidden"
        animate="visible"
      >
        {inner}
      </motion.div>
    )
  },
)

CompanyDnaHeroCard.displayName = 'CompanyDnaHeroCard'
