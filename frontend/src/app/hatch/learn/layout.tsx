'use client';

import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { SnHatchPageCanvas } from '@/components/hatch/SnHatchPageCanvas';
import { hatchLearnIsImmersivePathname } from '@/lib/hatchLearnImmersive';
import { HatchLearnThemeProvider, useHatchLearnTheme } from './HatchLearnThemeContext';
import { cn } from '@/lib/utils';
import { usePathname } from 'next/navigation';

interface HatchLearnLayoutProps {
  children: React.ReactNode;
}

function HatchLearnLayoutInner({ children }: HatchLearnLayoutProps) {
  const { hideNav } = useHatchLearnTheme();
  const pathname = usePathname() || '';
  const immersiveLearn = hatchLearnIsImmersivePathname(pathname);
  const showLearnChrome = !hideNav && !immersiveLearn;

  if (hideNav || immersiveLearn) {
    return (
      <div
        className={cn(
          'relative flex min-h-screen min-w-0 flex-col transition-colors',
          'bg-background',
        )}
      >
        <SnHatchPageCanvas fullBleed={hideNav} compactContent={!hideNav}>
          <div className={cn(hideNav && 'min-h-0')}>{children}</div>
        </SnHatchPageCanvas>
      </div>
    );
  }

  return (
    <div className={cn('relative min-h-0 min-w-0 flex-1 bg-background transition-colors')}>
      <SnHatchPageCanvas fullBleed={false} compactContent={showLearnChrome}>
        <div className="min-h-0 min-w-0">{children}</div>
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
