'use client'

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react'
import { FileUp, Loader2, Minimize2, Maximize2, Plus, Sparkles } from 'lucide-react'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { postLibraryHatchWizardExtractDocument } from '@/lib/api/companyDna'

const INLINE_MIN_H = 40
const INLINE_MAX_H_DEFAULT = 220
const INLINE_MAX_H_COMPACT = 160
/** Soft client guard when no maxLength — prevents runaway paste. */
const SOFT_MAX_UNLIMITED = 8000

/** Grow textarea to full content height; parent shell scrolls when content exceeds maxHeight. */
function useAutosizeTextarea(value: string, active: boolean) {
  const ref = useRef<HTMLTextAreaElement>(null)

  const syncHeight = useCallback(() => {
    if (!active) return
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    const sh = Math.max(el.scrollHeight, INLINE_MIN_H)
    el.style.height = `${sh}px`
    el.style.overflowY = 'hidden'
  }, [active])

  useLayoutEffect(() => {
    syncHeight()
  }, [value, syncHeight, active])

  useEffect(() => {
    if (!active) return
    const onResize = () => syncHeight()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [syncHeight, active])

  return { ref, syncHeight }
}

const textareaClass =
  'box-border w-full resize-none bg-transparent outline-none text-sn-base leading-[1.55] tracking-[-0.01em] text-[color:var(--t1)] caret-[color:var(--blue)] placeholder:text-[color:var(--t3)]'

export type CreateCourseComposerFieldProps = {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  maxLength?: number
  modalTitle: string
  modalDescription?: string
  disabled?: boolean
  size?: 'default' | 'compact'
  allowAttach?: boolean
  id?: string
  className?: string
  /** When true, grow with content (page scrolls) instead of clamping + expand modal. */
  autoGrow?: boolean
  onImprove?: () => void
  improving?: boolean
  improveLabel?: string
  improveError?: string | null
}

function mergeExcerpt(prev: string, fileName: string, excerpt: string, cap: number | undefined) {
  const trimmed = excerpt.trim()
  if (!trimmed) return prev
  const block = prev.trim()
    ? `${prev.trim()}\n\n--- From ${fileName} ---\n${trimmed}`
    : trimmed
  return cap != null ? block.slice(0, cap) : block.slice(0, SOFT_MAX_UNLIMITED)
}

export function CreateCourseComposerField({
  value,
  onChange,
  placeholder,
  maxLength,
  modalTitle,
  modalDescription,
  disabled,
  size = 'default',
  allowAttach = true,
  id: idProp,
  className,
  autoGrow = false,
  onImprove,
  improving = false,
  improveLabel = 'Improve',
  improveError = null,
}: CreateCourseComposerFieldProps) {
  const autoId = useId()
  const id = idProp ?? autoId
  const fileRef = useRef<HTMLInputElement>(null)
  const expandedRef = useRef<HTMLTextAreaElement>(null)
  const [expandedOpen, setExpandedOpen] = useState(false)
  const [extracting, setExtracting] = useState(false)
  const [attachError, setAttachError] = useState<string | null>(null)
  const [showScrollFade, setShowScrollFade] = useState(false)
  const [showExpand, setShowExpand] = useState(false)
  const [focused, setFocused] = useState(false)

  const effectiveCap = maxLength ?? (autoGrow ? SOFT_MAX_UNLIMITED : undefined)
  const maxInlineH = size === 'compact' ? INLINE_MAX_H_COMPACT : INLINE_MAX_H_DEFAULT
  const lineThreshold = size === 'compact' ? 3 : 4
  const stacked = Boolean(value.trim()) || showExpand || focused || improving

  const scrollWrapRef = useRef<HTMLDivElement>(null)
  const { ref: inlineRef, syncHeight } = useAutosizeTextarea(value, stacked)

  const measureExpandAffordance = useCallback(() => {
    if (autoGrow) {
      setShowExpand(false)
      return
    }
    const el = inlineRef.current
    const wrap = scrollWrapRef.current
    if (!el || !value.trim()) {
      setShowExpand(false)
      return
    }
    const natural = el.scrollHeight

    const styles = window.getComputedStyle(el)
    const lineHeight = Number.parseFloat(styles.lineHeight) || 24
    const padding =
      (Number.parseFloat(styles.paddingTop) || 0) + (Number.parseFloat(styles.paddingBottom) || 0)
    const contentH = Math.max(0, natural - padding)
    const wrapOverflow = wrap ? wrap.scrollHeight > wrap.clientHeight + 1 : false

    setShowExpand(wrapOverflow || natural > maxInlineH || contentH > lineHeight * lineThreshold + 1)
  }, [autoGrow, inlineRef, value, maxInlineH, lineThreshold])

  const updateScrollFade = useCallback(() => {
    if (autoGrow) {
      setShowScrollFade(false)
      return
    }
    const wrap = scrollWrapRef.current
    if (!wrap) {
      setShowScrollFade(false)
      return
    }
    const overflow = wrap.scrollHeight > wrap.clientHeight + 1
    const notAtBottom = wrap.scrollTop + wrap.clientHeight < wrap.scrollHeight - 4
    setShowScrollFade(overflow && notAtBottom)
  }, [autoGrow])

  useLayoutEffect(() => {
    if (!stacked) return
    measureExpandAffordance()
    updateScrollFade()
  }, [value, measureExpandAffordance, updateScrollFade, maxInlineH, stacked])

  const syncExpandedHeight = useCallback(() => {
    const el = expandedRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.max(el.scrollHeight, INLINE_MIN_H)}px`
    el.style.overflowY = 'hidden'
  }, [])

  useLayoutEffect(() => {
    if (!expandedOpen) return
    syncExpandedHeight()
  }, [value, expandedOpen, syncExpandedHeight])

  useEffect(() => {
    if (!expandedOpen) return
    const t = window.setTimeout(() => {
      const el = expandedRef.current
      el?.focus()
      el?.setSelectionRange(el.value.length, el.value.length)
    }, 50)
    return () => window.clearTimeout(t)
  }, [expandedOpen])

  const pickFile = () => fileRef.current?.click()

  const handleAttach = async (file: File | undefined) => {
    if (!file || disabled) return
    setAttachError(null)
    setExtracting(true)
    const r = await postLibraryHatchWizardExtractDocument(file)
    setExtracting(false)
    if (fileRef.current) fileRef.current.value = ''
    if (r.error || !r.data?.excerpt) {
      setAttachError(r.error ?? 'Could not read that file.')
      return
    }
    const name = r.data.file_name || file.name
    onChange(mergeExcerpt(value, name, r.data.excerpt, effectiveCap))
    syncHeight()
    requestAnimationFrame(measureExpandAffordance)
  }

  const textChange = (next: string) => {
    onChange(effectiveCap != null ? next.slice(0, effectiveCap) : next)
    requestAnimationFrame(() => {
      syncHeight()
      if (expandedOpen) syncExpandedHeight()
      measureExpandAffordance()
      updateScrollFade()
    })
  }

  const len = value.length
  const lenLabel =
    maxLength != null ? (
      <span className="shrink-0 tabular-nums text-sn-xs text-[color:var(--t3)]">
        {len}/{maxLength}
      </span>
    ) : null

  const onInlineKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!autoGrow && showExpand && (e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault()
      setExpandedOpen(true)
    }
  }

  const shellClass = cn(
    'rounded-[1.75rem] bg-[color:var(--s3)] shadow-[inset_0_0_0_1px_var(--line2)] transition-[box-shadow] focus-within:shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--blue)_32%,var(--line2))]',
    disabled && 'pointer-events-none opacity-55',
    className,
  )

  const plusButton = (compact?: boolean) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          disabled={disabled || extracting || improving}
          className={cn(
            'flex shrink-0 items-center justify-center rounded-full text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)] disabled:cursor-not-allowed disabled:opacity-40',
            compact ? 'size-9' : 'size-10',
          )}
          aria-label="Add file or options"
        >
          {extracting ? (
            <Loader2 className="size-5 animate-spin text-[color:var(--blue)]" aria-hidden />
          ) : (
            <Plus className="size-5" aria-hidden />
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-[13rem]">
        <DropdownMenuItem
          className="gap-2"
          onSelect={() => {
            window.setTimeout(pickFile, 0)
          }}
        >
          <FileUp className="size-4 opacity-70" aria-hidden />
          Upload PDF or document
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )

  const improveButton = onImprove ? (
    <button
      type="button"
      disabled={disabled || improving || !value.trim()}
      onClick={() => onImprove()}
      className={cn(
        'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-sn-xs font-medium transition-colors',
        'text-[color:var(--blue)] hover:bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)]',
        'disabled:cursor-not-allowed disabled:opacity-40',
      )}
      aria-label={improveLabel}
    >
      {improving ? (
        <Loader2 className="size-3.5 animate-spin" aria-hidden />
      ) : (
        <Sparkles className="size-3.5" aria-hidden />
      )}
      {improving ? 'Improving…' : improveLabel}
    </button>
  ) : null

  const footerErrors = attachError || improveError

  const composerFooter = (
    <div className="flex items-center justify-between gap-2 pt-0.5">
      <div className="flex min-w-0 items-center gap-1">
        {allowAttach ? plusButton() : null}
        {improveButton}
        {footerErrors ? (
          <p className="truncate text-sn-xs text-[color:var(--r)]" role="alert">
            {footerErrors}
          </p>
        ) : null}
      </div>
      {lenLabel}
    </div>
  )

  const renderInlineComposer = () => {
    if (!stacked) {
      return (
        <div className={cn(shellClass, 'flex min-h-12 items-center gap-0.5 pl-1.5 pr-3')}>
          {allowAttach ? plusButton(true) : <span className="size-9 shrink-0" aria-hidden />}
          <textarea
            ref={inlineRef}
            id={id}
            value={value}
            disabled={disabled || improving}
            onFocus={() => setFocused(true)}
            onBlur={() => window.setTimeout(() => setFocused(false), 120)}
            onChange={(e) => textChange(e.target.value)}
            onKeyDown={onInlineKeyDown}
            placeholder={placeholder}
            maxLength={effectiveCap}
            rows={1}
            spellCheck
            className={cn(
              textareaClass,
              'min-h-6 max-h-6 min-w-0 flex-1 resize-none py-0 leading-6',
            )}
          />
          {onImprove ? (
            <button
              type="button"
              disabled={disabled || improving || !value.trim()}
              onClick={() => onImprove()}
              className="mr-1 inline-flex size-8 shrink-0 items-center justify-center rounded-full text-[color:var(--blue)] transition-colors hover:bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] disabled:opacity-40"
              aria-label={improveLabel}
              title={improveLabel}
            >
              {improving ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
              ) : (
                <Sparkles className="size-3.5" aria-hidden />
              )}
            </button>
          ) : null}
        </div>
      )
    }

    return (
      <div className={cn(shellClass, 'flex flex-col gap-1 px-3 pb-2 pt-2.5')}>
        <div className="relative min-w-0 flex-1">
          {!autoGrow && showExpand ? (
            <button
              type="button"
              tabIndex={-1}
              disabled={disabled}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setExpandedOpen(true)}
              className="absolute right-0 top-0 z-[2] inline-flex size-8 items-center justify-center rounded-lg text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)]"
              aria-label={`Expand ${modalTitle}`}
              title="Expand"
            >
              <Maximize2 className="size-3.5" aria-hidden />
            </button>
          ) : null}

          <div
            ref={scrollWrapRef}
            onScroll={updateScrollFade}
            className={cn(
              'relative min-w-0',
              autoGrow
                ? 'overflow-visible'
                : 'sn-scrollbar-visible max-h-[var(--composer-max-h)] overflow-y-auto overscroll-contain',
            )}
            style={
              autoGrow
                ? undefined
                : ({ ['--composer-max-h' as string]: `${maxInlineH}px` } as CSSProperties)
            }
          >
            <textarea
              ref={inlineRef}
              id={id}
              value={value}
              disabled={disabled || improving}
              onFocus={() => setFocused(true)}
              onBlur={() => window.setTimeout(() => setFocused(false), 120)}
              onChange={(e) => textChange(e.target.value)}
              onKeyDown={onInlineKeyDown}
              placeholder={placeholder}
              maxLength={effectiveCap}
              rows={1}
              spellCheck
              className={cn(
                textareaClass,
                'block min-h-[44px] w-full py-1.5 pl-0.5',
                !autoGrow && showExpand && 'pr-9',
              )}
            />
            {!autoGrow && showExpand && showScrollFade ? (
              <div
                aria-hidden
                className="pointer-events-none absolute bottom-0 left-0 right-0 h-10 bg-gradient-to-t from-[color:var(--s3)] to-transparent"
              />
            ) : null}
          </div>
        </div>

        {composerFooter}
      </div>
    )
  }

  return (
    <>
      {allowAttach ? (
        <input
          ref={fileRef}
          type="file"
          className="hidden"
          accept=".pdf,.doc,.docx,.txt,.md,.csv,.ppt,.pptx,.xls,.xlsx"
          onChange={(e) => void handleAttach(e.target.files?.[0])}
        />
      ) : null}

      {renderInlineComposer()}

      {!autoGrow ? (
        <Dialog open={expandedOpen} onOpenChange={setExpandedOpen}>
          <DialogContent
            showCloseButton={false}
            className="flex max-h-[min(92vh,800px)] w-full max-w-[min(680px,calc(100%-1.5rem))] flex-col gap-0 overflow-hidden rounded-[1.75rem] border border-[color:var(--line2)] bg-[color:var(--s1)] p-0 text-[color:var(--t1)] shadow-[0_32px_120px_rgba(0,0,0,0.55)] ring-0 sm:max-w-[680px]"
            overlayClassName="sn-modal-blur-backdrop"
            onOpenAutoFocus={(e) => e.preventDefault()}
          >
            <header className="flex shrink-0 items-start justify-between gap-3 border-b border-[color:var(--line2)] px-5 py-4 sm:px-6">
              <div className="min-w-0 flex-1 pr-2">
                <p className="text-sn-base font-semibold tracking-tight text-[color:var(--t1)]">
                  {modalTitle}
                </p>
                {modalDescription ? (
                  <p className="mt-1 max-w-[54ch] text-sn-sm leading-relaxed text-[color:var(--t2)]">
                    {modalDescription}
                  </p>
                ) : (
                  <p className="mt-1 text-sn-xs text-[color:var(--t3)]">
                    Edits save automatically when you minimize.
                  </p>
                )}
              </div>
              <button
                type="button"
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] transition-[background-color,border-color,color] hover:border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
                aria-label="Minimize editor"
                title="Minimize"
                onClick={() => setExpandedOpen(false)}
              >
                <Minimize2 className="size-4" aria-hidden />
              </button>
            </header>

            <div className="flex min-h-0 flex-1 flex-col p-4 sm:p-5">
              <div className="flex min-h-[min(62vh,560px)] flex-1 flex-col rounded-[1.75rem] bg-[color:var(--s3)] shadow-[inset_0_0_0_1px_var(--line2)]">
                <div className="sn-scrollbar-visible min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-2">
                  <textarea
                    ref={expandedRef}
                    id={`${id}-expanded`}
                    value={value}
                    disabled={disabled || improving}
                    onChange={(e) => textChange(e.target.value)}
                    placeholder={placeholder}
                    maxLength={effectiveCap}
                    rows={1}
                    spellCheck
                    className={cn(textareaClass, 'block w-full min-h-[min(52vh,480px)] py-1')}
                  />
                </div>
                <div className="border-t border-[color:var(--line2)]/80 px-2 py-2">{composerFooter}</div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  )
}
