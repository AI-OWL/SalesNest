'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { authFetch } from '@/lib/api/authFetch';
import { INDUSTRY_CONTEXTS } from '@/store/industryContextStore';
import { useRouter } from 'next/navigation';
import {
  BarChart3,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Circle,
  ClipboardList,
  FilePlus2,
  GraduationCap,
  Hourglass,
  Lock,
  PencilRuler,
  X,
  Rocket,
  Settings,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';
import { HatchAdminTrainingPaths } from '@/features/hatch-admin/components/HatchAdminTrainingPaths';
import { greetingWithName } from '@/lib/timeGreeting';
import type { ChecklistItemData } from '@/features/hatch-admin/api';

const DASH_PANEL = 'sn-panel-dark-soft rounded-3xl border border-border dark:border-white/10 shadow-xl';
const DASH_CALM_PANEL = 'sn-panel-dark-soft rounded-2xl border border-border dark:border-white/10 shadow-xl';

export default function HatchDashboard() {
  const router = useRouter();
  const { enhancedDashboard, loading, initialized, error, fetchEnhancedDashboard } = useHatchAdminStore();
  const { user, profile } = useAuthStore();

  const [checklistOpen, setChecklistOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const bannerRef = useRef<HTMLDivElement | null>(null);
  const [industryLine, setIndustryLine] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await authFetch<{
        industry_id: string;
        industry_label?: string | null;
      }>('/api/user/industry-context');
      if (cancelled || res.error || !res.data) return;
      const match = INDUSTRY_CONTEXTS.find((c) => c.id === res.data!.industry_id);
      const label = res.data.industry_label?.trim();
      setIndustryLine(label && label.length > 0 ? label : match?.label ?? null);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!initialized) {
      fetchEnhancedDashboard();
    }
  }, [initialized, fetchEnhancedDashboard]);

  useEffect(() => {
    if (!checklistOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (bannerRef.current && !bannerRef.current.contains(event.target as Node)) {
        setChecklistOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setChecklistOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [checklistOpen]);

  const trainingPathsInsight = useMemo(() => {
    if (!enhancedDashboard) return null;
    const { checklist, team_stats, setup_completed } = enhancedDashboard;
    const remaining = Math.max(0, checklist.total_count - checklist.completed_count);
    if (!setup_completed && remaining > 0) {
      return `${remaining} setup step${remaining === 1 ? '' : 's'} left — finish checklist items so reps can enroll and training paths go live.`;
    }
    if (team_stats.total_enrolled === 0) {
      return 'No learners enrolled yet — invite reps to populate progress, activity, and completion on this page.';
    }
    if (team_stats.total_enrolled > 0 && team_stats.avg_progress_percent < 20) {
      return 'Cohort is ramping — remind reps to start their first module so voice practice and reports have data.';
    }
    return 'Team activity looks healthy — extend curricula with the paths below or ship targeted modules.';
  }, [enhancedDashboard]);

  if (loading && !enhancedDashboard) {
    return <HatchDashboardSkeleton />;
  }

  if (error) {
    return (
      <div className="text-center py-20">
        <p className="text-destructive">{error}</p>
        <Button variant="outline" className="mt-4" onClick={fetchEnhancedDashboard}>
          Retry
        </Button>
      </div>
    );
  }

  if (!enhancedDashboard) return null;

  const { checklist, team_stats, organization_name, setup_completed } = enhancedDashboard;
  const firstName = profile?.full_name?.split(' ')[0] || user?.user_metadata?.full_name?.split(' ')[0] || 'there';
  const welcomeTitle = greetingWithName(firstName);
  const checklistItems = [...checklist.items].sort((a, b) => a.order - b.order);
  const nextStep = checklistItems.find((item) => !item.completed);
  const setupPct =
    checklist.total_count > 0 ? Math.round((checklist.completed_count / checklist.total_count) * 100) : 0;
  const remainingSteps = Math.max(0, checklist.total_count - checklist.completed_count);
  const avgProgress = Math.max(0, Math.min(100, Math.round(team_stats.avg_progress_percent)));
  const repRows = extractRepRows(enhancedDashboard);
  const moduleRows = extractModuleRows(enhancedDashboard, team_stats.total_enrolled);

  return (
    <div className="relative space-y-6 pb-8">
      <HatchPageHeader
        badge="Admin"
        badgeClassName="border-border bg-muted/80 font-semibold text-muted-foreground dark:bg-muted/50"
        title={welcomeTitle}
        description={`${organization_name}${
          industryLine ? ` · ${industryLine}` : ''
        } · Curricula, voice practice, and readiness — in one place`}
        actions={
          <Button
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={() => router.push('/hatch/admin/settings')}
          >
            <Settings className="mr-1.5 h-4 w-4" />
            Settings
          </Button>
        }
      />

      <HatchAdminTrainingPaths insight={trainingPathsInsight} />

      {!setup_completed && !bannerDismissed && (
        <section
          ref={bannerRef}
          className={`${DASH_CALM_PANEL} relative overflow-hidden border-l-4 border-l-[var(--sn-red)] p-4 md:p-5`}
        >
          <div
            className="pointer-events-none absolute inset-0 opacity-30"
            style={{
              background:
                'radial-gradient(ellipse 62% 70% at 0% 0%, rgba(229,57,53,0.22), transparent 52%), radial-gradient(ellipse 52% 60% at 100% 100%, rgba(167,139,250,0.16), transparent 50%)',
            }}
            aria-hidden
          />
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground">
                {remainingSteps} step{remainingSteps === 1 ? '' : 's'} until your team can start training.
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {checklist.completed_count}/{checklist.total_count} setup steps complete.
              </p>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-[var(--sn-red)] transition-all duration-300"
                  style={{ width: `${setupPct}%` }}
                />
              </div>
            </div>
            <button
              type="button"
              className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              onClick={() => {
                setChecklistOpen(false);
                setBannerDismissed(true);
              }}
              aria-label="Dismiss setup banner"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setChecklistOpen((v) => !v)}>
              {checklistOpen ? (
                <>
                  Hide checklist
                  <ChevronUp className="ml-1.5 h-4 w-4" />
                </>
              ) : (
                <>
                  Show checklist
                  <ChevronDown className="ml-1.5 h-4 w-4" />
                </>
              )}
            </Button>
            {nextStep && (
              <Button size="sm" onClick={() => router.push(nextStep.route)}>
                Go to next step
                <Rocket className="ml-1.5 h-4 w-4" />
              </Button>
            )}
          </div>
          {checklistOpen && (
            <div className="mt-3 space-y-2">
              {checklistItems.map((item) => {
                const isActive = nextStep?.key === item.key;
                const isLocked = !item.completed && !isActive;
                return (
                  <ChecklistRow
                    key={item.key}
                    item={item}
                    isActive={isActive}
                    isLocked={isLocked}
                    onNavigate={(route) => router.push(route)}
                  />
                );
              })}
            </div>
          )}
        </section>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTopCard
          label="Enrolled reps"
          value={team_stats.total_enrolled}
          hint="Total active learners"
          tone="emerald"
          icon={Users}
          emptyMessage={team_stats.total_enrolled === 0 ? 'Invite reps to get started.' : undefined}
        />
        <StatTopCard
          label="Average progress"
          value={`${avgProgress}%`}
          hint="Across enrolled reps"
          tone="blue"
          icon={TrendingUp}
          progressValue={avgProgress}
        />
        <StatTopCard
          label="In progress"
          value={team_stats.in_progress}
          hint="Currently training"
          tone="amber"
          icon={Hourglass}
        />
        <StatTopCard
          label="Graduated"
          value={team_stats.graduated}
          hint="Completed all milestones"
          tone="violet"
          icon={GraduationCap}
        />
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <section className={`${DASH_PANEL} relative overflow-hidden p-5 md:p-6`}>
          <div
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              background:
                'radial-gradient(ellipse 65% 60% at 0% 0%, rgba(229,57,53,0.18), transparent 55%), radial-gradient(ellipse 45% 55% at 100% 100%, rgba(167,139,250,0.12), transparent 52%)',
            }}
            aria-hidden
          />
          <div className="mb-4">
            <h2 className="text-lg font-semibold text-foreground">Rep activity</h2>
            <p className="text-sm text-muted-foreground">
              Current learner status across your enrolled team.
            </p>
          </div>
          {repRows.length === 0 ? (
            <EmptyState
              title="No reps enrolled yet"
              description="Invite your team to get started."
              ctaLabel="Invite your team"
              onClick={() => router.push('/hatch/admin/invite')}
              secondaryLabel="View full team"
              onSecondaryClick={() => router.push('/hatch/admin/team')}
            />
          ) : (
            <div className="space-y-3">
              {repRows.map((rep) => (
                <RepActivityRow key={rep.id} rep={rep} />
              ))}
            </div>
          )}
        </section>

        <section className={`${DASH_PANEL} relative overflow-hidden p-5 md:p-6`}>
          <div
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              background:
                'radial-gradient(ellipse 65% 60% at 0% 0%, rgba(229,57,53,0.18), transparent 55%), radial-gradient(ellipse 45% 55% at 100% 100%, rgba(167,139,250,0.12), transparent 52%)',
            }}
            aria-hidden
          />
          <div className="mb-4">
            <h2 className="text-lg font-semibold text-foreground">Module completion</h2>
            <p className="text-sm text-muted-foreground">
              Completion by module compared with total enrolled reps.
            </p>
          </div>
          {moduleRows.length === 0 ? (
            <EmptyState
              title="Completion data will appear once reps start training."
              description=""
              ctaLabel="Edit course"
              onClick={() => router.push('/hatch/admin/course')}
            />
          ) : (
            <div className="space-y-3">
              {moduleRows.map((module) => (
                <ModuleCompletionRow key={module.id} module={module} />
              ))}
            </div>
          )}
        </section>
      </section>

      <section className={`${DASH_PANEL} relative overflow-hidden p-5 md:p-6`}>
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            background:
              'radial-gradient(ellipse 65% 60% at 0% 0%, rgba(229,57,53,0.18), transparent 55%), radial-gradient(ellipse 45% 55% at 100% 100%, rgba(167,139,250,0.12), transparent 52%)',
          }}
          aria-hidden
        />
        <div className="mb-4">
          <h2 className="text-lg font-semibold text-foreground">More tools</h2>
          <p className="text-sm text-muted-foreground">
            Shortcuts for day-to-day course and team management.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <QuickActionCard
            icon={PencilRuler}
            title="Edit course"
            description="Update module structure and course settings."
            onClick={() => router.push('/hatch/admin/course')}
          />
          <QuickActionCard
            icon={UserPlus}
            title="Invite reps"
            description="Add new teammates to the current training cohort."
            onClick={() => router.push('/hatch/admin/invite')}
          />
          <QuickActionCard
            icon={FilePlus2}
            title="Module from doc"
            description="Generate a module from a source document."
            onClick={() => router.push('/hatch/admin/course?audience=custom')}
          />
          <QuickActionCard
            icon={BarChart3}
            title="Full analytics"
            description="Review detailed team and rep performance trends."
            onClick={() => router.push('/hatch/admin/team')}
          />
        </div>
      </section>
    </div>
  );
}

