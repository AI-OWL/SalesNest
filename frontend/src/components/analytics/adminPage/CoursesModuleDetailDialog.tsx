'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ProgressBar, ToneChip } from '@/components/analytics/analyticsUi';
import { ADMIN_EMPTY } from '@/components/analytics/adminPage/adminAnalyticsShared';
import { fetchModuleAnalytics, type ModuleAnalyticsPayload } from '@/features/hatch-admin/api';
import type { LessonCardData } from '@/lib/analytics/coursesAnalyticsDerived';

type Props = {
  lesson: LessonCardData | null;
  rangeDays: number;
  onClose: () => void;
};

export function CoursesModuleDetailDialog({ lesson, rangeDays, onClose }: Props) {
  const [detail, setDetail] = useState<ModuleAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!lesson) return;
    setLoading(true);
    setError(null);
    const res = await fetchModuleAnalytics(lesson.moduleId, rangeDays);
    if (res.error || !res.data) {
      setError(res.error ?? 'Could not load lesson analytics');
      setDetail(null);
    } else {
      setDetail(res.data);
    }
    setLoading(false);
  }, [lesson, rangeDays]);

  useEffect(() => {
    if (lesson) void load();
    else {
      setDetail(null);
      setError(null);
    }
  }, [lesson, load]);

  const open = Boolean(lesson);

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[min(88vh,820px)] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{lesson?.title ?? 'Lesson'}</DialogTitle>
          <DialogDescription>
            {detail?.course_title ?? 'Course lesson'} · detailed analytics
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-[13px] text-[color:var(--t2)]">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            Loading lesson data…
          </div>
        ) : error ? (
          <p className="py-8 text-center text-[13px] text-[color:var(--r)]">{error}</p>
        ) : detail ? (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: 'Assigned', value: String(detail.rep_count) },
                { label: 'Passed', value: String(detail.passed_count) },
                { label: 'Pass rate', value: `${detail.pass_rate}%` },
                {
                  label: 'Avg score',
                  value: detail.avg_score != null ? String(Math.round(detail.avg_score)) : ADMIN_EMPTY,
                },
              ].map((s) => (
                <div
                  key={s.label}
                  className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/40 px-3 py-2.5"
                >
                  <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
                    {s.label}
                  </p>
                  <p className="mt-1 text-[15px] font-semibold tabular-nums text-[color:var(--t1)]">{s.value}</p>
                </div>
              ))}
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-[color:var(--t1)]">Completion</span>
                <span className="text-[13px] tabular-nums text-[color:var(--t2)]">{detail.completion_pct}%</span>
              </div>
              <ProgressBar value={detail.completion_pct} tone="info" size="sm" />
            </div>

            {detail.coaching_focus.length > 0 ? (
              <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)]/30 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
                  Coaching focus
                </p>
                <ul className="mt-2 space-y-1.5">
                  {detail.coaching_focus.map((item) => (
                    <li key={item.text} className="text-[13px] text-[color:var(--t1)]">
                      {item.text}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {detail.activity.length > 0 ? (
              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
                  Recent activity
                </p>
                <ul className="max-h-48 space-y-2 overflow-y-auto">
                  {detail.activity.slice(0, 8).map((row) => (
                    <li
                      key={row.id}
                      className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2"
                    >
                      <p className="text-[12px] text-[color:var(--t1)]">{row.body}</p>
                      <p className="mt-0.5 text-[11px] text-[color:var(--t3)]">{row.category}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="flex justify-end">
              <ToneChip
                tone={
                  detail.health_status === 'on_track'
                    ? 'green'
                    : detail.health_status === 'at_risk'
                      ? 'amber'
                      : 'red'
                }
              >
                {detail.health_status.replace('_', ' ')}
              </ToneChip>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
