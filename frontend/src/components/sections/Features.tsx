'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Activity,
  BarChart3,
  Bot,
  BrainCircuit,
  Ellipsis,
  FileText,
  Link2,
  Loader2,
  Mic2,
  Pause,
  Play,
  Rocket,
  Sparkles,
  Target,
  Trophy,
  UserCog,
  Volume2,
} from 'lucide-react'
import { BookDemoButton } from '@/components/landing/BookDemoButton'
import { VoicePoweredOrb } from '@/components/ui/voice-powered-orb'
import {
  LANDING_CAPABILITIES,
  type LandingCapabilityData,
  type LandingCapabilityIconKey,
} from '@/content/landingCapabilities'
import {
  hasLandingTtsCache,
  playLandingTts,
  prefetchLandingTts,
  stopLandingTts,
} from '@/lib/landingTts'
import { cn } from '@/lib/utils'

const ICONS: Record<LandingCapabilityIconKey, typeof BrainCircuit> = {
  brain: BrainCircuit,
  sparkles: Sparkles,
  userCog: UserCog,
  rocket: Rocket,
  mic2: Mic2,
  target: Target,
  fileText: FileText,
  bot: Bot,
  barChart3: BarChart3,
  link2: Link2,
  activity: Activity,
  trophy: Trophy,
  ellipsis: Ellipsis,
}

function voicePath(id: string) {
  return `/api/landing/feature-voice/${id}`
}

