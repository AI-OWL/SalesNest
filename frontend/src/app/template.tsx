'use client'

/**
 * template.tsx — re-renders on every route change (unlike layout.tsx),
 * which is exactly what we need for per-page transition animations.
 */

import { motion } from 'framer-motion'

export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -5 }}
      transition={{
        duration: 0.22,
        ease: [0.4, 0, 0.2, 1],
      }}
      style={{ height: '100%', width: '100%' }}
    >
      {children}
    </motion.div>
  )
}
