'use client';

import { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { Moon, Sun } from 'lucide-react';
import { cn } from '@/lib/utils';
import { patchAppearancePrefs } from '@/lib/appearance/applyAppearance';

/**
 * Single-icon light/dark toggle for onboarding headers.
 */
export function OnboardingThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const baseCls = cn(
    'inline-flex size-8 shrink-0 items-center justify-center rounded-full text-[color:var(--t3)]',
    'transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_oklab,var(--onb-blue)_35%,transparent)]',
    className,
  );

  if (!mounted) {
    return <span className={cn(baseCls, 'opacity-40')} aria-hidden />;
  }

  const isDark = resolvedTheme === 'dark';
  const next = isDark ? 'light' : 'dark';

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
      {isDark ? (
        <Sun className="size-[15px]" strokeWidth={1.75} aria-hidden />
      ) : (
        <Moon className="size-[15px]" strokeWidth={1.75} aria-hidden />
      )}
    </button>
  );
}
