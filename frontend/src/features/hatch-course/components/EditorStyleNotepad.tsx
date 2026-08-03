'use client'

import { useEffect, useState } from 'react'
import {
  Bold,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Undo2,
  Underline,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'

type EditorStyleNotepadProps = {
  open: boolean
  onClose: () => void
  className?: string
}

type UndoSnapshot = {
  value: string
  selectionStart: number
  selectionEnd: number
}

const UNDO_LIMIT = 40

const HEADING_RE = /^#{1,2}\s+/
const BULLET_RE = /^[•*-]\s+/
const NUMBER_RE = /^\d+\.\s+/

/** Module-level so style actions and undo share one stack while the bar is open. */
let undoStack: UndoSnapshot[] = []
let lastEditTarget: HTMLInputElement | HTMLTextAreaElement | null = null
let lastSelection: { start: number; end: number } | null = null

function rememberTarget(el: HTMLInputElement | HTMLTextAreaElement) {
  lastEditTarget = el
  const start = el.selectionStart
  const end = el.selectionEnd
  if (typeof start === 'number' && typeof end === 'number') {
    lastSelection = { start, end }
  }
}

function getEditableTarget(): HTMLInputElement | HTMLTextAreaElement | null {
  const el = document.activeElement
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    if (el.disabled || el.readOnly) return null
    rememberTarget(el)
    return el
  }
  if (
    lastEditTarget &&
    lastEditTarget.isConnected &&
    !lastEditTarget.disabled &&
    !lastEditTarget.readOnly
  ) {
    return lastEditTarget
  }
  return null
}

function getSelectionRange(el: HTMLInputElement | HTMLTextAreaElement): {
  start: number
  end: number
} {
  const liveStart = el.selectionStart
  const liveEnd = el.selectionEnd
  if (
    typeof liveStart === 'number' &&
    typeof liveEnd === 'number' &&
    liveEnd > liveStart
  ) {
    return { start: liveStart, end: liveEnd }
  }
  if (lastEditTarget === el && lastSelection && lastSelection.end > lastSelection.start) {
    return lastSelection
  }
  return {
    start: liveStart ?? lastSelection?.start ?? 0,
    end: liveEnd ?? lastSelection?.end ?? 0,
  }
}

/**
 * Programmatic value write that React controlled inputs actually pick up.
 * Must reset `_valueTracker` or onChange is skipped after the first native set.
 */
function setNativeValue(
  el: HTMLInputElement | HTMLTextAreaElement,
  next: string,
  selectionStart: number,
  selectionEnd: number = selectionStart,
) {
  const previous = el.value
  const prototype = Object.getPrototypeOf(el) as HTMLInputElement | HTMLTextAreaElement
  const protoDesc = Object.getOwnPropertyDescriptor(prototype, 'value')
  const ownDesc = Object.getOwnPropertyDescriptor(el, 'value')

  if (protoDesc?.set && ownDesc?.set && protoDesc.set !== ownDesc.set) {
    protoDesc.set.call(el, next)
  } else if (protoDesc?.set) {
    protoDesc.set.call(el, next)
  } else if (ownDesc?.set) {
    ownDesc.set.call(el, next)
  } else {
    el.value = next
  }

  const tracker = (
    el as unknown as { _valueTracker?: { setValue: (v: string) => void } }
  )._valueTracker
  tracker?.setValue(previous)

  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
  el.focus()
  const max = next.length
  try {
    el.setSelectionRange(Math.min(selectionStart, max), Math.min(selectionEnd, max))
  } catch {
    /* some input types reject setSelectionRange */
  }
}

function pushUndo(el: HTMLInputElement | HTMLTextAreaElement) {
  rememberTarget(el)
  undoStack.push({
    value: el.value,
    selectionStart: el.selectionStart ?? el.value.length,
    selectionEnd: el.selectionEnd ?? el.value.length,
  })
  if (undoStack.length > UNDO_LIMIT) undoStack.shift()
}

