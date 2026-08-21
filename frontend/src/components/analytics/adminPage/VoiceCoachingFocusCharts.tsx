'use client';

import { Bar, Cell, LabelList } from 'recharts';
import { EmptyPanel } from '@/components/analytics/analyticsUi';
import { VoiceRepCoachingQueuePanel } from '@/components/analytics/adminPage/VoiceRepCoachingQueuePanel';
import {
  ADMIN_BAR_TRACK,
  ADMIN_TWO_COL_GRID,
  AdminChartCard,
  AdminHBarChart,
  AdminSplitCol,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import type { VoiceLiveAnalyticsPayload } from '@/features/hatch-admin/api';
import {
  scoreFill,
  truncateLabel,
  type VoiceSkillRow,
} from '@/lib/analytics/voiceAnalyticsDerived';

const VALUE_LABEL = {
  fill: 'var(--t2)',
  fontSize: 11,
  fontWeight: 600,
} as const;

type Props = {
  skills: VoiceSkillRow[];
  perRep: VoiceLiveAnalyticsPayload['per_rep'];
  scopeLabel?: string;
  onRepClick?: (userId: string) => void;
};

export function VoiceCoachingFocusCharts({ skills, perRep, scopeLabel, onRepClick }: Props) {
  const skillChart = skills.slice(0, 10).map((s) => ({
    name: truncateLabel(s.label, 22),
    full: s.label,
    score: s.avgScore,
    health: s.health,
  }));

  const scopeSuffix =
    scopeLabel && scopeLabel !== 'All reps' ? ` · ${scopeLabel}` : ' · org average';

  if (skills.length === 0 && perRep.length === 0) {
    return (
      <EmptyPanel
        title="No coaching signals yet"
        hint="Skill scores appear after reps complete graded practice in the Training Hub."
      />
    );
  }

  return (
    <div className="space-y-4">
      <VoiceRepCoachingQueuePanel
        perRep={perRep}
        scopeLabel={scopeLabel}
        onRepClick={onRepClick}
      />

      {skillChart.length > 0 ? (
        <AdminChartCard
          title="Skill gaps"
          subtitle={`Tonality, pacing, objections, and radar dimensions${scopeSuffix}. Lowest first.`}
          legend={[
            { label: 'Strong 80+', color: 'var(--g)' },
            { label: 'Solid 60 to 79', color: 'var(--a)' },
            { label: 'Weak below 60', color: 'var(--r)' },
          ]}
          height="lg"
        >
          <AdminHBarChart
            data={skillChart}
            yWidth={168}
            xDomain={[0, 100]}
            tooltipValueLabel="Avg score"
            tooltipSuffix=""
            tooltipTitleKey="full"
          >
            <Bar dataKey="score" maxBarSize={16} radius={[0, 8, 8, 0]} background={ADMIN_BAR_TRACK}>
              {skillChart.map((s) => (
                <Cell key={s.full} fill={scoreFill(s.score)} />
              ))}
              <LabelList
                dataKey="score"
                position="right"
                offset={8}
                style={VALUE_LABEL}
                formatter={(v: number) => `${v}`}
              />
            </Bar>
          </AdminHBarChart>
        </AdminChartCard>
      ) : null}
    </div>
  );
}
