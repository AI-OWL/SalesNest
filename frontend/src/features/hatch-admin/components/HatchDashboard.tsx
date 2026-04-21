'use client';

import { useEffect, useRef, useState } from 'react';
import { authFetch } from '@/lib/api/authFetch';
import { INDUSTRY_CONTEXTS } from '@/store/industryContextStore';
import { useRouter } from 'next/navigation';
import { ChevronDown, ChevronUp, CheckCircle2, Circle, Lock, X, Rocket } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { useAuthStore } from '@/store/authStore';
import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';
import {
  fetchHatchAdminProgress,
  fetchTeamAnalytics,
  type ChecklistItemData,
  type HatchRepProgressRow,
} from '@/features/hatch-admin/api';
import { HatchAdminPageSkeleton } from '@/components/hatch/HatchAdminPageSkeleton';
import {
  HatchManagerCommandCenter,
  type TeamAnalyticsLite,
} from '@/features/hatch-admin/components/HatchManagerCommandCenter';

export default function HatchDashboard() {
  const router = useRouter();
  const { enhancedDashboard, loading, initialized, error, fetchEnhancedDashboard } = useHatchAdminStore();
  const { user, profile } = useAuthStore();

  const [checklistOpen, setChecklistOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const bannerRef = useRef<HTMLDivElement | null>(null);
  const [industryLine, setIndustryLine] = useState<string | null>(null);
  const [rangeDays, setRangeDays] = useState(30);
  const [teamAnalytics, setTeamAnalytics] = useState<TeamAnalyticsLite>(null);
  const [enrolledProgressReps, setEnrolledProgressReps] = useState<HatchRepProgressRow[]>([]);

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
    let cancelled = false;
    (async () => {
      const res = await fetchTeamAnalytics(rangeDays);
      if (cancelled || res.error || !res.data) return;
      setTeamAnalytics(res.data);
    })();
    return () => {
      cancelled = true;
    };
  }, [rangeDays]);

  useEffect(() => {
    if (!initialized || !enhancedDashboard) return;
    let cancelled = false;
    (async () => {
      const res = await fetchHatchAdminProgress();
      if (cancelled || res.error || !res.data) return;
      setEnrolledProgressReps(res.data.reps ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, [initialized, enhancedDashboard]);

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

  if (loading && !enhancedDashboard) {
    return <HatchAdminPageSkeleton label="Loading dashboard" />;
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

  const { checklist, organization_name, setup_completed } = enhancedDashboard;
  const displayFirstName =
    profile?.full_name?.trim().split(/\s+/)[0] ||
    (typeof user?.user_metadata?.full_name === 'string'
      ? user.user_metadata.full_name.trim().split(/\s+/)[0]
      : undefined) ||
    organization_name?.trim().split(/\s+/)[0] ||
    'there';
  const checklistItems = [...checklist.items].sort((a, b) => a.order - b.order);
  const nextStep = checklistItems.find((item) => !item.completed);
  const setupPct =
    checklist.total_count > 0 ? Math.round((checklist.completed_count / checklist.total_count) * 100) : 0;
  const remainingSteps = Math.max(0, checklist.total_count - checklist.completed_count);

  return (
    <HatchLeadLibraryPageChrome className="flex min-h-0 flex-1 flex-col">
      {!setup_completed && !bannerDismissed && (
        <section ref={bannerRef} className="mb-6 rounded-2xl border border-nestBorder bg-nestCard p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground">
                {remainingSteps} step{remainingSteps === 1 ? '' : 's'} until your team can start training.
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {checklist.completed_count}/{checklist.total_count} setup steps complete.
              </p>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-nestBg">
                <div
                  className="h-full rounded-full bg-nestAccent transition-all duration-300"
                  style={{ width: `${setupPct}%` }}
                />
              </div>
            </div>
            <button
              type="button"
              className="rounded-md p-1 text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground"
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

      <HatchManagerCommandCenter
        dashboard={enhancedDashboard}
        displayFirstName={displayFirstName}
        industryLine={industryLine}
        rangeDays={rangeDays}
        onRangeDaysChange={setRangeDays}
        teamAnalytics={teamAnalytics}
        enrolledProgressReps={enrolledProgressReps}
      />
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
  const baseClasses = 'rounded-2xl border p-4 md:p-5 transition-colors duration-150';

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
