'use client'

import { useEffect, useState } from 'react'
import { EditorSaveRow } from './EditorSaveRow'
import { EditorField } from './EditorField'
import { EditorExpandableTextarea } from './EditorExpandableTextarea'
import { editorTextareaClass } from './adminEditorStyles'

type JsonContentEditorProps = {
  blockId: string
  value: Record<string, unknown>
  saving: boolean
  saved: boolean
  onSave: (content: Record<string, unknown>) => void | Promise<void>
  onDraftChange?: (content: Record<string, unknown>) => void
  onDirtyChange?: (dirty: boolean) => void
}

export function JsonContentEditor({
  blockId,
  value,
  saving,
  saved,
  onSave,
  onDraftChange,
  onDirtyChange,
}: JsonContentEditorProps) {
  const [text, setText] = useState(() => JSON.stringify(value, null, 2))
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setText(JSON.stringify(value, null, 2))
    setError(null)
    onDirtyChange?.(false)
  }, [blockId, onDirtyChange, value])

  const handleSave = () => {
    try {
      const parsed = JSON.parse(text) as unknown
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        setError('This content needs to be one set of lesson details.')
        return
      }
      setError(null)
      void onSave(parsed as Record<string, unknown>)
    } catch {
      setError('This content could not be read. Check the formatting and try again.')
    }
  }

  const isEmpty = Object.keys(value).length === 0

  return (
    <div className="space-y-4 rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] p-4">
      <EditorField
        label="Advanced lesson content"
        hint={
          isEmpty
            ? 'No fields for this step yet. Edit the lesson details below, or rebuild the module.'
            : 'Edit fields directly. Save when finished.'
        }
      >
        <EditorExpandableTextarea
          className={`${editorTextareaClass} rounded-lg bg-[color:var(--s3)] px-3 py-3 font-mono text-sn-sm leading-relaxed ring-1 ring-inset ring-[color:var(--line2)] focus-within:ring-[color:var(--blue)]`}
          rows={20}
          spellCheck={false}
          value={text}
          onChange={(e) => {
            const nextText = e.target.value
            setText(nextText)
            onDirtyChange?.(nextText !== JSON.stringify(value, null, 2))
            try {
              const parsed = JSON.parse(nextText) as unknown
              if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                onDraftChange?.(parsed as Record<string, unknown>)
              }
            } catch {
              // Keep the last valid preview while the JSON is incomplete.
            }
            if (error) setError(null)
          }}
          modalTitle="Advanced lesson content"
          modalDescription="Edit fields directly. Save when finished."
        />
      </EditorField>
      {error ? (
        <p className="text-sn-sm text-[color:var(--r)]" role="alert">
          {error}
        </p>
      ) : null}
      <EditorSaveRow saving={saving} saved={saved} onSave={handleSave} />
    </div>
  )
}
