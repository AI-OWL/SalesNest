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
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';
import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';
import { HatchAdminTrainingPaths } from '@/features/hatch-admin/components/HatchAdminTrainingPaths';
import { greetingWithName } from '@/lib/timeGreeting';
import type { ChecklistItemData } from '@/features/hatch-admin/api';
import {
  HATCH_BENTO_TILE_CLASS,
  HATCH_HUB_AMBIENT_STYLE,
  HATCH_STAT_CARD_CLASSNAME,
} from '@/components/hatch/hatchUiTokens';
import {
  hatchMetricAccentClasses,
  type HatchMetricAccent,
} from '@/lib/hatchMetricAccents';

/** Large panels — lighter than page canvas in dark mode + soft edge + top highlight so blocks read “lifted”. */
const DASH_DEEP_SURFACE = cn(
  'relative z-0 overflow-hidden rounded-2xl bg-card text-foreground',
  'shadow-[0_18px_48px_-26px_rgba(0,0,0,0.4)] ring-1 ring-black/[0.05]',
  'dark:bg-gradient-to-b dark:from-[hsl(222_30%_19%)] dark:via-[hsl(224_28%_16%)] dark:to-[hsl(226_30%_12.5%)]',
  'dark:shadow-[0_0_0_1px_rgba(255,255,255,0.07),0_12px_48px_-20px_rgba(0,0,0,0.65),0_32px_80px_-36px_rgba(0,0,0,0.82)]',
  'dark:ring-1 dark:ring-white/[0.08]',
  'before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:z-[1] before:h-px before:bg-gradient-to-r before:from-transparent before:via-white/14 before:to-transparent',
  'transition-[box-shadow] duration-200',
  'dark:hover:shadow-[0_0_0_1px_rgba(255,255,255,0.09),0_16px_56px_-22px_rgba(0,0,0,0.55),0_40px_96px_-40px_rgba(0,0,0,0.88)]',
);

const DASH_PANEL = cn(DASH_DEEP_SURFACE, 'p-5 md:p-6');

/** Rows / shortcut tiles inside a panel — still visibly separated from parent + canvas. */
const DASH_NESTED_SURFACE = cn(
  'relative overflow-hidden',
  'dark:bg-gradient-to-b dark:from-[hsl(222_28%_18%)] dark:to-[hsl(226_30%_13%)]',
  'dark:shadow-[0_0_0_1px_rgba(255,255,255,0.055),0_8px_28px_-14px_rgba(0,0,0,0.55)]',
  'dark:ring-1 dark:ring-white/[0.07]',
  'before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:z-[1] before:h-px before:bg-gradient-to-r before:from-transparent before:via-white/10 before:to-transparent',
);

