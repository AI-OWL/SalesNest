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

export function EditorSaveRow({ saving, saved, onSave, label = 'Save changes' }: EditorSaveRowProps) {
  return (
    <div className="mt-10 flex items-center justify-end gap-3 border-t border-[color:var(--line2)] pt-5">
      {saved ? (
        <span className="flex items-center gap-1.5 text-[13px] font-medium text-[color:var(--g)]">
          <Check className="size-4" aria-hidden />
          Saved
        </span>
      ) : null}
      <button
        type="button"
        className={cn(editorPrimaryBtnClass, 'min-w-[8.5rem]', saved && 'bg-[color:var(--g)]')}
        onClick={onSave}
        disabled={saving}
      >
        {saving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        {saving ? 'Saving…' : label}
      </button>
    </div>
  )
}
