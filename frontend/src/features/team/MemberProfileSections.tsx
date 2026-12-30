'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useReducedMotion } from 'framer-motion';
import { Award, CheckCircle2, ChevronDown, ChevronRight, Circle, CircleDot, ExternalLink, Search, UsersRound } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AMBER_TEXT, BLUE_TEXT, CARD_HEAD, CardTitle, DIVIDER, EDGE, FOCUS_RING, noHyphens, Pager, QUIET_BTN, ROW_HOVER, scoreTone, TEXT_LINK, VIOLET } from '@/components/overview/huddleUi';
import { FILTER_EDGE } from '@/components/overview/OverviewFilters';
import { OVERVIEW_PILL, plural } from '@/components/workspace/AdminOverviewKpis';
import { OVERVIEW_KPI_TILE_SURFACE, OverviewKpiInfoTip } from '@/components/workspace/OverviewWeekGlanceKpi';
import type { TeamMember } from '@/features/settings/api';
import { cn } from '@/lib/utils';
import { courseProgress, dailyTrend, duration, isCall, objectionTotals, pct, shortDate, topScenarios, type MemberProfile, type ProfileAssignment, type ProfileCourse, type ProfileMetric, type ProfileSession } from './memberProfile';
import { formatRoleLabel, isRepRole } from './teamMemberUtils';
import { timeAgo } from './teamRoster';
import { FILL, MUTED, NEUTRAL, Pill, Score, SURFACE } from './TeamRosterViews';

export type ProfileTab = 'overview' | 'roleplays' | 'calls' | 'training';

const PAGE = 10;
const PAD = 'px-4 sm:px-5';
const T1 = 'text-[color:var(--t1)]';
const T2 = 'text-[color:var(--t2)]';
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const dots = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' · ');
const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
export const teamHref = (id: string) => `/team?tab=teams&team=${encodeURIComponent(id)}`;

export const chipClass = (on: boolean) =>
  cn(
    'inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[13px] font-medium transition-colors',
    FOCUS_RING,
    on ? cn(OVERVIEW_PILL.blue, 'ring-1 ring-inset ring-[color:var(--bb)]') : cn(T2, 'hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] dark:hover:bg-[color:var(--s4)]'),
  );

function Card({ title, info, action, children, className }: { title: string; info: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={cn(SURFACE, className)}>
      <div className={cn(CARD_HEAD, 'min-h-[52px]')}>
        <CardTitle title={title} info={info} />
        {action}
      </div>
      {children}
    </section>
  );
}

const Empty = ({ children }: { children: ReactNode }) => <p className={cn(PAD, 'pb-5 text-[13px]', MUTED)}>{children}</p>;

function Bar({ value, tone = 'bg-[color:var(--blue)]' }: { value: number; tone?: string }) {
  return (
    <span aria-hidden className="block h-1.5 overflow-hidden rounded-full bg-[color:var(--s4)] dark:bg-[color:var(--s1)]">
      <span className={cn('block h-full rounded-full transition-[width] duration-500', tone)} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </span>
  );
}

function Delta({ value }: { value: number | null | undefined }) {
  if (value == null) return null;
  return (
    <span title="Compared with the previous period" className={cn('shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums', value < 0 ? OVERVIEW_PILL.red : value > 0 ? OVERVIEW_PILL.blue : NEUTRAL)}>
      {value < 0 ? `▼ ${-value}` : value > 0 ? `▲ ${value}` : '0'} pts
    </span>
  );
}

function Kpi({ title, info, value, suffix, caption, delta }: { title: string; info: string; value: number; suffix?: string; caption: string; delta?: number | null }) {
  return (
    <article className={cn(OVERVIEW_KPI_TILE_SURFACE, 'flex min-w-0 flex-col gap-3 p-4')}>
      <div className="flex min-h-5 items-center justify-between gap-2">
        <h3 className={cn('flex items-center gap-1 text-[13px]', T2)}>
          {title}
          <OverviewKpiInfoTip title={title} meaning={info} />
        </h3>
        <Delta value={delta} />
      </div>
      <p className="mt-auto flex items-baseline gap-1.5 tabular-nums">
        <span className="text-[26px] font-medium leading-none tracking-[-0.02em]">{value}</span>
        {suffix ? <span className={cn('text-[13px]', MUTED)}>{suffix}</span> : null}
      </p>
      <p title={caption} className={cn('truncate text-[12px] tabular-nums', T2)}>{caption}</p>
    </article>
  );
}

