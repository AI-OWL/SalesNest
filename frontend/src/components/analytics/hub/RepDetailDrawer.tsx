'use client';

import { useState, type ReactNode } from 'react';
import { ArrowRight, AudioLines, LineChart as LineIcon, Repeat, Target, type LucideIcon } from 'lucide-react';
import { CartesianGrid, Line, LineChart, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CardTitle, DIALOG_TITLE, EDGE, scoreTone } from '@/components/overview/huddleUi';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { OVERVIEW_PILL } from '@/components/workspace/AdminOverviewKpis';
import { GREEN, INK, MUTED, Pill, ScorePill, WELL, callWhen, joined } from '@/features/call-review/ui';
import { cn } from '@/lib/utils';
import { useRepDetail } from './api';
import { formatName } from './state';
import type { ClosedLoopOut, RepDetailOut } from './types';
import {
  AXIS, COLOR, ChartTip, Delta, Empty, GRID, Loaded, LowSample, Missing, SeriesLegend, clean, fmt, fmtDay, fmtPct, fmtScore,
  plural, sampleNote, useHub, useMotion, useSeries, type Series,
} from './ui';

const SHORT: Record<string, string> = { payment: 'Payment', trade_in: 'Trade-in', product: 'Model', phone_control: 'Phone' };

function Section({ title, info, aside, children }: { title: string; info: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle title={title} info={info} />
        {aside}
      </div>
      {children}
    </section>
  );
}

function Blank({ icon, title, text, action }: { icon: LucideIcon; title: string; text: string; action: Parameters<typeof Empty>[0]['action'] }) {
  return (
    <div className={cn('rounded-xl pt-3 [&>div]:pb-6', WELL)}>
      <Empty icon={icon} title={title} text={text} action={action} />
    </div>
  );
}

