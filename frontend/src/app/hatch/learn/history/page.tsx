'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, Mic, Sparkles } from 'lucide-react';
import { getProgress, type ProgressOverview } from '@/features/hatch-learning/api';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

function statusLabel(status: string): string {
  const s = status.toLowerCase();
  if (s === 'completed') return 'Completed';
  if (s === 'in_progress') return 'In progress';
  if (s === 'not_started') return 'Not started';
  return status.replace(/_/g, ' ');
}

export default function HatchLearnHistoryPage() {
  const [data, setData] = useState<ProgressOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      const res = await getProgress();
      if (cancelled) return;
      if (res.status === 404 || (res.error && res.error.includes('No active enrollment'))) {
        setData(null);
        setError(null);
      } else if (res.error || !res.data) {
        setError(res.error || 'Could not load progress');
        setData(null);
      } else {
        setData(res.data);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-6 text-center text-sm text-destructive">
        {error}
      </div>
    );
  }

  if (!data || data.total_modules === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border/80 bg-muted/20 p-10 text-center">
        <Sparkles className="mx-auto h-10 w-10 text-primary/80" aria-hidden />
        <p className="mt-4 text-lg font-semibold text-foreground">No learning history yet</p>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
          When you complete theory blocks, quizzes, and voice practice inside your assigned modules, your scores
          and milestones show up here for coaching conversations.
        </p>
        <Button asChild className="mt-6 rounded-xl">
          <Link href="/hatch/learn/training">Go to my training</Link>
        </Button>
      </div>
    );
  }

  const fmtTime = (sec: number) => {
    if (sec < 60) return `${sec}s`;
    const m = Math.floor(sec / 60);
    if (m < 60) return `${m} min`;
    const h = Math.floor(m / 60);
    return `${h}h ${m % 60}m`;
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-border/70 bg-card p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Course</p>
          <p className="mt-1 font-semibold text-foreground">{data.course_title}</p>
        </div>
        <div className="rounded-2xl border border-border/70 bg-card p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Overall progress</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">{Math.round(data.progress_percent)}%</p>
        </div>
        <div className="rounded-2xl border border-border/70 bg-card p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Time in curriculum</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">{fmtTime(data.total_time_spent_seconds)}</p>
        </div>
      </div>

      <div className="rounded-2xl border border-border/70 bg-card shadow-sm">
        <div className="border-b border-border/60 px-4 py-3 sm:px-5">
          <h2 className="text-sm font-semibold text-foreground">Modules & voice milestones</h2>
          <p className="text-xs text-muted-foreground">
            Theory progress, quizzes, and end-of-module voice sessions roll up here. Open a module to retry practice.
          </p>
        </div>
        <ul className="divide-y divide-border/60">
          {data.modules
            .slice()
            .sort((a, b) => a.order_index - b.order_index)
            .map((m) => (
              <li key={m.id} className="flex flex-col gap-2 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="min-w-0">
                  <p className="font-medium text-foreground">{m.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Blocks {m.blocks_completed}/{m.blocks_total} · {statusLabel(m.progress_status)}
                    {m.has_milestone_call ? (
                      <span className="ml-2 inline-flex items-center gap-1 text-primary">
                        <Mic className="h-3 w-3" aria-hidden />
                        Voice milestone
                      </span>
                    ) : null}
                  </p>
                </div>
                <Button asChild variant="outline" size="sm" className="shrink-0 rounded-xl">
                  <Link href={`/hatch/learn/modules/${m.id}`}>Open</Link>
                </Button>
              </li>
            ))}
        </ul>
      </div>
    </div>
  );
}
