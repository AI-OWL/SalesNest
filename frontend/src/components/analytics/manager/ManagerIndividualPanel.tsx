'use client';

import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { motion } from 'framer-motion';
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
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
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

const CHART_TIP = {
  background: 'var(--s1)',
  border: '1px solid var(--line2)',
  borderRadius: 12,
  color: 'var(--t1)',
};

const RADAR_AXES = [
  { key: 'discovery', label: 'Discovery' },
  { key: 'objections', label: 'Objections' },
  { key: 'closing', label: 'Closing' },
  { key: 'knowledge', label: 'Knowledge' },
  { key: 'pacing', label: 'Pacing' },
  { key: 'listening', label: 'Listening' },
] as const;

function statusLabel(rep: HatchRepProgressRow): 'Ready' | 'Ramping' | 'At risk' | 'Inactive' {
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
  if (!iso) return '—';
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

function scoreTone(value: number | null | undefined): string {
  if (value == null) return 'text-[color:var(--t3)]';
  if (value >= 70) return 'text-emerald-400';
  if (value >= 55) return 'text-amber-400';
  return 'text-red-400';
}

function scoreFill(value: number | null | undefined): string {
  if (value == null || value === 0) return 'var(--line)';
  if (value >= 70) return '#34d399';
  if (value >= 55) return '#fbbf24';
  return '#f87171';
}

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

function Section({
  title,
  subtitle,
  toolbar,
  children,
}: {
  title: string;
  subtitle?: string;
  toolbar?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-6 sm:p-8')}>
      <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h3 className="text-[18px] font-semibold tracking-[-0.03em] text-[color:var(--t1)]">{title}</h3>
          {subtitle ? <p className="mt-1 text-[14px] leading-relaxed text-[color:var(--t2)]">{subtitle}</p> : null}
        </div>
        {toolbar ? <div className="w-full min-w-0 lg:max-w-[560px]">{toolbar}</div> : null}
      </div>
      {children}
    </section>
  );
}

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
    <div className="flex flex-col gap-3">
      <label className="relative block">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[color:var(--t3)]" />
        <input
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder={placeholder}
          className="h-10 w-full rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] pl-10 pr-3 text-[13px] text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
        />
      </label>
      <div className="flex flex-wrap gap-1.5">
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => onFilter(f.id)}
            className={cn(
              'rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors',
              active === f.id
                ? 'bg-[color:var(--blue)] text-white'
                : 'bg-[color:var(--s1)] text-[color:var(--t2)] hover:text-[color:var(--t1)]',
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
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--line2)] pt-4">
      <p className="text-[13px] text-[color:var(--t3)]">
        {start}–{end} of {total}
      </p>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={page <= 0}
          onClick={() => onPage(page - 1)}
          className="inline-flex size-9 items-center justify-center rounded-lg border border-[color:var(--line2)] text-[color:var(--t1)] disabled:opacity-30"
          aria-label="Previous page"
        >
          <ChevronLeft className="size-4" />
        </button>
        <span className="min-w-[4.5rem] text-center text-[13px] font-semibold tabular-nums text-[color:var(--t1)]">
          {page + 1} / {pageCount}
        </span>
        <button
          type="button"
          disabled={page >= pageCount - 1}
          onClick={() => onPage(page + 1)}
          className="inline-flex size-9 items-center justify-center rounded-lg border border-[color:var(--line2)] text-[color:var(--t1)] disabled:opacity-30"
          aria-label="Next page"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
    </div>
  );
}

