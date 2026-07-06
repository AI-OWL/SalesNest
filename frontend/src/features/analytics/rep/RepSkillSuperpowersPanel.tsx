'use client';

/** Skill snapshot panel — KPI row + skill breakdown / focus cards. */
import { useEffect, useMemo, useState } from 'react';
import { Award, Loader2, Phone, Target, TrendingUp } from 'lucide-react';
import {
  capSkillScore,
  type SkillRadarData,
} from '@/components/analytics/SkillRadar';
import {
  plainSkillLabel,
  RADAR_SKILL_KEYS,
  type RadarSkillKey,
} from './repAnalyticsCopy';
import { repAnalyticsUi } from './repAnalyticsUi';
import { RepKpiCard } from './RepKpiCard';
import {
  RepSkillBreakdownCard,
  RepSkillFocusCard,
  type SkillRow,
} from './RepSkillBreakdownCards';

function buildRows(data: SkillRadarData): SkillRow[] {
  const current = data.current!;
  const previous = data.previous;
  return RADAR_SKILL_KEYS.map((key) => {
    const score = capSkillScore(Number((current as unknown as Record<string, number>)[key] ?? 0));
    const prev = previous
      ? capSkillScore(Number((previous as unknown as Record<string, number>)[key] ?? 0))
      : null;
    return { key, score, delta: prev != null ? Math.round(score - prev) : null };
  });
}

export function RepSkillSuperpowersPanel({
  data,
  loading,
}: {
  data: SkillRadarData | null | undefined;
  loading: boolean;
}) {
  const [mounted, setMounted] = useState(false);
  const [selectedKey, setSelectedKey] = useState<RadarSkillKey>('empathy');

  useEffect(() => {
    setMounted(true);
  }, []);

  const rows = useMemo(() => (data?.current ? buildRows(data) : []), [data]);

  const weakest = useMemo(() => {
    if (!rows.length) return null;
    return [...rows].sort((a, b) => a.score - b.score)[0];
  }, [rows]);

  const strongest = useMemo(() => {
    if (!rows.length) return null;
    return [...rows].sort((a, b) => b.score - a.score)[0];
  }, [rows]);

  const weakestKey = weakest?.key ?? null;
  useEffect(() => {
    if (weakestKey) setSelectedKey(weakestKey);
  }, [weakestKey]);

  const selectedRow = rows.find((r) => r.key === selectedKey) ?? rows[0] ?? null;
  const sortedRows = useMemo(() => [...rows].sort((a, b) => a.score - b.score), [rows]);

  const rank = selectedRow
    ? sortedRows.findIndex((r) => r.key === selectedRow.key) + 1
    : 0;

  const movers = useMemo(
    () =>
      rows
        .filter((r) => r.delta != null && r.delta !== 0)
        .sort((a, b) => Math.abs(b.delta!) - Math.abs(a.delta!))
        .map((r) => ({ key: r.key, delta: r.delta! })),
    [rows],
  );

  const avgScore = rows.length
    ? Math.round(rows.reduce((a, r) => a + r.score, 0) / rows.length)
    : null;

  if (loading || !mounted) {
    return (
      <div className="flex min-h-[280px] items-center justify-center">
        <Loader2 className="size-6 animate-spin text-[color:var(--t2)]" aria-label="Loading skills" />
      </div>
    );
  }

  if (!data?.current || rows.length === 0) {
    return (
      <p className="py-10 text-center text-[13px] leading-relaxed text-[color:var(--t2)]">
        Complete a scored practice call and we will map your strengths across eight core sales skills.
      </p>
    );
  }

  const calls = data.current.calls_analyzed ?? 0;

  return (
    <div className={repAnalyticsUi.sectionGap}>
      <dl className={repAnalyticsUi.kpiGrid}>
        <RepKpiCard
          label="Overall average"
          value={String(avgScore ?? '—')}
          change={`${calls} call${calls === 1 ? '' : 's'} scored`}
          icon={Award}
          iconShell="bg-violet-500/10 text-violet-200 ring-1 ring-inset ring-violet-500/25"
        />
        <RepKpiCard
          label="Focus today"
          value={weakest ? String(weakest.score) : '—'}
          change={weakest ? plainSkillLabel(weakest.key) : 'No data yet'}
          changeClassName="text-amber-300/90"
          icon={Target}
          iconShell="bg-amber-500/10 text-amber-200 ring-1 ring-inset ring-amber-500/20"
        />
        <RepKpiCard
          label="Strongest skill"
          value={strongest ? String(strongest.score) : '—'}
          change={strongest ? plainSkillLabel(strongest.key) : 'No data yet'}
          changeClassName="text-emerald-400"
          icon={TrendingUp}
          iconShell="bg-emerald-500/10 text-emerald-300 ring-1 ring-inset ring-emerald-500/25"
        />
        <RepKpiCard
          label="Calls scored"
          value={String(calls)}
          change={calls === 1 ? '1 session' : `${calls} sessions`}
          icon={Phone}
          iconShell="bg-sky-500/10 text-sky-300 ring-1 ring-inset ring-sky-500/20"
        />
      </dl>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <RepSkillBreakdownCard
          rows={rows}
          calls={calls}
          selectedKey={selectedKey}
          onSelect={setSelectedKey}
        />
        <RepSkillFocusCard
          row={selectedRow}
          rank={rank}
          total={rows.length}
          movers={movers}
        />
      </div>
    </div>
  );
}
