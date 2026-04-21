'use client';

import { Suspense } from 'react';
import { useRouter, useParams, useSearchParams } from 'next/navigation';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  ArrowLeft,
  Loader2,
  Mic,
  Sparkles,
  Target,
  BookOpen,
  CheckCircle2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { authFetch } from '@/lib/api/authFetch';
import { cn } from '@/lib/utils';

interface AssessmentStatus {
  completed: boolean;
  best_score: number | null;
  session_id: string | null;
}

interface VoiceSessionRes {
  session_id: string;
  module_title: string;
  passing_score: number;
}

function HatchModuleAssessmentPageInner() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const moduleId = params.moduleId as string;
  const rawTitle = searchParams.get('title');
  const moduleTitle = rawTitle ? decodeURIComponent(rawTitle) : 'Module';
  const done = searchParams.get('done') === 'true';

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['hatch-module-assessment-status', moduleId],
    queryFn: async () => {
      const r = await authFetch<AssessmentStatus>(
        `/api/hatch/learn/modules/${moduleId}/assessment-status`,
      );
      if (r.error || !r.data) throw new Error(r.error || 'Failed to load');
      return r.data;
    },
    enabled: !done && Boolean(moduleId),
  });

  const startCall = useMutation({
    mutationFn: async () => {
      const r = await authFetch<VoiceSessionRes>(
        `/api/hatch/learn/modules/${moduleId}/voice-session`,
        { method: 'POST' },
      );
      if (r.error || !r.data?.session_id) throw new Error(r.error || 'Could not start session');
      return r.data;
    },
    onSuccess: (res) => {
      const returnTo = encodeURIComponent(
        `/hatch/learn/modules/${moduleId}/assessment?done=true`,
      );
      router.push(
        `/training/${res.session_id}?mode=hatch_module_assessment&module_id=${encodeURIComponent(moduleId)}&return_to=${returnTo}`,
      );
    },
  });

  if (done) {
    return (
      <div className="mx-auto max-w-3xl space-y-8 pb-16 pt-2">
        <button
          type="button"
          onClick={() => router.push(`/hatch/learn/modules/${moduleId}`)}
          className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to module
        </button>

        <div
          className={cn(
            'overflow-hidden rounded-3xl border p-6 shadow-xl sm:p-10',
            'border-[var(--sn-red-border)] bg-[var(--sn-red-soft)]',
          )}
        >
          <div className="flex flex-col items-center text-center">
            <CheckCircle2 className="h-16 w-16 text-emerald-400" />
            <h1 className="mt-6 text-2xl font-black tracking-tight text-foreground sm:text-3xl">
              Assessment complete
            </h1>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
              Your scored report will appear in History like other training calls. You can replay
              this assessment anytime from the module screen.
            </p>
            <Button
              size="lg"
              className="mt-10 rounded-full bg-[var(--sn-red)] px-8 font-bold text-white shadow-[0_10px_24px_-10px_rgba(99,102,241,0.55)] hover:bg-[var(--sn-red-hover)]"
              onClick={() => router.push(`/hatch/learn/modules/${moduleId}`)}
            >
              Complete module →
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8 pb-16 pt-2">
      <button
        type="button"
        onClick={() => router.push(`/hatch/learn/modules/${moduleId}`)}
        className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to module
      </button>

      <div
        className={cn(
          'overflow-hidden rounded-3xl border p-6 shadow-xl sm:p-10',
          'border-[var(--sn-red-border)] bg-[var(--sn-red-soft)]',
        )}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--sn-red-border)] bg-[var(--sn-red-soft)] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--sn-red)]">
            <Sparkles className="h-3.5 w-3.5" />
            Module assessment
          </span>
        </div>
        <h1 className="mt-4 text-3xl font-black tracking-tight text-foreground sm:text-4xl">
          Voice assessment — {moduleTitle}
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          The AI plays a <strong className="text-foreground">prospect</strong> grounded in this
          module&apos;s topics — apply what you just learned in a realistic conversation.
        </p>

        <ul className="mt-6 space-y-3 text-sm text-foreground/90">
          <li className="flex gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            Same voice engine as Training Hub — full scoring and detailed report after you hang up.
          </li>
          <li className="flex gap-2">
            <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sn-red)]" />
            Questions and pushback are grounded in the skills from this module.
          </li>
          <li className="flex gap-2">
            <Target className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            Aim for <strong>65%+</strong> overall score to treat this run as a strong pass (same
            rubric as practice calls).
          </li>
        </ul>

        {isPending && (
          <div className="mt-8 flex items-center gap-2 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
            Loading assessment status…
          </div>
        )}

        {error && (
          <div className="mt-8 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {(error as Error).message}
            <Button variant="outline" size="sm" className="ml-3" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        )}

        {data?.completed && (
          <div className="mt-8 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-4 text-sm text-emerald-100">
            <p className="font-semibold text-emerald-50">Previous assessment</p>
            {data.best_score != null ? (
              <p className="mt-1 text-emerald-100/90">Your best score so far: {data.best_score}%</p>
            ) : (
              <p className="mt-1 text-emerald-100/90">
                You have an assessment on file — finish a call to see your score here.
              </p>
            )}
          </div>
        )}

        <div className="mt-10 flex flex-col gap-3">
          <div className="flex flex-wrap gap-3">
            <Button
              size="lg"
              disabled={startCall.isPending}
              className="rounded-full bg-[var(--sn-red)] px-8 font-bold text-white shadow-[0_10px_24px_-10px_rgba(99,102,241,0.55)] hover:bg-[var(--sn-red-hover)]"
              onClick={() => startCall.mutate()}
            >
              {startCall.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Starting…
                </>
              ) : (
                <>
                  <Mic className="mr-2 h-4 w-4" />
                  Start voice assessment
                </>
              )}
            </Button>
          </div>
          <button
            type="button"
            onClick={() => router.push(`/hatch/learn/modules/${moduleId}`)}
            className="self-start text-left text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            Skip — continue without assessment →
          </button>
        </div>
      </div>
    </div>
  );
}

export default function HatchModuleAssessmentPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <HatchModuleAssessmentPageInner />
    </Suspense>
  );
}
