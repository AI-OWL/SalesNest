'use client';

import { useMemo, useState } from 'react';
import { AnalyticsKpiDrawer } from '@/components/analytics/adminPage/AnalyticsKpiDrawer';
import { ManagerDeliveryFlags } from '@/features/delivery-coaching/ManagerDeliveryFlags';
import {
  BarChart2,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Mic,
  Search,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  A_BODY,
  A_EYEBROW,
  A_FOCUS,
  A_META,
  AnalyticsCard,
  CardHeading,
  CHART_AXIS,
  CHART_CURSOR,
  CHART_GRID,
  CHART_H,
  ChartTooltip,
  EmptyPanel,
  ProgressBar,
  scoreTone,
  scoreToneClass,
  scoreToneSvg,
  TONE,
  ToneChip,
  ViewMotion,
  type AnalyticsTone,
} from '@/components/analytics/analyticsUi';
import { KpiGrid } from '@/components/analytics/ui/KpiGrid';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import type {
  HatchRepDetailedProgressPayload,
  HatchRepModuleProgressRow,
  HatchRepProgressRow,
  HatchTeamHeatmapCell,
  MemberVoiceSessionRow,
  RepSkillSessionRow,
} from '@/features/hatch-admin/api';
import { stageFor, type RampRow } from '@/lib/analytics/buildManagerBrief';
import { cn } from '@/lib/utils';

const STAGES: RampRow['stage'][] = ['Watch', 'Know', 'Practice', 'Certified', 'Live'];

const RADAR_AXES = [
  { key: 'discovery', label: 'Discovery' },
  { key: 'objections', label: 'Objections' },
  { key: 'closing', label: 'Closing' },
  { key: 'knowledge', label: 'Knowledge' },
  { key: 'pacing', label: 'Pacing' },
  { key: 'listening', label: 'Listening' },
] as const;

type RepStatus = 'Ready' | 'Ramping' | 'At risk' | 'Inactive';

const STATUS_TONE: Record<RepStatus, AnalyticsTone> = {
  Ready: 'green',
  Ramping: 'amber',
  'At risk': 'red',
  Inactive: 'neutral',
};

function statusLabel(rep: HatchRepProgressRow): RepStatus {
  const enrolled = (rep.enrollment_status || '').toLowerCase();
  if (enrolled === 'graduated' || rep.graduated_at) {
    if (!rep.last_active_at) return 'Inactive';
    const idle = (Date.now() - new Date(rep.last_active_at).getTime()) / 86_400_000;
    return idle > 10 ? 'Inactive' : 'Ready';
  }
  if ((rep.avg_score ?? 100) < 55 || (rep.voice_practice_pending ?? 0) > 0) return 'At risk';
  if (!rep.last_active_at) return 'Inactive';
  return 'Ramping';
}

function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem ? `${h}h ${rem}m` : `${h}h`;
}

