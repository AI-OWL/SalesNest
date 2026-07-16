'use client'

import { useEffect, useLayoutEffect, useRef, useState, type TextareaHTMLAttributes } from 'react'
import { Maximize2 } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { editorOutlineBtnClass, editorPrimaryBtnClass } from './adminEditorStyles'

type EditorExpandableTextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  modalTitle?: string
  modalDescription?: string
}

const modalTextareaClass =
  'w-full min-h-[min(52vh,420px)] resize-y rounded-xl bg-[color:var(--s3)] px-4 py-3.5 text-[15px] leading-[1.65] text-[color:var(--t1)] outline-none ring-1 ring-[color:var(--line2)] placeholder:text-[color:var(--t2)] transition-shadow focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40'

export function EditorExpandableTextarea({
  modalTitle = 'Edit text',
  modalDescription,
  className,
  value,
  onChange,
  disabled,
  placeholder,
  ...rest
}: EditorExpandableTextareaProps) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const modalRef = useRef<HTMLTextAreaElement>(null)
  const inlineRef = useRef<HTMLTextAreaElement>(null)
  const [hasLongContent, setHasLongContent] = useState(false)

  const strValue = typeof value === 'string' ? value : String(value ?? '')

  useLayoutEffect(() => {
    const textarea = inlineRef.current
    if (!textarea || !strValue.trim()) {
      setHasLongContent(false)
      return
    }

    const measure = () => {
      const width = textarea.getBoundingClientRect().width
      if (width <= 0) return

      const mirror = textarea.cloneNode(false) as HTMLTextAreaElement
      mirror.value = strValue
      mirror.style.position = 'fixed'
      mirror.style.left = '-9999px'
      mirror.style.top = '0'
      mirror.style.width = `${width}px`
      mirror.style.height = '0'
      mirror.style.minHeight = '0'
      mirror.style.maxHeight = 'none'
      mirror.style.visibility = 'hidden'
      mirror.style.pointerEvents = 'none'
      mirror.style.overflow = 'hidden'
      document.body.appendChild(mirror)

      const styles = window.getComputedStyle(mirror)
      const lineHeight = Number.parseFloat(styles.lineHeight) || 24
      const padding =
        (Number.parseFloat(styles.paddingTop) || 0) +
        (Number.parseFloat(styles.paddingBottom) || 0)
      const contentHeight = Math.max(0, mirror.scrollHeight - padding)
      setHasLongContent(contentHeight > lineHeight * 5 + 1)
      mirror.remove()
    }

    measure()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    observer?.observe(textarea)
    return () => observer?.disconnect()
  }, [strValue])

  useEffect(() => {
    if (!open) return
    setDraft(strValue)
    const t = window.setTimeout(() => {
      const el = modalRef.current
      el?.focus()
      el?.setSelectionRange(el.value.length, el.value.length)
    }, 50)
    return () => window.clearTimeout(t)
  }, [open, strValue])

  const applyDraft = () => {
    onChange?.({
      target: { value: draft },
    } as React.ChangeEvent<HTMLTextAreaElement>)
    setOpen(false)
  }

  const showExpand = !disabled && hasLongContent

  return (
    <>
      <div className="relative">
        <textarea
          ref={inlineRef}
          {...rest}
          disabled={disabled}
          value={value}
          placeholder={placeholder}
          onChange={onChange}
          className={cn(className, showExpand && 'pr-10')}
        />
        {showExpand ? (
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setOpen(true)}
            className="absolute right-0.5 top-1.5 inline-flex size-7 items-center justify-center rounded-md text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
            aria-label={`Expand ${modalTitle}`}
            title="Expand"
          >
            <Maximize2 className="size-3.5" aria-hidden />
          </button>
        ) : null}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton
          className="flex max-h-[min(92vh,820px)] w-full max-w-[min(880px,calc(100%-1.5rem))] flex-col gap-0 overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-0 text-[color:var(--t1)] shadow-[0_24px_80px_rgba(0,0,0,0.45)] ring-0 sm:max-w-[880px]"
          overlayClassName="bg-black/60 supports-backdrop-filter:backdrop-blur-[6px]"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <DialogHeader className="shrink-0 space-y-1 border-b border-[color:var(--line2)] px-6 py-5 text-left">
            <DialogTitle className="text-[1.05rem] font-semibold tracking-tight text-[color:var(--t1)]">
              {modalTitle}
            </DialogTitle>
            {modalDescription ? (
              <DialogDescription className="max-w-[60ch] text-[13px] leading-relaxed text-[color:var(--t2)]">
                {modalDescription}
              </DialogDescription>
            ) : null}
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
            <textarea
              ref={modalRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={placeholder}
              disabled={disabled}
              rows={16}
              className={modalTextareaClass}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault()
                  applyDraft()
                }
              }}
            />
          </div>

          <DialogFooter className="shrink-0 items-center gap-3 border-t border-[color:var(--line2)] px-6 py-4 sm:justify-between">
            <p className="hidden text-[12px] text-[color:var(--t2)] sm:block">
              {draft.trim().length > 0
                ? `${draft.trim().length} characters`
                : 'Press ⌘↵ or Ctrl↵ to save'}
            </p>
            <div className="flex w-full gap-2 sm:w-auto sm:justify-end">
              <button
                type="button"
                className={cn(editorOutlineBtnClass, 'h-9 px-4')}
                onClick={() => setOpen(false)}
              >
                Cancel
              </button>
              <button type="button" className={cn(editorPrimaryBtnClass, 'h-9 px-5')} onClick={applyDraft}>
                Save
              </button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