const DASH_CALM_PANEL = cn('relative z-0 overflow-hidden p-4 md:p-5', HATCH_BENTO_TILE_CLASS);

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
      <HatchLeadLibraryPageChrome>
        <div className="py-20 text-center">
          <p className="text-destructive">{error}</p>
          <Button variant="outline" className="mt-4 rounded-xl" onClick={fetchEnhancedDashboard}>
            Retry
          </Button>
        </div>
      </HatchLeadLibraryPageChrome>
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
    <HatchLeadLibraryPageChrome>
      <HatchPageHeader
        badge="Hatch admin"
        badgeIcon={<Sparkles className="h-3 w-3" />}
        badgeClassName="border-primary/35 bg-gradient-to-r from-primary/14 via-fuchsia-500/12 to-primary/14 text-primary shadow-sm dark:border-primary/25 dark:from-primary/18 dark:via-fuchsia-500/16 dark:to-primary/18"
        title={welcomeTitle}
        description={`${organization_name}${
          industryLine ? ` · ${industryLine}` : ''
        } · Curricula, voice practice, and readiness — in one place`}
        actions={
          <Button
            variant="outline"
            size="sm"
            className="rounded-xl border-border text-muted-foreground hover:bg-muted hover:text-foreground"
            onClick={() => router.push('/hatch/admin/settings')}
          >
            <Settings className="mr-1.5 h-4 w-4" />
            Settings
          </Button>
        }
      />

      <HatchAdminTrainingPaths insight={trainingPathsInsight} />

      {!setup_completed && !bannerDismissed && (
        <section ref={bannerRef} className={DASH_CALM_PANEL}>
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.2] dark:opacity-[0.26]"
            style={HATCH_HUB_AMBIENT_STYLE}
            aria-hidden
          />
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground">
                {remainingSteps} step{remainingSteps === 1 ? '' : 's'} until your team can start training.
              </p>
              <p className="mt-1 text-xs text-foreground/70 dark:text-muted-foreground">
                {checklist.completed_count}/{checklist.total_count} setup steps complete.
              </p>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted/80 ring-1 ring-inset ring-black/[0.04] dark:bg-muted/50 dark:ring-white/[0.06]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-violet-600 via-primary to-fuchsia-500 transition-all duration-300 shadow-[0_0_12px_-2px_rgba(139,92,246,0.45)]"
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
          accent="emerald"
          label="Enrolled reps"
          value={team_stats.total_enrolled}
          hint="Total active learners"
          icon={Users}
          emptyMessage={team_stats.total_enrolled === 0 ? 'Invite reps to get started.' : undefined}
        />
        <StatTopCard
          accent="sky"
          label="Average progress"
          value={`${avgProgress}%`}
          hint="Across enrolled reps"
          icon={TrendingUp}
          progressValue={avgProgress}
          progressBarGradient
        />
        <StatTopCard
          accent="amber"
          label="In progress"
          value={team_stats.in_progress}
          hint="Currently training"
          icon={Hourglass}
        />
        <StatTopCard
          accent="violet"
          label="Graduated"
          value={team_stats.graduated}
          hint="Completed all milestones"
          icon={GraduationCap}
        />
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <section className={DASH_PANEL}>
          <div
            className="pointer-events-none absolute inset-0 z-0 opacity-[0.18] dark:opacity-[0.22]"
            style={HATCH_HUB_AMBIENT_STYLE}
            aria-hidden
          />
          <div className="relative z-[1] mb-5 rounded-r-xl rounded-tl-md border-l-[3px] border-sky-500 bg-gradient-to-r from-sky-500/[0.09] via-sky-500/[0.04] to-transparent py-2.5 pl-3.5 pr-2 dark:border-sky-400 dark:from-sky-500/[0.14] dark:via-sky-500/[0.06]">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-sky-800 dark:text-sky-200">
              Live cohort
            </p>
            <h2 className="mt-1 text-lg font-semibold tracking-tight text-foreground">Rep activity</h2>
            <p className="mt-0.5 text-sm text-foreground/75 dark:text-zinc-400">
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

        <section className={DASH_PANEL}>
          <div
            className="pointer-events-none absolute inset-0 z-0 opacity-[0.18] dark:opacity-[0.22]"
            style={HATCH_HUB_AMBIENT_STYLE}
            aria-hidden
          />
          <div className="relative z-[1] mb-5 rounded-r-xl rounded-tl-md border-l-[3px] border-violet-500 bg-gradient-to-r from-violet-500/[0.09] via-violet-500/[0.04] to-transparent py-2.5 pl-3.5 pr-2 dark:border-violet-400 dark:from-violet-500/[0.14] dark:via-violet-500/[0.06]">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-violet-900 dark:text-violet-200">
              Curriculum
            </p>
            <h2 className="mt-1 text-lg font-semibold tracking-tight text-foreground">Module completion</h2>
            <p className="mt-0.5 text-sm text-foreground/75 dark:text-zinc-400">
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

      <section className={DASH_PANEL}>
        <div
          className="pointer-events-none absolute inset-0 z-0 opacity-[0.18] dark:opacity-[0.22]"
          style={HATCH_HUB_AMBIENT_STYLE}
          aria-hidden
        />
        <div className="relative z-[1] mb-5 rounded-r-xl rounded-tl-md border-l-[3px] border-amber-500 bg-gradient-to-r from-amber-500/[0.1] via-amber-500/[0.04] to-transparent py-2.5 pl-3.5 pr-2 dark:border-amber-400 dark:from-amber-500/[0.16] dark:via-amber-500/[0.06]">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-amber-950 dark:text-amber-200">
            Shortcuts
          </p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight text-foreground">More tools</h2>
          <p className="mt-0.5 text-sm text-foreground/75 dark:text-zinc-400">
            Shortcuts for day-to-day course and team management.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <QuickActionCard
            accent="emerald"
            icon={PencilRuler}
            title="Edit course"
            description="Update module structure and course settings."
            onClick={() => router.push('/hatch/admin/course')}
          />
          <QuickActionCard
            accent="sky"
            icon={UserPlus}
            title="Invite reps"
            description="Add new teammates to the current training cohort."
            onClick={() => router.push('/hatch/admin/invite')}
          />
          <QuickActionCard
            accent="violet"
            icon={FilePlus2}
            title="Module from doc"
            description="Generate a module from a source document."
            onClick={() => router.push('/hatch/admin/course?audience=custom')}
          />
          <QuickActionCard
            accent="amber"
            icon={BarChart3}
            title="Full analytics"
            description="Review detailed team and rep performance trends."
            onClick={() => router.push('/hatch/admin/team')}
          />
        </div>
      </section>
    </HatchLeadLibraryPageChrome>
  );
}

