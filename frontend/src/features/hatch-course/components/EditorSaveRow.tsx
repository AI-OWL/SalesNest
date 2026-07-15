'use client'

import { Check, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { editorPrimaryBtnClass } from './adminEditorStyles'

type EditorSaveRowProps = {
  saving: boolean
  saved: boolean
  onSave: () => void
  label?: string
}

export function EditorSaveRow({ saving, saved, onSave, label = 'Save lesson' }: EditorSaveRowProps) {
  return (
    <div
      data-editor-save-row
      className="mt-8 flex flex-wrap items-center justify-between gap-3 py-3"
    >
      <div className="min-h-[28px]">
        {saved ? (
          <span
            className="inline-flex items-center gap-1.5 rounded-lg bg-[color:var(--gt)] px-2.5 py-1 text-[12px] font-medium text-[color:var(--g)]"
            role="status"
          >
            <Check className="size-3.5" aria-hidden />
            Saved
          </span>
        ) : (
          <span className="text-[12px] font-medium text-[color:var(--t2)]">Changes stay local until you save</span>
        )}
      </div>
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
