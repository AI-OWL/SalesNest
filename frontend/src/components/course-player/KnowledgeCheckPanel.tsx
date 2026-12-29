'use client'

import { useMemo, useState } from 'react'
import type { BlankItem, HighlightCard, MatchItem, PlayerProgress, QuizQuestion } from '@/lib/course-schema'
import { questionsForAttempt } from '@/lib/course/lmsModuleContent'
import { cn } from '@/lib/utils'

const PASS = 80

function applyScore(matches: MatchItem[], blanks: BlankItem[], answers: Record<string, string>) {
  const items = [...matches, ...blanks]
  if (!items.length) return 100
  const correct = items.filter((item) => (answers[item.id] || '').trim().toLowerCase() === item.answer.trim().toLowerCase()).length
  return Math.round((correct / items.length) * 100)
}

export function KnowledgeCheckPanel({
  quizId,
  bank,
  matches,
  blanks,
  highlights,
  progress,
  onChange,
  onReviewLesson,
}: {
  quizId: string
  bank: QuizQuestion[]
  matches: MatchItem[]
  blanks: BlankItem[]
  highlights: HighlightCard[]
  progress: PlayerProgress
  onChange: (next: PlayerProgress) => void
  onReviewLesson: () => void
}) {
  const attempt = progress.quizAttempt[quizId] || 0
  const questions = useMemo(() => questionsForAttempt(bank, attempt, 5), [attempt, bank])
  const phase = progress.knowledgePhase[quizId] || 'quiz'
  const submitted = Boolean(progress.quizSubmitted[quizId])
  const applyDone = Boolean(progress.applySubmitted[quizId])
  const [picked, setPicked] = useState<string | null>(null)

  const quizScore = useMemo(() => {
    if (!questions.length) return 0
    const correct = questions.filter((question) => progress.quizAnswers[question.id] === question.correctIndex).length
    return Math.round((correct / questions.length) * 100)
  }, [progress.quizAnswers, questions])

  const matchScore = applyScore(matches, blanks, progress.applyAnswers)
  const missed = questions.filter((question) => progress.quizAnswers[question.id] !== question.correctIndex)

  const retake = () => {
    const nextAnswers = { ...progress.quizAnswers }
    for (const question of questions) delete nextAnswers[question.id]
    onChange({
      ...progress,
      quizAnswers: nextAnswers,
      quizSubmitted: { ...progress.quizSubmitted, [quizId]: false },
      quizAttempt: { ...progress.quizAttempt, [quizId]: attempt + 1 },
      knowledgePhase: { ...progress.knowledgePhase, [quizId]: 'quiz' },
      applySubmitted: { ...progress.applySubmitted, [quizId]: false },
    })
  }

  if (phase === 'review') {
    return (
      <div className="space-y-4">
        <div className="rounded-[12px] bg-[color:var(--at)] px-4 py-3">
          <p className="text-sn-sm font-semibold text-[color:var(--a)]">Score below 80%. Review these concepts, then retake with new questions.</p>
        </div>
        <ul className="space-y-2">
          {(missed.length ? missed : highlights.slice(0, 4).map((card) => ({ prompt: card.title, explanation: card.body }))).map((item) => (
            <li key={item.prompt} className="rounded-[12px] bg-[color:var(--s2)] px-4 py-3">
              <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{item.prompt}</p>
              <p className="mt-1 text-sn-xs leading-relaxed text-[color:var(--t2)]">{item.explanation}</p>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onReviewLesson}
            className="rounded-lg bg-[color:var(--s3)] px-3 py-2 text-sn-sm font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s4)]"
          >
            Review lesson content
          </button>
          <button
            type="button"
            onClick={retake}
            className="rounded-lg bg-[color:var(--blue)] px-3 py-2 text-sn-sm font-semibold text-white hover:bg-[color:var(--blue-h)]"
          >
            Retake with new questions
          </button>
        </div>
      </div>
    )
  }

  if (phase === 'apply') {
    const shuffled = [...matches.map((item) => item.answer), ...blanks.flatMap((item) => item.bank)].filter(
      (value, index, all) => all.indexOf(value) === index,
    )
    return (
      <div className="space-y-5">
        <p className="text-sn-sm text-[color:var(--text-secondary)]">
          Drag an answer onto a prompt, or tap an answer then tap the prompt. Score 80% to pass.
        </p>
        <div>
          <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">Match</p>
          <div className="mt-2 space-y-2">
            {matches.map((item) => {
              const value = progress.applyAnswers[item.id]
              const correct = applyDone && value === item.answer
              const wrong = applyDone && value !== item.answer
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={applyDone}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault()
                    const answer = event.dataTransfer.getData('text/plain')
                    if (!answer) return
                    onChange({ ...progress, applyAnswers: { ...progress.applyAnswers, [item.id]: answer } })
                  }}
                  onClick={() => {
                    if (!picked || applyDone) return
                    onChange({ ...progress, applyAnswers: { ...progress.applyAnswers, [item.id]: picked } })
                    setPicked(null)
                  }}
                  className={cn(
                    'flex w-full items-center justify-between gap-3 rounded-[12px] bg-[color:var(--s2)] px-4 py-3 text-left hover:bg-[color:var(--s3)]',
                    correct && 'bg-[color:var(--gt)]',
                    wrong && 'bg-[color:var(--rt)]',
                  )}
                >
                  <span className="text-sn-sm font-semibold text-[color:var(--t1)]">{item.prompt}</span>
                  <span className="text-sn-sm text-[color:var(--t2)]">{value || 'Drop answer'}</span>
                </button>
              )
            })}
          </div>
        </div>
        <div>
          <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">Fill the blank</p>
          <div className="mt-2 space-y-2">
            {blanks.map((item) => {
              const value = progress.applyAnswers[item.id]
              const correct = applyDone && value === item.answer
              const wrong = applyDone && value !== item.answer
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={applyDone}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault()
                    const answer = event.dataTransfer.getData('text/plain')
                    if (!answer) return
                    onChange({ ...progress, applyAnswers: { ...progress.applyAnswers, [item.id]: answer } })
                  }}
                  onClick={() => {
                    if (!picked || applyDone) return
                    onChange({ ...progress, applyAnswers: { ...progress.applyAnswers, [item.id]: picked } })
                    setPicked(null)
                  }}
                  className={cn(
                    'block w-full rounded-[12px] bg-[color:var(--s2)] px-4 py-3 text-left hover:bg-[color:var(--s3)]',
                    correct && 'bg-[color:var(--gt)]',
                    wrong && 'bg-[color:var(--rt)]',
                  )}
                >
                  <p className="text-sn-sm text-[color:var(--t1)]">
                    {item.prompt.replace('____', value || '________')}
                  </p>
                </button>
              )
            })}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {shuffled.map((answer) => (
            <button
              key={answer}
              type="button"
              draggable={!applyDone}
              disabled={applyDone}
              onDragStart={(event) => event.dataTransfer.setData('text/plain', answer)}
              onClick={() => setPicked(answer)}
              className={cn(
                'rounded-full px-3 py-1.5 text-sn-xs font-semibold',
                picked === answer ? 'bg-[color:var(--bt)] text-[color:var(--blue)]' : 'bg-[color:var(--s3)] text-[color:var(--t1)] hover:bg-[color:var(--s4)]',
              )}
            >
              {answer}
            </button>
          ))}
        </div>
        {applyDone ? (
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                'rounded-md px-2 py-1 text-sn-xs font-semibold tabular-nums',
                matchScore >= PASS ? 'bg-[color:var(--gt)] text-[color:var(--g)]' : 'bg-[color:var(--at)] text-[color:var(--a)]',
              )}
            >
              Apply score {matchScore}%
            </span>
            {matchScore < PASS ? (
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...progress,
                    knowledgePhase: { ...progress.knowledgePhase, [quizId]: 'review' },
                  })
                }
                className="text-sn-xs font-semibold text-[color:var(--blue)] hover:underline"
              >
                Review missed concepts
              </button>
            ) : (
              <p className="text-sn-xs text-[color:var(--g)]">Passed. Continue to role play.</p>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              const score = applyScore(matches, blanks, progress.applyAnswers)
              onChange({
                ...progress,
                applySubmitted: { ...progress.applySubmitted, [quizId]: true },
                scores: { ...progress.scores, [`${quizId}-apply`]: score },
                knowledgePhase: {
                  ...progress.knowledgePhase,
                  [quizId]: score >= PASS ? 'apply' : 'review',
                },
              })
            }}
            className="rounded-lg bg-[color:var(--blue)] px-3 py-2 text-sn-sm font-semibold text-white hover:bg-[color:var(--blue-h)]"
          >
            Submit matches and blanks
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <p className="text-sn-sm text-[color:var(--text-secondary)]">
        Five questions from this module. Attempt {attempt + 1}. Score 80% to unlock matches and blanks.
      </p>
      {questions.map((question, index) => {
        const chosen = progress.quizAnswers[question.id]
        return (
          <div key={question.id} className="rounded-[14px] bg-[color:var(--s2)] p-4">
            <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">Question {index + 1}</p>
            <p className="mt-1 text-sn-base font-semibold leading-snug text-[color:var(--text-primary)]">{question.prompt}</p>
            <div className="mt-3 grid gap-2">
              {question.choices.map((choice, choiceIndex) => {
                const selected = chosen === choiceIndex
                const correct = submitted && choiceIndex === question.correctIndex
                const wrong = submitted && selected && choiceIndex !== question.correctIndex
                return (
                  <button
                    key={choice}
                    type="button"
                    disabled={submitted}
                    onClick={() =>
                      onChange({
                        ...progress,
                        quizAnswers: { ...progress.quizAnswers, [question.id]: choiceIndex },
                      })
                    }
                    className={cn(
                      'rounded-[10px] px-3 py-2.5 text-left text-sn-sm hover:bg-[color:var(--s3)]',
                      selected ? 'bg-[color:var(--bt)] text-[color:var(--blue)]' : 'bg-[color:var(--s1)] text-[color:var(--t1)]',
                      correct && 'bg-[color:var(--gt)] text-[color:var(--g)]',
                      wrong && 'bg-[color:var(--rt)] text-[color:var(--r)]',
                    )}
                  >
                    {choice}
                  </button>
                )
              })}
            </div>
            {submitted ? <p className="mt-2 text-sn-xs leading-relaxed text-[color:var(--t2)]">{question.explanation}</p> : null}
          </div>
        )
      })}
      {submitted ? (
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              'rounded-md px-2 py-1 text-sn-xs font-semibold tabular-nums',
              quizScore >= PASS ? 'bg-[color:var(--gt)] text-[color:var(--g)]' : 'bg-[color:var(--at)] text-[color:var(--a)]',
            )}
          >
            Quiz score {quizScore}%
          </span>
          {quizScore < PASS ? (
            <button type="button" onClick={retake} className="text-sn-xs font-semibold text-[color:var(--blue)] hover:underline">
              Review and retake
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...progress,
                  knowledgePhase: { ...progress.knowledgePhase, [quizId]: 'apply' },
                })
              }
              className="text-sn-xs font-semibold text-[color:var(--blue)] hover:underline"
            >
              Continue to matches and blanks
            </button>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            const score = Math.round(
              (questions.filter((question) => progress.quizAnswers[question.id] === question.correctIndex).length /
                Math.max(questions.length, 1)) *
                100,
            )
            onChange({
              ...progress,
              quizSubmitted: { ...progress.quizSubmitted, [quizId]: true },
              scores: { ...progress.scores, [`${quizId}-quiz`]: score },
              knowledgePhase: {
                ...progress.knowledgePhase,
                [quizId]: score >= PASS ? 'quiz' : 'review',
              },
            })
          }}
          className="rounded-lg bg-[color:var(--blue)] px-3 py-2 text-sn-sm font-semibold text-white hover:bg-[color:var(--blue-h)]"
        >
          Submit quiz
        </button>
      )}
    </div>
  )
}

export function knowledgeCheckPassed(progress: PlayerProgress, quizId: string) {
  const quiz = progress.scores[`${quizId}-quiz`]
  const apply = progress.scores[`${quizId}-apply`]
  return Boolean(progress.quizSubmitted[quizId] && progress.applySubmitted[quizId] && (quiz ?? 0) >= PASS && (apply ?? 0) >= PASS)
}
