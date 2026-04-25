'use client';

import { useState, useEffect, useRef, useMemo, type CSSProperties, type ElementType } from 'react';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  User,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Layers,
  Users,
  Trophy,
  Link2,
  Bell,
  BarChart3,
  BookOpen,
  Wand2,
  Sparkles,
  Settings,
  HelpCircle,
  Telescope,
  History,
  Menu,
  X,
  Gauge,
  GraduationCap,
  Medal,
  Mic,
  Search,
} from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { hatchLearnIsImmersivePathname } from '@/lib/hatchLearnImmersive';
import { useAuthStore } from '@/store/authStore';
import { displayNameFromAuth } from '@/lib/utils/display';
import { useGamificationStore } from '@/store/gamificationStore';
import { SalesNestLogo } from '@/components/layout/SalesNestLogo';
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
import type { UserRole } from '@/store/authStore';

// ── Workspace nav ──
// Training Hub (/training) is sales-rep practice only.
// Reps: Sessions + Leaderboard. Owners/admins: program row includes Sessions (/sessions); tail is Leaderboard only.
const SESSIONS_LEADER = [
  { label: 'Sessions', href: '/sessions', icon: Mic },
  { label: 'Leaderboard', href: '/leaderboard', icon: Trophy },
] as const;

const LEADERBOARD_TAIL = [{ label: 'Leaderboard', href: '/leaderboard' as const, icon: Trophy }] as const;

const INTEGRATIONS_ITEM = {
  label: 'Integrations',
  href: '/settings/integrations' as const,
  icon: Link2,
};

const MODULE_ITEM = {
  label: 'Module',
  href: '/module' as const,
  icon: Layers,
};

const NOTIFICATIONS_ITEM = {
  label: 'Notifications',
  href: '/notifications' as const,
  icon: Bell,
};

const PROFILE_ITEM = {
  label: 'Profile',
  href: '/profile' as const,
  icon: User,
};

const SETTINGS_ITEM = {
  label: 'Settings',
  href: '/settings' as const,
  icon: Settings,
};

const HELP_ITEM = {
  label: 'Help & support',
  href: '/help' as const,
  icon: HelpCircle,
};

/** First-class program operator links (order matters). Intelligence Hub lives only under Program administration. */
const PROGRAM_PRIORITY_WORKSPACE = [
  { label: 'Workspace', href: '/dashboard' as const, icon: BookOpen },
  { label: 'Sessions', href: '/sessions' as const, icon: Mic },
  MODULE_ITEM,
  INTEGRATIONS_ITEM,
] as const;

const TRAINING_HUB = {
  label: 'Training Hub',
  href: '/training' as const,
  icon: Layers,
};

const DASHBOARD_ITEM = {
  label: 'Home',
  href: '/home' as const,
  icon: LayoutDashboard,
};

type SidebarNavItem = {
  label: string;
  href: string;
  icon: ElementType;
};

function workspaceNavForRole(role: UserRole | undefined): SidebarNavItem[] {
  const training = role === 'salesrep' ? [TRAINING_HUB] : [];
  const repSessionsLeader = [...SESSIONS_LEADER];

  if (role === 'owner' || role === 'admin') {
    const priority = [...PROGRAM_PRIORITY_WORKSPACE];
    if (role === 'admin') {
      return [...priority, DASHBOARD_ITEM, ...training, ...LEADERBOARD_TAIL];
    }
    return [...priority, ...training, ...LEADERBOARD_TAIL];
  }

  return [DASHBOARD_ITEM, ...training, ...repSessionsLeader, PROFILE_ITEM, NOTIFICATIONS_ITEM, HELP_ITEM, SETTINGS_ITEM, INTEGRATIONS_ITEM];
}

// Manager / admin — org visibility (between workspace and program surfaces)
const MANAGER_ITEMS = [
  { label: 'Team insights', href: '/analytics/team', icon: Users },
] as const;

