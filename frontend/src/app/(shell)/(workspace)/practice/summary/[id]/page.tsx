'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { completePracticeSession } from '@/features/adaptive-review/api';

export default function PracticeSummaryPage() {
  const params = useParams();
  const sessionId = String(params.id);

  const summary = useQuery({
    queryKey: ['practice-summary', sessionId],
    queryFn: async () => {
      const res = await completePracticeSession(sessionId);
      if (res.error || !res.data) throw new Error(res.error || 'Summary unavailable');
      return res.data;
    },
  });

  const data = summary.data;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-8 sn-inner-app">
      <h1 className="text-2xl font-semibold text-[color:var(--t1)]">Session complete</h1>
      {summary.isLoading && <div className="sn-skeleton-shimmer h-24 rounded-[14px]" />}
      {summary.isError && (
        <p className="text-sn-sm text-[color:var(--r)]">Couldn’t load summary.</p>
      )}
      {data && (
        <>
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: 'Accuracy', value: `${Math.round(data.accuracy * 100)}%` },
              { label: 'Strengthened', value: String(data.items_strengthened) },
              { label: 'XP', value: String(data.xp) },
            ].map((s) => (
              <div key={s.label} className="rounded-[14px] bg-[color:var(--s1)] px-3 py-3">
                <p className="text-sn-xs text-[color:var(--t3)]">{s.label}</p>
                <p className="tabular-nums text-lg text-[color:var(--t1)]">{s.value}</p>
              </div>
            ))}
          </div>

          {data.next_review_at && (
            <p className="text-sn-sm text-[color:var(--t2)]">
              Next suggested review:{' '}
              <span className="text-[color:var(--t1)]">
                {new Date(data.next_review_at).toLocaleString()}
              </span>
            </p>
          )}

          {data.items_to_revisit.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="text-sn-sm font-medium text-[color:var(--t1)]">Worth another look</h2>
              <ul className="flex flex-col gap-1">
                {data.items_to_revisit.map((item) => (
                  <li key={item.item_id} className="rounded-[10px] bg-[color:var(--s2)] px-3 py-2 text-sn-sm">
                    {item.lesson_path ? (
                      <Link href={item.lesson_path} className="text-[color:var(--blue)] hover:underline">
                        {item.title}
                      </Link>
                    ) : (
                      <span className="text-[color:var(--t1)]">{item.title}</span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <Link
            href="/practice"
            className="rounded-[14px] bg-[color:var(--blue)] px-4 py-3 text-center text-sn-sm font-medium text-[color:var(--bt)]"
          >
            Back to Practice Hub
          </Link>
        </>
      )}
    </div>
  );
}
