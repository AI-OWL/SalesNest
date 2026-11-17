'use client'

import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { editorGhostBtnClass, editorPrimaryBtnClass } from './adminEditorStyles'

type EditorSaveRowProps = {
  saving: boolean
  saved: boolean
  onSave: () => void
  label?: string
  minimal?: boolean
}

export function EditorSaveRow({
  saving,
  saved,
  onSave,
  label = 'Save',
  minimal = false,
}: EditorSaveRowProps) {
  if (minimal) {
    return (
      <div className="mt-auto flex w-full shrink-0 justify-end border-t border-[color:var(--line)] pt-6">
        <button
          type="button"
          className={cn(
            editorGhostBtnClass,
            'text-[color:var(--blue)]',
            saved && !saving && 'text-[color:var(--t3)]',
          )}
          onClick={onSave}
          disabled={saving}
        >
          {saving ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
          {saving ? 'Saving…' : saved ? 'Saved' : label}
        </button>
      </div>
    )
  }

  return (
    <div className="mt-8 flex flex-wrap items-center justify-end gap-3 py-3">
      <button
        type="button"
        className={cn(editorPrimaryBtnClass, saved && 'bg-[color:var(--g)]')}
        onClick={onSave}
        disabled={saving}
      >
        {saving ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
        {saving ? 'Saving…' : saved ? 'Saved' : label}
      </button>
    </div>
  )
}