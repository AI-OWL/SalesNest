'use client';

import { useMutation } from '@tanstack/react-query';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { QuestionRenderer } from '@/components/practice/QuestionRenderer';
import {
  completePracticeSession,
  explainPracticeQuestion,
  submitPracticeAnswer,
} from '@/features/adaptive-review/api';
import { usePracticeSessionStore } from '@/store/practiceSessionStore';

export default function PracticeSessionPage() {
  const params = useParams();
  const sessionId = String(params.id);
  const router = useRouter();
  const session = usePracticeSessionStore((s) => s.session);
  const index = usePracticeSessionStore((s) => s.index);
  const hintUsed = usePracticeSessionStore((s) => s.hintUsed);
  const startedAtMs = usePracticeSessionStore((s) => s.startedAtMs);
  const feedback = usePracticeSessionStore((s) => s.feedback);
  const setFeedback = usePracticeSessionStore((s) => s.setFeedback);
  const setHintUsed = usePracticeSessionStore((s) => s.setHintUsed);
  const advance = usePracticeSessionStore((s) => s.advance);
  const appendQuestion = usePracticeSessionStore((s) => s.appendQuestion);
  const question = usePracticeSessionStore((s) => s.current());
  const [hintText, setHintText] = useState<string | null>(null);
  const [more, setMore] = useState<string | null>(null);

  useEffect(() => {
    if (!session || session.id !== sessionId) {
      router.replace('/practice');
    }
  }, [session, sessionId, router]);

  const submit = useMutation({
    mutationFn: async (answer: unknown) => {
      if (!question) throw new Error('No question');
      const res = await submitPracticeAnswer(sessionId, {
        question_id: question.id,
        answer,
        response_ms: Math.max(0, Date.now() - startedAtMs),
        hint_used: hintUsed,
        idempotency_key: `${sessionId}:${question.id}:${index}`,
      });
      if (res.error || !res.data) throw new Error(res.error || 'Submit failed');
      return res.data;
    },
    onSuccess: (data) => {
      setFeedback({
        correct: data.correct,
        score: data.score,
        explanation: data.explanation,
        feedback: data.feedback,
        lesson_deep_link: data.lesson_deep_link,
      });
      if (data.next_question) appendQuestion(data.next_question);
    },
  });

  const finish = useMutation({
    mutationFn: async () => {
      const res = await completePracticeSession(sessionId);
      if (res.error || !res.data) throw new Error(res.error || 'Complete failed');
      return res.data;
    },
    onSuccess: () => router.push(`/practice/summary/${sessionId}`),
  });

  const onContinue = useCallback(() => {
    if (!session) return;
    if (index + 1 >= session.questions.length) {
      finish.mutate();
      return;
    }
    advance();
    setHintText(null);
    setMore(null);
  }, [session, index, advance, finish]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && feedback) onContinue();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [feedback, onContinue]);

  if (!session || !question) {
    return (
      <div className="mx-auto max-w-xl px-4 py-10 text-sn-sm text-[color:var(--t2)]">
        Loading session…
      </div>
    );
  }

  const progress = ((index + (feedback ? 1 : 0)) / Math.max(session.questions.length, 1)) * 100;
  const hints = (question.payload?.hints as string[]) || [];

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-8 sn-inner-app">
      <div className="h-1.5 overflow-hidden rounded-full bg-[color:var(--s3)]" aria-hidden>
        <div
          className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-300"
          style={{ width: `${progress}%` }}
        />
      </div>
      <p className="text-sn-xs tabular-nums text-[color:var(--t3)]">
        {index + 1} / {session.questions.length}
        {question.item_title ? ` · ${question.item_title}` : ''}
      </p>

      {!feedback ? (
        <>
          <QuestionRenderer
            question={question}
            disabled={submit.isPending}
            onSubmit={(answer) => submit.mutate(answer)}
          />
          {question.hints_available && hints.length > 0 && (
            <button
              type="button"
              className="self-start text-sn-sm text-[color:var(--blue)] hover:underline"
              onClick={() => {
                setHintUsed(true);
                setHintText(hints[0] || null);
              }}
            >
              Hint
            </button>
          )}
          {hintText && <p className="text-sn-sm text-[color:var(--t2)]">{hintText}</p>}
          {submit.isError && (
            <p className="text-sn-sm text-[color:var(--r)]">{(submit.error as Error).message}</p>
          )}
        </>
      ) : (
        <div
          className="flex flex-col gap-3 rounded-[14px] bg-[color:var(--s1)] px-5 py-4"
          role="status"
          aria-live="polite"
        >
          <p
            className={`text-sn-base font-medium ${
              feedback.correct ? 'text-[color:var(--g)]' : 'text-[color:var(--a)]'
            }`}
          >
            {feedback.correct ? 'Nice, that’s sticking!' : 'Let’s lock this in'}
          </p>
          {feedback.feedback && (
            <p className="text-sn-sm text-[color:var(--t2)]">{feedback.feedback}</p>
          )}
          {feedback.explanation && (
            <p className="text-sn-sm text-[color:var(--t1)]">{feedback.explanation}</p>
          )}
          {feedback.lesson_deep_link && (
            <a
              href={feedback.lesson_deep_link}
              className="text-sn-sm text-[color:var(--blue)] hover:underline"
            >
              Review the lesson
            </a>
          )}
          <button
            type="button"
            className="self-start text-sn-sm text-[color:var(--t2)] hover:text-[color:var(--t1)]"
            onClick={async () => {
              const res = await explainPracticeQuestion(question.id);
              if (!res.error && res.data) {
                setMore(
                  [res.data.explanation, res.data.example].filter(Boolean).join(' '),
                );
              }
            }}
          >
            Explain more
          </button>
          {more && <p className="text-sn-sm text-[color:var(--t2)]">{more}</p>}
          <button
            type="button"
            onClick={onContinue}
            disabled={finish.isPending}
            className="mt-2 rounded-[14px] bg-[color:var(--blue)] px-4 py-3 text-sn-sm font-medium text-[color:var(--bt)]"
          >
            {index + 1 >= session.questions.length ? 'See summary' : 'Continue'}
          </button>
        </div>
      )}
    </div>
  );
}
