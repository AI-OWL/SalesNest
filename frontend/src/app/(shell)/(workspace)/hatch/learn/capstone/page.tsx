'use client';

import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useMutation } from '@tanstack/react-query';
import { ArrowLeft, Loader2, Mic, Sparkles, Target, BookOpen, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  getCapstoneEligibility,
  startCapstoneVoiceSession,
} from '@/features/hatch-learning/api';
import { cn } from '@/lib/utils';
import { HatchInlineQuerySkeleton } from '@/components/hatch/HatchFullPageSkeleton';

function HatchCapstoneInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const courseId = searchParams.get('course_id');
  const enrollmentId = searchParams.get('enrollment_id');
  const scope = { courseId, enrollmentId };

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['hatch-capstone-eligibility', courseId, enrollmentId],
    queryFn: async () => {
      const r = await getCapstoneEligibility(scope);
      if (r.error || !r.data) throw new Error(r.error || 'Failed to load');
      return r.data;
    },
  });

  const startCall = useMutation({
    mutationFn: async () => {
      const r = await startCapstoneVoiceSession(scope);
      if (r.error || !r.data?.session_id) throw new Error(r.error || 'Could not start session');
      return r.data;
    },
    onSuccess: (res) => {
      router.push(`/training/${res.session_id}?mode=hatch_capstone`);
    },
  });

  return (
    <div className="mx-auto max-w-3xl space-y-8 pb-16 pt-2">
      <button
        type="button"
        onClick={() => router.push('/home#rep-course-map')}
        className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to course
      </button>

      <div
        className={cn(
          'overflow-hidden rounded-3xl border p-6 shadow-xl sm:p-10',
          'border-[var(--sn-red-border)] bg-[var(--sn-red-soft)]',
          '',
        )}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--sn-red-border)] bg-[var(--sn-red-soft)] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--sn-red)]">
            <Sparkles className="h-3.5 w-3.5" />
            Final certification
          </span>
        </div>
        <h1 className="mt-4 text-3xl font-black tracking-tight text-foreground sm:text-4xl">
          Voice certification call
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          You are the <strong className="text-foreground">sales rep</strong>. Hatch plays a realistic{' '}
          <strong className="text-foreground">customer</strong> who knows the themes from your Hatch modules — so
          you can prove how you apply discovery, positioning, and objection handling on a live call.
        </p>

        <ul className="mt-6 space-y-3 text-sm text-foreground/90">
          <li className="flex gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            Same voice engine as Training Hub — full scoring and detailed report after you hang up.
          </li>
          <li className="flex gap-2">
            <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sn-red)]" />
            The buyer&apos;s lines reference your curriculum (summarized for the model — not a test of memorization).
          </li>
          <li className="flex gap-2">
            <Target className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            Aim for <strong>{data?.passing_score ?? 72}%+</strong> overall score to treat this run as a strong pass
            (same rubric as practice calls).
          </li>
        </ul>

        {isPending && <HatchInlineQuerySkeleton message="Checking your progress…" />}

        {error && (
          <div className="mt-8 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {(error as Error).message}
            <Button variant="outline" size="sm" className="ml-3" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        )}

        {data && !data.eligible && (
          <div className="mt-8 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-4 text-sm text-amber-100">
            <p className="font-semibold text-amber-50">Not quite ready</p>
            <p className="mt-1 text-amber-100/90">{data.reason}</p>
            <p className="mt-2 text-xs text-amber-200/80">
              Progress: {data.modules_completed_before_final} /{' '}
              {Math.max(1, data.total_modules > 1 ? data.total_modules - 1 : 1)} prerequisite module(s).
            </p>
          </div>
        )}

        {data?.digest_preview && (
          <div className="mt-8 rounded-2xl border border-white/10 bg-black/20 p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Curriculum snapshot</p>
            <p className="mt-2 max-h-40 overflow-y-auto text-xs leading-relaxed text-zinc-400">{data.digest_preview}</p>
          </div>
        )}

        <div className="mt-10 flex flex-wrap gap-3">
          <Button
            size="lg"
            disabled={!data?.eligible || startCall.isPending}
            className="rounded-full bg-[var(--sn-red)] px-8 font-bold text-white shadow-[0_10px_24px_-10px_rgba(45,212,191,0.55)] hover:bg-[var(--sn-red-hover)]"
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
                Start certification call
              </>
            )}
          </Button>
          <Button variant="outline" size="lg" className="rounded-full" onClick={() => router.push('/home#rep-course-map')}>
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function HatchCapstonePage() {
  return (
    <Suspense fallback={<HatchInlineQuerySkeleton message="Loading certification…" />}>
      <HatchCapstoneInner />
    </Suspense>
  );
}