function Curve({ d }: { d: RepDetailOut }) {
  const motion = useMotion();
  const vis = useSeries();
  const [bench, setBench] = useState(true);
  const pts = d.improvement_curve;
  const hasBench = pts.some((p) => p.store_top_20_benchmark != null);
  const series: Series[] = [
    ...(pts.some((p) => p.practice_score != null) ? [{ key: 'practice_score', label: 'Practice', color: COLOR.practice }] : []),
    ...(pts.some((p) => p.real_call_score != null) ? [{ key: 'real_call_score', label: 'Real calls', color: COLOR.calls }] : []),
  ];
  return (
    <Section
      title="30 day improvement"
      info={`Weekly averages from ${fmtDay(d.curve_start)} to ${fmtDay(d.curve_end)}. The benchmark is the 80th percentile of reps at this rooftop.`}
      aside={
        hasBench ? (
          <label className={cn('flex cursor-pointer items-center gap-2 text-[12px]', MUTED)}>
            Top 20% benchmark
            <Switch checked={bench} onCheckedChange={setBench} aria-label="Show top 20% benchmark" />
          </label>
        ) : null
      }
    >
      {!pts.length ? (
        <Blank icon={LineIcon} title="No scores in these 30 days" text={`Nothing was scored between ${fmtDay(d.curve_start)} and ${fmtDay(d.curve_end)}.`} action="practice" />
      ) : (
        <>
          <SeriesLegend series={series} state={vis} />
          <div className="h-56" role="img" aria-label="Weekly scores over 30 days">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={pts} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid {...GRID} />
                <XAxis dataKey="bucket" tickFormatter={fmtDay} padding={{ left: 12, right: 12 }} {...AXIS} />
                <YAxis domain={[0, 100]} width={32} {...AXIS} />
                <Tooltip content={<ChartTip heading={(l) => `Week ending ${fmtDay(l)}`} foot={(r) => sampleNote(r.sample_size)} />} />
                {hasBench && bench ? <Line type="monotone" dataKey="store_top_20_benchmark" name="Top 20%" stroke={COLOR.muted} strokeDasharray="5 5" strokeWidth={1.5} dot={{ r: 2 }} connectNulls {...motion} /> : null}
                {series.map((s) => (
                  <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} dot={{ r: 3.5, fill: s.color, strokeWidth: 0 }} connectNulls hide={vis.off(s.key)} {...motion} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
          {!hasBench ? <Missing>The benchmark needs scores from more reps at this rooftop.</Missing> : null}
        </>
      )}
    </Section>
  );
}

function Skills({ d }: { d: RepDetailOut }) {
  const motion = useMotion();
  const vis = useSeries();
  const scored = d.skill_radar.filter((s) => s.score != null).map((s) => ({ ...s, axis: SHORT[s.key] ?? s.label, target: d.meta.score_target }));
  const series: Series[] = [
    { key: 'score', label: 'Rep score', color: COLOR.practice },
    { key: 'target', label: `Target ${d.meta.score_target}`, color: COLOR.muted, dashed: true },
  ];
  return (
    <Section title="Skills" info="Average scores by competency. Model knowledge uses value articulation, and phone control uses listening balance.">
      {!scored.length ? (
        <Blank icon={Target} title="No skill scores yet" text="Competencies fill in after scored roleplays or analyzed calls." action="practice" />
      ) : (
        <>
          {scored.length >= 3 ? (
            <>
              <SeriesLegend series={series} state={vis} />
              <div className="h-64" role="img" aria-label="Skill radar">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={scored} outerRadius="72%">
                    <PolarGrid stroke="var(--line2)" />
                    <PolarAngleAxis dataKey="axis" tick={{ fill: 'var(--t2)', fontSize: 11 }} />
                    <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                    <Tooltip content={<ChartTip heading={(_, r) => clean(String(r.label))} foot={(r) => sampleNote(r.sample_size)} />} />
                    <Radar dataKey="target" name="Target" stroke={COLOR.muted} strokeDasharray="5 5" fill="none" hide={vis.off('target')} {...motion} />
                    <Radar dataKey="score" name="Rep score" stroke={COLOR.practice} strokeWidth={2} fill={COLOR.practice} fillOpacity={0.2} hide={vis.off('score')} {...motion} />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </>
          ) : null}
          <ul className="flex flex-col gap-2.5">
            {d.skill_radar.map((s) => (
              <li key={s.key} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1">
                <span className="flex items-center gap-2">
                  {clean(s.label)} <LowSample of={s} noun="session" />
                </span>
                {s.score == null ? (
                  <Missing>Not measured yet</Missing>
                ) : (
                  <>
                    <span className="font-medium tabular-nums">{fmtScore(s.score)}</span>
                    <span className={cn('col-span-2 h-1.5 overflow-hidden rounded-full', WELL)}>
                      <span className={cn('block h-full rounded-full', scoreTone(s.score, d.meta.score_target).bar)} style={{ width: `${s.score}%` }} />
                    </span>
                  </>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </Section>
  );
}

function Delivery({ d }: { d: RepDetailOut }) {
  const m = d.delivery_metrics;
  const items: [string, number | null, (v: number) => string][] = [
    ['Talk share', m.talk_to_listen_ratio, fmtPct],
    ['Speaking pace', m.speaking_pace_wpm, (v) => `${fmtScore(v)} wpm`],
    ['Filler words', m.filler_words_per_min, (v) => `${fmt(v)} / min`],
    ['Tone', m.tone_score, (v) => `${fmtScore(v)}/100`],
  ];
  return (
    <Section title="Delivery" info="Averages from recorded sessions. Talk share is the portion of words the rep spoke. Pace needs timed transcripts." aside={<LowSample of={m} noun="session" />}>
      {!m.sample_size ? (
        <Blank icon={AudioLines} title="No delivery data yet" text="Voice sessions with a transcript provide these measures." action="practice" />
      ) : (
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {items.map(([label, v, show]) => (
            <div key={label} className={cn('rounded-lg px-3 py-2.5', WELL)}>
              <dt className={cn('text-[12px]', MUTED)}>{label}</dt>
              <dd className="mt-0.5 text-[15px] font-medium tabular-nums">{v == null ? <Missing>Not measured</Missing> : show(v)}</dd>
            </div>
          ))}
        </dl>
      )}
    </Section>
  );
}

function Step({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col items-start gap-1">
      <span className={cn('text-[12px]', MUTED)}>{label}</span>
      {children}
    </div>
  );
}

const pill = (v: number | null, empty: string) => (v == null ? <Missing>{empty}</Missing> : <ScorePill score={Math.round(v)} />);

function Loop({ l }: { l: ClosedLoopOut }) {
  const arrow = <ArrowRight className={cn('mt-5 hidden size-3.5 shrink-0 sm:block', MUTED)} aria-hidden />;
  return (
    <li className={cn('flex flex-col gap-3 rounded-xl border p-3.5', EDGE)}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium">{clean(l.roleplay_title)}</p>
          <p className={cn('text-[12px]', MUTED)}>{joined(clean(l.flag_reason), clean(l.client_name), callWhen(l.call_at))}</p>
        </div>
        <Pill tone={l.status === 'completed' ? GREEN : l.status === 'overdue' ? OVERVIEW_PILL.red : OVERVIEW_PILL.blue}>
          {l.status === 'completed' ? 'Completed' : l.status === 'overdue' ? 'Overdue' : 'Assigned'}
        </Pill>
      </div>
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <Step label="Flagged call">{pill(l.call_score, 'No score')}</Step>
        {arrow}
        <Step label="Roleplay">{pill(l.completion_score, l.status === 'completed' ? 'No score' : 'Not done yet')}</Step>
        {arrow}
        <Step label="Next live call">{pill(l.subsequent_call_score, 'Waiting for next call')}</Step>
        {l.call_score != null && l.subsequent_call_score != null ? (
          <Step label="Change">
            <Delta value={Math.round((l.subsequent_call_score - l.call_score) * 10) / 10} unit=" pts" />
          </Step>
        ) : null}
      </div>
    </li>
  );
}

function Body({ d }: { d: RepDetailOut }) {
  const r = d.rep;
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <Step label="Practice">{pill(r.avg_practice_score, 'No scores')}</Step>
        <Step label="Real calls">{pill(r.avg_call_score, 'No calls')}</Step>
        <Step label="Hatch progress">{r.hatch_progress_pct == null ? <Missing>Not enrolled</Missing> : <span className="font-medium tabular-nums">{fmtPct(r.hatch_progress_pct)}</span>}</Step>
        {r.score_delta_30d != null ? (
          <Step label="30 day change">
            <Delta value={r.score_delta_30d} unit=" pts" />
          </Step>
        ) : null}
      </div>
      <Curve d={d} />
      <Skills d={d} />
      <Delivery d={d} />
      <Section title="Closed loop coaching" info="Flagged calls that became roleplays, how the roleplay went, and the next live call afterward.">
        {d.closed_loop_history.length ? (
          <ul className="flex flex-col gap-2.5">
            {d.closed_loop_history.map((l) => (
              <Loop key={l.roleplay_assignment_id} l={l} />
            ))}
          </ul>
        ) : (
          <Blank icon={Repeat} title="No coaching loops yet" text="Turn a flagged call into a roleplay to follow it here." action={{ tab: 'real-calls', label: 'Open real calls' }} />
        )}
      </Section>
    </div>
  );
}

export function RepDetailDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { view } = useHub();
  const query = useRepDetail(id, view.filters);
  const r = query.data?.rep;
  return (
    <Dialog open={Boolean(id)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent placement="right" className="sn-coaching">
        <div className={cn('shrink-0 border-b px-6 pb-4 pr-14 pt-6', EDGE)}>
          <DialogTitle className={DIALOG_TITLE}>{r ? formatName(r.full_name) : 'Rep details'}</DialogTitle>
          <DialogDescription className={cn('mt-1 text-[13px]', MUTED)}>
            {r ? joined(clean(r.role), r.rooftop_name, r.practice_sessions > 0 && plural(r.practice_sessions, 'practice session')) : query.isError ? 'This rep is unavailable' : 'Loading rep'}
          </DialogDescription>
        </div>
        <div className={cn('min-h-0 flex-1 overflow-y-auto px-6 py-5', INK)}>
          {id ? (
            <Loaded
              query={query}
              skeleton={
                <div className="flex flex-col gap-6" role="status" aria-label="Loading rep">
                  <Skeleton className="h-12 w-full rounded-lg" />
                  <Skeleton className="h-56 w-full rounded-xl" />
                  <Skeleton className="h-64 w-full rounded-xl" />
                  <Skeleton className="h-16 w-full rounded-lg" />
                </div>
              }
            >
              {(d) => <Body key={d.rep.rep_id} d={d} />}
            </Loaded>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
