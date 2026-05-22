'use client';

import { useId, useMemo } from 'react';
import { BarChart3, Mic2, Target, TrendingUp } from 'lucide-react';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { cn } from '@/lib/utils';
import type { ObjectionAnalysis, SessionScores } from '@/types';

const BENCH = 72;

export type PerformanceAxis = {
  key: string;
  label: string;
  abbr: string;
  value: number;
  color: string;
  group: 'session' | 'voice' | 'outcome';
};

function clampScore(n: unknown, fallback: number): number {
  if (typeof n !== 'number' || Number.isNaN(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

type ScorePayload = {
  scores: SessionScores;
  objections?: ObjectionAnalysis;
  metrics?: Record<string, unknown>;
};

export function buildPerformanceAxes(scores: SessionScores, scoreData: ScorePayload | null): PerformanceAxis[] {
  const m = scoreData?.metrics as Record<string, unknown> | undefined;
  const audio = m?.audio_scores as Record<string, number> | undefined;
  const hasAudio =
    audio &&
    ['vocal_confidence', 'energy_enthusiasm', 'filler_words', 'pause_quality'].some(
      (k) => typeof audio[k] === 'number',
    );

  const vf = hasAudio ? clampScore(audio!.vocal_confidence, scores.tonality) : scores.tonality;
  const energy = hasAudio ? clampScore(audio!.energy_enthusiasm, scores.pacing) : scores.pacing;
  const clarity = hasAudio
    ? clampScore(audio!.filler_words, scores.tonality)
    : Math.round((scores.tonality + scores.pacing) / 2);
  const pause = hasAudio ? clampScore(audio!.pause_quality, scores.pacing) : scores.pacing;

  const objections = scoreData?.objections;
  let closePct = scores.objection_handling;
  if (objections && objections.total_raised > 0) {
    closePct = Math.round((objections.total_overcome / objections.total_raised) * 100);
  }

  return [
    { key: 'tonality',          label: 'Tonality & presence',   abbr: 'Tone',    value: clampScore(scores.tonality, 0),           color: '#3B82F6', group: 'session' },
    { key: 'pacing',            label: 'Pacing & flow',          abbr: 'Pace',    value: clampScore(scores.pacing, 0),             color: '#3B82F6', group: 'session' },
    { key: 'objection_handling',label: 'Objection handling',     abbr: 'Object.', value: clampScore(scores.objection_handling, 0), color: '#3B82F6', group: 'session' },
    { key: 'talk_listen_ratio', label: 'Listen balance',         abbr: 'Listen',  value: clampScore(scores.talk_listen_ratio, 0),  color: '#3B82F6', group: 'session' },
    { key: 'vocal_confidence',  label: 'Vocal confidence',       abbr: 'Voice',   value: vf,                                       color: '#0D9488', group: 'voice'   },
    { key: 'energy',            label: 'Energy & enthusiasm',    abbr: 'Energy',  value: energy,                                   color: '#0D9488', group: 'voice'   },
    { key: 'filler_words',      label: 'Verbal clarity',         abbr: 'Clarity', value: clarity,                                  color: '#0D9488', group: 'voice'   },
    { key: 'pause_quality',     label: 'Pause quality',          abbr: 'Pauses',  value: pause,                                    color: '#0D9488', group: 'voice'   },
    { key: 'objection_close',   label: 'Objections closed',      abbr: 'Closed',  value: clampScore(closePct, 0),                  color: '#888780', group: 'outcome' },
  ];
}

/* ─── Radar ──────────────────────────────────────────────────────────── */

function PerformanceRadar({
  axes,
  overall,
  tierColor,
  gradientId,
  strokeId,
}: {
  axes: PerformanceAxis[];
  overall: number;
  tierColor: string;
  gradientId: string;
  strokeId: string;
}) {
  const margin = 56;
  const inner = 360;
  const size = inner + 2 * margin;
  const cx = size / 2;
  const cy = size / 2;
  const R = 112;
  const labelR = R + 40;
  const n = Math.max(axes.length, 3);

  const angle = (i: number) => (Math.PI * 2 * i) / n - Math.PI / 2;
  const pt = (i: number, r: number) => ({
    x: cx + r * Math.cos(angle(i)),
    y: cy + r * Math.sin(angle(i)),
  });

  const ringPolygon = (pct: number) =>
    axes.map((_, i) => { const p = pt(i, (R * pct) / 100); return `${p.x},${p.y}`; }).join(' ');

  const scorePolygon = axes
    .map((a, i) => { const p = pt(i, R * Math.max((a.value ?? 0) / 100, 0.06)); return `${p.x},${p.y}`; })
    .join(' ');

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="mx-auto h-auto w-full max-w-[min(100%,440px)]"
      role="img"
      aria-label="Multi-axis performance radar chart"
    >
      <defs>
        <radialGradient id={gradientId} cx="50%" cy="45%" r="70%">
          <stop offset="0%"   stopColor="color-mix(in oklab, var(--blue) 30%, transparent)" />
          <stop offset="100%" stopColor="color-mix(in oklab, var(--blue) 5%, transparent)" />
        </radialGradient>
        <linearGradient id={strokeId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%"   stopColor="var(--blue)" stopOpacity="0.9" />
          <stop offset="100%" stopColor="var(--blue)" stopOpacity="0.6" />
        </linearGradient>
      </defs>

      {/* Ring fills */}
      {[20, 40, 60, 80, 100].map((r) => (
        <polygon
          key={r}
          points={ringPolygon(r)}
          fill={r === 100 ? 'color-mix(in oklab, var(--blue) 4%, transparent)' : 'none'}
          stroke="color-mix(in oklab, var(--line2) 60%, transparent)"
          strokeWidth={r === 100 ? 1 : 0.65}
          opacity={r === 100 ? 1 : 0.7}
        />
      ))}

      {/* Bench target ring */}
      <polygon
        points={ringPolygon(BENCH)}
        fill="none"
        stroke="color-mix(in oklab, var(--blue) 45%, var(--line2))"
        strokeWidth="1.25"
        strokeDasharray="6 5"
      />

      {/* Spokes */}
      {axes.map((_, i) => {
        const p = pt(i, R);
        return (
          <line
            key={i}
            x1={cx} y1={cy} x2={p.x} y2={p.y}
            stroke="color-mix(in oklab, var(--line2) 50%, transparent)"
            strokeWidth="0.75"
          />
        );
      })}

      {/* Score shape */}
      <polygon
        points={scorePolygon}
        fill={`url(#${gradientId})`}
        stroke={`url(#${strokeId})`}
        strokeWidth="2"
        strokeLinejoin="round"
      />

      {/* Data dots */}
      {axes.map((a, i) => {
        const p = pt(i, R * Math.max((a.value ?? 0) / 100, 0.06));
        return (
          <g key={a.key}>
            <circle cx={p.x} cy={p.y} r={7} fill={a.color} opacity={0.15} />
            <circle
              cx={p.x} cy={p.y} r={4}
              fill={a.color}
              stroke="color-mix(in oklab, var(--s3) 90%, transparent)"
              strokeWidth="1.5"
            />
          </g>
        );
      })}

      {/* Axis labels */}
      {axes.map((a, i) => {
        const p = pt(i, labelR);
        const anchor = p.x < cx - 12 ? 'end' : p.x > cx + 12 ? 'start' : 'middle';
        return (
          <g key={`lbl-${a.key}`}>
            <text x={p.x} y={p.y - 4} textAnchor={anchor} dominantBaseline="middle"
              fill="var(--t2)" fontSize="10" fontWeight="500">
              {a.abbr}
            </text>
            <text x={p.x} y={p.y + 8} textAnchor={anchor} dominantBaseline="middle"
              fill={a.color} fontSize="10" fontWeight="600">
              {a.value}
            </text>
          </g>
        );
      })}

      {/* Center hub */}
      <circle cx={cx} cy={cy} r={38}
        fill="color-mix(in oklab, var(--s3) 95%, transparent)"
        stroke="color-mix(in oklab, var(--line2) 70%, transparent)"
        strokeWidth="1"
      />
      <circle cx={cx} cy={cy} r={30} fill="none"
        stroke="color-mix(in oklab, var(--blue) 20%, transparent)"
        strokeWidth="1"
      />
      <text x={cx} y={cy - 4} textAnchor="middle" fontSize="26" fontWeight="600"
        fill={tierColor} letterSpacing="-1">
        {Math.round(overall)}
      </text>
      <text x={cx} y={cy + 14} textAnchor="middle" fontSize="8" fontWeight="500"
        letterSpacing="1.4" fill="var(--t2)">
        OVERALL
      </text>
    </svg>
  );
}

/* ─── KPI card ───────────────────────────────────────────────────────── */

function KpiCard({
  label,
  title,
  value,
  valueColor,
  icon: Icon,
}: {
  label: string;
  title: string;
  value: string | number;
  valueColor?: string;
  icon: typeof TrendingUp;
}) {
  return (
    <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3.5">
      <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
        <Icon className="size-3 shrink-0 text-[color:var(--blue)]" aria-hidden />
        {label}
      </p>
      <p className="mt-1.5 truncate text-[12px] text-[color:var(--t2)]" title={title}>
        {title}
      </p>
      <p
        className="mt-1 text-[22px] font-semibold leading-none tracking-tight tabular-nums text-[color:var(--t1)]"
        style={valueColor ? { color: valueColor } : undefined}
      >
        {value}
      </p>
    </div>
  );
}

/* ─── Score row ──────────────────────────────────────────────────────── */

function ScoreRow({ axis }: { axis: PerformanceAxis }) {
  const pct = Math.max(0, Math.min(100, axis.value));
  const aboveBench = axis.value >= BENCH;
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-[12px] text-[color:var(--t1)]" title={axis.label}>
          {axis.label}
        </span>
        <div className="flex shrink-0 items-center gap-2">
          {aboveBench ? (
            <span className="rounded-sm bg-[color:color-mix(in_oklab,var(--blue)_10%,transparent)] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[color:var(--blue)]">
              Above target
            </span>
          ) : (
            <span className="rounded-sm bg-[color:color-mix(in_oklab,var(--t1)_6%,transparent)] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[color:var(--t2)]">
              Below target
            </span>
          )}
          <span className="w-7 text-right text-[12px] font-semibold tabular-nums" style={{ color: axis.color }}>
            {axis.value}
          </span>
        </div>
      </div>
      <div className="relative h-1.5 overflow-hidden rounded-full bg-[color:var(--s2)]">
        {/* bench marker */}
        <div
          className="absolute top-0 h-full w-px bg-[color:var(--blue)] opacity-30"
          style={{ left: `${BENCH}%` }}
        />
        <div
          className="h-full rounded-full transition-[width] duration-500 ease-out"
          style={{ width: `${pct}%`, background: axis.color, opacity: 0.85 }}
        />
      </div>
    </div>
  );
}

/* ─── Score group ────────────────────────────────────────────────────── */

function ScoreGroup({ title, hint, axes }: { title: string; hint?: string; axes: PerformanceAxis[] }) {
  if (!axes.length) return null;
  return (
    <div className="space-y-3">
      <div className="border-b border-[color:var(--line2)] pb-2">
        <h4 className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[color:var(--t2)]">{title}</h4>
        {hint && <p className="mt-0.5 text-[11px] text-[color:var(--t2)]">{hint}</p>}
      </div>
      <div className="space-y-3">
        {axes.map((a) => <ScoreRow key={a.key} axis={a} />)}
      </div>
    </div>
  );
}

/* ─── Main export ────────────────────────────────────────────────────── */

export function PerformanceWebDetail({
  axes,
  overall,
  tierColor,
  objectionRaised = 0,
  objectionOvercome = 0,
  wpm,
  fillerCount,
  hasVoiceAi = false,
}: {
  axes: PerformanceAxis[];
  overall: number;
  tierColor: string;
  objectionRaised?: number;
  objectionOvercome?: number;
  wpm?: number;
  fillerCount?: number;
  hasVoiceAi?: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const gradientId = `perf-fill-${uid}`;
  const strokeId   = `perf-stroke-${uid}`;

  const sorted  = useMemo(() => [...axes].sort((a, b) => b.value - a.value), [axes]);
  const best    = sorted[0];
  const stretch = sorted[sorted.length - 1];
  const closePct = objectionRaised > 0
    ? Math.round((objectionOvercome / objectionRaised) * 100)
    : null;

  const sessionAxes = axes.filter((a) => a.group === 'session');
  const voiceAxes   = axes.filter((a) => a.group === 'voice');
  const outcomeAxes = axes.filter((a) => a.group === 'outcome');

  return (
    <div className="space-y-5">

      {/* ── KPI row ── */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          label="Strongest"
          title={best?.label ?? '—'}
          value={best?.value ?? '—'}
          valueColor={best?.color}
          icon={TrendingUp}
        />
        <KpiCard
          label="Stretch area"
          title={stretch?.label ?? '—'}
          value={stretch?.value ?? '—'}
          valueColor="color-mix(in oklab, var(--blue) 70%, var(--t1))"
          icon={Target}
        />
        <KpiCard
          label="Objections"
          title={
            objectionRaised > 0
              ? `${objectionOvercome} of ${objectionRaised} handled`
              : 'None tagged in transcript'
          }
          value={closePct !== null ? `${closePct}%` : '—'}
          icon={BarChart3}
        />
        <KpiCard
          label="Voice layer"
          title={
            hasVoiceAi
              ? typeof wpm === 'number' && wpm > 0
                ? `~${wpm} words / min`
                : 'From your recording'
              : 'Mirrors session scores'
          }
          value={
            hasVoiceAi && typeof fillerCount === 'number'
              ? `${fillerCount} fillers`
              : hasVoiceAi ? 'Active' : '—'
          }
          icon={Mic2}
        />
      </div>

      {/* ── Chart + breakdown ── */}
      <div className="grid gap-4 xl:grid-cols-[minmax(300px,1fr)_minmax(260px,0.9fr)] xl:items-start">

        {/* Radar panel */}
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'flex flex-col gap-5 px-5 py-6 sm:px-7 sm:py-8')}>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
              Performance web
            </p>
            <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--t2)]">
              Nine dimensions. Dashed ring = {BENCH} stretch goal.
            </p>
          </div>

          <PerformanceRadar
            axes={axes}
            overall={overall}
            tierColor={tierColor}
            gradientId={gradientId}
            strokeId={strokeId}
          />

          {/* Legend */}
          <div className="flex items-center justify-center gap-5 text-[11px] text-[color:var(--t2)]">
            <span className="inline-flex items-center gap-2">
              <span
                className="inline-block h-0 w-5 border-t border-dashed"
                style={{ borderColor: 'color-mix(in oklab, var(--blue) 50%, var(--line2))' }}
                aria-hidden
              />
              Stretch target
            </span>
            <span className="inline-flex items-center gap-2">
              <span
                className="inline-block size-2.5 rounded-[2px]"
                style={{
                  background: 'color-mix(in oklab, var(--blue) 35%, transparent)',
                  border: '1px solid var(--blue)',
                }}
                aria-hidden
              />
              Your session
            </span>
          </div>
        </div>

        {/* Breakdown panel */}
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'flex flex-col gap-5 px-5 py-6 sm:px-5 sm:py-6')}>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
              Dimension breakdown
            </p>
            <p className="mt-1 text-[12px] text-[color:var(--t2)]">
              Scores grouped by area, with target markers.
            </p>
          </div>

          <ScoreGroup title="Conversation" axes={sessionAxes} />
          <ScoreGroup
            title="Voice & delivery"
            hint={
              hasVoiceAi
                ? 'From your recording.'
                : 'Mirrors session scores until audio is available.'
            }
            axes={voiceAxes}
          />
          <ScoreGroup title="Outcomes" axes={outcomeAxes} />
        </div>
      </div>
    </div>
  );
}