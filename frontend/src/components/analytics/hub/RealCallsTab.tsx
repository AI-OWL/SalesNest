'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Headphones, Loader2, MessageSquareWarning, Radio, Sparkles } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CARD_FOOT, DIVIDER, EDGE, PRIMARY_BTN, Pager, QUIET_BTN } from '@/components/overview/huddleUi';
import { OVERVIEW_PILL } from '@/components/workspace/AdminOverviewKpis';
import { FilterChip, INK, MUTED, Pill, ScorePill, SURFACE, WELL, callWhen, joined } from '@/features/call-review/ui';
import { cn } from '@/lib/utils';
import { useAssignRoleplay, useTabData } from './api';
import { filterParams, formatName } from './state';
import type { RealCallsOut } from './types';
import {
  AXIS, COLOR, CURSOR, Card, ChartBox, ChartTip, Empty, GRID, Loaded, LowSample, Missing, PALETTE, SeriesLegend, TipBox,
  clean, fmt, fmtBucket, fmtDay, fmtMoney, fmtPct, plural, sampleNote, useHub, useMotion, useSeries,
} from './ui';

function Volume({ d }: { d: RealCallsOut }) {
  const motion = useMotion();
  const vis = useSeries();
  const [mode, setMode] = useState<'total_calls' | 'flagged_calls'>('total_calls');
  const totals = new Map<string, number>();
  for (const p of d.channel_volume) totals.set(p.source_tool, (totals.get(p.source_tool) ?? 0) + p.total_calls);
  // Index keys keep channel names with dots from being read as paths.
  const tools = [...totals.entries()].sort((a, b) => b[1] - a[1]).map(([label], i) => ({ key: `c${i}`, label, color: PALETTE[i % PALETTE.length] }));
  const keyOf = new Map(tools.map((t) => [t.label, t.key]));
  const rows = new Map<string, Record<string, number | string>>();
  let flagged = 0;
  for (const p of d.channel_volume) {
    const row = rows.get(p.bucket) ?? { bucket: p.bucket, sample_size: 0 };
    row[keyOf.get(p.source_tool)!] = p[mode];
    row.sample_size = Number(row.sample_size) + p.sample_size;
    flagged += p.flagged_calls;
    rows.set(p.bucket, row);
  }
  return (
    <Card
      title="Call volume by channel"
      info="Analyzed calls from each recording tool. The same call captured by two tools is counted once."
      actions={
        <>
          <SeriesLegend series={tools} state={vis} />
          <div role="group" aria-label="Calls shown" className="flex gap-1">
            <FilterChip on={mode === 'total_calls'} onClick={() => setMode('total_calls')}>
              All calls
            </FilterChip>
            <FilterChip on={mode === 'flagged_calls'} count={flagged} onClick={() => setMode('flagged_calls')}>
              Flagged
            </FilterChip>
          </div>
        </>
      }
    >
      {mode === 'flagged_calls' && !flagged ? (
        <div className="flex flex-col items-center gap-3 px-5 pb-10 pt-5" role="status">
          <p className={cn('text-[14px] font-medium', INK)}>No calls were flagged in this range</p>
          <button type="button" className={QUIET_BTN} onClick={() => setMode('total_calls')}>
            Show all calls
          </button>
        </div>
      ) : (
        <ChartBox height={260} label="Call volume by channel">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={[...rows.values()]} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="bucket" tickFormatter={fmtDay} minTickGap={20} {...AXIS} />
              <YAxis allowDecimals={false} width={36} {...AXIS} />
              <Tooltip cursor={CURSOR} content={<ChartTip heading={(l) => fmtBucket(l, d.meta.granularity)} foot={(r) => `${plural(Number(r.sample_size), 'call')} in total`} />} />
              {tools.map((t) => (
                <Bar key={t.key} dataKey={t.key} name={t.label} stackId="v" fill={t.color} maxBarSize={36} hide={vis.off(t.key)} {...motion} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </ChartBox>
      )}
    </Card>
  );
}

const recoveryColor = (v: number) => (v < 40 ? COLOR.bad : v < 65 ? COLOR.warn : COLOR.money);

function Objections({ d }: { d: RealCallsOut }) {
  const motion = useMotion();
  const rated = d.top_objections.filter((o) => o.recovery_rate_pct != null).map((o) => ({ ...o, name: clean(o.category) }));
  return (
    <Card title="Objection recovery" info="Share of objections the rep overcame. Revenue at risk is lost deals multiplied by your average deal size.">
      {!d.top_objections.length ? (
        <Empty icon={MessageSquareWarning} title="No objections recorded" text="Objections appear here when they're raised on analyzed calls." action="range" />
      ) : (
        <>
          {rated.length ? (
            <ChartBox height={rated.length * 36 + 32} label="Recovery rate by objection">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rated} layout="vertical" margin={{ top: 0, right: 20, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="var(--line2)" horizontal={false} />
                  <XAxis type="number" domain={[0, 100]} tickFormatter={fmtPct} {...AXIS} />
                  <YAxis type="category" dataKey="name" width={104} {...AXIS} />
                  <Tooltip cursor={CURSOR} content={<ChartTip format={fmtPct} foot={(r) => sampleNote(r.sample_size, 'objection')} />} />
                  <Bar dataKey="recovery_rate_pct" name="Recovered" fill={COLOR.practice} radius={[0, 4, 4, 0]} maxBarSize={18} minPointSize={2} {...motion}>
                    {rated.map((o) => (
                      <Cell key={o.category} fill={recoveryColor(o.recovery_rate_pct ?? 0)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartBox>
          ) : null}
          <ul className={cn('border-t', EDGE, DIVIDER)}>
            {d.top_objections.map((o) => (
              <li key={o.category} className="flex flex-wrap items-center gap-2 px-4 py-2.5 sm:px-5">
                <span className={cn('min-w-0 flex-1 font-medium', INK)}>
                  {clean(o.category)} <span className={cn('ml-1 font-normal', MUTED)}>{plural(o.mention_count, 'mention')}</span>
                </span>
                {o.recovery_rate_pct == null ? <Missing>Outcome unknown</Missing> : <LowSample of={o} noun="objection" />}
                {o.lost_deal_count ? (
                  <Pill tone={OVERVIEW_PILL.red}>
                    {plural(o.lost_deal_count, 'lost deal')}
                    {o.estimated_gross_risk != null ? ` · ${fmtMoney(o.estimated_gross_risk)} at risk` : ''}
                  </Pill>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

function Whisper({ d }: { d: RealCallsOut }) {
  const motion = useMotion();
  const w = d.whisper_impact;
  const rows = w
    ? [
        { name: 'With whisper', rate: w.assisted_recovery_pct, color: COLOR.practice },
        { name: 'Without whisper', rate: w.unassisted_recovery_pct, color: COLOR.muted },
      ].filter((r) => r.rate != null)
    : [];
  return (
    <Card title="Whisper impact" info="Objection recovery when a rep used a live coaching prompt, compared with when they didn't." badge={w ? <LowSample of={w} noun="prompt" /> : null}>
      {!w ? (
        <Empty icon={Radio} title="No live coaching prompts yet" text="This comparison fills in once live call prompts are recorded." action={{ tab: 'reps', label: 'Review rep skills' }} />
      ) : (
        <>
          <p className={cn('px-5 pb-3', MUTED)}>
            {fmt(w.accepted_count)} of {plural(w.triggered_count, 'prompt')} accepted
          </p>
          {rows.length ? (
            <ChartBox height={220} label="Recovery with and without whisper">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rows}>
                  <CartesianGrid {...GRID} />
                  <XAxis dataKey="name" {...AXIS} />
                  <YAxis domain={[0, 100]} tickFormatter={fmtPct} width={44} {...AXIS} />
                  <Tooltip
                    cursor={CURSOR}
                    content={({ active, payload }) => {
                      const r = active ? (payload?.[0]?.payload as (typeof rows)[number] | undefined) : undefined;
                      return r ? <TipBox heading={r.name} rows={[{ label: 'Recovered', value: fmtPct(r.rate ?? 0), color: r.color }]} /> : null;
                    }}
                  />
                  <Bar dataKey="rate" radius={[4, 4, 0, 0]} maxBarSize={56} {...motion}>
                    {rows.map((r) => (
                      <Cell key={r.name} fill={r.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartBox>
          ) : (
            <p className={cn('px-5 pb-5', MUTED)}>No recovery outcomes recorded yet.</p>
          )}
        </>
      )}
    </Card>
  );
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function Feed({ d, onPage }: { d: RealCallsOut; onPage: (p: number) => void }) {
  const { toast, options } = useHub();
  const assign = useAssignRoleplay((m) => toast(m), (m) => toast(m, 'error'));
  const feed = d.flagged_feed;
  const staff = options && options.viewer !== 'rep';
  return (
    <Card
      title="Flagged calls"
      info="Unreviewed calls that scored below 65 or were flagged for coaching. Turning one into a roleplay assigns it to the rep and marks the call reviewed."
      badge={feed.total ? <Pill tone={OVERVIEW_PILL.red}>{feed.total} to review</Pill> : null}
    >
      {!feed.items.length ? (
        <Empty icon={CheckCircle2} title="Nothing waiting for review" text="Every flagged call in this range has been handled." action={{ tab: 'teams', label: 'See coaching audit' }} />
      ) : (
        <>
          <ul className={cn('border-t', EDGE, DIVIDER)}>
            {feed.items.map((c) => {
              const name = formatName(c.rep_name);
              const busy = assign.isPending && assign.variables?.id === c.call_evaluation_id;
              const href = c.captured ? `/home/call-insights/${c.call_evaluation_id}` : `/training/${c.call_evaluation_id}/results`;
              return (
                <li key={c.call_evaluation_id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:px-5">
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={cn('font-medium', INK)}>{name}</span>
                      {c.overall_score != null ? <ScorePill score={Math.round(c.overall_score)} /> : null}
                      <Pill tone={OVERVIEW_PILL.amber}>{clean(c.flag_reason)}</Pill>
                    </div>
                    <p className={cn('text-[12px]', MUTED)}>{joined(c.source_tool, clean(c.client_name), callWhen(c.occurred_at))}</p>
                    {c.quote ? (
                      <blockquote className={cn('mt-1 flex gap-2.5 rounded-lg px-3 py-2', WELL, INK)}>
                        {c.quote_offset_seconds != null ? <span className={cn('shrink-0 text-[12px] leading-5 tabular-nums', MUTED)}>{clock(c.quote_offset_seconds)}</span> : null}
                        <span className="line-clamp-3">“{c.quote}”</span>
                      </blockquote>
                    ) : (
                      <Missing>No quote was captured for this call</Missing>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {c.captured || !staff ? (
                      <Link href={href} className={QUIET_BTN}>
                        Open call
                      </Link>
                    ) : null}
                    {c.can_generate_roleplay ? (
                      <button type="button" className={PRIMARY_BTN} disabled={assign.isPending} onClick={() => assign.mutate({ id: c.call_evaluation_id, repName: name })}>
                        {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Sparkles className="size-3.5" aria-hidden />}
                        {busy ? 'Creating' : 'Turn into Roleplay'}
                      </button>
                    ) : c.assigned_scenario_id ? (
                      <Link href={`/training?scenario=${c.assigned_scenario_id}`} className={QUIET_BTN}>
                        View roleplay
                      </Link>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
          {feed.total > feed.page_size ? (
            <div className={cn(CARD_FOOT, '[&>nav]:w-full')}>
              <Pager page={feed.page} pageSize={feed.page_size} total={feed.total} onChange={onPage} label="Flagged call pages" />
            </div>
          ) : null}
        </>
      )}
    </Card>
  );
}

export function RealCallsTab() {
  const { view } = useHub();
  const key = filterParams(view.filters).toString();
  const [paging, setPaging] = useState({ key, page: 1 });
  const page = paging.key === key ? paging.page : 1;
  const query = useTabData('real-calls', view.filters, null, page);
  return (
    <Loaded query={query}>
      {(d) =>
        d.channel_volume.length ? (
          <>
            <Volume d={d} />
            <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
              <Objections d={d} />
              <Whisper d={d} />
            </div>
            <Feed d={d} onPage={(p) => setPaging({ key, page: p })} />
          </>
        ) : (
          <div className={cn(SURFACE, 'pt-6')}>
            {view.filters.source === 'practice' ? (
              <Empty icon={Headphones} title="Real calls are filtered out" text="This tab only covers real calls, and the source filter is set to practice." action="source" />
            ) : (
              <Empty icon={Headphones} title="No calls analyzed yet" text="Captured and uploaded customer calls show up here after they're scored." action="calls" />
            )}
          </div>
        )
      }
    </Loaded>
  );
}
