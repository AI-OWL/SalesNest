'use client'

import { useState } from 'react'

export function TagField({
  label,
  values,
  onChange,
  placeholder,
}: {
  label: string
  values: string[]
  onChange: (next: string[]) => void
  placeholder?: string
}) {
  const [draft, setDraft] = useState('')
  function add() {
    const value = draft.trim()
    if (!value || values.includes(value)) return
    onChange([...values, value])
    setDraft('')
  }
  return (
    <label className="block text-sn-xs font-semibold text-[color:var(--t2)]">
      {label}
      <div className="mt-1 flex flex-wrap gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] p-2">
        {values.map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => onChange(values.filter((item) => item !== value))}
            className="rounded-md bg-[color:var(--s3)] px-2 py-1 text-sn-xs text-[color:var(--t1)] hover:bg-[color:var(--s4)]"
          >
            {value} ×
          </button>
        ))}
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              add()
            }
          }}
          onBlur={add}
          placeholder={placeholder || 'Add and press Enter'}
          className="min-w-[140px] flex-1 bg-transparent px-1 py-1 text-sn-sm text-[color:var(--t1)] outline-none"
        />
      </div>
    </label>
  )
}
