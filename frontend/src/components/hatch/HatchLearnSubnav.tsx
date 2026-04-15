'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, History, LayoutDashboard, Trophy } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useHatchLearnTheme } from '@/app/hatch/learn/HatchLearnThemeContext';
import { useAuthStore } from '@/store/authStore';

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

export function HatchLearnSubnav() {
  const pathname = usePathname() || '';
  const { hideNav } = useHatchLearnTheme();
  const role = useAuthStore((s) => s.role);
  const showLeaderboard = role === 'salesrep';
  const LINKS = showLeaderboard ? [...BASE_LINKS, REP_LEADERBOARD] : [...BASE_LINKS];

  const immersiveLearn =
    pathname.includes('/hatch/learn/modules/') ||
    pathname.startsWith('/hatch/learn/capstone') ||
    pathname.startsWith('/hatch/learn/complete') ||
    pathname.startsWith('/hatch/learn/course-rooms-demo');

  if (hideNav || immersiveLearn) return null;

  return (
    <nav
      className="mb-6 flex flex-wrap gap-2 border-b border-border/60 pb-3 sm:mb-8 sm:gap-3"
      aria-label="Hatch learning"
    >
      {LINKS.map(({ href, label, icon: Icon, end }) => {
        const active = end ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              'inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
              active
                ? 'bg-primary/12 text-primary ring-1 ring-primary/25'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            <Icon className="h-4 w-4 shrink-0 opacity-90" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
