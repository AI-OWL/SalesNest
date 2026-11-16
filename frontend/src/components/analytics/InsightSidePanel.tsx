'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'

import { OwnerSideDrawer } from '@/features/owner-portfolio/overview/OwnerSideDrawer'
import { cn } from '@/lib/utils'

export type InsightFact = {
  label: string
  /** Trailing metric or short value (right side / pill). */
  detail?: string
  /** Supporting line under the label (e.g. store · reason). */
  secondary?: string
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

export function InsightQuickStats({
  items,
  className,
}: {
  items: { label: string; value: string }[]
  className?: string
}) {
  if (items.length === 0) return null

  return (
    <div
      className={cn(
        'grid gap-2',
        items.length >= 3 ? 'grid-cols-3' : items.length === 2 ? 'grid-cols-2' : 'grid-cols-1',
        className,
      )}
    >
      {items.map((item) => (
        <div
          key={item.label}
          className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/45 px-3 py-2.5 text-center"
        >
          <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
            {item.label}
          </p>
          <p className="mt-1 text-sn-base font-semibold tabular-nums leading-tight text-[color:var(--t1)]">
            {item.value}
          </p>
        </div>
      ))}
    </div>
  )
}

function InsightFactRow({ fact, index }: { fact: InsightFact; index: number }) {
  const key = `${fact.label}-${index}`
  const detail = (fact.detail ?? '').trim()
  const secondary = (fact.secondary ?? '').trim()
  const interactive = Boolean(fact.onSelect)

  if (interactive) {
    return (
      <button
        key={key}
        type="button"
        onClick={fact.onSelect}
        className={cn(
          'group flex w-full items-start gap-3 rounded-[12px] border border-[color:var(--line2)]',
          'bg-[color:var(--s1)]/55 px-3.5 py-3 text-left transition-[border-color,background-color,box-shadow]',
          'hover:border-[color:color-mix(in_oklab,var(--blue)_40%,var(--line2))] hover:bg-[color:var(--s2)]/70',
          'hover:shadow-[0_1px_0_rgba(255,255,255,0.04)_inset]',
        )}
      >
        <div className="min-w-0 flex-1">
          <p className="text-sn-sm font-semibold leading-snug text-[color:var(--t1)]">{fact.label}</p>
          {secondary ? (
            <p className="mt-1 line-clamp-2 text-sn-xs leading-relaxed text-[color:var(--t2)]">
              {secondary}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2 pt-0.5">
          {detail ? (
            <span
              className={cn(
                'max-w-[7.5rem] truncate rounded-md px-2 py-0.5 text-sn-xs font-semibold tabular-nums',
                'bg-[color:var(--s3)] text-[color:var(--t2)]',
              )}
            >
              {detail}
            </span>
          ) : null}
          <ChevronRight
            className="size-4 text-[color:var(--t3)] transition-transform group-hover:translate-x-0.5 group-hover:text-[color:var(--blue)]"
            aria-hidden
          />
        </div>
      </button>
    )
  }

  return (
    <div
      key={key}
      className={cn(
        'flex items-start justify-between gap-3 rounded-[12px] border border-[color:var(--line2)]',
        'bg-[color:var(--s1)]/80 px-3.5 py-3',
      )}
    >
      <dt className="min-w-0 text-sn-sm font-medium text-[color:var(--t1)]">
        {fact.label}
        {secondary ? (
          <span className="mt-1 block line-clamp-2 text-sn-xs font-normal leading-relaxed text-[color:var(--t2)]">
            {secondary}
          </span>
        ) : null}
      </dt>
      {detail ? (
        <dd className="shrink-0 text-right text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">
          {detail}
        </dd>
      ) : null}
    </div>
  )
}

export function InsightBreakdownList({
  facts,
  title = 'Breakdown',
  className,
  dense,
}: {
  facts: InsightFact[]
  title?: string
  className?: string
  /** Tighter scroll area for long owner lists. */
  dense?: boolean
}) {
  if (facts.length === 0) return null

  const interactive = facts.some((f) => f.onSelect)
  const listTitle = interactive && title === 'Breakdown' ? 'Details' : title

  return (
    <section className={className}>
      <h3 className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
        {listTitle}
      </h3>
      <dl
        className={cn(
          'mt-3 space-y-2.5 overflow-y-auto overscroll-contain pr-0.5',
          dense ? 'max-h-[min(28rem,55vh)]' : 'max-h-[min(22rem,50vh)]',
        )}
      >
        {facts.map((fact, index) => (
          <InsightFactRow key={`${fact.label}-${index}`} fact={fact} index={index} />
        ))}
      </dl>
    </section>
  )
}

export function InsightPanelBody({
  value,
  summary,
  facts = [],
  factsTitle = 'Breakdown',
  factsDense,
  learnTitle = 'What to do',
  learn = [],
  action,
  extra,
}: {
  value?: string
  summary: string
  facts?: InsightFact[]
  factsTitle?: string
  factsDense?: boolean
  learnTitle?: string
  learn?: string[]
  action?: { label: string; href: string }
  extra?: ReactNode
}) {
  const steps = learn.map((line) => line.trim()).filter(Boolean).slice(0, 4)
  const hasHero = Boolean(value?.trim() || summary.trim())
  const interactiveFacts = facts.some((f) => f.onSelect)

  return (
    <div className="space-y-6">
      {hasHero ? (
        <section
          className={cn(
            'rounded-[12px] border border-[color:var(--line2)] p-4 sm:p-5',
            'bg-[color:var(--s1)] shadow-[0_1px_2px_rgba(15,23,42,0.06)]',
          )}
        >
          {value?.trim() ? (
            <p
              className="text-[clamp(2rem,4vw,2.75rem)] font-semibold tabular-nums leading-none tracking-[-0.04em] text-[color:var(--t1)]"
            >
              {value}
            </p>
          ) : null}
          {summary.trim() ? (
            <p
              className={cn(
                'text-sn-sm leading-relaxed text-[color:var(--t2)]',
                value?.trim() ? 'mt-3' : '',
              )}
            >
              {summary}
            </p>
          ) : null}
        </section>
      ) : null}

      {facts.length > 0 ? (
        <InsightBreakdownList
          title={factsTitle}
          facts={facts}
          dense={
            factsDense ?? ((interactiveFacts && facts.length > 5) || facts.length > 5)
          }
        />
      ) : null}

      {extra}

      {steps.length > 0 ? (
        <section className="rounded-[12px] border border-[color:color-mix(in_oklab,var(--blue)_18%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s1))] px-4 py-3.5">
          <h3 className="text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--blue)]">
            {learnTitle}
          </h3>
          <ol className="mt-2.5 space-y-2.5">
            {steps.map((step, index) => (
              <li key={step} className="flex gap-3 text-sn-sm leading-relaxed text-[color:var(--t1)]">
                <span
                  className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-[10px] font-bold tabular-nums text-[color:var(--t2)]"
                >
                  {index + 1}
                </span>
                <span className="min-w-0 pt-0.5">{step}</span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {action ? (
        <Link
          href={action.href}
          className="inline-flex text-sn-sm font-medium text-[color:var(--blue)] hover:underline"
        >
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
  factsTitle,
  factsDense,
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
  factsTitle?: string
  factsDense?: boolean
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
      widthClassName={wide ? 'max-w-xl' : 'max-w-md'}
    >
      <InsightPanelBody
        value={value}
        summary={summary}
        facts={facts}
        factsTitle={factsTitle}
        factsDense={factsDense}
        learnTitle={learnTitle}
        learn={learn}
        action={action}
        extra={extra}
      />
    </OwnerSideDrawer>
  )
}
