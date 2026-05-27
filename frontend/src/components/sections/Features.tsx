'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion } from 'framer-motion'
import {
  BarChart3,
  Bot,
  ChevronLeft,
  ChevronRight,
  FileText,
  Mic2,
  Sparkles,
  Target,
  Users,
} from 'lucide-react'
import {
  LANDING_CAPABILITIES,
  type LandingCapabilityData,
  type LandingCapabilityIconKey,
} from '@/content/landingCapabilities'

const CAPABILITY_ICONS: Record<
  LandingCapabilityIconKey,
  typeof Users
> = {
  users: Users,
  mic2: Mic2,
  barChart3: BarChart3,
  fileText: FileText,
  bot: Bot,
}

type Capability = LandingCapabilityData & { icon: typeof Users }

const capabilities: Capability[] = LANDING_CAPABILITIES.map((item) => ({
  ...item,
  icon: CAPABILITY_ICONS[item.iconKey],
}))

export function Features() {
  const [mounted, setMounted] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [direction, setDirection] = useState(1)
  const [isPaused, setIsPaused] = useState(false)
  const active = capabilities[activeIndex]
  const Icon = active.icon
  const progressItems = useMemo(() => active.stats, [active])

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!mounted) return
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduceMotion || isPaused) return

    const intervalId = window.setInterval(() => {
      setDirection(1)
      setActiveIndex((current) => (current + 1) % capabilities.length)
    }, 4200)

    return () => window.clearInterval(intervalId)
  }, [isPaused, mounted])

  const go = (direction: -1 | 1) => {
    setDirection(direction)
    setActiveIndex((current) => (current + direction + capabilities.length) % capabilities.length)
  }

  const selectCapability = (index: number) => {
    if (index === activeIndex) return
    setDirection(index > activeIndex ? 1 : -1)
    setActiveIndex(index)
  }

  return (
    <section id="features" className="bg-[color:var(--cosmos-base)] px-5 py-8 sm:px-8 md:py-10 lg:px-12">
      <div className="mx-auto max-w-[1180px]">
        <div className="mb-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
          <div>
            <div className="section-eyebrow">Key capabilities</div>
            <h2 className="max-w-3xl font-[family-name:var(--font-display)] text-[clamp(1.9rem,3.6vw,3rem)] font-extrabold leading-[1.04] tracking-[-0.045em] text-[color:var(--text)]">
              Everything your team needs to train better and close consistently.
            </h2>
            <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-[color:var(--text-40)]">
              Choose a workflow to see how SalesNest turns company knowledge into onboarding, roleplay, feedback,
              coaching, and manager-ready proof.
            </p>
          </div>
          <Link
            href="/lp/request-demo"
            className="inline-flex h-11 items-center justify-center rounded-full border border-[color:var(--border)] px-5 text-sm font-semibold text-[color:var(--text)] transition-colors hover:border-[color:color-mix(in_oklab,var(--brand)_42%,var(--border)_58%)] hover:bg-[rgba(79,142,247,0.10)]"
          >
            Try interactive demo
          </Link>
        </div>

        <div
          className="rounded-[24px] border border-[color:var(--border)] bg-[color:var(--bg2)] p-4 shadow-[0_16px_52px_rgba(0,0,0,0.16)] sm:p-5"
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onFocusCapture={() => setIsPaused(true)}
          onBlurCapture={() => setIsPaused(false)}
        >
          <div className="mb-4 flex items-center gap-3">
            <ArrowButton label="Previous capability" onClick={() => go(-1)}>
              <ChevronLeft className="size-4" aria-hidden />
            </ArrowButton>

            <div className="grid min-w-0 flex-1 grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {capabilities.map((capability, index) => {
                const TabIcon = capability.icon
                const selected = index === activeIndex
                return (
                  <button
                    key={capability.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => selectCapability(index)}
                    className={[
                      'inline-flex min-w-0 items-center gap-2 rounded-xl border px-3 py-2 text-left text-[12px] font-semibold transition-all',
                      selected
                        ? 'border-[#4F8EF7] bg-[#4F8EF7]/10 text-[color:var(--text)] shadow-[0_0_0_1px_rgba(79,142,247,0.18)]'
                        : 'border-[color:var(--border)] bg-[color:var(--bg3)] text-[color:var(--text-40)] hover:border-[color:var(--border-hover)] hover:text-[color:var(--text)]',
                    ].join(' ')}
                  >
                    <span
                      className={[
                        'flex size-7 shrink-0 items-center justify-center rounded-lg',
                        selected ? 'text-white' : 'text-[color:var(--brand)]',
                      ].join(' ')}
                      style={{ background: selected ? active.accent : 'var(--bg4)' }}
                    >
                      <TabIcon className="size-3.5" aria-hidden />
                    </span>
                    <span className="truncate">{capability.label}</span>
                  </button>
                )
              })}
            </div>

            <ArrowButton label="Next capability" onClick={() => go(1)}>
              <ChevronRight className="size-4" aria-hidden />
            </ArrowButton>
          </div>

          <div className="mb-3 flex items-center justify-between gap-3 border-t border-[color:var(--border)] pt-3">
            <p className="text-[11px] font-medium text-[color:var(--text-40)]">
              Auto-playing <span className="font-semibold text-[color:var(--text)]">{activeIndex + 1}</span> of {capabilities.length}
            </p>
            <div className="flex gap-1.5" aria-hidden>
              {capabilities.map((item, index) => (
                <span
                  key={item.id}
                  className="h-1.5 rounded-full transition-all duration-300"
                  style={{
                    width: index === activeIndex ? 24 : 7,
                    background: index === activeIndex ? active.accent : 'var(--border-hover)',
                  }}
                />
              ))}
            </div>
          </div>

          <div className="overflow-hidden">
            <AnimatePresence mode="wait" initial={false} custom={direction}>
              <motion.div
                key={active.id}
                custom={direction}
                initial={{ opacity: 0, x: direction > 0 ? 36 : -36 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction > 0 ? -36 : 36 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className="grid gap-4 lg:grid-cols-[0.85fr_1fr_1.08fr] lg:items-stretch"
              >
                <div className="overflow-hidden rounded-2xl border border-[color:var(--border)] bg-[color:var(--cosmos-base)]">
                  <div className="relative min-h-[198px] p-4">
                    <div
                      className="absolute inset-0 opacity-25"
                      style={{
                        background: `radial-gradient(circle at 30% 18%, ${active.accent} 0, transparent 32%), linear-gradient(135deg, color-mix(in oklab, var(--bg2) 42%, transparent), transparent 48%)`,
                      }}
                      aria-hidden
                    />
                    <div className="relative flex h-full min-h-[166px] flex-col justify-between">
                      <div className="flex items-center justify-between">
                        <span className="rounded-full border border-[color:var(--border)] bg-[color:var(--bg3)] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[color:var(--text-40)]">
                          {active.eyebrow}
                        </span>
                        <span className="flex size-9 items-center justify-center rounded-xl text-white" style={{ background: active.accent }}>
                          <Icon className="size-4.5" aria-hidden />
                        </span>
                      </div>

                      <div className="space-y-3">
                        <div className="flex -space-x-2">
                          {['NH', 'AE', 'CS'].map((initial) => (
                            <span
                              key={initial}
                              className="flex size-9 items-center justify-center rounded-full border border-[color:var(--cosmos-base)] bg-[color:var(--bg4)] text-xs font-semibold text-[color:var(--text)]"
                            >
                              {initial}
                            </span>
                          ))}
                        </div>
                        <div>
                          <p className="text-[13px] font-semibold text-[color:var(--text)]">{active.label}</p>
                          <p className="mt-1 text-[13px] leading-relaxed text-[color:var(--text-40)]">
                            {active.eyebrow} with modules built from your product, buyers, and sales motion.
                          </p>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          {['Ramp faster', 'Close more', 'Train with clarity'].map((item) => (
                            <span
                              key={item}
                              className="rounded-xl border border-[color:var(--border)] bg-[color:var(--bg3)] px-2.5 py-2 text-[10px] font-semibold leading-tight text-[color:var(--text-subhead)]"
                            >
                              {item}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <FeatureScoreCard active={active} />

                <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--bg4)] p-4">
                  <div className="grid h-full gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl bg-[#F7F7FB] p-4 text-[#21174F]">
                      <div className="mb-4 flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#6A6297]">Report card</span>
                        <Sparkles className="size-4 text-[#4F8EF7]" aria-hidden />
                      </div>
                      <p className="text-base font-extrabold leading-tight tracking-[-0.03em]">{active.label}</p>
                      <div className="mt-4 space-y-2.5">
                        {progressItems.map((item, index) => (
                          <div key={item.label}>
                            <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-[#6A6297]">
                              <span>{item.label}</span>
                              <span>{item.value}</span>
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-[#E9E6FF]">
                              <div
                                className="h-full rounded-full transition-[width] duration-500"
                                style={{
                                  width: `${82 - index * 14}%`,
                                  background: index === 0 ? active.accent : index === 1 ? '#6FA3FF' : '#8E8E9A',
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-2xl bg-[#F7F7FB] p-4 text-[#21174F]">
                      <div className="mb-4 flex items-center gap-2">
                        <span className="flex size-7 items-center justify-center rounded-full bg-[#4F8EF7] text-white">
                          <Target className="size-3.5" aria-hidden />
                        </span>
                        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#6A6297]">Hatch next move</span>
                      </div>
                      <p className="text-[13px] font-semibold leading-relaxed">
                        {active.moduleNote}
                      </p>
                      <Link
                        href="/lp/request-demo"
                        className="mt-4 inline-flex rounded-full bg-[color:var(--brand)] px-3.5 py-2 text-xs font-bold text-white hover:bg-[color:var(--brand-hover)]"
                      >
                        See workflow
                      </Link>
                    </div>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
            <div>
              <p className="text-[clamp(1.35rem,2.4vw,2rem)] font-extrabold leading-tight tracking-[-0.035em] text-[color:var(--text)]">
                {active.title}
              </p>
              <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[color:var(--text-40)]">
                {active.description}
              </p>
              <div className="mt-4">
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-[color:var(--text-40)]">Features</p>
                <div className="flex flex-wrap gap-2 text-[13px] text-[color:var(--text-subhead)]">
                  {active.features.map((feature) => (
                    <span key={feature} className="rounded-full border border-[color:var(--border)] bg-[color:var(--bg3)] px-3 py-1">
                      {feature}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <Link
              href="/lp/request-demo"
              className="inline-flex items-center gap-2 text-sm font-bold text-[#4F8EF7] hover:underline"
            >
              Learn more
              <ChevronRight className="size-4" aria-hidden />
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}

function ArrowButton({
  label,
  children,
  onClick,
}: {
  label: string
  children: ReactNode
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex size-9 shrink-0 items-center justify-center rounded-full border border-[color:var(--border-hover)] bg-[color:var(--bg3)] text-[color:var(--text-40)] transition-colors hover:border-[color:color-mix(in_oklab,var(--brand)_45%,var(--border)_55%)] hover:text-[color:var(--brand)]"
    >
      {children}
    </button>
  )
}

function FeatureScoreCard({ active }: { active: Capability }) {
  return (
    <div className="rounded-2xl border border-[color:var(--border)] bg-[#E8EEF9] p-3 text-[#1E2740]">
      <div className="h-full rounded-2xl bg-white p-4 shadow-[0_14px_36px_rgba(43,31,92,0.12)]">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-[13px] font-bold text-[#687089]">Module snapshot</p>
            <p className="mt-1 text-lg font-extrabold tracking-[-0.03em]">{active.eyebrow}</p>
          </div>
          <span className="rounded-full bg-[#EDF3FF] px-2.5 py-1 text-xs font-extrabold text-[#4F8EF7]">Live</span>
        </div>

        <div className="space-y-3">
          {active.snapshot.map((item, index) => (
            <div key={item.label}>
              <div className="mb-1.5 flex items-center justify-between text-[13px] font-bold text-[#687089]">
                <span>{item.label}</span>
                <span>{item.value}/100</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-[#EDF1F8]">
                <div
                  className="h-full rounded-full transition-[width] duration-500"
                  style={{
                    width: `${item.value}%`,
                    background: index === 0 ? active.accent : index === 1 ? '#6FA3FF' : '#8E8E9A',
                  }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-2xl border border-[#DFE7F5] bg-[#FAFBFF] p-3">
          <div className="flex items-center gap-2">
            <FileText className="size-4 text-[#4F8EF7]" aria-hidden />
            <p className="text-sm font-extrabold">Suggested module</p>
          </div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[#687089]">
            {active.moduleNote}
          </p>
        </div>
      </div>
    </div>
  )
}
