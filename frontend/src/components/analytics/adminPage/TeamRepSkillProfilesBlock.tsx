'use client';

import { useEffect, useMemo, useState } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { AdminBlock, AdminDetailTable, ADMIN_EMPTY } from '@/components/analytics/adminPage/adminAnalyticsShared';
import { HatchCourseEnrollModal } from '@/components/library/HatchCourseEnrollModal';
import { useToast, Toast } from '@/app/(shell)/settings/settings-sections';
import { RepProfileDrawer } from '@/app/(shell)/(workspace)/analytics/skills/teamSkillsAnalyticsPanels';
import {
  buildAssignableReps,
  enrichSkillRadarReps,
  radarRepExtremes,
  radarRepSkillScore,
  resolveRepContext,
} from '@/app/(shell)/(workspace)/analytics/skills/teamSkillsRepUtils';
import type { EnhancedDashboardData, HatchRepProgressRow } from '@/features/hatch-admin/api';
import { useHatchCommandCenterData } from '@/features/hatch-admin/hooks/useHatchCommandCenterData';
import { buildCommandCenterResponse } from '@/features/hatch-admin/lib/commandCenterBuilder';
import type { SkillRadarRepSeries } from '@/features/hatch-admin/types/commandCenterTypes';
import { getRepStatus, managerActionForStatus } from '@/features/team/getRepStatus';
import { useRepFlags } from '@/hooks/useRepFlags';
import { useRepSkillDetail } from '@/hooks/useRepSkillDetail';
import { fetchHatchCoursesForLibrary } from '@/lib/library/hatchCoursesForLibrary';
import { cn } from '@/lib/utils';

function scoreBadgeClass(v: number): string {
  if (v >= 70) return 'bg-[color:color-mix(in_oklab,var(--blue)_15%,transparent)] text-[color:var(--blue)]';
  if (v >= 40) return 'bg-amber-500/10 text-amber-400';
  return 'bg-red-500/10 text-red-400';
}

function scoreColor(v: number): string {
  if (v >= 70) return 'var(--blue)';
  if (v >= 40) return '#f59e0b';
  return '#ef4444';
}

