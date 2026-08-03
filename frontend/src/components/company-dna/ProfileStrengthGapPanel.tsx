'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { ProfileStrengthDimension, ProfileStrengthGapItemWire, ProfileStrengthGapsWire } from '@/types/companyDna'
import { DNA_CARD_MUTED } from '@/components/company-dna/companyDnaTokens'
import { cn } from '@/lib/utils'

export type ProfileStrengthGapPanelProps = {
  gaps: ProfileStrengthGapsWire
  onGapClick: (dimension: ProfileStrengthDimension) => void
  onStartGuided: () => void
  onAddSource?: () => void
  className?: string
}

type CarouselItem =
  | { kind: 'gap'; gap: ProfileStrengthGapItemWire }
  | { kind: 'source' }
  | { kind: 'tip'; text: string }

const SIMPLE_COPY: Record<ProfileStrengthDimension, { title: string; hint: string }> = {
  product: { title: 'Your product', hint: 'Add your website or a sales deck' },
  objections: { title: 'Customer pushback', hint: 'Share objections reps hear on calls' },
  icp: { title: 'Your buyers', hint: 'Describe who you sell to' },
  competitors: { title: 'Competitors', hint: 'Explain how you are different' },
  pricing: { title: 'Pricing', hint: 'How do you talk about price?' },
}

function buildCarouselItems(gaps: ProfileStrengthGapsWire, includeSource: boolean): CarouselItem[] {
  const items: CarouselItem[] = gaps.gaps.map((gap) => ({ kind: 'gap', gap }))
  if (includeSource) items.push({ kind: 'source' })
  for (const text of gaps.coach_tips.slice(0, 2)) {
    items.push({ kind: 'tip', text })
  }
  return items
}

function GapCarouselCard({
  item,
  onGapClick,
  onAddSource,
}: {
  item: CarouselItem
  onGapClick: (dimension: ProfileStrengthDimension) => void
  onAddSource?: () => void
}) {
  if (item.kind === 'source') {
    return (
      <button
        type="button"
        onClick={onAddSource}
        className="group flex h-full min-h-[132px] w-[min(100%,280px)] shrink-0 snap-start flex-col justify-between rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-4 text-left transition hover:border-[color:var(--blue)] hover:bg-[color:var(--s3)]"
      >
        <div>
          <p className="text-[13px] font-semibold text-[color:var(--t1)]">Add a file or link</p>
          <p className={cn('mt-1.5 text-[12px] leading-snug', DNA_CARD_MUTED)}>
            Upload a deck or paste your website URL.
          </p>
        </div>
        <p className="mt-3 text-[11px] font-medium text-[color:var(--blue)]">Tap to add →</p>
      </button>
    )
  }

  if (item.kind === 'tip') {
    return (
      <div className="flex h-full min-h-[132px] w-[min(100%,280px)] shrink-0 snap-start flex-col justify-center rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
        <p className="text-[11px] font-medium uppercase tracking-wide text-[color:var(--t3)]">Tip</p>
        <p className="mt-1.5 text-[12px] leading-snug text-[color:var(--t1)]">{item.text}</p>
      </div>
    )
  }

  const copy = SIMPLE_COPY[item.gap.dimension]
  const score = item.gap.score

  return (
    <button
      type="button"
      onClick={() => onGapClick(item.gap.dimension)}
      className="group flex h-full min-h-[132px] w-[min(100%,280px)] shrink-0 snap-start flex-col justify-between rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-4 text-left transition hover:border-[color:var(--blue)] hover:bg-[color:var(--s3)]"
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] font-semibold text-[color:var(--t1)]">{copy.title}</p>
          <span className="shrink-0 rounded-full bg-[color:var(--s3)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[color:var(--t2)]">
            {score}%
          </span>
        </div>
        <p className={cn('mt-1.5 text-[12px] leading-snug', DNA_CARD_MUTED)}>{copy.hint}</p>
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-[color:var(--s3)]">
          <div
            className="h-full rounded-full bg-[color:var(--blue)] transition-all"
            style={{ width: `${Math.min(100, Math.max(0, score))}%` }}
          />
        </div>
      </div>
      <p className="mt-3 text-[11px] font-medium text-[color:var(--blue)]">Tap to answer →</p>
    </button>
  )
}

