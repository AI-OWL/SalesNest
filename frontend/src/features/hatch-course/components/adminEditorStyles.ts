import { cn } from '@/lib/utils'

/** Quiet section label above a block of fields. */
export const editorFieldLabel =
  'text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--t3)]'

/** Invisible input , types like a doc. */
export const hairlineInputClass = cn(
  'w-full bg-transparent border-0 rounded-none px-0 py-1',
  'text-[16px] leading-relaxed text-[color:var(--t1)]',
  'placeholder:text-[color:var(--t3)]/80',
  'focus:outline-none focus:ring-0',
)

export const hairlineTextareaClass = cn(
  hairlineInputClass,
  'resize-none min-h-[6rem] leading-[1.7]',
)

/** Doc title , Google Docs, style heading. */
export const docTitleInputClass = cn(
  'w-full resize-none bg-transparent border-0 px-0 py-0',
  'text-[34px] font-semibold leading-[1.15] tracking-[-0.03em] text-[color:var(--t1)]',
  'placeholder:text-[color:var(--t3)]/55',
  'focus:outline-none focus:ring-0',
)

/** Doc body prose , grows with content; outer panel scrolls like preview. */
export const docBodyTextareaClass = cn(
  'w-full resize-none overflow-hidden bg-transparent border-0 px-0 py-0',
  'text-[16px] leading-[1.8] text-[color:var(--t1)]',
  'placeholder:text-[color:var(--t3)]/70',
  'focus:outline-none focus:ring-0',
  'min-h-[12rem]',
)

export const editorInputClass = hairlineInputClass

export const editorTextareaClass = cn(hairlineTextareaClass, 'sn-scrollbar-none')

export const editorGhostBtnClass =
  'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]'

export const editorPrimaryBtnClass =
  'inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-[color:var(--blue)] px-4 text-[13px] font-semibold text-[color:var(--color-primary-text)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40'

export const editorOutlineBtnClass =
  'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[color:var(--s2)] px-3.5 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] disabled:cursor-not-allowed disabled:opacity-40'

export const editorSecondaryBtnClass =
  'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[color:var(--s2)] px-3.5 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] disabled:cursor-not-allowed disabled:opacity-40'

/** Shared chrome for editor overlays (Lessons, Add lesson, Ask Hatch). */
export const editorOverlayBackdropClass =
  'module-editor-overlay-backdrop'

export const editorOverlaySurfaceClass =
  'overflow-hidden rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] shadow-[var(--shadow-modal)]'

export const moduleEditorMetaLabel = 'text-[12px] text-[color:var(--t3)]'

export const moduleEditorStepTypeLabel =
  'inline-flex items-center gap-1.5 rounded-full bg-[color:var(--s3)] px-2.5 py-1 text-[11px] font-medium text-[color:var(--t2)]'

/** Shared edit + preview lesson card width. */
export const moduleEditorLessonCardWidth = 'mx-auto w-full max-w-[480px]'
export const moduleEditorCompletionCardWidth = 'mx-auto w-full max-w-[640px]'
export const moduleEditorPreviewCardWidth = 'mx-auto w-full max-w-[640px]'

/** Centered paper page on the canvas. */
export const moduleEditorDetailPanelClass = cn(
  'flex min-h-0 w-full flex-col rounded-xl bg-[color:var(--s1)]',
  'ring-1 ring-[color:var(--line)]',
  'shadow-[var(--shadow-card)]',
)

export const moduleEditorDetailPanelWidth = 'w-full max-w-[816px] h-full max-h-full'

/** Soft wells for structured lists (not heavy cards). */
export const editorNestedCardClass = 'rounded-xl bg-[color:var(--s2)]'

export const editorDashedAddBtnClass =
  'w-full text-left px-3 py-2.5 rounded-xl border border-dashed border-[color:var(--line2)] text-[color:var(--t3)] text-[13px] hover:border-[color:var(--bb)] hover:bg-[color:var(--bt)] hover:text-[color:var(--blue)] transition-all'
