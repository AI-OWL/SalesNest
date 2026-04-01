'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard, Settings, Bell, LogOut,
  ChevronLeft, ChevronRight, Layers, Users, ClipboardList, Trophy, Link2, Contact, GraduationCap, Zap, BarChart3,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { useGamificationStore } from '@/store/gamificationStore';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { SalesNestLogo } from '@/components/layout/SalesNestLogo';
import { api } from '@/lib/api/authFetch';

// ── Main nav (matches product dashboard IA) ──────────────────────────────────
const MAIN_NAV = [
  { label: 'Dashboard', href: '/home', icon: LayoutDashboard },
  { label: 'Train on Leads', href: '/leads', icon: Contact },
  { label: 'Training Hub', href: '/training', icon: Layers },
  { label: 'Fast Track', href: '/fast-track', icon: Zap },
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
        type="button"
        onClick={onClick}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={() => setHovered(false)}
        aria-label={!isExpanded ? label : undefined}
        title={!isExpanded ? label : undefined}
        className={cn(
          'relative w-full flex items-center rounded-xl text-sm font-medium transition-all duration-150',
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
      </button>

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
  const router = useRouter();
  const { user, signOut, role, profile } = useAuthStore();
  useGamificationStore(); // keep store hydrated for future use
  const [avatarError, setAvatarError] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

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
    if (href === '/home') return pathname === '/home' || pathname === '/';
    if (href === '/leads') return pathname.startsWith('/leads');
    if (href === '/settings/integrations') return pathname.startsWith('/settings/integrations');
    if (href === '/hatch/team-progress') return pathname.startsWith('/hatch/team-progress');
    if (href === '/hatch/dashboard')
      return pathname === '/hatch/dashboard' || pathname.startsWith('/hatch/setup');
    if (href === '/fast-track') return pathname.startsWith('/fast-track');
    return pathname === href || (href !== '/' && pathname.startsWith(href));
  };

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
        <div className={cn('mb-2', isExpanded ? 'px-3' : 'px-2')}><div className="h-px w-full bg-border/50" /></div>

        {/* ── Main nav ── */}
        <nav className={cn('flex-1 overflow-y-auto overflow-x-hidden space-y-0.5 pb-2', isExpanded ? 'px-3' : 'px-2')}>

          {/* Core items */}
          {MAIN_NAV.map((item) => (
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

          {/* Team — managers / admins only */}
          {showTeam && (
            <>
              {isExpanded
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
                  isExpanded={isExpanded}
                  onClick={() => router.push(item.href)}
                />
              ))}
            </>
          )}

          {/* Hatch — owners / admins (admin console) */}
          {showHatchSection && (
            <>
              {isExpanded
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
                  isExpanded={isExpanded}
                  onClick={() => router.push(item.href)}
                />
              ))}
            </>
          )}

        </nav>

        {/* ── Bottom section ── */}
        <div className={cn('pb-3 space-y-0.5 border-t border-border pt-2', isExpanded ? 'px-3' : 'px-2')}>
          <NavItem
            href="/settings"
            label="Settings"
            icon={Settings}
            isActive={
              pathname === '/settings' ||
              (pathname.startsWith('/settings/') && !pathname.startsWith('/settings/integrations'))
            }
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

          {/* ── User profile: one row — identity + actions aligned (no orphan icons) ── */}
          <div className="pt-2 mt-1 border-t border-border/60">
            {isExpanded ? (
              <div className="rounded-xl px-2 py-2 transition-colors hover:bg-muted/80">
                <div className="flex items-center gap-2.5 min-w-0">
                  {showAvatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={avatarUrl}
                      alt={displayName}
                      width={40}
                      height={40}
                      className="rounded-full border border-border w-10 h-10 object-cover shrink-0"
                      onError={() => setAvatarError(true)}
                    />
                  ) : (
                    <div
                      className="w-10 h-10 rounded-full flex items-center justify-center border border-border text-white font-bold text-sm shrink-0"
                      style={{ background: 'var(--sn-red)' }}
                      title={displayName}
                      aria-hidden
                    >
                      {displayName.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2)}
                    </div>
                  )}
                  <div className="min-w-0 flex-1 overflow-hidden">
                    <p
                      className="text-[13px] font-semibold text-foreground leading-tight truncate"
                      title={displayName}
                    >
                      {displayName}
                    </p>
                    <p
                      className="text-[11px] leading-tight mt-0.5 truncate"
                      style={{ color: 'var(--sn-text-2)' }}
                      title={formatRoleLabel(profile?.role ?? role)}
                    >
                      {formatRoleLabel(profile?.role ?? role)}
                    </p>
                  </div>
                  <div
                    className="flex items-center gap-0.5 shrink-0"
                    role="group"
                    aria-label="Account actions"
                  >
                    <ThemeToggle className="!w-8 !h-8 !min-w-[2rem] [&_svg]:!w-4 [&_svg]:!h-4" />
                    <button
                      type="button"
                      onClick={() => signOut()}
                      className="inline-flex items-center justify-center w-8 h-8 text-muted-foreground hover:text-foreground transition rounded-lg hover:bg-muted"
                      title="Sign out"
                      aria-label="Sign out"
                    >
                      <LogOut className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1.5 py-1">
                {showAvatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl}
                    alt=""
                    width={32} height={32}
                    className="rounded-full border border-border w-8 h-8 object-cover shrink-0"
                    onError={() => setAvatarError(true)}
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full flex items-center justify-center border border-border text-white font-bold text-xs shrink-0"
                    title={displayName}
                    style={{ background: 'var(--sn-red)' }}>
                    {displayName.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2)}
                  </div>
                )}
                <div className="flex flex-col items-center gap-0.5 w-full">
                  <ThemeToggle />
                  <button
                    type="button"
                    onClick={() => signOut()}
                    className="text-muted-foreground hover:text-foreground transition p-1.5 rounded-lg hover:bg-muted"
                    title="Sign out"
                    aria-label="Sign out"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Layout spacer */}
      <div style={{ width: sidebarW, flexShrink: 0, transition: 'width 250ms cubic-bezier(0.4,0,0.2,1)' }} />
    </>
  );
}
