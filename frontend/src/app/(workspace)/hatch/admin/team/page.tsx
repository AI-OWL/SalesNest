'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Users, Activity, CheckCircle2, GraduationCap } from 'lucide-react';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { RepProgressTable } from '@/features/hatch-admin/components/RepProgressTable';
import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';
import { HatchFullPageSkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import { TrainingFlowBackButton } from '@/components/navigation/TrainingFlowBackButton';

export default function TeamProgressPage() {
  const router = useRouter();
  const { enhancedDashboard, loading, fetchEnhancedDashboard, initialized } = useHatchAdminStore();

  useEffect(() => {
    if (!initialized) {
      fetchEnhancedDashboard();
    }
  }, [initialized, fetchEnhancedDashboard]);

  if (loading && !enhancedDashboard) {
    return (
      <HatchLeadLibraryPageChrome flat className="flex min-h-0 flex-1 flex-col">
        <HatchFullPageSkeleton page="Program Team" detail="loading roster, enrollments, and progress" />
      </HatchLeadLibraryPageChrome>
    );
  }

  const teamStats = enhancedDashboard?.team_stats;

  return (
    <HatchLeadLibraryPageChrome flat className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-full min-w-0 flex-1 flex-col gap-[14px] overflow-y-auto px-7 pb-7 pt-0 antialiased [font-family:var(--font-inter),system-ui,sans-serif]">

        <header className="flex min-w-0 shrink-0 items-start gap-3 pb-2 pt-7">
          <TrainingFlowBackButton
            onBack={() => router.back()}
            tone="subtle"
            ariaLabel="Go back"
            className="mt-1 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">Roster</p>
            <h1 className="mb-2 text-[26px] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">Team</h1>
            <p className="text-[13px] font-normal leading-snug tracking-[-0.01em] text-[color:var(--t2)]">
              Monitor enrollment and how far each hire has moved through Hatch.
            </p>
          </div>
        </header>

        <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3">
          <p className="text-[13px] font-semibold text-[color:var(--t1)]">Assigning training</p>
          <p className="mt-1 text-[12px] font-medium leading-relaxed text-[color:var(--t2)]">
            Publishing a Hatch course and inviting reps enrolls them in that curriculum. To target specific modules for specific people, use separate courses or curated tracks from{' '}
            <Link href="/library" className="font-semibold text-[color:var(--blue)] underline-offset-4 hover:underline">
              The Lab
            </Link>
            {' '}— per-user module subsets within one enrollment are on the roadmap.
          </p>
        </div>

        {teamStats ? (
          <section aria-label="Team statistics" className="grid shrink-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
            <WorkspaceKpiStatisticCard
              title="Total enrolled"
              valueDisplay={String(teamStats.total_enrolled)}
              deltaDisplay="—"
              tone="neutral"
              comparisonLead="program total"
              priorDisplay="—"
              headerIcon={Users}
              headerIconShellClassName="bg-sky-500/10 text-sky-400 ring-sky-500/25"
              motionDelayMs={0}
            />
            <WorkspaceKpiStatisticCard
              title="In progress"
              valueDisplay={String(teamStats.in_progress)}
              deltaDisplay="—"
              tone="neutral"
              comparisonLead="program total"
              priorDisplay="—"
              headerIcon={Activity}
              headerIconShellClassName="bg-orange-500/10 text-orange-300 ring-orange-400/30"
              motionDelayMs={55}
            />
            <WorkspaceKpiStatisticCard
              title="Completed"
              valueDisplay={String(teamStats.completed)}
              deltaDisplay="—"
              tone="neutral"
              comparisonLead="program total"
              priorDisplay="—"
              headerIcon={CheckCircle2}
              headerIconShellClassName="bg-violet-500/10 text-violet-300 ring-violet-500/25"
              motionDelayMs={110}
            />
            <WorkspaceKpiStatisticCard
              title="Graduated"
              valueDisplay={String(teamStats.graduated)}
              deltaDisplay="—"
              tone="neutral"
              comparisonLead="program total"
              priorDisplay="—"
              headerIcon={GraduationCap}
              headerIconShellClassName="bg-yellow-500/10 text-yellow-200 ring-yellow-400/35"
              motionDelayMs={165}
            />
          </section>
        ) : null}

        <section
          className="overflow-hidden rounded-[12px] border border-[color:var(--line)] bg-[color:var(--s2)]"
          aria-label="Team roster"
        >
          <header className="flex items-center justify-between border-b border-[color:var(--line)] px-[18px] pb-2.5 pt-[13px]">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[color:var(--t3)]">Enrollment</p>
              <h2 className="mt-0.5 text-[13px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">Team roster</h2>
            </div>
            {!teamStats || teamStats.total_enrolled === 0 ? (
              <Link
                href="/hatch/admin/invite"
                className="inline-flex items-center rounded-[8px] bg-[color:var(--blue)] px-3 py-2 text-[12px] font-semibold text-white transition-opacity hover:opacity-90"
              >
                Invite reps
              </Link>
            ) : null}
          </header>

          {teamStats && teamStats.total_enrolled > 0 ? (
            <RepProgressTable />
          ) : (
            <div className="px-[18px] py-12 text-center">
              <Users className="mx-auto mb-3 h-9 w-9 text-[color:var(--t3)]" aria-hidden />
              <p className="text-[13px] font-semibold text-[color:var(--t1)]">No team members enrolled yet</p>
              <p className="mx-auto mt-1.5 max-w-sm text-[12px] leading-relaxed text-[color:var(--t2)]">
                Invite team members and publish your course to start tracking progress.
              </p>
            </div>
          )}
        </section>

      </div>
    </HatchLeadLibraryPageChrome>
  );
}
