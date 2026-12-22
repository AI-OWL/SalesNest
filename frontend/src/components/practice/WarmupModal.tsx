'use client';

import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { createPracticeSession, postPracticeLoginEvent } from '@/features/adaptive-review/api';
import { usePracticeSessionStore } from '@/store/practiceSessionStore';

const DISMISS_KEY = 'ar_warmup_dismissed_at';

export function WarmupModal() {
  const router = useRouter();
  const setSession = usePracticeSessionStore((s) => s.setSession);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('Welcome back — 2-minute warm-up?');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const dismissed = Number(localStorage.getItem(DISMISS_KEY) || 0);
      if (Date.now() - dismissed < 1000 * 60 * 60 * 12) return;
      const res = await postPracticeLoginEvent();
      if (cancelled || res.error || !res.data) return;
      if (res.data.suggested_session_kind === 'warmup') {
        setMessage(res.data.message || message);
        setOpen(true);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const start = useMutation({
    mutationFn: async () => {
      const res = await createPracticeSession({ kind: 'warmup' });
      if (res.error || !res.data) throw new Error(res.error || 'Failed');
      return res.data;
    },
    onSuccess: (session) => {
      setSession(session);
      setOpen(false);
      router.push(`/practice/session/${session.id}`);
    },
  });

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="warmup-title"
    >
      <div className="w-full max-w-md rounded-[14px] bg-[color:var(--s1)] p-5 shadow-lg">
        <h2 id="warmup-title" className="text-lg font-semibold text-[color:var(--t1)]">
          Welcome back
        </h2>
        <p className="mt-2 text-sn-sm text-[color:var(--t2)]">{message}</p>
        <div className="mt-5 flex gap-2">
          <button
            type="button"
            className="flex-1 rounded-[14px] bg-[color:var(--blue)] px-3 py-2.5 text-sn-sm font-medium text-[color:var(--bt)]"
            disabled={start.isPending}
            onClick={() => start.mutate()}
          >
            Start warm-up
          </button>
          <button
            type="button"
            className="rounded-[14px] px-3 py-2.5 text-sn-sm text-[color:var(--t2)] hover:bg-[color:var(--s3)]/50"
            onClick={() => {
              localStorage.setItem(DISMISS_KEY, String(Date.now()));
              setOpen(false);
            }}
          >
            Not now
          </button>
        </div>
      </div>
    </div>
  );
}
