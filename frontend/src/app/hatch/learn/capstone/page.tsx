'use client';

import { useRouter } from 'next/navigation';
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

interface Eligibility {
  eligible: boolean;
  reason: string | null;
  passing_score: number;
  total_modules: number;
  modules_completed_before_final: number;
  last_module_title: string | null;
  digest_preview: string | null;
}

interface VoiceSessionRes {
  session_id: string;
  passing_score: number;
  message?: string;
}

export default function HatchCapstonePage() {
  const router = useRouter();

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['hatch-capstone-eligibility'],
    queryFn: async () => {
      const r = await authFetch<Eligibility>('/api/hatch/learn/capstone/eligibility');
      if (r.error || !r.data) throw new Error(r.error || 'Failed to load');
      return r.data;
    },
  });

  const startCall = useMutation({
    mutationFn: async () => {
      const r = await authFetch<VoiceSessionRes>('/api/hatch/learn/capstone/voice-session', {
        method: 'POST',
      });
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
        onClick={() => router.push('/hatch/learn')}
        className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to course
      </button>

      <div
        className={cn(
          'overflow-hidden rounded-3xl border p-6 shadow-xl sm:p-10',
          'border-violet-300/70 bg-gradient-to-br from-violet-50 via-card to-violet-100/40',
          'dark:border-violet-500/25 dark:bg-gradient-to-br dark:from-[#161c2c] dark:via-card dark:to-[#121826]',
        )}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-300 bg-violet-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-violet-800 dark:border-violet-400/30 dark:text-violet-200">
            <Sparkles className="h-3.5 w-3.5" />
            Final certification
          </span>
        </div>
        <h1 className="mt-4 text-3xl font-black tracking-tight text-foreground sm:text-4xl">
          Voice certification call
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          You are the <strong className="text-foreground">sales rep</strong>. The AI plays a realistic{' '}
          <strong className="text-foreground">customer</strong> who knows the themes from your Hatch modules — so
          you can prove how you apply discovery, positioning, and objection handling on a live call.
        </p>

        <ul className="mt-6 space-y-3 text-sm text-foreground/90">
          <li className="flex gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            Same voice engine as Training Hub — full scoring and detailed report after you hang up.
          </li>
          <li className="flex gap-2">
            <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
            The buyer&apos;s lines reference your curriculum (summarized for the model — not a test of memorization).
          </li>
          <li className="flex gap-2">
            <Target className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            Aim for <strong>{data?.passing_score ?? 72}%+</strong> overall score to treat this run as a strong pass
            (same rubric as practice calls).
          </li>
        </ul>

        {isPending && (
          <div className="mt-8 flex items-center gap-2 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
            Checking your progress…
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
            className="rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-8 font-bold text-white shadow-lg shadow-violet-900/30 hover:brightness-110"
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
          <Button variant="outline" size="lg" className="rounded-full" onClick={() => router.push('/hatch/learn')}>
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
}
