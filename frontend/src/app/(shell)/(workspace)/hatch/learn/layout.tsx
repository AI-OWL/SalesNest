'use client';

import { SnHatchPageCanvas } from '@/components/hatch/SnHatchPageCanvas';
import { hatchLearnIsImmersivePathname } from '@/lib/hatchLearnImmersive';
import { HatchLearnThemeProvider, useHatchLearnTheme } from './HatchLearnThemeContext';
import { cn } from '@/lib/utils';
import { usePathname } from 'next/navigation';

interface HatchLearnLayoutProps {
  children: React.ReactNode;
}

/** Rep dashboard routes already scroll via {@link HatchLearnDashboardShell} , skip SnHatchPageCanvas to avoid double bg/flex clipping. */
function hatchLearnUsesRepDashboardShell(pathname: string): boolean {
  if (hatchLearnIsImmersivePathname(pathname)) return false;
  return (
    pathname === '/hatch/learn' ||
    pathname.startsWith('/hatch/learn/analytics') ||
    pathname.startsWith('/hatch/learn/leaderboard') ||
    pathname.startsWith('/hatch/learn/history') ||
    pathname.startsWith('/hatch/learn/training')
  );
}

function HatchLearnLayoutInner({ children }: HatchLearnLayoutProps) {
  const { hideNav } = useHatchLearnTheme();
  const pathname = usePathname() || '';
  const immersiveLearn = hatchLearnIsImmersivePathname(pathname);
  const showLearnChrome = !hideNav && !immersiveLearn;

  if (hatchLearnUsesRepDashboardShell(pathname)) {
    return <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>;
  }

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
    <div className={cn('relative flex min-h-0 min-w-0 flex-1 flex-col bg-background transition-colors')}>
      <SnHatchPageCanvas fullBleed={false} compactContent={showLearnChrome} className="flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
      </SnHatchPageCanvas>
    </div>
  );
}

export default function HatchLearnLayout({ children }: HatchLearnLayoutProps) {
  return (
    <HatchLearnThemeProvider>
      <HatchLearnLayoutInner>{children}</HatchLearnLayoutInner>
    </HatchLearnThemeProvider>
  );
}
