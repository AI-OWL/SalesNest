'use client';

import { useMemo } from 'react';
import { Bar, Cell, LabelList } from 'recharts';
import { EmptyPanel } from '@/components/analytics/analyticsUi';
import {
  ADMIN_BAR_TRACK,
  AdminChartCard,
  AdminHBarChart,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import {
  scoreFill,
  truncateLabel,
  type VoiceSkillRow,
  type VoiceThemeRow,
} from '@/lib/analytics/voiceAnalyticsDerived';

const VALUE_LABEL = {
  fill: 'var(--t2)',
  fontSize: 11,
  fontWeight: 600,
} as const;

const AXIS_LABEL_WIDTH = 148;

type Props = {
  skills: VoiceSkillRow[];
  themes: VoiceThemeRow[];
};

export function VoiceCoachingFocusCharts({ skills, themes }: Props) {
  const skillChart = useMemo(
    () =>
      skills.slice(0, 8).map((s) => ({
        name: truncateLabel(s.label, 24),
        full: s.label,
        score: s.avgScore,
        health: s.health,
      })),
    [skills],
  );

  const themeChart = useMemo(
    () =>
      themes.slice(0, 8).map((t) => ({
        name: truncateLabel(t.label, 28),
        full: t.label,
        count: t.count,
      })),
    [themes],
  );

  if (skills.length === 0 && themes.length === 0) {
    return (
      <EmptyPanel
        title="No coaching signals yet"
        hint="Skill scores and report-card themes appear after sessions are graded."
      />
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 xl:items-start">
      {skillChart.length > 0 ? (
        <AdminChartCard
          title="Skill gaps"
          subtitle="Tonality, pacing, objections, and radar dimensions — lowest first."
          legend={[
            { label: 'Strong 80+', color: 'var(--g)' },
            { label: 'Solid 60–79', color: 'var(--a)' },
            { label: 'Weak below 60', color: 'var(--r)' },
          ]}
          height="md"
        >
          <AdminHBarChart
            data={skillChart}
            yWidth={AXIS_LABEL_WIDTH}
            xDomain={[0, 100]}
            tooltipValueLabel="Avg score"
            tooltipTitleKey="full"
          >
            <Bar dataKey="score" maxBarSize={14} radius={[0, 8, 8, 0]} background={ADMIN_BAR_TRACK}>
              {skillChart.map((s) => (
                <Cell key={s.full} fill={scoreFill(s.score)} />
              ))}
              <LabelList
                dataKey="score"
                position="right"
                offset={8}
                style={VALUE_LABEL}
              />
            </Bar>
          </AdminHBarChart>
        </AdminChartCard>
      ) : null}

      {themeChart.length > 0 ? (
        <AdminChartCard
          title="Coaching themes"
          subtitle="Focus areas mentioned most on report cards."
          height="md"
        >
          <AdminHBarChart
            data={themeChart}
            yWidth={AXIS_LABEL_WIDTH}
            xAllowDecimals={false}
            tooltipValueLabel="Mentions"
            tooltipTitleKey="full"
          >
            <Bar
              dataKey="count"
              fill="var(--a)"
              maxBarSize={14}
              radius={[0, 8, 8, 0]}
              background={ADMIN_BAR_TRACK}
            >
              <LabelList dataKey="count" position="right" offset={8} style={VALUE_LABEL} />
            </Bar>
          </AdminHBarChart>
        </AdminChartCard>
      ) : null}
    </div>
  );
}
