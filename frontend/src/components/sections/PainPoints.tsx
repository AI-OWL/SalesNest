'use client'

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  PAIN_AUTO_ADVANCE_MS,
  PAIN_POINT_ITEMS,
  type PainPointItem,
} from '@/components/sections/painPointsItems'
import { PainPointVisual } from '@/components/sections/PainPointVisuals'

const ACCENT = '#4f8ef7'

function useSectionInView(threshold = 0.5) {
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

function useIsDesktopLg() {
  const [isLg, setIsLg] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const sync = () => setIsLg(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])
  return isLg
}

function ProgressLine({
  active,
  paused,
  reduceMotion,
  restartKey,
  color = ACCENT,
}: {
  active: boolean
  paused: boolean
  reduceMotion: boolean
  restartKey: number
  color?: string
}) {
  if (!active) return <div className="mt-3 h-0.5 w-full rounded-full bg-transparent" aria-hidden />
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

function DesktopTabs({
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

  const focusTab = (index: number) => {
    tabRefs.current[index]?.focus()
  }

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
      focusTab(next)
    }
  }

  return (
    <div
      role="tablist"
      aria-orientation="vertical"
      aria-label="Common sales team problems"
      className="flex h-full min-h-0 flex-col gap-3"
      onKeyDown={onKeyDown}
      onMouseEnter={() => onPauseChange(true)}
      onMouseLeave={() => onPauseChange(false)}
    >
      {items.map((item, index) => {
        const active = index === activeIndex
        const Icon = item.icon
        const tabId = tabIdFor(item.id)
        return (
          <button
            key={item.id}
            ref={(el) => {
              tabRefs.current[index] = el
            }}
            type="button"
            role="tab"
            id={tabId}
            aria-selected={active}
            aria-controls={panelId}
            tabIndex={active ? 0 : -1}
            onClick={() => onSelect(index, true)}
            className={cn(
              'flex w-full flex-1 flex-col justify-center rounded-2xl border p-4 text-left transition-colors duration-200 ease-out',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f8ef7]/45 focus-visible:ring-offset-2',
              active
                ? 'border-slate-200/90 bg-white shadow-[0_8px_24px_-12px_rgba(15,23,42,0.18)]'
                : 'border-transparent bg-transparent hover:bg-white/60',
            )}
          >
            <div className="flex gap-3.5">
              <span
                className="flex size-10 shrink-0 items-center justify-center rounded-full transition-colors duration-200"
                style={
                  active
                    ? { background: item.accent, color: '#fff' }
                    : {
                        background: `color-mix(in oklab, ${item.accent} 14%, white)`,
                        color: item.accent,
                        boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${item.accent} 28%, transparent)`,
                      }
                }
              >
                <Icon className="size-5" strokeWidth={1.75} aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    'text-lg font-semibold leading-snug transition-colors duration-200',
                    active
                      ? 'text-[color:var(--text,#0f172a)]'
                      : 'text-[color:var(--text,#0f172a)]/70 hover:text-[color:var(--text,#0f172a)]',
                  )}
                >
                  {item.title}
                </p>
                <p
                  className={cn(
                    'mt-1.5 text-[14px] leading-snug transition-colors duration-200',
                    active ? 'text-slate-600' : 'text-slate-400',
                  )}
                >
                  {item.caption}
                </p>
                {!autoStopped ? (
                  <ProgressLine
                    active={active}
                    paused={paused}
                    reduceMotion={reduceMotion}
                    restartKey={progressKey}
                    color={item.accent}
                  />
                ) : active ? (
                  <div
                    className="mt-3 h-0.5 w-full rounded-full"
                    style={{ background: `color-mix(in oklab, ${item.accent} 45%, transparent)` }}
                    aria-hidden
                  />
                ) : (
                  <div className="mt-3 h-0.5 w-full" aria-hidden />
                )}
              </div>
            </div>
          </button>
        )
      })}
    </div>
  )
}

function MobileAccordion({
  items,
  activeIndex,
  onSelect,
  reduceMotion,
}: {
  items: PainPointItem[]
  activeIndex: number
  onSelect: (index: number) => void
  reduceMotion: boolean
}) {
  return (
    <div className="flex flex-col gap-3">
      {items.map((item, index) => {
        const open = index === activeIndex
        const Icon = item.icon
        const panelId = `pain-mobile-panel-${item.id}`
        return (
          <div
            key={item.id}
            className={cn(
              'overflow-hidden rounded-2xl border transition-colors duration-200',
              open
                ? 'border-slate-200 bg-white shadow-[0_8px_24px_-12px_rgba(15,23,42,0.14)]'
                : 'border-slate-200/70 bg-white/70',
            )}
          >
            <button
              type="button"
              aria-expanded={open}
              aria-controls={panelId}
              onClick={() => onSelect(index)}
              className="flex w-full items-start gap-3.5 p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f8ef7]/45 focus-visible:ring-inset"
            >
              <span
                className="flex size-10 shrink-0 items-center justify-center rounded-full"
                style={
                  open
                    ? { background: item.accent, color: '#fff' }
                    : {
                        background: `color-mix(in oklab, ${item.accent} 14%, white)`,
                        color: item.accent,
                        boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${item.accent} 28%, transparent)`,
                      }
                }
              >
                <Icon className="size-5" strokeWidth={1.75} aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold text-[color:var(--text,#0f172a)]">{item.title}</p>
              </div>
              <ChevronDown
                className={cn(
                  'mt-1 size-4 shrink-0 text-slate-400 transition-transform duration-200',
                  open && 'rotate-180',
                )}
                aria-hidden
              />
            </button>
            <AnimatePresence initial={false}>
              {open ? (
                <motion.div
                  id={panelId}
                  key="panel"
                  initial={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                  animate={reduceMotion ? { opacity: 1 } : { height: 'auto', opacity: 1 }}
                  exit={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                  transition={{ duration: 0.22, ease: 'easeOut' }}
                  className="overflow-hidden"
                >
                  <div className="space-y-4 px-4 pb-4">
                    <p className="text-[15px] leading-relaxed text-muted-foreground">{item.description}</p>
                    <div className="relative h-[340px] overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-3.5 sm:h-[380px]">
                      <GridBackdrop />
                      <div className="relative z-[1] h-full">
                        <PainPointVisual id={item.visual} />
                      </div>
                      <span className="sr-only">{item.caption}</span>
                    </div>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        )
      })}
    </div>
  )
}

function GridBackdrop() {
  return (
    <div
      className="pointer-events-none absolute inset-0 opacity-[0.04]"
      style={{
        backgroundImage:
          'linear-gradient(to right, #0f172a 1px, transparent 1px), linear-gradient(to bottom, #0f172a 1px, transparent 1px)',
        backgroundSize: '24px 24px',
      }}
      aria-hidden
    />
  )
}

export function PainPoints() {
  const items = PAIN_POINT_ITEMS
  const reduceMotion = useReducedMotion() ?? false
  const isLg = useIsDesktopLg()
  const { ref: sectionRef, inView } = useSectionInView(0.5)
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
    if (!isLg || autoStopped || reduceMotion || !inView || paused) return
    const t = window.setTimeout(() => {
      setActiveIndex((i) => (i + 1) % items.length)
      setProgressKey((k) => k + 1)
    }, PAIN_AUTO_ADVANCE_MS)
    return () => window.clearTimeout(t)
  }, [isLg, autoStopped, reduceMotion, inView, paused, activeIndex, items.length])

  const active = items[activeIndex] ?? items[0]

  return (
    <section
      ref={sectionRef}
      id="pain-points"
      className="relative flex h-full min-h-0 flex-col overflow-y-auto overflow-x-hidden"
    >
      <style>{`@keyframes sn-pain-progress{from{transform:scaleX(0)}to{transform:scaleX(1)}}`}</style>
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-[clamp(16px,4vw,56px)] py-[clamp(3.5rem,8vh,6rem)] lg:py-20">
        <header className="mx-auto w-full max-w-3xl shrink-0 text-center">
          <h2 className="text-balance font-[family-name:var(--font-display)] text-[clamp(1.65rem,3.4vw,2.85rem)] font-bold leading-[1.12] tracking-tight text-[color:var(--text,#0f172a)]">
            Great selling exists on your team.{' '}
            <span className="text-[#4f8ef7]">It just doesn&apos;t happen consistently.</span>
          </h2>
        </header>

        <div className="mt-6 grid min-h-0 flex-1 grid-cols-1 items-stretch gap-6 lg:mt-8 lg:grid-cols-12 lg:gap-8 lg:min-h-[min(620px,70vh)] xl:gap-10">
          <div className="lg:hidden">
            <MobileAccordion
              items={items}
              activeIndex={activeIndex}
              onSelect={(i) => select(i, true)}
              reduceMotion={reduceMotion}
            />
          </div>

          <div className="hidden min-h-0 lg:col-span-4 lg:flex lg:h-full lg:flex-col xl:col-span-5">
            <DesktopTabs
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

          <div className="relative hidden min-h-0 lg:col-span-8 lg:flex lg:h-full xl:col-span-7">
            <div
              id={panelId}
              role="tabpanel"
              aria-labelledby={tabIdFor(active.id)}
              className="relative flex h-full w-full flex-col overflow-hidden rounded-3xl border border-slate-200/90 bg-slate-50/80 p-4 shadow-[0_16px_48px_-20px_rgba(15,23,42,0.16)] sm:p-5 lg:p-5"
              style={{
                boxShadow: `0 16px 48px -20px rgba(15,23,42,0.16), inset 0 0 0 1px color-mix(in oklab, ${active.accent} 12%, transparent)`,
              }}
            >
              <span className="sr-only">{active.caption}</span>
              <div className="relative z-[1] mb-3 shrink-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p
                    className="text-[11px] font-semibold uppercase tracking-[0.16em]"
                    style={{ color: active.accent }}
                  >
                    {active.title}
                  </p>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200/90">
                    {active.caption}
                  </span>
                </div>
                <p className="mt-1.5 max-w-[52ch] text-[14px] leading-snug text-slate-600">
                  {active.description}
                </p>
              </div>
              <div className="relative z-[1] flex min-h-0 flex-1 flex-col" aria-hidden="true">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={active.id}
                    className="flex h-full min-h-0 flex-1 flex-col"
                    initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                    animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                    exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                    transition={{ duration: 0.25, ease: 'easeOut' }}
                  >
                    <PainPointVisual id={active.visual} />
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
