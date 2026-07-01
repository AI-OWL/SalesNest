'use client';

import Link from 'next/link';
import {
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronRight,
  Circle,
  Crown,
  Dna,
  LayoutDashboard,
  Plug,
  Settings,
  Shield,
  UserPlus,
  Users,
} from 'lucide-react';
import { AppShell } from '@/components/layout';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { PageHeader } from '@/components/ui/PageHeader';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import { ENTERPRISE_SURFACE_PANEL } from '@/components/layout/enterprisePageChrome';
import { DNA_CARD_MUTED } from '@/components/company-dna/companyDnaTokens';
import { useAdminProfileSnapshot } from '@/features/profile/useAdminProfileSnapshot';
import { workspaceRoleLabel } from '@/lib/profile/workspaceProfileRoles';
import { useAuthStore } from '@/store/authStore';
import { displayNameFromAuth } from '@/lib/utils/display';
import { cn } from '@/lib/utils';

const SURFACE = ENTERPRISE_SURFACE_PANEL;

const QUICK_ACTION = cn(
  'group flex h-full flex-col rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-5 text-left',
  'transition-all duration-200 hover:-translate-y-[2px] hover:border-[color:var(--line)]',
  'hover:shadow-[0_12px_28px_-12px_rgba(0,0,0,0.4)]',
);

type SetupItem = {
  id: string;
  title: string;
  description: string;
  href: string;
  done: boolean;
};

