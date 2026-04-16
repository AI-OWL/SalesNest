'use client';

import { useState, useEffect, useRef, type CSSProperties } from 'react';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  ChevronLeft,
  ChevronRight,
  Layers,
  Users,
  ClipboardList,
  Trophy,
  Link2,
  Contact,
  GraduationCap,
  BarChart3,
  Menu,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { hatchLearnIsImmersivePathname } from '@/lib/hatchLearnImmersive';
import { useAuthStore } from '@/store/authStore';
import { useGamificationStore } from '@/store/gamificationStore';
import { SalesNestLogo } from '@/components/layout/SalesNestLogo';
import { AccountSettingsSection } from '@/components/layout/AccountSettingsSection';
import { useUnreadNotificationCount } from '@/hooks/useUnreadNotificationCount';
import { useIsMobile } from '@/hooks/useMediaQuery';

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
  href,
  label,
  icon: Icon,
  isActive,
  isExpanded,
  badge,
  sublabel,
  showRedDot,
  onNavigate,
  suppressCollapsedTooltip,
}: {
  href: string;
  label: string;
  icon: React.ElementType;
  isActive: boolean;
  isExpanded: boolean;
  badge?: number;
  sublabel?: string;
  showRedDot?: boolean;
  /** Close mobile drawer after navigation */
  onNavigate?: () => void;
  /** Mobile / touch: no hover tooltips for icon-only rail */
  suppressCollapsedTooltip?: boolean;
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
        onClick={() => onNavigate?.()}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={() => setHovered(false)}
        aria-label={!isExpanded ? label : undefined}
        title={!isExpanded ? label : undefined}
        className={cn(
          'relative w-full flex items-center rounded-xl text-sm font-medium transition-all duration-150 no-underline',
          isExpanded ? 'gap-2.5 px-2.5 py-2.5 sm:gap-3 sm:px-3' : 'justify-center px-0 py-2.5 min-h-[40px]',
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
      {!isExpanded && hovered && !suppressCollapsedTooltip && (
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
  const unreadCount = useUnreadNotificationCount();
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

  const isMobile = useIsMobile();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen || !isMobile) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen, isMobile]);

  useEffect(() => {
    if (!isMobile || !mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isMobile, mobileOpen]);

  const closeMobileMenu = () => setMobileOpen(false);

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

  const isActive = (href: string) => {
    if (href === '/home') return pathname === '/home' || pathname === '/';
    if (href === '/leads') return pathname.startsWith('/leads');
    if (href === '/settings/integrations') return pathname.startsWith('/settings/integrations');
    if (href === '/hatch/team-progress') return pathname.startsWith('/hatch/team-progress');
    if (href === '/hatch/dashboard')
      return pathname === '/hatch/dashboard' || pathname.startsWith('/hatch/setup');
    return pathname === href || (href !== '/' && pathname.startsWith(href));
  };

  /** Hatch admin/setup/owner routes use a dedicated Hatch sidebar; SalesNest rail stays icon-only. */
  const isHatchShellRoute = Boolean(pathname?.startsWith('/hatch'));
  const hidePrimaryRailForImmersiveHatchLearn =
    isHatchShellRoute && hatchLearnIsImmersivePathname(pathname ?? '');

  if (hidePrimaryRailForImmersiveHatchLearn) {
    return null;
  }

  const effectiveExpanded = isHatchShellRoute ? false : isExpanded;
  /** Drawer always shows labels; Hatch icon rail becomes full labels on small screens */
  const navLabelsExpanded = isMobile ? true : effectiveExpanded;
  const sidebarW = isHatchShellRoute ? 56 : isExpanded ? 220 : 64;

  const asideStyle: CSSProperties = isMobile
    ? {
        width: 'min(85vw, 280px)',
        transition: 'transform 200ms cubic-bezier(0.4, 0, 0.2, 1)',
        flexShrink: 0,
      }
    : {
        width: sidebarW,
        transition: 'width 250ms cubic-bezier(0.4,0,0.2,1)',
        flexShrink: 0,
      };

  return (
    <>
      {/* Mobile top bar — menu + brand (md+ uses persistent sidebar only) */}
      {isMobile && (
        <header
          aria-label="SalesNest"
          className="fixed left-0 right-0 top-0 z-[60] flex items-center border-b border-border bg-card/95 px-3 shadow-sm backdrop-blur-md supports-[backdrop-filter]:bg-card/90 md:hidden"
          style={{
            paddingTop: 'max(0px, env(safe-area-inset-top, 0px))',
            minHeight: 'calc(3.5rem + env(safe-area-inset-top, 0px))',
          }}
        >
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            aria-controls="sn-primary-nav"
          >
            <Menu className="h-5 w-5" />
          </button>
          {/* Brand mark lives in the drawer only — avoids duplicating the wordmark next to the logo */}
        </header>
      )}

      {isMobile && mobileOpen && (
        <button
          type="button"
          className="fixed inset-0 z-[55] bg-black/50 backdrop-blur-[1px] md:hidden"
          style={{ top: 'calc(3.5rem + env(safe-area-inset-top, 0px))' }}
          aria-label="Close navigation menu"
          onClick={closeMobileMenu}
        />
      )}

      <aside
        id="sn-primary-nav"
        ref={setSidebarRootEl}
        style={asideStyle}
        className={cn(
          'fixed left-0 z-[58] flex flex-col overflow-hidden border-r border-border bg-card',
          'motion-reduce:transition-none',
          'md:inset-y-0 md:translate-x-0',
          'bottom-0 top-[calc(3.5rem+env(safe-area-inset-top,0px))] md:top-0',
          isMobile && !mobileOpen && '-translate-x-full',
          isMobile && mobileOpen && 'translate-x-0 shadow-xl'
        )}
      >
        {/* ── Logo row: mobile drawer = brand block on top (logo + close); desktop = unchanged ── */}
        {isMobile && navLabelsExpanded ? (
          <div className="select-none border-b border-border/60 px-4 pb-4 pt-3">
            {isHatchShellRoute ? (
              <div className="flex items-center justify-between gap-3">
                <Link
                  href="/home"
                  onClick={closeMobileMenu}
                  className="flex min-w-0 items-center gap-3 rounded-lg outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label="Back to SalesNest home"
                >
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                    style={{ background: 'var(--sn-red)' }}
                  >
                    <span className="text-lg font-black leading-none text-white">S</span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">Hatch</p>
                    <p className="text-[11px] text-muted-foreground">App home</p>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={closeMobileMenu}
                  className="shrink-0 rounded-xl p-2.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  aria-label="Close menu"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <Link
                    href="/home"
                    onClick={closeMobileMenu}
                    className="min-w-0 flex-1 rounded-lg pt-0.5 outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label="SalesNest — home"
                  >
                    <SalesNestLogo className="h-10 w-auto max-w-[min(100%,220px)]" />
                  </Link>
                  <button
                    type="button"
                    onClick={closeMobileMenu}
                    className="shrink-0 rounded-xl p-2.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    aria-label="Close menu"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <>
            <div
              className={cn(
                'relative flex items-center pt-4 pb-2 select-none overflow-hidden',
                navLabelsExpanded ? 'justify-between px-4' : 'justify-center px-0'
              )}
              style={{ minHeight: 60 }}
            >
              {isHatchShellRoute ? (
                <Link
                  href="/home"
                  onClick={closeMobileMenu}
                  className="flex items-center justify-center rounded-lg p-2 outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label="SalesNest — home"
                  title="SalesNest"
                >
                  <div
                    className="flex h-8 w-8 items-center justify-center rounded-lg"
                    style={{ background: 'var(--sn-red)' }}
                  >
                    <span className="text-sm font-black leading-none text-white">S</span>
                  </div>
                </Link>
              ) : navLabelsExpanded ? (
                <>
                  <Link
                    href="/home"
                    onClick={closeMobileMenu}
                    className="flex min-w-0 flex-1 items-center rounded-lg outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label="SalesNest — home"
                  >
                    <SalesNestLogo className="h-9 w-auto max-w-[min(132px,calc(100%-2rem))]" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setIsExpanded(false)}
                    className="shrink-0 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    aria-label="Collapse sidebar"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                </>
              ) : (
                <button
                  onClick={() => setIsExpanded(true)}
                  className="flex flex-col items-center gap-0.5 rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  aria-label="Expand sidebar"
                >
                  <div
                    className="flex h-7 w-7 items-center justify-center rounded-lg"
                    style={{ background: 'var(--sn-red)' }}
                  >
                    <span className="text-xs font-black text-white">S</span>
                  </div>
                  <ChevronRight className="h-3 w-3 opacity-50" />
                </button>
              )}
            </div>

            <div className={cn('mb-2', navLabelsExpanded ? 'px-3' : 'px-2')}>
              <div className="h-px w-full bg-border/50" />
            </div>
          </>
        )}

        {/* ── Main nav ── */}
        <nav
          className={cn(
            'flex-1 space-y-0.5 overflow-y-auto overflow-x-hidden pb-2',
            navLabelsExpanded ? 'px-3' : 'px-2'
          )}
        >
          {/* Core items */}
          {MAIN_NAV.map((item) => (
            <NavItem
              key={item.href}
              href={item.href}
              label={item.label}
              icon={item.icon}
              isActive={isActive(item.href)}
              isExpanded={navLabelsExpanded}
              onNavigate={isMobile ? closeMobileMenu : undefined}
              suppressCollapsedTooltip={isMobile}
            />
          ))}

          {/* Team — managers / admins only */}
          {showTeam && (
            <>
              {navLabelsExpanded ? (
                <p
                  className="px-3 pt-4 pb-1.5 text-[10px] font-semibold uppercase tracking-widest"
                  style={{ color: 'var(--sn-text-3)' }}
                >
                  Team
                </p>
              ) : (
                <div className="h-px bg-border/40 mx-1 mt-3 mb-2" />
              )}
              {MANAGER_ITEMS.map((item) => (
                <NavItem
                  key={item.href}
                  href={item.href}
                  label={item.label}
                  icon={item.icon}
                  isActive={isActive(item.href)}
                  isExpanded={navLabelsExpanded}
                  onNavigate={isMobile ? closeMobileMenu : undefined}
                  suppressCollapsedTooltip={isMobile}
                />
              ))}
            </>
          )}

          {/* Hatch — owners / admins; hidden on Hatch shell (dedicated Hatch sidebar) */}
          {showHatchSection && !isHatchShellRoute && (
            <>
              {navLabelsExpanded ? (
                <p
                  className="px-3 pt-4 pb-1.5 text-[10px] font-semibold uppercase tracking-widest"
                  style={{ color: 'var(--sn-text-3)' }}
                >
                  Hatch
                </p>
              ) : (
                <div className="h-px bg-border/40 mx-1 mt-3 mb-2" />
              )}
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
                  isExpanded={navLabelsExpanded}
                  onNavigate={isMobile ? closeMobileMenu : undefined}
                  suppressCollapsedTooltip={isMobile}
                />
              ))}
            </>
          )}
        </nav>

        {/* ── Bottom section — account menu (notifications live in profile popover) ── */}
        <div className={cn('border-t border-border pb-3 pt-2', navLabelsExpanded ? 'px-3' : 'px-2')}>
          {navLabelsExpanded ? (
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

      {/* Layout spacer — desktop / tablet only; mobile uses overlay drawer */}
      <div
        className="hidden shrink-0 md:block"
        style={{
          width: isMobile ? 0 : sidebarW,
          transition: 'width 250ms cubic-bezier(0.4,0,0.2,1)',
        }}
      />
    </>
  );
}
