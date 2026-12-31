'use client';

import { useState } from 'react';
import { Users } from 'lucide-react';
import { FOCUS_RING } from '@/components/overview/huddleUi';
import { OVERVIEW_PILL } from '@/components/workspace/AdminOverviewKpis';
import { INK, MUTED } from '@/features/call-review/ui';
import { cn } from '@/lib/utils';
import { useTabData } from './api';
import { RepDetailDrawer } from './RepDetailDrawer';
import { formatName } from './state';
import type { RepRowOut } from './types';
import { Card, Delta, Empty, Loaded, LowSample, Missing, Progress, SELECT, SortTable, clean, score, useHub, type Column } from './ui';

export function Avatar({ rep, size = 32 }: { rep: RepRowOut; size?: number }) {
  const [broken, setBroken] = useState(false);
  const initials = formatName(rep.full_name)
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
  const style = { width: size, height: size };
  if (rep.avatar_url && !broken) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={rep.avatar_url} alt="" referrerPolicy="no-referrer" style={style} className="shrink-0 rounded-full object-cover" onError={() => setBroken(true)} />;
  }
  return (
    <span aria-hidden style={style} className={cn('flex shrink-0 items-center justify-center rounded-full text-[12px] font-medium', OVERVIEW_PILL.blue)}>
      {initials}
    </span>
  );
}

export function RepPerformanceTab() {
  const { view, update, options } = useHub();
  const query = useTabData('reps', view.filters);
  const [search, setSearch] = useState('');
  const src = view.filters.source;
  const many = (options?.rooftops.length ?? 0) > 1 && !view.filters.rooftop_id;
  const open = (r: RepRowOut) => update({ rep: r.rep_id });

  const cols: Column<RepRowOut>[] = [
    {
      key: 'name',
      label: 'Rep',
      sort: (r) => formatName(r.full_name),
      render: (r) => (
        <div className="flex items-center gap-2.5">
          <Avatar rep={r} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <button type="button" className={cn('whitespace-nowrap rounded text-left font-medium', INK, FOCUS_RING)} onClick={() => open(r)}>
                {formatName(r.full_name)}
              </button>
              <LowSample of={r} noun="session" />
            </div>
            <p className={cn('whitespace-nowrap text-[12px]', MUTED)}>{many ? `${clean(r.role)} · ${r.rooftop_name}` : clean(r.role)}</p>
          </div>
        </div>
      ),
    },
    { key: 'hatch', label: 'Hatch progress', sort: (r) => r.hatch_progress_pct, render: (r) => (r.hatch_progress_pct == null ? <Missing>Not enrolled</Missing> : <Progress value={r.hatch_progress_pct} />) },
    ...(src !== 'real_calls'
      ? [
          { key: 'sessions', label: 'Sessions', sort: (r: RepRowOut) => r.practice_sessions, render: (r: RepRowOut) => r.practice_sessions || <Missing>None</Missing> },
          { key: 'practice', label: 'Practice', sort: (r: RepRowOut) => r.avg_practice_score, render: (r: RepRowOut) => score(r.avg_practice_score) },
        ]
      : []),
    ...(src !== 'practice' ? [{ key: 'calls', label: 'Real calls', sort: (r: RepRowOut) => r.avg_call_score, render: (r: RepRowOut) => score(r.avg_call_score, 'No calls') }] : []),
    { key: 'delta', label: '30 day change', sort: (r) => r.score_delta_30d, className: 'whitespace-nowrap', render: (r) => (r.score_delta_30d == null ? <Missing>Needs more history</Missing> : <Delta value={r.score_delta_30d} unit=" pts" />) },
    { key: 'gap', label: 'Top skill gap', sort: (r) => r.top_skill_gap, className: 'whitespace-nowrap', render: (r) => (r.top_skill_gap ? clean(r.top_skill_gap) : <Missing>{r.sample_size ? 'None found' : 'No scores'}</Missing>) },
  ];

  return (
    <>
      <Loaded query={query}>
        {(d) => {
          const q = search.trim().toLowerCase();
          const rows = q ? d.reps.filter((r) => `${formatName(r.full_name)} ${r.role} ${r.rooftop_name}`.toLowerCase().includes(q)) : d.reps;
          return (
            <Card
              title="Rep performance"
              info="Select a rep to see their trend, skills, delivery, and coaching history. The 30 day change compares the last 30 days with the 30 before."
              actions={
                d.reps.length > 5 ? (
                  <input type="search" aria-label="Search reps" placeholder="Search reps" value={search} onChange={(e) => setSearch(e.target.value)} className={cn(SELECT, 'w-48')} />
                ) : null
              }
            >
              {!d.reps.length ? (
                <Empty icon={Users} title="No reps here yet" text="Reps appear once they accept an invitation." action="team" />
              ) : rows.length ? (
                <SortTable rows={rows} columns={cols} rowKey={(r) => r.rep_id} initial={{ key: src === 'real_calls' ? 'calls' : 'sessions', desc: true }} onRow={open} />
              ) : (
                <p className={cn('px-5 pb-6', MUTED)}>
                  No reps match “{search}”.{' '}
                  <button type="button" className="text-[color:var(--blue)]" onClick={() => setSearch('')}>
                    Clear search
                  </button>
                </p>
              )}
            </Card>
          );
        }}
      </Loaded>
      <RepDetailDrawer id={view.rep} onClose={() => update({ rep: null })} />
    </>
  );
}
