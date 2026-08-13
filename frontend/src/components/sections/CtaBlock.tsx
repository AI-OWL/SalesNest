'use client'

import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Loader2, Pause, Play, Volume2 } from 'lucide-react'
import { BookDemoButton } from '@/components/landing/BookDemoButton'
import { VoicePoweredOrb } from '@/components/ui/voice-powered-orb'
import { fadeUp, staggerContainer, viewportOnce } from '@/lib/animations'
import { onLandingTtsStart } from '@/lib/landingTts'

type PlayState = 'idle' | 'loading' | 'playing' | 'paused' | 'error'

export function CtaBlock() {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const objectUrlRef = useRef<string | null>(null)
  const pulseRef = useRef(0)
  const [playState, setPlayState] = useState<PlayState>('idle')
  const [level, setLevel] = useState(0)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (playState !== 'playing') {
      setLevel(0.06)
      return
    }
    let raf = 0
    const tick = (t: number) => {
      // Speech-like envelope so the orb moves without Web Audio (which can mute HTML audio).
      const pulse = 0.28 + 0.42 * (0.5 + 0.5 * Math.sin(t / 140)) + 0.12 * Math.sin(t / 53)
      setLevel(Math.min(1, pulse))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    pulseRef.current = raf
    return () => cancelAnimationFrame(raf)
  }, [playState])

  useEffect(() => {
    return () => {
      audioRef.current?.pause()
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current)
    }
  }, [])

  useEffect(() => {
    return onLandingTtsStart(() => {
      audioRef.current?.pause()
      setPlayState((s) => (s === 'playing' ? 'paused' : s))
    })
  }, [])

  const toggleIntro = async () => {
    setError(null)
    const el = audioRef.current
    if (el && playState === 'playing') {
      el.pause()
      setPlayState('paused')
      return
    }
    if (el && playState === 'paused' && el.src) {
      try {
        await el.play()
        setPlayState('playing')
      } catch {
        setPlayState('error')
        setError('Could not resume audio. Try again.')
      }
      return
    }

    if (playState === 'loading') return
    setPlayState('loading')

    try {
      const res = await fetch('/api/landing/ae-intro', { cache: 'no-store' })
      if (!res.ok) {
        const body = await res.text()
        throw new Error(body.slice(0, 160) || `Intro failed (${res.status})`)
      }
      const blob = await res.blob()
      if (blob.size < 1000) {
        throw new Error('Intro audio was empty. Check the API is running.')
      }
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current)
      const url = URL.createObjectURL(blob)
      objectUrlRef.current = url

      const audio = el ?? new Audio()
      audioRef.current = audio
      audio.src = url
      audio.onended = () => setPlayState('idle')
      audio.onerror = () => {
        setPlayState('error')
        setError('Intro audio is unavailable right now.')
      }
      await audio.play()
      setPlayState('playing')
    } catch (err) {
      setPlayState('error')
      setError(err instanceof Error ? err.message : 'Could not play the intro.')
    }
  }

  const ctaClass =
    'inline-flex items-center rounded-xl border-0 bg-[#4f8ef7] px-7 py-3.5 text-[15px] font-bold text-white no-underline shadow-[0_0_0_1px_rgba(79,142,247,0.25),0_12px_40px_-12px_rgba(79,142,247,0.35)] transition-[background,box-shadow] hover:bg-[#3d7de0] hover:shadow-[0_0_0_1px_rgba(79,142,247,0.35),0_16px_48px_-8px_rgba(79,142,247,0.45)]'

  return (
    <section
      id="cta"
      className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden px-[clamp(24px,5vw,48px)] py-[clamp(5.5rem,12vh,8rem)] pb-[clamp(3.5rem,7vh,5.5rem)]"
    >
      <audio ref={audioRef} className="hidden" preload="none" />
      <div
        className="pointer-events-none absolute left-1/2 top-[42%] z-[1] h-[min(56vw,380px)] w-[min(92vw,720px)] -translate-x-1/2 -translate-y-1/2 bg-[radial-gradient(ellipse_at_center,rgba(79,142,247,0.16)_0%,rgba(79,142,247,0.04)_42%,transparent_68%)]"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 z-[1] h-[600px] w-[600px] -translate-x-1/2 -translate-y-1/2 bg-[radial-gradient(circle,rgba(79,142,247,0.1)_0%,transparent_55%)] blur-[48px]"
        aria-hidden
      />

      <div className="relative z-[2] mx-auto max-w-[720px] text-center">
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
        >
          <motion.div
            variants={fadeUp}
            className="mb-1 font-mono text-[10px] font-medium uppercase tracking-[0.32em] text-[#505058]"
          >
            Meet SalesNest
          </motion.div>
          <motion.h2
            variants={fadeUp}
            className="mt-3.5 font-display text-[clamp(28px,4.2vw,48px)] font-bold leading-[1.08] tracking-[-0.035em] text-[color:var(--text)]"
          >
            Hear how we ramp reps and lift{' '}
            <em className="not-italic text-[#4f8ef7] [font-style:italic] [text-shadow:0_0_72px_rgba(79,142,247,0.35)]">
              team productivity.
            </em>
          </motion.h2>
          <motion.p
            variants={fadeUp}
            className="mt-3 text-[clamp(14px,1.4vw,16px)] font-normal text-[color:var(--text-40)]"
          >
            Tap the orb. An account executive walks you through who we are — and how your next
            top performer is one session away.
          </motion.p>

          <motion.div variants={fadeUp} className="mt-8 flex flex-col items-center">
            <button
              type="button"
              onClick={() => void toggleIntro()}
              disabled={playState === 'loading'}
              aria-label={
                playState === 'playing'
                  ? 'Pause SalesNest intro'
                  : 'Play SalesNest intro from our account executive'
              }
              className="group relative h-[min(72vw,340px)] w-[min(72vw,340px)] cursor-pointer rounded-full border-0 bg-transparent p-0 outline-none focus-visible:ring-2 focus-visible:ring-[#4f8ef7]/70 disabled:cursor-wait"
            >
              <VoicePoweredOrb
                hue={-18}
                enableVoiceControl={false}
                externalLevel={playState === 'playing' ? Math.max(level, 0.22) : 0.06}
                className="rounded-full"
              />
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-full border border-white/15 bg-black/35 text-white backdrop-blur-sm transition-opacity group-hover:bg-black/50">
                  {playState === 'loading' ? (
                    <Loader2 className="h-6 w-6 animate-spin" aria-hidden />
                  ) : playState === 'playing' ? (
                    <Pause className="h-6 w-6" aria-hidden />
                  ) : (
                    <Play className="h-6 w-6 translate-x-0.5" aria-hidden />
                  )}
                </span>
              </span>
            </button>
            <p className="mt-3 flex items-center gap-1.5 text-[12px] text-[color:var(--text-40)]">
              <Volume2 className="h-3.5 w-3.5 text-[#4f8ef7]" aria-hidden />
              {playState === 'playing'
                ? 'Alex is speaking…'
                : playState === 'loading'
                  ? 'Preparing intro…'
                  : 'Play AE intro'}
            </p>
            {error ? <p className="mt-1 max-w-sm text-[12px] text-[#f07178]">{error}</p> : null}
          </motion.div>

          <motion.div variants={fadeUp} className="mt-8 flex justify-center">
            <motion.div
              whileHover={{ scale: 1.04, boxShadow: '0 0 48px rgba(79,142,247,0.45)' }}
              whileTap={{ scale: 0.96 }}
            >
              <BookDemoButton className={ctaClass}>Book a demo</BookDemoButton>
            </motion.div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  )
}