function EmptyChart({ label }: { label: string }) {
  return (
    <div className="flex h-full min-h-[280px] flex-col items-center justify-center rounded-xl border border-dashed border-[color:var(--line2)] bg-[color:var(--s2)]/40 px-6 text-center">
      <p className="text-[14px] font-medium text-[color:var(--t1)]">{label}</p>
      <p className="mt-1 max-w-[36ch] text-[13px] text-[color:var(--t3)]">
        Charts fill in after the first scored quiz or voice call.
      </p>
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
    <article className="overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s3)] shadow-[0_8px_24px_rgba(0,0,0,0.18)]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-4 px-5 py-4 text-left"
      >
        <div className="flex size-14 shrink-0 flex-col items-center justify-center rounded-xl bg-[color:var(--s1)]">
          <span className={cn('text-[18px] font-bold tabular-nums leading-none', scoreTone(row.overall_score))}>
            {row.overall_score ?? '—'}
          </span>
          {row.grade ? <span className="mt-1 text-[11px] font-medium text-[color:var(--t3)]">{row.grade}</span> : null}
        </div>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold text-[color:var(--t1)]">{row.title}</span>
          <span className="mt-1 block text-[13px] text-[color:var(--t3)]">
            {formatWhen(row.started_at)}
            {row.persona_name ? ` · ${row.persona_name}` : ''}
            {row.duration_seconds ? ` · ${formatDuration(row.duration_seconds)}` : ''}
          </span>
        </span>
        <span className="shrink-0 text-[13px] font-medium text-[color:var(--blue)]">
          {open ? 'Close' : 'Open'}
        </span>
      </button>

      {open ? (
        <div className="space-y-6 border-t border-[color:var(--line2)] bg-[color:var(--s1)]/40 px-5 py-6">
          {headline ? (
            <p className="text-[15px] font-medium leading-snug text-[color:var(--t1)]">{headline}</p>
          ) : null}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {dims.map((d) => (
              <div key={d.label} className="rounded-xl bg-[color:var(--s2)] px-3 py-3">
                <p className="text-[12px] text-[color:var(--t3)]">{d.label}</p>
                <p className={cn('mt-1 text-[22px] font-semibold tabular-nums', scoreTone(d.value))}>
                  {d.value ?? '—'}
                </p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[color:var(--s1)]">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(0, Math.min(100, d.value ?? 0))}%`,
                      background: scoreFill(d.value),
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          {narrative.overview ? (
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
                What happened
              </p>
              <p className="mt-2 max-w-[62ch] text-[14px] leading-relaxed text-[color:var(--t2)]">
                {narrative.overview}
              </p>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-[color:var(--line2)] px-4 py-4">
              <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
                What worked
              </p>
              {worked.length ? (
                <ul className="mt-3 space-y-2.5">
                  {worked.map((item) => (
                    <li key={item} className="flex gap-2.5 text-[14px] leading-relaxed text-[color:var(--t1)]">
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-emerald-400" />
                      <span>{stripMarkdown(item)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-[13px] text-[color:var(--t3)]">Nothing recorded.</p>
              )}
            </div>
            <div className="rounded-xl border border-[color:var(--line2)] px-4 py-4">
              <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
                Fix next
              </p>
              {needs.length ? (
                <ul className="mt-3 space-y-2.5">
                  {needs.map((item) => (
                    <li key={item} className="flex gap-2.5 text-[14px] leading-relaxed text-[color:var(--t1)]">
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-amber-400" />
                      <span>{stripMarkdown(item)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-[13px] text-[color:var(--t3)]">Nothing recorded.</p>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </article>
  );
}

function CourseCard({ module: m }: { module: HatchRepModuleProgressRow }) {
  const { total, done, pct, kind } = moduleProgress(m);
  const quiz = m.assessment_quiz_score != null ? Math.round(m.assessment_quiz_score) : null;
  const voice = m.voice_practice_last_score != null ? Math.round(m.voice_practice_last_score) : null;
  const milestone = m.milestone_call_score != null ? Math.round(m.milestone_call_score) : null;
  const bar =
    kind === 'done' ? 'bg-emerald-400' : kind === 'stuck' ? 'bg-red-400' : kind === 'active' ? 'bg-[color:var(--blue)]' : 'bg-[color:var(--line)]';
  const chip =
    kind === 'done'
      ? 'bg-emerald-500/15 text-emerald-400'
      : kind === 'stuck'
        ? 'bg-red-500/15 text-red-400'
        : kind === 'active'
          ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
          : 'bg-[color:var(--s2)] text-[color:var(--t3)]';

  return (
    <article className="relative overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s3)] p-5 shadow-[0_8px_24px_rgba(0,0,0,0.18)] sm:p-6">
      <span
        className={cn(
          'absolute inset-y-0 left-0 w-1',
          kind === 'done' ? 'bg-emerald-400' : kind === 'stuck' ? 'bg-red-400' : kind === 'active' ? 'bg-[color:var(--blue)]' : 'bg-[color:var(--line)]',
        )}
      />
      <div className="flex items-start justify-between gap-4 pl-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[16px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
              {m.module_title}
            </p>
            <span className={cn('rounded-full px-2.5 py-0.5 text-[11px] font-semibold', chip)}>
              {moduleStatusLabel(m.status)}
            </span>
          </div>
          <p className="mt-1.5 text-[13px] text-[color:var(--t2)]">
            {formatDuration(m.time_spent_seconds)} spent · {done}/{total} lessons
          </p>
        </div>
        <span className="shrink-0 text-[26px] font-semibold tabular-nums tracking-[-0.04em] text-[color:var(--t1)]">
          {pct}%
        </span>
      </div>
      <div className="mt-4 ml-2 h-2.5 overflow-hidden rounded-full bg-[color:var(--s1)]">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.55 }}
          className={cn('h-full rounded-full', bar)}
        />
      </div>
      <div className="mt-5 ml-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[
          { label: 'Quiz', value: quiz, empty: m.assessment_quiz_passed === false ? 'Fail' : '—' },
          {
            label: 'Voice',
            value: voice,
            empty: m.end_of_module_voice_enabled ? 'Not done' : '—',
          },
          {
            label: 'Milestone',
            value: milestone,
            empty: m.milestone_call_passed === false ? 'Fail' : '—',
          },
          { label: 'Last activity', value: null as number | null, empty: formatWhen(m.completed_at || m.started_at) },
        ].map((cell) => (
          <div
            key={cell.label}
            className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-3"
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
              {cell.label}
            </p>
            <p className={cn('mt-1 text-[16px] font-semibold tabular-nums', scoreTone(cell.value))}>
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

  const filteredModules = useMemo(() => {
    const q = courseQuery.trim().toLowerCase();
    return modules.filter((m) => {
      const { kind } = moduleProgress(m);
      if (q && !m.module_title.toLowerCase().includes(q)) return false;
      if (courseFilter === 'done') return kind === 'done';
      if (courseFilter === 'active') return kind === 'active';
      if (courseFilter === 'idle') return kind === 'idle';
      if (courseFilter === 'voice') return Boolean(m.end_of_module_voice_enabled) && m.voice_practice_last_score == null;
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
      myHeat.filter((h) => !h.format || h.format === 'async').map((h) => h.score ?? 0).filter((n) => n > 0),
    );
    const objections = avg([
      ...myHeat.filter((h) => h.format === 'live_sim').map((h) => h.score ?? 0).filter((n) => n > 0),
      ...voiceSessions.map((s) => s.objection_handling).filter((n): n is number => n != null && n > 0),
    ]);
    const closing = avg(
      myHeat.filter((h) => h.format === 'milestone').map((h) => h.score ?? 0).filter((n) => n > 0),
    );
    const knowledge = avg([
      ...myHeat.filter((h) => h.format === 'quiz').map((h) => h.score ?? 0).filter((n) => n > 0),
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
    { label: 'Time in course', value: formatDuration(timeSpent), hint: 'Watch + practice time' },
    { label: 'Course complete', value: `${coursePct}%`, hint: `${modulesDone} of ${modulesTotal || 0} modules` },
    { label: 'Voice sessions', value: String(voiceSessions.length), hint: 'Training hub scenarios' },
    { label: 'Call score', value: callScore == null ? '—' : String(callScore), hint: 'Average scored calls' },
  ];

  return (
    <div className="mt-8 space-y-6">
      <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-6 sm:p-8')}>
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-[12px] font-medium uppercase tracking-[0.1em] text-[color:var(--t3)]">
              Individual
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <h2 className="text-[28px] font-semibold tracking-[-0.04em] text-[color:var(--t1)]">{name}</h2>
              <span
                className={cn(
                  'rounded-full px-3 py-1 text-[12px] font-semibold',
                  status === 'Ready'
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : status === 'At risk'
                      ? 'bg-red-500/15 text-red-400'
                      : status === 'Inactive'
                        ? 'bg-[color:var(--s2)] text-[color:var(--t2)]'
                        : 'bg-amber-500/15 text-amber-400',
                )}
              >
                {status}
              </span>
            </div>
            <p className="mt-3 max-w-[52ch] text-[14px] leading-relaxed text-[color:var(--t2)]">
              Next: {nextAction}
              {coachingOpen ? ' · Assigned coaching still open.' : ''}
            </p>
          </div>
          <ol className="flex flex-wrap gap-2">
            {STAGES.map((s, i) => (
              <li
                key={s}
                className={cn(
                  'rounded-full px-3 py-1.5 text-[12px] font-medium',
                  i < stageIndex
                    ? 'bg-[color:var(--s2)] text-[color:var(--t1)]'
                    : i === stageIndex
                      ? 'bg-[color:var(--blue)] text-white'
                      : 'bg-[color:var(--s1)] text-[color:var(--t3)]',
                )}
              >
                {s}
              </li>
            ))}
          </ol>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {kpis.map((kpi) => (
          <div key={kpi.label} className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5')}>
            <p className="text-[13px] text-[color:var(--t3)]">{kpi.label}</p>
            <p className="mt-2 text-[28px] font-semibold tabular-nums tracking-[-0.04em] text-[color:var(--t1)]">
              {kpi.value}
            </p>
            <p className="mt-2 text-[12px] text-[color:var(--t3)]">{kpi.hint}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Section title="Skill radar" subtitle="1:1 view — discovery, objections, close, knowledge, pacing, listening.">
          <div className="h-[360px]">
            {hasRadarScores ? (
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radar} cx="50%" cy="50%" outerRadius="72%">
                  <PolarGrid stroke="var(--line2)" />
                  <PolarAngleAxis dataKey="skill" tick={{ fill: 'var(--t2)', fontSize: 12 }} />
                  <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                  <Radar
                    dataKey="score"
                    stroke="var(--blue)"
                    fill="var(--blue)"
                    fillOpacity={0.28}
                    strokeWidth={2}
                    animationDuration={700}
                  />
                  <Tooltip cursor={false} contentStyle={CHART_TIP} />
                </RadarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart label="No skill scores yet" />
            )}
          </div>
          {hasRadarScores ? (
            <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
              {radar.map((r) => (
                <li key={r.skill} className="flex items-center justify-between text-[13px]">
                  <span className="text-[color:var(--t2)]">{r.skill}</span>
                  <span className={cn('font-semibold tabular-nums', scoreTone(r.score))}>{r.score}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </Section>

        <Section title="Score over time" subtitle="Course scores and voice practice in this date range.">
          <div className="h-[360px]">
            {scoreSeries.length === 0 ? (
              <EmptyChart label="No scored sessions yet" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={scoreSeries} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="mgrIndScoreFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--blue)" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="var(--blue)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--line2)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: 'var(--t3)', fontSize: 12 }} tickLine={false} axisLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fill: 'var(--t3)', fontSize: 12 }} tickLine={false} axisLine={false} width={32} />
                  <Tooltip
                    cursor={{ stroke: 'var(--line2)', strokeWidth: 1 }}
                    formatter={(v) => [v, 'Score']}
                    labelFormatter={(_, payload) => {
                      const row = payload?.[0]?.payload as { name?: string; label?: string } | undefined;
                      return row?.name ? `${row.name} · ${row.label}` : row?.label ?? '';
                    }}
                    contentStyle={CHART_TIP}
                  />
                  <Area
                    type="monotone"
                    dataKey="score"
                    stroke="var(--blue)"
                    strokeWidth={3}
                    fill="url(#mgrIndScoreFill)"
                    animationDuration={700}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </Section>
      </div>

      <Section title="Skill mix" subtitle="Same skills as the radar, as bars — easier to compare at a glance.">
        {hasRadarScores ? (
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={radar} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }} barCategoryGap="28%">
                <CartesianGrid stroke="var(--line2)" strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} tick={{ fill: 'var(--t3)', fontSize: 12 }} />
                <YAxis
                  type="category"
                  dataKey="skill"
                  width={100}
                  tick={{ fill: 'var(--t1)', fontSize: 13 }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  cursor={false}
                  formatter={(v) => [v, 'Score']}
                  contentStyle={CHART_TIP}
                />
                <Bar dataKey="score" radius={[0, 6, 6, 0]} maxBarSize={22} animationDuration={650}>
                  {radar.map((row) => (
                    <Cell key={row.skill} fill={scoreFill(row.score || null)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <EmptyChart label="No skill mix yet" />
        )}
      </Section>

      <Section
        title="Course progress"
        subtitle="Search a module, filter by status, then open the ones that need you."
        toolbar={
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
      >
        {loading && modules.length === 0 ? (
          <p className="text-[14px] text-[color:var(--t3)]">Loading course…</p>
        ) : modules.length === 0 ? (
          <EmptyChart label="No course assigned yet" />
        ) : filteredModules.length === 0 ? (
          <p className="py-10 text-center text-[14px] text-[color:var(--t3)]">No modules match that search.</p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4">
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
      </Section>

      <Section
        title="Training hub · report cards"
        subtitle="Find a scenario, filter by score, then open the report card."
        toolbar={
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
      >
        {voiceSessions.length === 0 ? (
          <EmptyChart label="No voice scenarios yet" />
        ) : filteredVoice.length === 0 ? (
          <p className="py-10 text-center text-[14px] text-[color:var(--t3)]">No scenarios match that search.</p>
        ) : (
          <>
            <div className="space-y-3">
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
      </Section>
    </div>
  );
}
