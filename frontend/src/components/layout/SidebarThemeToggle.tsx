'use client'

import { useEffect, useState } from 'react'
import { useTheme } from 'next-themes'
import { Moon, Sun } from 'lucide-react'
import { cn } from '@/lib/utils'
import { patchAppearancePrefs } from '@/lib/appearance/applyAppearance'

type SidebarThemeToggleProps = {
  collapsed?: boolean
  className?: string
}

/**
 * Compact light/dark control for the app sidebar footer.
 * Expanded: segmented pill. Collapsed: single icon matching logout affordance.
 */
export function SidebarThemeToggle({ collapsed = false, className }: SidebarThemeToggleProps) {
  const { resolvedTheme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  const pick = (mode: 'light' | 'dark') => {
    setTheme(mode)
    patchAppearancePrefs({ theme: mode })
  }

  if (!mounted) {
    return (
      <div
        className={cn(
          'sn-sidebar__theme-toggle sn-sidebar__theme-toggle--skeleton',
          collapsed && 'sn-sidebar__theme-toggle--collapsed',
          className,
        )}
        aria-hidden
      />
    )
  }

  const isDark = resolvedTheme === 'dark'

  if (collapsed) {
    const next = isDark ? 'light' : 'dark'
    return (
      <button
        type="button"
        className={cn(
          'sn-sidebar__theme-toggle sn-sidebar__theme-toggle--collapsed sn-focus-ring',
          className,
        )}
        onClick={() => pick(next)}
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        title={isDark ? 'Light mode' : 'Dark mode'}
      >
        {isDark ? (
          <Sun className="size-[15px]" strokeWidth={1.75} aria-hidden />
        ) : (
          <Moon className="size-[15px]" strokeWidth={1.75} aria-hidden />
        )}
      </button>
    )
  }

  return (
    <div
      role="group"
      aria-label="Theme"
      className={cn('sn-sidebar__theme-toggle', className)}
    >
      <button
        type="button"
        aria-label="Light mode"
        aria-pressed={!isDark}
        title="Light mode"
        onClick={() => pick('light')}
        className={cn(
          'sn-sidebar__theme-segment sn-focus-ring',
          !isDark && 'sn-sidebar__theme-segment--active',
        )}
      >
        <Sun className="size-3.5" strokeWidth={1.75} aria-hidden />
      </button>
      <button
        type="button"
        aria-label="Dark mode"
        aria-pressed={isDark}
        title="Dark mode"
        onClick={() => pick('dark')}
        className={cn(
          'sn-sidebar__theme-segment sn-focus-ring',
          isDark && 'sn-sidebar__theme-segment--active',
        )}
      >
        <Moon className="size-3.5" strokeWidth={1.75} aria-hidden />
      </button>
    </div>
  )
}
