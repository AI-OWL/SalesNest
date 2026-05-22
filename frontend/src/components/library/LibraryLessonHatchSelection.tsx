'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, MessageCircle, Pencil, Sparkles, X } from 'lucide-react'
import { lessonHatchAssist } from '@/lib/library/lessonHatchAssist'
import { cn } from '@/lib/utils'

const HATCH_UI_ATTR = 'data-hatch-selection-ui'

type PanelMode = 'ask' | 'rewrite' | 'insert' | 'edit'

type LibraryLessonHatchSelectionProps = {
  courseId: string
  moduleId: string
  blockId: string
  containerRef: React.RefObject<HTMLElement | null>
  onLessonUpdated: () => void
  disabled?: boolean
}

function isHatchUiNode(node: EventTarget | null): boolean {
  if (!(node instanceof Node)) return false
  const el = node instanceof Element ? node : node.parentElement
  return Boolean(el?.closest(`[${HATCH_UI_ATTR}]`))
}

function getSelectionInContainer(container: HTMLElement): string {
  const sel = window.getSelection()
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return ''
  const text = sel.toString().trim()
  if (!text) return ''
  const range = sel.getRangeAt(0)
  if (!container.contains(range.commonAncestorContainer)) return ''
  return text
}

function toolbarPositionFromSelection(container: HTMLElement): { top: number; left: number } | null {
  const sel = window.getSelection()
  if (!sel?.rangeCount) return null
  const rect = sel.getRangeAt(0).getBoundingClientRect()
  const containerRect = container.getBoundingClientRect()
  return {
    top: rect.bottom - containerRect.top + container.scrollTop + 8,
    left: Math.max(8, Math.min(rect.left - containerRect.left, containerRect.width - 280)),
  }
}

