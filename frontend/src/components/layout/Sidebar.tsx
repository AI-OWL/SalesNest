'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard, ClipboardList, Trophy, Plug,
  Settings, Bell, LogOut, GraduationCap, ChevronLeft, ChevronRight,
  Zap, ShoppingBag, Award, BarChart2, Users, Target,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { useGamificationStore } from '@/store/gamificationStore';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { SalesNestLogo } from '@/components/layout/SalesNestLogo';
import { api } from '@/lib/api/authFetch';

// ── Nav groups ────────────────────────────────────────────────────────────────

const NAV_GROUPS = [
  {
    label: null, // CORE — no label
    items: [
      { label: 'Dashboard',       href: '/home',            icon: LayoutDashboard },
      { label: 'Sessions',        href: '/sessions',        icon: ClipboardList },
      { label: 'Daily Challenge', href: '/daily-challenge', icon: Zap, redDot: true },
      { label: 'Leaderboard',     href: '/leaderboard',     icon: Trophy },
    ],
  },
  {
    label: 'Training',
    items: [
      { label: 'Training Hub',   href: '/training',         icon: Users },
      { label: 'Skill Radar',    href: '/analytics/skills', icon: BarChart2 },
      { label: 'Certifications', href: '/certifications',   icon: Award },
    ],
  },
  {
    label: 'Tools',
    items: [
      { label: 'Power-Up Shop',   href: '/shop',                  icon: ShoppingBag },
      { label: 'CRM Integrations',href: '/settings/integrations', icon: Plug },
    ],
  },
] as const;

const HATCH_ITEMS = [
  { label: 'Hatch', href: '/hatch/admin', icon: GraduationCap },
];

// ── Nav button ────────────────────────────────────────────────────────────────