function HatchDashboardSkeleton() {
  const pulse =
    'animate-pulse motion-reduce:animate-none rounded-xl bg-zinc-200 dark:bg-zinc-700';
  return (
    <div className="space-y-6 pb-8" aria-busy aria-label="Loading dashboard">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-6">
        <div className={`h-10 w-10 shrink-0 ${pulse}`} />
        <div className="min-w-0 flex-1 space-y-3">
          <div className={`h-4 w-40 ${pulse}`} />
          <div className={`h-9 w-full max-w-md ${pulse}`} />
          <div className={`h-4 w-full max-w-xl ${pulse}`} />
        </div>
        <div className={`h-9 w-28 shrink-0 self-start rounded-full ${pulse}`} />
      </div>
      <div className={`${DASH_CALM_PANEL} space-y-4 border-l-4 border-l-[var(--sn-red)] p-5`}>
        <div className={`h-4 w-2/3 max-w-sm ${pulse}`} />
        <div className={`h-2 w-full overflow-hidden rounded-full ${pulse}`} />
        <div className="flex flex-wrap gap-2">
          <div className={`h-8 w-32 ${pulse}`} />
          <div className={`h-8 w-36 ${pulse}`} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {(
          [
            'border-l-emerald-500',
            'border-l-[var(--sn-red)]',
            'border-l-amber-500',
            'border-l-[var(--sn-red)]',
          ] as const
        ).map((left, i) => (
          <div
            key={i}
            className={cn(
              'h-[128px] overflow-hidden rounded-2xl border border-zinc-200/90 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900/85',
              'border-l-4',
              left,
            )}
          >
            <div className="space-y-3">
              <div className={`h-3 w-24 ${pulse}`} />
              <div className={`h-8 w-16 ${pulse}`} />
              <div className={`h-3 w-full ${pulse}`} />
            </div>
          </div>
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <div className={`${DASH_PANEL} h-[280px] p-5 md:p-6`}>
          <div className={`mb-4 h-5 w-40 ${pulse}`} />
          <div className={`h-3 w-full max-w-xs ${pulse}`} />
          <div className="mt-8 flex flex-col items-center gap-3 py-6">
            <div className={`h-12 w-12 rounded-full ${pulse}`} />
            <div className={`h-4 w-48 ${pulse}`} />
            <div className={`h-9 w-40 ${pulse}`} />
          </div>
        </div>
        <div className={`${DASH_PANEL} h-[280px] p-5 md:p-6`}>
          <div className={`mb-4 h-5 w-44 ${pulse}`} />
          <div className={`h-3 w-full max-w-sm ${pulse}`} />
          <div className="mt-8 space-y-3">
            <div className={`h-14 w-full ${pulse}`} />
            <div className={`h-14 w-full ${pulse}`} />
          </div>
        </div>
      </div>
      <div className={`${DASH_PANEL} p-5 md:p-6`}>
        <div className={`mb-4 h-5 w-36 ${pulse}`} />
        <div className="grid gap-3 sm:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className={`h-[72px] w-full ${pulse}`} />
          ))}
        </div>
      </div>
    </div>
  );
}

