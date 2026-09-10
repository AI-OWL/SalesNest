'use client';

import { useMemo, useState } from 'react';
import { BookOpen, GraduationCap, Layers3, LibraryBig } from 'lucide-react';
import { CardHeading } from '@/components/analytics/analyticsUi';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
import {
  PeoplePagedTableShell,
  TeamTableCell,
  TeamTableDataRow,
  TeamTableHeadCell,
  usePeoplePagedRows,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import {
  PeopleEmptyState,
  PeopleFilterChip,
  PeopleSegmentedBar,
  PR,
} from '@/features/owner-portfolio/people-readiness/peopleUi';
import {
  CostBreakdownRow,
  CostStatCell,
  StatusPill,
} from '@/features/owner-portfolio/cost-analysis/costUi';
import { formatDate, type CostAnalysisModel } from '@/features/owner-portfolio/cost-analysis/model';
import { cn } from '@/lib/utils';

type StatusFilter = 'all' | 'published' | 'draft' | 'archived';

const FILTERS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'All courses' },
  { id: 'published', label: 'Published' },
  { id: 'draft', label: 'Draft' },
  { id: 'archived', label: 'Archived' },
];

export function CourseLibraryTab({ model }: { model: CostAnalysisModel }) {
  const [filter, setFilter] = useState<StatusFilter>('all');

  const rows = useMemo(
    () =>
      filter === 'all'
        ? model.courseUsage
        : model.courseUsage.filter((course) => course.status === filter),
    [model.courseUsage, filter],
  );

  const paged = usePeoplePagedRows(rows);

  const funnelMax = Math.max(
    model.funnel.enrolled,
    model.funnel.inProgress,
    model.funnel.completed,
    model.funnel.graduated,
    1,
  );

  if (model.courseUsage.length === 0) {
    return (
      <PeoplePanel>
        <PeopleEmptyState
          icon={LibraryBig}
          title={`No courses built yet at ${model.branchName}`}
          detail="Course, module, and enrollment consumption appears here once this rooftop publishes Training Hub content."
        />
      </PeoplePanel>
    );
  }

  return (
    <div className={PR.gapCards}>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <CostStatCell
          icon={BookOpen}
          label="Courses created"
          value={String(model.courses.used)}
          sub={`${model.publishedCourses} published · ${model.draftCourses} draft · ${model.archivedCourses} archived`}
          accent="var(--blue)"
        />
        <CostStatCell
          icon={Layers3}
          label="Modules created"
          value={String(model.modulesCreated)}
          sub={`${model.modulesReady} ready to assign`}
          accent="var(--g)"
        />
        <CostStatCell
          icon={GraduationCap}
          label="Enrollments"
          value={String(model.enrollments)}
          sub={`${model.activeLearners} learners active now`}
          accent="var(--a)"
        />
        <CostStatCell
          icon={LibraryBig}
          label="Courses left to build"
          value="Not capped"
          sub="No course allowance is set in the plan contract"
          accent="var(--t3)"
        />
      </div>

      <PeoplePanel>
        <CardHeading
          icon={GraduationCap}
          iconShell={WORKSPACE_KPI_ICON_SHELL.emerald}
          title="Enrollment funnel"
          subtitle="Where every enrollment at this rooftop currently sits"
        />
        <div className="mt-5 space-y-3.5">
          <CostBreakdownRow
            label="Enrolled"
            value={String(model.funnel.enrolled)}
            pct={(model.funnel.enrolled / funnelMax) * 100}
            color="var(--t3)"
          />
          <CostBreakdownRow
            label="In progress"
            value={String(model.funnel.inProgress)}
            pct={(model.funnel.inProgress / funnelMax) * 100}
            color="var(--blue)"
          />
          <CostBreakdownRow
            label="Completed"
            value={String(model.funnel.completed)}
            pct={(model.funnel.completed / funnelMax) * 100}
            color="var(--g)"
          />
          <CostBreakdownRow
            label="Graduated"
            value={String(model.funnel.graduated)}
            pct={(model.funnel.graduated / funnelMax) * 100}
            color="var(--a)"
          />
        </div>
      </PeoplePanel>

      <PeoplePagedTableShell
        icon={LibraryBig}
        iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
        title="Course-by-course consumption"
        subtitle={`${rows.length} of ${model.courseUsage.length} courses · Newest first`}
        toolbar={
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((option) => (
              <PeopleFilterChip
                key={option.id}
                active={filter === option.id}
                onClick={() => setFilter(option.id)}
                count={
                  option.id === 'all'
                    ? model.courseUsage.length
                    : model.courseUsage.filter((c) => c.status === option.id).length
                }
              >
                {option.label}
              </PeopleFilterChip>
            ))}
          </div>
        }
        columns={
          <>
            <TeamTableHeadCell>Course</TeamTableHeadCell>
            <TeamTableHeadCell className="w-[120px]">Status</TeamTableHeadCell>
            <TeamTableHeadCell className="w-[110px]">Modules</TeamTableHeadCell>
            <TeamTableHeadCell className="w-[120px]">Enrollments</TeamTableHeadCell>
            <TeamTableHeadCell className="min-w-[150px]">Completion</TeamTableHeadCell>
            <TeamTableHeadCell className="w-[120px]">Created</TeamTableHeadCell>
          </>
        }
        colSpan={6}
        empty="No courses match this filter."
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
        minWidthClass="min-w-[880px]"
      >
        {paged.slice.map((course, i) => (
          <TeamTableDataRow key={course.id} index={i}>
            <TeamTableCell compact>
              <p className="truncate font-medium text-[color:var(--t1)]">{course.title}</p>
            </TeamTableCell>
            <TeamTableCell compact>
              <StatusPill status={course.status} />
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {course.modules}
              <span className={cn('ml-1 text-[12px]', PR.faint)}>({course.readyModules} ready)</span>
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {course.enrollments}
            </TeamTableCell>
            <TeamTableCell compact>
              {course.completionPct == null ? (
                <span className={cn('text-[12.5px]', PR.faint)}>No enrollments</span>
              ) : (
                <div className="flex items-center gap-2">
                  <PeopleSegmentedBar
                    className="h-[6px] min-w-[80px]"
                    segments={[
                      { key: 'done', pct: course.completionPct, color: 'var(--g)' },
                      {
                        key: 'open',
                        pct: 100 - course.completionPct,
                        color: 'color-mix(in oklab, var(--t1) 8%, transparent)',
                      },
                    ]}
                  />
                  <span className="text-[13px] font-semibold tabular-nums text-[color:var(--t1)]">
                    {course.completionPct}%
                  </span>
                </div>
              )}
            </TeamTableCell>
            <TeamTableCell compact className={cn('text-[13px]', PR.faint)}>
              {formatDate(course.createdAt)}
            </TeamTableCell>
          </TeamTableDataRow>
        ))}
      </PeoplePagedTableShell>
    </div>
  );
}
