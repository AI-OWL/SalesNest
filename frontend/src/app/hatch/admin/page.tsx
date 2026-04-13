'use client';

import { useEffect, useRef, useState } from 'react';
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
  Loader2,
  PencilRuler,
  X,
  Rocket,
  Settings,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ConfirmModal } from '@/components/shared/ConfirmModal';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { useAuthStore } from '@/store/authStore';
import { devResetProgress } from '@/features/hatch-learning/api';
import { devResetFull, devResetCurriculum } from '@/features/hatch-admin/api';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';
import { hatchSectionSurface } from '@/components/hatch/hatchUiTokens';
import type { ChecklistItemData } from '@/features/hatch-admin/api';

export default function HatchAdminDashboard() {
  const router = useRouter();
  const {
    enhancedDashboard,
    loading,
    initialized,
    error,
    fetchEnhancedDashboard,
  } = useHatchAdminStore();
  const { user, profile } = useAuthStore();

  const [, setResetting] = useState(false);
  const [resettingFull, setResettingFull] = useState(false);
  const [, setResettingCurriculum] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmProgressOpen, setConfirmProgressOpen] = useState(false);
  const [confirmCurriculumOpen, setConfirmCurriculumOpen] = useState(false);
  const [fullResetOpen, setFullResetOpen] = useState(false);
  const [fullResetIncludeDna, setFullResetIncludeDna] = useState(false);
  const [checklistOpen, setChecklistOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const bannerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!initialized) {
      fetchEnhancedDashboard();
    }
  }, [initialized, fetchEnhancedDashboard]);

  const runDevReset = async () => {
    setResetting(true);
    setNotice(null);
    try {
      const result = await devResetProgress();
      if (result.data?.success) {
        setNotice({
          type: 'success',
          text: 'Hatch progress reset successfully. (Learning progress only — checklist is unchanged.)',
        });
        useHatchAdminStore.setState({ initialized: false, enhancedDashboard: null });
        fetchEnhancedDashboard();
      } else {
        setNotice({
          type: 'error',
          text: 'Failed to reset: ' + (result.error || 'Unknown error'),
        });
      }
    } catch {
      setNotice({ type: 'error', text: 'Failed to reset progress' });
    } finally {
      setResetting(false);
    }
  };

  const runDevResetFull = async () => {
    setResettingFull(true);
    setNotice(null);
    try {
      const result = await devResetFull(fullResetIncludeDna);
      if (result.data?.success) {
        setNotice({ type: 'success', text: result.data.message || 'Reset complete.' });
        useHatchAdminStore.setState({ initialized: false, enhancedDashboard: null });
        fetchEnhancedDashboard();
        setFullResetOpen(false);
        setFullResetIncludeDna(false);
      } else {
        setNotice({
          type: 'error',
          text: 'Failed to reset: ' + (result.error || 'Unknown error'),
        });
      }
    } catch {
      setNotice({ type: 'error', text: 'Failed to reset admin setup' });
    } finally {
      setResettingFull(false);
    }
  };

  const runDevResetCurriculum = async () => {
    setResettingCurriculum(true);
    setNotice(null);
    try {
      const result = await devResetCurriculum();
      if (result.data?.success) {
        setNotice({ type: 'success', text: result.data.message || 'Curriculum reset.' });
        useHatchAdminStore.setState({ initialized: false, enhancedDashboard: null });
        fetchEnhancedDashboard();
      } else {
        setNotice({
          type: 'error',
          text: 'Failed to reset: ' + (result.error || 'Unknown error'),
        });
      }
    } catch {
      setNotice({ type: 'error', text: 'Failed to reset curriculum' });
    } finally {
      setResettingCurriculum(false);
    }
  };

  useEffect(() => {
    if (!checklistOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (bannerRef.current && !bannerRef.current.contains(event.target as Node)) {
        setChecklistOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [checklistOpen]);

  if (loading && !enhancedDashboard) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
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

  const { checklist, team_stats, course_summary, organization_name, setup_completed } =
    enhancedDashboard;
  const firstName =
    profile?.full_name?.split(' ')[0] ||
    user?.user_metadata?.full_name?.split(' ')[0] ||
    'there';
  const checklistItems = [...checklist.items].sort((a, b) => a.order - b.order);
  const nextStep = checklistItems.find((item) => !item.completed);
  const setupPct =
    checklist.total_count > 0
      ? Math.round((checklist.completed_count / checklist.total_count) * 100)
      : 0;
  const remainingSteps = Math.max(0, checklist.total_count - checklist.completed_count);
  const avgProgress = Math.max(0, Math.min(100, Math.round(team_stats.avg_progress_percent)));
  const repRows = extractRepRows(enhancedDashboard);
  const moduleRows = extractModuleRows(enhancedDashboard, team_stats.total_enrolled);

  return (
    <div className="space-y-6 pb-8">
      <HatchPageHeader
        badge="Admin"
        title={`Welcome back, ${firstName}`}
        description={`${organization_name} · Overview of team training performance`}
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

      {!setup_completed && !bannerDismissed && (
        <section ref={bannerRef} className={hatchSectionSurface('overflow-hidden border-l-4 border-l-[var(--sn-red)] p-4 md:p-5')}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground">
                {remainingSteps} step{remainingSteps === 1 ? '' : 's'} until your team can start training.
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {checklist.completed_count}/{checklist.total_count} setup steps complete.
              </p>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${setupPct}%` }} />
              </div>
            </div>
            <button
              type="button"
              className="rounded-md p-1 text-muted-foreground hover:bg-muted"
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
          accentClass="bg-emerald-500"
          icon={Users}
          emptyMessage={team_stats.total_enrolled === 0 ? 'Invite reps to get started.' : undefined}
        />
        <StatTopCard
          label="Average progress"
          value={`${avgProgress}%`}
          hint="Across enrolled reps"
          accentClass="bg-blue-500"
          icon={TrendingUp}
          progressValue={avgProgress}
        />
        <StatTopCard
          label="In progress"
          value={team_stats.in_progress}
          hint="Currently training"
          accentClass="bg-amber-500"
          icon={Hourglass}
        />
        <StatTopCard
          label="Graduated"
          value={team_stats.graduated}
          hint="Completed all milestones"
          accentClass="bg-violet-500"
          icon={GraduationCap}
        />
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <section className={hatchSectionSurface('p-5 md:p-6')}>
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

        <section className={hatchSectionSurface('p-5 md:p-6')}>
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

      <section className={hatchSectionSurface('p-5 md:p-6')}>
        <div className="mb-4">
          <h2 className="text-lg font-semibold text-foreground">Quick actions</h2>
          <p className="text-sm text-muted-foreground">
            Common admin actions to manage content and team progress.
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
            onClick={() => router.push('/hatch/admin/course')}
          />
          <QuickActionCard
            icon={BarChart3}
            title="Full analytics"
            description="Review detailed team and rep performance trends."
            onClick={() => router.push('/hatch/admin/team')}
          />
        </div>
      </section>

      {notice && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            notice.type === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
              : 'border-destructive/30 bg-destructive/10 text-destructive'
          }`}
        >
          {notice.text}
        </div>
      )}
      <ConfirmModal
        open={confirmProgressOpen}
        onOpenChange={setConfirmProgressOpen}
        title="Reset Hatch learning progress?"
        description="Clears your personal Hatch learning progress only. The admin checklist is unchanged."
        confirmLabel="Reset my progress"
        confirmVariant="destructive"
        onConfirm={runDevReset}
      />
      <ConfirmModal
        open={confirmCurriculumOpen}
        onOpenChange={setConfirmCurriculumOpen}
        title="Reset curriculum step?"
        description="Archives the current course and lets you create a new one from the checklist."
        confirmLabel="Archive & reset"
        confirmVariant="destructive"
        onConfirm={runDevResetCurriculum}
      />
      <Dialog open={fullResetOpen} onOpenChange={setFullResetOpen}>
        <DialogContent className="overflow-visible border-border bg-card sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reset Hatch setup?</DialogTitle>
            <DialogDescription>
              This clears checklist progress, course drafts, enrollments, and team Hatch data. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
            <Checkbox
              checked={fullResetIncludeDna}
              onCheckedChange={(v) => setFullResetIncludeDna(v === true)}
            />
            Also delete Company DNA
          </label>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => setFullResetOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={resettingFull}
              onClick={() => runDevResetFull()}
            >
              Reset everything
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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
    <div className={`${baseClasses} border-[var(--sn-red)]/50 bg-[var(--sn-red)]/5`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 rounded-full bg-[var(--sn-red)]/15 p-1.5 text-[var(--sn-red)]">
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

function StatTopCard({
  label,
  value,
  hint,
  accentClass,
  icon: Icon,
  progressValue,
  emptyMessage,
}: {
  label: string;
  value: string | number;
  icon: React.ElementType;
  hint: string;
  accentClass: string;
  progressValue?: number;
  emptyMessage?: string;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border/70 bg-card">
      <div className={`h-0.5 w-full ${accentClass}`} />
      <div className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-xs font-medium uppercase tracking-[0.08em] text-muted-foreground">{label}</p>
          <Icon className="h-4 w-4 text-muted-foreground" />
        </div>
        <p className="text-2xl font-semibold text-foreground">{value}</p>
        <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
        {emptyMessage && <p className="mt-2 text-xs text-muted-foreground">{emptyMessage}</p>}
        {typeof progressValue === 'number' && (
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-blue-500" style={{ width: `${progressValue}%` }} />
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
  const badgeClass =
    rep.status === 'Done'
      ? 'bg-emerald-500/15 text-emerald-600'
      : rep.status === 'Active'
        ? 'bg-blue-500/15 text-blue-600'
        : 'bg-amber-500/15 text-amber-600';
  return (
    <div className="rounded-xl border border-border/70 bg-background/50 p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-foreground">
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
        <div className="h-full rounded-full bg-primary" style={{ width: `${rep.progress}%` }} />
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
  const tone =
    module.percent >= 70
      ? 'bg-emerald-500'
      : module.percent >= 40
        ? 'bg-amber-500'
        : 'bg-red-500';
  return (
    <div className="rounded-xl border border-border/70 bg-background/50 p-4">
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
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${module.percent}%` }} />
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
      className="w-full rounded-xl border border-border/70 bg-background p-4 text-left transition hover:border-primary/40 hover:bg-primary/5 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 rounded-md bg-muted p-2">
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
    <div className="rounded-2xl border border-dashed border-border/70 bg-muted/20 px-6 py-10 text-center">
      <ClipboardList className="mx-auto mb-3 h-8 w-8 text-muted-foreground/70" />
      <p className="text-sm font-semibold text-foreground">{title}</p>
      {description ? <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{description}</p> : null}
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
  const candidates =
    source.rep_activity || source.rep_progress || source.reps || source.rep_rows;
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

