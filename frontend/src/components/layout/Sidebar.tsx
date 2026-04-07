'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard, Settings, Bell, LogOut,
  ChevronLeft, ChevronRight, Layers, Users, ClipboardList, Trophy, Link2, Contact, GraduationCap, BarChart3,
} from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { useGamificationStore } from '@/store/gamificationStore';
import { SalesNestLogo } from '@/components/layout/SalesNestLogo';
import { AccountSettingsSection } from '@/components/layout/AccountSettingsSection';
import { api } from '@/lib/api/authFetch';

// ── Main nav (matches product dashboard IA) ──────────────────────────────────
const MAIN_NAV = [
  { label: 'Dashboard', href: '/home', icon: LayoutDashboard },
  { label: 'Train on Leads', href: '/leads', icon: Contact },
  { label: 'Training Hub', href: '/training', icon: Layers },
  { label: 'Sessions', href: '/sessions', icon: ClipboardList },
  { label: 'Leaderboard', href: '/leaderboard', icon: Trophy },
  { label: 'CRM Integrations', href: '/settings/integrations', icon: Link2 },
] as const;

// Manager / admin only
const MANAGER_ITEMS = [
  { label: 'Team', href: '/analytics/team', icon: Users },
] as const;

// Hatch admin (matches /hatch/admin RoleProtectedRoute)
const HATCH_NAV = [
  { label: 'Hatch', href: '/hatch/dashboard', icon: GraduationCap },
  { label: 'Team Progress', href: '/hatch/team-progress', icon: BarChart3 },
] as const;

// ── Nav button ────────────────────────────────────────────────────────────────