export function AdminOwnerProfilePage() {
  const { user, profile, role } = useAuthStore();
  const { snapshot, loading, error } = useAdminProfileSnapshot();

  const displayName = displayNameFromAuth(user, profile);
  const profileFullName = typeof profile?.full_name === 'string' ? profile.full_name.trim() : '';
  const fullName =
    profileFullName && !profileFullName.includes('@') ? profileFullName : displayName;
  const email = user?.email || profile?.email || '';
  const roleLabel = workspaceRoleLabel(profile?.role ?? role);
  const isOwner = (profile?.role ?? role) === 'admin';
  const userInitials =
    fullName
      .split(' ')
      .filter((part: string) => part.length > 0)
      .slice(0, 2)
      .map((part: string) => part.charAt(0).toUpperCase())
      .join('') || 'SN';

  const setupItems: SetupItem[] = [
    {
      id: 'dna',
      title: 'Company DNA',
      description: 'Define positioning, objections, and talk tracks for coaching.',
      href: '/companydna',
      done: Boolean(snapshot?.onboardingComplete),
    },
    {
      id: 'crm',
      title: 'CRM connected',
      description: 'Pull deals and pipeline context into DNA.',
      href: '/settings/integrations',
      done: (snapshot?.crmConnected ?? 0) > 0,
    },
    {
      id: 'team',
      title: 'Team invited',
      description: 'Add reps so they can practice and get scored.',
      href: '/settings?tab=team',
      done: (snapshot?.repCount ?? 0) > 0,
    },
    {
      id: 'library',
      title: 'Courses in library',
      description: 'Publish at least one program for your team.',
      href: '/library',
      done: (snapshot?.catalogCourses ?? 0) > 0,
    },
  ];

  const setupDone = setupItems.filter((i) => i.done).length;

  if (!user) {
    return (
      <ProtectedRoute>
        <AppShell enterpriseFrame>
          <div className="flex min-h-[50vh] items-center justify-center px-6">
            <Alert variant="destructive" className="max-w-md">
              <AlertDescription>Please log in to view your profile.</AlertDescription>
            </Alert>
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <AppShell enterpriseFrame>
        <div className="flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]">
          <div className="sn-scrollbar-none min-h-0 flex-1 overflow-y-auto">
            <PageHeader
              className="border-b border-[color:var(--line)] bg-transparent"
              relaxedTitleSpacing
              overline={isOwner ? 'Owner account' : 'Workspace admin'}
              title={fullName}
              description="Your workspace command profile — team, DNA, integrations, and programs. Reps see XP and practice stats on their own profile."
              actions={
                <Link
                  href="/settings?tab=profile"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-[12px] font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
                >
                  <Settings className="size-4" aria-hidden />
                  Edit account
                </Link>
              }
            />

            {loading && !snapshot ? (
              <div className="px-7 py-12">
                <RouteMorphLoading label="Loading workspace profile" variant="embedded" />
              </div>
            ) : error && !snapshot ? (
              <div className="px-7 py-12">
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              </div>
            ) : (
              <div className="flex flex-col gap-8 px-7 pb-16 pt-2 sm:gap-10">
                {/* Identity */}
                <section className={cn(SURFACE, 'border-[color:var(--bb)] bg-[color:var(--blue)]/6 px-5 py-5 sm:px-6')}>
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-4">
                      <Avatar className="size-14 border border-[color:var(--line2)]">
                        <AvatarImage src={user.user_metadata?.avatar_url as string | undefined} />
                        <AvatarFallback className="bg-gradient-to-br from-[color:var(--blue)] to-[color:var(--pu)] text-base font-bold text-white">
                          {userInitials}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider',
                            isOwner
                              ? 'bg-[color:color-mix(in_oklab,var(--a)_14%,var(--s3))] text-[color:var(--a)]'
                              : 'bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[color:var(--blue)]',
                          )}
                        >
                          {isOwner ? <Crown className="size-3" aria-hidden /> : null}
                          {roleLabel}
                        </span>
                        <p className="mt-2 text-[14px] font-semibold text-[color:var(--t1)]">{fullName}</p>
                        {email ? (
                          <p className="mt-0.5 text-[13px] text-[color:var(--t2)]">{email}</p>
                        ) : null}
                        <p className={cn('mt-2 max-w-xl text-[13px] leading-relaxed', DNA_CARD_MUTED)}>
                          You manage programs, Company DNA, CRM data, and team access. Use the links below to
                          run the workspace; open Settings for security and notifications.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 sm:justify-end">
                      <Link
                        href="/workspace"
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3 text-[12px] font-semibold text-white hover:opacity-95"
                      >
                        <LayoutDashboard className="size-4" aria-hidden />
                        Workspace
                      </Link>
                      <Link
                        href="/settings?tab=team"
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-[12px] font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
                      >
                        <Users className="size-4" aria-hidden />
                        Team
                      </Link>
                    </div>
                  </div>
                </section>

                {/* KPIs */}
                <section aria-label="Workspace summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
                  <WorkspaceKpiStatisticCard
                    title="Team members"
                    valueDisplay={String(snapshot?.teamSize ?? '—')}
                    deltaDisplay="—"
                    tone="neutral"
                    comparisonLead="workspace"
                    priorDisplay="Everyone with access"
                    motionDelayMs={0}
                    headerIcon={Users}
                    headerIconShellClassName="bg-violet-500/10 text-violet-300 ring-violet-500/25"
                  />
                  <WorkspaceKpiStatisticCard
                    title="Sales reps"
                    valueDisplay={String(snapshot?.repCount ?? '—')}
                    deltaDisplay="—"
                    tone="neutral"
                    comparisonLead="workspace"
                    priorDisplay="Active learners"
                    motionDelayMs={55}
                    headerIcon={UserPlus}
                    headerIconShellClassName="bg-emerald-500/10 text-emerald-300 ring-emerald-500/25"
                  />
                  <WorkspaceKpiStatisticCard
                    title="Pending invites"
                    valueDisplay={String(snapshot?.pendingInvites ?? '—')}
                    deltaDisplay={(snapshot?.pendingInvites ?? 0) > 0 ? 'Open' : '—'}
                    tone={(snapshot?.pendingInvites ?? 0) > 0 ? 'down' : 'neutral'}
                    comparisonLead="workspace"
                    priorDisplay="Awaiting acceptance"
                    motionDelayMs={110}
                    headerIcon={UserPlus}
                    headerIconShellClassName="bg-orange-500/10 text-orange-300 ring-orange-400/30"
                  />
                  <WorkspaceKpiStatisticCard
                    title="CRM connected"
                    valueDisplay={String(snapshot?.crmConnected ?? '—')}
                    deltaDisplay={(snapshot?.crmConnected ?? 0) > 0 ? 'Live' : '—'}
                    tone={(snapshot?.crmConnected ?? 0) > 0 ? 'up' : 'neutral'}
                    comparisonLead="integrations"
                    priorDisplay="HubSpot · Salesforce · FUB"
                    motionDelayMs={165}
                    headerIcon={Plug}
                    headerIconShellClassName="bg-[color:color-mix(in_oklab,var(--blue)_14%,transparent)] text-[color:var(--blue)] ring-[color:color-mix(in_oklab,var(--blue)_30%,transparent)]"
                  />
                </section>

                {/* Setup checklist */}
                <section className={cn(SURFACE, 'px-5 py-5 sm:px-6')}>
                  <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Workspace setup</h2>
                      <p className={cn('mt-1 text-[13px]', DNA_CARD_MUTED)}>
                        {setupDone} of {setupItems.length} complete — finish these to get full value from SalesNest
                      </p>
                    </div>
                    <span className="rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold tabular-nums text-[color:var(--blue)] ring-1 ring-inset ring-[color:var(--line2)]">
                      {setupDone}/{setupItems.length}
                    </span>
                  </div>
                  <ul className="grid gap-3 sm:grid-cols-2">
                    {setupItems.map((item) => (
                      <li key={item.id}>
                        <Link href={item.href} className={QUICK_ACTION}>
                          <div className="mb-3 flex items-start justify-between gap-2">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
                                item.done
                                  ? 'bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[color:var(--blue)]'
                                  : 'bg-[color:var(--s3)] text-[color:var(--t2)]',
                              )}
                            >
                              {item.done ? (
                                <CheckCircle2 className="size-3" aria-hidden />
                              ) : (
                                <Circle className="size-3" aria-hidden />
                              )}
                              {item.done ? 'Done' : 'To do'}
                            </span>
                            <ChevronRight className="size-4 shrink-0 text-[color:var(--t3)] transition-transform group-hover:translate-x-0.5 group-hover:text-[color:var(--blue)]" aria-hidden />
                          </div>
                          <p className="text-[14px] font-semibold text-[color:var(--t1)] group-hover:text-[color:var(--blue)]">
                            {item.title}
                          </p>
                          <p className={cn('mt-1.5 text-[12px] leading-snug', DNA_CARD_MUTED)}>{item.description}</p>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>

                {/* Quick actions */}
                <section>
                  <h2 className="mb-4 text-[14px] font-semibold text-[color:var(--t1)]">Quick actions</h2>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {[
                      { href: '/workspace', label: 'Command center', desc: 'Daily workspace overview', Icon: LayoutDashboard, accent: 'bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s3))]' },
                      { href: '/companydna', label: 'Company DNA', desc: 'Positioning & objections', Icon: Dna, accent: 'bg-emerald-500/10' },
                      { href: '/library', label: 'Library', desc: 'Courses & modules', Icon: BookOpen, accent: 'bg-violet-500/10' },
                      { href: '/settings/integrations', label: 'Integrations', desc: 'CRM & data sources', Icon: Plug, accent: 'bg-orange-500/10' },
                      { href: '/analytics', label: 'Analytics', desc: 'Team performance', Icon: BarChart3, accent: 'bg-white/[0.06]' },
                      { href: '/settings?tab=team', label: 'Team & invites', desc: 'Roles and access', Icon: Building2, accent: 'bg-[color:color-mix(in_oklab,var(--a)_12%,var(--s3))]' },
                    ].map((action) => {
                      const Icon = action.Icon;
                      return (
                        <Link key={action.href} href={action.href} className={QUICK_ACTION}>
                          <div className={cn('mb-3 flex size-10 items-center justify-center rounded-lg', action.accent)}>
                            <Icon className="size-5 text-[color:var(--t1)]" aria-hidden />
                          </div>
                          <p className="text-[14px] font-semibold text-[color:var(--t1)]">{action.label}</p>
                          <p className={cn('mt-1 text-[12px]', DNA_CARD_MUTED)}>{action.desc}</p>
                        </Link>
                      );
                    })}
                  </div>
                </section>

                {/* Account shortcuts */}
                <section className={cn(SURFACE, 'px-5 py-4 sm:px-6')}>
                  <h2 className="mb-3 text-[13px] font-semibold uppercase tracking-wider text-[color:var(--t2)]">
                    Account
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { href: '/settings?tab=profile', label: 'Profile & preferences', Icon: Settings },
                      { href: '/settings?tab=security', label: 'Security', Icon: Shield },
                      { href: '/notifications/preferences', label: 'Notifications', Icon: Settings },
                      { href: '/settings?tab=help', label: 'Help', Icon: Settings },
                    ].map((link) => {
                      const Icon = link.Icon;
                      return (
                        <Link
                          key={link.href}
                          href={link.href}
                          className="inline-flex items-center gap-2 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-2 text-[12px] font-semibold text-[color:var(--t1)] hover:border-[color:var(--line)]"
                        >
                          <Icon className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                          {link.label}
                        </Link>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
