'use client'

import type { ReactNode } from 'react'
import { Info } from 'lucide-react'
import { cn } from '@/lib/utils'

export function StepBar({
  labels,
  current,
}: {
  labels: string[]
  /** 1-based index */
  current: number
}) {
  return (
    <div className="mb-6 flex w-full items-center gap-0">
      {labels.map((label, i) => {
        const n = i + 1
        const done = n < current
        const active = n === current
        return (
          <div key={label} className="flex min-w-0 flex-1 items-center last:flex-none">
            <div className="flex min-w-0 items-center gap-2">
              <div
                className={cn(
                  'flex size-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold',
                  done && 'border-[color:var(--gb)] bg-[color:var(--gt)] text-[color:var(--g)]',
                  active && !done && 'border-[color:var(--bb)] bg-[color:var(--bt)] text-[color:var(--blue)]',
                  !active && !done && 'border-[color:var(--line)] bg-[color:var(--s3)] text-[color:var(--t3)]',
                )}
              >
                {done ? '✓' : n}
              </div>
              <span
                className={cn(
                  'hidden truncate text-[11px] font-medium sm:inline',
                  done && 'text-[color:var(--g)]',
                  active && !done && 'text-[color:var(--t1)]',
                  !active && !done && 'text-[color:var(--t3)]',
                )}
              >
                {label}
              </span>
            </div>
            {i < labels.length - 1 ? (
              <div
                className={cn(
                  'mx-2 hidden h-px min-w-[12px] flex-1 sm:block',
                  done ? 'bg-[color:var(--gb)]/35' : 'bg-[color:var(--line)]',
                )}
              />
            ) : null}
          </div>
        )
      })}
    </div>
  )
}

export function SectionCard({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <div className="mb-2.5 rounded-[10px] border border-[color:var(--line)] bg-[color:var(--s2)] px-[18px] py-4">
      <p className="mb-0.5 text-[12px] font-semibold text-[color:var(--t1)]">{title}</p>
      {sub ? <p className="mb-3 text-[11px] leading-snug text-[color:var(--t3)]">{sub}</p> : null}
      {sub ? null : <div className="mb-3" />}
      {children}
    </div>
  )
}

export function RadioOption({
  selected,
  onSelect,
  title,
  sub,
}: {
  selected: boolean
  onSelect: () => void
  title: string
  sub?: string
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'flex w-full cursor-pointer gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors duration-150',
        'border-[color:var(--line)] bg-[color:var(--s3)]',
        selected && 'border-[color:var(--bb)] bg-[color:var(--bt)]',
      )}
    >
      <span
        className={cn(
          'mt-0.5 size-4 shrink-0 rounded-full border-[1.5px]',
          selected ? 'border-[color:var(--blue)] bg-[color:var(--blue)]' : 'border-[color:var(--t3)]',
        )}
        aria-hidden
      >
        {selected ? <span className="m-[5px] block size-1.5 rounded-full bg-white" /> : null}
      </span>
      <span className="min-w-0">
        <span className="block text-[12px] font-medium text-[color:var(--t1)]">{title}</span>
        {sub ? <span className="mt-0.5 block text-[11px] text-[color:var(--t3)]">{sub}</span> : null}
      </span>
    </button>
  )
}

export function TagPill({
  label,
  selected,
  onToggle,
  disabled,
}: {
  label: string
  selected: boolean
  onToggle: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onToggle}
      className={cn(
        'rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors duration-150',
        'border-[color:var(--line)] bg-[color:var(--s3)] text-[color:var(--t2)]',
        selected && 'border-[color:var(--bb)] bg-[color:var(--bt)] font-semibold text-[color:var(--blue)]',
        disabled && !selected && 'cursor-not-allowed opacity-40',
      )}
    >
      {label}
    </button>
  )
}

export function InfoBanner({ children }: { children: ReactNode }) {
  return (
    <div className="mb-3.5 flex gap-2 rounded-lg border border-[color:var(--bb)] bg-[color:var(--bt)] px-3.5 py-2.5">
      <Info className="mt-0.5 size-3.5 shrink-0 text-[color:var(--blue)]" aria-hidden />
      <p className="text-[11px] leading-snug text-[color:var(--blue)]">{children}</p>
    </div>
  )
}

export function FlowLabel({ children }: { children: ReactNode }) {
  return <p className="mb-1.5 text-[11px] font-medium text-[color:var(--t2)]">{children}</p>
}

export function FlowInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn(
        'w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-2 text-[13px] text-[color:var(--t1)] outline-none transition-colors',
        'placeholder:text-[color:var(--t3)] focus:border-[color:var(--bb)]',
        props.className,
      )}
    />
  )
}

export function FlowTextarea(
  props: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { maxLen?: number },
) {
  const { maxLen, value, className, ...rest } = props
  const len = typeof value === 'string' ? value.length : 0
  return (
    <div>
      <textarea
        {...rest}
        value={value}
        maxLength={maxLen}
        className={cn(
          'min-h-[72px] w-full resize-y rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-2 text-[13px] leading-normal text-[color:var(--t1)] outline-none transition-colors',
          'placeholder:text-[color:var(--t3)] focus:border-[color:var(--bb)]',
          className,
        )}
      />
      {maxLen != null ? (
        <p className="mt-1 text-right text-[10px] text-[color:var(--t3)]">
          {len}/{maxLen}
        </p>
      ) : null}
    </div>
  )
}

export function ChatBubble({
  variant,
  children,
}: {
  variant: 'ai' | 'user'
  children: ReactNode
}) {
  const ai = variant === 'ai'
  return (
    <div
      className={cn(
        'max-w-[95%] rounded-[10px] border px-3.5 py-3',
        ai
          ? 'border-[color:var(--bb)] bg-[color:var(--bt)] rounded-bl-sm'
          : 'ml-auto border-[color:var(--line2)] bg-[color:var(--s3)] rounded-br-sm',
      )}
    >
      {children}
    </div>
  )
}
