'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, History, Loader2, Sparkles, TrendingUp } from 'lucide-react';
import { getProgress, type ProgressOverview } from '@/features/hatch-learning/api';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api/authFetch';
import { useAuthStore } from '@/store/authStore';

interface FlashLearningResponse {
  headline: string;
  coaching_points: { module: string; point: string }[];
  next_module: string;
}

function FlashLearningCard() {
  const role = useAuthStore((s) => s.role);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<FlashLearningResponse | null>(null);

  if (role !== 'salesrep') {
    return null;
  }

  const chips = [
    'Handling price objections',
    'Opening a cold call',
    'Closing a hesitant buyer',
  ] as const;

  const onPrep = async () => {
    const q = query.trim();
    if (!q) {
      setError('Describe your situation first.');
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    const res = await api.post<FlashLearningResponse>('/api/hatch/flash-learning', { query: q });
    setLoading(false);
    if (res.error || !res.data) {
      setError(res.error || 'Something went wrong. Try again.');
      return;
    }
    setResult(res.data);
  };

  return (
    <section
      className={cn(
        'rounded-2xl border p-5 shadow-sm sm:p-6',
        'border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)]',
        'dark:border-[rgba(255,255,255,0.08)] dark:bg-[rgba(255,255,255,0.02)]',
      )}
    >
      <p
        className="text-[10px] font-bold uppercase tracking-[0.2em]"
        style={{ color: 'var(--sn-red, rgb(var(--sn-brand-red-rgb)))' }}
      >
        ⚡ Flash learning
      </p>
      <h2 className="mt-2 text-lg font-semibold tracking-tight text-foreground sm:text-xl">Prep for your next call</h2>
      <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
        Describe your situation and get instant coaching pulled from your training
      </p>

      <Textarea
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="e.g. I have a call with a CFO in 10 min who's skeptical about ROI..."
        className="mt-4 min-h-[100px] rounded-xl border-[rgba(255,255,255,0.08)] bg-background/80 text-foreground placeholder:text-muted-foreground"
        disabled={loading}
      />

      <div className="mt-3 flex flex-wrap gap-2">
        {chips.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setQuery(c)}
            className="rounded-full border border-border/80 bg-muted/40 px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted dark:border-white/10 dark:bg-white/5"
          >
            {c}
          </button>
        ))}
      </div>

      <Button
        type="button"
        className="mt-4 w-full rounded-xl sm:w-auto"
        style={{ background: 'var(--sn-red, rgb(var(--sn-brand-red-rgb)))' }}
        onClick={onPrep}
        disabled={loading}
      >
        {loading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
            Preparing…
          </>
        ) : (
          'Prep me'
        )}
      </Button>

      {error && (
        <p className="mt-3 text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      {result && (
        <div className="mt-6 space-y-4 border-t border-white/10 pt-6">
          <p className="text-base font-semibold text-foreground">{result.headline}</p>
          <ul className="space-y-3 text-sm text-muted-foreground">
            {result.coaching_points.map((cp, i) => (
              <li key={i} className="leading-relaxed">
                <span className="font-semibold text-foreground">From {cp.module}: </span>
                {cp.point}
              </li>
            ))}
          </ul>
          <div className="rounded-xl border border-[rgba(255,255,255,0.08)] bg-muted/20 p-4 dark:bg-black/20">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Next module to strengthen this skill</p>
            <p className="mt-1 text-sm font-medium text-foreground">{result.next_module}</p>
          </div>
        </div>
      )}
    </section>
  );
}

export default function HatchLearnOverviewPage() {
  const [progress, setProgress] = useState<ProgressOverview | null>(null);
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
        setProgress(null);
        setError(null);
      } else if (res.error) {
        setError(res.error);
        setProgress(null);
      } else {
        setProgress(res.data);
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

  const pct = progress ? Math.round(progress.progress_percent) : 0;
  const hasCourse = Boolean(progress && progress.total_modules > 0);

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Your learning hub</h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
          Track how you are growing through the curriculum your organization assigned. Theory, quizzes, and voice
          sessions with the AI coach build toward the same goals your manager sees on Team Progress.
        </p>
      </header>

      {!hasCourse ? (
        <div
          className={cn(
            'rounded-2xl border border-dashed border-border/80 bg-gradient-to-b from-muted/40 to-transparent p-10 text-center',
            'dark:from-muted/20',
          )}
        >
          <Sparkles className="mx-auto h-10 w-10 text-primary" aria-hidden />
          <p className="mt-4 text-lg font-semibold text-foreground">No modules assigned yet</p>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-muted-foreground">
            Hatch training is assigned by your organization&apos;s owner or admin. When they publish a course and
            enroll your account, your modules will appear under <strong className="text-foreground">My training</strong>.
          </p>
          <p className="mx-auto mt-3 max-w-lg text-xs text-muted-foreground">
            Still waiting? Ask your manager to confirm you were invited with Hatch access and that the course is
            published for your team.
          </p>
        </div>
      ) : (
        <>
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm lg:col-span-2">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
                <TrendingUp className="h-5 w-5" aria-hidden />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Active course</p>
                <p className="mt-1 text-lg font-semibold text-foreground">{progress!.course_title}</p>
                <p className="mt-3 text-sm text-muted-foreground">
                  {progress!.completed_modules} of {progress!.total_modules} modules completed ·{' '}
                  <span className="font-semibold text-foreground">{pct}%</span> overall
                </p>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-primary to-fuchsia-500 transition-all"
                    style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-border/70 bg-gradient-to-br from-violet-500/10 via-card to-card p-5 shadow-sm dark:from-violet-500/15">
            <div className="flex items-center gap-2 text-violet-700 dark:text-violet-200">
              <Sparkles className="h-5 w-5" aria-hidden />
              <p className="text-sm font-semibold">AI coaching</p>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Voice practice adapts to the module you just studied. Stronger debriefs show up in History after each
              milestone call.
            </p>
          </div>
        </div>

        <FlashLearningCard />
        </>
      )}

      <div className="flex flex-wrap gap-3">
        <Button asChild className="rounded-xl">
          <Link href="/hatch/learn/training">
            <BookOpen className="mr-2 h-4 w-4" aria-hidden />
            My training
            <ArrowRight className="ml-2 h-4 w-4 opacity-80" aria-hidden />
          </Link>
        </Button>
        <Button asChild variant="outline" className="rounded-xl">
          <Link href="/hatch/learn/history">
            <History className="mr-2 h-4 w-4" aria-hidden />
            History & performance
          </Link>
        </Button>
      </div>
    </div>
  );
}