function formatWhen(iso: string | null | undefined): string {
  if (!iso) return '0';
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return iso;
  return t.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function moduleStatusLabel(status: string): string {
  const s = (status || '').toLowerCase();
  if (s === 'completed' || s === 'passed') return 'Done';
  if (s === 'in_progress') return 'In progress';
  if (s === 'failed') return 'Failed';
  return 'Not started';
}

function moduleProgress(m: HatchRepModuleProgressRow): {
  total: number;
  done: number;
  pct: number;
  kind: 'done' | 'active' | 'stuck' | 'idle';
} {
  const total = Math.max(0, m.blocks_total || 0);
  const raw = Math.max(0, m.blocks_completed || 0);
  const done = total > 0 ? Math.min(raw, total) : raw;
  const status = (m.status || '').toLowerCase();
  const kind =
    status === 'completed' || status === 'passed'
      ? 'done'
      : status === 'failed'
        ? 'stuck'
        : status === 'in_progress' || done > 0
          ? 'active'
          : 'idle';
  const pct =
    kind === 'done' ? 100 : total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  return { total, done, pct, kind };
}

const MODULE_TONE: Record<ReturnType<typeof moduleProgress>['kind'], AnalyticsTone> = {
  done: 'green',
  active: 'info',
  stuck: 'red',
  idle: 'neutral',
};

function avg(nums: number[]): number | null {
  if (!nums.length) return null;
  return Math.round(nums.reduce((a, b) => a + b, 0) / nums.length);
}

type Props = {
  rep: HatchRepProgressRow;
  detail: HatchRepDetailedProgressPayload | null;
  sessions: RepSkillSessionRow[];
  voiceSessions?: MemberVoiceSessionRow[];
  heatmap: HatchTeamHeatmapCell[];
  loading?: boolean;
};

function FilterSearchBar({
  query,
  onQuery,
  filters,
  active,
  onFilter,
  placeholder,
}: {
  query: string;
  onQuery: (v: string) => void;
  filters: { id: string; label: string }[];
  active: string;
  onFilter: (id: string) => void;
  placeholder: string;
}) {
  return (
    <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-end">
      <label className="relative block lg:w-[220px]">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[color:var(--t3)]"
          aria-hidden
        />
        <input
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder={placeholder}
          className={cn(
            'h-9 w-full rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] pl-9 pr-3',
            'text-sn-sm text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)]',
            'transition-[border-color,box-shadow] focus:border-[color:var(--blue)] focus:shadow-[0_0_0_3px_var(--bt)]',
          )}
        />
      </label>
      <div className="flex flex-wrap gap-1">
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => onFilter(f.id)}
            aria-pressed={active === f.id}
            className={cn(
              'rounded-full px-2.5 py-1.5 text-sn-xs font-medium transition-colors',
              A_FOCUS,
              active === f.id
                ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
                : 'text-[color:var(--t2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
            )}
          >
            {f.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function PaginationBar({
  page,
  pageCount,
  total,
  pageSize,
  onPage,
}: {
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
  onPage: (p: number) => void;
}) {
  if (total <= pageSize) return null;
  const start = page * pageSize + 1;
  const end = Math.min(total, (page + 1) * pageSize);
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--line2)] pt-4">
      <p className={A_META}>
        {start}–{end} of {total}
      </p>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={page <= 0}
          onClick={() => onPage(page - 1)}
          className={cn(
            'inline-flex size-8 items-center justify-center rounded-[8px] border border-[color:var(--line2)]',
            'text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
            'disabled:pointer-events-none disabled:opacity-35',
            A_FOCUS,
          )}
          aria-label="Previous page"
        >
          <ChevronLeft className="size-4" />
        </button>
        <span className="min-w-[4rem] text-center text-sn-xs font-medium tabular-nums text-[color:var(--t2)]">
          {page + 1} / {pageCount}
        </span>
        <button
          type="button"
          disabled={page >= pageCount - 1}
          onClick={() => onPage(page + 1)}
          className={cn(
            'inline-flex size-8 items-center justify-center rounded-[8px] border border-[color:var(--line2)]',
            'text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
            'disabled:pointer-events-none disabled:opacity-35',
            A_FOCUS,
          )}
          aria-label="Next page"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
    </div>
  );
}

function stripMarkdown(value: string): string {
  return value
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/#{1,6}\s+/g, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function looksLikeMarkdown(value: string): boolean {
  return /#{1,6}\s|\*\*|^\s*[-*]\s/m.test(value);
}

function splitBullets(body: string): string[] {
  const lines = body
    .split(/\n+/)
    .map((line) => stripMarkdown(line))
    .filter((line) => line.length > 2);
  if (lines.length >= 2) return lines.slice(0, 5);
  const sentences = stripMarkdown(body)
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 12);
  return sentences.slice(0, 4);
}

