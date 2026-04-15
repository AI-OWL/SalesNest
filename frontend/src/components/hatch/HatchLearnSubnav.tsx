'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  History,
  LayoutDashboard,
  Trophy,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { hatchLearnIsImmersivePathname } from '@/lib/hatchLearnImmersive';
import { useHatchLearnTheme } from '@/app/hatch/learn/HatchLearnThemeContext';
import { useAuthStore } from '@/store/authStore';

export { hatchLearnIsImmersivePathname };

const BASE_LINKS = [
  { href: '/hatch/learn', label: 'Overview', icon: LayoutDashboard, end: true },
  { href: '/hatch/learn/training', label: 'My training', icon: BookOpen, end: false },
  { href: '/hatch/learn/history', label: 'History & performance', icon: History, end: false },
] as const;

const REP_LEADERBOARD = {
  href: '/hatch/learn/leaderboard',
  label: 'Leaderboard',
  icon: Trophy,
  end: false,
} as const;

type HatchLearnSubnavProps = {
  expanded: boolean;
  onExpandedChange: (next: boolean) => void;
};

/**
 * Fixed under the global Hatch rail (56px). Parent applies matching `paddingLeft` so content clears the rail.
 */
export function HatchLearnSubnav({ expanded, onExpandedChange }: HatchLearnSubnavProps) {
  const pathname = usePathname() || '';
  const { hideNav } = useHatchLearnTheme();
  const role = useAuthStore((s) => s.role);

  const showLeaderboard = role === 'salesrep';
  const LINKS = showLeaderboard ? [...BASE_LINKS, REP_LEADERBOARD] : [...BASE_LINKS];

  const immersiveLearn = hatchLearnIsImmersivePathname(pathname);

  if (hideNav || immersiveLearn) return null;

  const wide = expanded;
  const widthPx = wide ? 220 : 56;

  return (
    <aside
      className={cn(
        'fixed left-14 top-0 z-30 flex h-dvh max-h-dvh min-h-0 flex-col border-r border-border bg-card/95 shadow-sm backdrop-blur-md',
        'supports-[backdrop-filter]:bg-card/80',
        'overflow-y-auto overflow-x-hidden transition-[width] duration-200 ease-out',
      )}
      style={{ width: widthPx, minWidth: widthPx }}
      aria-label="Hatch training navigation"
    >
      <div className="flex items-center justify-between gap-1 px-2 pt-3">
        {wide ? (
          <p className="truncate px-1 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            Hatch training
          </p>
        ) : (
          <span className="sr-only">Hatch training</span>
        )}
        <button
          type="button"
          onClick={() => onExpandedChange(!wide)}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label={wide ? 'Collapse navigation' : 'Expand navigation'}
        >
          {wide ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>
      </div>

      <nav className="mt-2 flex flex-1 flex-col gap-0.5 px-1.5 pb-3">
        {LINKS.map(({ href, label, icon: Icon, end }) => {
          const active = end ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              prefetch
              title={!wide ? label : undefined}
              className={cn(
                'flex w-full items-center gap-3 rounded-lg border-l-[3px] py-2.5 text-sm font-medium transition-colors',
                wide ? 'px-3' : 'justify-center px-0',
                active
                  ? 'border-primary bg-primary/[0.08] text-primary'
                  : 'border-transparent text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <Icon className="h-[18px] w-[18px] shrink-0 opacity-90" aria-hidden />
              {wide ? <span className="truncate">{label}</span> : null}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto border-t border-border px-2 py-3">
        <Link
          href="/home"
          className={cn(
            'flex items-center gap-2 rounded-lg py-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
            wide ? 'px-2' : 'justify-center px-0',
          )}
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden />
          {wide ? <span>SalesNest</span> : <span className="sr-only">Back to SalesNest</span>}
        </Link>
      </div>
    </aside>
  );
}
