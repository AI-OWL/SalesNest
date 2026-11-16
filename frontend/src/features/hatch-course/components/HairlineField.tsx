'use client'

import { cn } from '@/lib/utils'
import { EditorExpandableTextarea } from './EditorExpandableTextarea'
import {
  docBodyTextareaClass,
  docTitleInputClass,
  editorFieldLabel,
  editorInputClass,
  editorTextareaClass,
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
  variant?: 'field' | 'docTitle' | 'docBody' | 'line' | 'soft'
  /** When false, label is screen-reader only (Overleaf-style). */
  showLabel?: boolean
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
  showLabel = true,
}: HairlineFieldProps) {
  const effectivePlaceholder =
    placeholder !== undefined
      ? placeholder
      : showLabel
        ? label
        : '';

  if (variant === 'docTitle') {
    return (
      <div className={cn(className)}>
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={effectivePlaceholder}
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

  if (variant === 'line') {
    return (
      <div className={cn(className)}>
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={effectivePlaceholder}
          rows={1}
          aria-label={label}
          className={cn(hairlineInputClass, 'min-h-0 resize-none overflow-hidden sn-scrollbar-none')}
          onInput={(e) => {
            const el = e.currentTarget
            el.style.height = '0px'
            el.style.height = `${el.scrollHeight}px`
          }}
          ref={(el) => {
            if (!el) return
            el.style.height = '0px'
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
          placeholder={effectivePlaceholder}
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

  const soft = variant === 'soft';

  return (
    <div className={cn(showLabel ? 'space-y-1.5' : '', className)}>
      {showLabel ? (
        <label className={cn(editorFieldLabel, soft && 'normal-case tracking-normal text-sn-sm font-medium')}>
          {label}
        </label>
      ) : null}
      {multiline ? (
        soft ? (
          <textarea
            className={editorTextareaClass}
            rows={rows}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            aria-label={label}
          />
        ) : (
          <EditorExpandableTextarea
            className={hairlineTextareaClass}
            rows={rows}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            modalTitle={label}
          />
        )
      ) : (
        <input
          className={soft ? editorInputClass : hairlineInputClass}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          aria-label={label}
        />
      )}
    </div>
  )
}

export { hairlineInputClass as hairlineInput, hairlineTextareaClass as hairlineTextarea }
