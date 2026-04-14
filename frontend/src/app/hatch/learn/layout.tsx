'use client';

import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { SnHatchPageCanvas } from '@/components/hatch/SnHatchPageCanvas';
import { HatchLearnSubnav } from '@/components/hatch/HatchLearnSubnav';
import { HatchLearnThemeProvider, useHatchLearnTheme } from './HatchLearnThemeContext';
import { cn } from '@/lib/utils';

interface HatchLearnLayoutProps {
  children: React.ReactNode;
}

function HatchLearnLayoutInner({ children }: HatchLearnLayoutProps) {
  const { hideNav } = useHatchLearnTheme();

  return (
    <div
      className={cn(
        'relative flex min-h-screen min-w-0 flex-col transition-colors',
        'bg-background',
      )}
    >
      {/* Learn flows use the main app shell only — no duplicate top bar */}
      <SnHatchPageCanvas fullBleed={hideNav} compactContent={!hideNav}>
        <div className={cn(hideNav && 'min-h-0')}>
          <HatchLearnSubnav />
          {children}
        </div>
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
