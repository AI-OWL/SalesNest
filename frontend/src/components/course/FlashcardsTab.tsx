'use client'

import { useEffect, useMemo, useState } from 'react'
import { authFetch } from '@/lib/api/authFetch'
import { isDueToday, scheduleSm2 } from '@/services/srs'
import type { FlashcardCategory, FlashcardItem, SrsRating } from '@/types/course-blueprint'
import { cn } from '@/lib/utils'

const FILTERS: { id: 'all' | FlashcardCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'trap', label: 'Spec Traps' },
  { id: 'policy', label: 'Policies' },
  { id: 'competitor', label: 'Competitors' },
]

const RATINGS: SrsRating[] = ['again', 'hard', 'good', 'easy']

export function FlashcardsTab({
  cards,
  courseId,
}: {
  cards: FlashcardItem[]
  courseId: string
}) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all')
  const [deck, setDeck] = useState(cards)
  const [flipped, setFlipped] = useState(false)

  useEffect(() => {
    setDeck(cards)
    void authFetch<{ cards: { flashcardId: string; reps: number; intervalDays: number; easeFactor: number; dueAt: string | null }[] }>(
      `/api/courses/${encodeURIComponent(courseId)}/flashcards`,
    ).then((res) => {
      if (!res.data?.cards?.length) return
      const byId = new Map(res.data.cards.map((row) => [row.flashcardId, row]))
      setDeck((prev) =>
        prev.map((card) => {
          const row = byId.get(card.id)
          if (!row) return card
          return {
            ...card,
            srs: {
              reps: row.reps,
              intervalDays: row.intervalDays,
              easeFactor: row.easeFactor,
              dueAt: row.dueAt || card.srs.dueAt,
            },
          }
        }),
      )
    })
  }, [cards, courseId])
  const visible = useMemo(
    () => deck.filter((card) => (filter === 'all' ? true : card.category === filter)),
    [deck, filter],
  )
  const dueToday = deck.filter((card) => isDueToday(card)).length
  const current = visible[0]

  async function rate(rating: SrsRating) {
    if (!current) return
    const next = scheduleSm2(current, rating)
    setDeck((prev) => [...prev.filter((c) => c.id !== current.id), next])
    setFlipped(false)
    await authFetch('/api/courses/flashcards/rate', {
      method: 'POST',
      body: JSON.stringify({ rating, flashcardId: current.id, courseId }),
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={cn(
                'rounded-full px-3 py-1 text-sn-xs font-semibold',
                filter === item.id
                  ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
                  : 'bg-[color:var(--s3)] text-[color:var(--t2)] hover:bg-[color:var(--s4)]',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        <p className="text-sn-xs font-semibold tabular-nums text-[color:var(--t2)]">Due Today · {dueToday}</p>
      </div>
      {current ? (
        <div className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-5">
          <button
            type="button"
            onClick={() => setFlipped((v) => !v)}
            className="w-full text-left hover:opacity-90"
          >
            <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">
              {flipped ? 'Back' : 'Front'} · {current.category}
            </p>
            <p className="mt-3 text-sn-base font-medium text-[color:var(--t1)]">
              {flipped ? current.back : current.front}
            </p>
            {current.policyRef ? (
              <p className="mt-3 text-sn-xs text-[color:var(--t3)]">{current.policyRef}</p>
            ) : null}
          </button>
          {flipped ? (
            <div className="mt-4 flex flex-wrap gap-2">
              {RATINGS.map((rating) => (
                <button
                  key={rating}
                  type="button"
                  onClick={() => void rate(rating)}
                  className="h-8 rounded-md border border-[color:var(--line2)] px-3 text-sn-xs font-semibold capitalize text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
                >
                  {rating}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : (
        <p className="text-sn-sm text-[color:var(--t2)]">No cards in this filter.</p>
      )}
    </div>
  )
}
