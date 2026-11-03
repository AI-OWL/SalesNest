'use client';

import { useState, useEffect, useMemo, useCallback, useRef, Fragment, Suspense, type CSSProperties, type ReactNode } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Dna,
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
  Plug,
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
  DoorOpen,
  KanbanSquare,
  User,
  Headphones,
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
import { isOwnerRole, isPlatformAdminRole, isStaffRole } from '@/lib/auth/roles';
import { PLATFORM_OPS_NAV_ITEMS } from '@/features/platform-ops/nav';
import {
  fetchBriefingUnreadCount,
  ownerBriefingUnreadQueryKey,
} from '@/features/owner-portfolio/briefing';
import { useAuthReadyForApi } from '@/lib/auth/useAuthReadyForApi';
import type { UserRole } from '@/store/authStore';
import { tourIdForNavItem } from '@/features/app-tour/tourSteps';
import { prefetchRepHomeCourseData } from '@/features/home/repHomeQueries';
import { getTrainingDashboard } from '@/features/training/api';
import { trainingDashboardQueryKey, TRAINING_DASHBOARD_STALE_MS } from '@/features/training/dashboardQuery';
import { SALES_REP_CONNECTED_APPS_PATH } from '@/components/settings/settings-menu-config';
import { GlobalChromeActions } from '@/components/layout/GlobalChromeActions';
import { SidebarRepProgress } from '@/components/layout/SidebarRepProgress';
import { SidebarProfileMenu } from '@/components/layout/SidebarProfileMenu';
import { SalesNestLogo } from '@/components/layout/SalesNestLogo';
import { CommandPaletteTrigger } from '@/components/command/CommandPalette';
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
  | 'admin-team'
  | 'admin-account'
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
  'admin-team': false,
  'admin-account': false,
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
      'admin-team': parsed['admin-team'] ?? NAV_GROUP_DEFAULTS['admin-team'],
      'admin-account': parsed['admin-account'] ?? NAV_GROUP_DEFAULTS['admin-account'],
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

/** useSearchParams opts the caller out of static prerender unless it sits in Suspense; isolating it here keeps
 *  every shell page prerenderable while the sidebar still tracks the analytics ?section= tab. */
function AnalyticsSectionWatcher({ onChange }: { onChange: (section: string) => void }) {
  const pathname = usePathname();
  const rawSection = useSearchParams()?.get('section');
  const section =
    pathname?.startsWith('/hatch/learn/analytics')
      ? rawSection === 'courses'
        ? 'courses'
        : 'voice'
      : (rawSection ?? 'team');
  useEffect(() => onChange(section), [section, onChange]);
  return null;
}

