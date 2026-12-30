'use client';

import { useState, type ComponentProps } from 'react';
import { Filter, LineChart as LineIcon, ScatterChart as ScatterIcon, X } from 'lucide-react';
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts';
import { FOCUS_RING } from '@/components/overview/huddleUi';
import { OVERVIEW_PILL } from '@/components/workspace/AdminOverviewKpis';
import { INK, MUTED, Pill, SURFACE, WELL } from '@/features/call-review/ui';
import { cn } from '@/lib/utils';
import { useTabData } from './api';
import { formatName } from './state';
import type { CohortPointOut, KpiOut, RevenueActivationOut, TimelinePointOut } from './types';
import {
  AXIS, BlockSkeleton, COLOR, CURSOR, Card, ChartBox, ChartTip, Cta, Delta, Empty, GRID, InfoTooltip, Loaded, LowSample,
  SeriesLegend, TipBox, clean, fmt, fmtBucket, fmtDay, fmtMoney, fmtPct, fmtScore, plural, sampleNote, useHub, useMotion, useSeries,
  type Series,
} from './ui';

type Action = ComponentProps<typeof Cta>['action'];

const REASONS: Record<string, [string, Action]> = {
  no_crm: ['Connect CRM to track', 'crm'],
  no_deals: ['No CRM deals in this range', 'crm'],
  no_attributed_deals: ['No deals matched to reps yet', 'crm'],
  no_influenced_deals: ['No deals from reps who met the goal', 'practice'],
  no_calls: ['No calls analyzed yet', 'calls'],
  no_practice: ['No scored practice yet', 'practice'],
  no_certifications: ['No one certified yet', 'courses'],
  needs_cohorts: ['Needs results from both cohorts', 'range'],
  needs_team: ['Available on team views', { tab: 'reps', label: 'See my progress' }],
};

function kpiText(k: KpiOut, v: number) {
  if (k.unit === 'currency') return fmtMoney(v);
  if (k.unit === 'deals') return plural(v, 'deal');
  if (k.unit === 'days') return plural(v, 'day');
  return `${fmt(v)} pts`;
}

function Kpi({ label, info, kpi, lowerIsBetter, neutral, signed }: { label: string; info: string; kpi: KpiOut; lowerIsBetter?: boolean; neutral?: boolean; signed?: boolean }) {
  const [reason, action] = REASONS[kpi.empty_reason ?? ''] ?? ['Not enough data yet', 'range'];
  const unit = kpi.unit === 'currency' ? '$' : kpi.unit === 'days' ? 'd' : kpi.unit === 'points' ? ' pts' : '';
  return (
    <div className={cn(SURFACE, 'min-h-[124px] justify-between gap-3 p-5')}>
      <div className="flex items-center gap-1.5">
        <h3 className={cn('text-[13px] font-medium', MUTED)}>{label}</h3>
        <InfoTooltip title={label} meaning={info} />
      </div>
      {kpi.value == null ? (
        <div className="flex flex-col items-start gap-1">
          <p className={cn('text-[14px] font-medium', INK)}>{reason}</p>
          <Cta action={action} compact />
        </div>
      ) : (
        <div className="flex flex-wrap items-end gap-2">
          <p className={cn('text-[26px] font-medium leading-none tracking-[-0.02em] tabular-nums', INK)}>
            {signed && kpi.value > 0 ? '+' : ''}
            {kpiText(kpi, kpi.value)}
          </p>
          <Delta value={kpi.delta} unit={unit} lowerIsBetter={lowerIsBetter} neutral={neutral} />
          <LowSample of={kpi} />
        </div>
      )}
    </div>
  );
}

function Pin({ viewBox, index, on, onPick }: { viewBox?: { x?: number; y?: number }; index: number; on: boolean; onPick: () => void }) {
  if (viewBox?.x == null) return null;
  return (
    <g transform={`translate(${viewBox.x}, ${(viewBox.y ?? 0) - 10})`} onClick={onPick} style={{ cursor: 'pointer' }}>
      <circle r={9} fill={on ? COLOR.warn : 'var(--s2)'} stroke={COLOR.warn} strokeWidth={1.5} />
      <text textAnchor="middle" dy={3.5} fontSize={10} fontWeight={600} fill={on ? 'var(--s2)' : 'var(--t1)'}>
        {index}
      </text>
    </g>
  );
}

