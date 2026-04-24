'use client'

import { useEffect, useRef } from 'react'

export function ScrollProgress() {
  const barRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const bar = barRef.current
    if (!bar) return
    const onScroll = () => {
      const max = document.body.scrollHeight - window.innerHeight
      const pct = max > 0 ? window.scrollY / max : 0
      bar.style.transform = `scaleX(${Math.min(1, Math.max(0, pct))})`
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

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
