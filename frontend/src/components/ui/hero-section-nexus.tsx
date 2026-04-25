'use client'

/**
 * SalesNest “Nexus” hero: dot canvas, staged motion, rotating headline, shiny pill,
 * CTAs + integrations. First viewport = badge → headline → sub → CTAs → works-with.
 * Page chrome (nav) lives in `CosmosLandingPage` via `LandingNav`.
 */

import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  forwardRef,
  type ReactNode,
} from 'react'
import {
  motion,
  AnimatePresence,
  type Transition,
  type VariantLabels,
  type Target,
  type TargetAndTransition,
  type Variants,
} from 'framer-motion'
import { Mail } from 'lucide-react'
import { cn } from '@/lib/utils'

const ACCENT = '#2DD4BF'
const BG = '#0D1117'

interface RotatingTextRef {
  next: () => void
  previous: () => void
  jumpTo: (index: number) => void
  reset: () => void
}

interface RotatingTextProps
  extends Omit<
    React.ComponentPropsWithoutRef<typeof motion.span>,
    'children' | 'transition' | 'initial' | 'animate' | 'exit'
  > {
  texts: string[]
  transition?: Transition
  initial?: boolean | Target | VariantLabels
  animate?: boolean | VariantLabels | TargetAndTransition
  exit?: Target | VariantLabels
  animatePresenceMode?: 'sync' | 'wait'
  animatePresenceInitial?: boolean
  rotationInterval?: number
  staggerDuration?: number
  staggerFrom?: 'first' | 'last' | 'center' | 'random' | number
  loop?: boolean
  auto?: boolean
  splitBy?: 'characters' | 'words' | 'lines' | string
  onNext?: (index: number) => void
  mainClassName?: string
  splitLevelClassName?: string
  elementLevelClassName?: string
}

