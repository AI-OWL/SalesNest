'use client';

import { useCallback, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { generateHatchBlockContent } from '@/lib/library/courseAdminApi';
import { lessonContentNeedsGeneration } from '@/features/hatch-course/lib/moduleContentComplete';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';
import {
  getCachedLibraryCourse,
  setCachedLibraryCourse,
} from '@/lib/library/courseLessonNavCache';
import {
  HATCH_GENERATE_LOG,
  hatchGenerateLog,
  summarizeLessonContent,
} from '@/lib/hatch/hatchGenerateDebug';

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
    console.log('[hatch-generate] 1️⃣ button click', {
      courseId,
      moduleId,
      blockId,
      title,
      busy,
      canGenerate,
      showGenerateButton,
      canManage,
      hasOnGenerated: Boolean(onGenerated),
    });
    if (!courseId || !moduleId || !blockId || busy) {
      console.warn('[hatch-generate] 1️⃣ skipped — missing ids or already busy', {
        courseId,
        moduleId,
        blockId,
        busy,
      });
      hatchGenerateLog('generate-card skipped', {
        courseId,
        moduleId,
        blockId,
        busy,
        canGenerate,
        showGenerateButton,
        canManage,
      });
      return;
    }
    hatchGenerateLog('generate-card click', { courseId, moduleId, blockId, title });
    setBusy(true);
    setError(null);
    console.log('[hatch-generate] 2️⃣ calling API…');
    const res = await generateHatchBlockContent(courseId, moduleId, blockId);
    console.log('[hatch-generate] 3️⃣ API returned', {
      ok: res.ok,
      error: res.error,
      moduleCount: res.modules?.length ?? 0,
    });
    hatchGenerateLog('generate-card api result', {
      ok: res.ok,
      error: res.error,
      moduleCount: res.modules?.length ?? 0,
    });
    if (!res.ok) {
      console.error('[hatch-generate] 3️⃣ API failed', res.error);
      console.error(HATCH_GENERATE_LOG, 'generate-card API failed', res.error);
      setError(res.error || 'Could not generate this lesson.');
      setBusy(false);
      return;
    }
    if (res.modules?.length) {
      const cached = getCachedLibraryCourse(courseId);
      hatchGenerateLog('generate-card cache before merge', { hadCache: Boolean(cached) });
      if (cached) {
        const byId = new Map(res.modules.map((m) => [m.id, m]));
        setCachedLibraryCourse(courseId, {
          ...cached,
          modules: cached.modules.map((m) => {
            const next = byId.get(m.id);
            return next
              ? {
                  ...m,
                  ...next,
                  content_blocks: m.content_blocks.map((block) => {
                    const nb = next.content_blocks?.find((b) => b.id === block.id);
                    return nb ? { ...block, content: nb.content ?? block.content } : block;
                  }),
                }
              : m;
          }),
        });
        console.log('[hatch-generate] 4️⃣ merged into library cache');
      } else {
        console.log('[hatch-generate] 4️⃣ no library cache to merge');
      }
      const generated = res.modules
        .flatMap((m) => m.content_blocks ?? [])
        .find((b) => b.id === blockId);
      hatchGenerateLog('generate-card returned block', {
        found: Boolean(generated),
        ...summarizeLessonContent(generated?.content),
      });
      if (generated) {
        const content = generated.content;
        const keys =
          content && typeof content === 'object' && !Array.isArray(content)
            ? Object.keys(content as object)
            : [];
        console.log('[hatch-generate] 5️⃣ generated block content', {
          blockId,
          found: true,
          keys,
          hasColumns: keys.includes('columns'),
          hasCards: keys.includes('cards'),
          hasMoments: keys.includes('moments'),
          needsGeneration: lessonContentNeedsGeneration(content),
          columnSample: Array.isArray((content as { columns?: unknown })?.columns)
            ? ((content as { columns: unknown[] }).columns[0] ?? null)
            : null,
          cardSample: Array.isArray((content as { cards?: unknown })?.cards)
            ? ((content as { cards: unknown[] }).cards[0] ?? null)
            : null,
          preview: summarizeLessonContent(content).preview,
        });
      } else {
        console.warn('[hatch-generate] 5️⃣ block not found in response modules', {
          blockId,
          moduleIds: res.modules.map((m) => m.id),
          blockIds: res.modules.flatMap((m) => (m.content_blocks ?? []).map((b) => b.id)),
        });
      }
      if (generated && lessonContentNeedsGeneration(generated.content)) {
        console.warn(HATCH_GENERATE_LOG, 'API said ok but payload still looks empty');
        setError('Generation finished, but this lesson still has no displayable content. Try again.');
        setBusy(false);
        return;
      }
    } else {
      console.warn('[hatch-generate] 5️⃣ API ok but no modules in response');
      console.warn(HATCH_GENERATE_LOG, 'API ok but no modules in response');
    }
    try {
      console.log('[hatch-generate] 6️⃣ calling onGenerated refresh…');
      hatchGenerateLog('generate-card calling onGenerated');
      await onGenerated?.();
      console.log('[hatch-generate] 7️⃣ onGenerated done — UI should re-render with new content');
      hatchGenerateLog('generate-card onGenerated done');
    } catch (err) {
      console.error('[hatch-generate] 7️⃣ onGenerated threw', err);
      console.error(HATCH_GENERATE_LOG, 'onGenerated threw', err);
      setError('Generated, but the screen failed to refresh.');
    } finally {
      setBusy(false);
      console.log('[hatch-generate] 8️⃣ busy=false');
    }
  }, [busy, blockId, canGenerate, canManage, courseId, moduleId, onGenerated, showGenerateButton, title]);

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
