'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { createPracticeSession, fetchPrerequisiteCheck } from '@/features/adaptive-review/api';
import { usePracticeSessionStore } from '@/store/practiceSessionStore';

type Props = { courseId: string };

export function PrerequisiteBanner({ courseId }: Props) {
  const router = useRouter();
  const setSession = usePracticeSessionStore((s) => s.setSession);
  const [skipped, setSkipped] = useState(false);
  const check = useQuery({
    queryKey: ['practice-prereq', courseId],
    queryFn: async () => {
      const res = await fetchPrerequisiteCheck(courseId);
      if (res.error || !res.data) return null;
      return res.data!;
    },
  });

  const start = useMutation({
    mutationFn: async () => {
      const res = await createPracticeSession({ kind: 'due_review', course_id: courseId });
      if (res.error || !res.data) throw new Error(res.error || 'Failed');
      return res.data;
    },
    onSuccess: (session) => {
      setSession(session);
      router.push(`/practice/session/${session.id}`);
    },
  });

  if (skipped || !check.data?.has_gaps) return null;

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-[color:var(--s2)] px-4 py-3">
      <p className="text-sn-sm text-[color:var(--t1)]">
        Quick refresher recommended ({check.data.estimated_minutes} min) —{' '}
        {check.data.gaps.length} prerequisite concept
        {check.data.gaps.length === 1 ? '' : 's'} look soft.
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          className="rounded-[10px] bg-[color:var(--blue)] px-3 py-1.5 text-sn-xs font-medium text-[color:var(--bt)]"
          disabled={start.isPending}
          onClick={() => start.mutate()}
        >
          Refresh now
        </button>
        <button
          type="button"
          className="rounded-[10px] px-3 py-1.5 text-sn-xs text-[color:var(--t3)] hover:bg-[color:var(--s3)]/50"
          onClick={() => setSkipped(true)}
        >
          Skip for now
        </button>
      </div>
    </div>
  );
}
