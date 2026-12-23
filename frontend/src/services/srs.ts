import type { FlashcardItem, SrsRating } from '@/types/course-blueprint'

const QUALITY: Record<SrsRating, number> = { again: 1, hard: 3, good: 4, easy: 5 }

export function scheduleSm2(card: FlashcardItem, rating: SrsRating, now = new Date()): FlashcardItem {
  const quality = QUALITY[rating]
  let reps = card.srs.reps
  let interval = card.srs.intervalDays
  let ease = card.srs.easeFactor

  if (quality < 3) {
    reps = 0
    interval = 1
  } else {
    if (reps === 0) interval = 1
    else if (reps === 1) interval = 6
    else interval = Math.max(1, Math.round(interval * ease))
    reps += 1
    if (rating === 'easy') interval = Math.max(interval, Math.round(interval * 1.3))
    if (rating === 'hard') interval = Math.max(1, interval > 1 ? Math.round(interval * 0.8) : 1)
  }

  ease = ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))
  ease = Math.max(1.3, Math.round(ease * 100) / 100)
  const due = new Date(now.getTime() + interval * 24 * 60 * 60 * 1000)
  return {
    ...card,
    srs: { reps, intervalDays: interval, easeFactor: ease, dueAt: due.toISOString() },
  }
}

export function isDueToday(card: FlashcardItem, now = new Date()): boolean {
  const due = Date.parse(card.srs.dueAt)
  if (Number.isNaN(due)) return true
  return due <= now.getTime() + 24 * 60 * 60 * 1000
}