function ChecklistRow({
  item,
  isActive,
  isLocked,
  onNavigate,
}: {
  item: ChecklistItemData;
  isActive: boolean;
  isLocked: boolean;
  onNavigate: (route: string) => void;
}) {
  const subtitleMap: Record<string, string> = {
    company_dna: 'Define your company and buyer context.',
    product_context: 'Add value props, scenarios, and objections.',
    training_config: 'Set thresholds and completion behavior.',
    generate_curriculum: 'Generate your initial Hatch training modules.',
    invite_new_hires: 'Bring your reps into the training flow.',
  };
  const subtitle = subtitleMap[item.key] ?? 'Complete this setup step.';
  const baseClasses = 'rounded-2xl border p-4 md:p-5 transition-colors';

  if (item.completed) {
    return (
      <div className={`${baseClasses} border-emerald-500/30 bg-emerald-500/5 opacity-80`}>
        <div className="flex items-start gap-3">
          <span className="mt-0.5 rounded-full bg-emerald-500/15 p-1.5 text-emerald-600">
            <CheckCircle2 className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-semibold text-foreground">{item.label}</p>
            <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
          </div>
        </div>
      </div>
    );
  }

  if (isLocked) {
    return (
      <div className={`${baseClasses} border-border/60 bg-muted/20 opacity-55`}>
        <div className="flex items-start gap-3">
          <span className="mt-0.5 rounded-full bg-muted p-1.5 text-muted-foreground">
            <Lock className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-semibold text-muted-foreground">{item.label}</p>
            <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`${baseClasses} border-[var(--sn-red-border)] bg-[var(--sn-red-soft)]`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 rounded-full bg-[var(--sn-red-soft)] p-1.5 text-[var(--sn-red)]">
            <Circle className="h-4 w-4 fill-current" />
          </span>
          <div>
            <p className="text-sm font-semibold text-[var(--sn-red)]">{item.label}</p>
            <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
          </div>
        </div>
        <Button size="sm" onClick={() => onNavigate(item.route)}>
          Continue
          <Rocket className="ml-1.5 h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

type StatTone = 'emerald' | 'blue' | 'amber' | 'violet';

/** Flat cards: one shared surface; color is a 4px left accent + icon + bar only (no full-panel tint). */
const STAT_ACCENT: Record<StatTone, { left: string; icon: string }> = {
  emerald: { left: 'border-l-[var(--sn-red)]', icon: 'text-[var(--sn-red)]' },
  blue: { left: 'border-l-[var(--sn-red)]', icon: 'text-[var(--sn-red)]' },
  amber: { left: 'border-l-[var(--sn-red)]', icon: 'text-[var(--sn-red)]' },
  violet: { left: 'border-l-[var(--sn-red)]', icon: 'text-[var(--sn-red)]' },
};

function StatTopCard({
  label,
  value,
  hint,
  tone,
  icon: Icon,
  progressValue,
  emptyMessage,
}: {
  label: string;
  value: string | number;
  icon: React.ElementType;
  hint: string;
  tone: StatTone;
  progressValue?: number;
  emptyMessage?: string;
}) {
  const a = STAT_ACCENT[tone];
  return (
    <div
      className={cn(
        'sn-panel-dark-soft relative overflow-hidden rounded-2xl border border-border dark:border-white/10 p-4 shadow-xl',
        'border-l-4',
        a.left,
      )}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          background:
            'radial-gradient(ellipse 70% 60% at 0% 0%, rgba(229,57,53,0.2), transparent 58%), radial-gradient(ellipse 50% 55% at 100% 100%, rgba(167,139,250,0.14), transparent 55%)',
        }}
        aria-hidden
      />
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <Icon className={cn('h-4 w-4 shrink-0 opacity-90', a.icon)} aria-hidden />
      </div>
      <p className="text-2xl font-semibold tabular-nums tracking-tight text-foreground">
        {value}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      {emptyMessage && <p className="mt-2 text-xs text-muted-foreground">{emptyMessage}</p>}
      {typeof progressValue === 'number' && (
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full"
            style={{
              width: `${progressValue}%`,
              background: 'linear-gradient(90deg, var(--sn-red) 0%, var(--sn-red-hover) 100%)',
            }}
          />
        </div>
      )}
    </div>
  );
}

function RepActivityRow({
  rep,
}: {
  rep: {
    id: string;
    name: string;
    moduleLabel: string;
    progress: number;
    status: 'Active' | 'Done' | 'Started';
  };
}) {
  const badgeClass = 'border border-[var(--sn-red-border)] bg-[var(--sn-red-soft)] text-[var(--sn-red)]';
  return (
    <div className="sn-panel-dark-soft rounded-xl border border-border dark:border-white/10 p-4 shadow-lg">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-background text-[11px] font-semibold text-foreground">
            {rep.name
              .split(' ')
              .map((part) => part[0] ?? '')
              .join('')
              .slice(0, 2)
              .toUpperCase()}
          </div>
          <p className="truncate text-sm font-semibold text-foreground">{rep.name}</p>
        </div>
        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${badgeClass}`}>
          {rep.status}
        </span>
      </div>
      <p className="text-xs text-muted-foreground">{rep.moduleLabel}</p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full"
          style={{
            width: `${rep.progress}%`,
            background: 'linear-gradient(90deg, var(--sn-red) 0%, var(--sn-red-hover) 100%)',
          }}
        />
      </div>
    </div>
  );
}

function ModuleCompletionRow({
  module,
}: {
  module: {
    id: string;
    moduleNumber: number;
    title: string;
    completedCount: number;
    totalEnrolled: number;
    percent: number;
  };
}) {
  return (
    <div className="sn-panel-dark-soft rounded-xl border border-border dark:border-white/10 p-4 shadow-lg">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-[0.08em] text-muted-foreground">
            {`Module ${module.moduleNumber}`}
          </p>
          <p className="truncate text-sm font-semibold text-foreground">{module.title}</p>
        </div>
        <p className="text-xs text-muted-foreground">
          {module.completedCount}/{module.totalEnrolled || 0}
        </p>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full"
          style={{
            width: `${module.percent}%`,
            background: 'linear-gradient(90deg, var(--sn-red) 0%, var(--sn-red-hover) 100%)',
          }}
        />
      </div>
    </div>
  );
}

function QuickActionCard({
  icon: Icon,
  title,
  description,
  onClick,
  disabled,
}: {
  icon: React.ElementType;
  title: string;
  description: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="sn-panel-dark-soft w-full rounded-xl border border-border dark:border-white/10 p-4 text-left shadow-lg transition hover:border-[var(--sn-red-border)] hover:bg-[var(--sn-red-soft)]/40 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 rounded-md border border-border bg-background p-2">
          <Icon className="h-4 w-4 text-foreground" />
        </div>
        <div>
          <p className="text-sm font-medium text-foreground">{title}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
        </div>
      </div>
    </button>
  );
}

function EmptyState({
  title,
  description,
  ctaLabel,
  onClick,
  secondaryLabel,
  onSecondaryClick,
}: {
  title: string;
  description: string;
  ctaLabel: string;
  onClick: () => void;
  secondaryLabel?: string;
  onSecondaryClick?: () => void;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-muted/20 px-6 py-10 text-center dark:bg-muted/10">
      <ClipboardList className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
      <p className="text-sm font-semibold text-foreground">{title}</p>
      {description ? (
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      ) : null}
      <Button className="mt-4" variant="outline" onClick={onClick}>
        {ctaLabel}
      </Button>
      {secondaryLabel && onSecondaryClick && (
        <button
          type="button"
          onClick={onSecondaryClick}
          className="mt-2 block w-full text-sm font-medium text-primary hover:underline"
        >
          {secondaryLabel} →
        </button>
      )}
    </div>
  );
}

function extractRepRows(enhancedDashboard: unknown) {
  const source = enhancedDashboard as Record<string, unknown>;
  const candidates = source.rep_activity || source.rep_progress || source.reps || source.rep_rows;
  if (!Array.isArray(candidates)) return [];

  return candidates
    .map((raw, index) => {
      const row = raw as Record<string, unknown>;
      const name = String(row.full_name || row.name || row.email || '').trim();
      if (!name) return null;
      const progress = Number(row.progress_percent ?? row.progress ?? 0);
      const moduleLabel = String(
        row.current_module || row.module_name || row.module_label || 'Current module unavailable',
      );
      const rawStatus = String(row.status || row.enrollment_status || '').toLowerCase();
      const status: 'Active' | 'Done' | 'Started' =
        rawStatus.includes('grad') || rawStatus.includes('complete')
          ? 'Done'
          : rawStatus.includes('progress') || progress > 15
            ? 'Active'
            : 'Started';
      return {
        id: String(row.user_id || row.id || `rep-${index}`),
        name,
        moduleLabel,
        progress: Math.max(0, Math.min(100, Math.round(progress))),
        status,
      };
    })
    .filter((row): row is NonNullable<typeof row> => Boolean(row));
}

function extractModuleRows(enhancedDashboard: unknown, totalEnrolled: number) {
  const source = enhancedDashboard as Record<string, unknown>;
  const courseSummary = (source.course_summary || {}) as Record<string, unknown>;
  const modules = courseSummary.modules || courseSummary.module_completion || source.modules;
  if (!Array.isArray(modules)) return [];

  return modules
    .map((raw, index) => {
      const moduleItem = raw as Record<string, unknown>;
      const title = String(moduleItem.title || moduleItem.name || `Module ${index + 1}`);
      const moduleNumber = Number(moduleItem.order_index ?? moduleItem.module_number ?? index + 1);
      const completedCount = Number(
        moduleItem.completed_count ?? moduleItem.reps_completed ?? moduleItem.completed ?? 0,
      );
      const percent =
        totalEnrolled > 0
          ? Math.max(0, Math.min(100, Math.round((completedCount / totalEnrolled) * 100)))
          : 0;
      return {
        id: String(moduleItem.id || `module-${index}`),
        moduleNumber: Number.isFinite(moduleNumber) ? moduleNumber : index + 1,
        title,
        completedCount: Number.isFinite(completedCount) ? completedCount : 0,
        totalEnrolled,
        percent,
      };
    })
    .sort((a, b) => a.moduleNumber - b.moduleNumber);
}
