'use client'

import { ChevronDown, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

type LibraryLessonHatchPanelProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  notes: string
  onNotesChange: (value: string) => void
  onSave: () => void
  onRegenerate: () => void
  saving: boolean
  regenerating: boolean
  hasStoredNotes?: boolean
}

export function LibraryLessonHatchPanel({
  open,
  onOpenChange,
  notes,
  onNotesChange,
  onSave,
  onRegenerate,
  saving,
  regenerating,
  hasStoredNotes,
}: LibraryLessonHatchPanelProps) {
  return (
    <div className="mt-6">
      <button
        type="button"
        onClick={() => onOpenChange(!open)}
        className={cn(
          'flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-left transition-colors',
          open
            ? 'bg-[color:var(--s2)] text-[color:var(--t1)]'
            : 'bg-[color:var(--s2)]/60 text-[color:var(--t2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
        )}
        aria-expanded={open}
      >
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-sn-sm font-semibold">Edit with Hatch</span>
          <span className="text-sn-sm font-normal leading-relaxed text-[color:var(--t2)]">
            {open
              ? 'Add notes and regenerate this lesson from Company Information'
              : hasStoredNotes
                ? 'Notes saved — open to edit or regenerate'
                : 'Optional — only when you want to update this lesson'}
          </span>
        </span>
        <ChevronDown
          className={cn('size-4 shrink-0 text-[color:var(--t2)] transition-transform', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div className="mt-3 rounded-xl bg-[color:var(--s2)] p-5">
          <label className="text-sn-sm font-medium text-[color:var(--t1)]" htmlFor="hatch-lesson-notes">
            Notes for Hatch
          </label>
          <p className="mt-1.5 text-sn-sm leading-relaxed text-[color:var(--t2)]">
            Hatch combines these notes with your{' '}
            <span className="font-semibold text-[color:var(--t1)]">Company Information</span> when regenerating
            this lesson only.
          </p>
          <textarea
            id="hatch-lesson-notes"
            value={notes}
            onChange={(e) => onNotesChange(e.target.value)}
            rows={5}
            placeholder="e.g. Mention our pilot program, include pricing objection handling…"
            className="mt-3 w-full resize-y rounded-lg bg-[color:var(--bg)] px-3 py-2.5 text-sn-base leading-relaxed text-[color:var(--t1)] outline-none ring-1 ring-[color:var(--line)]/80 placeholder:text-[color:var(--t2)] focus:ring-[color:var(--blue)]/40"
          />
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={saving || regenerating}
              className="inline-flex h-9 items-center justify-center rounded-lg bg-[color:var(--s3)] px-4 text-sn-sm font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s4)] disabled:opacity-50"
              onClick={onSave}
            >
              {saving ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : 'Save notes'}
            </button>
            <button
              type="button"
              disabled={saving || regenerating}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-4 text-sn-sm font-semibold text-white disabled:opacity-50"
              onClick={onRegenerate}
            >
              {regenerating ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : null}
              Regenerate lesson
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
