'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'

import { OwnerSideDrawer } from '@/features/owner-portfolio/overview/OwnerSideDrawer'

export type InsightFact = {
  label: string
  detail: string
  onSelect?: () => void
}

/** Drop lines that criticize, warn, or describe a shortfall. */
export function keepPositive(lines: Array<string | null | undefined>, limit = 4): string[] {
  return lines
    .map((line) => (line ?? '').trim())
    .filter(Boolean)
    .filter(
      (line) =>
        !/\b(weak|behind|fail|failed|missed|poor|struggle|struggling|lacking|lack of|gap|dropped|falling|at risk|needs work|room to|not enough|hasn't|have not|didn't|did not|below|low score|worst|problem|issue)\b/i.test(
          line,
        ),
    )
    .slice(0, limit)
}

export function InsightBreakdownList({
  facts,
  title = 'Breakdown',
  className,
}: {
  facts: InsightFact[]
  title?: string
  className?: string
}) {
  if (facts.length === 0) return null

  return (
    <div className={className}>
      <h3 className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
        {title}
      </h3>
      <dl className="mt-2 max-h-[min(22rem,50vh)] space-y-1 overflow-y-auto overscroll-contain">
        {facts.map((fact, index) => {
          const key = `${fact.label}-${index}`
          const hasDetail = Boolean(fact.detail.trim())
          if (fact.onSelect) {
            return (
              <button
                key={key}
                type="button"
                onClick={fact.onSelect}
                className="flex w-full items-center justify-between gap-3 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)]/50 px-3 py-2.5 text-left transition-colors hover:border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))] hover:bg-[color:var(--s2)]/60"
              >
                <dt className="min-w-0 truncate text-sn-sm font-medium text-[color:var(--t1)]">
                  {fact.label}
                </dt>
                {hasDetail ? (
                  <dd className="shrink-0 text-sn-xs font-semibold text-[color:var(--t2)]">
                    {fact.detail}
                  </dd>
                ) : null}
              </button>
            )
          }
          return (
            <div
              key={key}
              className="flex items-center justify-between gap-3 rounded-[10px] border border-transparent px-3 py-2"
            >
              <dt className="min-w-0 text-sn-sm text-[color:var(--t2)]">{fact.label}</dt>
              {hasDetail ? (
                <dd className="shrink-0 text-right text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">
                  {fact.detail}
                </dd>
              ) : null}
            </div>
          )
        })}
      </dl>
    </div>
  )
}

export function InsightPanelBody({
  value,
  summary,
  facts = [],
  learnTitle = 'What to do',
  learn = [],
  action,
  extra,
}: {
  value?: string
  summary: string
  facts?: InsightFact[]
  learnTitle?: string
  learn?: string[]
  action?: { label: string; href: string }
  extra?: ReactNode
}) {
  const steps = learn.map((line) => line.trim()).filter(Boolean).slice(0, 4)

  return (
    <div className="space-y-8">
      {value ? (
        <p className="text-[clamp(1.75rem,3vw,2.25rem)] font-semibold tabular-nums leading-none tracking-[-0.03em] text-[color:var(--t1)]">
          {value}
        </p>
      ) : null}
      <p className="text-sn-sm leading-relaxed text-[color:var(--t1)]">{summary}</p>

      {extra}

      {facts.length > 0 ? (
        <InsightBreakdownList facts={facts} />
      ) : null}

      {steps.length > 0 ? (
        <section>
          <h3 className="text-sn-sm font-semibold tracking-[-0.01em] text-[color:var(--t1)]">{learnTitle}</h3>
          <ol className="mt-3 space-y-3">
            {steps.map((step, index) => (
              <li key={step} className="flex gap-3 text-sn-sm leading-relaxed text-[color:var(--t1)]">
                <span className="w-4 shrink-0 tabular-nums text-[color:var(--t3)]">{index + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {action ? (
        <Link href={action.href} className="inline-flex text-sn-sm font-medium text-[color:var(--blue)] hover:underline">
          {action.label}
        </Link>
      ) : null}
    </div>
  )
}

export function InsightSidePanel({
  open,
  onClose,
  title,
  subtitle,
  value,
  summary,
  facts,
  learnTitle,
  learn,
  action,
  extra,
  wide,
}: {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  value?: string
  summary: string
  facts?: InsightFact[]
  learnTitle?: string
  learn?: string[]
  action?: { label: string; href: string }
  extra?: ReactNode
  wide?: boolean
}) {
  return (
    <OwnerSideDrawer
      open={open}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      widthClassName={wide ? 'max-w-lg' : 'max-w-md'}
    >
      <InsightPanelBody
        value={value}
        summary={summary}
        facts={facts}
        learnTitle={learnTitle}
        learn={learn}
        action={action}
        extra={extra}
      />
    </OwnerSideDrawer>
  )
}
