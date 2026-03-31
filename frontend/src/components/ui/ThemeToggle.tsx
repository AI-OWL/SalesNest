'use client';

import { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { Sun, Moon } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  applyAppearanceDocument,
  readAppearancePrefs,
  SN_APPEARANCE_KEY,
} from '@/lib/appearance/applyAppearance';

export function ThemeToggle({ className }: { className?: string }) {
  const [mounted, setMounted] = useState(false);
  const { setTheme, resolvedTheme } = useTheme();

  useEffect(() => setMounted(true), []);

  if (!mounted) return <div className="w-9 h-9" />;

  const isDark = resolvedTheme === 'dark';

  return (
    <button
      onClick={() => {
        const next = isDark ? 'light' : 'dark';
        setTheme(next);
        try {
          const current = readAppearancePrefs();
          const merged = { ...current, theme: next };
          localStorage.setItem(SN_APPEARANCE_KEY, JSON.stringify(merged));
          applyAppearanceDocument(next);
        } catch {
          /* ignore */
        }
      }}
      className={cn(
        'inline-flex items-center justify-center w-9 h-9 rounded-lg transition-colors',
        'text-muted-foreground hover:text-foreground hover:bg-muted',
        className,
      )}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
    </button>
  );
}
