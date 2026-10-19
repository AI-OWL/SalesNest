'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { ProgressBar, ToneChip } from '@/components/analytics/analyticsUi';
import { ADMIN_EMPTY, ADMIN_MICRO_LABEL } from '@/components/analytics/adminPage/adminAnalyticsShared';
import { OwnerSideDrawer } from '@/features/owner-portfolio/overview/OwnerSideDrawer';
import { fetchModuleAnalytics, type ModuleAnalyticsPayload } from '@/features/hatch-admin/api';
import type { LessonCardData } from '@/lib/analytics/coursesAnalyticsDerived';
const HEALTH_LABEL: Record<ModuleAnalyticsPayload['health_status'], string> = {
  on_track: 'On track',
  at_risk: 'At risk',
  behind: 'Behind',
};

const HEALTH_TONE: Record<ModuleAnalyticsPayload['health_status'], 'green' | 'amber' | 'red'> = {
  on_track: 'green',
  at_risk: 'amber',
  behind: 'red',
};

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
  const health = detail?.health_status ?? lesson?.health;
  const healthTone = health ? HEALTH_TONE[health] : 'neutral';
  const healthLabel = health ? HEALTH_LABEL[health] : null;

  const subtitle = detail
    ? `${detail.course_title} · Lesson ${detail.order_index + 1}`
    : lesson
      ? 'Loading lesson details…'
      : undefined;

  return (
    <OwnerSideDrawer
      open={open}
      onClose={onClose}
      title={lesson?.title ?? 'Lesson'}
      subtitle={subtitle}
      widthClassName="max-w-md sm:max-w-lg"
    >
      {loading ? (
        <div className="flex flex-col items-center justify-center gap-3 py-16 text-sn-sm text-[color:var(--t2)]">
          <Loader2 className="size-5 animate-spin text-[color:var(--blue)]" aria-hidden />
          Loading lesson data…
        </div>
      ) : error ? (
        <div className="rounded-[12px] border border-[color:var(--r)]/30 bg-[color:var(--r)]/8 px-4 py-8 text-center">
          <p className="text-sn-sm text-[color:var(--r)]">{error}</p>
        </div>
      ) : detail ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            {healthLabel ? (
              <ToneChip tone={healthTone}>{healthLabel}</ToneChip>
            ) : null}
            <span className="text-sn-xs capitalize text-[color:var(--t2)]">
              {detail.format.replace(/_/g, ' ')}
            </span>
            <span className="text-sn-xs text-[color:var(--t3)]">· Last {detail.range_days} days</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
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
                className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)]/35 px-3 py-3"
              >
                <p className={ADMIN_MICRO_LABEL}>{s.label}</p>
                <p className="mt-1.5 text-sn-lg font-semibold tabular-nums tracking-[-0.02em] text-[color:var(--t1)]">
                  {s.value}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)]/40 p-4">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="text-sn-sm font-semibold text-[color:var(--t1)]">Completion</span>
              <span className="text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">
                {detail.completion_pct}%
              </span>
            </div>
            <ProgressBar value={detail.completion_pct} tone="info" size="sm" />
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sn-xs text-[color:var(--t2)]">
              <span>
                <span className="font-medium text-[color:var(--t1)]">{detail.in_progress_count}</span> in progress
              </span>
              <span>
                <span className="font-medium text-[color:var(--t1)]">{detail.not_started_count}</span> not started
              </span>
            </div>
          </div>

          {detail.coaching_focus.length > 0 ? (
            <section>
              <h3 className="text-sn-sm font-semibold tracking-[-0.01em] text-[color:var(--t1)]">Coaching focus</h3>
              <ul className="mt-3 space-y-2">
                {detail.coaching_focus.map((item) => (
                  <li
                    key={item.text}
                    className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/25 px-3 py-2.5 text-sn-sm leading-relaxed text-[color:var(--t1)]"
                  >
                    {item.text}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {detail.activity.length > 0 ? (
            <section>
              <h3 className="text-sn-sm font-semibold tracking-[-0.01em] text-[color:var(--t1)]">Recent activity</h3>
              <ul className="mt-3 max-h-56 space-y-2 overflow-y-auto overscroll-contain">
                {detail.activity.slice(0, 12).map((row) => (
                  <li
                    key={row.id}
                    className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5"
                  >
                    <p className="text-sn-sm text-[color:var(--t1)]">{row.body}</p>
                    <p className="mt-1 text-sn-xs text-[color:var(--t2)]">{row.category}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}
    </OwnerSideDrawer>
  );
}
