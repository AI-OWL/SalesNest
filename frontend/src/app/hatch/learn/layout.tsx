'use client';

import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { SnHatchPageCanvas } from '@/components/hatch/SnHatchPageCanvas';
import { HatchLearnThemeProvider, useHatchLearnTheme } from './HatchLearnThemeContext';
import { cn } from '@/lib/utils';

interface HatchLearnLayoutProps {
  children: React.ReactNode;
}

function HatchLearnLayoutInner({ children }: HatchLearnLayoutProps) {
  const { darkMode, hideNav } = useHatchLearnTheme();

  return (
    <div
      className={cn(
        'relative flex min-h-screen min-w-0 flex-col transition-colors',
        darkMode ? 'bg-background' : 'hatch-learn-light-mode bg-background',
      )}
    >
      {/* Learn flows use the main app shell only — no duplicate top bar */}
      <SnHatchPageCanvas fullBleed={hideNav} hideGradient compactContent={!hideNav}>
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
