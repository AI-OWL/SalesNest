import { cn } from '@/lib/utils'

/** Sentence-case field label. */
export const editorFieldLabel = 'text-[13px] font-medium text-[color:var(--t2)]'

export const hairlineInputClass =
  'w-full bg-transparent border-0 border-b border-[color:var(--line2)] rounded-none px-0 py-2 text-[15px] leading-snug text-[color:var(--t1)] placeholder:text-[color:var(--t3)] focus:outline-none focus:border-[color:var(--blue)] transition-colors duration-150'

export const hairlineTextareaClass = cn(
  hairlineInputClass,
  'resize-y min-h-[5rem] leading-relaxed',
)

/** Hairline underline inputs — used across the step-detail panel. */
export const editorInputClass = hairlineInputClass

export const editorTextareaClass = cn(
  hairlineTextareaClass,
  'min-h-[4.5rem] sn-scrollbar-none',
)

export const editorGhostBtnClass =
  'inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]'

export const editorPrimaryBtnClass =
  'inline-flex h-8 items-center justify-center gap-2 rounded-lg bg-[color:var(--blue)] px-4 text-[13px] font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40'

export const editorOutlineBtnClass =
  'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-transparent px-3 text-[13px] font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s2)] disabled:cursor-not-allowed disabled:opacity-40'

export const editorSecondaryBtnClass =
  'inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)] disabled:cursor-not-allowed disabled:opacity-40'

export const moduleEditorMetaLabel = 'text-[12px] text-[color:var(--t3)]'

export const moduleEditorStepTypeLabel = 'text-[11px] font-medium text-[color:var(--t3)]'

/** Step-detail card surface — matches AiEditPanel / CourseStructurePanel in hatch-course. */
export const moduleEditorDetailPanelClass = cn(
  'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]',
  'shadow-[0_2px_12px_rgba(0,0,0,0.22)]',
)

export const moduleEditorDetailPanelWidth = 'w-full'

/** Nested item cards inside practice block editors (LinkedIn sections, pitches, prospects). */
export const editorNestedCardClass =
  'rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)]'

/** Dashed “add item” control in block editors. */
export const editorDashedAddBtnClass =
  'w-full text-left px-3 py-2 rounded-lg border border-dashed border-[color:var(--line2)] text-[color:var(--t2)] text-xs hover:border-[color:var(--blue)]/40 hover:text-[color:var(--blue)] transition-all'
