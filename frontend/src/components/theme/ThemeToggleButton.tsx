'use client';

import { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { AnimatePresence, motion } from 'framer-motion';
import { Moon, Sun } from 'lucide-react';
import { cn } from '@/lib/utils';
import { patchAppearancePrefs } from '@/lib/appearance/applyAppearance';

/**
 * Canonical single-icon light/dark theme toggle used across the app
 * (onboarding, landing nav, dashboards, salesrep boards).
 *
 * Shows a Sun while in dark mode and a Moon while in light mode; clicking
 * flips the theme with a smooth rotate/scale icon-swap animation.
 */
export function ThemeToggleButton({
  className,
  iconClassName,
  iconStrokeWidth = 2,
}: {
  className?: string;
  iconClassName?: string;
  iconStrokeWidth?: number;
}) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const baseCls = cn(
    'relative inline-flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full',
    'text-[color:var(--text-40,var(--t2))] transition-colors',
    'hover:bg-[color:var(--border,var(--s2))] hover:text-[color:var(--text,var(--t1))]',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_oklab,var(--brand,var(--onb-blue))_35%,transparent)]',
    className,
  );

  if (!mounted) {
    return <span className={cn(baseCls, 'opacity-40')} aria-hidden />;
  }

  const isDark = resolvedTheme === 'dark';
  const next = isDark ? 'light' : 'dark';
  const iconCls = cn('size-4', iconClassName);

  return (
    <button
      type="button"
      onClick={() => {
        setTheme(next);
        patchAppearancePrefs({ theme: next });
      }}
      className={baseCls}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Light mode' : 'Dark mode'}
    >
      <AnimatePresence initial={false} mode="wait">
        <motion.span
          key={isDark ? 'sun' : 'moon'}
          initial={{ rotate: -90, scale: 0.4, opacity: 0 }}
          animate={{ rotate: 0, scale: 1, opacity: 1 }}
          exit={{ rotate: 90, scale: 0.4, opacity: 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="inline-flex items-center justify-center"
        >
          {isDark ? (
            <Sun className={iconCls} strokeWidth={iconStrokeWidth} aria-hidden />
          ) : (
            <Moon className={iconCls} strokeWidth={iconStrokeWidth} aria-hidden />
          )}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}