export function ProfileKpis({ data, isRep, phrase }: { data: MemberProfile; isRep: boolean; phrase: string }) {
  const { summary: s } = data;
  const progress = data.courses.map(courseProgress);
  const done = progress.reduce((n, p) => n + p.done, 0);
  const total = progress.reduce((n, p) => n + p.total, 0);
  const finished = data.courses.filter((c) => c.status === 'completed').length;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Kpi title="Practice score" info={`Average score across scored roleplays ${phrase}, compared with the period before.`} value={s.practice_score ?? 0} suffix="/ 100" delta={data.practice_delta} caption={plural(s.practice_scored ?? 0, 'scored roleplay')} />
      <Kpi title="Real call score" info={`Average score across captured and uploaded calls ${phrase}, compared with the period before.`} value={s.call_score ?? 0} suffix="/ 100" delta={data.call_delta} caption={dots(plural(s.calls_scored ?? 0, 'scored call'), s.flagged_calls ? `${s.flagged_calls} flagged` : null)} />
      <Kpi title="Roleplays" info={isRep ? `Roleplays completed ${phrase}. The goal is 5 a week, scaled to the range.` : `Roleplays completed ${phrase}.`} value={s.practice_sessions} suffix={isRep ? `/ ${data.practice_goal}` : undefined} caption={`${duration(data.practice_seconds)} practiced`} />
      <Kpi title="Course progress" info="Modules passed across every course this person has, to date." value={pct(done, total)} suffix="%" caption={dots(`${done}/${total} modules`, `${finished}/${data.courses.length} courses`)} />
    </div>
  );
}

function Skills({ skills, target }: { skills: ProfileMetric[]; target: number }) {
  return (
    <ul className="space-y-3.5">
      {skills.map((m) => {
        const tone = scoreTone(m.score, target);
        return (
          <li key={m.label}>
            <div className="mb-1.5 flex items-center justify-between gap-3 text-[13px]">
              <span className={cn('truncate', T1)}>{noHyphens(m.label)}</span>
              <span className="flex items-center gap-2">
                {m.delta ? <span title="Compared with the previous period" className={cn('text-[12px] tabular-nums', m.delta < 0 ? AMBER_TEXT : BLUE_TEXT)}>{m.delta < 0 ? `▼ ${-m.delta}` : `▲ ${m.delta}`}</span> : null}
                <span className={cn('w-6 text-right font-medium tabular-nums', tone.text)}>{m.score}</span>
              </span>
            </div>
            <Bar value={m.score} tone={tone.bar} />
          </li>
        );
      })}
    </ul>
  );
}

