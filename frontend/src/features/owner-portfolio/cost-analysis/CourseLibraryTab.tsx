'use client';

import { useMemo, useState } from 'react';
import { LibraryBig } from 'lucide-react';
import { ProgressBar } from '@/components/analytics/analyticsUi';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { StatusChip } from '@/features/owner-portfolio/cost-analysis/costUi';
import { formatDate, type CostAnalysisModel } from '@/features/owner-portfolio/cost-analysis/model';
import type { CostAnalysisSelection } from '@/features/owner-portfolio/cost-analysis/CostAnalysisReportDrawer';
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
  PR,
} from '@/features/owner-portfolio/people-readiness/peopleUi';
import { cn } from '@/lib/utils';

type StatusFilter = 'all' | 'published' | 'draft' | 'archived';

const FILTERS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'published', label: 'Published' },
  { id: 'draft', label: 'Draft' },
  { id: 'archived', label: 'Archived' },
];

export function CourseLibraryTab({
  model,
  onSelect,
}: {
  model: CostAnalysisModel;
  onSelect?: (s: CostAnalysisSelection) => void;
}) {
  const [filter, setFilter] = useState<StatusFilter>('all');

  const rows = useMemo(
    () =>
      filter === 'all'
        ? model.courseUsage
        : model.courseUsage.filter((course) => course.status === filter),
    [model.courseUsage, filter],
  );

  const paged = usePeoplePagedRows(rows);

  if (model.courseUsage.length === 0) {
    return (
      <PeoplePanel>
        <PeopleEmptyState
          icon={LibraryBig}
          title={`No courses yet at ${model.branchName}`}
          detail="Course usage appears here once this rooftop publishes Training Hub content."
        />
      </PeoplePanel>
    );
  }

  return (
    <div className={PR.gapCards}>
      <PeoplePagedTableShell
        icon={LibraryBig}
        iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
        title="Courses"
        subtitle={`${rows.length} of ${model.courseUsage.length} · click a row for details`}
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
            <TeamTableHeadCell className="w-[90px]">Modules</TeamTableHeadCell>
            <TeamTableHeadCell className="w-[110px]">Enrollments</TeamTableHeadCell>
            <TeamTableHeadCell className="min-w-[160px]">Completed</TeamTableHeadCell>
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
        onPageSizeChange={paged.setPageSize}
        minWidthClass="min-w-[780px]"
      >
        {paged.slice.map((course, i) => (
          <TeamTableDataRow
            key={course.id}
            index={i}
            className={onSelect ? 'cursor-pointer' : undefined}
            onClick={() => onSelect?.({ kind: 'course', row: course })}
            onKeyDown={(e) => {
              if (!onSelect) return;
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect({ kind: 'course', row: course });
              }
            }}
            tabIndex={onSelect ? 0 : undefined}
            role={onSelect ? 'button' : undefined}
            aria-label={onSelect ? `Open ${course.title}` : undefined}
          >
            <TeamTableCell compact>
              <p className="truncate font-medium text-[color:var(--t1)]">{course.title}</p>
            </TeamTableCell>
            <TeamTableCell compact>
              <StatusChip status={course.status} />
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {course.modules}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {course.enrollments}
            </TeamTableCell>
            <TeamTableCell compact>
              {course.completionPct == null ? (
                <span className={cn('text-sn-sm', PR.faint)}>0%</span>
              ) : (
                <div className="flex items-center gap-2.5">
                  <ProgressBar className="min-w-[72px]" size="xs" value={course.completionPct} tone="green" />
                  <span className="text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">
                    {course.completionPct}%
                  </span>
                </div>
              )}
            </TeamTableCell>
            <TeamTableCell compact className={cn('text-sn-sm', PR.faint)}>
              {formatDate(course.createdAt)}
            </TeamTableCell>
          </TeamTableDataRow>
        ))}
      </PeoplePagedTableShell>
    </div>
  );
}
