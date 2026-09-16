'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'

/** Smoothly animates container height when children resize (filter popovers). */
export function AnimateChangeInHeight({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [height, setHeight] = useState<number | 'auto'>('auto')

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const resizeObserver = new ResizeObserver((entries) => {
      const observedHeight = entries[0]?.contentRect.height
      if (observedHeight != null) setHeight(observedHeight)
    })

    resizeObserver.observe(el)
    return () => resizeObserver.disconnect()
  }, [])

  return (
    <motion.div
      className={cn('overflow-hidden', className)}
      style={{ height }}
      animate={{ height }}
      transition={{ duration: 0.12, ease: 'easeInOut' }}
    >
      <div ref={containerRef}>{children}</div>
    </motion.div>
  )
}