export function Features() {
  const [activeIndex, setActiveIndex] = useState(0)
  const [playState, setPlayState] = useState<'idle' | 'loading' | 'playing'>('idle')
  const [level, setLevel] = useState(0.06)
  const activeRef = useRef(LANDING_CAPABILITIES[0])
  const listRef = useRef<HTMLDivElement | null>(null)
  const active = LANDING_CAPABILITIES[activeIndex]
  activeRef.current = active

  useEffect(() => {
    let cancelled = false
    void (async () => {
      for (const item of LANDING_CAPABILITIES) {
        if (cancelled) return
        await prefetchLandingTts(voicePath(item.id))
      }
    })()
    return () => {
      cancelled = true
      stopLandingTts()
    }
  }, [])

  useEffect(() => {
    const root = listRef.current
    const el = root?.querySelector<HTMLElement>(`[data-feature-index="${activeIndex}"]`)
    if (!root || !el) return
    const nextTop = el.offsetTop - root.clientHeight / 2 + el.offsetHeight / 2
    root.scrollTo({ top: Math.max(0, nextTop), behavior: 'smooth' })
  }, [activeIndex])

  useEffect(() => {
    if (playState !== 'playing') {
      setLevel(0.06)
      return
    }
    let raf = 0
    const tick = (t: number) => {
      setLevel(0.22 + 0.38 * (0.5 + 0.5 * Math.sin(t / 140)))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playState])

  const speak = useCallback(async (item: LandingCapabilityData) => {
    const path = voicePath(item.id)
    setPlayState(hasLandingTtsCache(path) ? 'playing' : 'loading')
    try {
      await prefetchLandingTts(path)
      if (activeRef.current.id !== item.id) return
      const audio = await playLandingTts(path)
      setPlayState('playing')
      audio.addEventListener(
        'ended',
        () => {
          if (activeRef.current.id === item.id) setPlayState('idle')
        },
        { once: true },
      )
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      setPlayState('idle')
    }
  }, [])

  const toggle = () => {
    if (playState === 'playing' || playState === 'loading') {
      stopLandingTts()
      setPlayState('idle')
      return
    }
    void speak(active)
  }

  const select = (index: number) => {
    if (index === activeIndex) {
      toggle()
      return
    }
    setActiveIndex(index)
    void speak(LANDING_CAPABILITIES[index])
  }

  const status =
    playState === 'playing'
      ? 'Alex is walking you through this'
      : playState === 'loading'
        ? 'Cueing Alex'
        : 'About forty five seconds. Then book the demo.'

  return (
    <section
      id="features"
      className="relative overflow-x-clip px-[clamp(24px,5vw,48px)] py-[clamp(3.5rem,8vh,5.5rem)]"
    >
      <div className="relative z-[1] mx-auto w-full max-w-6xl">
        <div className="mb-8 max-w-xl">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.32em] text-[#4f8ef7]">
            Capabilities
          </p>
          <h2 className="mt-3 font-display text-[clamp(28px,4vw,44px)] font-bold tracking-[-0.035em] text-[color:var(--text)]">
            How it{' '}
            <em className="not-italic text-[#4f8ef7] [font-style:italic]">helps your team</em>
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-[color:var(--text-40)]">
            Pick a feature. Hear Alex explain it. Book the walkthrough.
          </p>
        </div>

        <div className="grid overflow-hidden rounded-3xl border border-[color:var(--line2)] bg-[color:var(--s2)] md:h-[440px] md:grid-cols-[minmax(300px,0.4fr)_minmax(0,1fr)]">
          <nav
            aria-label="Features"
            className="relative min-h-0 border-b border-[color:var(--line2)] md:border-b-0 md:border-r"
          >
            <div
              ref={listRef}
              className="sn-scrollbar-none h-[200px] overflow-y-auto overscroll-contain py-2 md:h-[440px]"
            >
              {LANDING_CAPABILITIES.map((item, index) => {
                const TabIcon = ICONS[item.iconKey]
                const selected = index === activeIndex
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-feature-index={index}
                    onClick={() => select(index)}
                    className={cn(
                      'flex w-full items-center gap-3.5 px-5 py-3 text-left transition-colors',
                      selected
                        ? 'bg-[#4f8ef7]/[0.10] text-[color:var(--text)] shadow-[inset_3px_0_0_#4f8ef7]'
                        : 'text-[color:var(--text-60)] hover:bg-white/[0.03] hover:text-[color:var(--text)]',
                    )}
                  >
                    <TabIcon
                      className={cn(
                        'h-[18px] w-[18px] shrink-0',
                        selected ? 'text-[#4f8ef7]' : 'text-[color:var(--text-40)]',
                      )}
                    />
                    <span className="text-[16px] font-medium leading-snug tracking-[-0.01em]">{item.label}</span>
                  </button>
                )
              })}
            </div>
          </nav>

          <div className="grid min-h-[380px] grid-rows-[auto_minmax(0,1fr)_auto] px-6 pb-6 pt-5 sm:px-8 md:min-h-0 md:h-[440px]">
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--text)]">
                {active.label}
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-[color:var(--text-40)]">
                <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#4f8ef7]" />
                {status}
              </p>
            </div>

            <div className="grid min-h-0 place-items-center overflow-hidden py-2">
              <button
                type="button"
                onClick={toggle}
                aria-label={playState === 'playing' ? 'Pause explanation' : 'Hear Alex explain this feature'}
                className="relative h-[156px] w-[156px] overflow-hidden rounded-full border-0 bg-transparent p-0 sm:h-[172px] sm:w-[172px]"
              >
                <VoicePoweredOrb
                  hue={-18}
                  enableVoiceControl={false}
                  externalLevel={playState === 'playing' ? level : 0.06}
                  className="rounded-full"
                />
                <span className="pointer-events-none absolute inset-0 grid place-items-center">
                  <span className="grid h-12 w-12 place-items-center rounded-full border border-white/15 bg-black/40 text-white backdrop-blur-sm">
                    {playState === 'loading' ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : playState === 'playing' ? (
                      <Pause className="h-5 w-5" />
                    ) : (
                      <Play className="h-5 w-5 translate-x-0.5" />
                    )}
                  </span>
                </span>
              </button>
            </div>

            <div className="flex flex-col items-center gap-4 pt-2">
              <p className="max-w-md text-center text-[13px] leading-relaxed text-[color:var(--text-60)]">
                {active.story}
              </p>
              <BookDemoButton className="inline-flex shrink-0 items-center rounded-xl bg-[#4f8ef7] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#3d7de0]">
                Book a demo
              </BookDemoButton>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
