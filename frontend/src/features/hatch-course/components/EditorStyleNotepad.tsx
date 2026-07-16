'use client'

import {
  Bold,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Underline,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'

type EditorStyleNotepadProps = {
  open: boolean
  onClose: () => void
  className?: string
}

function getEditableTarget(): HTMLInputElement | HTMLTextAreaElement | null {
  const el = document.activeElement
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    if (el.disabled || el.readOnly) return null
    return el
  }
  return null
}

function applyWrap(before: string, after: string = before) {
  const el = getEditableTarget()
  if (!el) return
  const start = el.selectionStart ?? 0
  const end = el.selectionEnd ?? 0
  const value = el.value
  const selected = value.slice(start, end) || 'text'
  const next = value.slice(0, start) + before + selected + after + value.slice(end)
  const nativeSet = Object.getOwnPropertyDescriptor(el.constructor.prototype, 'value')?.set
  nativeSet?.call(el, next)
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.focus()
  const cursor = start + before.length + selected.length + after.length
  el.setSelectionRange(cursor, cursor)
}

function applyLinePrefix(prefix: string) {
  const el = getEditableTarget()
  if (!el) return
  const start = el.selectionStart ?? 0
  const value = el.value
  const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1
  const next = value.slice(0, lineStart) + prefix + value.slice(lineStart)
  const nativeSet = Object.getOwnPropertyDescriptor(el.constructor.prototype, 'value')?.set
  nativeSet?.call(el, next)
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.focus()
  const cursor = start + prefix.length
  el.setSelectionRange(cursor, cursor)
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
  { id: 'heading', label: 'Heading', icon: Heading2, action: () => applyLinePrefix('## ') },
  { id: 'bullet', label: 'Bullets', icon: List, action: () => applyLinePrefix('• ') },
  { id: 'number', label: 'Numbers', icon: ListOrdered, action: () => applyLinePrefix('1. ') },
]

/** Slim style bar inside the editor — never steals a whole column. */
export function EditorStyleNotepad({ open, onClose, className }: EditorStyleNotepadProps) {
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
        {TOOLS.map(({ id, label, icon: Icon, action }, index) => (
          <span key={id} className="contents">
            {index === 3 ? (
              <span className="mx-1 h-4 w-px bg-[color:var(--line)]" aria-hidden />
            ) : null}
            <button
              type="button"
              title={label}
              aria-label={label}
              onMouseDown={(e) => {
                e.preventDefault()
                action()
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
