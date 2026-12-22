'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { useRouter } from 'next/navigation';
import { createPracticeSession, fetchConceptProgress, fetchPracticeHub } from '@/features/adaptive-review/api';
import { usePracticeSessionStore } from '@/store/practiceSessionStore';

const spring = { type: 'spring' as const, stiffness: 400, damping: 30 };

export default function PracticeHubPage() {
  const router = useRouter();
  const setSession = usePracticeSessionStore((s) => s.setSession);
  const hub = useQuery({ queryKey: ['practice-hub'], queryFn: async () => {
    const res = await fetchPracticeHub();
    if (res.error || !res.data) throw new Error(res.error || 'Failed to load practice hub');
    return res.data!;
  }});
  const concepts = useQuery({
    queryKey: ['practice-concepts'],
    queryFn: async () => {
      const res = await fetchConceptProgress();
      if (res.error || !res.data) return null;
      return res.data!;
    },
    enabled: Boolean(hub.data?.enabled),
  });

  const start = useMutation({
    mutationFn: async (kind: 'due_review' | 'mistakes' | 'warmup' | 'cross_course') => {
      const res = await createPracticeSession({ kind });
      if (res.error || !res.data) throw new Error(res.error || 'Could not start session');
      return res.data;
    },
    onSuccess: (session) => {
      setSession(session);
      router.push(`/practice/session/${session.id}`);
    },
  });

  const data = hub.data;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sn-inner-app">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-[color:var(--t1)]">Practice</h1>
        <p className="text-sn-sm text-[color:var(--t2)]">
          Short sessions that keep what you learned sticking — no shame, just reps.
        </p>
      </header>

      {hub.isLoading && (
        <div className="sn-skeleton-shimmer h-28 rounded-[14px] bg-[color:var(--s2)]" />
      )}

      {hub.isError && (
        <p className="text-sn-sm text-[color:var(--r)]">Couldn’t load practice. Retry in a moment.</p>
      )}

      {data && !data.enabled && (
        <div className="rounded-[14px] bg-[color:var(--s2)] px-5 py-4 text-sn-sm text-[color:var(--t2)]">
          Adaptive practice isn’t enabled for your workspace yet. Ask an admin to flip the feature flag.
        </div>
      )}

      {data?.enabled && (
        <>
          {data.backlog_estimate_days > 1 && (
            <p className="text-sn-sm text-[color:var(--a)]">
              Backlog: about {data.backlog_estimate_days} days to catch up — we’ll pace it with you.
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            {[
              {
                key: 'due_review' as const,
                title: 'Due reviews',
                count: data.due,
                blurb: `~${Math.max(3, Math.ceil(Math.min(data.due, 15) * 0.35))} min`,
              },
              {
                key: 'mistakes' as const,
                title: 'Mistakes',
                count: data.mistakes,
                blurb: 'Lock these in',
              },
              {
                key: 'cross_course' as const,
                title: 'Cross-course challenge',
                count: data.predicted_forgetting,
                blurb: 'Mix concepts',
              },
            ].map((card, i) => (
              <motion.button
                key={card.key}
                type="button"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ ...spring, delay: i * 0.04 }}
                disabled={start.isPending}
                onClick={() => start.mutate(card.key)}
                className="rounded-[14px] bg-[color:var(--s1)] px-5 py-4 text-left shadow-sm transition hover:bg-[color:var(--s3)]/40"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sn-sm font-medium text-[color:var(--t1)]">{card.title}</span>
                  <span className="tabular-nums text-lg text-[color:var(--t1)]">{card.count}</span>
                </div>
                <p className="mt-1 text-sn-xs text-[color:var(--t3)]">{card.blurb}</p>
              </motion.button>
            ))}

            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...spring, delay: 0.12 }}
              className="rounded-[14px] bg-[color:var(--s1)] px-5 py-4 shadow-sm"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sn-sm font-medium text-[color:var(--t1)]">Mastery tests</span>
                <span className="tabular-nums text-lg text-[color:var(--t1)]">
                  {data.mastery_tests_available}
                </span>
              </div>
              <p className="mt-1 text-sn-xs text-[color:var(--t3)]">
                Open a completed course to start a mastery test.
              </p>
            </motion.div>
          </div>

          {concepts.data && concepts.data.weak.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="text-sn-sm font-medium text-[color:var(--t1)]">Weak concepts</h2>
              <ul className="flex flex-col gap-1">
                {concepts.data.weak.slice(0, 6).map((c) => (
                  <li
                    key={c.concept_id}
                    className="flex items-center justify-between rounded-[10px] bg-[color:var(--s2)] px-3 py-2 text-sn-sm"
                  >
                    <span className="text-[color:var(--t1)]">{c.name}</span>
                    <span className="tabular-nums text-[color:var(--t3)]">
                      {Math.round(c.mastery * 100)}%
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {start.isError && (
            <p className="text-sn-sm text-[color:var(--r)]">
              {(start.error as Error)?.message || 'Could not start session'}
            </p>
          )}
        </>
      )}
    </div>
  );
}