function HatchDashboardSkeleton() {
  const pulse =
    'animate-pulse motion-reduce:animate-none rounded-xl bg-zinc-200 dark:bg-zinc-700';
  return (
    <HatchLeadLibraryPageChrome>
      <div className="space-y-6" aria-busy aria-label="Loading dashboard">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-6">
        <div className={`h-10 w-10 shrink-0 ${pulse}`} />
        <div className="min-w-0 flex-1 space-y-3">
          <div className={`h-4 w-40 ${pulse}`} />
          <div className={`h-9 w-full max-w-md ${pulse}`} />
          <div className={`h-4 w-full max-w-xl ${pulse}`} />
        </div>
        <div className={`h-9 w-28 shrink-0 self-start rounded-full ${pulse}`} />
      </div>
      <div className={cn(DASH_CALM_PANEL, 'space-y-4')}>
        <div className={`h-4 w-2/3 max-w-sm ${pulse}`} />
        <div className={`h-2 w-full overflow-hidden rounded-full ${pulse}`} />
        <div className="flex flex-wrap gap-2">
          <div className={`h-8 w-32 ${pulse}`} />
          <div className={`h-8 w-36 ${pulse}`} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className={cn('h-[148px] overflow-hidden', HATCH_STAT_CARD_CLASSNAME)}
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
    </HatchLeadLibraryPageChrome>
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
      <div
        className={`${baseClasses} border-[var(--sn-red-border)]/40 bg-[var(--sn-red-soft)]/50 opacity-90`}
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 rounded-full bg-[var(--sn-red-soft)] p-1.5 text-[var(--sn-red)]">
            <CheckCircle2 className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-semibold text-foreground">{item.label}</p>
            <p className="mt-1 text-sm text-foreground/70 dark:text-muted-foreground">{subtitle}</p>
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
            <p className="text-sm font-semibold text-foreground/55">{item.label}</p>
            <p className="mt-1 text-sm text-foreground/50">{subtitle}</p>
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
            <p className="mt-1 text-sm text-foreground/70 dark:text-muted-foreground">{subtitle}</p>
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

function StatTopCard({
  accent,
  label,
  value,
  hint,
  icon: Icon,
  progressValue,
  emptyMessage,
  progressBarGradient,
}: {
  accent: HatchMetricAccent;
  label: string;
  value: string | number;
  icon: React.ElementType;
  hint: string;
  progressValue?: number;
  emptyMessage?: string;
  progressBarGradient?: boolean;
}) {
  const a = hatchMetricAccentClasses(accent);
  const statRing: Record<HatchMetricAccent, string> = {
    emerald: 'ring-emerald-500/38 dark:ring-emerald-400/38',
    sky: 'ring-sky-500/38 dark:ring-sky-400/38',
    amber: 'ring-amber-500/38 dark:ring-amber-400/38',
    violet: 'ring-violet-500/38 dark:ring-violet-400/38',
    fuchsia: 'ring-fuchsia-500/38 dark:ring-fuchsia-400/38',
    cyan: 'ring-cyan-500/38 dark:ring-cyan-400/38',
  };
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-xl border-0 p-5 text-foreground shadow-md shadow-black/18 transition-[box-shadow,transform] duration-200',
        'ring-1 hover:-translate-y-0.5 hover:shadow-lg motion-reduce:transform-none',
        'dark:shadow-[0_0_0_1px_rgba(255,255,255,0.055),0_12px_40px_-16px_rgba(0,0,0,0.65),inset_0_1px_0_0_rgba(255,255,255,0.06)]',
        'before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:z-[1] before:h-px before:bg-gradient-to-r before:from-transparent before:via-white/14 before:to-transparent',
        statRing[accent],
        a.shell,
        'border-0',
      )}
    >
      <div className={cn('pointer-events-none absolute inset-x-0 top-0 z-[1] h-px', a.hairline)} aria-hidden />
      <div className="relative pt-1">
        <div className="flex items-start justify-between gap-2">
          <p className={cn('text-[11px] font-bold uppercase tracking-[0.14em]', a.label)}>{label}</p>
          <Icon className={cn('h-3.5 w-3.5 shrink-0', a.icon)} aria-hidden />
        </div>
        <p className={cn('mt-4 text-3xl font-bold tabular-nums tracking-tight', a.value)}>{value}</p>
        <p className="mt-1.5 text-sm text-foreground/70 dark:text-zinc-300">{hint}</p>
        {emptyMessage && (
          <p className="mt-2 text-xs text-foreground/68 dark:text-zinc-400">{emptyMessage}</p>
        )}
        {typeof progressValue === 'number' && (
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted dark:bg-white/[0.12] dark:ring-1 dark:ring-inset dark:ring-white/[0.06]">
            <div
              className={cn(
                'h-full rounded-full transition-[width]',
                progressBarGradient ? a.progress : 'bg-[var(--sn-red)]',
              )}
              style={{ width: `${progressValue}%` }}
            />
          </div>
        )}
      </div>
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
  const tone =
    rep.status === 'Done'
      ? {
          badge:
            'border border-emerald-500/35 bg-emerald-500/10 text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-950/45 dark:text-emerald-200',
          bar: 'bg-gradient-to-r from-emerald-500 to-teal-600',
          avatar:
            'border-emerald-500/25 bg-emerald-500/12 text-emerald-950 dark:border-emerald-400/20 dark:bg-emerald-950/40 dark:text-emerald-100',
          ring: 'ring-1 ring-emerald-500/10 dark:ring-emerald-400/15',
        }
      : rep.status === 'Active'
        ? {
            badge:
              'border border-sky-500/35 bg-sky-500/10 text-sky-950 dark:border-sky-400/30 dark:bg-sky-950/45 dark:text-sky-100',
            bar: 'bg-gradient-to-r from-sky-500 to-blue-600',
            avatar:
              'border-sky-500/25 bg-sky-500/12 text-sky-950 dark:border-sky-400/20 dark:bg-sky-950/40 dark:text-sky-100',
            ring: 'ring-1 ring-sky-500/10 dark:ring-sky-400/15',
          }
        : {
            badge:
              'border border-amber-500/40 bg-amber-500/10 text-amber-950 dark:border-amber-400/30 dark:bg-amber-950/40 dark:text-amber-100',
            bar: 'bg-gradient-to-r from-amber-500 to-orange-600',
            avatar:
              'border-amber-500/25 bg-amber-500/12 text-amber-950 dark:border-amber-400/20 dark:bg-amber-950/35 dark:text-amber-100',
            ring: 'ring-1 ring-amber-500/10 dark:ring-amber-400/15',
          };
  return (
    <div
      className={cn(
        'rounded-xl bg-card p-4 shadow-md shadow-black/15 ring-1 ring-black/[0.05] transition-shadow hover:shadow-lg',
        DASH_NESTED_SURFACE,
        tone.ring,
      )}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <div
            className={cn(
              'flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold',
              tone.avatar,
            )}
          >
            {rep.name
              .split(' ')
              .map((part) => part[0] ?? '')
              .join('')
              .slice(0, 2)
              .toUpperCase()}
          </div>
          <p className="truncate text-sm font-semibold text-foreground">{rep.name}</p>
        </div>
        <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', tone.badge)}>{rep.status}</span>
      </div>
      <p className="text-xs text-foreground/75 dark:text-zinc-400">{rep.moduleLabel}</p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted/90 ring-1 ring-inset ring-black/[0.06] dark:bg-white/[0.1] dark:ring-white/[0.08]">
        <div className={cn('h-full rounded-full transition-all', tone.bar)} style={{ width: `${rep.progress}%` }} />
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
    <div
      className={cn(
        'rounded-xl bg-card p-4 shadow-md shadow-black/15 ring-1 ring-black/[0.05] transition-shadow hover:shadow-lg',
        DASH_NESTED_SURFACE,
      )}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-violet-800 dark:text-violet-300">
            {`Module ${module.moduleNumber}`}
          </p>
          <p className="truncate text-sm font-semibold text-foreground">{module.title}</p>
        </div>
        <p className="shrink-0 rounded-md bg-violet-500/10 px-2 py-0.5 text-xs font-semibold tabular-nums text-violet-950 dark:bg-violet-950/40 dark:text-violet-100">
          {module.completedCount}/{module.totalEnrolled || 0}
        </p>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted/90 ring-1 ring-inset ring-black/[0.06] dark:bg-white/[0.1] dark:ring-white/[0.08]">
        <div
          className="h-full rounded-full bg-gradient-to-r from-violet-600 via-fuchsia-500 to-violet-700 transition-all"
          style={{ width: `${module.percent}%` }}
        />
      </div>
    </div>
  );
}