export function LibraryLessonHatchSelection({
  courseId,
  moduleId,
  blockId,
  containerRef,
  onLessonUpdated,
  disabled,
}: LibraryLessonHatchSelectionProps) {
  const lockedExcerptRef = useRef('')
  const [excerpt, setExcerpt] = useState('')
  const [toolbarPos, setToolbarPos] = useState<{ top: number; left: number } | null>(null)
  const [panel, setPanel] = useState<PanelMode | null>(null)
  const [message, setMessage] = useState('')
  const [answer, setAnswer] = useState('')
  const [editText, setEditText] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  const lockExcerpt = useCallback((text: string) => {
    const t = text.trim()
    if (!t) return
    lockedExcerptRef.current = t
    setExcerpt(t)
  }, [])

  const clearAll = useCallback(() => {
    lockedExcerptRef.current = ''
    setExcerpt('')
    setToolbarPos(null)
    setPanel(null)
    setAnswer('')
    setStatus(null)
    window.getSelection()?.removeAllRanges()
  }, [])

  const openPanel = useCallback(
    (mode: PanelMode, text?: string) => {
      const ex = (text ?? lockedExcerptRef.current ?? excerpt).trim()
      if (!ex) return
      lockExcerpt(ex)
      setPanel(mode)
      setAnswer('')
      setStatus(null)
      setToolbarPos(null)
      if (mode === 'ask') {
        setMessage('What does this mean for a new rep on their first call?')
      } else if (mode === 'rewrite') {
        setMessage('Rewrite this to be clearer and more buyer-focused, using our Company DNA.')
      } else if (mode === 'insert') {
        setMessage('Add a short paragraph after this that gives a concrete example from our ICP.')
      } else if (mode === 'edit') {
        setEditText(ex)
      }
    },
    [excerpt, lockExcerpt],
  )

  const captureSelection = useCallback(() => {
    const el = containerRef.current
    if (!el || disabled) return
    const text = getSelectionInContainer(el)
    if (!text) return
    lockExcerpt(text)
    const pos = toolbarPositionFromSelection(el)
    if (pos) setToolbarPos(pos)
  }, [containerRef, disabled, lockExcerpt])

  useEffect(() => {
    const el = containerRef.current
    if (!el || disabled) return

    const onMouseUp = (e: MouseEvent) => {
      if (isHatchUiNode(e.target)) return
      window.setTimeout(captureSelection, 0)
    }

    const onDoubleClick = (e: MouseEvent) => {
      if (isHatchUiNode(e.target)) return
      window.setTimeout(() => {
        const text = getSelectionInContainer(el)
        if (text.length < 2) return
        lockExcerpt(text)
        openPanel('ask', text)
      }, 0)
    }

    el.addEventListener('mouseup', onMouseUp)
    el.addEventListener('dblclick', onDoubleClick)
    return () => {
      el.removeEventListener('mouseup', onMouseUp)
      el.removeEventListener('dblclick', onDoubleClick)
    }
  }, [containerRef, disabled, captureSelection, lockExcerpt, openPanel])

  useEffect(() => {
    if (!panel) return
    const t = window.setTimeout(() => {
      panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }, 50)
    return () => window.clearTimeout(t)
  }, [panel])

  const activeExcerpt = lockedExcerptRef.current || excerpt

  const runAsk = async () => {
    if (!activeExcerpt) return
    setBusy(true)
    setStatus(null)
    const res = await lessonHatchAssist(courseId, moduleId, blockId, {
      mode: 'ask',
      selectedText: activeExcerpt,
      message,
      save: false,
    })
    setBusy(false)
    if (res.error) {
      setStatus(res.error)
      return
    }
    setAnswer(res.answer ?? '')
  }

  const runRewrite = async (mode: 'rewrite' | 'insert') => {
    if (!activeExcerpt) return
    setBusy(true)
    setStatus(null)
    const res = await lessonHatchAssist(courseId, moduleId, blockId, {
      mode,
      selectedText: activeExcerpt,
      message,
      save: true,
    })
    setBusy(false)
    if (res.error) {
      setStatus(res.error)
      return
    }
    setStatus(res.summary ?? 'Lesson updated.')
    onLessonUpdated()
    clearAll()
  }

  const runManualEdit = async () => {
    if (!activeExcerpt || !editText.trim()) return
    setBusy(true)
    setStatus(null)
    const res = await lessonHatchAssist(courseId, moduleId, blockId, {
      mode: 'rewrite',
      selectedText: activeExcerpt,
      message: `Replace the highlighted excerpt exactly with this admin-written text (keep surrounding content unchanged):\n\n${editText.trim()}`,
      save: true,
    })
    setBusy(false)
    if (res.error) {
      setStatus(res.error)
      return
    }
    setStatus('Your edit was saved to the lesson.')
    onLessonUpdated()
    clearAll()
  }

  const onToolbarMouseDown = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }

  const onToolbarAction = (mode: PanelMode) => (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    openPanel(mode)
  }

  if (!toolbarPos && !panel && !activeExcerpt) return null

  return (
    <>
      {toolbarPos && !panel ? (
        <div
          className="pointer-events-none absolute inset-0 z-30"
          aria-hidden={false}
          {...{ [HATCH_UI_ATTR]: '' }}
        >
          <div
            className="pointer-events-auto absolute z-40 flex flex-wrap items-center gap-1 rounded-lg bg-[color:var(--s1)] p-1 shadow-[0_8px_32px_rgba(0,0,0,0.45)] ring-1 ring-[color:var(--line)]/50"
            style={{ top: toolbarPos.top, left: toolbarPos.left, maxWidth: 'min(100%, 320px)' }}
            onMouseDown={onToolbarMouseDown}
          >
          <button
            type="button"
            className="inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-[12px] font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
            onMouseDown={onToolbarMouseDown}
            onClick={onToolbarAction('ask')}
          >
            <MessageCircle className="size-3.5 text-[color:var(--blue)]" aria-hidden="true" />
            Ask Hatch
          </button>
          <button
            type="button"
            className="inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-[12px] font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
            onMouseDown={onToolbarMouseDown}
            onClick={onToolbarAction('rewrite')}
          >
            <Sparkles className="size-3.5 text-[color:var(--pu)]" aria-hidden="true" />
            Improve
          </button>
          <button
            type="button"
            className="inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-[12px] font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
            onMouseDown={onToolbarMouseDown}
            onClick={onToolbarAction('edit')}
          >
            <Pencil className="size-3.5" aria-hidden="true" />
            Edit
          </button>
          <button
            type="button"
            className="inline-flex size-8 items-center justify-center rounded-md text-[color:var(--t3)] hover:bg-[color:var(--s3)]"
            onMouseDown={onToolbarMouseDown}
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              clearAll()
            }}
            aria-label="Dismiss"
          >
            <X className="size-3.5" />
          </button>
          </div>
        </div>
      ) : null}

      {panel ? (
        <div
          ref={panelRef}
          className="relative z-30 mt-4 rounded-xl bg-[color:var(--s1)] p-4 ring-1 ring-[color:var(--line)]/40"
          {...{ [HATCH_UI_ATTR]: '' }}
        >
          <div className="flex items-start justify-between gap-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
              Hatch · {panel === 'ask' ? 'Ask' : panel === 'edit' ? 'Edit' : 'Improve'}
            </p>
            <button
              type="button"
              className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-[color:var(--t3)] hover:bg-[color:var(--s3)]"
              onClick={clearAll}
              aria-label="Close Hatch panel"
            >
              <X className="size-3.5" />
            </button>
          </div>

          <p className="mt-1 line-clamp-3 text-[13px] italic text-[color:var(--t2)]">
            &ldquo;{activeExcerpt}&rdquo;
          </p>

          {panel === 'ask' ? (
            <div className="mt-4 space-y-3">
              <label className="text-[12px] font-medium text-[color:var(--t2)]" htmlFor="hatch-ask-q">
                Your question
              </label>
              <textarea
                id="hatch-ask-q"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={2}
                className="w-full resize-y rounded-lg bg-[color:var(--bg)] px-3 py-2 text-[14px] text-[color:var(--t1)] ring-1 ring-[color:var(--line)]/60 focus:ring-[color:var(--blue)]/40"
              />
              <button
                type="button"
                disabled={busy}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-[color:var(--blue)] px-4 text-[13px] font-semibold text-white disabled:opacity-50"
                onClick={() => void runAsk()}
              >
                {busy ? <Loader2 className="size-4 animate-spin" /> : <MessageCircle className="size-4" />}
                Ask Hatch
              </button>
              {answer ? (
                <div className="rounded-lg bg-[color:var(--bg)] p-3 text-[14px] leading-relaxed text-[color:var(--t2)] whitespace-pre-wrap">
                  {answer}
                </div>
              ) : null}
            </div>
          ) : null}

          {panel === 'rewrite' || panel === 'insert' ? (
            <div className="mt-4 space-y-3">
              <label className="text-[12px] font-medium text-[color:var(--t2)]" htmlFor="hatch-rewrite">
                Tell Hatch how to update this
              </label>
              <textarea
                id="hatch-rewrite"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={3}
                className="w-full resize-y rounded-lg bg-[color:var(--bg)] px-3 py-2 text-[14px] text-[color:var(--t1)] ring-1 ring-[color:var(--line)]/60 focus:ring-[color:var(--blue)]/40"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  className="inline-flex h-9 items-center gap-2 rounded-lg bg-[color:var(--blue)] px-4 text-[13px] font-semibold text-white disabled:opacity-50"
                  onClick={() => void runRewrite(panel === 'insert' ? 'insert' : 'rewrite')}
                >
                  {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                  Apply to lesson
                </button>
                <button
                  type="button"
                  className="inline-flex h-9 items-center rounded-lg px-3 text-[13px] text-[color:var(--t2)] hover:bg-[color:var(--s3)]"
                  onClick={clearAll}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : null}

          {panel === 'edit' ? (
            <div className="mt-4 space-y-3">
              <label className="text-[12px] font-medium text-[color:var(--t2)]" htmlFor="hatch-edit">
                Your replacement text
              </label>
              <textarea
                id="hatch-edit"
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                rows={4}
                className="w-full resize-y rounded-lg bg-[color:var(--bg)] px-3 py-2 text-[14px] text-[color:var(--t1)] ring-1 ring-[color:var(--line)]/60 focus:ring-[color:var(--blue)]/40"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  className="inline-flex h-9 items-center rounded-lg bg-[color:var(--blue)] px-4 text-[13px] font-semibold text-white disabled:opacity-50"
                  onClick={() => void runManualEdit()}
                >
                  {busy ? <Loader2 className="size-4 animate-spin" /> : 'Save to lesson'}
                </button>
                <button
                  type="button"
                  className="inline-flex h-9 items-center rounded-lg px-3 text-[13px] text-[color:var(--t2)] hover:bg-[color:var(--s3)]"
                  onClick={clearAll}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : null}

          {status ? (
            <p
              className={cn(
                'mt-3 text-[13px]',
                /fail|error/i.test(status) ? 'text-[color:var(--r)]' : 'text-[color:var(--g)]',
              )}
              role="status"
            >
              {status}
            </p>
          ) : null}
        </div>
      ) : null}

      {!panel ? (
        <p className="relative z-30 mt-3 text-[11px] text-[color:var(--t3)]">
          Select text, then Ask Hatch, Improve, or Edit.
        </p>
      ) : null}
    </>
  )
}
