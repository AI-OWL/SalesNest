'use client'

import { cn } from '@/lib/utils'
import { EditorExpandableTextarea } from './EditorExpandableTextarea'
import {
  docBodyTextareaClass,
  docTitleInputClass,
  editorFieldLabel,
  hairlineInputClass,
  hairlineTextareaClass,
} from './adminEditorStyles'

type HairlineFieldProps = {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  multiline?: boolean
  rows?: number
  className?: string
  /** Document-style: title = large heading, body = prose, hide form label. */
  variant?: 'field' | 'docTitle' | 'docBody'
}

export function HairlineField({
  label,
  value,
  onChange,
  placeholder,
  multiline = false,
  rows = 3,
  className,
  variant = 'field',
}: HairlineFieldProps) {
  if (variant === 'docTitle') {
    return (
      <div className={cn(className)}>
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder || label}
          rows={1}
          aria-label={label}
          className={cn(docTitleInputClass, 'sn-scrollbar-none')}
          onInput={(e) => {
            const el = e.currentTarget
            el.style.height = 'auto'
            el.style.height = `${el.scrollHeight}px`
          }}
          ref={(el) => {
            if (!el) return
            el.style.height = 'auto'
            el.style.height = `${el.scrollHeight}px`
          }}
        />
      </div>
    )
  }

  if (variant === 'docBody') {
    return (
      <div className={cn(className)}>
        <textarea
          className={cn(docBodyTextareaClass, 'sn-scrollbar-none')}
          rows={rows}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder || label}
          aria-label={label}
          onInput={(e) => {
            const el = e.currentTarget
            el.style.height = 'auto'
            el.style.height = `${Math.max(el.scrollHeight, 192)}px`
          }}
          ref={(el) => {
            if (!el) return
            el.style.height = 'auto'
            el.style.height = `${Math.max(el.scrollHeight, 192)}px`
          }}
        />
      </div>
    )
  }

  return (
    <div className={cn('space-y-1.5', className)}>
      <label className={editorFieldLabel}>{label}</label>
      {multiline ? (
        <EditorExpandableTextarea
          className={hairlineTextareaClass}
          rows={rows}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          modalTitle={label}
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
