'use client'

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { useReducedMotion } from 'framer-motion'
import { cn } from '@/lib/utils'
import {
  PAIN_AUTO_ADVANCE_MS,
  PAIN_POINT_ITEMS,
  type PainPointItem,
} from '@/components/sections/painPointsItems'
import { PainPointVisual } from '@/components/sections/PainPointVisuals'

function useSectionInView(threshold = 0.45) {
  const ref = useRef<HTMLElement | null>(null)
  const [inView, setInView] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      ([entry]) => setInView(Boolean(entry?.isIntersecting)),
      { threshold },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [threshold])

  return { ref, inView }
}

function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 900px)')
    const sync = () => setIsDesktop(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])
  return isDesktop
}

function ProgressLine({
  active,
  paused,
  reduceMotion,
  restartKey,
  color,
}: {
  active: boolean
  paused: boolean
  reduceMotion: boolean
  restartKey: number
  color: string
}) {
  if (!active) return <div className="mt-3 h-0.5 w-full" aria-hidden />
  if (reduceMotion) {
    return (
      <div className="mt-3 h-0.5 w-full overflow-hidden rounded-full bg-slate-200" aria-hidden>
        <div className="h-full w-full rounded-full" style={{ background: color }} />
      </div>
    )
  }
  return (
    <div className="mt-3 h-0.5 w-full overflow-hidden rounded-full bg-slate-200" aria-hidden>
      <div
        key={restartKey}
        className="h-full origin-left rounded-full"
        style={{
          background: color,
          transformOrigin: 'left center',
          animation: `sn-pain-progress ${PAIN_AUTO_ADVANCE_MS}ms linear forwards`,
          animationPlayState: paused ? 'paused' : 'running',
        }}
      />
    </div>
  )
}

/** Every left-list row uses this same component — no special-casing. */
function ProblemRow({
  item,
  active,
  onClick,
  tabId,
  panelId,
  buttonRef,
  progress,
}: {
  item: PainPointItem
  active: boolean
  onClick: () => void
  tabId: string
  panelId: string
  buttonRef: (el: HTMLButtonElement | null) => void
  progress?: {
    paused: boolean
    reduceMotion: boolean
    restartKey: number
    autoStopped: boolean
  }
}) {
  const Icon = item.icon
  return (
    <button
      ref={buttonRef}
      type="button"
      role="tab"
      id={tabId}
      aria-selected={active}
      aria-controls={panelId}
      tabIndex={active ? 0 : -1}
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-4 rounded-[14px] border-0 border-l-[3px] px-6 py-5 text-left transition-all duration-150 ease-out',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/45 focus-visible:ring-offset-2',
        active
          ? 'bg-white shadow-[0_1px_3px_rgba(15,23,42,0.08)]'
          : 'bg-transparent hover:bg-white/50',
      )}
      style={{ borderLeftColor: active ? item.accent : 'transparent' }}
    >
      <div
        className="flex size-11 shrink-0 items-center justify-center rounded-xl"
        style={{
          background: active ? item.accentSoft : '#f1f5f9',
          color: active ? item.accent : '#94a3b8',
        }}
      >
        <Icon className="size-5" strokeWidth={1.75} aria-hidden />
      </div>
      <div className="min-w-0 flex-1">
        <p className="m-0 text-base font-semibold text-[color:var(--text,#0f172a)]">{item.title}</p>
        <p className="mt-0.5 text-[13px] text-slate-500">{item.caption}</p>
        {progress && !progress.autoStopped ? (
          <ProgressLine
            active={active}
            paused={progress.paused}
            reduceMotion={progress.reduceMotion}
            restartKey={progress.restartKey}
            color={item.accent}
          />
        ) : progress && active ? (
          <div
            className="mt-3 h-0.5 w-full rounded-full"
            style={{ background: `${item.accent}73` }}
            aria-hidden
          />
        ) : (
          <div className="mt-3 h-0.5 w-full" aria-hidden />
        )}
      </div>
    </button>
  )
}

