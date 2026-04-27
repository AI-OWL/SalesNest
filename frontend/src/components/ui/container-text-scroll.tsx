'use client'

import React, { useEffect, useRef, useState, type ReactNode } from 'react'
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from 'framer-motion'
import { cn } from '@/lib/utils'

/** Default: 200dvh so useScroll 0→1 across ~1 viewport of scroll (see offset below). */
const DEFAULT_SCROLL_RUNWAY = 'min-h-[200dvh]'

export type ContainerTextScrollProps = {
  titleComponent: ReactNode
  children: ReactNode
  className?: string
  /**
   * Scroll runway height. Taller = longer path for the same 0→1 progress.
   * Default pairs with `useScroll` offset for ~one screen of scroll to finish the 3D beat.
   */
  scrollHeightClassName?: string
}

export function ContainerTextScroll({
  titleComponent,
  children,
  className,
  scrollHeightClassName = DEFAULT_SCROLL_RUNWAY,
}: ContainerTextScrollProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion()

  /**
   * Progress 0 = section top at viewport top; 1 = section bottom at viewport bottom.
   * With a ~200dvh tall ref, the scroll distance 0→1 is ~1× viewport (not 2× a short block).
   */
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start start', 'end end'],
  })

  const [isMobile, setIsMobile] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 768px)')
    const sync = () => setIsMobile(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  const settle = 0.3
  const p: number[] = [0, settle, 1]

  const scaleOut: number[] = reduce ? [1, 1, 1] : isMobile ? [0.86, 1, 1] : [0.9, 1, 1]
  const rotateOut: number[] = reduce ? [0, 0, 0] : [-8, 0, 0]
  const translateOut: number[] = reduce ? [0, 0, 0] : [28, 0, 0]
  const titleTranslateOut: number[] = reduce ? [0, 0, 0] : [32, -20, -28]
  const titleScaleOut: number[] = reduce ? [1, 1, 1] : [0.92, 0.99, 1]
  const titleOpacityOut: number[] = reduce ? [1, 1, 1] : [1, 0.2, 0]

  const rotate = useTransform(scrollYProgress, p, rotateOut)
  const scale = useTransform(scrollYProgress, p, scaleOut)
  const translateY = useTransform(scrollYProgress, p, translateOut)
  const titleTranslateY = useTransform(scrollYProgress, p, titleTranslateOut)
  const titleScale = useTransform(scrollYProgress, p, titleScaleOut)
  const titleOpacityKeys: number[] = reduce ? [0, 0.5, 1] : [0, settle * 0.55, settle * 0.92]
  const titleOpacity = useTransform(scrollYProgress, titleOpacityKeys, titleOpacityOut)

  return (
    <div ref={containerRef} className={cn('relative w-full', scrollHeightClassName, className)}>
      {/*
        Sticky: dashboard stays in view for the ~100dvh scroll that drives 0→1 on the 200dvh track,
        so no empty void above or below the panel during the read / settle phase.
      */}
      <div
        className={cn(
          'sticky top-0 z-10',
          'flex min-h-0 w-full items-center justify-center',
          'box-border min-h-[100dvh] max-h-[100dvh] pt-16',
          'md:pt-[4.5rem]',
          '[perspective:1200px] px-2 md:px-8 lg:px-10',
        )}
      >
        <motion.div
          style={{ translateY }}
          className="flex w-full max-w-5xl flex-col items-center justify-center"
        >
          <ScrollPreviewCard rotate={rotate} scale={scale}>
            {children}

            <motion.div
              style={{
                translateY: titleTranslateY,
                scale: titleScale,
                opacity: titleOpacity,
              }}
              className="pointer-events-none absolute inset-0 flex items-center justify-center bg-gradient-to-b from-[#0D1117]/25 via-[#0D1117]/55 to-[#0D1117]/90 px-5 text-center md:px-10"
            >
              <div className="pointer-events-auto max-w-xl">{titleComponent}</div>
            </motion.div>
          </ScrollPreviewCard>
        </motion.div>
      </div>
    </div>
  )
}

export type ScrollPreviewCardProps = {
  rotate: MotionValue<number>
  scale: MotionValue<number>
  children: ReactNode
  className?: string
}

export function ScrollPreviewCard({ rotate, scale, children, className }: ScrollPreviewCardProps) {
  return (
    <motion.div
      style={{
        rotateX: rotate,
        scale,
        transformPerspective: 1400,
        transformOrigin: '50% 90%',
        boxShadow:
          '0 0 0 1px rgba(255,255,255,0.06), 0 18px 50px rgba(0,0,0,0.45), 0 48px 90px rgba(0,0,0,0.35)',
      }}
      className={cn(
        'relative h-[min(32rem,58svh)] w-full overflow-hidden rounded-[24px] border border-white/[0.12] bg-[#121820] will-change-transform sm:h-[min(36rem,64svh)] sm:rounded-[28px] md:h-[min(40rem,68svh)] md:rounded-[32px]',
        className,
      )}
    >
      <div className="flex h-full min-h-0 w-full flex-col overflow-hidden rounded-[20px] bg-[#0D1117] sm:rounded-[24px] md:rounded-[26px]">
        {children}
      </div>
    </motion.div>
  )
}

export const Card = ScrollPreviewCard
