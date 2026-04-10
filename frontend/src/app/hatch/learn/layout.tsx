'use client';

import { Moon, Sun } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { SnHatchPageCanvas } from '@/components/hatch/SnHatchPageCanvas';
import { HatchLearnThemeProvider, useHatchLearnTheme } from './HatchLearnThemeContext';
import { cn } from '@/lib/utils';

interface HatchLearnLayoutProps {
  children: React.ReactNode;
}

function HatchLearnLayoutInner({ children }: HatchLearnLayoutProps) {
  const { darkMode, toggleDarkMode, hideNav } = useHatchLearnTheme();

  return (
    <div
      className={cn(
        'relative min-h-screen min-w-0 flex flex-col transition-colors',
        darkMode ? 'bg-background' : 'hatch-learn-light-mode bg-background',
      )}
    >
      {!hideNav && (
        <div
          className={cn(
            'sticky top-0 z-40 flex shrink-0 justify-end border-b border-border px-4 py-2',
            darkMode ? 'bg-card/90 backdrop-blur-sm' : 'bg-card/85 backdrop-blur-md',
          )}
        >
          <button
            type="button"
            onClick={toggleDarkMode}
            className="flex h-9 w-9 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted"
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {darkMode ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>
        </div>
      )}

      <SnHatchPageCanvas fullBleed={hideNav} hideGradient={hideNav}>
        <div className={cn(hideNav && 'min-h-0')}>{children}</div>
      </SnHatchPageCanvas>
    </div>
  );
}

export default function HatchLearnLayout({ children }: HatchLearnLayoutProps) {
  return (
    <ProtectedRoute>
      <AppShell>
        <HatchLearnThemeProvider>
          <HatchLearnLayoutInner>{children}</HatchLearnLayoutInner>
        </HatchLearnThemeProvider>
      </AppShell>
    </ProtectedRoute>
  );
}
