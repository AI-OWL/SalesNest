'use client'

import { Plus, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { editorFieldLabel, editorNestedCardClass, hairlineInputClass } from './adminEditorStyles'

type BulletListEditorProps = {
  label: string
  items: string[]
  onChange: (items: string[]) => void
  placeholder?: string
  className?: string
}

export function BulletListEditor({
  label,
  items,
  onChange,
  placeholder = 'Bullet text',
  className,
}: BulletListEditorProps) {
  const rows = items.length > 0 ? items : ['']

  const updateAt = (index: number, value: string) => {
    const next = [...rows]
    next[index] = value
    onChange(next)
  }

  const removeAt = (index: number) => {
    const next = rows.filter((_, i) => i !== index)
    onChange(next.length > 0 ? next : [''])
  }

  const addLine = () => {
    onChange([...rows, ''])
  }

  return (
    <div className={cn('space-y-3', className)}>
      <label className={editorFieldLabel}>{label}</label>
      <div className={cn(editorNestedCardClass, 'px-4 py-2')}>
        <ul className="space-y-0">
          {rows.map((line, index) => (
            <li
              key={index}
              className="group flex items-center gap-3 border-b border-[color:var(--line2)] py-2.5 last:border-b-0"
            >
            <span
              className="mt-0.5 size-1.5 shrink-0 rounded-full bg-[color:var(--blue)] opacity-60"
              aria-hidden
            />
            <input
              className={cn(hairlineInputClass, 'flex-1 border-b-0 py-0 focus:border-b-0')}
              value={line}
              onChange={(e) => updateAt(index, e.target.value)}
              placeholder={placeholder}
            />
            <button
              type="button"
              onClick={() => removeAt(index)}
              className="shrink-0 rounded-md p-1.5 text-[color:var(--t3)] opacity-0 transition-all hover:bg-[color:var(--s2)] hover:text-[color:var(--rt)] group-hover:opacity-100 focus:opacity-100"
              aria-label="Remove line"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </li>
        ))}
        </ul>
      </div>
      <button
        type="button"
        onClick={addLine}
        className="inline-flex items-center gap-1.5 rounded-md px-1 py-1 text-[13px] font-medium text-[color:var(--blue)] transition-colors hover:bg-[color:var(--bt)]"
      >
        <Plus className="h-3.5 w-3.5" />
        Add line
      </button>
    </div>
  )
}
