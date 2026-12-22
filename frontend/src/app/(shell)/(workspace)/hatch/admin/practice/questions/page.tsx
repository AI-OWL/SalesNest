'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchQuestionAnalytics, listAdminQuestions, patchAdminQuestion } from '@/features/adaptive-review/adminApi';

export default function AdminPracticeQuestionsPage() {
  const qc = useQueryClient();
  const queue = useQuery({
    queryKey: ['ar-admin-questions'],
    queryFn: async () => {
      const res = await listAdminQuestions('pending');
      if (res.error) throw new Error(res.error);
      return res.data || [];
    },
  });
  const analytics = useQuery({
    queryKey: ['ar-admin-analytics'],
    queryFn: async () => {
      const res = await fetchQuestionAnalytics();
      if (res.error) throw new Error(res.error);
      return res.data || [];
    },
  });

  const patch = useMutation({
    mutationFn: async (args: { id: string; review_status: string }) => {
      const res = await patchAdminQuestion(args.id, { review_status: args.review_status });
      if (res.error) throw new Error(res.error);
      return res.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ar-admin-questions'] }),
  });

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sn-inner-app">
      <header>
        <h1 className="text-2xl font-semibold text-[color:var(--t1)]">Question review</h1>
        <p className="text-sn-sm text-[color:var(--t2)]">
          Approve or reject LLM-generated practice items. Answer keys stay admin-only.
        </p>
      </header>

      {queue.isLoading && <div className="sn-skeleton-shimmer h-24 rounded-[14px]" />}
      {queue.isError && <p className="text-sn-sm text-[color:var(--r)]">Failed to load queue.</p>}

      <ul className="flex flex-col gap-3">
        {(queue.data || []).map((q) => (
          <li key={q.id} className="rounded-[14px] bg-[color:var(--s1)] p-4 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sn-xs text-[color:var(--t3)]">
                  {q.format} · {q.item_title}
                  {q.quality_score != null ? ` · quality ${q.quality_score.toFixed(2)}` : ''}
                </p>
                <p className="mt-1 text-sn-sm text-[color:var(--t1)]">{q.prompt}</p>
                <p className="mt-2 text-sn-xs text-[color:var(--t2)] line-clamp-3">{q.source_text}</p>
                {q.explanation && (
                  <p className="mt-2 text-sn-xs text-[color:var(--t3)]">Explanation: {q.explanation}</p>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="rounded-[10px] bg-[color:var(--g)] px-3 py-1.5 text-sn-xs font-medium text-[color:var(--gt)]"
                  disabled={patch.isPending}
                  onClick={() => patch.mutate({ id: q.id, review_status: 'approved' })}
                >
                  Approve
                </button>
                <button
                  type="button"
                  className="rounded-[10px] bg-[color:var(--s3)] px-3 py-1.5 text-sn-xs text-[color:var(--t1)] hover:bg-[color:var(--s4)]"
                  disabled={patch.isPending}
                  onClick={() => patch.mutate({ id: q.id, review_status: 'rejected' })}
                >
                  Reject
                </button>
              </div>
            </div>
          </li>
        ))}
        {queue.data?.length === 0 && (
          <li className="text-sn-sm text-[color:var(--t3)]">No pending questions.</li>
        )}
      </ul>

      <section className="flex flex-col gap-2">
        <h2 className="text-sn-sm font-medium text-[color:var(--t1)]">Question analytics</h2>
        <div className="overflow-x-auto rounded-[14px] bg-[color:var(--s1)]">
          <table className="w-full text-left text-sn-xs">
            <thead className="text-[color:var(--t3)]">
              <tr>
                <th className="px-3 py-2 font-medium">Format</th>
                <th className="px-3 py-2 font-medium">Prompt</th>
                <th className="px-3 py-2 font-medium">Attempts</th>
                <th className="px-3 py-2 font-medium">Accuracy</th>
                <th className="px-3 py-2 font-medium">Flag</th>
              </tr>
            </thead>
            <tbody>
              {(analytics.data || []).slice(0, 30).map((row) => (
                <tr key={row.id} className="border-t border-[color:var(--line2)]">
                  <td className="px-3 py-2 text-[color:var(--t2)]">{row.format}</td>
                  <td className="max-w-md truncate px-3 py-2 text-[color:var(--t1)]">{row.prompt}</td>
                  <td className="px-3 py-2 tabular-nums">{row.attempts}</td>
                  <td className="px-3 py-2 tabular-nums">{Math.round(row.accuracy * 100)}%</td>
                  <td className="px-3 py-2 text-[color:var(--a)]">{row.flag || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