function ProblemList({
  items,
  activeIndex,
  onSelect,
  paused,
  onPauseChange,
  autoStopped,
  reduceMotion,
  panelId,
  progressKey,
  tabIdFor,
}: {
  items: PainPointItem[]
  activeIndex: number
  onSelect: (index: number, fromUser: boolean) => void
  paused: boolean
  onPauseChange: (paused: boolean) => void
  autoStopped: boolean
  reduceMotion: boolean
  panelId: string
  progressKey: number
  tabIdFor: (id: string) => string
}) {
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const last = items.length - 1
    let next: number | null = null
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault()
      next = activeIndex >= last ? 0 : activeIndex + 1
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault()
      next = activeIndex <= 0 ? last : activeIndex - 1
    } else if (e.key === 'Home') {
      e.preventDefault()
      next = 0
    } else if (e.key === 'End') {
      e.preventDefault()
      next = last
    }
    if (next != null) {
      onSelect(next, true)
      tabRefs.current[next]?.focus()
    }
  }

  return (
    <div
      role="tablist"
      aria-orientation="vertical"
      aria-label="Common sales team problems"
      className="flex flex-col gap-1"
      onKeyDown={onKeyDown}
      onMouseEnter={() => onPauseChange(true)}
      onMouseLeave={() => onPauseChange(false)}
    >
      {items.map((item, index) => (
        <ProblemRow
          key={item.id}
          item={item}
          active={index === activeIndex}
          onClick={() => onSelect(index, true)}
          tabId={tabIdFor(item.id)}
          panelId={panelId}
          buttonRef={(el) => {
            tabRefs.current[index] = el
          }}
          progress={{
            paused,
            reduceMotion,
            restartKey: progressKey,
            autoStopped,
          }}
        />
      ))}
    </div>
  )
}

function MobileChips({
  items,
  activeIndex,
  onSelect,
}: {
  items: PainPointItem[]
  activeIndex: number
  onSelect: (index: number) => void
}) {
  return (
    <div
      role="tablist"
      aria-label="Common sales team problems"
      className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 scrollbar-none"
      style={{ scrollbarWidth: 'none' }}
    >
      {items.map((item, index) => {
        const active = index === activeIndex
        const Icon = item.icon
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(index)}
            className={cn(
              'inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2.5 text-left transition-all duration-150',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
              active
                ? 'border-transparent bg-white shadow-[0_1px_3px_rgba(15,23,42,0.08)]'
                : 'border-slate-200/80 bg-white/60',
            )}
            style={
              active
                ? { boxShadow: `inset 3px 0 0 ${item.accent}, 0 1px 3px rgba(15,23,42,0.08)` }
                : undefined
            }
          >
            <span
              className="flex size-8 items-center justify-center rounded-lg"
              style={{
                background: active ? item.accentSoft : '#f1f5f9',
                color: active ? item.accent : '#94a3b8',
              }}
            >
              <Icon className="size-4" strokeWidth={1.75} aria-hidden />
            </span>
            <span className="whitespace-nowrap text-[13px] font-semibold text-[color:var(--text,#0f172a)]">
              {item.title}
            </span>
          </button>
        )
      })}
    </div>
  )
}

function DetailPanel({
  item,
  panelId,
  labelledBy,
  reduceMotion,
}: {
  item: PainPointItem
  panelId: string
  labelledBy: string
  reduceMotion: boolean
}) {
  const shellRef = useRef<HTMLDivElement | null>(null)
  const innerRef = useRef<HTMLDivElement | null>(null)
  const [shellHeight, setShellHeight] = useState<number | undefined>(undefined)

  // Measure the incoming panel content and ease the outer height to match.
  useLayoutEffect(() => {
    const inner = innerRef.current
    if (!inner) return
    const next = inner.offsetHeight
    setShellHeight((prev) => (prev == null ? next : prev))
    // Double-rAF so the browser applies the previous height before animating.
    const raf = requestAnimationFrame(() => {
      requestAnimationFrame(() => setShellHeight(next))
    })
    return () => cancelAnimationFrame(raf)
  }, [item.id])

  return (
    <div
      ref={shellRef}
      id={panelId}
      role="tabpanel"
      aria-labelledby={labelledBy}
      className="relative w-full overflow-hidden rounded-3xl border border-slate-200/90 bg-slate-50/90 p-5 shadow-[0_12px_40px_-18px_rgba(15,23,42,0.14)] sm:p-6 lg:p-7"
      style={
        reduceMotion || shellHeight == null
          ? undefined
          : { height: shellHeight, transition: 'height 200ms ease' }
      }
    >
      <div
        key={item.id}
        ref={innerRef}
        className={cn(
          'flex flex-col gap-5',
          !reduceMotion && 'animate-[sn-pain-fade_180ms_ease-out]',
        )}
      >
        {/* Header row — identical structure every state */}
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex rounded-full px-2.5 py-1 text-[12px] font-bold uppercase tracking-[0.06em]"
            style={{ background: item.accentSoft, color: item.accent }}
          >
            {item.title}
          </span>
          <span className="inline-flex rounded-full bg-white px-2.5 py-1 text-[13px] font-medium text-slate-500 ring-1 ring-slate-200/90">
            {item.caption}
          </span>
        </div>

        {/* Explanation — identical typography every state */}
        <p className="m-0 max-w-[52ch] text-base font-normal leading-normal text-slate-600">
          {item.description}
        </p>

        {/* ONE illustrative visual */}
        <PainPointVisual visual={item.visual} accent={item.accent} color={item.color} />

        {/* Closing line — identical position/style every state */}
        <p className="m-0 text-[14px] font-medium text-[color:var(--text,#0f172a)]">
          {item.closing}
        </p>
      </div>
    </div>
  )
}

