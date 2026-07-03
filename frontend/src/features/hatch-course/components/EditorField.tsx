import type { ReactNode } from 'react'
import { editorFieldLabel } from './adminEditorStyles'

type EditorFieldProps = {
  label: string
  hint?: string
  children: ReactNode
}

export function EditorField({ label, hint, children }: EditorFieldProps) {
  return (
    <div className="space-y-1.5">
      <label className={editorFieldLabel}>{label}</label>
      {hint ? <p className="text-[12px] leading-relaxed text-[color:var(--t3)]">{hint}</p> : null}
      {children}
    </div>
  )
}
