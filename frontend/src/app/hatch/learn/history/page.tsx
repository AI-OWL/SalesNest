'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Clock, FileQuestion, Phone, ChevronRight, LayoutGrid } from 'lucide-react';
import { motion } from 'framer-motion';
import {
  getProgress,
  getModule,
  type ModuleSummary,
  type ModuleDetail,
  type ProgressOverview,
} from '@/features/hatch-learning/api';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { cn } from '@/lib/utils';
import { HatchLearnHistorySkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';

// ─── Constants ────────────────────────────────────────────────────────────────
const BRAND_SUBTLE = 'var(--sn-dash-brand-subtle)';
const BRAND_BORDER = 'var(--sn-dash-brand-border)';
const BRAND_TEXT = 'var(--sn-dash-text-brand)';

// ─── Helpers ──────────────────────────────────────────────────────────────────
function fmtTime(sec: number) {
  const m = Math.floor(sec / 60);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

function scoreClasses(score: number | null | undefined) {
  if (score == null) return { text: 'text-muted-foreground', bg: 'bg-muted/30' };
  if (score >= 80) return { text: 'text-emerald-400', bg: 'bg-emerald-500/10' };
  if (score >= 60) return { text: 'text-blue-400', bg: 'bg-blue-500/10' };
  return { text: 'text-red-400', bg: 'bg-red-500/10' };
}

function readActivityScore(detail: ModuleDetail | null): number | null {
  const raw = detail?.module_practice_progress;
  if (!raw || typeof raw !== 'object') return null;
  const value = (raw as Record<string, unknown>).activity_score;
  return typeof value === 'number' ? value : null;
}

// ─── Refactored Row ───────────────────────────────────────────────────────────
function RoomRow({
  summary,
  detail,
  index,
  loading,
}: {
  summary: ModuleSummary;
  detail: ModuleDetail | null;
  index: number;
  loading: boolean;
}) {
  const isDone = summary.progress_status === 'completed';
  const detailCompleted = Array.isArray(detail?.blocks_completed) ? detail.blocks_completed.length : 0;
  const detailTotal = Array.isArray(detail?.content_blocks) ? detail.content_blocks.length : 0;
  const completedBlocks = summary.blocks_completed > 0 ? summary.blocks_completed : detailCompleted;
  const totalBlocks = summary.blocks_total > 0 ? summary.blocks_total : detailTotal;
  const pct = isDone ? 100 : totalBlocks > 0 ? Math.round((completedBlocks / totalBlocks) * 100) : 0;
  
  const quizScore = detail?.assessment_quiz_score ?? summary.assessment_quiz_score;
  const voiceScore = detail?.milestone_call_score ?? null;
  const activityScore = readActivityScore(detail);

  return (
    <motion.div
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.03 }}
      className="group relative flex items-center justify-between bg-card/30 px-6 py-4 transition-all hover:bg-muted/20"
    >
      <div className="flex items-center gap-4 min-w-0 flex-1">
        <div className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-xs font-bold",
          isDone ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-400" : "border-border bg-background text-muted-foreground"
        )}>
          {isDone ? <CheckCircle2 className="h-4 w-4" /> : index + 1}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3">
            <h3 className="text-sm font-medium text-foreground truncate">{summary.title}</h3>
            {isDone && <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-500">Passed</span>}
          </div>
          <div className="mt-1 flex items-center gap-3 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {detail ? fmtTime(detail.time_spent_seconds) : '--'}</span>
            <span>•</span>
            <span>{pct}% progress</span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-6">
        <div className="flex gap-2">
          {summary.has_assessment_quiz && (
            <div className={cn("flex flex-col items-end px-3 py-1 rounded-md border border-border/50", scoreClasses(quizScore).bg)}>
              <span className="text-[9px] font-bold uppercase text-muted-foreground/70">Quiz</span>
              <span className={cn("text-xs font-bold tabular-nums", scoreClasses(quizScore).text)}>{quizScore ?? '--'}</span>
            </div>
          )}
          {summary.has_milestone_call && (
            <div className={cn("flex flex-col items-end px-3 py-1 rounded-md border border-border/50", scoreClasses(voiceScore).bg)}>
              <span className="text-[9px] font-bold uppercase text-muted-foreground/70">Voice</span>
              <span className={cn("text-xs font-bold tabular-nums", scoreClasses(voiceScore).text)}>{voiceScore ?? '--'}</span>
            </div>
          )}
          {activityScore != null && (
            <div className={cn("flex flex-col items-end px-3 py-1 rounded-md border border-border/50", scoreClasses(activityScore).bg)}>
              <span className="text-[9px] font-bold uppercase text-muted-foreground/70">Activity</span>
              <span className={cn("text-xs font-bold tabular-nums", scoreClasses(activityScore).text)}>{activityScore}</span>
            </div>
          )}
        </div>
        <Link href={`/hatch/learn/modules/${summary.id}`}>
          <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-1" />
        </Link>
      </div>
    </motion.div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────
export default function HatchLearnHistoryPage() {
  const [overview, setOverview] = useState<ProgressOverview | null>(null);
  const [details, setDetails] = useState<Record<string, ModuleDetail>>({});
  const [loadingDetails, setLoadingDetails] = useState<Record<string, boolean>>({});
  const [pageLoading, setPageLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setPageLoading(true);
      setPageError(null);
      const res = await getProgress();
      if (res.error) {
        setPageError(res.error);
      }
      if (res.data) {
        const modules = res.data.modules ?? [];
        setOverview(res.data);
        setLoadingDetails(
          modules.reduce<Record<string, boolean>>((acc, m) => {
            acc[m.id] = true;
            return acc;
          }, {}),
        );

        // Fetch details in the background so base history appears immediately.
        void Promise.allSettled(
          modules.map(async (m) => {
            const d = await getModule(m.id);
            if (d.data) {
              setDetails((prev) => ({ ...prev, [m.id]: d.data! }));
            }
            setLoadingDetails((prev) => ({ ...prev, [m.id]: false }));
          }),
        );

      }
      setPageLoading(false);
    })();
  }, []);

  if (pageLoading) return <HatchLearnDashboardShell><HatchLearnHistorySkeleton /></HatchLearnDashboardShell>;

  const sortedModules = [...(overview?.modules ?? [])].sort((a, b) => a.order_index - b.order_index);
  const quizScores = sortedModules.map(m => details[m.id]?.assessment_quiz_score ?? m.assessment_quiz_score).filter((s): s is number => s != null);
  const avgQuiz = quizScores.length ? Math.round(quizScores.reduce((a, b) => a + b, 0) / quizScores.length) : null;
  const activityScores = sortedModules
    .map((m) => readActivityScore(details[m.id] ?? null))
    .filter((s): s is number => s != null);
  const avgActivity = activityScores.length
    ? Math.round(activityScores.reduce((a, b) => a + b, 0) / activityScores.length)
    : null;
  const completedModules = sortedModules.filter((m) => m.progress_status === 'completed').length;

  return (
    <HatchLearnDashboardShell>
      <div className="mx-auto w-full max-w-5xl px-4 py-8 pb-24">
        {pageError && (
          <div className="mb-6 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            {pageError}
          </div>
        )}
        
        {/* Navigation */}
        <Link href="/hatch/learn" className="group mb-8 inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground">
          <div className="flex h-6 w-6 items-center justify-center rounded-full bg-muted group-hover:bg-accent"><ArrowLeft className="h-3.5 w-3.5" /></div>
          Back to Hub
        </Link>

        {/* Header Section */}
        <div className="mb-8 rounded-2xl border border-border bg-card/80 p-6 shadow-sm">
          <div className="mb-4 inline-flex rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em]" style={{ borderColor: BRAND_BORDER, color: BRAND_TEXT, backgroundColor: BRAND_SUBTLE }}>
            History & Scores
          </div>
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-foreground">Performance History</h1>
            <p className="mt-2 text-muted-foreground">{overview?.course_title || 'Sales Readiness Track'}</p>
          </div>
          
          <div className="flex items-center gap-4 rounded-xl border border-border bg-background/70 p-4">
             <div className="text-right">
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Overall Readiness</p>
                <p className="text-2xl font-bold text-foreground">{overview?.progress_percent}%</p>
             </div>
             <div className="h-10 w-px bg-border" />
             <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
                <LayoutGrid className="h-5 w-5" />
             </div>
          </div>
          </div>
        </div>

        {/* Aggregate Tiles */}
        <div className="mb-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <span className="flex items-center gap-2 text-xs font-semibold text-muted-foreground uppercase"><FileQuestion className="h-4 w-4" /> Average Quiz</span>
              <span className={cn("text-xs font-bold px-2 py-0.5 rounded-full", scoreClasses(avgQuiz).bg, scoreClasses(avgQuiz).text)}>
                {avgQuiz ? (avgQuiz >= 80 ? 'Elite' : 'Target') : 'No Data'}
              </span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-4xl font-bold text-foreground">{avgQuiz ?? '--'}</span>
              <span className="text-sm text-muted-foreground">/100</span>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <span className="flex items-center gap-2 text-xs font-semibold text-muted-foreground uppercase"><Phone className="h-4 w-4" /> Average Activity</span>
              <span className={cn("text-xs font-bold px-2 py-0.5 rounded-full", scoreClasses(avgActivity).bg, scoreClasses(avgActivity).text)}>
                {avgActivity ? (avgActivity >= 80 ? 'Strong' : 'Building') : 'No Data'}
              </span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-4xl font-bold text-foreground">{avgActivity ?? '--'}</span>
              <span className="text-sm text-muted-foreground">/100</span>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:col-span-2 lg:col-span-1">
            <div className="mb-4 flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-semibold uppercase text-muted-foreground">
                <CheckCircle2 className="h-4 w-4" /> Completion
              </span>
              <span className="rounded-full border px-2 py-0.5 text-xs font-semibold" style={{ borderColor: BRAND_BORDER, color: BRAND_TEXT, backgroundColor: BRAND_SUBTLE }}>
                Modules
              </span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-4xl font-bold text-foreground">{completedModules}</span>
              <span className="text-sm text-muted-foreground">/ {sortedModules.length}</span>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Completed modules in this course.
            </p>
          </div>
        </div>

        {/* Modules List */}
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
          <div className="flex items-center justify-between border-b border-border/60 px-6 py-3">
             <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">Room Breakdown</span>
             <span className="rounded-full border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">{sortedModules.length} Modules</span>
          </div>
          <div className="divide-y divide-border/40">
            {sortedModules.map((m, i) => (
              <RoomRow
                key={m.id}
                summary={m}
                detail={details[m.id] ?? null}
                index={i}
                loading={loadingDetails[m.id] ?? false}
              />
            ))}
          </div>
        </div>
      </div>
    </HatchLearnDashboardShell>
  );
}