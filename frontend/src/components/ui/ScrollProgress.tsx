'use client'

import { useLayoutEffect, useRef, type RefObject } from 'react'

type ScrollProgressProps = {
  /** When set, progress follows this scroll container (e.g. snap viewport) */
  scrollRootRef?: RefObject<HTMLElement | null>
}

export function ScrollProgress({ scrollRootRef }: ScrollProgressProps) {
  const barRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const bar = barRef.current
    if (!bar) return

    const root = scrollRootRef?.current ?? null

    const onScroll = () => {
      if (root) {
        const max = root.scrollHeight - root.clientHeight
        const pct = max > 0 ? root.scrollTop / max : 0
        bar.style.transform = `scaleX(${Math.min(1, Math.max(0, pct))})`
      } else {
        const max = document.body.scrollHeight - window.innerHeight
        const pct = max > 0 ? window.scrollY / max : 0
        bar.style.transform = `scaleX(${Math.min(1, Math.max(0, pct))})`
      }
    }

    onScroll()
    const target: HTMLElement | Window = root ?? window
    target.addEventListener('scroll', onScroll, { passive: true })
    return () => target.removeEventListener('scroll', onScroll)
  }, [scrollRootRef])

  return (
    <div
      ref={barRef}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        height: 2,
        width: '100%',
        background: 'linear-gradient(90deg, var(--teal), var(--purple))',
        transformOrigin: 'left',
        transform: 'scaleX(0)',
        zIndex: 9999,
        transition: 'transform 0.08s linear',
      }}
    />
  )
}