function NavItem({
  href, label, icon: Icon, isActive, isExpanded,
  badge, sublabel, showRedDot,
}: {
  href: string;
  label: string;
  icon: React.ElementType;
  isActive: boolean;
  isExpanded: boolean;
  badge?: number;
  sublabel?: string;
  showRedDot?: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const navRef = useRef<HTMLAnchorElement>(null);
  const [tooltipTop, setTooltipTop] = useState(0);

  const handleMouseEnter = () => {
    if (!isExpanded && navRef.current) {
      const rect = navRef.current.getBoundingClientRect();
      setTooltipTop(rect.top + rect.height / 2);
    }
    setHovered(true);
  };

  return (
    <div className="relative">
      <Link
        ref={navRef}
        href={href}
        prefetch
        onMouseEnter={handleMouseEnter}
        onMouseLeave={() => setHovered(false)}
        aria-label={!isExpanded ? label : undefined}
        title={!isExpanded ? label : undefined}
        className={cn(
          'relative w-full flex items-center rounded-xl text-sm font-medium transition-all duration-150 no-underline',
          isExpanded ? 'gap-3 px-3 py-2.5' : 'justify-center px-0 py-2.5 min-h-[40px]',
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

        {/* Label — omit from layout when collapsed (avoids flex / width glitches) */}
        {isExpanded && (
          <span className="overflow-hidden whitespace-nowrap flex flex-col items-start leading-tight min-w-0 flex-1 text-left">
            <span className="text-[13px]">{label}</span>
            {sublabel && (
              <span className="text-[10px] font-medium mt-0.5"
                style={{ color: 'var(--sn-gold)', opacity: 0.85 }}>
                {sublabel}
              </span>
            )}
          </span>
        )}

        {/* Notification badge (expanded) */}
        {badge !== undefined && badge > 0 && isExpanded && (
          <span className="ml-auto min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center text-white tabular-nums"
            style={{ background: 'var(--sn-red)' }}>
            {badge > 99 ? '99+' : badge}
          </span>
        )}
      </Link>

      {/* Tooltip when collapsed */}
      {!isExpanded && hovered && (
        <div
          role="tooltip"
          className="fixed z-[200] pointer-events-none px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap bg-card border border-border text-foreground shadow-xl"
          style={{ top: tooltipTop, left: 72, transform: 'translateY(-50%)', animation: 'tooltipFade 150ms ease' }}
        >
          {label}
        </div>
      )}
    </div>
  );
}

/** Readable role for sidebar (handles salesrep, snake_case, camelCase). */
function formatRoleLabel(raw: string | undefined | null): string {
  if (raw == null || String(raw).trim() === '') return 'Sales rep'
  let t = String(raw).trim()
  if (/^salesrep$/i.test(t)) return 'Sales rep'
  t = t.replace(/[_-]+/g, ' ')
  t = t.replace(/([a-z])([A-Z])/g, '$1 $2')
  t = t.replace(/\s+/g, ' ').trim()
  if (!t) return 'Sales rep'
  return t
    .split(' ')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ')
}

// ── Sidebar ───────────────────────────────────────────────────────────────────

export function Sidebar() {
  const pathname = usePathname();
  const { user, role, profile } = useAuthStore();
  useGamificationStore(); // keep store hydrated for future use
  const [avatarError, setAvatarError] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  /** Radix popover collision boundary so account/settings menu stays inside the sidebar strip. */
  const [sidebarRootEl, setSidebarRootEl] = useState<HTMLElement | null>(null);

  // ── Collapse state (persisted to localStorage) ──
  const [isExpanded, setIsExpanded] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const stored = localStorage.getItem('sn-sidebar');
    return stored === null ? true : stored === 'true';
  });

  // Persist preference (do not auto-collapse on route — CRM / Settings share /settings/*)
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

  const showTeam = role === 'manager' || role === 'admin';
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

  const isActive = (href: string) => {
    if (href === '/home')
      return pathname === '/home' || pathname === '/' || pathname === '/dashboard';
    if (href === '/leads') return pathname.startsWith('/leads');
    if (href === '/settings/integrations') return pathname.startsWith('/settings/integrations');
    if (href === '/hatch/team-progress') return pathname.startsWith('/hatch/team-progress');
    if (href === '/hatch/dashboard')
      return pathname === '/hatch/dashboard' || pathname.startsWith('/hatch/setup');
    return pathname === href || (href !== '/' && pathname.startsWith(href));
  };

  /** Hatch admin/setup/owner routes use a dedicated Hatch sidebar; SalesNest rail stays icon-only. */
  const isHatchShellRoute = Boolean(pathname?.startsWith('/hatch'));
  const effectiveExpanded = isHatchShellRoute ? false : isExpanded;
  const sidebarW = isHatchShellRoute ? 56 : isExpanded ? 220 : 64;

  return (
    <>
      <aside
        ref={setSidebarRootEl}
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
            effectiveExpanded ? 'justify-between px-4' : 'justify-center px-0'
          )}
          style={{ minHeight: 60 }}
        >
          {isHatchShellRoute ? (
            <Link
              href="/dashboard"
              className="flex items-center justify-center rounded-lg p-2 outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="SalesNest — dashboard"
              title="SalesNest"
            >
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center"
                style={{ background: 'var(--sn-red)' }}
              >
                <span className="text-white font-black text-sm leading-none">S</span>
              </div>
            </Link>
          ) : effectiveExpanded ? (
            <>
              <Link
                href="/dashboard"
                className="flex items-center shrink-0 rounded-lg outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="SalesNest — dashboard"
              >
                <SalesNestLogo className="h-12 w-auto" />
              </Link>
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
        <div className={cn('mb-2', effectiveExpanded ? 'px-3' : 'px-2')}><div className="h-px w-full bg-border/50" /></div>

        {/* ── Main nav ── */}
        <nav className={cn('flex-1 overflow-y-auto overflow-x-hidden space-y-0.5 pb-2', effectiveExpanded ? 'px-3' : 'px-2')}>

          {/* Core items */}
          {MAIN_NAV.map((item) => (
            <NavItem
              key={item.href}
              href={item.href}
              label={item.label}
              icon={item.icon}
              isActive={isActive(item.href)}
              isExpanded={effectiveExpanded}
            />
          ))}

          {/* Team — managers / admins only */}
          {showTeam && (
            <>
              {effectiveExpanded
                ? <p className="px-3 pt-4 pb-1.5 text-[10px] font-semibold uppercase tracking-widest" style={{ color: 'var(--sn-text-3)' }}>Team</p>
                : <div className="h-px bg-border/40 mx-1 mt-3 mb-2" />
              }
              {MANAGER_ITEMS.map((item) => (
                <NavItem
                  key={item.href}
                  href={item.href}
                  label={item.label}
                  icon={item.icon}
                  isActive={isActive(item.href)}
                  isExpanded={effectiveExpanded}
                />
              ))}
            </>
          )}

          {/* Hatch — owners / admins; hidden on Hatch shell (dedicated Hatch sidebar) */}
          {showHatchSection && !isHatchShellRoute && (
            <>
              {effectiveExpanded
                ? <p className="px-3 pt-4 pb-1.5 text-[10px] font-semibold uppercase tracking-widest" style={{ color: 'var(--sn-text-3)' }}>Hatch</p>
                : <div className="h-px bg-border/40 mx-1 mt-3 mb-2" />
              }
              {HATCH_NAV.map((item) => (
                <NavItem
                  key={item.href}
                  href={item.href}
                  label={item.label}
                  icon={item.icon}
                  isActive={
                    item.href === '/hatch/team-progress'
                      ? pathname.startsWith('/hatch/team-progress')
                      : pathname === '/hatch/dashboard' || pathname.startsWith('/hatch/setup')
                  }
                  isExpanded={effectiveExpanded}
                />
              ))}
            </>
          )}

        </nav>

        {/* ── Bottom section — account menu (notifications live in profile popover) ── */}
        <div className={cn('pb-3 border-t border-border pt-2', effectiveExpanded ? 'px-3' : 'px-2')}>
          {effectiveExpanded ? (
            <div className="rounded-xl px-2 py-2">
              <AccountSettingsSection
                isExpanded
                displayName={displayName}
                roleLabel={formatRoleLabel(profile?.role ?? role)}
                showAvatar={showAvatar}
                avatarUrl={avatarUrl}
                onAvatarError={() => setAvatarError(true)}
                popoverCollisionBoundary={sidebarRootEl}
                unreadNotificationCount={unreadCount}
              />
            </div>
          ) : (
            <AccountSettingsSection
              isExpanded={false}
              displayName={displayName}
              roleLabel={formatRoleLabel(profile?.role ?? role)}
              showAvatar={showAvatar}
              avatarUrl={avatarUrl}
              onAvatarError={() => setAvatarError(true)}
              popoverCollisionBoundary={sidebarRootEl}
              unreadNotificationCount={unreadCount}
            />
          )}
        </div>
      </aside>

      {/* Layout spacer */}
      <div style={{ width: sidebarW, flexShrink: 0, transition: 'width 250ms cubic-bezier(0.4,0,0.2,1)' }} />
    </>
  );
}