const HATCH_PROGRAM_ICONS: Record<(typeof HATCH_PROGRAM_ADMIN_NAV)[number]['key'], ElementType> = {
  overview: Gauge,
  companyResearch: Telescope,
  companyDna: Sparkles,
  course: BookOpen,
  teamProgress: BarChart3,
  programTeam: Users,
  setup: Wand2,
  settings: Settings,
};

const HATCH_LEARN_ICONS: Record<string, ElementType> = {
  learnOverview: GraduationCap,
  myTraining: BookOpen,
  history: History,
  learnLb: Medal,
};

function NavSectionLabel({
  label,
  navLabelsExpanded,
}: {
  label: string;
  navLabelsExpanded: boolean;
}) {
  return navLabelsExpanded ? (
    <p
      className="px-3 pt-4 pb-1.5 text-[10px] font-semibold uppercase tracking-widest"
      style={{ color: 'var(--sn-text-3)' }}
    >
      {label}
    </p>
  ) : (
    <div className="mx-1 mb-2 mt-3 h-px bg-border/40" />
  );
}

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
          'relative w-full flex items-center rounded-xl border text-sm font-medium transition-all duration-150 no-underline',
          isExpanded ? 'gap-2.5 px-2.5 py-2.5 sm:gap-3 sm:px-3' : 'justify-center px-0 py-2.5 min-h-[40px]',
          isActive
            ? 'border-primary/25 bg-primary/[0.12] text-primary'
            : 'border-transparent text-slate-400 hover:border-white/[0.08] hover:bg-white/[0.04] hover:text-slate-100',
        )}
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
          <span
            className="absolute left-0 top-[18%] bottom-[18%] w-[2px] rounded-r bg-primary shadow-[0_0_12px_hsl(var(--primary)/0.45)]"
            aria-hidden
          />
        )}

        {/* Icon + attention dot */}
        <div className="relative flex-shrink-0">
          <Icon className={cn('w-[18px] h-[18px]', isActive ? 'text-primary opacity-100' : 'opacity-80')} />
          {showRedDot && !isActive && (
            <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-primary shadow-[0_0_6px_hsl(var(--primary)/0.5)]" />
          )}
          {badge !== undefined && badge > 0 && !isExpanded && (
            <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-primary shadow-[0_0_6px_hsl(var(--primary)/0.45)]" />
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
          <span className="ml-auto flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold tabular-nums text-primary-foreground shadow-sm">
            {badge > 99 ? '99+' : badge}
          </span>
        )}
      </Link>

      {/* Tooltip when collapsed */}
      {!isExpanded && hovered && !suppressCollapsedTooltip && (
        <div
          role="tooltip"
          className="fixed z-[200] pointer-events-none whitespace-nowrap rounded-lg border border-white/[0.12] bg-[#0D1117] px-2.5 py-1.5 text-xs font-semibold text-slate-100 shadow-xl"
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
  const { user, role, profile, signOut } = useAuthStore();
  useGamificationStore(); // keep store hydrated for future use
  const [avatarError, setAvatarError] = useState(false);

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
  const [navQuery, setNavQuery] = useState('');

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

  const showTeam = role === 'manager' || role === 'admin';
  const showProgramAdminNav = role === 'owner' || role === 'admin';
  const companyDna = useHatchAdminStore((s) => s.companyDna);
  const researchIndustry = (companyDna?.industry && companyDna.industry.trim()) || '';

  const showLearnNav =
    role === 'salesrep' ||
    role === 'manager' ||
    role === 'admin' ||
    (role === 'owner' && Boolean(pathname?.startsWith('/hatch/learn')));

  const learnNavItems = [
    ...HATCH_LEARN_NAV_BASE,
    ...(role === 'salesrep' ? [HATCH_LEARN_NAV_REP_LEADERBOARD] : []),
  ];

  const workspaceNavItems = useMemo(() => workspaceNavForRole(role), [role]);

  const programAdminNavItems = useMemo(() => {
    const inWorkspace = new Set(['overview', 'course', 'teamProgress', 'companyResearch', 'setup', 'settings', 'companyDna', 'programTeam']);
    if (role === 'owner' || role === 'admin') {
      return HATCH_PROGRAM_ADMIN_NAV.filter((i) => !inWorkspace.has(i.key));
    }
    return HATCH_PROGRAM_ADMIN_NAV;
  }, [role]);

  const brandHomeHref = defaultAppHomeForRole(role);

  const isActive = (href: string) => {
    if (href === '/home') return pathname === '/home' || pathname === '/';
    if (href === '/module') return pathname === '/module' || pathname.startsWith('/module/');
    if (href === '/settings/integrations') return pathname.startsWith('/settings/integrations');
    if (href === '/hatch/team-progress') return pathname.startsWith('/hatch/team-progress');
    if (href === '/dashboard') return pathname === '/dashboard';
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

  if (hidePrimaryRailForImmersiveHatchLearn) {
    return null;
  }

  const navLabelsExpanded = isMobile ? true : isExpanded;
  const sidebarW = isExpanded ? 220 : 64;
  const navQueryNorm = navQuery.trim().toLowerCase();

  const filterByQuery = <T extends { label: string }>(items: readonly T[]) =>
    navQueryNorm ? items.filter((item) => item.label.toLowerCase().includes(navQueryNorm)) : items;

  const filteredWorkspaceNavItems = filterByQuery(workspaceNavItems);
  const filteredManagerItems = filterByQuery(MANAGER_ITEMS);
  const filteredLearnNavItems = filterByQuery(learnNavItems);
  const filteredProgramAdminNavItems = filterByQuery(programAdminNavItems);
  const filteredProgramUtilityItems = filterByQuery([PROFILE_ITEM, NOTIFICATIONS_ITEM, HELP_ITEM, SETTINGS_ITEM] as const);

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
          className="fixed left-0 right-0 top-0 z-[60] flex items-center border-b border-[color:var(--sn-border)] bg-[var(--bg-surface)] px-3 shadow-sm backdrop-blur-md md:hidden"
          style={{
            paddingTop: 'max(0px, env(safe-area-inset-top, 0px))',
            minHeight: 'calc(3.5rem + env(safe-area-inset-top, 0px))',
          }}
        >
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-100 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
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
        style={asideStyle}
        className={cn(
          'fixed left-0 z-[58] flex flex-col overflow-hidden border-r border-[color:var(--sn-border)] bg-[var(--bg-surface)] shadow-sm',
          'motion-reduce:transition-none',
          'md:inset-y-0 md:translate-x-0',
          'bottom-0 top-[calc(3.5rem+env(safe-area-inset-top,0px))] md:top-0',
          isMobile && !mobileOpen && '-translate-x-full',
          isMobile && mobileOpen && 'translate-x-0 shadow-xl'
        )}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(70% 35% at 15% 0%, rgba(45,212,191,0.08), transparent 48%), radial-gradient(55% 28% at 90% 92%, rgba(99,102,241,0.06), transparent 52%)',
          }}
        />
        {/* ── Logo row: mobile drawer = brand block on top (logo + close); desktop = unchanged ── */}
        {isMobile && navLabelsExpanded ? (
          <div className="relative z-[1] select-none border-b border-[color:var(--sn-border)] px-4 pb-4 pt-3">
            <div className="flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <Link
                  href={brandHomeHref}
                  onClick={closeMobileMenu}
                  className="min-w-0 flex-1 rounded-lg pt-0.5 outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={role === 'owner' ? 'SalesNest — program overview' : 'SalesNest — home'}
                >
                  <SalesNestLogo className="h-10 w-auto max-w-[min(100%,220px)]" />
                </Link>
                <button
                  type="button"
                  onClick={closeMobileMenu}
                  className="shrink-0 rounded-xl p-2.5 text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"
                  aria-label="Close menu"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div
              className={cn(
                'relative z-[1] flex items-center overflow-hidden pb-2 pt-4 select-none',
                navLabelsExpanded ? 'justify-between px-4' : 'justify-center px-0'
              )}
              style={{ minHeight: 60 }}
            >
              {navLabelsExpanded ? (
                <>
                  <Link
                    href={brandHomeHref}
                    onClick={closeMobileMenu}
                    className="flex min-w-0 flex-1 items-center rounded-lg outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={role === 'owner' ? 'SalesNest — program overview' : 'SalesNest — home'}
                  >
                    <SalesNestLogo className="h-9 w-auto max-w-[min(132px,calc(100%-2rem))]" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setIsExpanded(false)}
                    className="shrink-0 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-100"
                    aria-label="Collapse sidebar"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                </>
              ) : (
                <button
                  onClick={() => setIsExpanded(true)}
                  className="flex flex-col items-center gap-1 rounded-lg p-2 text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-100"
                  aria-label="Expand sidebar"
                >
                  <SalesNestLogo variant="mark" className="h-9 w-9 shrink-0" />
                  <ChevronRight className="h-3 w-3 opacity-50" />
                </button>
              )}
            </div>

            <div className={cn('mb-2', navLabelsExpanded ? 'px-3' : 'px-2')}>
              <div className="h-px w-full bg-[color:var(--sn-border)]" />
            </div>
            {navLabelsExpanded ? (
              <div className="mb-2 px-3">
                <label htmlFor="sn-side-nav-search" className="sr-only">
                  Search navigation
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                  <input
                    id="sn-side-nav-search"
                    value={navQuery}
                    onChange={(e) => setNavQuery(e.target.value)}
                    placeholder="Search menu"
                    className="h-8 w-full rounded-md border border-[color:var(--sn-border-md)] bg-[var(--sn-bg-elevated)] pl-8 pr-2 text-xs text-slate-100 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                  />
                </div>
              </div>
            ) : null}
          </>
        )}

        {/* ── Main nav ── */}
        <nav
          className={cn(
            'flex-1 space-y-0.5 overflow-y-auto overflow-x-hidden pb-2',
            navLabelsExpanded ? 'px-3' : 'px-2'
          )}
        >
          {/* Core workspace */}
          {filteredWorkspaceNavItems.map((item) => (
            <NavItem
              key={`${item.label}-${item.href}`}
              href={item.href}
              label={item.label}
              icon={item.icon}
              isActive={isActive(item.href)}
              isExpanded={navLabelsExpanded}
              onNavigate={isMobile ? closeMobileMenu : undefined}
              suppressCollapsedTooltip={isMobile}
            />
          ))}

          {/* Organization — manager / admin */}
          {showTeam && (
            <>
              <NavSectionLabel label="Team" navLabelsExpanded={navLabelsExpanded} />
              {filteredManagerItems.map((item) => (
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

          {/* Assigned learning program (learners) */}
          {showLearnNav && (
            <>
              <NavSectionLabel label="Learn" navLabelsExpanded={navLabelsExpanded} />
              {filteredLearnNavItems.map((item) => {
                const Icon = HATCH_LEARN_ICONS[item.key];
                return (
                  <NavItem
                    key={item.key}
                    href={item.href}
                    label={item.label}
                    icon={Icon}
                    isActive={isHatchLearnNavActive(pathname ?? '', item)}
                    isExpanded={navLabelsExpanded}
                    onNavigate={isMobile ? closeMobileMenu : undefined}
                    suppressCollapsedTooltip={isMobile}
                  />
                );
              })}
            </>
          )}

          {/* Program owner / admin — curriculum & rollout */}
          {showProgramAdminNav && (
            <>
              <NavSectionLabel label="Program" navLabelsExpanded={navLabelsExpanded} />
              {filteredProgramAdminNavItems.map((item) => {
                const Icon = HATCH_PROGRAM_ICONS[item.key];
                return (
                  <NavItem
                    key={item.key}
                    href={item.href}
                    label={item.label}
                    icon={Icon}
                    isActive={isHatchProgramAdminNavActive(pathname ?? '', item)}
                    isExpanded={navLabelsExpanded}
                    onNavigate={isMobile ? closeMobileMenu : undefined}
                    suppressCollapsedTooltip={isMobile}
                    sublabel={
                      item.key === 'companyResearch' && researchIndustry ? researchIndustry : undefined
                    }
                  />
                );
              })}
              {filteredProgramUtilityItems.map((item) => (
                <NavItem
                  key={`${item.label}-${item.href}`}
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
        </nav>

        {/* ── Bottom section — profile + logout card ── */}
        <div className={cn('relative z-[1] border-t border-[color:var(--sn-border)] bg-[var(--bg-surface)] pb-3 pt-2', navLabelsExpanded ? 'px-3' : 'px-2')}>
          {navLabelsExpanded ? (
            <div className="overflow-hidden rounded-none border-none bg-transparent shadow-none">
              <div className="border-b border-[color:var(--sn-border)] px-1 py-3">
                <div className="flex items-center gap-3 rounded-lg px-1 py-1">
                  <div className="relative">
                    {showAvatar ? (
                      // eslint-disable-next-line @next/next/no-img-element -- sidebar profile avatar from auth provider URL
                      <img
                        src={avatarUrl}
                        alt={`${displayName} avatar`}
                        className="h-11 w-11 rounded-full border border-white/[0.12] object-cover"
                        onError={() => setAvatarError(true)}
                      />
                    ) : (
                      <div className="flex h-11 w-11 items-center justify-center rounded-full border border-white/[0.12] bg-[#EAF2FF]">
                        <span className="text-sm font-semibold text-slate-700">{initials}</span>
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-semibold leading-none text-white">{displayName}</p>
                    <p className="mt-1.5 truncate text-sm font-medium leading-none text-slate-400">
                      {formatRoleLabel(profile?.role ?? role)}
                    </p>
                  </div>
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_0_3px_rgba(16,185,129,0.2)]"
                    aria-label="Online"
                    title="Online"
                  />
                </div>
              </div>
              <div className="px-1 py-3">
                <button
                  type="button"
                  onClick={() => {
                    void signOut('/auth/login');
                  }}
                  className="group flex w-full items-center gap-2.5 rounded-lg border border-red-500/25 bg-[color:var(--sn-danger-soft)] px-2.5 py-2 text-left text-sm font-semibold text-red-300 transition-colors hover:bg-red-500/[0.16] hover:text-red-200"
                >
                  <LogOut className="h-4.5 w-4.5 shrink-0 text-red-300 group-hover:text-red-200" />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex justify-center rounded-lg border border-transparent bg-transparent py-2">
                <div className="relative">
                  {showAvatar ? (
                    // eslint-disable-next-line @next/next/no-img-element -- sidebar profile avatar from auth provider URL
                    <img
                      src={avatarUrl}
                      alt={`${displayName} avatar`}
                      className="h-9 w-9 rounded-full border border-white/[0.12] object-cover"
                      onError={() => setAvatarError(true)}
                    />
                  ) : (
                    <div className="flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.12] bg-[#EAF2FF]">
                      <span className="text-xs font-semibold text-slate-700">{initials}</span>
                    </div>
                  )}
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-white bg-emerald-500" />
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  void signOut('/auth/login');
                }}
                className="flex w-full items-center justify-center rounded-lg border border-red-500/20 bg-red-500/[0.06] p-2 text-red-300 transition-colors hover:bg-red-500/[0.12] hover:text-red-200"
                title="Logout"
                aria-label="Logout"
              >
                <LogOut className="h-4.5 w-4.5" />
              </button>
            </div>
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
