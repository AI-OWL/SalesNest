'use client';

/**
 * Isolated lesson voice + layout playground for /mockcourse.
 * Local mock content only — no course_id, module_id, or org.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { normalizeReadPayload } from '@/features/hatch-course-rooms/screenFlow/normalizeReadPayload';
import { SandboxTutorReadShell } from './SandboxTutorReadShell';
import { SandboxActionBar } from './SandboxActionBar';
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
      className="flex h-screen flex-col overflow-hidden bg-[color:var(--bg)] text-[color:var(--t1)]"
      data-sandbox="lesson-voice"
      data-sandbox-module={SANDBOX_MODULE_ID}
    >
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <SandboxTutorReadShell
          key={lesson.id}
          payload={payload}
          rawContent={lesson.rawContent}
          blockType={lesson.blockType}
          blockTitle={String(lesson.rawContent.title || lesson.label)}
          blockId={lesson.id}
          lessonPicker={{
            value: lessonIndex,
            options: SANDBOX_LESSONS.map((l) => ({ id: l.id, label: l.label })),
            onChange: setLessonIndex,
          }}
          moduleId={SANDBOX_MODULE_ID}
          onComplete={() => {}}
          onRegisterTutorNav={registerTutorNav}
          variant="learner"
        />

        {doneBanner ? (
          <p className="px-6 pb-4 text-center text-sm text-[color:var(--t2)]">
            End of mock lessons — edit{' '}
            <code className="rounded bg-[color:var(--s2)] px-1.5 py-0.5 text-[12px]">
              lesson-voice-sandbox/mockContent.ts
            </code>{' '}
            to iterate on copy.
          </p>
        ) : null}
      </div>

      <SandboxActionBar
        onContinue={handleContinue}
        onBack={handleBack}
        showBack
        continueLabel={doneBanner ? 'Restart' : 'Continue'}
      />
    </div>
  );
}
