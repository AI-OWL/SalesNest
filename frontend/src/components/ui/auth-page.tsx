'use client'

import * as React from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { cn } from '@/lib/utils'

/**
 * Subtle animated curves for auth / marketing panels — calm, professional.
 * Respects `prefers-reduced-motion` (static strokes).
 */
export function AuthFloatingPaths({ className }: { className?: string }) {
  const reduceMotion = useReducedMotion()

  const paths = React.useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => ({
        id: i,
        d: `M-${380 - i * 5 * 1} -${189 + i * 6}C-${380 - i * 5 * 1} -${189 + i * 6} -${312 - i * 5 * 1} ${216 - i * 6} ${
          152 - i * 5 * 1
        } ${343 - i * 6}C${616 - i * 5 * 1} ${470 - i * 6} ${684 - i * 5 * 1} ${875 - i * 6} ${684 - i * 5 * 1} ${
          875 - i * 6
        }`,
        width: 0.35 + i * 0.04,
        duration: 16 + (i % 8) * 2.5,
      })),
    [],
  )

  return (
    <div className={cn('pointer-events-none absolute inset-0', className)}>
      <svg className="h-full w-full text-teal-400/25 dark:text-teal-300/20" viewBox="0 0 696 316" fill="none" aria-hidden>
        <title>Background</title>
        {paths.map((path) => (
          <motion.path
            key={path.id}
            d={path.d}
            stroke="currentColor"
            strokeWidth={path.width}
            strokeOpacity={0.06 + path.id * 0.012}
            initial={reduceMotion ? { pathLength: 1, opacity: 0.12 } : { pathLength: 0.2, opacity: 0.2 }}
            animate={
              reduceMotion
                ? { pathLength: 1, opacity: 0.1 }
                : {
                    pathLength: [0.15, 1, 0.15],
                    opacity: [0.12, 0.28, 0.12],
                  }
            }
            transition={{
              duration: path.duration,
              repeat: reduceMotion ? 0 : Infinity,
              ease: 'linear',
            }}
          />
        ))}
      </svg>
    </div>
  )
}

export function AuthEmailSeparator({ label = 'or use work email' }: { label?: string }) {
  return (
    <div className="flex w-full items-center gap-3 py-1">
      <div className="h-px flex-1 bg-border" />
      <span className="shrink-0 text-xs font-medium text-muted-foreground">{label}</span>
      <div className="h-px flex-1 bg-border" />
    </div>
  )
}

export function AuthGoogleGlyph(props: React.ComponentProps<'svg'>) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden {...props}>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  )
}
