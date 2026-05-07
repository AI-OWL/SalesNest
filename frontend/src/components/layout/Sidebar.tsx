'use client';

import { useState, useEffect, useMemo, type CSSProperties, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNotificationsUnreadCountQuery } from '@/hooks/useUnreadNotificationCount';
import { usePathname } from 'next/navigation';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  Settings,
  Users,
  Wand2,
  X,
  BarChart3,
  BookOpen,
  Gauge,
  GraduationCap,
  History,
  Medal,
  Plus,
  Sparkles,
  Telescope,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { hatchLearnIsImmersivePathname } from '@/lib/hatchLearnImmersive';
import { useAuthStore } from '@/store/authStore';
import { displayNameFromAuth } from '@/lib/utils/display';
import { useGamificationStore } from '@/store/gamificationStore';
import { useIsMobile } from '@/hooks/useMediaQuery';
import {
  HATCH_LEARN_NAV_BASE,
  HATCH_LEARN_NAV_REP_LEADERBOARD,
  HATCH_PROGRAM_ADMIN_NAV,
  isHatchLearnNavActive,
  isHatchProgramAdminNavActive,
} from '@/lib/hatchSidebarNav';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { fetchCompanyDna } from '@/lib/api/companyDna';
import type { UserRole } from '@/store/authStore';
const LS_COLLAPSED = 'sb-collapsed';
const LS_LEGACY_EXPANDED = 'sn-sidebar';

function LogoMarkSvg() {
  return (
    <svg width="12" height="12" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
      <rect x="1" y="1" width="5" height="5" fill="white" />
      <rect x="8" y="1" width="5" height="5" fill="white" fillOpacity="0.45" />
      <rect x="1" y="8" width="5" height="5" fill="white" fillOpacity="0.45" />
      <rect x="8" y="8" width="5" height="5" fill="white" fillOpacity="0.2" />
    </svg>
  );
}

function IconDnaHelix({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="17"
      height="17"
      viewBox="0 0 15 15"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <path
        d="M2.5 11.5c1.2-2.2 2.8-3.2 5-3.2s3.8 1 5 3.2"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <path
        d="M2.5 3.5c1.2 2.2 2.8 3.2 5 3.2s3.8-1 5-3.2"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <circle cx="4" cy="4" r="0.9" fill="currentColor" />
      <circle cx="11" cy="7.5" r="0.9" fill="currentColor" />
      <circle cx="4" cy="11" r="0.9" fill="currentColor" />
    </svg>
  );
}

function IconLeaderboardBars({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="17"
      height="17"
      viewBox="0 0 15 15"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <rect x="2" y="10" width="2.75" height="3" rx="0.5" fill="currentColor" />
      <rect x="6.125" y="7" width="2.75" height="6" rx="0.5" fill="currentColor" />
      <rect x="10.25" y="4" width="2.75" height="9" rx="0.5" fill="currentColor" />
    </svg>
  );
}

function IconWorkspaceGrid({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="17"
      height="17"
      viewBox="0 0 15 15"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <rect x="1" y="1" width="5.5" height="5.5" rx="1" fill="currentColor" />
      <rect x="8.5" y="1" width="5.5" height="5.5" rx="1" fill="currentColor" />
      <rect x="1" y="8.5" width="5.5" height="5.5" rx="1" fill="currentColor" />
      <rect x="8.5" y="8.5" width="5.5" height="5.5" rx="1" fill="currentColor" />
    </svg>
  );
}

function IconModulesStaggered({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="17"
      height="17"
      viewBox="0 0 15 15"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <rect x="1" y="3" width="10" height="2" rx="0.5" fill="currentColor" />
      <rect x="1" y="6.5" width="13" height="2" rx="0.5" fill="currentColor" />
      <rect x="1" y="10" width="7" height="2" rx="0.5" fill="currentColor" />
    </svg>
  );
}