function QuickActionCard({
  accent,
  icon: Icon,
  title,
  description,
  onClick,
  disabled,
}: {
  accent: HatchMetricAccent;
  icon: React.ElementType;
  title: string;
  description: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  const a = hatchMetricAccentClasses(accent);
  const iconWell = cn(
    'mt-0.5 rounded-lg bg-gradient-to-br p-2.5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.1)] ring-1',
    accent === 'emerald' && 'from-emerald-500/18 to-emerald-600/5 ring-emerald-500/35 dark:from-emerald-500/24 dark:ring-emerald-400/28',
    accent === 'sky' && 'from-sky-500/18 to-sky-600/5 ring-sky-500/35 dark:from-sky-500/24 dark:ring-sky-400/28',
    accent === 'amber' && 'from-amber-500/18 to-amber-600/5 ring-amber-500/35 dark:from-amber-500/22 dark:ring-amber-400/28',
    accent === 'violet' && 'from-violet-500/18 to-violet-600/5 ring-violet-500/35 dark:from-violet-500/24 dark:ring-violet-400/28',
    accent === 'fuchsia' && 'from-fuchsia-500/18 to-fuchsia-600/5 ring-fuchsia-500/35 dark:from-fuchsia-500/24 dark:ring-fuchsia-400/28',
    accent === 'cyan' && 'from-cyan-500/18 to-cyan-600/5 ring-cyan-500/35 dark:from-cyan-500/24 dark:ring-cyan-400/28',
  );
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'relative w-full overflow-hidden rounded-xl bg-card p-4 text-left shadow-md shadow-black/18 ring-1 ring-black/[0.05] transition-all',
        'hover:-translate-y-0.5 hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transform-none',
        DASH_NESTED_SURFACE,
        'dark:hover:shadow-[0_0_0_1px_rgba(255,255,255,0.09),0_14px_44px_-18px_rgba(0,0,0,0.55)]',
      )}
    >
      <div className={cn('pointer-events-none absolute inset-x-0 top-0 z-[1] h-px', a.hairline)} aria-hidden />
      <div className="flex items-start gap-3">
        <div className={iconWell}>
          <Icon className={cn('h-4 w-4', a.icon)} />
        </div>
        <div>
          <p className="text-sm font-semibold text-foreground">{title}</p>
          <p className="mt-1 text-xs leading-relaxed text-foreground/76 dark:text-zinc-400">{description}</p>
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
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl bg-gradient-to-b from-muted/45 via-muted/22 to-transparent px-6 py-10 text-center',
        'shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)] ring-1 ring-black/[0.04]',
        'dark:from-[hsl(222_28%_17%)] dark:via-[hsl(224_26%_14%)] dark:to-[hsl(226_28%_11%)]',
        'dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.07),0_8px_36px_-16px_rgba(0,0,0,0.55)] dark:ring-1 dark:ring-white/[0.08]',
        'before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:h-px before:bg-gradient-to-r before:from-transparent before:via-white/12 before:to-transparent',
      )}
    >
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--sn-red)]/14 text-[var(--sn-red)] shadow-[0_10px_32px_-14px_rgba(229,58,54,0.45)] ring-1 ring-[var(--sn-red)]/30 dark:bg-[var(--sn-red)]/20 dark:ring-[var(--sn-red)]/35">
        <ClipboardList className="h-6 w-6" />
      </div>
      <p className="text-sm font-semibold text-foreground">{title}</p>
      {description ? (
        <p className="mx-auto mt-1 max-w-sm text-sm text-foreground/78 dark:text-zinc-400">{description}</p>
      ) : null}
      <Button className="mt-5 rounded-xl shadow-md shadow-primary/25 dark:shadow-[0_0_28px_-10px_rgba(229,58,54,0.45)]" onClick={onClick}>
        {ctaLabel}
      </Button>
      {secondaryLabel && onSecondaryClick && (
        <button
          type="button"
          onClick={onSecondaryClick}
          className="mt-2 block w-full text-sm font-semibold text-[var(--sn-red)] hover:text-[var(--sn-red-hover)] hover:underline"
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