const RotatingText = forwardRef<RotatingTextRef, RotatingTextProps>(
  (
    {
      texts,
      transition = { type: 'spring', damping: 25, stiffness: 300 },
      initial = { y: '100%', opacity: 0 },
      animate = { y: 0, opacity: 1 },
      exit = { y: '-120%', opacity: 0 },
      animatePresenceMode = 'wait',
      animatePresenceInitial = false,
      rotationInterval = 2200,
      staggerDuration = 0.01,
      staggerFrom = 'last',
      loop = true,
      auto = true,
      splitBy = 'characters',
      onNext,
      mainClassName,
      splitLevelClassName,
      elementLevelClassName,
      ...rest
    },
    ref,
  ) => {
    const [currentTextIndex, setCurrentTextIndex] = useState(0)

    const splitIntoCharacters = (text: string): string[] => {
      if (typeof Intl !== 'undefined' && Intl.Segmenter) {
        try {
          const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' })
          return Array.from(segmenter.segment(text), (s) => s.segment)
        } catch {
          return text.split('')
        }
      }
      return text.split('')
    }

    const elements = useMemo(() => {
      const currentText = texts[currentTextIndex] ?? ''
      if (splitBy === 'characters') {
        const words = currentText.split(/(\s+)/)
        let charCount = 0
        return words
          .filter((part) => part.length > 0)
          .map((part) => {
            const isSpace = /^\s+$/.test(part)
            const chars = isSpace ? [part] : splitIntoCharacters(part)
            const startIndex = charCount
            charCount += chars.length
            return { characters: chars, isSpace, startIndex }
          })
      }
      if (splitBy === 'words') {
        return currentText
          .split(/(\s+)/)
          .filter((word) => word.length > 0)
          .map((word, i) => ({
            characters: [word],
            isSpace: /^\s+$/.test(word),
            startIndex: i,
          }))
      }
      if (splitBy === 'lines') {
        return currentText.split('\n').map((line, i) => ({
          characters: [line],
          isSpace: false,
          startIndex: i,
        }))
      }
      return currentText.split(splitBy).map((part, i) => ({
        characters: [part],
        isSpace: false,
        startIndex: i,
      }))
    }, [texts, currentTextIndex, splitBy])

    const totalElements = useMemo(() => elements.reduce((sum, el) => sum + el.characters.length, 0), [elements])

    const getStaggerDelay = useCallback(
      (index: number, total: number): number => {
        if (total <= 1 || !staggerDuration) return 0
        const stagger = staggerDuration
        switch (staggerFrom) {
          case 'first':
            return index * stagger
          case 'last':
            return (total - 1 - index) * stagger
          case 'center': {
            const center = (total - 1) / 2
            return Math.abs(center - index) * stagger
          }
          case 'random':
            return Math.random() * (total - 1) * stagger
          default:
            if (typeof staggerFrom === 'number') {
              const fromIndex = Math.max(0, Math.min(staggerFrom, total - 1))
              return Math.abs(fromIndex - index) * stagger
            }
            return index * stagger
        }
      },
      [staggerFrom, staggerDuration],
    )

    const handleIndexChange = useCallback(
      (newIndex: number) => {
        setCurrentTextIndex(newIndex)
        onNext?.(newIndex)
      },
      [onNext],
    )

    const next = useCallback(() => {
      const nextIndex =
        currentTextIndex === texts.length - 1 ? (loop ? 0 : currentTextIndex) : currentTextIndex + 1
      if (nextIndex !== currentTextIndex) handleIndexChange(nextIndex)
    }, [currentTextIndex, texts.length, loop, handleIndexChange])

    const previous = useCallback(() => {
      const prevIndex =
        currentTextIndex === 0 ? (loop ? texts.length - 1 : currentTextIndex) : currentTextIndex - 1
      if (prevIndex !== currentTextIndex) handleIndexChange(prevIndex)
    }, [currentTextIndex, texts.length, loop, handleIndexChange])

    const jumpTo = useCallback(
      (index: number) => {
        const validIndex = Math.max(0, Math.min(index, texts.length - 1))
        if (validIndex !== currentTextIndex) handleIndexChange(validIndex)
      },
      [texts.length, currentTextIndex, handleIndexChange],
    )

    const reset = useCallback(() => {
      if (currentTextIndex !== 0) handleIndexChange(0)
    }, [currentTextIndex, handleIndexChange])

    useImperativeHandle(ref, () => ({ next, previous, jumpTo, reset }), [next, previous, jumpTo, reset])

    useEffect(() => {
      if (!auto || texts.length <= 1) return
      const intervalId = window.setInterval(next, rotationInterval)
      return () => window.clearInterval(intervalId)
    }, [next, rotationInterval, auto, texts.length])

    return (
      <motion.span
        className={cn('relative inline-flex flex-wrap whitespace-pre-wrap pb-[10px] align-bottom', mainClassName)}
        layout
        {...rest}
      >
        <span className="sr-only">{texts[currentTextIndex]}</span>
        <AnimatePresence mode={animatePresenceMode} initial={animatePresenceInitial}>
          <motion.div
            key={currentTextIndex}
            className={cn(
              'relative inline-flex flex-wrap',
              splitBy === 'lines' ? 'w-full flex-col items-start' : 'flex-row items-baseline',
            )}
            layout
            aria-hidden
          >
            {elements.map((elementObj, elementIndex) => (
              <span
                key={elementIndex}
                className={cn('inline-flex', splitBy === 'lines' ? 'w-full' : '', splitLevelClassName)}
                style={{ whiteSpace: 'pre' }}
              >
                {elementObj.characters.map((char, charIndex) => {
                  const globalIndex = elementObj.startIndex + charIndex
                  return (
                    <motion.span
                      key={`${char}-${charIndex}-${elementIndex}`}
                      initial={initial}
                      animate={animate}
                      exit={exit}
                      transition={{
                        ...transition,
                        delay: getStaggerDelay(globalIndex, totalElements),
                      }}
                      className={cn('inline-block leading-none tracking-tight', elementLevelClassName)}
                    >
                      {char === ' ' ? '\u00A0' : char}
                    </motion.span>
                  )
                })}
              </span>
            ))}
          </motion.div>
        </AnimatePresence>
      </motion.span>
    )
  },
)
RotatingText.displayName = 'RotatingText'