function Timeline({ data }: { data: RevenueActivationOut }) {
  const motion = useMotion();
  const vis = useSeries();
  const [picked, setPicked] = useState<string | null>(null);
  const pts = data.timeline;
  const g = data.meta.granularity;
  const hasMoney = pts.some((p) => (p.revenue_closed ?? 0) > 0);
  const hasUnits = pts.some((p) => (p.units_closed ?? 0) > 0);
  const barKey = hasMoney ? 'revenue_closed' : 'units_closed';
  const barLabel = hasMoney ? 'Revenue closed' : data.outcome_source === 'calls' ? 'Calls won' : 'Deals closed';
  const series: Series[] = [
    ...(hasUnits ? [{ key: barKey, label: barLabel, color: COLOR.money }] : []),
    ...(pts.some((p) => p.avg_practice_score != null) ? [{ key: 'avg_practice_score', label: 'Practice score', color: COLOR.practice }] : []),
    ...(pts.some((p) => p.avg_call_score != null) ? [{ key: 'avg_call_score', label: 'Call score', color: COLOR.calls }] : []),
    { key: 'target', label: `Target ${data.meta.score_target}`, color: COLOR.muted, dashed: true },
  ];
  const has = (k: string) => series.some((s) => s.key === k);
  const events = pts.filter((p) => p.event_annotations.length);
  const open: TimelinePointOut | undefined = events.find((p) => p.bucket === picked);
  const pick = (b: string) => setPicked((cur) => (cur === b ? null : b));
  const dot = (color: string) => ({ r: 3, fill: color, strokeWidth: 0 });

  return (
    <Card
      title="Activity and outcomes"
      info="Average scores over time alongside closed business. Numbered pins mark events that may explain a change."
      actions={series.length > 1 ? <SeriesLegend series={series} state={vis} /> : null}
    >
      {series.length === 1 ? (
        <Empty icon={LineIcon} title="No scored activity in this range" text="Scores and closed deals appear here as soon as sessions are completed." action="practice" />
      ) : (
        <>
          <ChartBox height={320} label="Scores and closed business over time">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={pts} margin={{ top: 24, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="hub-practice" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={COLOR.practice} stopOpacity={0.22} />
                    <stop offset="100%" stopColor={COLOR.practice} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid {...GRID} />
                <XAxis dataKey="bucket" tickFormatter={fmtDay} minTickGap={24} {...AXIS} />
                <YAxis yAxisId="score" domain={[0, 100]} width={36} {...AXIS} />
                {hasUnits ? <YAxis yAxisId="bar" orientation="right" width={48} allowDecimals={false} tickFormatter={hasMoney ? fmtMoney : fmt} {...AXIS} /> : null}
                <Tooltip
                  cursor={CURSOR}
                  content={
                    <ChartTip
                      heading={(l) => fmtBucket(l, g)}
                      format={(v, k) => (k === 'revenue_closed' ? fmtMoney(v) : fmt(v))}
                      foot={(r) => sampleNote(r.sample_size)}
                    />
                  }
                />
                {hasUnits ? <Bar yAxisId="bar" dataKey={barKey} name={barLabel} fill={COLOR.money} fillOpacity={0.55} radius={[4, 4, 0, 0]} maxBarSize={28} hide={vis.off(barKey)} {...motion} /> : null}
                {has('avg_practice_score') ? (
                  <Area yAxisId="score" type="monotone" dataKey="avg_practice_score" name="Practice score" stroke={COLOR.practice} strokeWidth={2} fill="url(#hub-practice)" dot={dot(COLOR.practice)} connectNulls hide={vis.off('avg_practice_score')} {...motion} />
                ) : null}
                {has('avg_call_score') ? (
                  <Line yAxisId="score" type="monotone" dataKey="avg_call_score" name="Call score" stroke={COLOR.calls} strokeWidth={2} dot={dot(COLOR.calls)} connectNulls hide={vis.off('avg_call_score')} {...motion} />
                ) : null}
                {!vis.off('target') ? <ReferenceLine yAxisId="score" y={data.meta.score_target} stroke={COLOR.muted} strokeDasharray="5 5" /> : null}
                {events.map((p, i) => (
                  <ReferenceLine key={p.bucket} yAxisId="score" x={p.bucket} stroke={COLOR.warn} strokeOpacity={picked === p.bucket ? 0.9 : 0.35} strokeDasharray="2 4" label={<Pin index={i + 1} on={picked === p.bucket} onPick={() => pick(p.bucket)} />} />
                ))}
              </ComposedChart>
            </ResponsiveContainer>
          </ChartBox>
          {events.length ? (
            <div className="flex flex-col gap-2 px-4 pb-4 sm:px-5">
              <div className="flex flex-wrap gap-1.5">
                {events.map((p, i) => (
                  <button
                    key={p.bucket}
                    type="button"
                    aria-expanded={picked === p.bucket}
                    onClick={() => pick(p.bucket)}
                    className={cn('inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[12px]', FOCUS_RING, picked === p.bucket ? OVERVIEW_PILL.amber : cn(WELL, INK, 'transition-colors hover:bg-[color:color-mix(in_oklab,var(--t1)_9%,transparent)]'))}
                  >
                    <span className="font-medium tabular-nums">{i + 1}</span>
                    {clean(p.event_annotations[0].label)}
                    <span className={MUTED}>{fmtDay(p.bucket)}</span>
                  </button>
                ))}
              </div>
              {open ? (
                <div className={cn('flex items-start gap-3 rounded-lg px-3 py-2.5', WELL)} role="status">
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    {open.event_annotations.map((e, i) => (
                      <p key={i} className={MUTED}>
                        <span className={cn('font-medium', INK)}>
                          {clean(e.label)}, {fmtBucket(open.bucket, g)}.
                        </span>{' '}
                        {clean(e.description)}
                      </p>
                    ))}
                  </div>
                  <button type="button" aria-label="Close event" className={cn('rounded p-0.5', MUTED, FOCUS_RING)} onClick={() => setPicked(null)}>
                    <X className="size-4" aria-hidden />
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </Card>
  );
}

const COHORTS: Series[] = [
  { key: 'coached', label: 'Met practice goal', color: COLOR.practice },
  { key: 'low_practice', label: 'Below goal', color: COLOR.warn },
];
const STAGES = { lead: 'Lead', appointment: 'Appointment', show: 'Show', closed_won: 'Closed won' };
const CALL_STAGES = { ...STAGES, lead: 'Call', appointment: 'Advanced', closed_won: 'Won' };

function SourceBadge({ data }: { data: RevenueActivationOut }) {
  return data.outcome_source === 'calls' ? <Pill>From call outcomes</Pill> : null;
}

function Funnel({ data }: { data: RevenueActivationOut }) {
  const motion = useMotion();
  const vis = useSeries();
  const names = data.outcome_source === 'calls' ? CALL_STAGES : STAGES;
  const rows = data.conversion_funnel
    .filter((s) => s.coached_cohort != null)
    .map((s) => ({ stage: names[s.stage], coached: s.coached_cohort, low_practice: s.low_practice_cohort, sample_size: s.sample_size }));
  const missing = data.conversion_funnel.filter((s) => s.coached_cohort == null).map((s) => names[s.stage]);
  return (
    <Card
      title="Conversion funnel"
      info={`How far deals progressed for reps who completed at least ${data.meta.practice_goal} roleplays in this range, compared with everyone else.`}
      badge={<SourceBadge data={data} />}
      actions={rows.length ? <SeriesLegend series={COHORTS} state={vis} /> : null}
    >
      {!rows.length ? (
        <Empty icon={Filter} title={data.crm_connected ? 'No matched deals yet' : 'Connect CRM to track'} text="Stages fill in once deals are matched to reps or analyzed calls have an outcome." action="crm" />
      ) : (
        <>
          <ChartBox height={260} label="Conversion funnel by cohort">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid {...GRID} />
                <XAxis dataKey="stage" {...AXIS} />
                <YAxis allowDecimals={false} width={36} {...AXIS} />
                <Tooltip cursor={CURSOR} content={<ChartTip foot={(r) => sampleNote(r.sample_size, data.outcome_source === 'calls' ? 'call' : 'deal')} />} />
                {COHORTS.map((s) => (
                  <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={36} hide={vis.off(s.key)} {...motion} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </ChartBox>
          {missing.length ? <p className={cn('px-5 pb-4 text-[12px]', MUTED)}>Not tracked in this data: {missing.join(', ')}</p> : null}
        </>
      )}
    </Card>
  );
}

function ScatterTip({ active, payload, noun }: { active?: boolean; payload?: { payload: CohortPointOut }[]; noun: string }) {
  const p = active ? payload?.[0]?.payload : undefined;
  if (!p) return null;
  return (
    <TipBox
      heading={formatName(p.name)}
      rows={[
        { label: 'Practice sessions', value: p.practice_sessions },
        { label: 'Close rate', value: fmtPct(p.close_rate) },
      ]}
      foot={sampleNote(p.sample_size, noun)}
    />
  );
}

function Cohorts({ data }: { data: RevenueActivationOut }) {
  const motion = useMotion();
  const vis = useSeries();
  const { update } = useHub();
  const pts = data.cohort_scatter;
  const max = Math.max(data.meta.practice_goal, ...pts.map((p) => p.practice_sessions));
  return (
    <Card
      title="Practice and close rate"
      info="Each dot is a rep. Larger dots have more decided outcomes. The dashed line is the practice goal for this range."
      badge={<SourceBadge data={data} />}
      actions={pts.length ? <SeriesLegend series={COHORTS} state={vis} /> : null}
    >
      {!pts.length ? (
        <Empty icon={ScatterIcon} title="No outcomes to compare yet" text="Reps appear here once they have a won or lost deal, or a call with a clear outcome." action="crm" />
      ) : (
        <ChartBox height={280} label="Practice sessions against close rate per rep">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 12, right: 16, left: 0, bottom: 16 }}>
              <CartesianGrid stroke="var(--line2)" />
              <XAxis type="number" dataKey="practice_sessions" domain={[0, Math.ceil((max * 1.1) / 4) * 4]} allowDecimals={false} {...AXIS} label={{ value: 'Practice sessions', position: 'insideBottom', offset: -10, fill: 'var(--t2)', fontSize: 11 }} />
              <YAxis type="number" dataKey="close_rate" domain={[0, 100]} tickFormatter={fmtPct} width={44} {...AXIS} />
              <ZAxis type="number" dataKey="sample_size" range={[60, 260]} />
              <Tooltip cursor={{ strokeDasharray: '3 3' }} content={<ScatterTip noun={data.outcome_source === 'calls' ? 'call' : 'deal'} />} />
              <ReferenceLine x={data.meta.practice_goal} stroke={COLOR.muted} strokeDasharray="5 5" />
              {COHORTS.filter((s) => !vis.off(s.key)).map((s) => (
                <Scatter key={s.key} name={s.label} data={pts.filter((p) => p.cohort === s.key)} fill={s.color} fillOpacity={0.8} cursor="pointer" onClick={(p: CohortPointOut) => update({ tab: 'reps', rep: p.rep_id })} {...motion} />
              ))}
            </ScatterChart>
          </ResponsiveContainer>
        </ChartBox>
      )}
    </Card>
  );
}

export function RevenueActivationTab() {
  const { view } = useHub();
  const query = useTabData('revenue-activation', view.filters);
  return (
    <Loaded query={query} skeleton={<BlockSkeleton kpis={4} height={300} />}>
      {(d) => {
        const goal = `${d.meta.practice_goal} roleplays in this range`;
        return (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Kpi label="Practice to live gap" kpi={d.kpis.practice_to_live_gap} signed neutral info="Average practice score minus average real call score. A positive number means reps score higher in practice." />
              <Kpi label="Pipeline influenced" kpi={d.kpis.pipeline_influenced} info={`Open and won CRM deals owned by reps who completed at least ${goal}.`} />
              <Kpi label="Average ramp time" kpi={d.kpis.avg_ramp_days} lowerIsBetter info="Average days from starting Hatch to certification, for everyone certified by the end of this range." />
              <Kpi label="Conversion lift" kpi={d.kpis.conversion_lift} signed info={`Win rate of reps who completed at least ${goal}, minus the win rate of everyone else. Uses call outcomes when no CRM deals are matched.`} />
            </div>
            {d.crm_deals > d.crm_deals_attributed ? (
              <p className={cn('text-[12px]', MUTED)}>
                {fmtScore(d.crm_deals_attributed)} of {plural(d.crm_deals, 'CRM deal')} are matched to a rep. Cohort comparisons use matched deals only.
              </p>
            ) : null}
            <Timeline data={d} />
            <div className="grid gap-4 lg:grid-cols-2">
              <Funnel data={d} />
              <Cohorts data={d} />
            </div>
          </>
        );
      }}
    </Loaded>
  );
}
