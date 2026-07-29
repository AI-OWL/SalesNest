'use client';

/**
 * SANDBOX / TEST — isolated lesson voice + layout playground.
 * Renders TutorReadShell against local mock content only (no course/org DB).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TutorReadShell } from '@/features/hatch-course-rooms/screenFlow/tutorShell/TutorReadShell';
import { ActionBar } from '@/features/hatch-course-rooms/screenFlow/components/ActionBar';
import { normalizeReadPayload } from '@/features/hatch-course-rooms/screenFlow/normalizeReadPayload';
import { SANDBOX_LESSONS, SANDBOX_MODULE_ID } from './mockContent';

type TutorNavHandlers = {
  onContinue: () => 'consumed' | 'done';
  onBack: () => 'consumed' | 'done';
};

export function LessonVoiceSandbox() {
  const [lessonIndex, setLessonIndex] = useState(0);
  const [doneBanner, setDoneBanner] = useState(false);
  const tutorNavRef = useRef<TutorNavHandlers | null>(null);

  const lesson = SANDBOX_LESSONS[Math.min(lessonIndex, SANDBOX_LESSONS.length - 1)];

  const payload = useMemo(
    () =>
      normalizeReadPayload(lesson.blockType, lesson.rawContent, {
        blockTitle: String(lesson.rawContent.title || lesson.label),
      }),
    [lesson],
  );

  const registerTutorNav = useCallback((handlers: TutorNavHandlers | null) => {
    tutorNavRef.current = handlers;
  }, []);

  useEffect(() => {
    setDoneBanner(false);
  }, [lesson.id]);

  const handleContinue = useCallback(() => {
    if (doneBanner) {
      setDoneBanner(false);
      setLessonIndex(0);
      return;
    }

    const result = tutorNavRef.current?.onContinue() ?? 'done';
    if (result === 'consumed') return;

    if (lessonIndex < SANDBOX_LESSONS.length - 1) {
      setLessonIndex((i) => i + 1);
      return;
    }
    setDoneBanner(true);
  }, [doneBanner, lessonIndex]);

  const handleBack = useCallback(() => {
    setDoneBanner(false);
    const result = tutorNavRef.current?.onBack() ?? 'done';
    if (result === 'consumed') return;

    if (lessonIndex > 0) {
      setLessonIndex((i) => i - 1);
    }
  }, [lessonIndex]);

  return (
    <div
      className="relative flex min-h-screen flex-col bg-[color:var(--bg)] text-[color:var(--t1)]"
      data-sandbox="lesson-voice"
      data-sandbox-module={SANDBOX_MODULE_ID}
    >
      <header className="sticky top-0 z-50 border-b border-amber-500/40 bg-amber-500/15 px-4 py-3 backdrop-blur-sm">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-amber-800 dark:text-amber-200">
              Sandbox / Test — not real course content
            </p>
            <p className="mt-0.5 text-sm text-[color:var(--t2)]">
              Local mock only · no org · no module_id · not salesnest_new_hire
            </p>
          </div>
          <span className="rounded-md border border-amber-600/50 bg-amber-500/20 px-2.5 py-1 text-xs font-bold tracking-wide text-amber-900 dark:text-amber-100">
            SANDBOX
          </span>
        </div>
      </header>

      <div className="mx-auto w-full max-w-4xl px-4 pt-4">
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-[color:var(--t2)]">Sandbox lesson</span>
          <select
            className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 text-[color:var(--t1)]"
            value={lessonIndex}
            onChange={(e) => setLessonIndex(Number(e.target.value))}
          >
            {SANDBOX_LESSONS.map((l, i) => (
              <option key={l.id} value={i}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <main className="flex flex-1 flex-col pb-28">
        <TutorReadShell
          key={lesson.id}
          payload={payload}
          rawContent={lesson.rawContent}
          blockType={lesson.blockType}
          blockTitle={String(lesson.rawContent.title || lesson.label)}
          /* Local XP namespace only — omit blockId so TutorChat (API) never mounts */
          moduleId={SANDBOX_MODULE_ID}
          onComplete={() => {}}
          onRegisterTutorNav={registerTutorNav}
          variant="learner"
        />

        {doneBanner ? (
          <p className="mx-auto mt-2 max-w-4xl px-6 text-center text-sm text-[color:var(--t2)]">
            End of sandbox lessons — edit{' '}
            <code className="rounded bg-[color:var(--s2)] px-1.5 py-0.5 text-[12px]">
              lesson-voice-sandbox/mockContent.ts
            </code>{' '}
            to iterate on copy.
          </p>
        ) : null}
      </main>

      <ActionBar
        onContinue={handleContinue}
        onBack={handleBack}
        showBack
        continueLabel={doneBanner ? 'Restart' : 'Continue'}
        barMsg="// SANDBOX · TEST"
      />
    </div>
  );
}
