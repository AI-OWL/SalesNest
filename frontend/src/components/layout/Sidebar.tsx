'use client';

import { useState, useEffect, useMemo, useCallback, type CSSProperties, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Bell,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  LogOut,
  Link2,
  Menu,
  Settings,
  Users,
  Phone,
  X,
  BarChart3,
  BookOpen,
  History,
  Plus,
  Sparkles,
  Trophy,
  Plug,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from '@/lib/utils';
import { companyDnaWorkspaceQueryOptions } from '@/lib/companyDnaQuery';
import {
  prefetchAnalyticsNav,
  prefetchCompanyDnaNav,
  prefetchLibraryNav,
  prefetchWorkspaceNav,
} from '@/lib/nav/prefetchMainNav';
import { hatchLearnIsImmersivePathname } from '@/lib/hatchLearnImmersive';
import { useAuthStore } from '@/store/authStore';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { greetingFirstNameFromAuth } from '@/lib/utils/display';
import { useGamificationStore } from '@/store/gamificationStore';
import { useIsMobile } from '@/hooks/useMediaQuery';
import {
  HATCH_LEARN_NAV_BASE,
  isHatchLearnNavActive,
} from '@/lib/hatchSidebarNav';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { CALL_CAPTURE_LINK, CALL_CAPTURE_REVIEW } from '@/features/call-capture/labels';
import type { UserRole } from '@/store/authStore';
import { tourIdForNavItem } from '@/features/app-tour/tourSteps';
import { SALES_REP_CONNECTED_APPS_PATH } from '@/components/settings/settings-menu-config';
import { SidebarThemeToggle } from '@/components/layout/SidebarThemeToggle';
const LS_COLLAPSED = 'sb-collapsed';
const LS_LEGACY_EXPANDED = 'sn-sidebar';

function LogoMarkSvg() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
      <rect x="1" y="1" width="5" height="5" fill="white" />
      <rect x="8" y="1" width="5" height="5" fill="white" fillOpacity="0.45" />
      <rect x="1" y="8" width="5" height="5" fill="white" fillOpacity="0.45" />
      <rect x="8" y="8" width="5" height="5" fill="white" fillOpacity="0.2" />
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

const HATCH_LEARN_ICONS: Record<string, LucideIcon> = {
  learnScenarios: Phone,
  history: History,
};

/** Call capture — Google Meet / phone connect + post-call insights */
const CALL_CAPTURE_NAV_ITEMS = [
  { label: CALL_CAPTURE_LINK.navLabel, href: '/home/call-connect', icon: Link2 as NavIcon },
  { label: CALL_CAPTURE_REVIEW.navLabel, href: '/home/call-insights', icon: ClipboardList as NavIcon },
] as const;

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

type NavIcon = LucideIcon | 'workspaceGrid' | 'modulesLines';

function NavIconRenderer({ kind, className }: { kind: NavIcon; className?: string }) {
  if (kind === 'workspaceGrid') return <IconWorkspaceGrid className={className} />;
  if (kind === 'modulesLines') return <IconModulesStaggered className={className} />;
  const I = kind as LucideIcon;
  return <I className={cn('h-[17px] w-[17px] shrink-0', className)} aria-hidden />;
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
  onPrefetch,
  variant = 'default',
  tourId,
}: {
  href: string;
  label: string;
  icon: NavIcon;
  active: boolean;
  collapsed: boolean;
  onNavigate?: () => void;
  badge?: number;
  badgeVariant?: 'sessions' | 'alert';
  onPrefetch?: () => void;
  variant?: 'default' | 'cta';
  tourId?: string;
}) {
  const showBadge = badge !== undefined && badge > 0;
  return (
    <Link
      href={href}
      prefetch
      data-tour-id={tourId}
      onClick={() => onNavigate?.()}
      onMouseEnter={() => onPrefetch?.()}
      onFocus={() => onPrefetch?.()}
      title={collapsed ? label : undefined}
      aria-label={collapsed ? label : undefined}
      aria-current={active ? 'page' : undefined}
      className={cn('sn-ni', variant === 'cta' && 'sn-ni--cta', active && 'on')}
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
    </Link>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { user, profile, signOut } = useAuthStore();
  const role = useAuthRole();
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
  const showAvatar = role != null && role !== 'salesrep' && avatarUrl && !avatarError;
  useEffect(() => {
    setAvatarError(false);
  }, [avatarUrl]);

  const displayName = user
    ? (() => {
        const d = greetingFirstNameFromAuth(user, profile);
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

  const companyDna = useHatchAdminStore((s) => s.companyDna);
  const [libraryCourseCount, setLibraryCourseCount] = useState(0);
  useEffect(() => {
    const sync = (ev: Event) => {
      const n = (ev as CustomEvent<{ count?: number }>).detail?.count;
      if (typeof n === 'number' && n >= 0) setLibraryCourseCount(n);
    };
    window.addEventListener('library-courses-loaded', sync);
    return () => window.removeEventListener('library-courses-loaded', sync);
  }, []);
  const canCreateModules =
    role === 'admin';
  const researchIndustry = (companyDna?.industry && companyDna.industry.trim()) || '';

  const showLearnNav =
    role === 'admin' && Boolean(pathname?.startsWith('/hatch/learn'));

  const learnNavItems = useMemo(() => [...HATCH_LEARN_NAV_BASE], []);

  const brandHomeHref = role ? defaultAppHomeForRole(role) : '/workspace';

  const isActiveHref = (href: string) => {
    if (href === '/home/call-connect') {
      return pathname === '/home/call-connect' || pathname.startsWith('/home/call-connect/');
    }
    if (href === '/home/call-insights') {
      return pathname === '/home/call-insights' || pathname.startsWith('/home/call-insights/');
    }
    if (href === '/training') {
      return pathname === '/training' || pathname.startsWith('/training/');
    }
    if (href === '/hatch/learn/history') {
      return pathname === '/hatch/learn/history' || pathname.startsWith('/hatch/learn/history/');
    }
    if (href === '/home') return pathname === '/home' || pathname === '/';
    if (href === '/home/programs') {
      return pathname === '/home/programs' || pathname.startsWith('/home/programs/');
    }
    if (href === '/module') return pathname === '/module' || pathname.startsWith('/module/');
    if (href === '/settings/integrations') return pathname.startsWith('/settings/integrations');
    if (href === '/settings') return pathname === '/settings';
    if (href === '/hatch/team-progress') return pathname.startsWith('/hatch/team-progress');
    if (href === '/dashboard') return pathname === '/dashboard' || pathname === '/workspace';
    if (href === '/workspace') return pathname === '/workspace';
    if (href === '/analytics') return pathname === '/analytics' || pathname.startsWith('/analytics/');
    if (href === '/team')
      return pathname.startsWith('/team') || pathname.startsWith('/sessions') || pathname === '/leaderboard';
    if (href === '/companydna') return pathname.startsWith('/companydna') || pathname.startsWith('/company-dna');
    if (href === '/library/create') {
      return pathname === '/library/create' || pathname.startsWith('/library/create?')
    }
    if (href === '/library') {
      const onLibraryBrowse =
        pathname === '/library' ||
        (pathname.startsWith('/library/') &&
          !pathname.startsWith('/library/create') &&
          !pathname.startsWith('/library/new') &&
          !pathname.startsWith('/library/history'));
      return (
        onLibraryBrowse ||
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

  const workspaceHref = role ? defaultAppHomeForRole(role) : '/workspace';
  const workspaceLabel = role === 'admin' ? 'Workspace' : 'Home';

  const { data: dnaSidebar } = useQuery({
    ...companyDnaWorkspaceQueryOptions(),
    enabled: Boolean(user && (role === 'admin')),
  });
  
  const workspaceDnaAttention =
    dnaSidebar != null && typeof dnaSidebar.health_scores?.overall === 'number'
      ? dnaSidebar.health_scores.overall < 70
      : false;

  const roleNavLoading = role == null;

  const navPrefetchForHref = useCallback(
    (href: string) => {
      if (href === '/library' || href === '/library/create') {
        prefetchLibraryNav();
        return;
      }
      if (href === '/workspace' || href === '/dashboard') {
        prefetchWorkspaceNav();
        return;
      }
      if (href === '/analytics') {
        prefetchAnalyticsNav(queryClient);
        return;
      }
      if (href === '/companydna') {
        prefetchCompanyDnaNav(queryClient);
      }
    },
    [queryClient],
  );

  const primaryMenu = useMemo(() => {
    if (role == null) return [];
    if (role === 'salesrep') {
      return [
        { label: workspaceLabel, href: workspaceHref, icon: 'workspaceGrid' as const },
        { label: 'Courses', href: '/home/programs', icon: BookOpen },
        { label: 'Analytics', href: '/hatch/learn/analytics', icon: BarChart3 },
        ...CALL_CAPTURE_NAV_ITEMS,
        { label: 'Training Hub', href: '/training', icon: Phone },
        { label: 'Leaderboard', href: '/hatch/learn/leaderboard', icon: Trophy },
        { label: 'History', href: '/hatch/learn/history', icon: History },
      ];
    }

    const items: Array<{
      label: string
      href: string
      icon: NavIcon
      badge?: number
      variant?: 'default' | 'cta'
    }> = []
    if (canCreateModules) {
      items.push({ label: 'New course', href: '/library/create', icon: Plus, variant: 'cta' })
    }
    items.push(
      { label: workspaceLabel, href: workspaceHref, icon: 'workspaceGrid' as const },
      ...CALL_CAPTURE_NAV_ITEMS,
      { label: 'Analytics', href: '/analytics', icon: BarChart3 },
      { label: 'Team', href: '/team', icon: Users },
      ...(role === 'admin'
        ? [{ label: 'Company DNA', href: '/companydna', icon: Sparkles }]
        : []),
      {
        label: 'Library',
        href: '/library',
        icon: 'modulesLines' as const,
        badge: libraryCourseCount > 0 ? libraryCourseCount : undefined,
      },
      { label: 'Integrations', href: '/settings/integrations', icon: Briefcase },
    )
    return items
  }, [workspaceHref, workspaceLabel, role, libraryCourseCount, canCreateModules]);

  /** Settings moved to in-page icon on rep home + Hatch learn surfaces — keep sidebar focused on navigation. */
  const accountMenu = useMemo((): readonly { label: string; href: string; icon: LucideIcon }[] => [], []);

  const desktopWidth = effectiveCollapsed ? 52 : 240;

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

  if (hidePrimaryRailForImmersiveHatchLearn) {
    return null;
  }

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
          'fixed left-0 z-[58] border-r border-[color:var(--line)]',
          'md:inset-y-0 md:translate-x-0',
          'bottom-0 top-[calc(52px+env(safe-area-inset-top,0px))] md:top-0',
          isMobile && !mobileOpen && '-translate-x-full',
          isMobile && mobileOpen && 'translate-x-0 shadow-xl',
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
              className="sn-sidebar__collapse-btn md:flex hidden"
              aria-label={effectiveCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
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

        <nav className="sn-sidebar__nav-wrap" aria-label="Main" aria-busy={roleNavLoading}>
          {roleNavLoading ? (
            <div className="space-y-1.5 px-2 py-1" aria-label="Loading navigation">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 rounded-lg px-2 py-2.5">
                  <div className="size-9 shrink-0 animate-pulse rounded-md bg-[color:var(--s3)]" aria-hidden />
                  <div
                    className={cn(
                      'h-4 flex-1 max-w-[9rem] animate-pulse rounded bg-[color:var(--s3)]',
                      effectiveCollapsed && 'hide-on-collapse',
                    )}
                    aria-hidden
                  />
                </div>
              ))}
            </div>
          ) : (
            primaryMenu.map((item) => (
              <SidebarNavLink
                key={item.href}
                href={item.href}
                label={item.label}
                icon={item.icon}
                active={isActiveHref(item.href)}
                collapsed={effectiveCollapsed}
                onNavigate={isMobile ? closeMobileMenu : undefined}
                badge={'badge' in item && typeof item.badge === 'number' ? item.badge : undefined}
                variant={item.variant}
                onPrefetch={() => navPrefetchForHref(item.href)}
                tourId={tourIdForNavItem(item.href, item.label)}
              />
            ))
          )}

          {showLearnNav ? (
            <>
              {learnNavItems.map((item) => {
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

          {accountMenu.map((item) => (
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
        </nav>

        <div className="sn-sidebar__utility-section">
          <div className="sn-sidebar__divider" />
          <div className="px-[7px] pb-1">
            <SidebarNavLink
              href="/notifications"
              label="Notifications"
              icon={Bell}
              active={isActiveHref('/notifications')}
              collapsed={effectiveCollapsed}
              onNavigate={isMobile ? closeMobileMenu : undefined}
              tourId="nav-notifications"
            />
            {role === 'salesrep' ? (
              <SidebarNavLink
                href={SALES_REP_CONNECTED_APPS_PATH}
                label="Connected apps"
                icon={Plug}
                active={isActiveHref(SALES_REP_CONNECTED_APPS_PATH)}
                collapsed={effectiveCollapsed}
                onNavigate={isMobile ? closeMobileMenu : undefined}
              />
            ) : null}
            <SidebarNavLink
              href="/settings"
              label="Settings"
              icon={Settings}
              active={isActiveHref('/settings')}
              collapsed={effectiveCollapsed}
              onNavigate={isMobile ? closeMobileMenu : undefined}
              tourId="nav-settings"
            />
          </div>
        </div>

        <div className="sn-sidebar__user-footer">
          <button
            type="button"
            className={cn(
              'flex min-w-0 flex-1 items-center gap-2.5 rounded-lg border-0 bg-transparent p-0 text-left',
              'cursor-pointer transition-opacity hover:opacity-80 sn-focus-ring',
            )}
            aria-label={`Open ${displayName}'s profile`}
            title="Profile"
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
            <div className="sn-sidebar__user-text hide-on-collapse">
              <p className="sn-sidebar__user-name">{displayName}</p>
              <p className="sn-sidebar__user-role">
                {role == null ? 'Loading…' : formatRoleLabel(profile?.role ?? role)}
              </p>
            </div>
          </button>
          <div className="sn-sidebar__footer-actions">
            <SidebarThemeToggle collapsed={effectiveCollapsed} />
            <button
              type="button"
              className="sn-sidebar__logout-btn sn-focus-ring"
              aria-label="Log out"
              title="Log out"
              onClick={() => void signOut('/auth/login')}
            >
              <LogOut className="sn-sidebar__logout-icon" strokeWidth={2} aria-hidden />
            </button>
          </div>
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
