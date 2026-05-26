'use client';

import { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { Computer, Moon, Sun } from 'lucide-react';
import { cn } from '@/lib/utils';
import { patchAppearancePrefs } from '@/lib/appearance/applyAppearance';

type ThemeChoice = 'light' | 'dark' | 'system';

const OPTIONS: readonly {
  id: ThemeChoice;
  label: string;
  shortLabel: string;
  Icon: typeof Sun;
  ariaLabel: string;
}[] = [
  { id: 'light', label: 'Light', shortLabel: 'Light', Icon: Sun, ariaLabel: 'Use light theme' },
  { id: 'dark', label: 'Dark', shortLabel: 'Dark', Icon: Moon, ariaLabel: 'Use dark theme' },
  { id: 'system', label: 'System', shortLabel: 'Auto', Icon: Computer, ariaLabel: 'Use system theme' },
];

export function SidebarThemeSwitcher({
  collapsed,
  className,
}: {
  collapsed: boolean
  /** When embedded (e.g. settings), drop default sidebar margins. */
  className?: string
}) {
  const { theme, setTheme, resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const active: ThemeChoice =
    theme === 'light' || theme === 'dark' || theme === 'system' ? theme : 'system';

  const apply = (next: ThemeChoice) => {
    setTheme(next);
    patchAppearancePrefs({ theme: next });
  };

  if (!mounted) {
    return (
      <div
        className={cn(
          'mx-[7px] mb-2 mt-1 rounded-[10px]',
          collapsed ? 'h-10' : 'h-11',
          'animate-pulse bg-[color-mix(in_oklab,var(--t1)_7%,transparent)]',
          className,
        )}
        aria-hidden
      />
    );
  }

  return (
    <div
      className={cn('mx-[7px] mb-2 mt-1', collapsed && 'flex justify-center', className)}
      role="group"
      aria-label="Theme"
    >
      <div
        className={cn(
          'flex rounded-[10px] border p-0.5',
          'border-[color:var(--line2)] bg-[color-mix(in_oklab,var(--s2)_94%,var(--s1)_6%)]',
          'transition-[background-color,border-color] duration-200 ease-out',
          collapsed ? 'flex-col gap-0.5' : 'flex-row gap-0.5',
        )}
      >
        {OPTIONS.map(({ id, label, shortLabel, Icon, ariaLabel }) => {
          const pressed = active === id;
          return (
            <button
              key={id}
              type="button"
              title={
                collapsed
                  ? `${label}${resolvedTheme ? ` (${resolvedTheme})` : ''}`
                  : `${label} theme`
              }
              aria-label={ariaLabel}
              aria-pressed={pressed}
              onClick={() => apply(id)}
              className={cn(
                'relative inline-flex shrink-0 select-none items-center justify-center rounded-lg font-medium transition-[background-color,color,box-shadow] duration-200 ease-out',
                collapsed ? 'size-8' : 'flex-1 gap-1.5 px-2 py-1.5 text-[11px]',
                pressed
                  ? 'bg-[var(--sn-nav-active-bg)] text-[var(--sn-nav-active-icon)] shadow-sm'
                  : 'text-[color-mix(in_oklab,var(--t2)_82%,var(--t3)_18%)] hover:bg-[var(--sn-nav-hover-bg)] hover:text-[color:var(--t1)]',
              )}
            >
              <Icon className={cn(collapsed ? 'size-4' : 'size-3.5')} aria-hidden strokeWidth={2} />
              {!collapsed ? <span className="tabular-nums tracking-tight">{shortLabel}</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