/** Wrap selection with markers; click again to unwrap. No-op if nothing selected. */
function applyWrap(before: string, after: string = before) {
  const el = getEditableTarget()
  if (!el) return
  let { start, end } = getSelectionRange(el)
  if (end <= start) return

  const value = el.value
  let selected = value.slice(start, end)

  // Markers sit just outside the selection → unwrap those.
  if (
    start >= before.length &&
    value.slice(start - before.length, start) === before &&
    value.slice(end, end + after.length) === after
  ) {
    pushUndo(el)
    const next = value.slice(0, start - before.length) + selected + value.slice(end + after.length)
    const nextStart = start - before.length
    const nextEnd = nextStart + selected.length
    setNativeValue(el, next, nextStart, nextEnd)
    lastSelection = { start: nextStart, end: nextEnd }
    return
  }

  // Selection already includes the markers → unwrap inner text.
  if (
    selected.startsWith(before) &&
    selected.endsWith(after) &&
    selected.length > before.length + after.length
  ) {
    pushUndo(el)
    const inner = selected.slice(before.length, selected.length - after.length)
    const next = value.slice(0, start) + inner + value.slice(end)
    setNativeValue(el, next, start, start + inner.length)
    lastSelection = { start, end: start + inner.length }
    return
  }

  pushUndo(el)
  const next = value.slice(0, start) + before + selected + after + value.slice(end)
  const innerStart = start + before.length
  const innerEnd = innerStart + selected.length
  setNativeValue(el, next, innerStart, innerEnd)
  lastSelection = { start: innerStart, end: innerEnd }
}

function lineRange(value: string, start: number, end: number): { from: number; to: number } {
  const from = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1
  let to: number
  if (end > start && value[end - 1] === '\n') {
    to = end - 1
  } else {
    const nl = value.indexOf('\n', Math.max(end, start))
    to = nl === -1 ? value.length : nl
  }
  return { from, to: Math.max(from, to) }
}

function stripLinePrefix(line: string): string {
  return line.replace(HEADING_RE, '').replace(BULLET_RE, '').replace(NUMBER_RE, '')
}

function applyLineStyle(kind: 'heading' | 'bullet' | 'number') {
  const el = getEditableTarget()
  if (!el) return

  const sel = getSelectionRange(el)
  const value = el.value
  const { from, to } = lineRange(value, sel.start, sel.end)
  const block = value.slice(from, to)
  if (!block.length && sel.end <= sel.start) {
    // Empty line at caret , still allow inserting a prefix.
  }

  const lines = block.length ? block.split('\n') : ['']
  const isHeading = (line: string) => HEADING_RE.test(line)
  const isBullet = (line: string) => BULLET_RE.test(line)
  const isNumber = (line: string) => NUMBER_RE.test(line)

  const allOn =
    kind === 'heading'
      ? lines.every(isHeading)
      : kind === 'bullet'
        ? lines.every(isBullet)
        : lines.every(isNumber)

  pushUndo(el)

  const nextLines = lines.map((line, index) => {
    const body = stripLinePrefix(line)
    if (allOn) return body
    if (kind === 'heading') return `## ${body}`
    if (kind === 'bullet') return `• ${body}`
    return `${index + 1}. ${body}`
  })

  const replacement = nextLines.join('\n')
  const next = value.slice(0, from) + replacement + value.slice(to)
  setNativeValue(el, next, from, from + replacement.length)
  lastSelection = { start: from, end: from + replacement.length }
}

function undoLastStyleEdit(): boolean {
  const snapshot = undoStack.pop()
  if (!snapshot) return false
  const el = getEditableTarget()
  if (!el) {
    // Keep snapshot if focus was lost mid-click; user can focus field and undo again.
    undoStack.push(snapshot)
    return false
  }
  lastEditTarget = el
  setNativeValue(el, snapshot.value, snapshot.selectionStart, snapshot.selectionEnd)
  lastSelection = {
    start: snapshot.selectionStart,
    end: snapshot.selectionEnd,
  }
  return true
}

