'use client'

import { useState } from 'react'
import { X } from 'lucide-react'

export function TagChips({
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
    const next = draft.trim()
    if (!next || values.includes(next)) return
    onChange([...values, next])
    setDraft('')
  }
  return (
    <div>
      <p className="text-sn-xs font-semibold text-[color:var(--t2)]">{label}</p>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {values.map((value) => (
          <span
            key={value}
            className="inline-flex items-center gap-1 rounded-md bg-[color:var(--s3)] px-2 py-1 text-sn-xs text-[color:var(--t1)]"
          >
            {value}
            <button
              type="button"
              aria-label={`Remove ${value}`}
              className="text-[color:var(--t3)] hover:text-[color:var(--t1)]"
              onClick={() => onChange(values.filter((item) => item !== value))}
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
      </div>
      <input
        value={draft}
        placeholder={placeholder || 'Add and press Enter'}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            add()
          }
        }}
        className="mt-2 h-10 w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-sn-sm text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
      />
    </div>
  )
}
