'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Users, Activity, CheckCircle2, GraduationCap } from 'lucide-react';
import { RepProgressTable } from '@/features/hatch-admin/components/RepProgressTable';
import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';
import { HatchFullPageSkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import { InsightSidePanel } from '@/components/analytics/InsightSidePanel';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { TrainingFlowBackButton } from '@/components/navigation/TrainingFlowBackButton';
import {
  fetchHatchAdminProgress,
  type HatchRepProgressRow,
} from '@/features/hatch-admin/api';
import { HATCH_ENROLLMENTS_CHANGED_EVENT } from '@/features/home/repHomeEnrollmentInvalidation';

type TeamProgressSnapshot = {
  reps: HatchRepProgressRow[];
  total_enrolled: number;
  total_completed: number;
  total_graduated: number;
};

function buildTeamKpis(snapshot: TeamProgressSnapshot) {
  const inProgress = snapshot.reps.filter((rep) => {
    const status = (rep.enrollment_status || '').trim().toLowerCase();
    return status === 'enrolled' || status === 'in_progress';
  }).length;

  return {
    total_enrolled: snapshot.total_enrolled,
    in_progress: inProgress,
    completed: snapshot.total_completed,
    graduated: snapshot.total_graduated,
  };
}

export default function TeamProgressPage() {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<TeamProgressSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [kpiTitle, setKpiTitle] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  const loadProgress = useCallback(async (opts?: { silent?: boolean }) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    if (!opts?.silent) {
      setLoading(true);
    }
    try {
      const res = await fetchHatchAdminProgress();
      if (res.error || !res.data) {
        setError(res.error || 'Could not load team progress');
        return;
      }
      setError(null);
      setSnapshot({
        reps: res.data.reps ?? [],
        total_enrolled: res.data.total_enrolled ?? res.data.reps?.length ?? 0,
        total_completed: res.data.total_completed ?? 0,
        total_graduated: res.data.total_graduated ?? 0,
      });
    } finally {
      setLoading(false);
      inFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    void loadProgress();
  }, [loadProgress]);

  useEffect(() => {
    const onChanged = () => void loadProgress({ silent: true });
    window.addEventListener(HATCH_ENROLLMENTS_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(HATCH_ENROLLMENTS_CHANGED_EVENT, onChanged);
  }, [loadProgress]);

  const teamStats = useMemo(
    () => (snapshot ? buildTeamKpis(snapshot) : null),
    [snapshot],
  );

  if (loading && !snapshot) {
    return (
      <HatchLeadLibraryPageChrome flat className="flex min-h-0 flex-1 flex-col">
        <HatchFullPageSkeleton page="Program Team" detail="loading roster, enrollments, and progress" />
      </HatchLeadLibraryPageChrome>
    );
  }

  return (
    <HatchLeadLibraryPageChrome flat className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-full min-w-0 flex-1 flex-col gap-[14px] overflow-y-auto px-4 pb-7 pt-0 antialiased sm:px-7">

        <header className="flex min-w-0 shrink-0 items-start gap-3 pb-2 pt-7">
          <TrainingFlowBackButton
            onBack={() => router.back()}
            tone="subtle"
            ariaLabel="Go back"
            className="mt-1 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="mb-2 text-sn-xs font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">Roster</p>
            <h1 className="mb-2 text-sn-xl font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">Team</h1>
            <p className="text-sn-sm font-normal leading-snug tracking-[-0.01em] text-[color:var(--t2)]">
              Monitor enrollment and how far each hire has moved through Hatch.
            </p>
          </div>
        </header>

        <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3">
          <p className="text-sn-sm font-semibold text-[color:var(--t1)]">Assigning training</p>
          <p className="mt-1 text-sn-xs font-medium leading-relaxed text-[color:var(--t2)]">
            Assign Hatch courses from{' '}
            <Link href="/library" className="font-semibold text-[color:var(--blue)] underline-offset-4 hover:underline">
              The Lab
            </Link>
            {' '}(draft or published). Assigned learners see programs on their home page and you can track progress here.
          </p>
        </div>

        {error ? (
          <div className="rounded-[12px] border border-[color:color-mix(in_oklab,var(--r)_35%,var(--line2))] bg-[color:var(--s2)] px-4 py-3 text-sn-sm text-[color:var(--t1)]">
            {error}
          </div>
        ) : null}

        {teamStats ? (
          <section aria-label="Team statistics" className="grid shrink-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
            <WorkspaceKpiStatisticCard
              title="Total enrolled"
              valueDisplay={String(teamStats.total_enrolled)}
              deltaDisplay=""
              tone="neutral"
              comparisonLead="all programs"
              priorDisplay=""
              headerIcon={Users}
              headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.sky}
              motionDelayMs={0}
              selected={kpiTitle === 'Total enrolled'}
              onClick={() => setKpiTitle('Total enrolled')}
            />
            <WorkspaceKpiStatisticCard
              title="In progress"
              valueDisplay={String(teamStats.in_progress)}
              deltaDisplay=""
              tone="neutral"
              comparisonLead="all programs"
              priorDisplay=""
              headerIcon={Activity}
              headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.orange}
              motionDelayMs={55}
              selected={kpiTitle === 'In progress'}
              onClick={() => setKpiTitle('In progress')}
            />
            <WorkspaceKpiStatisticCard
              title="Completed"
              valueDisplay={String(teamStats.completed)}
              deltaDisplay=""
              tone="neutral"
              comparisonLead="all programs"
              priorDisplay=""
              headerIcon={CheckCircle2}
              headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.violet}
              motionDelayMs={110}
              selected={kpiTitle === 'Completed'}
              onClick={() => setKpiTitle('Completed')}
            />
            <WorkspaceKpiStatisticCard
              title="Graduated"
              valueDisplay={String(teamStats.graduated)}
              deltaDisplay=""
              tone="neutral"
              comparisonLead="all programs"
              priorDisplay=""
              headerIcon={GraduationCap}
              headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.yellow}
              motionDelayMs={165}
              selected={kpiTitle === 'Graduated'}
              onClick={() => setKpiTitle('Graduated')}
            />
          </section>
        ) : null}

        <section
          className="overflow-hidden rounded-[12px] border border-[color:var(--line)] bg-[color:var(--s2)]"
          aria-label="Team roster"
        >
          <header className="flex items-center justify-between border-b border-[color:var(--line)] px-[18px] pb-2.5 pt-[13px]">
            <div>
              <p className="text-sn-xs font-medium uppercase tracking-[0.04em] text-[color:var(--t3)]">Enrollment</p>
              <h2 className="mt-0.5 text-sn-sm font-semibold tracking-[-0.02em] text-[color:var(--t1)]">Team roster</h2>
            </div>
            {!teamStats || teamStats.total_enrolled === 0 ? (
              <Link
                href="/team/invite"
                className="inline-flex items-center rounded-[8px] bg-[color:var(--blue)] px-3 py-2 text-sn-xs font-semibold text-white transition-opacity hover:opacity-90"
              >
                Invite reps
              </Link>
            ) : null}
          </header>

          {teamStats && teamStats.total_enrolled > 0 ? (
            <RepProgressTable
              reps={snapshot?.reps}
              onRepClick={(userId) => router.push(`/hatch/team-progress?rep=${encodeURIComponent(userId)}`)}
            />
          ) : (
            <div className="px-[18px] py-12 text-center">
              <Users className="mx-auto mb-3 h-9 w-9 text-[color:var(--t3)]" aria-hidden />
              <p className="text-sn-sm font-semibold text-[color:var(--t1)]">No team members enrolled yet</p>
              <p className="mx-auto mt-1.5 max-w-sm text-sn-xs leading-relaxed text-[color:var(--t2)]">
                Invite team members, open a course in The Lab, and assign it to see progress here.
              </p>
            </div>
          )}
        </section>

      </div>
      {teamStats ? (
        <InsightSidePanel
          open={kpiTitle != null}
          onClose={() => setKpiTitle(null)}
          title={kpiTitle ?? ''}
          value={
            kpiTitle === 'In progress'
              ? String(teamStats.in_progress)
              : kpiTitle === 'Completed'
                ? String(teamStats.completed)
                : kpiTitle === 'Graduated'
                  ? String(teamStats.graduated)
                  : String(teamStats.total_enrolled)
          }
          summary={
            kpiTitle === 'In progress'
              ? 'These reps have started Hatch and have not finished yet. They are the people currently moving through lessons.'
              : kpiTitle === 'Completed'
                ? 'These reps finished the training assigned to them. Completion is the step before graduation.'
                : kpiTitle === 'Graduated'
                  ? 'Graduated reps finished Hatch and are ready for live work. Use them as the example for reps still in progress.'
                  : 'Everyone assigned to a Hatch program. Enrolled, in progress, completed, and graduated reps are all in this count.'
          }
          facts={[
            { label: 'Enrolled', detail: String(teamStats.total_enrolled) },
            { label: 'In progress', detail: String(teamStats.in_progress) },
            { label: 'Completed', detail: String(teamStats.completed) },
            { label: 'Graduated', detail: String(teamStats.graduated) },
          ]}
          learnTitle="What to do"
          learn={
            kpiTitle === 'Graduated'
              ? ['Give live work to a graduated rep, and have reps still in progress follow the same lesson path.']
              : ['Open a rep in the list to see their progress, then point them at the next lesson.']
          }
        />
      ) : null}
    </HatchLeadLibraryPageChrome>
  );
}