function ShinyText({ text, className = '' }: { text: string; className?: string }) {
  return (
    <span className={cn('relative inline-block overflow-hidden', className)}>
      {text}
      <span
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.28), transparent)',
        }}
        aria-hidden
      >
        <span className="sn-nexus-shine-sweep absolute inset-0 block h-full w-full" />
      </span>
    </span>
  )
}

/** Slack mark — four brand quadrants */
function SlackGlyph({ className }: { className?: string }) {
  return (
    <span
      className={cn('inline-grid h-[18px] w-[18px] shrink-0 grid-cols-2 gap-px rounded-sm overflow-hidden', className)}
      aria-hidden
    >
      <span className="bg-[#E01E5A]" />
      <span className="bg-[#36C5F0]" />
      <span className="bg-[#2EB67D]" />
      <span className="bg-[#ECB22E]" />
    </span>
  )
}

function TeamsGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={18} height={18} aria-hidden className={cn('shrink-0', className)}>
      <path
        fill="#5059C9"
        d="M19.5 8.25h-2.25V6a2.25 2.25 0 1 0-4.5 0v2.25H12A1.5 1.5 0 0 0 10.5 9.75v7.5A1.5 1.5 0 0 0 12 18.75h7.5a1.5 1.5 0 0 0 1.5-1.5v-7.5a1.5 1.5 0 0 0-1.5-1.5z"
      />
      <circle cx="16.5" cy="5.25" r="2.25" fill="#5059C9" />
      <path
        fill="#7B83EB"
        d="M10.5 9h-3C6.12 9 5 10.12 5 11.5v6C5 18.88 6.12 20 7.5 20h4.5V9.75A.75.75 0 0 0 11.25 9h-.75z"
      />
      <circle cx="7.5" cy="6" r="2.5" fill="#7B83EB" />
    </svg>
  )
}

function DiscordGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={18} height={18} aria-hidden className={cn('shrink-0', className)}>
      <path
        fill="#5865F2"
        d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.331c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.419 0 1.334-.956 2.419-2.157 2.419zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.419 0 1.334-.946 2.419-2.157 2.419z"
      />
    </svg>
  )
}

function worksWithItems(): { label: string; icon: ReactNode }[] {
  return [
    { label: 'Slack', icon: <SlackGlyph /> },
    { label: 'Microsoft Teams', icon: <TeamsGlyph /> },
    { label: 'Discord', icon: <DiscordGlyph /> },
    {
      label: 'Email',
      icon: <Mail className="h-[18px] w-[18px] shrink-0 text-gray-400" strokeWidth={1.75} aria-hidden />,
    },
  ]
}

interface Dot {
  x: number
  y: number
  baseColor: string
  targetOpacity: number
  currentOpacity: number
  opacitySpeed: number
  baseRadius: number
  currentRadius: number
}

export type NexusHeroProps = {
  className?: string
  /** Optional CTAs rendered after the trial line (e.g. SalesNestHeroFooter). */
  footer?: ReactNode
}

const LANDING_NAV_OFFSET_PX = 64