const HATCH_PROGRAM_ICONS: Record<(typeof HATCH_PROGRAM_ADMIN_NAV)[number]['key'], LucideIcon> = {
  overview: Gauge,
  companyResearch: Telescope,
  companyDna: Sparkles,
  course: BookOpen,
  teamProgress: BarChart3,
  programTeam: Users,
  setup: Wand2,
  settings: Settings,
};

const HATCH_LEARN_ICONS: Record<string, LucideIcon> = {
  learnOverview: GraduationCap,
  myTraining: BookOpen,
  history: History,
  learnLb: Medal,
};

type ManagerNavItem = { readonly label: string; readonly href: string; readonly icon: LucideIcon };

/** Manager/admin extras in the primary rail (currently none). */
const MANAGER_ITEMS: readonly ManagerNavItem[] = [];

function formatRoleLabel(raw: string | undefined | null): string {
  if (raw == null || String(raw).trim() === '') return 'Sales rep';
  let t = String(raw).trim();
  if (/^salesrep$/i.test(t)) return 'Sales rep';
  t = t.replace(/[_-]+/g, ' ');
  t = t.replace(/([a-z])([A-Z])/g, '$1 $2');
  t = t.replace(/\s+/g, ' ').trim();
  if (!t) return 'Sales rep';
  return t
    .split(' ')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

type NavIcon = LucideIcon | 'workspaceGrid' | 'modulesLines' | 'dnaHelix' | 'leaderboardBars';

function NavIconRenderer({ kind, className }: { kind: NavIcon; className?: string }) {
  if (kind === 'workspaceGrid') return <IconWorkspaceGrid className={className} />;
  if (kind === 'modulesLines') return <IconModulesStaggered className={className} />;
  if (kind === 'dnaHelix') return <IconDnaHelix className={className} />;
  if (kind === 'leaderboardBars') return <IconLeaderboardBars className={className} />;
  const I = kind as LucideIcon;
  return <I className={cn('h-[17px] w-[17px] shrink-0', className)} aria-hidden strokeWidth={2} />;
}

function SidebarNavLink({
  href,
  label,
  icon,
  active,
  collapsed,
  onNavigate,
  badge,
  badgeVariant,
  showDnaHealthDot,
  collapsedTitleDetail,
}: {
  href: string;
  label: string;
  icon: NavIcon;
  active: boolean;
  collapsed: boolean;
  onNavigate?: () => void;
  badge?: number;
  badgeVariant?: 'sessions' | 'alert';
  /** Company DNA: small dot when health &lt; 70 — only when this row is not the current page (avoid “double selected” look) */
  showDnaHealthDot?: boolean;
  /** Appended when sidebar is collapsed so icon-only rows stay informative (e.g. unread count). */
  collapsedTitleDetail?: string;
}) {
  const showBadge = badge !== undefined && badge > 0;
  const collapsedTitle =
    collapsed && collapsedTitleDetail ? `${label} — ${collapsedTitleDetail}` : collapsed ? label : undefined;
  return (
    <Link
      href={href}
      prefetch
      onClick={() => onNavigate?.()}
      title={collapsedTitle}
      aria-label={collapsed ? label : undefined}
      aria-current={active ? 'page' : undefined}
      className={cn('sn-ni', active && 'on')}
    >
      <span className="sn-ni__icon">
        <NavIconRenderer kind={icon} />
      </span>
      <span className="sn-ni__label hide-on-collapse">{label}</span>
      {showBadge ? (
        <span
          className={cn(
            'sn-ni__badge hide-on-collapse',
            badgeVariant === 'alert' ? 'sn-ni__badge--alert' : 'sn-ni__badge--sessions',
          )}
        >
          {badge! > 99 ? '99+' : badge}
        </span>
      ) : null}
      {showDnaHealthDot ? (
        <span className="sn-ni__dna-dot" title="Company DNA — profile below recommended completeness" aria-hidden />
      ) : null}
    </Link>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const { user, role, profile, signOut } = useAuthStore();
  useGamificationStore();

  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      const v = localStorage.getItem(LS_COLLAPSED);
      if (v !== null) return v === 'true';
      const legacy = localStorage.getItem(LS_LEGACY_EXPANDED);
      if (legacy !== null) return legacy === 'false';
    } catch {
      /* ignore */
    }
    return false;
  });

  useEffect(() => {
    try {
      localStorage.setItem(LS_COLLAPSED, String(collapsed));
    } catch {
      /* ignore */
    }
  }, [collapsed]);

  const isMobile = useIsMobile();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [navQuery, setNavQuery] = useState('');
  const [avatarError, setAvatarError] = useState(false);

  const effectiveCollapsed = isMobile ? false : collapsed;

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
  useEffect(() => {
    setAvatarError(false);
  }, [avatarUrl]);

  const displayName = user
    ? (() => {
        const d = displayNameFromAuth(user, profile);
        return d !== 'there' ? d : user.email?.split('@')[0] ?? 'SalesNest User';
      })()
    : 'SalesNest User';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('') || 'SN';

  const router = useRouter();

  const showTeam = role === 'manager' || role === 'admin';
  const showProgramAdminNav = role === 'owner' || role === 'admin';
  const canCreateModules = role === 'owner' || role === 'admin' || role === 'manager';
  const companyDna = useHatchAdminStore((s) => s.companyDna);
  const libraryModuleCount = useHatchAdminStore((s) => s.enhancedDashboard?.course_summary?.module_count ?? 0);
  const researchIndustry = (companyDna?.industry && companyDna.industry.trim()) || '';

  const showLearnNav =
    role === 'salesrep' ||
    role === 'manager' ||
    role === 'admin' ||
    (role === 'owner' && Boolean(pathname?.startsWith('/hatch/learn')));

  const learnNavItems = useMemo(
    () => [...HATCH_LEARN_NAV_BASE, ...(role === 'salesrep' ? [HATCH_LEARN_NAV_REP_LEADERBOARD] : [])],
    [role],
  );

  const programAdminNavItems = useMemo(() => {
    const inWorkspace = new Set([
      'overview',
      'course',
      'teamProgress',
      'companyResearch',
      'setup',
      'settings',
      'companyDna',
      'programTeam',
    ]);
    if (role === 'owner' || role === 'admin') {
      return HATCH_PROGRAM_ADMIN_NAV.filter((i) => !inWorkspace.has(i.key));
    }
    return HATCH_PROGRAM_ADMIN_NAV;
  }, [role]);

  const brandHomeHref = defaultAppHomeForRole(role);

  const isActiveHref = (href: string) => {
    if (href === '/home') return pathname === '/home' || pathname === '/';
    if (href === '/module') return pathname === '/module' || pathname.startsWith('/module/');
    if (href === '/settings/integrations') return pathname.startsWith('/settings/integrations');
    if (href === '/hatch/team-progress') return pathname.startsWith('/hatch/team-progress');
    if (href === '/dashboard') return pathname === '/dashboard' || pathname === '/workspace';
    if (href === '/workspace') return pathname === '/workspace';
    if (href === '/analytics') return pathname === '/analytics' || pathname.startsWith('/analytics/');
    if (href === '/companydna') return pathname.startsWith('/companydna') || pathname.startsWith('/company-dna');
    if (href === '/library') {
      return (
        pathname.startsWith('/library') ||
        pathname.startsWith('/modules') ||
        pathname.startsWith('/lab') ||
        pathname.startsWith('/hatch/admin/course') ||
        pathname.includes('/hatch/admin/preview/')
      );
    }
    if (href === '/lab') {
      return (
        pathname.startsWith('/lab') ||
        pathname.startsWith('/hatch/admin/course') ||
        pathname.includes('/hatch/admin/preview/')
      );
    }
    return pathname === href || (href !== '/' && pathname.startsWith(href));
  };

  const hidePrimaryRailForImmersiveHatchLearn =
    Boolean(pathname?.startsWith('/hatch')) && hatchLearnIsImmersivePathname(pathname ?? '');

  const workspaceHref = defaultAppHomeForRole(role);
  const workspaceLabel = role === 'owner' || role === 'admin' ? 'Workspace' : 'Home';

  const { data: unreadNotifications = 0 } = useNotificationsUnreadCountQuery(Boolean(user));

  const { data: dnaSidebar } = useQuery({
    queryKey: ['company-dna', 'sidebar'],
    queryFn: async () => {
      const r = await fetchCompanyDna();
      return r.data ?? null;
    },
    enabled: Boolean(user && (role === 'owner' || role === 'admin' || role === 'manager')),
    staleTime: 120_000,
  });
  const workspaceDnaAttention =
    dnaSidebar != null && typeof dnaSidebar.health_scores?.overall === 'number'
      ? dnaSidebar.health_scores.overall < 70
      : false;

  const primaryMenu = useMemo(
    () =>
      [
        { label: workspaceLabel, href: workspaceHref, icon: 'workspaceGrid' as const },
        { label: 'Analytics', href: '/analytics', icon: BarChart3 },
        { label: 'Team', href: '/leaderboard', icon: 'leaderboardBars' as const },
        ...(role === 'owner' || role === 'admin' || role === 'manager'
          ? [{ label: 'Company DNA', href: '/companydna', icon: 'dnaHelix' as const }]
          : []),
        {
          label: 'Module',
          href: '/library',
          icon: 'modulesLines' as const,
          badge: libraryModuleCount > 0 ? libraryModuleCount : undefined,
        },
      ],
    [workspaceHref, workspaceLabel, role, libraryModuleCount],
  );

  const accountMenu = useMemo(
    () =>
      [
        { label: 'Notifications', href: '/notifications', icon: Bell },
        { label: 'Settings', href: '/settings', icon: Settings },
      ] as const,
    [],
  );

  if (hidePrimaryRailForImmersiveHatchLearn) {
    return null;
  }

  const navQueryNorm = navQuery.trim().toLowerCase();
  const filterByQuery = <T extends { label: string }>(items: readonly T[]) =>
    navQueryNorm ? items.filter((item) => item.label.toLowerCase().includes(navQueryNorm)) : items;

  const filteredPrimary = filterByQuery(primaryMenu);
  const filteredAccount = filterByQuery(accountMenu);
  const filteredManagerItems = filterByQuery(MANAGER_ITEMS);
  const filteredLearnNavItems = filterByQuery(learnNavItems);
  const filteredProgramAdminNavItems = filterByQuery(programAdminNavItems);

  const desktopWidth = effectiveCollapsed ? 52 : 228;

  const asideStyle: CSSProperties = isMobile
    ? {
        width: 'min(85vw, 280px)',
        transition: 'transform 200ms cubic-bezier(0.4, 0, 0.2, 1)',
        flexShrink: 0,
      }
    : {
        width: desktopWidth,
        transition: 'width 200ms ease',
        flexShrink: 0,
      };

  const shellClass = cn('sn-sidebar', effectiveCollapsed && 'sn-sidebar--collapsed');

  return (
    <>
      {isMobile && (
        <header
          aria-label="SalesNest"
          className="fixed left-0 right-0 top-0 z-[60] flex items-center border-b border-[color:var(--line)] bg-[var(--s1)] px-3 md:hidden"
          style={{
            paddingTop: 'max(0px, env(safe-area-inset-top, 0px))',
            minHeight: 'calc(52px + env(safe-area-inset-top, 0px))',
          }}
        >
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--r-md)] text-[color:var(--t2)] transition-colors duration-150 hover:bg-[var(--s2)] focus-visible:outline-none"
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            aria-controls="sidebar"
          >
            <Menu className="h-5 w-5" />
          </button>
        </header>
      )}

      {isMobile && mobileOpen && (
        <button
          type="button"
          className="fixed inset-0 z-[55] bg-black/50 md:hidden"
          style={{ top: 'calc(52px + env(safe-area-inset-top, 0px))' }}
          aria-label="Close navigation menu"
          onClick={closeMobileMenu}
        />
      )}

      <aside
        id="sidebar"
        style={asideStyle}
        className={cn(
          shellClass,
          'fixed left-0 z-[58] border-r border-[color:var(--line2)]',
          'md:inset-y-0 md:translate-x-0',
          'bottom-0 top-[calc(52px+env(safe-area-inset-top,0px))] md:top-0',
          isMobile && !mobileOpen && '-translate-x-full',
          isMobile && mobileOpen && 'translate-x-0',
        )}
      >
        {isMobile && mobileOpen ? (
          <div className="sn-sidebar__logo-row">
            <Link
              href={brandHomeHref}
              onClick={closeMobileMenu}
              className="sn-sidebar__logo-mark"
              aria-label="SalesNest home"
            >
              <LogoMarkSvg />
            </Link>
            <span className="hide-on-collapse sn-sidebar__brand-wordmark">
              <span className="sn-sidebar__brand-sales">Sales</span>
              <span className="sn-sidebar__brand-nest">Nest</span>
            </span>
            <button
              type="button"
              onClick={closeMobileMenu}
              className="sn-sidebar__collapse-btn"
              aria-label="Close menu"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2} />
            </button>
          </div>
        ) : (
          <div className="sn-sidebar__logo-row">
            <Link
              href={brandHomeHref}
              onClick={closeMobileMenu}
              className="sn-sidebar__logo-mark"
              aria-label="SalesNest home"
            >
              <LogoMarkSvg />
            </Link>
            <span className="hide-on-collapse sn-sidebar__brand-wordmark min-w-0">
              <span className="sn-sidebar__brand-sales">Sales</span>
              <span className="sn-sidebar__brand-nest">Nest</span>
            </span>
            <button
              type="button"
              className="sn-sidebar__collapse-btn hidden md:inline-flex"
              aria-label={effectiveCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={effectiveCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              onClick={() => setCollapsed((c) => !c)}
            >
              {effectiveCollapsed ? (
                <ChevronRight strokeWidth={1.4} className="shrink-0" aria-hidden />
              ) : (
                <ChevronLeft strokeWidth={1.4} className="shrink-0" aria-hidden />
              )}
            </button>
          </div>
        )}

        {canCreateModules ? (
          <div className="mx-[10px] mb-2 mt-3">
            <Link
              href="/library/create"
              prefetch
              onClick={() => (isMobile ? closeMobileMenu() : undefined)}
              title={effectiveCollapsed ? 'New Module' : undefined}
              aria-label={effectiveCollapsed ? 'New Module' : undefined}
              className={cn(
                'sn-focus-ring flex w-full items-center justify-center rounded-[9px] border border-transparent bg-[color:var(--blue)] px-3 py-2 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-[color:color-mix(in_oklab,var(--blue)_86%,black)]',
                effectiveCollapsed ? 'h-9 px-0' : 'gap-2',
              )}
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden />
              <span className={cn(effectiveCollapsed && 'sr-only')}>New Module</span>
            </Link>
          </div>
        ) : null}

        <nav className="sn-sidebar__nav-wrap" aria-label="Main">
          {filteredPrimary.map((item) => (
            <SidebarNavLink
              key={item.href}
              href={item.href}
              label={item.label}
              icon={item.icon}
              active={isActiveHref(item.href)}
              collapsed={effectiveCollapsed}
              onNavigate={isMobile ? closeMobileMenu : undefined}
              badge={'badge' in item ? item.badge : undefined}
              showDnaHealthDot={
                workspaceDnaAttention &&
                item.href === '/companydna' &&
                !isActiveHref('/companydna')
              }
            />
          ))}

          {showTeam && filteredManagerItems.length > 0 ? (
            <>
              <p className="sn-sidebar__section-label hide-on-collapse">Team</p>
              {filteredManagerItems.map((item) => (
                <SidebarNavLink
                  key={item.href}
                  href={item.href}
                  label={item.label}
                  icon={item.icon}
                  active={isActiveHref(item.href)}
                  collapsed={effectiveCollapsed}
                  onNavigate={isMobile ? closeMobileMenu : undefined}
                />
              ))}
            </>
          ) : null}

          {showLearnNav ? (
            <>
              <p className="sn-sidebar__section-label hide-on-collapse">Learn</p>
              {filteredLearnNavItems.map((item) => {
                const Icon = HATCH_LEARN_ICONS[item.key];
                return (
                  <SidebarNavLink
                    key={item.key}
                    href={item.href}
                    label={item.label}
                    icon={Icon}
                    active={isHatchLearnNavActive(pathname ?? '', item)}
                    collapsed={effectiveCollapsed}
                    onNavigate={isMobile ? closeMobileMenu : undefined}
                  />
                );
              })}
            </>
          ) : null}

          {showProgramAdminNav ? (
            <>
              {filteredProgramAdminNavItems.map((item) => {
                const Icon = HATCH_PROGRAM_ICONS[item.key];
                return (
                  <SidebarNavLink
                    key={item.key}
                    href={item.href}
                    label={item.label}
                    icon={Icon}
                    active={isHatchProgramAdminNavActive(pathname ?? '', item)}
                    collapsed={effectiveCollapsed}
                    onNavigate={isMobile ? closeMobileMenu : undefined}
                  />
                );
              })}
            </>
          ) : null}

          {filteredAccount.map((item) => (
            <SidebarNavLink
              key={item.href}
              href={item.href}
              label={item.label}
              icon={item.icon}
              active={isActiveHref(item.href)}
              collapsed={effectiveCollapsed}
              onNavigate={isMobile ? closeMobileMenu : undefined}
              badge={item.href === '/notifications' && unreadNotifications > 0 ? unreadNotifications : undefined}
              badgeVariant={item.href === '/notifications' ? 'alert' : undefined}
              collapsedTitleDetail={
                item.href === '/notifications' && unreadNotifications > 0
                  ? `${unreadNotifications} unread`
                  : undefined
              }
            />
          ))}
        </nav>

        <div className="sn-sidebar__user-footer">
          <button
            type="button"
            className="shrink-0 rounded-full sn-focus-ring cursor-pointer hover:opacity-75 transition-opacity"
            aria-label="Go to profile"
            title={displayName}
            onClick={() => router.push('/profile')}
          >
            {showAvatar ? (
              // eslint-disable-next-line @next/next/no-img-element -- auth provider URL
              <img
                src={avatarUrl}
                alt=""
                className="size-6 shrink-0 rounded-full border border-[color:var(--line)] object-cover"
                width={24}
                height={24}
                onError={() => setAvatarError(true)}
              />
            ) : (
              <div className="sn-sidebar__avatar" aria-hidden>
                {initials}
              </div>
            )}
          </button>
          <div className="sn-sidebar__user-text hide-on-collapse">
            <div className="sn-sidebar__user-name-row">
              <p className="sn-sidebar__user-name">{displayName}</p>
              <span className="sn-sidebar__online-dot" title="Online" aria-label="Online" />
            </div>
            <p className="sn-sidebar__user-role">{formatRoleLabel(profile?.role ?? role)}</p>
          </div>
          <button
            type="button"
            onClick={() => void signOut('/auth/login')}
            className="sn-sidebar__logout-btn sn-focus-ring"
            title="Log out"
            aria-label="Log out"
          >
            <LogOut className="sn-sidebar__logout-icon" strokeWidth={2.5} aria-hidden />
          </button>
        </div>
      </aside>

      <div
        className="hidden shrink-0 md:block"
        style={{
          width: isMobile ? 0 : desktopWidth,
          transition: 'width 200ms ease',
        }}
        aria-hidden
      />
    </>
  );
}