export function TeamRepSkillProfilesBlock({ reps }: { reps: HatchRepProgressRow[] }) {
  const { toast, show: showToast } = useToast();
  const { flaggedRepIds, flagRep } = useRepFlags();
  const [selectedRep, setSelectedRep] = useState<SkillRadarRepSeries | null>(null);
  const [assignTarget, setAssignTarget] = useState<{
    rep: SkillRadarRepSeries;
    initialCourseId?: string;
  } | null>(null);
  const [libraryCourseOptions, setLibraryCourseOptions] = useState<{ id: string; title: string }[]>([]);

  const {
    enhancedDashboard,
    dashboard,
    teamAnalytics,
    enrolledProgressReps,
    loading,
    dateRange,
    refetchWorkspaceData,
  } = useHatchCommandCenterData();

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const courses = await fetchHatchCoursesForLibrary();
      if (cancelled) return;
      setLibraryCourseOptions(
        courses.filter((c) => c.status !== 'archived').map((c) => ({ id: c.id, title: c.title })),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const effectiveDashboard = useMemo((): EnhancedDashboardData | null => {
    if (enhancedDashboard) return enhancedDashboard;
    if (!dashboard) return null;
    return {
      ...dashboard,
      team_stats: { total_enrolled: 0, in_progress: 0, completed: 0, graduated: 0, avg_progress_percent: 0 },
      course_summary: { id: null, title: null, status: null, module_count: 0, has_content: false },
    };
  }, [dashboard, enhancedDashboard]);

  const rows = useMemo(() => {
    if (!effectiveDashboard || reps.length === 0) return [];
    const cc = buildCommandCenterResponse(effectiveDashboard, teamAnalytics, enrolledProgressReps);
    const radar = enrichSkillRadarReps(cc.skill_radar_reps ?? [], reps);
    const allowed = new Set(reps.map((r) => r.user_id).filter(Boolean));
    const scoped = allowed.size
      ? radar.filter((rep) => {
          const id = resolveRepContext(rep, reps).userId;
          return Boolean(id && allowed.has(id));
        })
      : radar;
    return [...scoped].sort((a, b) => radarRepSkillScore(b) - radarRepSkillScore(a));
  }, [effectiveDashboard, teamAnalytics, enrolledProgressReps, reps]);

  const selectedUserId = selectedRep ? resolveRepContext(selectedRep, reps).userId : null;
  const { sessions, deltas, trend, courseRecs } = useRepSkillDetail(selectedUserId, dateRange);
  const progressRow = reps.find((r) => r.user_id === selectedUserId) ?? null;
  const profileStatus = progressRow
    ? getRepStatus({
        sessionCount: null,
        averageScore: progressRow.avg_score ?? null,
        lastActiveAt: progressRow.last_active_at ?? null,
        enrolledAt: progressRow.enrolled_at,
        enrollmentStatus: progressRow.enrollment_status,
      }).status
    : undefined;
  const assignableReps = useMemo(() => buildAssignableReps(reps), [reps]);

  const openAssignForRep = (rep: SkillRadarRepSeries, courseIdOverride?: string) => {
    if (libraryCourseOptions.length === 0) {
      showToast('Publish a Hatch course in the Library before assigning.', 'error');
      return;
    }
    const ctx = resolveRepContext(rep, reps);
    if (!ctx.userId) {
      showToast('Could not match this rep to a profile. Enroll them on Team first.', 'error');
      return;
    }
    setAssignTarget({
      rep: { ...rep, user_id: ctx.userId, team_id: ctx.teamId ?? rep.team_id },
      initialCourseId: courseIdOverride ?? ctx.teamId ?? libraryCourseOptions[0]?.id,
    });
  };

  const handleFlagRep = async (rep: SkillRadarRepSeries) => {
    const userId = resolveRepContext(rep, reps).userId;
    if (!userId) {
      showToast('Could not match this rep to a profile. Enroll them on Team first.', 'error');
      return;
    }
    if (flaggedRepIds.has(userId)) {
      showToast('Already flagged for coaching follow up.', 'success');
      return;
    }
    const result = await flagRep(userId);
    showToast(
      result.ok ? `Flagged ${rep.name} for coaching.` : result.error || 'Could not save flag.',
      result.ok ? 'success' : 'error',
    );
  };

  return (
    <>
      <AdminBlock
        title="Rep skill profiles"
        subtitle="Strongest and weakest voice dimensions per rep. Click a row to open the skill profile panel."
      >
        {loading && rows.length === 0 ? (
          <p className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-5 py-10 text-center text-[13px] text-[color:var(--t2)]">
            Loading skill profiles…
          </p>
        ) : (
          <AdminDetailTable
            columns={['Rep', { label: 'Score', align: 'right' }, 'Strongest', 'Needs work', 'Progress']}
            scrollable
            empty="Skill profiles appear after reps complete scored practice."
            rows={rows.map((rep) => {
              const score = radarRepSkillScore(rep);
              const { strongest, weakest } = radarRepExtremes(rep);
              return {
                key: resolveRepContext(rep, reps).userId ?? rep.name,
                onClick: () => setSelectedRep(rep),
                cells: [
                  <span key="n" className="inline-flex items-center gap-2.5">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-md border border-[color:var(--line2)] bg-[color:var(--s2)]/60 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t2)]">
                      {rep.initials}
                    </span>
                    {rep.name}
                  </span>,
                  <span
                    key="s"
                    className={cn(
                      'inline-flex h-6 min-w-[2rem] items-center justify-center rounded-md px-2 text-[12px] font-semibold tabular-nums',
                      scoreBadgeClass(score),
                    )}
                  >
                    {score}
                  </span>,
                  strongest ? (
                    <span key="hi" className="inline-flex items-center gap-1">
                      <TrendingUp className="size-3 shrink-0 text-[color:var(--g)]" />
                      <span className="max-w-[9rem] truncate">{strongest.d}</span>
                      <span className="text-[color:var(--t2)]">({strongest.v})</span>
                    </span>
                  ) : (
                    ADMIN_EMPTY
                  ),
                  weakest ? (
                    <span key="lo" className="inline-flex items-center gap-1">
                      <TrendingDown className="size-3 shrink-0 text-[color:var(--r)]" />
                      <span className="max-w-[9rem] truncate">{weakest.d}</span>
                      <span className="text-[color:var(--t2)]">({weakest.v})</span>
                    </span>
                  ) : (
                    ADMIN_EMPTY
                  ),
                  <div key="p" className="flex w-28 items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[color:var(--s3)]">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${score}%`, background: scoreColor(score) }}
                      />
                    </div>
                  </div>,
                ],
              };
            })}
          />
        )}
      </AdminBlock>

      <RepProfileDrawer
        rep={selectedRep}
        sessions={sessions}
        deltas={deltas}
        trend={trend}
        courseRecs={courseRecs}
        status={profileStatus}
        managerAction={profileStatus ? managerActionForStatus(profileStatus) : undefined}
        trainingProgress={
          progressRow
            ? {
                percent: Math.round(progressRow.progress_percent ?? 0),
                label: `${Math.round(progressRow.progress_percent ?? 0)}%`,
                completedModules: progressRow.completed_modules,
                totalModules: progressRow.total_modules,
                enrollmentStatus: progressRow.enrollment_status,
                graduatedAt: progressRow.graduated_at,
              }
            : null
        }
        onClose={() => setSelectedRep(null)}
        onAssignCourse={(rep, courseId) => openAssignForRep(rep, courseId)}
        onFlagRep={(rep) => void handleFlagRep(rep)}
        isFlagged={Boolean(selectedUserId && flaggedRepIds.has(selectedUserId))}
      />

      {assignTarget && libraryCourseOptions.length > 0 ? (
        <HatchCourseEnrollModal
          courseId={assignTarget.initialCourseId ?? libraryCourseOptions[0]!.id}
          courseTitle={
            libraryCourseOptions.find(
              (c) => c.id === (assignTarget.initialCourseId ?? libraryCourseOptions[0]!.id),
            )?.title ?? 'Training program'
          }
          courseOptions={libraryCourseOptions}
          initialCourseId={assignTarget.initialCourseId}
          initialProfileIds={assignTarget.rep.user_id ? [assignTarget.rep.user_id] : []}
          assignableReps={assignableReps}
          onClose={() => setAssignTarget(null)}
          onEnrolled={() => {
            showToast(`Assignment updated for ${assignTarget.rep.name}.`, 'success');
            setAssignTarget(null);
            void refetchWorkspaceData();
          }}
        />
      ) : null}

      <Toast toast={toast} />
    </>
  );
}
