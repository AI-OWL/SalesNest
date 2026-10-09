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
import { AnalyticsNumberBreakdown } from '@/components/analytics/AnalyticsNumberBreakdown';
import type { NumberBreakdown } from '@/components/analytics/numberBreakdown';
import { repSegmentColor } from '@/components/analytics/analyticsAccent';
import { REP_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { wording } from '@/lib/wording/wording';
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
  const [openPanel, setOpenPanel] = useState<NumberBreakdown | null>(null);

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
      <p className="py-10 text-center text-sn-sm leading-relaxed text-[color:var(--t2)]">
        Practice to see your skill snapshot.
      </p>
    );
  }

  const calls = data.current.calls_analyzed ?? 0;
  const segments = rows.map((row) => ({
    label: plainSkillLabel(row.key),
    value: row.score,
    max: 100,
    detail: `${row.score}/100`,
    color: repSegmentColor(rows.indexOf(row)),
  }));

  function openSkill(title: string, headline: string, comparison: string, bottleneck: string | null) {
    setOpenPanel({
      title,
      accent: 'violet',
      headline,
      comparison,
      outlook: [],
      outlookUnit: '',
      people: [{ id: 'self', name: 'You', detail: comparison }],
      actions: [{ label: wording.rep.actions.startPractice, href: '/training' }],
      bottleneck,
      impact: `${calls} scored call${calls === 1 ? '' : 's'} feed this snapshot`,
      segments,
    });
  }

  return (
    <div className={repAnalyticsUi.sectionGap}>
      <div className={repAnalyticsUi.kpiGrid}>
        <RepKpiCard
          label="Overall average"
          value={String(avgScore ?? 0)}
          change={`${calls} call${calls === 1 ? '' : 's'} scored`}
          icon={Award}
          iconShell={REP_KPI_ICON_SHELL.violet}
          accent="violet"
          onClick={() =>
            openSkill(
              'Overall average',
              avgScore == null ? 'No score' : `${avgScore}/100`,
              `${calls} scored call${calls === 1 ? '' : 's'}`,
              weakest ? `Lowest skill is ${plainSkillLabel(weakest.key)} at ${weakest.score}/100` : null,
            )
          }
        />
        <RepKpiCard
          label="Focus today"
          value={weakest ? String(weakest.score) : '0'}
          change={weakest ? plainSkillLabel(weakest.key) : 'No data yet'}
          changeClassName="text-amber-700 dark:text-amber-300/90"
          icon={Target}
          iconShell={REP_KPI_ICON_SHELL.amber}
          accent="amber"
          onClick={() =>
            weakest
              ? openSkill(
                  plainSkillLabel(weakest.key),
                  `${weakest.score}/100`,
                  `Lowest of ${rows.length} skills`,
                  `You are at ${weakest.score}/100 on ${plainSkillLabel(weakest.key)}`,
                )
              : undefined
          }
        />
        <RepKpiCard
          label="Strongest skill"
          value={strongest ? String(strongest.score) : '0'}
          change={strongest ? plainSkillLabel(strongest.key) : 'No data yet'}
          changeClassName="text-emerald-700 dark:text-emerald-400"
          icon={TrendingUp}
          iconShell={REP_KPI_ICON_SHELL.emerald}
          accent="emerald"
          onClick={() =>
            strongest
              ? openSkill(
                  plainSkillLabel(strongest.key),
                  `${strongest.score}/100`,
                  `Highest of ${rows.length} skills`,
                  weakest ? `The gap to close is ${plainSkillLabel(weakest.key)} at ${weakest.score}/100` : null,
                )
              : undefined
          }
        />
        <RepKpiCard
          label="Calls scored"
          value={String(calls)}
          change={calls === 1 ? '1 session' : `${calls} sessions`}
          icon={Phone}
          iconShell={REP_KPI_ICON_SHELL.orange}
          accent="amber"
          onClick={() =>
            openSkill(
              'Calls scored',
              String(calls),
              calls === 1 ? '1 scored call' : `${calls} scored calls`,
              weakest ? `Lowest skill is ${plainSkillLabel(weakest.key)} at ${weakest.score}/100` : null,
            )
          }
        />
      </div>
      <AnalyticsNumberBreakdown open={openPanel != null} onClose={() => setOpenPanel(null)} panel={openPanel} />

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
