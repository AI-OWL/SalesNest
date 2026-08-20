'use client';

import { Activity, CheckCircle2, HeartPulse, ListTree } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CHART_AXIS,
  CHART_CURSOR,
  CHART_GRID,
  ChartTooltip,
  EmptyPanel,
} from '@/components/analytics/analyticsUi';
import {
  AdminBlock,
  AdminChartCard,
  AdminDetailTable,
  AdminMetricRow,
  AdminPill,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import type { OrgTrainingReadiness } from '@/lib/api/orgReadiness';
import type { ProfileStrengthGapsWire } from '@/types/companyDna';

const GAP_THRESHOLD = 80;

const AREA_LABEL: Record<string, string> = {
  product: 'Product',
  objections: 'Objections',
  icp: 'ICP',
  competitors: 'Competitors',
  pricing: 'Pricing',
};

type Props = {
  gaps: ProfileStrengthGapsWire | null;
  readiness: OrgTrainingReadiness | null;
  ragJobsThisMonth: number;
};

export function OnboardingDnaAnalyticsSection({ gaps, readiness, ragJobsThisMonth }: Props) {
  const scores = gaps?.health_scores;
  const bars = (['product', 'objections', 'icp', 'competitors', 'pricing'] as const).map((key) => {
    const value = scores ? Number(scores[key] ?? 0) : 0;
    return {
      name: AREA_LABEL[key],
      score: value,
      below: value < GAP_THRESHOLD,
    };
  });
  const gapCount = gaps?.gaps?.length ?? bars.filter((b) => b.below).length;
  const overall = gaps?.overall ?? readiness?.dna_pct ?? 0;
  const readyLabel = readiness?.ready ? 'Ready' : 'Not ready';

  return (
    <div className="space-y-6">
      <AdminMetricRow
        metrics={[
          {
            title: 'Overall DNA health',
            value: `${Math.round(overall)}%`,
            caption: 'Current snapshot',
            icon: HeartPulse,
          },
          {
            title: 'Gap areas',
            value: String(gapCount),
            caption: `Below ~${GAP_THRESHOLD}% threshold`,
            icon: ListTree,
          },
          {
            title: 'Org readiness',
            value: readyLabel,
            caption: readiness
              ? `DNA ≥ ${readiness.thresholds.dna_pct_min}% and a published course`
              : 'Needs DNA and a published course',
            icon: CheckCircle2,
          },
          {
            title: 'RAG jobs this month',
            value: String(ragJobsThisMonth),
            caption: 'Claimed jobs for this org',
            icon: Activity,
          },
        ]}
      />

      <AdminChartCard
        title="DNA health by area"
        subtitle={`Anything under ${GAP_THRESHOLD}% is a gap`}
        legend={[
          { label: `On track (≥${GAP_THRESHOLD}%)`, color: 'var(--g)' },
          { label: 'Gap', color: 'var(--a)' },
        ]}
      >
        {bars.every((b) => b.score === 0) && !gaps ? (
          <EmptyPanel title="No DNA scores" hint="Complete Company DNA to see area health." minHeight={0} />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={bars} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid {...CHART_GRID} vertical={false} />
              <XAxis dataKey="name" {...CHART_AXIS} />
              <YAxis domain={[0, 100]} {...CHART_AXIS} />
              <Tooltip content={<ChartTooltip valueLabel="Score" suffix="%" />} cursor={CHART_CURSOR} />
              <Bar dataKey="score" radius={[6, 6, 0, 0]}>
                {bars.map((b) => (
                  <Cell key={b.name} fill={b.below ? 'var(--a)' : 'var(--g)'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </AdminChartCard>

      <AdminBlock
        title="Gap areas"
        subtitle="Snapshot only — DNA health is not stored as a time series yet."
      >
        <AdminDetailTable
          columns={['Area', 'Score', 'Missing']}
          empty="No gap items returned."
          rows={(gaps?.gaps ?? []).map((g) => ({
            key: g.dimension,
            cells: [
              g.label,
              <AdminPill key="sc" tone={g.score < GAP_THRESHOLD ? 'amber' : 'green'}>
                {g.score}%
              </AdminPill>,
              g.missing?.length ? g.missing.join(', ') : '—',
            ],
          }))}
        />
      </AdminBlock>
    </div>
  );
}
