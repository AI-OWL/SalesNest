'use client'

import { cn } from '@/lib/utils'
import { editorFieldLabel, hairlineInputClass, hairlineTextareaClass } from './adminEditorStyles'

type HairlineFieldProps = {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  multiline?: boolean
  rows?: number
  className?: string
}

export function HairlineField({
  label,
  value,
  onChange,
  placeholder,
  multiline = false,
  rows = 3,
  className,
}: HairlineFieldProps) {
  return (
    <div className={cn('space-y-2', className)}>
      <label className={editorFieldLabel}>{label}</label>
      {multiline ? (
        <textarea
          className={hairlineTextareaClass}
          rows={rows}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
        />
      ) : (
        <input
          className={hairlineInputClass}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
        />
      )}
    </div>
  )
}

export { hairlineInputClass as hairlineInput, hairlineTextareaClass as hairlineTextarea }
