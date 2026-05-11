'use client';

import { useMemo } from 'react';
import { cn } from '@/lib/utils';

const DAY_MS = 86_400_000;

type TimeframeId = '7d' | '30d' | '90d';

function pad2(n: number) {
  return n < 10 ? `0${n}` : String(n);
}

function startOfLocalDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

/** Local calendar key YYYY-MM-DD (avoids UTC drift from toISOString). */
function localDateKey(d: Date) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function mondayOnOrBefore(d: Date) {
  const x = startOfLocalDay(d);
  const dow = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - dow);
  return x;
}

function sessionTimeMs(row: Record<string, unknown>): number | null {
  const s = String(row.completed_at ?? row.started_at ?? '');
  if (!s) return null;
  const t = new Date(s).getTime();
  return Number.isNaN(t) ? null : t;
}

function timeframeToMs(tf: TimeframeId): number {
  if (tf === '7d') return 7 * DAY_MS;
  if (tf === '30d') return 30 * DAY_MS;
  return 90 * DAY_MS;
}

function intensityClass(count: number) {
  if (count <= 0) return 'bg-[color:var(--s3)] ring-1 ring-inset ring-[color:var(--line2)]';
  if (count === 1) return 'bg-[color:var(--blue)]/22';
  if (count === 2) return 'bg-[color:var(--blue)]/38';
  if (count <= 4) return 'bg-[color:var(--blue)]/58';
  return 'bg-[color:var(--blue)]/85';
}

function buildWeeks(timeframe: TimeframeId, now: Date) {
  const nDays = timeframe === '7d' ? 7 : timeframe === '30d' ? 30 : 90;
  const todayStart = startOfLocalDay(now);
  const rangeFirst = new Date(todayStart);
  rangeFirst.setDate(rangeFirst.getDate() - (nDays - 1));
  const gridStart = mondayOnOrBefore(rangeFirst);
  const diffDays = Math.floor((todayStart.getTime() - gridStart.getTime()) / DAY_MS) + 1;
  const numWeeks = Math.max(1, Math.ceil(diffDays / 7));
  const weeks: Date[][] = [];
  for (let w = 0; w < numWeeks; w++) {
    const week: Date[] = [];
    for (let d = 0; d < 7; d++) {
      const day = new Date(gridStart);
      day.setDate(gridStart.getDate() + w * 7 + d);
      week.push(day);
    }
    weeks.push(week);
  }
  return { weeks, rangeFirst, todayStart };
}

export function TrainingSessionHeatmap({
  sessions,
  timeframe,
  timeframeLabel,
  className,
}: {
  sessions: Record<string, unknown>[];
  timeframe: TimeframeId;
  timeframeLabel: string;
  className?: string;
}) {
  const CELL = 11;
  const GAP = 3;
  const colStride = CELL + GAP;

  const { counts, weeks, rangeFirst, todayStart } = useMemo(() => {
    const now = new Date();
    const cutoff = now.getTime() - timeframeToMs(timeframe);
    const { weeks: wk, rangeFirst: rf, todayStart: te } = buildWeeks(timeframe, now);
    const map = new Map<string, number>();
    for (const row of sessions) {
      const t = sessionTimeMs(row);
      if (t == null || t < cutoff) continue;
      const key = localDateKey(new Date(t));
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return { counts: map, weeks: wk, rangeFirst: rf, todayStart: te };
  }, [sessions, timeframe]);

  const monthLabels = useMemo(() => {
    const labels: { key: string; label: string; weekIndex: number }[] = [];
    let last = -1;
    weeks.forEach((week, weekIndex) => {
      const first = week[0];
      if (!first) return;
      const m = first.getMonth();
      if (m !== last) {
        last = m;
        labels.push({
          key: `${weekIndex}-${m}`,
          label: first.toLocaleDateString(undefined, { month: 'short' }),
          weekIndex,
        });
      }
    });
    return labels;
  }, [weeks]);

  return (
    <div className={cn('space-y-3', className)}>
      <div className="overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:thin] [&::-webkit-scrollbar]:h-1.5">
        <div className="inline-block min-w-0">
          <div className="relative mb-1 h-4 pl-[22px]" style={{ minWidth: weeks.length * colStride - GAP }}>
            {monthLabels.map(({ key, label, weekIndex }) => (
              <span
                key={key}
                className="absolute top-0 text-[10px] font-semibold tracking-wide text-[color:var(--t2)]"
                style={{ left: 22 + weekIndex * colStride }}
              >
                {label}
              </span>
            ))}
          </div>

          <div className="flex" style={{ gap: GAP }}>
            <div className="flex w-[22px] shrink-0 flex-col justify-around py-0.5 text-[9px] font-medium leading-[13px] text-[color:var(--t2)]">
              <span className="h-[11px]" />
              <span>Mon</span>
              <span className="h-[11px]" />
              <span>Wed</span>
              <span className="h-[11px]" />
              <span>Fri</span>
              <span className="h-[11px]" />
              <span>Sun</span>
            </div>
            <div className="flex shrink-0" style={{ gap: GAP }}>
              {weeks.map((week, wi) => (
                <div key={wi} className="flex flex-col" style={{ gap: GAP }}>
                  {week.map((day, di) => {
                    const key = localDateKey(day);
                    const inWindow = day >= rangeFirst && day <= todayStart;
                    const isFuture = day > todayStart;
                    const count = inWindow ? (counts.get(key) ?? 0) : 0;
                    const title = isFuture
                      ? day.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
                      : !inWindow
                        ? `${day.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} — outside ${timeframeLabel.toLowerCase()}`
                        : `${day.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} — ${count} simulation${count !== 1 ? 's' : ''}`;

                    return (
                      <div
                        key={`${wi}-${di}`}
                        title={title}
                        className={cn(
                          'rounded-[2px] transition-transform motion-safe:hover:z-10 motion-safe:hover:scale-110',
                          isFuture
                            ? 'bg-[color:var(--s2)]/40 ring-1 ring-inset ring-[color:var(--line2)]/50'
                            : !inWindow
                              ? 'bg-[color:var(--s2)]/25 ring-1 ring-inset ring-[color:var(--line2)]/35'
                              : intensityClass(count),
                        )}
                        style={{ width: CELL, height: CELL }}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[color:color-mix(in_oklab,white_8%,transparent)] pt-3 text-[10px] text-[color:var(--t2)]">
        <span>Each square is one day · {timeframeLabel}</span>
        <div className="flex items-center gap-1.5">
          <span>Less</span>
          <div className="flex gap-0.5">
            <div
              className="rounded-[2px] bg-[color:var(--s3)] ring-1 ring-inset ring-[color:var(--line2)]"
              style={{ width: CELL - 2, height: CELL - 2 }}
            />
            <div className="rounded-[2px] bg-[color:var(--blue)]/22 ring-1 ring-inset ring-[color:var(--line2)]/60" style={{ width: CELL - 2, height: CELL - 2 }} />
            <div className="rounded-[2px] bg-[color:var(--blue)]/38 ring-1 ring-inset ring-[color:var(--line2)]/60" style={{ width: CELL - 2, height: CELL - 2 }} />
            <div className="rounded-[2px] bg-[color:var(--blue)]/58 ring-1 ring-inset ring-[color:var(--line2)]/60" style={{ width: CELL - 2, height: CELL - 2 }} />
            <div className="rounded-[2px] bg-[color:var(--blue)]/85 ring-1 ring-inset ring-[color:var(--line2)]/60" style={{ width: CELL - 2, height: CELL - 2 }} />
          </div>
          <span>More</span>
        </div>
      </div>
    </div>
  );
}
