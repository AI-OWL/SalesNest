'use client';

import { useState, useEffect, useMemo, useCallback, useRef, Fragment, Suspense, type CSSProperties, type ReactNode } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Menu,
  Users,
  Phone,
  X,
  Building2,
  BarChart3,
  BookOpen,
  History,
  Plus,
  Trophy,
  LayoutDashboard,
  TrendingUp,
  UserCog,
  Zap,
  ShieldCheck,
  ClipboardList,
  Inbox,
  MapPin,
  ReceiptText,
  CreditCard,
  MessageSquare,
  UsersRound,
  RefreshCw,
  Briefcase,
  Headset,
  Gauge,
  Plug,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from '@/lib/utils';
import {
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
import { isOwnerRole, isPlatformAdminRole, isStaffRole } from '@/lib/auth/roles';
import { PLATFORM_OPS_NAV_ITEMS } from '@/features/platform-ops/nav';
import {
  fetchBriefingUnreadCount,
  ownerBriefingUnreadQueryKey,
} from '@/features/owner-portfolio/briefing';
import { useAuthReadyForApi } from '@/lib/auth/useAuthReadyForApi';
import type { UserRole } from '@/store/authStore';
import { tourIdForNavItem } from '@/features/app-tour/tourSteps';
import { ownerAnalyticsHref, isOwnerPortfolioAnalyticsPath } from '@/lib/analytics/ownerAnalyticsUrlState';
import { ownerTrainingHref, isOwnerTrainingHubPath, isOwnerTrainingLegacyPath } from '@/lib/owner/ownerTrainingUrlState';
import { prefetchRepHomeCourseData } from '@/features/home/repHomeQueries';
import { getTrainingDashboard } from '@/features/training/api';
import { trainingDashboardQueryKey, TRAINING_DASHBOARD_STALE_MS } from '@/features/training/dashboardQuery';
import { GlobalChromeActions } from '@/components/layout/GlobalChromeActions';
import { SidebarRepProgress } from '@/components/layout/SidebarRepProgress';
import { SidebarProfileMenu } from '@/components/layout/SidebarProfileMenu';
import { SalesNestLogo } from '@/components/layout/SalesNestLogo';
import { CommandPaletteTrigger } from '@/components/command/CommandPalette';
import { StoreSwitcher } from '@/components/layout/StoreSwitcher';
import { last30Days, rangeQuery } from '@/components/overview/overviewRange';
import { useOverviewKpis } from '@/components/workspace/AdminOverviewKpis';
import { useNavCounts } from '@/features/call-review/api';
import { AdminCreateMenu, AdminLiveStatus, AdminSubNav } from '@/features/admin-portal/AdminShell';
import { ADMIN_NAV, findNav, hasSubNav, moduleHome, type NavModule } from '@/features/admin-portal/nav';
import { legacyPath } from '@/features/admin-portal/routes';

const LS_COLLAPSED = 'sb-collapsed';
const LS_LEGACY_EXPANDED = 'sn-sidebar';
/** v3: accordion groups start closed on login; prior keys may have left sections open. */
const LS_NAV_GROUPS = 'sb-nav-groups-v4';
const LS_NAV_GROUPS_LEGACY = ['sb-nav-groups-v2', 'sb-nav-groups'] as const;

type NavGroupId =
  | 'executive'
  | 'analysis'
  | 'operations'
  | 'admin-analytics'
  | 'admin-training'
  | 'admin-coaching'
  | 'admin-team'
  | 'admin-account'
  | 'rep-coaching'
  | 'rep-analytics'
  | 'rep-training'
  | 'rep-team'
  | 'rep-account';

/** Sidebar accordion sections start closed on login. */
const NAV_GROUP_DEFAULTS: Record<NavGroupId, boolean> = {
  executive: false,
  analysis: false,
  operations: false,
  'admin-analytics': false,
  'admin-training': false,
  'admin-coaching': true,
  'admin-team': false,
  'admin-account': false,
  'rep-coaching': false,
  'rep-analytics': false,
  'rep-training': false,
  'rep-team': false,
  'rep-account': false,
};

function readStoredNavGroups(): Record<NavGroupId, boolean> {
  if (typeof window === 'undefined') return { ...NAV_GROUP_DEFAULTS };
  try {
    // Drop prior keys that defaulted sections open after login.
    for (const key of LS_NAV_GROUPS_LEGACY) {
      localStorage.removeItem(key);
    }
    const raw = localStorage.getItem(LS_NAV_GROUPS);
    if (!raw) return { ...NAV_GROUP_DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<Record<NavGroupId, boolean>>;
    return {
      executive: parsed.executive ?? NAV_GROUP_DEFAULTS.executive,
      analysis: parsed.analysis ?? NAV_GROUP_DEFAULTS.analysis,
      operations: parsed.operations ?? NAV_GROUP_DEFAULTS.operations,
      'admin-analytics': parsed['admin-analytics'] ?? NAV_GROUP_DEFAULTS['admin-analytics'],
      'admin-training': parsed['admin-training'] ?? NAV_GROUP_DEFAULTS['admin-training'],
      'admin-coaching': parsed['admin-coaching'] ?? NAV_GROUP_DEFAULTS['admin-coaching'],
      'admin-team': parsed['admin-team'] ?? NAV_GROUP_DEFAULTS['admin-team'],
      'admin-account': parsed['admin-account'] ?? NAV_GROUP_DEFAULTS['admin-account'],
      'rep-coaching': parsed['rep-coaching'] ?? NAV_GROUP_DEFAULTS['rep-coaching'],
      'rep-analytics': parsed['rep-analytics'] ?? NAV_GROUP_DEFAULTS['rep-analytics'],
      'rep-training': parsed['rep-training'] ?? NAV_GROUP_DEFAULTS['rep-training'],
      'rep-team': parsed['rep-team'] ?? NAV_GROUP_DEFAULTS['rep-team'],
      'rep-account': parsed['rep-account'] ?? NAV_GROUP_DEFAULTS['rep-account'],
    };
  } catch {
    return { ...NAV_GROUP_DEFAULTS };
  }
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

function formatRoleLabel(raw: string | undefined | null): string {
  if (raw == null || String(raw).trim() === '') return 'Sales rep';
  let t = String(raw).trim();
  if (/^salesrep$/i.test(t)) return 'Sales rep';
  if (/^salesnest[-_]admin$/i.test(t)) return 'Platform admin';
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

function SidebarNavSection({
  label,
  collapsed,
  id,
}: {
  label: string;
  collapsed: boolean;
  id?: string;
}) {
  if (collapsed) {
    return (
      <div className="mx-auto my-2 flex w-full flex-col items-center" role="presentation">
        <span id={id} className="sr-only">
          {label}
        </span>
        <div className="h-px w-8 bg-[color:var(--line2)]" aria-hidden />
      </div>
    );
  }
  return (
    <p id={id} className="sn-sidebar__section-label">
      {label}
    </p>
  );
}

function SidebarNavGroupHeader({
  label,
  open,
  onToggle,
  collapsed,
}: {
  label: string;
  open: boolean;
  onToggle: () => void;
  collapsed: boolean;
}) {
  if (collapsed) return <div className="mx-auto my-1.5 h-px w-8 bg-[color:var(--line2)]" />;
  return (
    <button
      type="button"
      className="sn-sidebar__section-toggle"
      aria-expanded={open}
      onClick={onToggle}
    >
      <span className="sn-sidebar__section-label sn-sidebar__section-label--toggle">{label}</span>
      <ChevronDown
        className={cn('sn-sidebar__section-chevron', open && 'sn-sidebar__section-chevron--open')}
        strokeWidth={2}
        aria-hidden
      />
    </button>
  );
}

type BadgeVariant = 'sessions' | 'alert' | 'warn';

function NavBadge({ count, variant, label }: { count: number; variant?: BadgeVariant; label?: string }) {
  return (
    <span
      className={cn('sn-ni__badge hide-on-collapse', `sn-ni__badge--${variant ?? 'sessions'}`)}
      title={label}
    >
      {count > 99 ? '99+' : count}
      {label ? <span className="sr-only">, {label}</span> : null}
    </span>
  );
}

const variantDot = (v?: BadgeVariant) => (v === 'alert' ? 'bg-[color:var(--r)]' : 'bg-[color:var(--a)]');

function SidebarNavLink({
  href,
  label,
  icon,
  active,
  collapsed,
  onNavigate,
  badge,
  badgeVariant,
  badgeLabel,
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
  badgeVariant?: BadgeVariant;
  badgeLabel?: string;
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
      title={collapsed ? (showBadge && badgeLabel ? `${label}: ${badgeLabel}` : label) : undefined}
      aria-label={collapsed ? (showBadge && badgeLabel ? `${label}: ${badgeLabel}` : label) : undefined}
      aria-current={active ? 'page' : undefined}
      className={cn('sn-ni', variant === 'cta' && 'sn-ni--cta', active && 'on')}
    >
      <span className="sn-ni__icon relative">
        <NavIconRenderer kind={icon} />
        {collapsed && showBadge && badgeLabel ? (
          <span className={cn('sn-ni__dot', variantDot(badgeVariant))} aria-hidden />
        ) : null}
      </span>
      <span className="sn-ni__label hide-on-collapse">{label}</span>
      {showBadge ? (
        <NavBadge count={badge!} variant={badgeVariant} label={badgeLabel} />
      ) : null}
    </Link>
  );
}

/** useSearchParams opts the caller out of static prerender unless it sits in Suspense; isolating it here keeps
 *  every shell page prerenderable while the sidebar still tracks the analytics ?section= tab. */
function AnalyticsSectionWatcher({ onChange }: { onChange: (section: string) => void }) {
  const pathname = usePathname();
  const rawSection = useSearchParams()?.get('section');
  const section = pathname?.startsWith('/hatch/learn/analytics')
    ? rawSection === 'courses'
      ? 'courses'
      : rawSection === 'voice' || rawSection === 'voice-delivery' || rawSection === 'training-calls' || !rawSection
        ? 'training-calls'
        : (rawSection ?? 'training-calls')
    : rawSection === 'voice' || rawSection === 'voice-delivery'
      ? 'training-calls'
      : (rawSection ?? 'training-calls');
  useEffect(() => onChange(section), [section, onChange]);
  return null;
}

/** `admin` swaps in the admin portal menu. */
export function Sidebar({ admin = false }: { admin?: boolean }) {
  const rawPathname = usePathname();
  const pathname = rawPathname && legacyPath(rawPathname);
  const [analyticsSection, setAnalyticsSection] = useState('training-calls');
  const queryClient = useQueryClient();
  const { user, profile } = useAuthStore();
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

  const [navGroups, setNavGroups] = useState<Record<NavGroupId, boolean>>(readStoredNavGroups);
  const prevAuthUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    try {
      localStorage.setItem(LS_NAV_GROUPS, JSON.stringify(navGroups));
    } catch {
      /* ignore */
    }
  }, [navGroups]);

  const toggleNavGroup = useCallback((id: NavGroupId) => {
    setNavGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  /** On login / account switch, collapse every accordion so Overview starts clean. */
  useEffect(() => {
    const nextId = user?.id ?? null;
    const prev = prevAuthUserIdRef.current;
    if (prev === undefined) {
      prevAuthUserIdRef.current = nextId;
      return;
    }
    if (nextId && nextId !== prev) {
      setNavGroups({ ...NAV_GROUP_DEFAULTS });
      try {
        localStorage.setItem(LS_NAV_GROUPS, JSON.stringify(NAV_GROUP_DEFAULTS));
      } catch {
        /* ignore */
      }
    } else if (!nextId && prev) {
      setNavGroups({ ...NAV_GROUP_DEFAULTS });
      try {
        localStorage.removeItem(LS_NAV_GROUPS);
      } catch {
        /* ignore */
      }
    }
    prevAuthUserIdRef.current = nextId;
  }, [user?.id]);

  const isMobile = useIsMobile();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  const forceEditorRail = Boolean(
    pathname && /^\/hatch\/admin\/course\/modules\/[^/]+\/?$/.test(pathname),
  );
  const forceExpandedCourseView = Boolean(
    pathname &&
      !forceEditorRail &&
      (pathname.startsWith('/library/courses/') ||
        pathname === '/library/courses' ||
        pathname.startsWith('/hatch/admin/course')),
  );
  const adminNav = admin ? findNav(rawPathname ?? '') : null;
  const adminModuleId = adminNav?.module.id;
  /** Large module whose side panel was dismissed to see the full sidebar. */
  const [dismissed, setDismissed] = useState<string | null>(null);
  useEffect(() => {
    setDismissed(null);
  }, [adminModuleId]);
  // Detail pages, editors, and live calls keep the plain sidebar.
  const panelModule = !isMobile && adminNav?.link && hasSubNav(adminNav.module) ? adminNav.module : null;
  const subNav = panelModule && dismissed !== panelModule.id ? panelModule : null;

  const effectiveCollapsed = isMobile
    ? false
    : forceEditorRail
      ? true
      : forceExpandedCourseView
        ? false
        : panelModule
          ? Boolean(subNav)
          : collapsed;
  const toggleCollapsed = () => {
    if (panelModule) setDismissed(subNav ? panelModule.id : null);
    else setCollapsed((c) => !c);
  };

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
    if (!isMobile || !mobileOpen) {
      if (!isMobile) document.body.style.removeProperty('overflow');
      return;
    }
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.removeProperty('overflow');
    };
  }, [isMobile, mobileOpen]);

  const closeMobileMenu = () => setMobileOpen(false);

  const avatarUrl = user?.user_metadata?.avatar_url;
  const showAvatar =
    role != null && role !== 'salesrep' && !isPlatformAdminRole(role) && avatarUrl && !avatarError;
  useEffect(() => {
    setAvatarError(false);
  }, [avatarUrl]);

  const displayName = user
    ? (() => {
        const d = greetingFirstNameFromAuth(user, profile);
        return d !== 'there' ? d : 'SalesNest User';
      })()
    : 'SalesNest User';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('') || 'SN';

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
  const authReady = useAuthReadyForApi();
  const briefingUnread = useQuery({
    queryKey: ownerBriefingUnreadQueryKey,
    queryFn: async () => {
      const res = await fetchBriefingUnreadCount();
      if (res.error || !res.data) return 0;
      return res.data.count;
    },
    enabled: authReady && isOwnerRole(role),
    staleTime: 30_000,
    refetchInterval: authReady && isOwnerRole(role) ? 60_000 : false,
    refetchOnWindowFocus: true,
  });
  const briefingUnreadCount = briefingUnread.data ?? 0;
  const researchIndustry = (companyDna?.industry && companyDna.industry.trim()) || '';

  const showLearnNav =
    role != null && isStaffRole(role) && Boolean(pathname?.startsWith('/hatch/learn'));

  const learnNavItems = useMemo(() => [...HATCH_LEARN_NAV_BASE], []);

  const brandHomeHref = role ? defaultAppHomeForRole(role) : '/workspace';

  const isActiveHref = (target: string) => {
    const href = target.replace(/\?filter=.*$/, '');
    if (href === '/app') return pathname === '/app';
    if (href === '/home') return pathname === '/home' || pathname === '/';
    if (href === '/home/programs') {
      return pathname === '/home/programs' || pathname.startsWith('/home/programs/');
    }
    if (href === '/module') return pathname === '/module' || pathname.startsWith('/module/');
    if (href === '/settings/integrations') return pathname.startsWith('/settings/integrations');
    if (href === '/settings' || href.startsWith('/settings?')) return pathname === '/settings';
    if (href === '/hatch/team-progress') return pathname.startsWith('/hatch/team-progress');
    if (href === '/owner') {
      return pathname === '/owner';
    }
    if (href === '/owner/locations') {
      return pathname === '/owner/locations' || pathname.startsWith('/owner/locations/');
    }
    if (href.startsWith('/owner/analytics')) {
      return isOwnerPortfolioAnalyticsPath(pathname ?? '');
    }
    if (href === '/owner/briefing') {
      return pathname === '/owner/briefing' || pathname.startsWith('/owner/briefing/');
    }
    if (href.startsWith('/owner/training')) {
      return isOwnerTrainingHubPath(pathname ?? '') || isOwnerTrainingLegacyPath(pathname ?? '');
    }
    if (href === '/ops/overview') {
      return pathname === '/ops' || pathname === '/ops/overview';
    }
    if (href.startsWith('/ops/')) {
      return pathname === href || pathname.startsWith(`${href}/`);
    }
    if (href === '/dashboard') return pathname === '/dashboard' || pathname === '/workspace';
    if (href === '/workspace') return pathname === '/workspace';
    if (href.startsWith('/analytics?section=') || href.startsWith('/analytics?')) {
      // Admin Analytics deep-links still highlight the Analytics nav item on any /analytics view.
      return pathname === '/analytics' || pathname.startsWith('/analytics/');
    }
    if (href.startsWith('/hatch/learn/analytics?section=')) {
      const section = href.split('section=')[1]?.split('&')[0];
      return (
        pathname.startsWith('/hatch/learn/analytics') &&
        !pathname.startsWith('/hatch/learn/analytics/progress') &&
        analyticsSection === section
      );
    }
    if (href === '/hatch/learn/analytics/progress') {
      return pathname === '/hatch/learn/analytics/progress' || pathname.startsWith('/hatch/learn/analytics/progress/');
    }
    if (href === '/hatch/learn/analytics') {
      return (
        pathname.startsWith('/hatch/learn/analytics') &&
        !pathname.startsWith('/hatch/learn/analytics/progress')
      );
    }
    if (href === '/analytics') return pathname === '/analytics' || pathname.startsWith('/analytics/');
    if (href === '/team/calls') return pathname.startsWith('/team/calls');
    if (href === '/teams') return pathname === '/teams' || pathname.startsWith('/teams/');
    if (href === '/team' || href.startsWith('/team?'))
      return (
        (pathname.startsWith('/team') &&
          !pathname.startsWith('/team/calls') &&
          !pathname.startsWith('/teams')) ||
        pathname.startsWith('/sessions')
      );
    if (href === '/companydna') return pathname.startsWith('/companydna') || pathname.startsWith('/company-dna');
    if (href === '/training/history') {
      return pathname === '/training/history' || pathname.startsWith('/training/history/');
    }
    if (href === '/training') {
      return (
        pathname === '/training' ||
        (pathname.startsWith('/training/') &&
          !pathname.startsWith('/training/history') &&
          !pathname.startsWith('/training/scenarios'))
      );
    }
    if (href === '/open-house') {
      return pathname === '/open-house' || pathname.startsWith('/open-house/');
    }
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
  const roleNavLoading = role == null;

  const adminCounts = authReady && admin;
  const { data: counts } = useNavCounts(adminCounts);
  const [teamRange] = useState(() => rangeQuery(last30Days()));
  const { data: teamKpis } = useOverviewKpis(null, teamRange, adminCounts);
  const repsNeedingAttention = teamKpis?.roster?.filter((r) => r.needs_attention).length ?? 0;

  const navPrefetchForHref = useCallback(
    (target: string) => {
      const href = legacyPath(target.split('?')[0]);
      if (href === '/home' || href === '/home/programs') {
        if (user?.id) {
          void prefetchRepHomeCourseData(queryClient, user.id).catch(() => {});
        }
        return;
      }
      if (href === '/training' && user?.id) {
        void queryClient.prefetchQuery({
          queryKey: trainingDashboardQueryKey(user.id),
          queryFn: ({ signal }) => getTrainingDashboard(signal),
          staleTime: TRAINING_DASHBOARD_STALE_MS,
        });
        return;
      }
      if (href === '/library' || href === '/library/create') {
        prefetchLibraryNav();
        return;
      }
      if (href === '/workspace' || href === '/dashboard') {
        prefetchWorkspaceNav(queryClient);
        return;
      }
      if (href === '/companydna') {
        prefetchCompanyDnaNav(queryClient);
      }
    },
    [queryClient, user?.id],
  );

  type NavLinkItem = {
    kind?: 'link';
    label: string;
    href: string;
    icon: NavIcon;
    badge?: number;
    badgeVariant?: BadgeVariant;
    badgeLabel?: string;
    variant?: 'default' | 'cta';
  };

  type NavItem =
    | NavLinkItem
    | { kind: 'section'; label: string }
    | {
        kind: 'group';
        id: NavGroupId;
        label: string;
        /** With an icon the group reads as one nav row that expands. */
        icon?: NavIcon;
        items: NavLinkItem[];
      };

  const primaryMenu = useMemo((): NavItem[] => {
    if (role == null) return [];
    if (isPlatformAdminRole(role)) {
      return PLATFORM_OPS_NAV_ITEMS.map((item) => ({
        label: item.label,
        href: item.href,
        icon: item.icon,
      }));
    }
    if (role === 'salesrep') {
      // Practice desk + Work Board stay off sidenav; routes remain reachable by URL.
      // Streak, Settings, and Profile stay in the sidebar footer (not listed here).
      return [
        { label: 'Overview', href: workspaceHref, icon: 'workspaceGrid' as const },
        {
          kind: 'group',
          id: 'rep-coaching',
          label: 'Deals & coaching',
          items: [
            { label: 'Performance', href: '/app', icon: Gauge },
            { label: 'Deals', href: '/app/deals', icon: Briefcase },
            { label: 'Real calls', href: '/app/calls', icon: Headset },
            { label: 'Micro-drills', href: '/app/practice', icon: Zap },
            { label: 'Review queue', href: '/app/review-queue', icon: Inbox },
            { label: 'Connections', href: '/app/integrations', icon: Plug },
          ],
        },
        {
          kind: 'group',
          id: 'rep-analytics',
          label: 'Your progress',
          items: [
            { label: 'My Progress', href: '/hatch/learn/analytics/progress', icon: TrendingUp },
            { label: 'Analytics', href: '/hatch/learn/analytics', icon: BarChart3 },
          ],
        },
        {
          kind: 'group',
          id: 'rep-training',
          label: 'Training',
          items: [
            { label: 'Courses', href: '/home/programs', icon: BookOpen },
            { label: 'Knowledge practice', href: '/practice', icon: RefreshCw },
            { label: 'Role play', href: '/training', icon: Phone },
            { label: 'Practice history', href: '/hatch/learn/history', icon: History },
          ],
        },
        {
          kind: 'group',
          id: 'rep-team',
          label: 'Team',
          items: [
            { label: 'Your teams', href: '/team?tab=teams', icon: UsersRound },
            { label: 'Leaderboard', href: '/hatch/learn/leaderboard', icon: Trophy },
            { label: 'Flock', href: '/flock', icon: MessageSquare },
          ],
        },
      ];
    }

    // ── Owner: flat nav (analytics tabs live on /owner/analytics) ─────────
    if (isOwnerRole(role)) {
      return [
        { label: 'Branches', href: '/owner/locations', icon: MapPin },
        { label: 'Portfolio Health', href: '/owner', icon: LayoutDashboard },
        {
          label: 'Briefing',
          href: '/owner/briefing',
          icon: Inbox,
          badge: briefingUnreadCount > 0 ? briefingUnreadCount : undefined,
          badgeVariant: 'alert',
        },
        { label: 'Training & content', href: ownerTrainingHref('dna'), icon: BookOpen },
        { label: 'Analytics', href: ownerAnalyticsHref('people'), icon: BarChart3 },
        { label: 'Billing', href: '/billing', icon: CreditCard },
        { label: 'Team & Managers', href: '/owner/managers', icon: UserCog },
        { label: 'Flock', href: '/flock', icon: MessageSquare },
      ];
    }

    return [];
  }, [workspaceHref, role, briefingUnreadCount]);

  // Landing inside the coaching group reveals where you are.
  const inCoaching = /^\/app(\/|$)/.test(pathname ?? '');
  useEffect(() => {
    if (inCoaching) setNavGroups((prev) => (prev['rep-coaching'] ? prev : { ...prev, 'rep-coaching': true }));
  }, [inCoaching, user?.id]);

  /** A counted link opens straight on the items behind the number. */
  const adminBadges = useMemo(() => {
    const out: Record<string, Pick<NavLinkItem, 'href' | 'badge' | 'badgeVariant' | 'badgeLabel'>> = {};
    const counted = (path: string, count: number | undefined, filter: string, noun: [string, string], badgeVariant: BadgeVariant) => {
      if (count) out[path] = { href: `${path}?filter=${filter}`, badge: count, badgeVariant, badgeLabel: `${count} ${noun[count === 1 ? 0 : 1]}` };
    };
    counted('/admin/teams', repsNeedingAttention, 'attention', ['rep needs attention', 'reps need attention'], 'warn');
    counted('/admin/roleplay/practice', counts?.overdue_roleplays, 'overdue', ['overdue roleplay', 'overdue roleplays'], 'warn');
    counted('/admin/calls', counts?.flagged_calls, 'flagged', ['flagged call to review', 'flagged calls to review'], 'alert');
    counted('/admin/calls/deal-risk', counts?.deals_at_risk, 'at_risk', ['deal at risk', 'deals at risk'], 'alert');
    if (libraryCourseCount > 0) out['/admin/roleplay/courses'] = { href: '/admin/roleplay/courses', badge: libraryCourseCount };
    return out;
  }, [libraryCourseCount, counts, repsNeedingAttention]);

  const renderAdminModule = (m: NavModule) => {
    const inside = m.id === adminModuleId;
    const flagged = m.links.map((l) => adminBadges[l.href]).filter((b) => b?.badgeLabel);
    const total = flagged.reduce((sum, b) => sum + (b.badge ?? 0), 0);
    const variant: BadgeVariant = flagged.some((b) => b.badgeVariant === 'alert') ? 'alert' : 'warn';
    const totalLabel = flagged.length === 1 ? flagged[0].badgeLabel : `${total} items need attention`;
    const home = moduleHome(m);
    const href = adminBadges[home]?.href ?? home;
    const plain = adminBadges[home]?.badgeLabel ? undefined : adminBadges[home]?.badge;

    return (
      <SidebarNavLink
        key={m.id}
        href={href}
        label={m.label}
        icon={m.icon}
        active={inside}
        collapsed={effectiveCollapsed}
        badge={total || plain}
        badgeVariant={total ? variant : undefined}
        badgeLabel={total ? totalLabel : undefined}
        onPrefetch={() => navPrefetchForHref(home)}
        tourId={m.tour}
        onNavigate={() => {
          setDismissed(null);
          if (isMobile) closeMobileMenu();
        }}
      />
    );
  };

  const desktopWidth = effectiveCollapsed ? 72 : 240;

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
          {role != null ? (
            <div className="ml-auto flex min-w-0 shrink items-center gap-2 pr-0.5">
              <CommandPaletteTrigger className="h-8 w-auto max-w-[9.5rem] px-2.5 [&>kbd]:hidden" />
              <GlobalChromeActions showAccountControls variant="floating" />
            </div>
          ) : null}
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
        <Suspense fallback={null}>
          <AnalyticsSectionWatcher onChange={setAnalyticsSection} />
        </Suspense>
        {isMobile && mobileOpen ? (
          <div className="sn-sidebar__logo-row">
            <Link
              href={brandHomeHref}
              onClick={closeMobileMenu}
              className="sn-sidebar__logo-full min-w-0 flex-1"
              aria-label="SalesNest home"
            >
              <span className="flex min-w-0 flex-col">
                <SalesNestLogo variant="full" className="text-base sm:text-lg max-w-[min(180px,100%)]" />
              </span>
            </Link>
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
              className={effectiveCollapsed ? 'sn-sidebar__logo-mark' : 'sn-sidebar__logo-full min-w-0'}
              aria-label="SalesNest home"
            >
              {effectiveCollapsed ? (
                <SalesNestLogo variant="mark" className="h-8 w-8" />
              ) : (
                <span className="flex min-w-0 flex-col">
                  <SalesNestLogo variant="full" className="text-base sm:text-lg max-w-[min(180px,100%)]" />
                </span>
              )}
            </Link>
            {!forceEditorRail && !forceExpandedCourseView ? (
              <button
                type="button"
                className="sn-sidebar__collapse-btn md:flex hidden"
                aria-label={effectiveCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                onClick={toggleCollapsed}
              >
                {effectiveCollapsed ? (
                  <ChevronRight strokeWidth={1.4} className="shrink-0" aria-hidden />
                ) : (
                  <ChevronLeft strokeWidth={1.4} className="shrink-0" aria-hidden />
                )}
              </button>
            ) : null}
          </div>
        )}

        {role === 'admin' ? <StoreSwitcher collapsed={effectiveCollapsed} /> : null}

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
          ) : admin ? (
            <>
              <AdminCreateMenu collapsed={effectiveCollapsed} onNavigate={isMobile ? closeMobileMenu : undefined} />
              {ADMIN_NAV.filter((m) => !m.hidden).map(renderAdminModule)}
            </>
          ) : (
            primaryMenu.map((item, idx) => {
              if (item.kind === 'section') {
                return (
                  <SidebarNavSection
                    key={`section-${item.label}-${idx}`}
                    label={item.label}
                    collapsed={effectiveCollapsed}
                  />
                );
              }

              if (item.kind === 'group') {
                const open = effectiveCollapsed || Boolean(navGroups[item.id]);
                const links = open
                  ? item.items.map((linkItem) => (
                      <SidebarNavLink
                        key={linkItem.href}
                        href={linkItem.href}
                        label={linkItem.label}
                        icon={linkItem.icon}
                        active={isActiveHref(linkItem.href)}
                        collapsed={effectiveCollapsed}
                        onNavigate={isMobile ? closeMobileMenu : undefined}
                        badge={
                          'badge' in linkItem && typeof linkItem.badge === 'number'
                            ? linkItem.badge
                            : undefined
                        }
                        badgeVariant={
                          'badgeVariant' in linkItem ? linkItem.badgeVariant : undefined
                        }
                        badgeLabel={linkItem.badgeLabel}
                        variant={'variant' in linkItem ? linkItem.variant : undefined}
                        onPrefetch={() => navPrefetchForHref(linkItem.href)}
                        tourId={tourIdForNavItem(linkItem.href, linkItem.label)}
                      />
                    ))
                  : null;
                if (item.icon && !effectiveCollapsed) {
                  const total = item.items.reduce((sum, l) => sum + (l.badge ?? 0), 0);
                  const urgent = item.items.some((l) => l.badge && l.badgeVariant === 'alert');
                  const inside = item.items.some((l) => isActiveHref(l.href));
                  return (
                    <Fragment key={`group-${item.id}`}>
                      <button
                        type="button"
                        aria-expanded={open}
                        aria-controls={`nav-${item.id}`}
                        onClick={() => toggleNavGroup(item.id)}
                        className={cn('sn-ni w-full text-left', inside && !open && 'on')}
                      >
                        <span className="sn-ni__icon">
                          <NavIconRenderer kind={item.icon} />
                        </span>
                        <span className="sn-ni__label">{item.label}</span>
                        {!open && total > 0 ? (
                          <NavBadge count={total} variant={urgent ? 'alert' : 'warn'} label={`${total} items need attention`} />
                        ) : null}
                        <ChevronDown
                          className={cn('sn-sidebar__section-chevron !mr-0', open && 'sn-sidebar__section-chevron--open')}
                          aria-hidden
                        />
                      </button>
                      <div id={`nav-${item.id}`} hidden={!open} className="sn-sidebar__subnav">
                        {links}
                      </div>
                    </Fragment>
                  );
                }
                return (
                  <Fragment key={`group-${item.id}`}>
                    <SidebarNavGroupHeader
                      label={item.label}
                      open={open}
                      collapsed={effectiveCollapsed}
                      onToggle={() => toggleNavGroup(item.id)}
                    />
                    {links}
                  </Fragment>
                );
              }

              const linkItem = item as Extract<typeof item, { href: string }>;
              return (
                <SidebarNavLink
                  key={linkItem.href}
                  href={linkItem.href}
                  label={linkItem.label}
                  icon={linkItem.icon}
                  active={isActiveHref(linkItem.href)}
                  collapsed={effectiveCollapsed}
                  onNavigate={isMobile ? closeMobileMenu : undefined}
                  badge={'badge' in linkItem && typeof linkItem.badge === 'number' ? linkItem.badge : undefined}
                  badgeVariant={
                    'badgeVariant' in linkItem ? linkItem.badgeVariant : undefined
                  }
                  badgeLabel={linkItem.badgeLabel}
                  variant={'variant' in linkItem ? linkItem.variant : undefined}
                  onPrefetch={() => navPrefetchForHref(linkItem.href)}
                  tourId={tourIdForNavItem(linkItem.href, linkItem.label)}
                />
              );
            })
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

        </nav>

        <div className="sn-sidebar__utility-section">
          {role === 'salesrep' ? <SidebarRepProgress collapsed={effectiveCollapsed} /> : null}
          {admin && !effectiveCollapsed ? <AdminLiveStatus /> : null}
          {!effectiveCollapsed ? (
            <div className="min-w-0 px-2 pb-1.5">
              <CommandPaletteTrigger className="h-9 w-full min-w-0 max-w-full" />
            </div>
          ) : null}
          <div className="sn-sidebar__chrome-bar">
            <GlobalChromeActions
              variant="sidebar"
              collapsed={effectiveCollapsed}
              showAccountControls
            />
          </div>
        </div>

        <div className="sn-sidebar__user-footer">
          <SidebarProfileMenu
            displayName={displayName}
            roleLabel={role == null ? 'Loading…' : formatRoleLabel(profile?.role ?? role)}
            initials={initials}
            avatarUrl={avatarUrl}
            showAvatar={showAvatar}
            collapsed={effectiveCollapsed}
            isAdmin={role === 'admin'}
            onAvatarError={() => setAvatarError(true)}
          />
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

      {subNav ? (
        <AdminSubNav
          key={subNav.id}
          module={subNav}
          current={adminNav?.link?.href}
          hrefFor={(l) => adminBadges[l.href]?.href ?? l.href}
          badge={(l) => {
            const b = adminBadges[l.href];
            return b?.badge ? <NavBadge count={b.badge} variant={b.badgeVariant} label={b.badgeLabel} /> : null;
          }}
        />
      ) : null}
    </>
  );
}
