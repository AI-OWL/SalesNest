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

export function EditorSaveRow({ saving, saved, onSave, label = 'Save' }: EditorSaveRowProps) {
  return (
    <div className="mt-10 flex flex-wrap items-center justify-end gap-3 pt-2">
      {saved ? (
        <span
          className="inline-flex items-center gap-1.5 rounded-full bg-[color:var(--gt)] px-3 py-1 text-[12px] font-semibold text-[color:var(--g)]"
          role="status"
        >
          <Check className="size-3.5" aria-hidden />
          Lesson saved
        </span>
      ) : null}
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