function parseReportNarrative(raw: string | null | undefined): {
  overview: string;
  worked: string[];
  needs: string[];
} {
  const empty = { overview: '', worked: [] as string[], needs: [] as string[] };
  if (!raw?.trim()) return empty;
  const text = raw.replace(/\r\n/g, '\n').trim();
  const parts = text.split(/(?=^#{1,3}\s+)/m).filter((p) => p.trim());
  let overview = '';
  const worked: string[] = [];
  const needs: string[] = [];

  const classify = (title: string) => {
    const t = title.toLowerCase();
    if (/work(ed)?|strength|went well|positive/.test(t)) return 'worked' as const;
    if (/need|improv|fix|leak|gap|coach|miss/.test(t)) return 'needs' as const;
    if (/overview|summary|what happened|call/.test(t)) return 'overview' as const;
    return 'overview' as const;
  };

  if (parts.length <= 1 && !/^#{1,3}\s+/m.test(text)) {
    return { overview: stripMarkdown(text).slice(0, 280), worked, needs };
  }

  for (const part of parts) {
    const match = part.match(/^#{1,3}\s+([^\n]+)\n?([\s\S]*)$/);
    if (!match) {
      if (!overview) overview = stripMarkdown(part).slice(0, 280);
      continue;
    }
    const title = stripMarkdown(match[1] ?? '');
    const body = match[2] ?? '';
    const kind = classify(title);
    if (kind === 'overview') {
      if (!overview) overview = stripMarkdown(body).slice(0, 280);
    } else if (kind === 'worked') {
      worked.push(...splitBullets(body));
    } else {
      needs.push(...splitBullets(body));
    }
  }

  return {
    overview,
    worked: [...new Set(worked)].slice(0, 5),
    needs: [...new Set(needs)].slice(0, 5),
  };
}

function VoiceReportCard({ row }: { row: MemberVoiceSessionRow }) {
  const [open, setOpen] = useState(false);
  const dims = [
    { label: 'Tonality', value: row.tonality },
    { label: 'Pacing', value: row.pacing },
    { label: 'Objections', value: row.objection_handling },
    { label: 'Listening', value: row.talk_listen },
  ];
  const narrative = useMemo(
    () => parseReportNarrative([row.headline, row.summary].filter(Boolean).join('\n\n')),
    [row.headline, row.summary],
  );
  const headline =
    row.headline && !looksLikeMarkdown(row.headline) ? stripMarkdown(row.headline).slice(0, 140) : '';
  const worked = row.strengths.length ? row.strengths.slice(0, 5) : narrative.worked;
  const needs = row.improvements.length ? row.improvements.slice(0, 5) : narrative.needs;

  return (
    <article className="overflow-hidden rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/50">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={cn(
          'flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-[color:var(--s2)]',
          A_FOCUS,
        )}
      >
        <span className="flex size-11 shrink-0 flex-col items-center justify-center rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s1)]">
          <span
            className={cn(
              'text-sn-base font-semibold leading-none tabular-nums',
              scoreToneClass(row.overall_score),
            )}
          >
            {row.overall_score ?? '0'}
          </span>
          {row.grade ? (
            <span className="mt-0.5 text-sn-xs font-medium text-[color:var(--t3)]">{row.grade}</span>
          ) : null}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sn-sm font-semibold text-[color:var(--t1)]">
            {row.title}
          </span>
          <span className={cn('mt-0.5 block truncate', A_META)}>
            {formatWhen(row.started_at)}
            {row.persona_name ? ` · ${row.persona_name}` : ''}
            {row.duration_seconds ? ` · ${formatDuration(row.duration_seconds)}` : ''}
          </span>
        </span>
        <ChevronDown
          className={cn(
            'size-4 shrink-0 text-[color:var(--t3)] transition-transform duration-200',
            open && 'rotate-180',
          )}
          aria-hidden
        />
      </button>

      {open ? (
        <div className="space-y-5 border-t border-[color:var(--line2)] bg-[color:var(--s1)]/50 px-4 py-5">
          {headline ? (
            <p className="text-sn-base font-medium leading-[1.5] text-[color:var(--t1)]">{headline}</p>
          ) : null}

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {dims.map((d) => (
              <div
                key={d.label}
                className="rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5"
              >
                <p className={A_META}>{d.label}</p>
                <p
                  className={cn(
                    'mt-1 text-sn-lg font-semibold tabular-nums tracking-[-0.03em]',
                    scoreToneClass(d.value),
                  )}
                >
                  {d.value ?? '0'}
                </p>
                <ProgressBar
                  value={d.value ?? 0}
                  tone={scoreTone(d.value)}
                  size="sm"
                  className="mt-2"
                />
              </div>
            ))}
          </div>

          {narrative.overview ? (
            <div>
              <p className={A_EYEBROW}>What happened</p>
              <p className={cn('mt-2 max-w-[68ch]', A_BODY)}>{narrative.overview}</p>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                { title: 'What worked', items: worked, tone: 'green' },
                { title: 'Fix next', items: needs, tone: 'amber' },
              ] as const
            ).map((col) => (
              <div
                key={col.title}
                className="rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3.5"
              >
                <p className={A_EYEBROW}>{col.title}</p>
                {col.items.length ? (
                  <ul className="mt-2.5 space-y-2">
                    {col.items.map((item) => (
                      <li key={item} className={cn('flex gap-2.5', A_BODY)}>
                        <span
                          className={cn(
                            'mt-[7px] size-1.5 shrink-0 rounded-full',
                            TONE[col.tone].rail,
                          )}
                          aria-hidden
                        />
                        <span>{stripMarkdown(item)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className={cn('mt-2.5', A_META)}>Nothing recorded.</p>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </article>
  );
}

function CourseCard({ module: m }: { module: HatchRepModuleProgressRow }) {
  const { total, done, pct, kind } = moduleProgress(m);
  const tone = MODULE_TONE[kind];
  const quiz = m.assessment_quiz_score != null ? Math.round(m.assessment_quiz_score) : null;
  const voice = m.voice_practice_last_score != null ? Math.round(m.voice_practice_last_score) : null;
  const milestone = m.milestone_call_score != null ? Math.round(m.milestone_call_score) : null;

  return (
    <article className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/50 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sn-base font-semibold tracking-[-0.015em] text-[color:var(--t1)]">
              {m.module_title}
            </p>
            <ToneChip tone={tone}>{moduleStatusLabel(m.status)}</ToneChip>
          </div>
          <p className={cn('mt-1', A_META)}>
            {formatDuration(m.time_spent_seconds)} spent · {done}/{total} lessons
          </p>
        </div>
        <span className="shrink-0 text-sn-lg font-semibold tabular-nums tracking-[-0.035em] text-[color:var(--t1)]">
          {pct}%
        </span>
      </div>
      <ProgressBar value={pct} tone={tone} className="mt-3.5" />
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { label: 'Quiz', value: quiz, empty: m.assessment_quiz_passed === false ? 'Fail' : '0' },
          {
            label: 'Voice',
            value: voice,
            empty: m.end_of_module_voice_enabled ? 'Not done' : '0',
          },
          {
            label: 'Milestone',
            value: milestone,
            empty: m.milestone_call_passed === false ? 'Fail' : '0',
          },
          {
            label: 'Last activity',
            value: null as number | null,
            empty: formatWhen(m.completed_at || m.started_at),
          },
        ].map((cell) => (
          <div
            key={cell.label}
            className="rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5"
          >
            <p className="text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
              {cell.label}
            </p>
            <p
              className={cn(
                'mt-1 text-sn-base font-semibold tabular-nums',
                cell.value != null ? scoreToneClass(cell.value) : 'text-[color:var(--t2)]',
              )}
            >
              {cell.value != null ? cell.value : cell.empty}
            </p>
          </div>
        ))}
      </div>
    </article>
  );
}

export function ManagerIndividualPanel({
  rep,
  detail,
  sessions,
  voiceSessions = [],
  heatmap,
  loading,
}: Props) {
  const name = rep.full_name?.trim() || rep.email?.split('@')[0] || 'Rep';
  const status = statusLabel(rep);
  const stage = stageFor(rep, heatmap);
  const stageIndex = STAGES.indexOf(stage);
  const myHeat = useMemo(
    () => heatmap.filter((h) => h.user_id === rep.user_id),
    [heatmap, rep.user_id],
  );
  const coachingOpen = (rep.voice_practice_pending ?? 0) > 0;
  const modules = useMemo(
    () => [...(detail?.modules ?? [])].sort((a, b) => a.order_index - b.order_index),
    [detail?.modules],
  );

  const COURSE_PAGE = 5;
  const VOICE_PAGE = 5;
  const [courseQuery, setCourseQuery] = useState('');
  const [courseFilter, setCourseFilter] = useState('all');
  const [coursePage, setCoursePage] = useState(0);
  const [voiceQuery, setVoiceQuery] = useState('');
  const [voiceFilter, setVoiceFilter] = useState('all');
  const [voicePage, setVoicePage] = useState(0);
  const [openKpi, setOpenKpi] = useState<string | null>(null);

  const filteredModules = useMemo(() => {
    const q = courseQuery.trim().toLowerCase();
    return modules.filter((m) => {
      const { kind } = moduleProgress(m);
      if (q && !m.module_title.toLowerCase().includes(q)) return false;
      if (courseFilter === 'done') return kind === 'done';
      if (courseFilter === 'active') return kind === 'active';
      if (courseFilter === 'idle') return kind === 'idle';
      if (courseFilter === 'voice')
        return Boolean(m.end_of_module_voice_enabled) && m.voice_practice_last_score == null;
      return true;
    });
  }, [modules, courseQuery, courseFilter]);

  const coursePageCount = Math.max(1, Math.ceil(filteredModules.length / COURSE_PAGE));
  const courseSlice = filteredModules.slice(
    Math.min(coursePage, coursePageCount - 1) * COURSE_PAGE,
    Math.min(coursePage, coursePageCount - 1) * COURSE_PAGE + COURSE_PAGE,
  );

  const filteredVoice = useMemo(() => {
    const q = voiceQuery.trim().toLowerCase();
    return voiceSessions.filter((s) => {
      const hay = `${s.title} ${s.persona_name ?? ''}`.toLowerCase();
      if (q && !hay.includes(q)) return false;
      if (voiceFilter === 'scored') return s.overall_score != null;
      if (voiceFilter === 'open') return s.overall_score == null;
      if (voiceFilter === 'low') return (s.overall_score ?? 100) < 55;
      return true;
    });
  }, [voiceSessions, voiceQuery, voiceFilter]);

  const voicePageCount = Math.max(1, Math.ceil(filteredVoice.length / VOICE_PAGE));
  const voiceSlice = filteredVoice.slice(
    Math.min(voicePage, voicePageCount - 1) * VOICE_PAGE,
    Math.min(voicePage, voicePageCount - 1) * VOICE_PAGE + VOICE_PAGE,
  );

  const scoreSeries = useMemo(() => {
    const fromSessions = [...sessions]
      .sort((a, b) => +new Date(a.date) - +new Date(b.date))
      .map((s) => ({
        label: new Date(s.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        score: s.score,
        name: s.name,
      }));
    if (fromSessions.length) return fromSessions.slice(-14);
    return [...voiceSessions]
      .filter((s) => s.overall_score != null && s.started_at)
      .sort((a, b) => +new Date(a.started_at!) - +new Date(b.started_at!))
      .map((s) => ({
        label: formatWhen(s.started_at),
        score: s.overall_score ?? 0,
        name: s.title,
      }))
      .slice(-14);
  }, [sessions, voiceSessions]);

  const radar = useMemo(() => {
    const discovery = avg(
      myHeat
        .filter((h) => !h.format || h.format === 'async')
        .map((h) => h.score ?? 0)
        .filter((n) => n > 0),
    );
    const objections = avg([
      ...myHeat
        .filter((h) => h.format === 'live_sim')
        .map((h) => h.score ?? 0)
        .filter((n) => n > 0),
      ...voiceSessions.map((s) => s.objection_handling).filter((n): n is number => n != null && n > 0),
    ]);
    const closing = avg(
      myHeat
        .filter((h) => h.format === 'milestone')
        .map((h) => h.score ?? 0)
        .filter((n) => n > 0),
    );
    const knowledge = avg([
      ...myHeat
        .filter((h) => h.format === 'quiz')
        .map((h) => h.score ?? 0)
        .filter((n) => n > 0),
      ...modules.map((m) => m.assessment_quiz_score).filter((n): n is number => n != null && n > 0),
    ]);
    const pacing = avg(voiceSessions.map((s) => s.pacing).filter((n): n is number => n != null && n > 0));
    const listening = avg(
      voiceSessions.map((s) => s.talk_listen).filter((n): n is number => n != null && n > 0),
    );
    const map: Record<(typeof RADAR_AXES)[number]['key'], number> = {
      discovery: discovery ?? 0,
      objections: objections ?? 0,
      closing: closing ?? 0,
      knowledge: knowledge ?? 0,
      pacing: pacing ?? 0,
      listening: listening ?? 0,
    };
    return RADAR_AXES.map((axis) => ({ skill: axis.label, score: map[axis.key] }));
  }, [myHeat, modules, voiceSessions]);

  const hasRadarScores = radar.some((r) => r.score > 0);
  const scoredVoice = voiceSessions.filter((s) => s.overall_score != null);
  const avgVoice = avg(scoredVoice.map((s) => s.overall_score!));
  const timeSpent = detail?.total_time_spent_seconds ?? 0;
  const modulesDone = detail?.completed_modules ?? rep.completed_modules;
  const modulesTotal = detail?.total_modules ?? rep.total_modules;
  const coursePct = modulesTotal ? Math.round((modulesDone / modulesTotal) * 100) : 0;
  const callScore = avgVoice ?? (rep.avg_score != null ? Math.round(rep.avg_score) : null);

  const nextAction =
    status === 'At risk'
      ? 'Ride-along on next live call'
      : status === 'Inactive'
        ? 'Get one scored practice on the calendar today'
        : status === 'Ramping'
          ? 'Finish the next incomplete module + one mock'
          : 'Keep a weekly live-call review on the books';

  const kpis = [
    {
      label: 'Time in course',
      value: formatDuration(timeSpent),
      hint: 'Watch + practice time',
      headerIcon: Clock,
      headerIconShellClassName: WORKSPACE_KPI_ICON_SHELL.sky,
      why: 'Time in lessons and practice.',
      parts: [
        { label: 'Lessons done', value: String(modulesDone) },
        { label: 'Lessons left', value: String(Math.max(0, (modulesTotal || 0) - modulesDone)) },
      ],
      ramp: coursePct < 100 ? 'Finish the next lesson.' : 'Move the next hour into live practice.',
    },
    {
      label: 'Course complete',
      value: `${coursePct}%`,
      hint: `${modulesDone} of ${modulesTotal || 0} modules`,
      headerIcon: BookOpen,
      headerIconShellClassName: WORKSPACE_KPI_ICON_SHELL.violet,
      why: 'Lessons finished out of lessons assigned.',
      parts: [
        { label: 'Done', value: String(modulesDone) },
        { label: 'Assigned', value: String(modulesTotal || 0) },
      ],
      ramp: coursePct < 100 ? 'Open the next unfinished lesson.' : 'Training is complete. Move to practice.',
    },
    {
      label: 'Voice sessions',
      value: String(voiceSessions.length),
      hint: 'Training hub scenarios',
      headerIcon: Mic,
      headerIconShellClassName: WORKSPACE_KPI_ICON_SHELL.orange,
      why: 'Practice conversations this rep has run.',
      parts: [
        { label: 'Conversations', value: String(voiceSessions.length) },
        { label: 'Scored', value: String(scoredVoice.length) },
      ],
      ramp:
        scoredVoice.length < voiceSessions.length
          ? 'Finish the conversations that are still open.'
          : 'Run one more on the weak skill.',
    },
    {
      label: 'Call score',
      value: callScore == null ? '0' : String(callScore),
      hint: 'Average scored calls',
      headerIcon: Target,
      headerIconShellClassName: WORKSPACE_KPI_ICON_SHELL.emerald,
      why: 'Average of scored conversations for this rep.',
      parts: [
        { label: 'Score', value: callScore == null ? 'None yet' : String(callScore) },
        { label: 'Scored conversations', value: String(scoredVoice.length) },
      ],
      ramp:
        callScore != null && callScore < 60
          ? 'Practice the weak skill, then run another conversation.'
          : 'Keep one practice conversation each week.',
    },
  ];
  const selectedKpi = kpis.find((kpi) => kpi.label === openKpi) ?? null;

  return (
    <ViewMotion>
      <AnalyticsCard>
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between lg:gap-8">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-sn-xl font-semibold leading-tight tracking-[-0.03em] text-[color:var(--t1)]">
                {name}
              </h2>
              <ToneChip tone={STATUS_TONE[status]}>{status}</ToneChip>
              {coachingOpen ? <ToneChip tone="info">Coaching open</ToneChip> : null}
            </div>
            <p className={cn('mt-2.5 max-w-[56ch]', A_BODY)}>
              <span className="font-medium text-[color:var(--t1)]">Next:</span> {nextAction}
            </p>
          </div>

          <div className="shrink-0">
            <p className={cn('mb-2', A_EYEBROW)}>Ramp stage</p>
            <ol className="flex flex-wrap items-center gap-1">
              {STAGES.map((s, i) => (
                <li
                  key={s}
                  aria-current={i === stageIndex ? 'step' : undefined}
                  className={cn(
                    'rounded-full px-2.5 py-1 text-sn-xs font-semibold transition-colors',
                    i < stageIndex
                      ? 'bg-[color:var(--s2)] text-[color:var(--t2)]'
                      : i === stageIndex
                        ? 'bg-[color:var(--blue)] text-white'
                        : 'text-[color:var(--t3)]',
                  )}
                >
                  {s}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </AnalyticsCard>

      <ManagerDeliveryFlags repId={rep.user_id} />

      <KpiGrid columns={4} label="Individual key metrics">
        {kpis.map((kpi, i) => (
          <WorkspaceKpiStatisticCard
            key={kpi.label}
            className="h-full w-full"
            title={kpi.label}
            valueDisplay={kpi.value}
            priorDisplay={kpi.hint}
            motionDelayMs={i * 55}
            headerIcon={kpi.headerIcon}
            headerIconShellClassName={kpi.headerIconShellClassName}
            selected={openKpi === kpi.label}
            onClick={() => setOpenKpi((current) => (current === kpi.label ? null : kpi.label))}
            ariaLabel={`${kpi.label}: ${kpi.value}. Open the breakdown.`}
          />
        ))}
      </KpiGrid>
      <AnalyticsKpiDrawer
        open={selectedKpi != null}
        onClose={() => setOpenKpi(null)}
        title={selectedKpi?.label ?? ''}
        value={selectedKpi?.value ?? ''}
        why={selectedKpi?.why ?? ''}
        parts={selectedKpi?.parts ?? []}
        ramp={selectedKpi?.ramp ?? ''}
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <AnalyticsCard>
          <CardHeading
            icon={Target}
            iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
            title="Skill radar"
            subtitle="Discovery, objections, close, knowledge, pacing and listening at a glance."
          />
          <div className={cn('mt-5', CHART_H.md)}>
            {hasRadarScores ? (
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radar} cx="50%" cy="50%" outerRadius="70%">
                  <PolarGrid stroke="var(--line2)" />
                  <PolarAngleAxis dataKey="skill" tick={{ fill: 'var(--t2)', fontSize: 11 }} />
                  <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                  <Radar
                    dataKey="score"
                    stroke="var(--blue)"
                    fill="var(--blue)"
                    fillOpacity={0.2}
                    strokeWidth={2}
                    animationDuration={700}
                  />
                  <Tooltip cursor={false} content={<ChartTooltip valueLabel="Score" />} />
                </RadarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyPanel
                title="No skill scores yet"
                hint="Charts fill in after the first scored quiz or voice call."
                minHeight={0}
              />
            )}
          </div>
          {hasRadarScores ? (
            <ul className="mt-4 grid grid-cols-2 gap-x-5 gap-y-1.5 border-t border-[color:var(--line2)] pt-4 sm:grid-cols-3">
              {radar.map((r) => (
                <li key={r.skill} className="flex items-center justify-between gap-2 text-sn-xs">
                  <span className="min-w-0 truncate text-[color:var(--t2)]">{r.skill}</span>
                  <span className={cn('font-semibold tabular-nums', scoreToneClass(r.score))}>
                    {r.score}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </AnalyticsCard>

        <AnalyticsCard>
          <CardHeading
            icon={TrendingUp}
            iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
            title="Score over time"
            subtitle="Course scores and voice practice in this date range."
          />
          <div className={cn('mt-5', CHART_H.md)}>
            {scoreSeries.length === 0 ? (
              <EmptyPanel
                title="No scored sessions yet"
                hint="Charts fill in after the first scored quiz or voice call."
                minHeight={0}
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={scoreSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="mgrIndScoreFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--blue)" stopOpacity={0.24} />
                      <stop offset="100%" stopColor="var(--blue)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid {...CHART_GRID} vertical={false} />
                  <XAxis dataKey="label" {...CHART_AXIS} minTickGap={20} />
                  <YAxis domain={[0, 100]} width={32} {...CHART_AXIS} />
                  <Tooltip
                    cursor={CHART_CURSOR}
                    content={<ChartTooltip valueLabel="Score" titleKey="name" />}
                  />
                  <Area
                    type="monotone"
                    dataKey="score"
                    stroke="var(--blue)"
                    strokeWidth={2}
                    fill="url(#mgrIndScoreFill)"
                    activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--s1)' }}
                    animationDuration={700}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </AnalyticsCard>
      </div>

      <AnalyticsCard>
        <CardHeading
          icon={BarChart2}
          iconShell={WORKSPACE_KPI_ICON_SHELL.emerald}
          title="Skill mix"
          subtitle="The same skills as the radar, as bars — easier to compare at a glance."
        />
        <div className={cn('mt-5', CHART_H.sm)}>
          {hasRadarScores ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={radar}
                layout="vertical"
                margin={{ top: 0, right: 16, left: 0, bottom: 0 }}
                barCategoryGap="30%"
              >
                <CartesianGrid {...CHART_GRID} horizontal={false} />
                <XAxis type="number" domain={[0, 100]} {...CHART_AXIS} />
                <YAxis
                  type="category"
                  dataKey="skill"
                  width={96}
                  {...CHART_AXIS}
                  tick={{ fill: 'var(--t2)', fontSize: 12 }}
                />
                <Tooltip cursor={false} content={<ChartTooltip valueLabel="Score" />} />
                <Bar dataKey="score" radius={[0, 4, 4, 0]} maxBarSize={16} animationDuration={650}>
                  {radar.map((row) => (
                    <Cell key={row.skill} fill={scoreToneSvg(row.score || null)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyPanel
              title="No skill mix yet"
              hint="Charts fill in after the first scored quiz or voice call."
              minHeight={0}
            />
          )}
        </div>
      </AnalyticsCard>

      <AnalyticsCard>
        <CardHeading
          icon={BookOpen}
          iconShell={WORKSPACE_KPI_ICON_SHELL.amber}
          title="Course progress"
          subtitle="Search a module, filter by status, then open the ones that need you."
          action={
            modules.length > 0 ? (
              <FilterSearchBar
                query={courseQuery}
                onQuery={(v) => {
                  setCourseQuery(v);
                  setCoursePage(0);
                }}
                filters={[
                  { id: 'all', label: 'All' },
                  { id: 'active', label: 'In progress' },
                  { id: 'done', label: 'Done' },
                  { id: 'idle', label: 'Not started' },
                  { id: 'voice', label: 'Voice open' },
                ]}
                active={courseFilter}
                onFilter={(id) => {
                  setCourseFilter(id);
                  setCoursePage(0);
                }}
                placeholder="Search modules"
              />
            ) : null
          }
        />
        <div className="mt-5">
          {loading && modules.length === 0 ? (
            <p className={A_META}>Loading course…</p>
          ) : modules.length === 0 ? (
            <EmptyPanel
              title="No course assigned yet"
              hint="Assign a course from the library to start tracking progress."
            />
          ) : filteredModules.length === 0 ? (
            <EmptyPanel title="No modules match that search" minHeight={132} />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3">
                {courseSlice.map((m) => (
                  <CourseCard key={m.module_id} module={m} />
                ))}
              </div>
              <PaginationBar
                page={Math.min(coursePage, coursePageCount - 1)}
                pageCount={coursePageCount}
                total={filteredModules.length}
                pageSize={COURSE_PAGE}
                onPage={setCoursePage}
              />
            </>
          )}
        </div>
      </AnalyticsCard>

      <AnalyticsCard>
        <CardHeading
          icon={Mic}
          iconShell={WORKSPACE_KPI_ICON_SHELL.blue}
          title="Training hub report cards"
          subtitle="Find a scenario, filter by score, then open the report card."
          action={
            voiceSessions.length > 0 ? (
              <FilterSearchBar
                query={voiceQuery}
                onQuery={(v) => {
                  setVoiceQuery(v);
                  setVoicePage(0);
                }}
                filters={[
                  { id: 'all', label: 'All' },
                  { id: 'scored', label: 'Scored' },
                  { id: 'low', label: 'Needs work' },
                  { id: 'open', label: 'No score' },
                ]}
                active={voiceFilter}
                onFilter={(id) => {
                  setVoiceFilter(id);
                  setVoicePage(0);
                }}
                placeholder="Search scenarios"
              />
            ) : null
          }
        />
        <div className="mt-5">
          {voiceSessions.length === 0 ? (
            <EmptyPanel
              title="No voice scenarios yet"
              hint="Report cards appear once this rep completes a training hub scenario."
            />
          ) : filteredVoice.length === 0 ? (
            <EmptyPanel title="No scenarios match that search" minHeight={132} />
          ) : (
            <>
              <div className="space-y-2.5">
                {voiceSlice.map((row) => (
                  <VoiceReportCard key={row.session_id} row={row} />
                ))}
              </div>
              <PaginationBar
                page={Math.min(voicePage, voicePageCount - 1)}
                pageCount={voicePageCount}
                total={filteredVoice.length}
                pageSize={VOICE_PAGE}
                onPage={setVoicePage}
              />
            </>
          )}
        </div>
      </AnalyticsCard>
    </ViewMotion>
  );
}
