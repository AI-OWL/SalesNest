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
        <dl className="border-y border-[color:var(--line2)]">
          {facts.map((fact) => {
            const row = (
              <>
                <dt className="min-w-0 text-sn-sm text-[color:var(--t2)]">{fact.label}</dt>
                <dd className="shrink-0 text-right text-sn-sm font-medium text-[color:var(--t1)]">
                  {fact.detail}
                </dd>
              </>
            )
            if (fact.onSelect) {
              return (
                <button
                  key={fact.label}
                  type="button"
                  onClick={fact.onSelect}
                  className="flex w-full items-start justify-between gap-4 py-3 text-left hover:text-[color:var(--t1)]"
                >
                  {row}
                </button>
              )
            }
            return (
              <div key={fact.label} className="flex items-start justify-between gap-4 py-3">
                {row}
              </div>
            )
          })}
        </dl>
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