function NavItem({
  href, label, icon: Icon, isActive, isExpanded,
  badge, sublabel, showRedDot, onClick,
}: {
  href: string;
  label: string;
  icon: React.ElementType;
  isActive: boolean;
  isExpanded: boolean;
  badge?: number;
  sublabel?: string;
  showRedDot?: boolean;
  onClick: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const [tooltipTop, setTooltipTop] = useState(0);

  const handleMouseEnter = () => {
    if (!isExpanded && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      setTooltipTop(rect.top + rect.height / 2);
    }
    setHovered(true);
  };

  return (
    <div className="relative">
      <button
        ref={btnRef}
        onClick={onClick}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={() => setHovered(false)}
        className={cn(
          'relative w-full flex items-center gap-3 rounded-xl text-sm font-medium transition-all duration-150',
          isExpanded ? 'px-3 py-2.5' : 'px-0 py-2.5 justify-center',
          isActive
            ? 'text-foreground'
            : 'text-muted-foreground hover:text-foreground'
        )}
        style={{
          background: isActive ? 'rgba(229,57,53,0.08)' : undefined,
        }}
        onMouseOver={e => {
          if (!isActive) (e.currentTarget as HTMLElement).style.background = 'var(--sn-bg-elevated)';
        }}
        onMouseOut={e => {
          if (!isActive) (e.currentTarget as HTMLElement).style.background = '';
        }}
        aria-current={isActive ? 'page' : undefined}
      >
        {/* Active left bar */}
        {isActive && (
          <span className="absolute left-0 top-[20%] bottom-[20%] w-[3px] rounded-r"
            style={{ background: 'var(--sn-red)' }} />
        )}

        {/* Icon + red dot */}
        <div className="relative flex-shrink-0">
          <Icon
            className={cn('w-[18px] h-[18px]', isActive ? 'opacity-100' : 'opacity-60')}
            style={{ color: isActive ? 'var(--sn-red)' : undefined }}
          />
          {showRedDot && !isActive && (
            <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full"
              style={{ background: 'var(--sn-red)' }} />
          )}
          {badge !== undefined && badge > 0 && !isExpanded && (
            <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full"
              style={{ background: 'var(--sn-red)' }} />
          )}
        </div>

        {/* Label + sublabel — fades when collapsed */}
        <span className={cn(
          'overflow-hidden whitespace-nowrap transition-all flex flex-col items-start leading-tight',
          isExpanded ? 'opacity-100 w-auto duration-200 delay-50' : 'opacity-0 w-0 duration-100'
        )}>
          <span className="text-[13px]">{label}</span>
          {sublabel && (
            <span className="text-[10px] font-medium mt-0.5"
              style={{ color: 'var(--sn-gold)', opacity: 0.85 }}>
              {sublabel}
            </span>
          )}
        </span>

        {/* Notification badge (expanded) */}
        {badge !== undefined && badge > 0 && isExpanded && (
          <span className="ml-auto min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center text-white tabular-nums"
            style={{ background: 'var(--sn-red)' }}>
            {badge > 99 ? '99+' : badge}
          </span>
        )}
      </button>

      {/* Tooltip when collapsed */}
      {!isExpanded && hovered && (
        <div
          role="tooltip"
          className="fixed z-[200] pointer-events-none px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap bg-card border border-border text-foreground shadow-xl"
          style={{ top: tooltipTop, left: 76, transform: 'translateY(-50%)', animation: 'tooltipFade 150ms ease' }}
        >
          {label}
        </div>
      )}
    </div>
  );
}

// ── Sidebar ───────────────────────────────────────────────────────────────────

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut, role } = useAuthStore();
  const { summary } = useGamificationStore();

  const [avatarError, setAvatarError] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  // ── Collapse state (persisted to localStorage) ──
  const [isExpanded, setIsExpanded] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const stored = localStorage.getItem('sn-sidebar');
    return stored === null ? true : stored === 'true';
  });

  // Auto-collapse when entering /settings
  useEffect(() => {
    if (pathname.startsWith('/settings')) setIsExpanded(false);
  }, [pathname]);

  // Persist preference
  useEffect(() => {
    try { localStorage.setItem('sn-sidebar', String(isExpanded)); } catch { /* SSR */ }
  }, [isExpanded]);

  const avatarUrl = user?.user_metadata?.avatar_url;
  const showAvatar = avatarUrl && !avatarError;
  useEffect(() => { setAvatarError(false); }, [avatarUrl]);

  const displayName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email?.split('@')[0] ||
    'SalesNest User';

  const showHatchSection = role === 'owner' || role === 'admin';

  // ── Unread notification count ──
  const fetchUnreadCount = useCallback(async () => {
    try {
      const { data } = await api.get<{ count: number }>('/api/notifications/unread-count');
      if (data && typeof data.count === 'number') setUnreadCount(data.count);
    } catch { /* silent */ }
  }, []);

  useEffect(() => {
    fetchUnreadCount();
    const interval = setInterval(fetchUnreadCount, 60_000);
    return () => clearInterval(interval);
  }, [fetchUnreadCount]);

  useEffect(() => {
    if (pathname === '/notifications') setUnreadCount(0);
  }, [pathname]);

  const isActive = (href: string) =>
    pathname === href || (href !== '/' && pathname.startsWith(href));

  const sidebarW = isExpanded ? 220 : 64;

  return (
    <>
      <aside
        style={{
          width: sidebarW,
          transition: 'width 250ms cubic-bezier(0.4,0,0.2,1)',
          flexShrink: 0,
        }}
        className="fixed inset-y-0 left-0 bg-card border-r border-border flex flex-col z-50 overflow-hidden"
      >
        {/* ── Logo row ── */}
        <div
          className={cn(
            'relative flex items-center pt-4 pb-2 select-none overflow-hidden',
            isExpanded ? 'justify-between px-4' : 'justify-center px-0'
          )}
          style={{ minHeight: 60 }}
        >
          {isExpanded ? (
            <>
              <SalesNestLogo className="h-9 w-auto" />
              <button
                onClick={() => setIsExpanded(false)}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                aria-label="Collapse sidebar"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </>
          ) : (
            <button
              onClick={() => setIsExpanded(true)}
              className="flex flex-col items-center gap-0.5 p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              aria-label="Expand sidebar"
            >
              <div className="w-7 h-7 rounded-lg flex items-center justify-center"
                style={{ background: 'var(--sn-red)' }}>
                <span className="text-white font-black text-xs">S</span>
              </div>
              <ChevronRight className="w-3 h-3 opacity-50" />
            </button>
          )}
        </div>

        {/* ── Separator ── */}
        <div className="px-3 mb-2"><div className="h-px w-full bg-border/50" /></div>

        {/* ── Main nav ── */}
        <nav className={cn('flex-1 overflow-y-auto overflow-x-hidden space-y-0.5 pb-2', isExpanded ? 'px-3' : 'px-2')}>

          {NAV_GROUPS.map((group, gi) => (
            <div key={gi} className={gi > 0 ? 'pt-3' : ''}>
              {/* Group label */}
              {group.label && isExpanded && (
                <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-widest"
                  style={{ color: 'var(--sn-text-3)' }}>
                  {group.label}
                </p>
              )}
              {group.label && !isExpanded && gi > 0 && (
                <div className="h-px bg-border/40 mx-1 mb-2 mt-1" />
              )}

              {group.items.map((item) => (
                <NavItem
                  key={item.href}
                  href={item.href}
                  label={item.label}
                  icon={item.icon}
                  isActive={isActive(item.href)}
                  isExpanded={isExpanded}
                  showRedDot={'redDot' in item ? item.redDot : false}
                  sublabel={
                    item.href === '/shop' && summary?.xp_total != null
                      ? `⚡ ${summary.xp_total.toLocaleString()} XP`
                      : undefined
                  }
                  onClick={() => router.push(item.href)}
                />
              ))}
            </div>
          ))}

          {/* Hatch section */}
          {showHatchSection && (
            <div className="pt-3">
              {isExpanded && (
                <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-widest"
                  style={{ color: 'var(--sn-text-3)' }}>
                  Hatch
                </p>
              )}
              {!isExpanded && <div className="h-px bg-border/40 mx-1 mb-2 mt-1" />}
              {HATCH_ITEMS.map((item) => (
                <NavItem
                  key={item.href}
                  href={item.href}
                  label={item.label}
                  icon={item.icon}
                  isActive={isActive(item.href)}
                  isExpanded={isExpanded}
                  onClick={() => router.push(item.href)}
                />
              ))}
            </div>
          )}
        </nav>

        {/* ── Bottom section ── */}
        <div className={cn('pb-3 space-y-0.5 border-t border-border pt-2', isExpanded ? 'px-3' : 'px-2')}>
          <NavItem
            href="/settings"
            label="Settings"
            icon={Settings}
            isActive={pathname === '/settings' || pathname.startsWith('/settings/')}
            isExpanded={isExpanded}
            onClick={() => router.push('/settings')}
          />
          <NavItem
            href="/notifications"
            label="Notifications"
            icon={Bell}
            isActive={pathname === '/notifications'}
            isExpanded={isExpanded}
            badge={unreadCount}
            onClick={() => router.push('/notifications')}
          />

          {/* ── User row ── */}
          <div className="pt-2 mt-1 border-t border-border/60">
            <div className={cn(
              'flex items-center rounded-xl px-2 py-2 transition-colors cursor-default hover:bg-muted',
              isExpanded ? 'gap-2.5' : 'flex-col gap-1 justify-center'
            )}>
              {/* Avatar */}
              {showAvatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarUrl}
                  alt={displayName}
                  width={32} height={32}
                  className="rounded-full border border-border w-8 h-8 object-cover shrink-0"
                  onError={() => setAvatarError(true)}
                />
              ) : (
                <div className="w-8 h-8 rounded-full flex items-center justify-center border border-border text-white font-bold text-xs shrink-0"
                  style={{ background: 'var(--sn-red)' }}>
                  {displayName.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2)}
                </div>
              )}

              {/* Name + role */}
              <div className={cn(
                'min-w-0 flex-1 flex flex-col overflow-hidden transition-all',
                isExpanded ? 'opacity-100 w-auto' : 'opacity-0 w-0 h-0'
              )}>
                <p className="text-xs font-semibold text-foreground truncate leading-tight">{displayName}</p>
                <p className="text-[10px] capitalize leading-tight mt-0.5" style={{ color: 'var(--sn-text-3)' }}>{role || 'Sales Rep'}</p>
              </div>

              {/* Actions */}
              <div className={cn('flex items-center gap-0.5 flex-shrink-0', !isExpanded && 'flex-col')}>
                <ThemeToggle />
                <button
                  onClick={() => signOut()}
                  className="text-muted-foreground hover:text-foreground transition p-1.5 rounded-lg hover:bg-muted"
                  title="Sign out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Layout spacer */}
      <div style={{ width: sidebarW, flexShrink: 0, transition: 'width 250ms cubic-bezier(0.4,0,0.2,1)' }} />
    </>
  );
}
