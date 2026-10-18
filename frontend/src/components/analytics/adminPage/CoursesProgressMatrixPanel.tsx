'use client';

import { useMemo } from 'react';
import { EmptyPanel } from '@/components/analytics/analyticsUi';
import { AdminBlock } from '@/components/analytics/adminPage/adminAnalyticsShared';
import type { HatchTeamHeatmapCell } from '@/features/hatch-admin/api';
import {
  buildProgressMatrix,
  cellStatusTone,
  filterHeatmapByCourse,
} from '@/lib/analytics/coursesAnalyticsDerived';
import { cn } from '@/lib/utils';

const TONE_BG: Record<ReturnType<typeof cellStatusTone>, string> = {
  green: 'bg-[color:var(--g)]/30 ring-1 ring-inset ring-[color:var(--g)]/35',
  blue: 'bg-[color:var(--blue)]/25 ring-1 ring-inset ring-[color:var(--blue)]/30',
  amber: 'bg-[color:var(--a)]/30 ring-1 ring-inset ring-[color:var(--a)]/35',
  red: 'bg-[color:var(--r)]/25 ring-1 ring-inset ring-[color:var(--r)]/35',
  neutral: 'bg-[color:var(--s2)] ring-1 ring-inset ring-[color:var(--line2)]',
};

const MAX_REPS = 14;
const MAX_MODULES = 12;

export function CoursesProgressMatrixPanel({
  heatmap,
  courseId,
  courseTitle,
}: {
  heatmap: HatchTeamHeatmapCell[];
  courseId: string;
  courseTitle: string;
}) {
  const matrix = useMemo(() => {
    const scoped = filterHeatmapByCourse(heatmap, courseId);
    return buildProgressMatrix(scoped);
  }, [heatmap, courseId]);

  const modules = matrix.modules.slice(0, MAX_MODULES);
  const reps = matrix.reps.slice(0, MAX_REPS);
  const cellMap = useMemo(() => {
    const m = new Map<string, (typeof matrix.cells)[number]>();
    for (const c of matrix.cells) m.set(`${c.moduleId}:${c.userId}`, c);
    return m;
  }, [matrix]);

  const truncated =
    matrix.modules.length > MAX_MODULES || matrix.reps.length > MAX_REPS;

  return (
    <AdminBlock
      title="Rep × lesson matrix"
      subtitle={
        truncated
          ? `${courseTitle} · showing first ${MAX_MODULES} lessons × ${MAX_REPS} reps (sorted A–Z).`
          : `${courseTitle} · pass / in-progress / fail at a glance.`
      }
    >
      {modules.length === 0 || reps.length === 0 ? (
        <EmptyPanel
          title="No progress matrix yet"
          hint="Enroll reps and start lessons — cells fill as status and scores arrive."
          minHeight={0}
        />
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-sn-xs">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-[color:var(--s1)] px-2 py-2 text-left font-medium text-[color:var(--t2)]">
                    Lesson
                  </th>
                  {reps.map((r) => (
                    <th
                      key={r.userId}
                      className="min-w-[4.75rem] max-w-[7rem] px-1.5 py-2 align-bottom text-center font-medium text-[color:var(--t2)]"
                    >
                      <span
                        className="mx-auto block text-[10px] font-medium leading-[1.2] [overflow-wrap:anywhere] [hyphens:auto]"
                        title={r.name}
                      >
                        {r.name}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {modules.map((mod) => (
                  <tr key={mod.id} className="border-t border-[color:var(--line2)]">
                    <td
                      className="sticky left-0 z-10 min-w-[8rem] max-w-[11rem] bg-[color:var(--s1)] px-2 py-1.5 align-top font-medium text-[color:var(--t1)]"
                      title={mod.title}
                    >
                      <span className="line-clamp-3 text-sn-xs leading-snug [overflow-wrap:anywhere]">
                        {mod.title}
                      </span>
                    </td>
                    {reps.map((r) => {
                      const cell = cellMap.get(`${mod.id}:${r.userId}`);
                      const tone = cellStatusTone(cell?.status ?? 'not_started', cell?.score ?? null);
                      const tip = cell
                        ? [
                            r.name,
                            cell.status.replace(/_/g, ' '),
                            cell.score != null ? `score ${Math.round(cell.score)}` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')
                        : `${r.name} · not started`;
                      return (
                        <td key={r.userId} className="px-1 py-1">
                          <div
                            className={cn('mx-auto h-7 w-full max-w-[44px] rounded-md', TONE_BG[tone])}
                            title={tip}
                            aria-label={tip}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap gap-3 text-sn-xs text-[color:var(--t2)]">
            <LegendSwatch className={TONE_BG.green} label="Passed" />
            <LegendSwatch className={TONE_BG.blue} label="In progress" />
            <LegendSwatch className={TONE_BG.amber} label="Passed · low score" />
            <LegendSwatch className={TONE_BG.red} label="Failed" />
            <LegendSwatch className={TONE_BG.neutral} label="Not started" />
          </div>
        </>
      )}
    </AdminBlock>
  );
}

function LegendSwatch({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn('size-3 rounded-sm', className)} aria-hidden />
      {label}
    </span>
  );
}
