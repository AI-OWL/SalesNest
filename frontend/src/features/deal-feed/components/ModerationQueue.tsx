'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isStaffRole } from '@/lib/auth/roles';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { moderateItem, moderationQueue } from '@/features/deal-feed/api';
import { FlockFrame, flockButtonClass } from '@/features/deal-feed/components/FlockFrame';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { flockCopy } from '@/lib/wording/flock';
import { cn } from '@/lib/utils';

export function ModerationQueue() {
  const role = useAuthRole();
  const queryClient = useQueryClient();
  const queue = useQuery({
    queryKey: ['flock', 'moderation'],
    queryFn: moderationQueue,
    enabled: role != null && isStaffRole(role),
  });
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const decide = useMutation({
    mutationFn: (input: { id: string; target: string; decision: 'approve' | 'reject' }) =>
      moderateItem(input.target, input.id, input.decision, (reasons[input.id] || '').trim()),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['flock', 'moderation'] });
      void queryClient.invalidateQueries({ queryKey: ['flock', 'drops'] });
    },
    onError: (err: Error) => setError(err.message),
  });

  return (
    <FlockFrame>
      <Link href="/flock" className="text-sm text-[color:var(--t2)]">
        {flockCopy.back}
      </Link>
      <h1 className="text-sn-xl font-bold text-[color:var(--t1)]">{flockCopy.moderation}</h1>
      {role && !isStaffRole(role) ? <p>{flockCopy.staffDenied}</p> : null}
      {queue.isLoading ? <p className="text-sm text-[color:var(--t2)]">{flockCopy.loading}</p> : null}
      {queue.isError ? <p className="text-sm">{flockCopy.loadError}</p> : null}
      {queue.data && queue.data.items.length === 0 ? (
        <p className="text-sm text-[color:var(--t2)]">{flockCopy.moderationEmpty}</p>
      ) : null}
      {error ? <p className="text-sm">{error}</p> : null}
      <div className="flex flex-col gap-4">
        {(queue.data?.items ?? []).map((item) => (
          <article key={`${item.target_type}-${item.id}`} className={cn(ENTERPRISE_SURFACE_STATIC, 'flex flex-col gap-3 p-4')}>
            <p className="text-sm text-[color:var(--t2)]">
              {item.author_name} · {item.dealership_name}
              {item.waiting_minutes != null ? ` · ${flockCopy.waiting(item.waiting_minutes)}` : ''}
            </p>
            <p className="whitespace-pre-wrap text-[color:var(--t1)]">{item.text}</p>
            <input
              value={reasons[item.id] ?? ''}
              onChange={(event) => setReasons((current) => ({ ...current, [item.id]: event.target.value }))}
              placeholder={flockCopy.moderationReason}
              className="rounded-lg border border-[color:var(--line)] bg-[color:var(--bg)] px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <button
                type="button"
                className={flockButtonClass()}
                onClick={() => decide.mutate({ id: item.id, target: item.target_type, decision: 'approve' })}
              >
                {flockCopy.moderationSend}
              </button>
              <button
                type="button"
                className={flockButtonClass()}
                onClick={() => decide.mutate({ id: item.id, target: item.target_type, decision: 'reject' })}
              >
                {flockCopy.moderationHold}
              </button>
            </div>
          </article>
        ))}
      </div>
    </FlockFrame>
  );
}
