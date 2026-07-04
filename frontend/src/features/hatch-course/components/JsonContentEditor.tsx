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
}

export function JsonContentEditor({ blockId, value, saving, saved, onSave }: JsonContentEditorProps) {
  const [text, setText] = useState(() => JSON.stringify(value, null, 2))
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setText(JSON.stringify(value, null, 2))
    setError(null)
  }, [blockId, value])

  const handleSave = () => {
    try {
      const parsed = JSON.parse(text) as unknown
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        setError('Content must be a JSON object.')
        return
      }
      setError(null)
      void onSave(parsed as Record<string, unknown>)
    } catch {
      setError('Invalid JSON. Check formatting and try again.')
    }
  }

  const isEmpty = Object.keys(value).length === 0

  return (
    <div className="space-y-4">
      <EditorField
        label="Content (JSON)"
        hint={
          isEmpty
            ? 'No structured fields for this step type yet — edit raw JSON or regenerate the module.'
            : 'Edit fields directly. Save when finished.'
        }
      >
        <EditorExpandableTextarea
          className={editorTextareaClass}
          rows={20}
          spellCheck={false}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            if (error) setError(null)
          }}
          modalTitle="Content (JSON)"
          modalDescription="Edit fields directly. Save when finished."
        />
      </EditorField>
      {error ? (
        <p className="text-[13px] text-[color:var(--r)]" role="alert">
          {error}
        </p>
      ) : null}
      <EditorSaveRow saving={saving} saved={saved} onSave={handleSave} />
    </div>
  )
}