function Notes({ title, items, dot }: { title: string; items: string[]; dot: string }) {
  if (!items.length) return null;
  return (
    <div>
      <h4 className={cn('mb-2 text-[13px] font-medium', T1)}>{title}</h4>
      <ul className="space-y-2">
        {items.map((t, i) => (
          <li key={i} className={cn('flex gap-2.5 text-[13px] leading-relaxed', T2)}>
            <span aria-hidden className={cn('mt-[7px] size-1.5 shrink-0 rounded-full', dot)} />
            <span className="min-w-0 break-words">{t}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const KIND = { roleplay: 'Roleplay', course: 'Course roleplay', uploaded: 'Uploaded call', call: 'Captured call' };

function SessionRow({ s, target, open, onToggle }: { s: ProfileSession; target: number; open?: boolean; onToggle: () => void }) {
  return (
    <button type="button" aria-expanded={open} onClick={onToggle} className={cn(ROW_HOVER, PAD, 'flex w-full items-center gap-3 py-3 text-left')}>
      <span className="min-w-0 flex-1">
        <span className={cn('block truncate text-[14px] font-medium transition-colors group-hover:text-[color:var(--blue)]', T1)}>{s.title}</span>
        <span className={cn('mt-0.5 block truncate text-[12.5px]', MUTED)}>
          {dots(shortDate(s.at), s.kind !== 'roleplay' && KIND[s.kind], s.persona, s.difficulty && cap(s.difficulty), s.duration_seconds > 0 && duration(s.duration_seconds))}
        </span>
      </span>
      {s.flag ? <span className="hidden sm:block"><Pill tone={OVERVIEW_PILL.red}>{s.flag}</Pill></span> : null}
      <Score value={s.score} count={1} noun={isCall(s) ? 'call' : 'roleplay'} target={target} className="w-8 text-right text-[15px]" />
      {open === undefined ? (
        <ChevronRight className={cn('size-4 shrink-0', MUTED)} aria-hidden />
      ) : (
        <ChevronDown className={cn('size-4 shrink-0 transition-transform', MUTED, open && 'rotate-180')} aria-hidden />
      )}
    </button>
  );
}

function SessionDetail({ s, target, back }: { s: ProfileSession; target: number; back: string }) {
  const id = encodeURIComponent(s.id);
  const empty = !s.headline && !s.summary && !s.metrics.length && !s.strengths.length && !s.improvements.length && !s.objections.length;
  return (
    <div className={cn(PAD, 'space-y-5 border-t py-4', EDGE, 'bg-[color:color-mix(in_oklab,var(--t1)_2.5%,transparent)]')}>
      {s.flag ? <div className="sm:hidden"><Pill tone={OVERVIEW_PILL.red}>{s.flag}</Pill></div> : null}
      {s.headline || s.summary ? (
        <div className="max-w-3xl space-y-1">
          {s.headline ? <p className={cn('text-[14px] font-medium', T1)}>{s.headline}</p> : null}
          {s.summary ? <p className={cn('text-[13px] leading-relaxed', T2)}>{s.summary}</p> : null}
        </div>
      ) : null}
      {empty ? <p className={cn('text-[13px]', MUTED)}>No feedback was recorded for this session.</p> : null}
      <div className="grid gap-6 lg:grid-cols-2">
        {s.metrics.length ? <Skills skills={s.metrics} target={target} /> : null}
        {s.strengths.length || s.improvements.length ? (
          <div className="space-y-4">
            <Notes title="What went well" items={s.strengths} dot="bg-[color:var(--blue)]" />
            <Notes title="What to improve" items={s.improvements} dot="bg-[color:var(--a)]" />
          </div>
        ) : null}
      </div>
      {s.objections.length ? (
        <div>
          <h4 className={cn('mb-2 text-[13px] font-medium', T1)}>Objections</h4>
          <ul className="space-y-3">
            {s.objections.map((o, i) => (
              <li key={i} className="text-[13px] leading-relaxed">
                <p className={cn('flex flex-wrap items-center gap-2', T1)}>
                  <Pill tone={o.overcome ? OVERVIEW_PILL.blue : OVERVIEW_PILL.amber}>{o.overcome ? 'Handled' : 'Missed'}</Pill>
                  {o.objection}
                </p>
                {o.response ? <p className={cn('mt-1', T2)}><span className={MUTED}>Response: </span>{o.response}</p> : null}
                {o.better && !o.overcome ? <p className={T2}><span className={MUTED}>Try: </span>{o.better}</p> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Link className={QUIET_BTN} href={s.kind === 'call' ? `/home/call-insights/${id}` : `/training/${id}/results?return_to=${encodeURIComponent(back)}`}>
          <ExternalLink className="size-3.5" aria-hidden />
          {s.kind === 'call' ? 'Open call review' : 'Open full report'}
        </Link>
        {s.kind !== 'call' ? <Link className={QUIET_BTN} href={`/training/${id}/transcript`}>Transcript</Link> : null}
      </div>
    </div>
  );
}

function Chips<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: [T, string, number][] }) {
  return (
    <div role="group" aria-label={label} className="flex min-w-0 max-w-full items-center gap-1 overflow-x-auto [scrollbar-width:none]">
      {options.map(([id, text, n]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)} className={chipClass(value === id)}>
          {text}
          <span className="font-normal tabular-nums opacity-70">{n}</span>
        </button>
      ))}
    </div>
  );
}

function SearchBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <div className="relative w-full sm:w-56">
      <Search className={cn('pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2', MUTED)} aria-hidden />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={label} aria-label={label} className={cn('h-9 w-full rounded-lg border bg-transparent pl-8 pr-3 text-[13px] transition-colors placeholder:text-[color:var(--t3)] hover:border-[color:var(--bb)]', T1, FILTER_EDGE, FOCUS_RING, 'focus-visible:ring-offset-0')} />
    </div>
  );
}

type SessionFilter = 'all' | 'low' | 'special';

export function SessionList({ sessions, calls, target, phrase, back, query, onQuery, open, onOpen, emptyAction }: {
  sessions: ProfileSession[];
  calls: boolean;
  target: number;
  phrase: string;
  back: string;
  query: string;
  onQuery: (q: string) => void;
  open: string | null;
  onOpen: (id: string | null) => void;
  emptyAction?: ReactNode;
}) {
  const [filter, setFilter] = useState<SessionFilter>('all');
  const [paging, setPaging] = useState<{ key: string; page: number } | null>(null);
  const noun = calls ? 'call' : 'roleplay';
  const tests: Record<SessionFilter, (s: ProfileSession) => boolean> = {
    all: () => true,
    low: (s) => s.score != null && s.score < target,
    special: (s) => (calls ? Boolean(s.flag) : s.kind === 'course'),
  };
  const q = query.trim().toLowerCase();
  const shown = sessions.filter((s) => tests[filter](s) && (!q || `${s.title} ${s.persona ?? ''}`.toLowerCase().includes(q)));
  const key = `${filter}|${q}`;
  // Start on the page holding a session opened from the overview.
  const initial = Math.floor(Math.max(0, shown.findIndex((s) => s.id === open)) / PAGE) + 1;
  const page = paging?.key === key ? paging.page : initial;
  const toggle = (id: string) => {
    setPaging({ key, page });
    onOpen(open === id ? null : id);
  };
  const count = (f: SessionFilter) => sessions.filter(tests[f]).length;

  if (!sessions.length) {
    return (
      <div className={cn(SURFACE, 'items-center gap-3 px-5 py-12 text-center')}>
        <p className={cn('text-[15px] font-medium', T1)}>0 {noun}s {phrase}</p>
        <p className={cn('text-[13px]', MUTED)}>{calls ? 'Captured and uploaded calls show up here once they are analyzed.' : 'Completed roleplays show up here with their scores and feedback.'}</p>
        {emptyAction}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Chips label={`Filter ${noun}s`} value={filter} onChange={setFilter} options={[['all', 'All', count('all')], ['low', `Below ${target}`, count('low')], ['special', calls ? 'Flagged' : 'From courses', count('special')]]} />
        <SearchBox value={query} onChange={onQuery} label={`Search ${noun}s`} />
      </div>
      <div className={SURFACE}>
        {shown.length ? (
          <ul className={DIVIDER}>
            {shown.slice((page - 1) * PAGE, page * PAGE).map((s) => (
              <li key={s.id}>
                <SessionRow s={s} target={target} open={open === s.id} onToggle={() => toggle(s.id)} />
                {open === s.id ? <SessionDetail s={s} target={target} back={back} /> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className={cn('px-5 py-10 text-center text-[13px]', MUTED)}>No {noun}s match these filters.</p>
        )}
      </div>
      <Pager label={`${cap(noun)} pages`} page={page} pageSize={PAGE} total={shown.length} onChange={(n) => setPaging({ key, page: n })} />
    </div>
  );
}

const STATUS: Record<ProfileCourse['status'] | ProfileAssignment['status'], [string, string]> = {
  completed: ['Completed', OVERVIEW_PILL.blue],
  in_progress: ['In progress', NEUTRAL],
  open: ['Open', NEUTRAL],
  not_started: ['Not started', NEUTRAL],
  overdue: ['Overdue', OVERVIEW_PILL.amber],
};

function CourseHead({ c }: { c: ProfileCourse }) {
  const p = courseProgress(c);
  const [label, tone] = STATUS[c.status];
  return (
    <>
      <span className="flex items-start justify-between gap-3">
        <span className="min-w-0">
          <span className={cn('block truncate text-[14px] font-medium transition-colors group-hover:text-[color:var(--blue)]', T1)}>{c.title}</span>
          <span className={cn('mt-0.5 block text-[12.5px]', MUTED)}>
            {dots(c.assigned_at ? `Assigned ${shortDate(c.assigned_at)}` : 'Started on their own', c.completed_at ? `Finished ${shortDate(c.completed_at)}` : c.due_at && `Due ${shortDate(c.due_at)}`)}
          </span>
        </span>
        <Pill tone={tone}>{label}</Pill>
      </span>
      <span className="mt-2.5 flex items-center gap-3">
        <span className="flex-1"><Bar value={p.pct} tone={c.status === 'overdue' ? 'bg-[color:var(--a)]' : undefined} /></span>
        <span className={cn('shrink-0 text-[12.5px] tabular-nums', MUTED)}>{p.done}/{p.total} modules · {p.pct}%</span>
      </span>
    </>
  );
}

function AssignmentRow({ a, target }: { a: ProfileAssignment; target: number }) {
  const [label, tone] = STATUS[a.status];
  return (
    <li className={cn(PAD, 'flex items-center gap-3 py-3')}>
      <div className="min-w-0 flex-1">
        <p className={cn('truncate text-[14px] font-medium', T1)}>{a.title}</p>
        <p className={cn('mt-0.5 text-[12.5px]', MUTED)}>{dots(cap(a.source), `Assigned ${shortDate(a.assigned_at)}`, a.due_at && `Due ${shortDate(a.due_at)}`)}</p>
      </div>
      {a.best_score != null ? <Score value={a.best_score} count={1} noun="roleplay" target={target} className="text-[14px]" /> : null}
      <Pill tone={tone}>{label}</Pill>
    </li>
  );
}

type TrainingFilter = 'all' | 'open' | 'completed' | 'overdue';

export function TrainingList({ data, onAssign }: { data: MemberProfile; onAssign?: () => void }) {
  const [filter, setFilter] = useState<TrainingFilter>('all');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(data.courses[0]?.id ?? null);
  const all = [...data.courses, ...data.assignments];
  const tests: Record<TrainingFilter, (x: { status: string }) => boolean> = {
    all: () => true,
    open: (x) => x.status !== 'completed',
    completed: (x) => x.status === 'completed',
    overdue: (x) => x.status === 'overdue',
  };
  const q = query.trim().toLowerCase();
  const keep = (x: { status: string; title: string }) => tests[filter](x) && (!q || x.title.toLowerCase().includes(q));
  const courses = data.courses.filter(keep);
  const assignments = data.assignments.filter(keep);
  const count = (f: TrainingFilter) => all.filter(tests[f]).length;

  if (!all.length) {
    return (
      <div className={cn(SURFACE, 'items-center gap-3 px-5 py-12 text-center')}>
        <p className={cn('text-[15px] font-medium', T1)}>0 courses or assignments</p>
        <p className={cn('text-[13px]', MUTED)}>Courses, assigned roleplays, and team tasks show up here.</p>
        {onAssign ? <button type="button" className={QUIET_BTN} onClick={onAssign}>Assign training</button> : null}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Chips label="Filter training" value={filter} onChange={setFilter} options={[['all', 'All', count('all')], ['open', 'Open', count('open')], ['completed', 'Completed', count('completed')], ['overdue', 'Overdue', count('overdue')]]} />
        <SearchBox value={query} onChange={setQuery} label="Search training" />
      </div>
      {!courses.length && !assignments.length ? <p className={cn(SURFACE, 'px-5 py-10 text-center text-[13px]', MUTED)}>No training matches these filters.</p> : null}
      {courses.length ? (
        <Card title="Courses" info="Every course this person was assigned or started, to date. A module counts once it is passed.">
          <ul className={cn(DIVIDER, 'border-t', EDGE)}>
            {courses.map((c) => (
              <li key={c.id}>
                <button type="button" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)} className={cn(ROW_HOVER, PAD, 'flex w-full items-center gap-3 py-3.5 text-left')}>
                  <span className="min-w-0 flex-1"><CourseHead c={c} /></span>
                  <ChevronDown className={cn('size-4 shrink-0 transition-transform', MUTED, open === c.id && 'rotate-180')} aria-hidden />
                </button>
                {open === c.id ? (
                  c.modules.length ? (
                    <ol className={cn(PAD, 'border-t py-2', EDGE, 'bg-[color:color-mix(in_oklab,var(--t1)_2.5%,transparent)]')}>
                      {c.modules.map((m, i) => {
                        const Icon = m.status === 'completed' ? CheckCircle2 : m.status === 'in_progress' ? CircleDot : Circle;
                        return (
                          <li key={i} className="flex items-center gap-2.5 py-2 text-[13px]">
                            <Icon className={cn('size-4 shrink-0', m.status === 'not_started' ? MUTED : BLUE_TEXT)} aria-hidden />
                            <span className={cn('min-w-0 flex-1', m.status === 'not_started' ? T2 : T1)}>{m.title}</span>
                            <span className={cn('shrink-0 text-right text-[12.5px] tabular-nums', MUTED)}>
                              {dots(m.status === 'completed' ? `Passed ${shortDate(m.completed_at)}` : STATUS[m.status][0], m.time_seconds > 0 && duration(m.time_seconds))}
                            </span>
                            {c.modules.some((x) => x.score != null) ? <span className={cn('w-7 shrink-0 text-right font-medium tabular-nums', m.score != null && scoreTone(m.score, data.target).text)} title={m.score != null ? 'Module score' : undefined}>{m.score}</span> : null}
                          </li>
                        );
                      })}
                    </ol>
                  ) : (
                    <Empty>This course has no modules yet.</Empty>
                  )
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      {assignments.length ? (
        <Card title="Assignments" info="Roleplays, team tasks, and work board items assigned to this person, to date.">
          <ul className={cn(DIVIDER, 'border-t', EDGE)}>
            {assignments.map((a) => <AssignmentRow key={a.id} a={a} target={data.target} />)}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}

function Trend({ data, phrase, emptyAction }: { data: MemberProfile; phrase: string; emptyAction?: ReactNode }) {
  const reduce = useReducedMotion();
  const points = dailyTrend(data.sessions);
  const series = ([['practice', 'Practice', 'var(--blue)'], ['call', 'Real calls', 'var(--pu)']] as const).filter(([k]) => points.some((p) => p[k] != null));
  const tick = { fontSize: 11, fill: 'var(--t3)' };
  return (
    <Card
      title="Score trend"
      info={`Average score on each active day ${phrase}. The dashed line is the target of ${data.target}.`}
      action={points.length > 1 ? (
        <div className={cn('flex gap-3 text-[12px]', T2)}>
          {series.map(([k, label, color]) => (
            <span key={k} className="flex items-center gap-1.5"><span aria-hidden className="size-2 rounded-full" style={{ background: color }} />{label}</span>
          ))}
        </div>
      ) : null}
    >
      {points.length > 1 ? (
        <div className="h-56 pb-4 pl-1 pr-5" role="img" aria-label={`Score trend across ${points.length} days`}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid stroke="var(--line2)" strokeDasharray="3 4" vertical={false} />
              <XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} minTickGap={24} padding={{ left: 12, right: 8 }} />
              <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={tick} axisLine={false} tickLine={false} />
              <ReferenceLine y={data.target} stroke="var(--t3)" strokeDasharray="4 4" strokeOpacity={0.6} />
              <Tooltip contentStyle={{ background: 'var(--s2)', border: '1px solid var(--line2)', borderRadius: 10, fontSize: 12, color: 'var(--t1)' }} />
              {series.map(([k, label, color]) => (
                <Line key={k} type="monotone" dataKey={k} name={label} stroke={color} strokeWidth={2} connectNulls dot={{ r: 3, fill: color, strokeWidth: 0 }} activeDot={{ r: 5 }} isAnimationActive={!reduce} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className={cn(PAD, 'flex flex-wrap items-center gap-x-2 gap-y-1 pb-5 text-[13px]', MUTED)}>
          {points.length ? 'Only one scored day so far. The trend appears after a second day.' : `No scored sessions ${phrase}.`}
          {emptyAction}
        </div>
      )}
    </Card>
  );
}

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5 text-[13px]">
      <dt className={cn('shrink-0', MUTED)}>{label}</dt>
      <dd className={cn('min-w-0 truncate text-right tabular-nums', T1)}>{value}</dd>
    </div>
  );
}

export function ProfileOverview({ data, member, phrase, emptyAction, onTab, onSession, onScenario }: {
  data: MemberProfile;
  member: TeamMember;
  phrase: string;
  emptyAction?: ReactNode;
  onTab: (t: ProfileTab) => void;
  onSession: (s: ProfileSession) => void;
  onScenario: (title: string) => void;
}) {
  const [allBadges, setAllBadges] = useState(false);
  const { target, objection } = data;
  const isRep = isRepRole(member.role);
  const scenarios = topScenarios(data.sessions.filter((s) => !isCall(s)));
  const coached = data.sessions.find((s) => s.strengths.length || s.improvements.length);
  const totals = objectionTotals(data.sessions);
  const openWork = data.assignments.filter((a) => a.status !== 'completed');
  const joined = data.hire_date ?? member.joined_at;
  const more = (t: ProfileTab, n: number) => (n ? <button type="button" className={TEXT_LINK} onClick={() => onTab(t)}>View all {n}</button> : null);

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-4">
        <Trend data={data} phrase={phrase} emptyAction={emptyAction} />

        <div className="grid items-start gap-4 xl:grid-cols-2">
          <div className="min-w-0 space-y-4">
          <Card title="Skills" info={`Average for each skill across roleplays and real calls ${phrase}, weakest first. The target is ${target}.`}>
            {data.skills.length ? <div className={cn(PAD, 'pb-5')}><Skills skills={data.skills} target={target} /></div> : <Empty>Skills appear after the first scored session.</Empty>}
          </Card>
            <Card title="Objection handling" info={`Average objection handling score ${phrase} and how many objections were overcome.`} action={<Delta value={objection.delta} />}>
              <div className={cn(PAD, 'space-y-3 pb-5')}>
                <p className="flex items-baseline gap-1.5 tabular-nums">
                  <span className={cn('text-[22px] font-medium leading-none', T1)}>{objection.score ?? 0}</span>
                  <span className={cn('text-[13px]', MUTED)}>/ 100</span>
                  <span className={cn('ml-auto text-[12.5px]', T2)}>{totals.overcome}/{totals.raised} overcome</span>
                </p>
                {objection.categories.map((c) => (
                  <div key={c.label}>
                    <div className="mb-1 flex justify-between text-[13px]">
                      <span className={T1}>{noHyphens(c.label)}</span>
                      <span className={cn('tabular-nums', MUTED)}>{c.overcome}/{c.raised}</span>
                    </div>
                    <Bar value={pct(c.overcome, c.raised)} tone={scoreTone(pct(c.overcome, c.raised), target).bar} />
                  </div>
                ))}
              </div>
            </Card>
          </div>
          <div className="min-w-0 space-y-4">
            <Card title="What they practice" info={`The scenarios this person practiced most ${phrase}, with their average score.`}>
              {scenarios.length ? (
                <ul className={cn(DIVIDER, 'border-t', EDGE)}>
                  {scenarios.map((s) => (
                    <li key={s.title}>
                      <button type="button" onClick={() => onScenario(s.title)} className={cn(ROW_HOVER, PAD, 'flex w-full items-center gap-3 py-2.5 text-left text-[13px]')}>
                        <span className={cn('min-w-0 flex-1 truncate transition-colors group-hover:text-[color:var(--blue)]', T1)}>{s.title}</span>
                        <span className={cn('shrink-0 tabular-nums', MUTED)}>{s.count}×</span>
                        <Score value={s.score} count={s.count} noun="roleplay" target={target} className="w-7 text-right" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : <Empty>No roleplays {phrase}.</Empty>}
            </Card>
          </div>
        </div>

        {coached ? (
          <Card title="Latest coaching feedback" info="Feedback from the most recent session that has coaching notes." action={<button type="button" className={cn(TEXT_LINK, 'min-w-0 max-w-full')} onClick={() => onSession(coached)}><span className="truncate">{coached.title} · {shortDate(coached.at)}</span></button>}>
            <div className={cn(PAD, 'grid gap-5 pb-5', coached.strengths.length > 0 && coached.improvements.length > 0 && 'xl:grid-cols-2')}>
              <Notes title="What went well" items={coached.strengths.slice(0, 3)} dot="bg-[color:var(--blue)]" />
              <Notes title="What to improve" items={coached.improvements.slice(0, 3)} dot="bg-[color:var(--a)]" />
            </div>
          </Card>
        ) : null}

        {data.sessions.length ? (
          <Card title="Recent activity" info={`The latest roleplays and real calls ${phrase}.`}>
            <ul className={cn(DIVIDER, 'border-t', EDGE)}>
              {data.sessions.slice(0, 5).map((s) => <li key={s.id}><SessionRow s={s} target={target} onToggle={() => onSession(s)} /></li>)}
            </ul>
          </Card>
        ) : null}
      </div>

      <div className="min-w-0 space-y-4">
        <Card title="Teams" info="Teams this person belongs to, and teams they created.">
          {data.teams.length ? (
            <ul className={cn(DIVIDER, 'border-t', EDGE)}>
              {data.teams.map((t) => (
                <li key={t.id}>
                  <Link href={teamHref(t.id)} className={cn(ROW_HOVER, PAD, 'flex items-center gap-3 py-3')}>
                    <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg', VIOLET)}><UsersRound className="size-4" aria-hidden /></span>
                    <span className="min-w-0 flex-1">
                      <span className={cn('block truncate text-[14px] font-medium transition-colors group-hover:text-[color:var(--blue)]', T1)}>{cap(t.name)}</span>
                      <span className={cn('block truncate text-[12.5px]', MUTED)}>{dots(t.created ? 'Created this team' : t.joined_at && `Joined ${shortDate(t.joined_at)}`, plural(t.members, 'member'))}</span>
                    </span>
                    <ChevronRight className={cn('size-4', MUTED)} aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className={cn(PAD, 'flex flex-wrap items-center gap-x-2 pb-5 text-[13px]', MUTED)}>
              Not on a team yet.
              <Link href="/team?tab=teams" className={TEXT_LINK}>Manage teams</Link>
            </div>
          )}
        </Card>

        <Card title="Training" info="Current courses and open assignments, to date." action={more('training', data.courses.length + data.assignments.length)}>
          {data.courses.length || openWork.length ? (
            <ul className={cn(DIVIDER, 'border-t', EDGE)}>
              {data.courses.slice(0, 3).map((c) => (
                <li key={c.id}><button type="button" onClick={() => onTab('training')} className={cn(ROW_HOVER, PAD, 'block w-full py-3 text-left')}><CourseHead c={c} /></button></li>
              ))}
              {openWork.slice(0, 3).map((a) => <AssignmentRow key={a.id} a={a} target={target} />)}
            </ul>
          ) : <Empty>{data.assignments.length ? 'All assignments are complete.' : 'No courses or assignments yet.'}</Empty>}
        </Card>

        {isRep || data.goals.length ? (
          <Card title="Sales" info="Revenue reported against the monthly target for the last six recorded months.">
            {data.goals.length ? (
              <ul className={cn(PAD, 'space-y-3.5 pb-5')}>
                {data.goals.map((g) => (
                  <li key={`${g.year}-${g.month}`}>
                    <div className="mb-1.5 flex justify-between gap-2 text-[13px] tabular-nums">
                      <span className={T1}>{new Date(g.year, g.month - 1, 1).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</span>
                      <span className={MUTED}><span className={cn('font-medium', T1)}>{money(g.sales)}</span> / {money(g.target)}</span>
                    </div>
                    <Bar value={pct(g.sales, g.target)} />
                  </li>
                ))}
              </ul>
            ) : <Empty>$0 reported. No monthly target is set.</Empty>}
          </Card>
        ) : null}

        <Card title="Achievements" info="Experience points, training streak, and badges earned over all time.">
          <div className={cn(PAD, 'pb-5')}>
            <dl className={cn('grid grid-cols-3 gap-2 rounded-xl py-3 text-center', FILL)}>
              {([['Level', data.level], ['XP', data.xp], ['Day streak', data.streak]] as const).map(([label, n]) => (
                <div key={label} className="flex flex-col-reverse">
                  <dt className={cn('text-[12px]', MUTED)}>{label}</dt>
                  <dd className={cn('text-[17px] font-medium tabular-nums', T1)}>{n.toLocaleString()}</dd>
                </div>
              ))}
            </dl>
            <p className={cn('mt-2 text-[12.5px]', MUTED)}>{dots(`Best streak ${plural(data.best_streak, 'day')}`, plural(data.achievements.length, 'badge'))}</p>
            {data.achievements.length ? (
              <ul className="mt-3 space-y-2.5">
                {(allBadges ? data.achievements : data.achievements.slice(0, 4)).map((a) => (
                  <li key={a.title} className="flex items-start gap-2.5">
                    <Award className={cn('mt-0.5 size-4 shrink-0', BLUE_TEXT)} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className={cn('text-[13px]', T1)}>{a.title}</p>
                      {a.description ? <p className={cn('text-[12px]', MUTED)}>{a.description}</p> : null}
                    </div>
                    <span className={cn('shrink-0 text-[12px]', MUTED)}>{shortDate(a.unlocked_at)}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {data.achievements.length > 4 ? (
              <button type="button" className={cn(TEXT_LINK, 'mt-3')} onClick={() => setAllBadges(!allBadges)}>{allBadges ? 'Show fewer' : `Show all ${data.achievements.length}`}</button>
            ) : null}
          </div>
        </Card>

        <Card title="About" info="Account details and all time activity.">
          <div className={cn(PAD, 'pb-4')}>
            <dl>
              <Fact label="Role" value={formatRoleLabel(member.role)} />
              {data.job_title ? <Fact label="Job title" value={cap(data.job_title)} /> : null}
              {member.email ? <Fact label="Email" value={<a href={`mailto:${member.email}`} className="hover:text-[color:var(--blue)]">{member.email}</a>} /> : null}
              {joined ? <Fact label="Joined" value={shortDate(joined)} /> : null}
              {data.last_login ? <Fact label="Last sign in" value={shortDate(data.last_login)} /> : null}
              <Fact label="Last active" value={timeAgo(data.summary.last_active_at) ?? 'No activity yet'} />
              <Fact label="All time roleplays" value={data.total_sessions} />
              <Fact label="All time practice" value={duration(data.total_seconds)} />
            </dl>
            {data.personal_goals.length || data.focus_areas.length ? (
              <div className={cn('mt-3 space-y-4 border-t pt-4', EDGE)}>
                <Notes title="Personal goals" items={data.personal_goals} dot="bg-[color:var(--pu)]" />
                <Notes title="Focus areas" items={data.focus_areas} dot="bg-[color:var(--pu)]" />
              </div>
            ) : null}
          </div>
        </Card>
      </div>
    </div>
  );
}