export function Sidebar() {
  const pathname = usePathname();
  const [analyticsSection, setAnalyticsSection] = useState('team');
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
  const effectiveCollapsed = isMobile
    ? false
    : forceEditorRail
      ? true
      : forceExpandedCourseView
        ? false
        : collapsed;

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
        return d !== 'there' ? d : user.email?.split('@')[0] ?? 'SalesNest User';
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
  const canCreateModules = isStaffRole(role);
  const researchIndustry = (companyDna?.industry && companyDna.industry.trim()) || '';

  const showLearnNav =
    role != null && isStaffRole(role) && Boolean(pathname?.startsWith('/hatch/learn'));

  const learnNavItems = useMemo(() => [...HATCH_LEARN_NAV_BASE], []);

  const brandHomeHref = role ? defaultAppHomeForRole(role) : '/workspace';

  const isActiveHref = (href: string) => {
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
    if (href === '/owner/people') {
      return pathname === '/owner/people' || pathname.startsWith('/owner/people/');
    }
    if (href === '/owner/benchmarking') {
      return pathname === '/owner/benchmarking' || pathname.startsWith('/owner/benchmarking/');
    }
    if (href === '/owner/leaderboards') {
      return pathname === '/owner/leaderboards' || pathname.startsWith('/owner/leaderboards/');
    }
    if (href === '/owner/coaching') {
      return pathname === '/owner/coaching' || pathname.startsWith('/owner/coaching/');
    }
    if (href === '/owner/briefing') {
      return pathname === '/owner/briefing' || pathname.startsWith('/owner/briefing/');
    }
    if (href === '/owner/training-dna') {
      return pathname === '/owner/training-dna' || pathname.startsWith('/owner/training-dna/');
    }
    if (href === '/ops/overview') {
      return pathname === '/ops' || pathname === '/ops/overview';
    }
    if (href.startsWith('/ops/')) {
      return pathname === href || pathname.startsWith(`${href}/`);
    }
    if (href === '/dashboard') return pathname === '/dashboard' || pathname === '/workspace';
    if (href === '/workspace') return pathname === '/workspace';
    if (href.startsWith('/analytics?section=')) {
      const section = href.split('section=')[1]?.split('&')[0];
      return pathname === '/analytics' && analyticsSection === section;
    }
    if (href.startsWith('/hatch/learn/analytics?section=')) {
      const section = href.split('section=')[1]?.split('&')[0];
      return (
        pathname.startsWith('/hatch/learn/analytics') &&
        analyticsSection === section
      );
    }
    if (href === '/hatch/learn/analytics') {
      return pathname.startsWith('/hatch/learn/analytics') && analyticsSection === 'voice';
    }
    if (href === '/analytics') return pathname === '/analytics' || pathname.startsWith('/analytics/');
    if (href === '/team/calls') return pathname.startsWith('/team/calls');
    if (href === '/team')
      return (
        (pathname.startsWith('/team') && !pathname.startsWith('/team/calls')) ||
        pathname.startsWith('/sessions') ||
        pathname === '/leaderboard'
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
  const { data: dnaSidebar } = useQuery({
    ...companyDnaWorkspaceQueryOptions(),
    enabled: Boolean(user && isStaffRole(role)),
  });
  
  const workspaceDnaAttention =
    dnaSidebar != null && typeof dnaSidebar.health_scores?.overall === 'number'
      ? dnaSidebar.health_scores.overall < 70
      : false;

  const roleNavLoading = role == null;

  const navPrefetchForHref = useCallback(
    (href: string) => {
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
      if (href === '/analytics') {
        prefetchAnalyticsNav(queryClient);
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
    badgeVariant?: 'sessions' | 'alert';
    variant?: 'default' | 'cta';
  };

  type NavItem =
    | NavLinkItem
    | { kind: 'section'; label: string }
    | {
        kind: 'group';
        id: NavGroupId;
        label: string;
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
      return [
        { label: 'Overview', href: workspaceHref, icon: 'workspaceGrid' as const },
        { label: 'Work Board', href: '/work-board', icon: KanbanSquare },
        {
          kind: 'group',
          id: 'rep-analytics',
          label: 'Analytics',
          items: [
            { label: 'Training Hub', href: '/hatch/learn/analytics?section=voice', icon: Phone },
            { label: 'Courses', href: '/hatch/learn/analytics?section=courses', icon: BookOpen },
          ],
        },
        {
          kind: 'group',
          id: 'rep-training',
          label: 'Training',
          items: [
            { label: 'Courses', href: '/home/programs', icon: BookOpen },
            { label: 'Training Hub', href: '/training', icon: Phone },
            { label: 'Practice desk', href: '/open-house', icon: DoorOpen },
            { label: 'Practice history', href: '/hatch/learn/history', icon: History },
          ],
        },
        {
          kind: 'group',
          id: 'rep-team',
          label: 'Team',
          items: [
            { label: 'Your Team', href: '/hatch/learn/leaderboard', icon: Trophy },
            { label: 'Flock', href: '/flock', icon: MessageSquare },
          ],
        },
        {
          kind: 'group',
          id: 'rep-account',
          label: 'Account',
          items: [{ label: 'Connected apps', href: SALES_REP_CONNECTED_APPS_PATH, icon: Plug }],
        },
      ];
    }

    // ── Owner: grouped nav matching the image design ──────────────────────
    if (isOwnerRole(role)) {
      return [
        {
          kind: 'group',
          id: 'executive',
          label: 'Executive Suite',
          items: [
            { label: 'Branches', href: '/owner/locations', icon: MapPin },
            { label: 'Portfolio Health', href: '/owner', icon: LayoutDashboard },
            {
              label: 'Briefing',
              href: '/owner/briefing',
              icon: Inbox,
              badge: briefingUnreadCount > 0 ? briefingUnreadCount : undefined,
              badgeVariant: 'alert',
            },
            { label: 'Training & DNA', href: '/owner/training-dna', icon: BookOpen },
          ],
        },
        {
          kind: 'group',
          id: 'analysis',
          label: 'Analytics',
          items: [
            { label: 'People Readiness', href: '/owner/people', icon: ShieldCheck },
            { label: 'Benchmarking', href: '/owner/benchmarking', icon: TrendingUp },
            { label: 'Leaderboards', href: '/owner/leaderboards', icon: Trophy },
            { label: 'Coaching & Actions', href: '/owner/coaching', icon: ClipboardList },
            { label: 'Cost Analysis', href: '/owner/cost-analysis', icon: ReceiptText },
          ],
        },
        // Operations
        {
          kind: 'group',
          id: 'operations',
          label: 'Operations',
          items: [
            { label: 'Work Board', href: '/work-board', icon: KanbanSquare },
            { label: 'Billing', href: '/billing', icon: CreditCard },
            { label: 'Team & Managers', href: '/owner/managers', icon: UserCog },
            {
              label: 'Content Library',
              href: '/library',
              icon: 'modulesLines' as const,
              badge: libraryCourseCount > 0 ? libraryCourseCount : undefined,
            },
            { label: 'Company Information Editor', href: '/companydna', icon: Dna },
            { label: 'Flock', href: '/flock', icon: MessageSquare },
            { label: 'Practice desk', href: '/open-house', icon: DoorOpen },
          ],
        },
      ];
    }

    // ── Admin nav ─────────────────────────────────────────────────────────
    // Top-level (ungrouped): the things used every day — Overview, Work Board,
    // Training Hub, Call History. Groups hold their own remaining items:
    // - Team = roster, org-wide call review, and Flock (My Team, Team Calls, Flock).
    // - Analytics = the /analytics page's sections (Team, Training, Training Hub, CRM, Onboarding).
    // - Training = everything used to build and run practice content (Company Information,
    //   Library, Practice desk).
    // - Account = rarely used, high stakes — integrations, billing, profile.
    const items: NavItem[] = [];
    if (canCreateModules) {
      items.push({ label: 'New Course', href: '/library/create', icon: Plus, variant: 'cta' as const });
    }
    items.push(
      { label: 'Overview', href: workspaceHref, icon: 'workspaceGrid' as const },
      { label: 'Work Board', href: '/work-board', icon: KanbanSquare },
      { label: 'Training Hub', href: '/training', icon: Phone },
      { label: 'Call History', href: '/training/history', icon: History },
      {
        kind: 'group',
        id: 'admin-team',
        label: 'Team',
        items: [
          { label: 'My Team', href: '/team', icon: Users },
          { label: 'Team Calls', href: '/team/calls', icon: Headphones },
          { label: 'Team Results', href: '/team/results', icon: BarChart3 },
          { label: 'Flock', href: '/flock', icon: MessageSquare },
        ],
      },
      {
        kind: 'group',
        id: 'admin-analytics',
        label: 'Analytics',
        items: [
          { label: 'Team', href: '/analytics?section=team', icon: Users },
          { label: 'Training', href: '/analytics?section=courses', icon: BookOpen },
          { label: 'Training Hub', href: '/analytics?section=voice', icon: Phone },
          { label: 'CRM', href: '/analytics?section=crm', icon: Building2 },
          { label: 'Onboarding', href: '/analytics?section=onboarding', icon: ClipboardList },
        ],
      },
      {
        kind: 'group',
        id: 'admin-training',
        label: 'Training',
        items: [
          { label: 'Company Information', href: '/companydna', icon: Dna },
          {
            label: 'Library',
            href: '/library',
            icon: 'modulesLines' as const,
            badge: libraryCourseCount > 0 ? libraryCourseCount : undefined,
          },
          { label: 'Practice desk', href: '/open-house', icon: DoorOpen },
        ],
      },
      {
        kind: 'group',
        id: 'admin-account',
        label: 'Account',
        items: [
          { label: 'Integrations', href: '/settings/integrations', icon: Plug },
          { label: 'Billing', href: '/billing', icon: CreditCard },
          { label: 'Profile', href: '/profile', icon: User },
        ],
      },
    );
    return items;
  }, [workspaceHref, role, libraryCourseCount, canCreateModules, briefingUnreadCount]);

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
              <SalesNestLogo variant="full" className="text-base sm:text-lg max-w-[min(180px,100%)]" />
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
                <SalesNestLogo variant="full" className="text-base sm:text-lg max-w-[min(180px,100%)]" />
              )}
            </Link>
            {!forceEditorRail && !forceExpandedCourseView ? (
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
            ) : null}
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
                        variant={'variant' in linkItem ? linkItem.variant : undefined}
                        onPrefetch={() => navPrefetchForHref(linkItem.href)}
                        tourId={tourIdForNavItem(linkItem.href, linkItem.label)}
                      />
                    ))
                  : null;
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
    </>
  );
}