/** Horizontal, paginated cards , what is still needed for 100% profile strength. */
export function ProfileStrengthGapPanel({
  gaps,
  onGapClick,
  onStartGuided,
  onAddSource,
  className,
}: ProfileStrengthGapPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [activePage, setActivePage] = useState(0)

  const items = buildCarouselItems(gaps, Boolean(onAddSource))
  const pageCount = Math.max(1, items.length)

  const scrollToIndex = useCallback((index: number) => {
    const el = scrollRef.current
    if (!el) return
    const child = el.children[index] as HTMLElement | undefined
    if (child) {
      child.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' })
    }
    setActivePage(index)
  }, [])

  const scrollByPage = useCallback((dir: -1 | 1) => {
    const next = Math.min(pageCount - 1, Math.max(0, activePage + dir))
    scrollToIndex(next)
  }, [activePage, pageCount, scrollToIndex])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return

    const onScroll = () => {
      const children = Array.from(el.children) as HTMLElement[]
      if (!children.length) return
      const left = el.scrollLeft
      let best = 0
      let bestDist = Infinity
      children.forEach((child, i) => {
        const dist = Math.abs(child.offsetLeft - left)
        if (dist < bestDist) {
          bestDist = dist
          best = i
        }
      })
      setActivePage(best)
    }

    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [items.length])

  if (gaps.remaining <= 0 || gaps.gaps.length === 0) {
    return (
      <div
        id="company-dna-fill-gaps"
        className={cn(
          'scroll-mt-24 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-4',
          className,
        )}
      >
        <p className="text-[13px] font-semibold text-[color:var(--t1)]">Profile is complete</p>
        <p className={cn('mt-0.5 text-[12px]', DNA_CARD_MUTED)}>You are at 100% , ready to build training.</p>
      </div>
    )
  }

  return (
    <div
      id="company-dna-fill-gaps"
      className={cn('scroll-mt-24 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-4', className)}
      aria-label="What to add next"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-[color:var(--t1)]">
            {gaps.remaining}% left to finish your profile
          </p>
          <p className={cn('mt-0.5 text-[12px] leading-snug', DNA_CARD_MUTED)}>
            Tap a card below , we will ask a few quick questions and save your answers.
          </p>
        </div>
        <button
          type="button"
          onClick={onStartGuided}
          className="shrink-0 rounded-lg bg-[color:var(--blue)] px-3.5 py-2 text-[12px] font-semibold text-white hover:opacity-90"
        >
          Answer questions
        </button>
      </div>

      <div className="relative mt-4">
        {pageCount > 1 ? (
          <>
            <button
              type="button"
              onClick={() => scrollByPage(-1)}
              disabled={activePage <= 0}
              className="absolute -left-1 top-1/2 z-10 hidden size-8 -translate-y-1/2 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)] shadow-sm hover:bg-[color:var(--s3)] disabled:opacity-30 sm:flex"
              aria-label="Previous card"
            >
              <ChevronLeft className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollByPage(1)}
              disabled={activePage >= pageCount - 1}
              className="absolute -right-1 top-1/2 z-10 hidden size-8 -translate-y-1/2 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)] shadow-sm hover:bg-[color:var(--s3)] disabled:opacity-30 sm:flex"
              aria-label="Next card"
            >
              <ChevronRight className="size-4" />
            </button>
          </>
        ) : null}

        <div
          ref={scrollRef}
          className="flex gap-3 overflow-x-auto scroll-smooth pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden snap-x snap-mandatory"
        >
          {items.map((item, i) => (
            <GapCarouselCard
              key={item.kind === 'gap' ? item.gap.dimension : item.kind === 'tip' ? `tip-${i}` : 'source'}
              item={item}
              onGapClick={onGapClick}
              onAddSource={onAddSource}
            />
          ))}
        </div>

        {pageCount > 1 ? (
          <div className="mt-3 flex items-center justify-center gap-1.5">
            {items.map((item, i) => (
              <button
                key={item.kind === 'gap' ? item.gap.dimension : item.kind === 'tip' ? `dot-tip-${i}` : 'dot-source'}
                type="button"
                onClick={() => scrollToIndex(i)}
                className={cn(
                  'h-1.5 rounded-full transition-all',
                  i === activePage ? 'w-5 bg-[color:var(--blue)]' : 'w-1.5 bg-[color:var(--line2)] hover:bg-[color:var(--t3)]',
                )}
                aria-label={`Go to card ${i + 1}`}
              />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}