export function PainPoints() {
  const items = PAIN_POINT_ITEMS
  const reduceMotion = useReducedMotion() ?? false
  const isDesktop = useIsDesktop()
  const { ref: sectionRef, inView } = useSectionInView(0.45)
  const uid = useId()
  const panelId = `${uid}-panel`
  const tabIdFor = useCallback((id: string) => `${uid}-tab-${id}`, [uid])

  const [activeIndex, setActiveIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [autoStopped, setAutoStopped] = useState(false)
  const [progressKey, setProgressKey] = useState(0)

  const select = useCallback((index: number, fromUser: boolean) => {
    setActiveIndex(index)
    setProgressKey((k) => k + 1)
    if (fromUser) setAutoStopped(true)
  }, [])

  const wasPausedRef = useRef(false)
  useEffect(() => {
    if (paused) {
      wasPausedRef.current = true
      return
    }
    if (wasPausedRef.current) {
      wasPausedRef.current = false
      setProgressKey((k) => k + 1)
    }
  }, [paused])

  useEffect(() => {
    if (!isDesktop || autoStopped || reduceMotion || !inView || paused) return
    const t = window.setTimeout(() => {
      setActiveIndex((i) => (i + 1) % items.length)
      setProgressKey((k) => k + 1)
    }, PAIN_AUTO_ADVANCE_MS)
    return () => window.clearTimeout(t)
  }, [isDesktop, autoStopped, reduceMotion, inView, paused, activeIndex, items.length])

  const active = items[activeIndex] ?? items[0]

  return (
    <section
      ref={sectionRef}
      id="pain-points"
      className="relative z-10 flex h-full min-h-0 flex-col overflow-hidden"
    >
      <style>{`
        @keyframes sn-pain-progress{from{transform:scaleX(0)}to{transform:scaleX(1)}}
        @keyframes sn-pain-fade{from{opacity:0}to{opacity:1}}
      `}</style>

      {/*
        Header stays in normal document flow (never absolute/fixed to a scroll
        container). Sticky + nav-clearance padding keeps the full heading visible
        below the fixed LandingNav even when the body scrolls or panel height changes.
      */}
      <header className="relative z-20 w-full shrink-0 bg-[color:var(--background,#f8fafc)]/95 backdrop-blur-sm">
        <div className="mx-auto max-w-7xl px-[clamp(16px,4vw,56px)] pb-5 pt-[calc(4rem+clamp(1.5rem,3.5vh,2.5rem))]">
          <h2 className="relative m-0 mx-auto max-w-3xl text-balance text-center font-[family-name:var(--font-display)] text-[clamp(1.5rem,3.2vw,2.65rem)] font-bold leading-[1.18] tracking-tight text-[color:var(--text,#0f172a)]">
            Great selling exists on your team.{' '}
            <span className="text-[#2563EB]">It just doesn&apos;t happen consistently.</span>
          </h2>
        </div>
      </header>

      <div className="relative z-10 min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
        <div className="mx-auto grid w-full max-w-7xl grid-cols-1 items-start gap-6 px-[clamp(16px,4vw,56px)] pb-[clamp(2rem,5vh,3.5rem)] pt-2 min-[900px]:grid-cols-[minmax(0,38%)_minmax(0,62%)] min-[900px]:gap-8 xl:gap-10">
          {/* Mobile: horizontal chips */}
          <div className="min-[900px]:hidden">
            <MobileChips
              items={items}
              activeIndex={activeIndex}
              onSelect={(i) => select(i, true)}
            />
          </div>

          {/* Desktop: identical ProblemRows */}
          <div className="hidden min-[900px]:block">
            <ProblemList
              items={items}
              activeIndex={activeIndex}
              onSelect={select}
              paused={paused || !inView}
              onPauseChange={setPaused}
              autoStopped={autoStopped || reduceMotion}
              reduceMotion={reduceMotion}
              panelId={panelId}
              progressKey={progressKey}
              tabIdFor={tabIdFor}
            />
          </div>

          <div className="min-w-0">
            <DetailPanel
              item={active}
              panelId={panelId}
              labelledBy={tabIdFor(active.id)}
              reduceMotion={reduceMotion}
            />
          </div>
        </div>
      </div>
    </section>
  )
}