export function NexusHero({ className, footer }: NexusHeroProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animationFrameId = useRef<number | null>(null)

  const dotsRef = useRef<Dot[]>([])
  const gridRef = useRef<Record<string, number[]>>({})
  const canvasSizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 })
  const mousePositionRef = useRef<{ x: number | null; y: number | null }>({ x: null, y: null })

  const DOT_SPACING = 25
  const BASE_OPACITY_MIN = 0.4
  const BASE_OPACITY_MAX = 0.5
  const BASE_RADIUS = 1
  const INTERACTION_RADIUS = 150
  const INTERACTION_RADIUS_SQ = INTERACTION_RADIUS * INTERACTION_RADIUS
  const OPACITY_BOOST = 0.6
  const RADIUS_BOOST = 2.5
  const GRID_CELL_SIZE = Math.max(50, Math.floor(INTERACTION_RADIUS / 1.5))

  const handleMouseMove = useCallback((event: globalThis.MouseEvent) => {
    const canvas = canvasRef.current
    if (!canvas) {
      mousePositionRef.current = { x: null, y: null }
      return
    }
    const rect = canvas.getBoundingClientRect()
    mousePositionRef.current = {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    }
  }, [])

  const createDots = useCallback(() => {
    const { width, height } = canvasSizeRef.current
    if (width === 0 || height === 0) return

    const newDots: Dot[] = []
    const newGrid: Record<string, number[]> = {}
    const cols = Math.ceil(width / DOT_SPACING)
    const rows = Math.ceil(height / DOT_SPACING)

    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const x = i * DOT_SPACING + DOT_SPACING / 2
        const y = j * DOT_SPACING + DOT_SPACING / 2
        const cellX = Math.floor(x / GRID_CELL_SIZE)
        const cellY = Math.floor(y / GRID_CELL_SIZE)
        const cellKey = `${cellX}_${cellY}`
        if (!newGrid[cellKey]) newGrid[cellKey] = []
        const dotIndex = newDots.length
        newGrid[cellKey].push(dotIndex)
        const baseOpacity = Math.random() * (BASE_OPACITY_MAX - BASE_OPACITY_MIN) + BASE_OPACITY_MIN
        newDots.push({
          x,
          y,
          baseColor: `rgba(45, 212, 191, ${BASE_OPACITY_MAX})`,
          targetOpacity: baseOpacity,
          currentOpacity: baseOpacity,
          opacitySpeed: Math.random() * 0.005 + 0.002,
          baseRadius: BASE_RADIUS,
          currentRadius: BASE_RADIUS,
        })
      }
    }
    dotsRef.current = newDots
    gridRef.current = newGrid
  }, [DOT_SPACING, GRID_CELL_SIZE, BASE_OPACITY_MIN, BASE_OPACITY_MAX, BASE_RADIUS])

  const handleResize = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const container = canvas.parentElement
    const width = container ? container.clientWidth : window.innerWidth
    const height = container ? container.clientHeight : window.innerHeight
    if (
      canvas.width !== width ||
      canvas.height !== height ||
      canvasSizeRef.current.width !== width ||
      canvasSizeRef.current.height !== height
    ) {
      canvas.width = width
      canvas.height = height
      canvasSizeRef.current = { width, height }
      createDots()
    }
  }, [createDots])

  const animateDots = useCallback(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    const dots = dotsRef.current
    const grid = gridRef.current
    const { width, height } = canvasSizeRef.current
    const { x: mouseX, y: mouseY } = mousePositionRef.current

    if (!ctx || !dots || !grid || width === 0 || height === 0) {
      animationFrameId.current = requestAnimationFrame(animateDots)
      return
    }

    ctx.clearRect(0, 0, width, height)
    const activeDotIndices = new Set<number>()
    if (mouseX !== null && mouseY !== null) {
      const mouseCellX = Math.floor(mouseX / GRID_CELL_SIZE)
      const mouseCellY = Math.floor(mouseY / GRID_CELL_SIZE)
      const searchRadius = Math.ceil(INTERACTION_RADIUS / GRID_CELL_SIZE)
      for (let i = -searchRadius; i <= searchRadius; i++) {
        for (let j = -searchRadius; j <= searchRadius; j++) {
          const cellKey = `${mouseCellX + i}_${mouseCellY + j}`
          grid[cellKey]?.forEach((dotIndex) => activeDotIndices.add(dotIndex))
        }
      }
    }

    dots.forEach((dot, index) => {
      dot.currentOpacity += dot.opacitySpeed
      if (dot.currentOpacity >= dot.targetOpacity || dot.currentOpacity <= BASE_OPACITY_MIN) {
        dot.opacitySpeed = -dot.opacitySpeed
        dot.currentOpacity = Math.max(BASE_OPACITY_MIN, Math.min(dot.currentOpacity, BASE_OPACITY_MAX))
        dot.targetOpacity = Math.random() * (BASE_OPACITY_MAX - BASE_OPACITY_MIN) + BASE_OPACITY_MIN
      }

      let interactionFactor = 0
      dot.currentRadius = dot.baseRadius
      if (mouseX !== null && mouseY !== null && activeDotIndices.has(index)) {
        const dx = dot.x - mouseX
        const dy = dot.y - mouseY
        const distSq = dx * dx + dy * dy
        if (distSq < INTERACTION_RADIUS_SQ) {
          const distance = Math.sqrt(distSq)
          interactionFactor = Math.max(0, 1 - distance / INTERACTION_RADIUS)
          interactionFactor *= interactionFactor
        }
      }
      const finalOpacity = Math.min(1, dot.currentOpacity + interactionFactor * OPACITY_BOOST)
      dot.currentRadius = dot.baseRadius + interactionFactor * RADIUS_BOOST
      const colorMatch = dot.baseColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/)
      const r = colorMatch ? colorMatch[1] : '45'
      const g = colorMatch ? colorMatch[2] : '212'
      const b = colorMatch ? colorMatch[3] : '191'
      ctx.beginPath()
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${finalOpacity.toFixed(3)})`
      ctx.arc(dot.x, dot.y, dot.currentRadius, 0, Math.PI * 2)
      ctx.fill()
    })
    animationFrameId.current = requestAnimationFrame(animateDots)
  }, [GRID_CELL_SIZE, INTERACTION_RADIUS, INTERACTION_RADIUS_SQ, OPACITY_BOOST, RADIUS_BOOST, BASE_OPACITY_MIN, BASE_OPACITY_MAX])

  useEffect(() => {
    handleResize()
    const handleMouseLeave = () => {
      mousePositionRef.current = { x: null, y: null }
    }
    window.addEventListener('mousemove', handleMouseMove, { passive: true })
    window.addEventListener('resize', handleResize)
    document.documentElement.addEventListener('mouseleave', handleMouseLeave)
    animationFrameId.current = requestAnimationFrame(animateDots)
    return () => {
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('mousemove', handleMouseMove)
      document.documentElement.removeEventListener('mouseleave', handleMouseLeave)
      if (animationFrameId.current) cancelAnimationFrame(animationFrameId.current)
    }
  }, [handleResize, handleMouseMove, animateDots])

  const contentDelay = 0.3
  const step = 0.1
  const bannerVariants: Variants = {
    hidden: { opacity: 0, y: -10 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.4, delay: contentDelay } },
  }
  const headlineVariants: Variants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { duration: 0.5, delay: contentDelay + step } },
  }
  const subHeadlineVariants: Variants = {
    hidden: { opacity: 0, y: 10 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.5, delay: contentDelay + step * 2 } },
  }
  const footerVariants: Variants = {
    hidden: { opacity: 0, y: 12 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.5, delay: contentDelay + step * 3 } },
  }
  const worksWithVariants: Variants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { duration: 0.5, delay: contentDelay + step * 4 } },
  }

  return (
    <div
      className={cn('relative flex min-h-[100dvh] flex-col overflow-x-hidden bg-[#0D1117] pt-16 text-gray-300', className)}
      style={{ backgroundColor: BG }}
    >
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-0 opacity-80" aria-hidden />
      <div
        className="pointer-events-none absolute inset-0 z-[1]"
        style={{
          background:
            'linear-gradient(to bottom, transparent 0%, #0D1117 88%), radial-gradient(ellipse at center, transparent 38%, #0D1117 94%)',
        }}
        aria-hidden
      />

      <main
        className="relative z-10 flex flex-1 flex-col justify-start px-4 pb-6 pt-6 text-center sm:px-8 sm:pb-8 sm:pt-8 lg:px-12"
        style={{ minHeight: `calc(100dvh - ${LANDING_NAV_OFFSET_PX}px)` }}
      >
        <div className="mx-auto w-full max-w-[min(100%,144rem)] xl:max-w-[min(100%,160rem)] 2xl:max-w-[min(100%,180rem)]">
          <motion.div variants={bannerVariants} initial="hidden" animate="visible" className="mb-7">
            <ShinyText
              text="Automated onboarding — milestones, handoffs, and calm ops"
              className="cursor-default rounded-full border border-gray-700/80 bg-[#151922] px-5 py-1.5 text-sm font-medium text-[#2DD4BF] sm:text-base"
            />
          </motion.div>

          <motion.h1
            variants={headlineVariants}
            initial="hidden"
            animate="visible"
            className="relative z-[1] mx-auto mb-5 w-full max-w-[min(100%,192rem)] text-[clamp(3.25rem,11vw,5.5rem)] font-semibold leading-[1.04] tracking-[-0.03em] text-white sm:text-[clamp(3.75rem,10vw,6.25rem)] md:text-[clamp(4.25rem,9vw,7rem)] lg:text-[clamp(5rem,8vw,8rem)] xl:text-[clamp(5.5rem,7.5vw,9rem)] 2xl:text-[clamp(6.25rem,7vw,10.5rem)]"
          >
            <span
              className="pointer-events-none absolute left-1/2 top-1/2 z-0 h-[min(52vw,56rem)] w-[min(92vw,96rem)] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-[0.14] blur-[100px]"
              style={{
                background: `radial-gradient(ellipse at center, ${ACCENT} 0%, transparent 68%)`,
              }}
              aria-hidden
            />
            <span className="relative z-[1]">Deliver collaborative</span>
            <br />
            <span className="relative z-[1] inline-block h-[1.1em] min-h-[1.05em] overflow-hidden align-bottom">
              <RotatingText
                texts={['Onboarding', 'Enablement', 'Ramp', 'Training', 'Success']}
                mainClassName="mx-1"
                style={{ color: ACCENT }}
                staggerFrom="last"
                initial={{ y: '-100%', opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: '110%', opacity: 0 }}
                staggerDuration={0.01}
                transition={{ type: 'spring', damping: 18, stiffness: 250 }}
                rotationInterval={2200}
                splitBy="characters"
                auto
                loop
              />
            </span>
          </motion.h1>

          <motion.p
            variants={subHeadlineVariants}
            initial="hidden"
            animate="visible"
            className="mx-auto mb-10 max-w-4xl text-sm font-normal leading-relaxed text-gray-500 sm:text-base md:text-lg lg:max-w-6xl lg:text-xl"
          >
            Pre-training, go-live, and post-training in one place — exec-ready visibility without the spreadsheet
            sprawl.
          </motion.p>

          {footer ? (
            <motion.div
              variants={footerVariants}
              initial="hidden"
              animate="visible"
              className="mb-6 flex flex-wrap items-center justify-center gap-4 md:mb-8 md:gap-5"
            >
              {footer}
            </motion.div>
          ) : null}

          <motion.div
            variants={worksWithVariants}
            initial="hidden"
            animate="visible"
            className="flex flex-col items-center justify-center space-y-3 pb-2 md:space-y-4 md:pb-4"
          >
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-gray-500">Works with</span>
            <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-4 text-base text-gray-200 md:text-lg">
              {worksWithItems().map(({ label, icon }) => (
                <span key={label} className="inline-flex items-center gap-2.5 whitespace-nowrap">
                  {icon}
                  <span>{label}</span>
                </span>
              ))}
              <span className="inline-flex items-center gap-2 font-semibold uppercase tracking-wide text-gray-400">
                And more
              </span>
            </div>
          </motion.div>
        </div>
      </main>
    </div>
  )
}

export default NexusHero
