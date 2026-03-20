'use client'

import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

const LEVELS = {
  1: { name: 'Receptive', color: '#3B82F6', bg: 'rgba(59,130,246,0.15)' },
  2: { name: 'Neutral',   color: '#22C55E', bg: 'rgba(34,197,94,0.15)' },
  3: { name: 'Skeptical', color: '#F59E0B', bg: 'rgba(245,158,11,0.15)' },
  4: { name: 'Resistant', color: '#F97316', bg: 'rgba(249,115,22,0.15)' },
  5: { name: 'Hostile',   color: '#EF4444', bg: 'rgba(239,68,68,0.15)' },
}

interface Props {
  level: 1 | 2 | 3 | 4 | 5
  showLabel?: boolean
  size?: 'sm' | 'md'
}

export function DifficultyBadge({ level, showLabel = true, size = 'md' }: Props) {
  const [prev, setPrev] = useState(level)
  const [animating, setAnimating] = useState(false)
  const info = LEVELS[level] || LEVELS[2]

  useEffect(() => {
    if (level !== prev) {
      setAnimating(true)
      const t = setTimeout(() => {
        setPrev(level)
        setAnimating(false)
      }, 400)
      return () => clearTimeout(t)
    }
  }, [level, prev])

  const px = size === 'sm' ? 'px-2 py-0.5' : 'px-3 py-1'
  const text = size === 'sm' ? 'text-[10px]' : 'text-xs'

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={level}
        initial={{ opacity: 0, scale: 0.85 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.85 }}
        transition={{ duration: 0.3, ease: [0.34, 1.56, 0.64, 1] }}
        className={`inline-flex items-center gap-1.5 rounded-full font-semibold ${px} ${text}`}
        style={{ background: info.bg, color: info.color, border: `1px solid ${info.color}40` }}
      >
        <span className="w-1.5 h-1.5 rounded-full" style={{ background: info.color }} />
        {showLabel && info.name}
        <span className="opacity-60">L{level}</span>
      </motion.div>
    </AnimatePresence>
  )
}
