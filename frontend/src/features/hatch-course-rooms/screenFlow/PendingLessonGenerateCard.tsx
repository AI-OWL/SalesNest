'use client';

import { useCallback, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { generateHatchBlockContent } from '@/lib/library/courseAdminApi';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';

const fontApp = 'var(--font-app)';

/**
 * Shown on placeholder / empty lessons so admins can regenerate just this screen.
 */
export function PendingLessonGenerateCard({
  courseId,
  moduleId,
  blockId,
  title,
  onGenerated,
  className,
  showGenerateButton = true,
}: {
  courseId?: string | null;
  moduleId?: string | null;
  blockId?: string | null;
  title?: string | null;
  onGenerated?: () => void | Promise<void>;
  className?: string;
  /** False in learner / review-as-learner views — even for admins. */
  showGenerateButton?: boolean;
}) {
  const canManage = useAuthStore((s) => s.role !== 'salesrep');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canGenerate = Boolean(
    showGenerateButton && canManage && courseId && moduleId && blockId,
  );

  const handleGenerate = useCallback(async () => {
    if (!courseId || !moduleId || !blockId || busy) return;
    setBusy(true);
    setError(null);
    const res = await generateHatchBlockContent(courseId, moduleId, blockId);
    if (!res.ok) {
      setError(res.error || 'Could not generate this lesson.');
      setBusy(false);
      return;
    }
    try {
      await onGenerated?.();
    } finally {
      setBusy(false);
    }
  }, [busy, blockId, courseId, moduleId, onGenerated]);

  if (!canGenerate) {
    return (
      <div
        className={cn(
          'mt-8 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-5 py-5',
          className,
        )}
        style={{ fontFamily: fontApp }}
      >
        <p className="text-sm leading-relaxed text-[color:var(--t2)]">
          This lesson is still being prepared. Ask an admin to generate content for this
          screen.
        </p>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'mt-8 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-5 py-5',
        className,
      )}
      style={{ fontFamily: fontApp }}
      data-pending-lesson-generate
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t2)]">
        Content missing
      </p>
      <p className="mt-2 text-sm leading-relaxed text-[color:var(--t1)]">
        {title
          ? `“${title}” doesn’t have real lesson content yet — only a placeholder.`
          : 'This screen doesn’t have real lesson content yet — only a placeholder.'}
      </p>
      <button
        type="button"
        onClick={() => void handleGenerate()}
        disabled={busy}
        className={cn(
          'mt-4 inline-flex h-10 items-center gap-2 rounded-xl px-4 text-[13px] font-semibold',
          'bg-[color:var(--blue)] text-white transition-opacity',
          busy ? 'opacity-70' : 'hover:opacity-90',
        )}
      >
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        {busy ? 'Generating this lesson…' : 'Generate this lesson'}
      </button>
      {error ? (
        <p className="mt-2 text-sm text-red-500" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