function clearUndoStack() {
  undoStack = []
  lastEditTarget = null
  lastSelection = null
}

const TOOLS: {
  id: string
  label: string
  icon: typeof Bold
  action: () => void
}[] = [
  { id: 'bold', label: 'Bold', icon: Bold, action: () => applyWrap('**') },
  { id: 'italic', label: 'Italic', icon: Italic, action: () => applyWrap('_') },
  { id: 'underline', label: 'Underline', icon: Underline, action: () => applyWrap('<u>', '</u>') },
  { id: 'heading', label: 'Heading', icon: Heading2, action: () => applyLineStyle('heading') },
  { id: 'bullet', label: 'Bullets', icon: List, action: () => applyLineStyle('bullet') },
  { id: 'number', label: 'Numbers', icon: ListOrdered, action: () => applyLineStyle('number') },
]

/** Slim style bar inside the editor , never steals a whole column. */
export function EditorStyleNotepad({ open, onClose, className }: EditorStyleNotepadProps) {
  const [canUndo, setCanUndo] = useState(false)

  const refreshCanUndo = () => setCanUndo(undoStack.length > 0)

  useEffect(() => {
    if (!open) {
      clearUndoStack()
      setCanUndo(false)
      return
    }
    refreshCanUndo()

    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'z' || event.shiftKey) {
        return
      }
      if (undoStack.length === 0) return
      event.preventDefault()
      event.stopPropagation()
      undoLastStyleEdit()
      refreshCanUndo()
    }

    const onFocusIn = (event: FocusEvent) => {
      const t = event.target
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) {
        rememberTarget(t)
      }
    }

    const onSelectionChange = () => {
      const el = document.activeElement
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
        rememberTarget(el)
      }
    }

    window.addEventListener('keydown', onKeyDown, true)
    document.addEventListener('focusin', onFocusIn)
    document.addEventListener('selectionchange', onSelectionChange)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('focusin', onFocusIn)
      document.removeEventListener('selectionchange', onSelectionChange)
    }
  }, [open])

  if (!open) return null

  return (
    <div
      className={cn(
        'mx-4 flex h-10 shrink-0 items-center gap-0.5 rounded-lg bg-[color:var(--s2)] px-3',
        className,
      )}
      aria-label="Style notepad"
    >
      <div className="flex flex-1 items-center gap-0.5">
        <button
          type="button"
          title="Undo (⌘Z / Ctrl+Z)"
          aria-label="Undo"
          disabled={!canUndo}
          onMouseDown={(e) => {
            e.preventDefault()
            undoLastStyleEdit()
            refreshCanUndo()
          }}
          className="inline-flex size-7 items-center justify-center rounded-md text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s1)] hover:text-[color:var(--t1)] disabled:pointer-events-none disabled:opacity-35"
        >
          <Undo2 className="size-3.5" aria-hidden />
        </button>
        <span className="mx-1 h-4 w-px bg-[color:var(--line)]" aria-hidden />
        {TOOLS.map(({ id, label, icon: Icon, action }, index) => (
          <span key={id} className="contents">
            {index === 3 ? (
              <span className="mx-1 h-4 w-px bg-[color:var(--line)]" aria-hidden />
            ) : null}
            <button
              type="button"
              title={
                id === 'bold' || id === 'italic' || id === 'underline'
                  ? `${label} (select text first)`
                  : label
              }
              aria-label={label}
              onMouseDown={(e) => {
                e.preventDefault()
                action()
                refreshCanUndo()
              }}
              className="inline-flex size-7 items-center justify-center rounded-md text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s1)] hover:text-[color:var(--t1)]"
            >
              <Icon className="size-3.5" aria-hidden />
            </button>
          </span>
        ))}
      </div>
      <button
        type="button"
        onClick={onClose}
        className="inline-flex size-7 items-center justify-center rounded-md text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s1)] hover:text-[color:var(--t1)]"
        aria-label="Close style bar"
      >
        <X className="size-3.5" />
      </button>
    </div>
  )
}
