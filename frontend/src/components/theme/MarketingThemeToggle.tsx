'use client';

import { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { Computer, Moon, Sun } from 'lucide-react';
import { cn } from '@/lib/utils';
import { patchAppearancePrefs } from '@/lib/appearance/applyAppearance';

type ThemeChoice = 'light' | 'dark' | 'system';
type ThemeMode = 'light' | 'dark';

const ALL_MODES: ThemeChoice[] = ['light', 'dark', 'system'];

/**
 * Minimal segmented control for marketing/auth/onboarding (icon-only rows or compact toolbar).
 */
export function MarketingThemeToggle({
  orientation = 'horizontal',
  modes = 'all',
  className,
}: {
  orientation?: 'horizontal' | 'vertical';
  /** `light-dark` shows only sun/moon; `all` includes system default. */
  modes?: 'all' | 'light-dark';
  className?: string;
}) {
  const { theme, setTheme, resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const row: ThemeChoice[] = modes === 'light-dark' ? ['light', 'dark'] : ALL_MODES;

  const active: ThemeChoice =
    theme === 'light' || theme === 'dark' || theme === 'system' ? theme : 'system';

  const activeMode: ThemeMode =
    modes === 'light-dark'
      ? resolvedTheme === 'dark'
        ? 'dark'
        : 'light'
      : active === 'light' || active === 'dark'
        ? active
        : resolvedTheme === 'dark'
          ? 'dark'
          : 'light';

  const pick = (id: ThemeChoice) => {
    setTheme(id);
    patchAppearancePrefs({ theme: id });
  };

  const labels: Record<ThemeChoice, string> = {
    light: 'Light mode',
    dark: 'Dark mode',
    system: `Match system (${resolvedTheme ?? '…'})`,
  };

  const skeletonSize =
    orientation === 'vertical'
      ? modes === 'light-dark'
        ? 'h-[76px] w-11'
        : 'h-[108px] w-11'
      : modes === 'light-dark'
        ? 'h-11 w-[76px]'
        : 'h-11 w-[108px]';

  if (!mounted) {
    return (
      <div
        className={cn(
          'rounded-xl border opacity-70',
          'border-[color:var(--border)] bg-[color:var(--bg2)]',
          skeletonSize,
          className,
        )}
        aria-hidden
      />
    );
  }

  return (
    <div
      role="toolbar"
      aria-label="Theme"
      className={cn(
        'flex rounded-xl border border-[color:var(--border)] bg-[color:color-mix(in_oklab,var(--bg2)_92%,var(--bg3)_8%)] p-0.5',
        orientation === 'vertical' ? 'flex-col gap-0.5' : 'flex-row gap-0.5',
        className,
      )}
    >
      {row.map((id) => {
        const pressed = modes === 'light-dark' ? activeMode === id : active === id;
        const Icon = id === 'light' ? Sun : id === 'dark' ? Moon : Computer;
        return (
          <button
            key={id}
            type="button"
            onClick={() => pick(id)}
            aria-label={labels[id]}
            aria-pressed={pressed}
            title={labels[id]}
            className={cn(
              'inline-flex items-center justify-center rounded-lg outline-none ring-offset-2 transition-[background,color,box-shadow] duration-200 ease-out ring-offset-[color:var(--cosmos-base)]',
              'focus-visible:ring-2 focus-visible:ring-[color:var(--brand-soft)] focus-visible:ring-opacity-70',
              orientation === 'vertical' ? 'size-9' : 'size-9',
              pressed
                ? 'bg-[rgba(79,142,247,0.14)] text-[color:var(--brand)] shadow-sm'
                : 'text-[color:var(--text-40)] hover:bg-[rgba(79,142,247,0.08)] hover:text-[color:var(--text)]',
            )}
          >
            <Icon className="size-4 shrink-0" strokeWidth={2} aria-hidden />
          </button>
        );
      })}
    </div>
  );
}
