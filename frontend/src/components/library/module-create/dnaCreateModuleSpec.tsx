'use client'

import {
  Fragment,
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react'
import type { LucideIcon } from 'lucide-react'
import {
  ArrowRight,
  BookOpen,
  Check,
  FileSpreadsheet,
  FileText,
  Loader2,
  Mail,
  MessageCircle,
  Mic2,
  Phone,
  Plus,
  Shield,
  Sparkles,
  Swords,
  Target,
  Trash2,
  UploadCloud,
} from 'lucide-react'
import { DNA_CONTEXT_ACCEPT, DNA_CONTEXT_MAX_FILES } from '@/lib/library/extractDnaContextFile'
import { cn } from '@/lib/utils'

export type DnaAudienceId = 'new_hire' | 'experienced' | 'manager'

const AUDIENCE_CARDS: { id: DnaAudienceId; title: string; description: string; metric: string }[] = [
  {
    id: 'new_hire',
    title: 'New hire',
    description: 'Foundation — company basics, tone, first calls',
    metric: 'Team',
  },
  {
    id: 'experienced',
    title: 'Experienced rep',
    description: 'Advanced drills — objections, competitive, closing',
    metric: 'Enroll',
  },
  {
    id: 'manager',
    title: 'Team manager',
    description: 'Coaching frameworks, pipeline reviews, 1:1s',
    metric: 'Team',
  },
]

export const DNA_SKILL_PRESETS: { label: string; description: string; Icon: LucideIcon }[] = [
  { label: 'Cold calling', description: 'Prospecting openers and first response control.', Icon: Phone },
  { label: 'Objection handling', description: 'Handle pushback with confidence and structure.', Icon: Shield },
  { label: 'Discovery questions', description: 'Run deeper discovery without losing momentum.', Icon: MessageCircle },
  { label: 'Tone & pacing', description: 'Keep calls clear, calm, and persuasive.', Icon: Mic2 },
  { label: 'Competitive positioning', description: 'Differentiate against alternatives in market.', Icon: Swords },
  { label: 'Closing techniques', description: 'Advance commitment and secure next steps.', Icon: Target },
  { label: 'Follow up cadence', description: 'Build consistent follow up sequences that convert.', Icon: Mail },
  { label: 'Product knowledge', description: 'Tell the product story with relevant detail.', Icon: BookOpen },
]

export function DnaHorizontalStepper({ current }: { current: 1 | 2 | 3 }) {
  const labels = ['Focus', 'Building', 'Review'] as const

  return (
    <nav aria-label="Progress" className="mb-8">
      <ol className="m-0 flex w-full list-none flex-col gap-0 p-0 sm:flex-row sm:items-center sm:gap-0">
        {labels.map((label, i) => {
          const stepNum = (i + 1) as 1 | 2 | 3
          const isActive = current === stepNum
          const isDone = current > stepNum
          const isLast = i === labels.length - 1

          return (
            <Fragment key={label}>
              <li className="flex min-w-0 items-center gap-3 sm:max-w-max sm:flex-none">
                <span
                  className={cn(
                    'flex size-10 shrink-0 items-center justify-center rounded-full text-sn-base font-bold tabular-nums transition-colors duration-200 ease-in-out',
                    isActive && 'bg-[color:var(--blue)] text-white',
                    !isActive && !isDone && 'bg-[color:var(--s4)] text-[color:var(--t3)]',
                    isDone && 'bg-[color:var(--s4)] text-[color:var(--t1)]',
                  )}
                >
                  {isDone ? <Check className="size-4 text-[color:var(--t1)]" strokeWidth={3} aria-hidden /> : stepNum}
                </span>
                <span
                  className={cn(
                    'truncate text-sm font-semibold',
                    isActive || isDone ? 'text-[color:var(--t1)]' : 'text-[color:var(--t3)]',
                  )}
                >
                  {label}
                </span>
              </li>
              {!isLast ? (
                <li
                  role="presentation"
                  aria-hidden
                  className={cn(
                    /* 1px dotted: vertical stack / horizontal row */
                    'box-border shrink-0 border-dotted border-[color:var(--t3)] [border-width:1px]',
                    'ml-[19px] h-9 w-0 self-start border-l',
                    'sm:mx-2.5 sm:h-0 sm:w-auto sm:flex-1 sm:self-center sm:min-w-[1.25rem] sm:border-l-0 sm:border-t',
                  )}
                />
              ) : null}
            </Fragment>
          )
        })}
      </ol>
    </nav>
  )
}

export function DnaAudienceCardGrid({
  selected,
  onSelect,
}: {
  selected: DnaAudienceId | null
  onSelect: (id: DnaAudienceId) => void
}) {
  return (
    <section className="space-y-4">
      <h3 className="text-sn-lg font-semibold text-[color:var(--t1)]">Select your target audience</h3>
      <p className="-mt-1 text-sn-base text-[color:var(--t2)]">Who is this module primarily for?</p>
      <div role="radiogroup" aria-label="Target audience" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {AUDIENCE_CARDS.map(({ id, title, description, metric }) => {
          const isSelected = selected === id
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onSelect(id)}
              className={cn(
                'min-w-0 rounded-xl border border-transparent bg-[color:var(--s3)] px-4 py-4 text-left transition-all duration-200 ease-in-out sm:px-5',
                isSelected
                  ? 'border-[color:var(--blue)] bg-[color:var(--blue)] text-white'
                  : 'text-[color:var(--t1)] hover:border-[color:var(--bb)] hover:bg-[color-mix(in_oklab,var(--blue)_10%,var(--s3))]',
              )}
            >
              <span
                className={cn(
                  'mb-2 inline-flex rounded-full px-2 py-0.5 text-sn-xs font-semibold uppercase tracking-wide',
                  isSelected ? 'bg-white/20 text-white' : 'bg-[color:var(--s4)] text-[color:var(--t3)]',
                )}
              >
                {metric}
              </span>
              <span className="block text-sm font-bold text-current">{title}</span>
              <span
                className={cn(
                  'mt-1 block text-xs leading-snug sm:text-sn-sm',
                  isSelected ? 'text-white/85' : 'text-[color:var(--t2)]',
                )}
              >
                {description}
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

export function DnaSkillChipGrid({
  skills,
  presetLabels,
  maxSkills,
  onToggle,
  customDraft,
  addingCustom,
  onCustomDraftChange,
  onStartAddCustom,
  onCancelAddCustom,
  onCommitCustom,
}: {
  skills: string[]
  presetLabels: readonly string[]
  maxSkills: number
  onToggle: (label: string) => void
  customDraft: string
  addingCustom: boolean
  onCustomDraftChange: (v: string) => void
  onStartAddCustom: () => void
  onCancelAddCustom: () => void
  onCommitCustom: () => void
}) {
  const atMax = skills.length >= maxSkills

  return (
    <section className="space-y-4">
      <h3 className="text-sn-lg font-semibold text-[color:var(--t1)]">Choose your focus skills</h3>
      <p className="-mt-1 text-sn-base text-[color:var(--t2)]">Select up to {maxSkills} skills.</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {DNA_SKILL_PRESETS.map(({ label, description, Icon }) => {
          const selected = skills.includes(label)
          const disabled = !selected && atMax
          return (
            <button
              key={label}
              type="button"
              disabled={disabled}
              onClick={() => onToggle(label)}
              aria-pressed={selected}
              aria-label={label}
              className={cn(
                'flex min-h-[92px] flex-col items-start justify-center gap-2 rounded-xl border border-transparent px-4 py-3.5 text-left transition-all duration-200 ease-in-out',
                selected
                  ? 'border-[color:var(--blue)] bg-[color:var(--blue)] text-white'
                  : 'bg-[color:var(--s3)] text-[color:var(--t1)] hover:border-[color:var(--bb)] hover:bg-[color-mix(in_oklab,var(--blue)_10%,var(--s3))]',
                disabled &&
                  !selected &&
                  'cursor-not-allowed opacity-35 disabled:hover:border-transparent disabled:hover:bg-[color:var(--s3)]',
              )}
            >
              <Icon
                className={cn('size-5 shrink-0', selected ? 'text-white' : 'text-[color:var(--t3)]')}
                aria-hidden
                strokeWidth={2}
              />
              <span className="min-w-0 text-sm font-semibold leading-snug">{label}</span>
              {!selected ? (
                <span className="min-w-0 text-xs leading-snug text-[color:var(--t2)]">{description}</span>
              ) : null}
            </button>
          )
        })}
        {skills
          .filter((s) => !presetLabels.includes(s as string))
          .map((label) => (
            <button
              key={label}
              type="button"
              onClick={() => onToggle(label)}
              aria-pressed
              aria-label={`${label}, custom skill. Press to remove.`}
              className="flex min-h-[92px] flex-col items-start justify-center gap-2 rounded-xl border border-[color:var(--blue)] bg-[color:var(--blue)] px-4 py-3.5 text-left text-sm font-semibold text-white transition-all duration-200 ease-in-out"
            >
              <Sparkles className="size-5 shrink-0 text-white/90" aria-hidden strokeWidth={2} />
              <span className="min-w-0 leading-snug">{label}</span>
            </button>
          ))}
      </div>

      {addingCustom ? (
        <div className="flex flex-col gap-3 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-4 sm:flex-row sm:items-center sm:justify-between">
          <input
            type="text"
            value={customDraft}
            onChange={(e) => onCustomDraftChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                onCommitCustom()
              }
              if (e.key === 'Escape') onCancelAddCustom()
            }}
            placeholder="Type a skill, press Enter"
            autoFocus
            className="min-h-11 w-full flex-1 bg-transparent px-1 text-sm text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)] sm:max-w-xl"
          />
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onCommitCustom}
              disabled={!customDraft.trim() || atMax}
              className="rounded-full bg-[color:var(--blue)] px-4 py-2.5 text-sm font-bold text-white transition-all duration-200 ease-in-out hover:opacity-90 disabled:opacity-40"
            >
              Add
            </button>
            <button
              type="button"
              onClick={onCancelAddCustom}
              className="px-2 py-2.5 text-sm font-medium text-[color:var(--t3)] transition-all duration-200 ease-in-out hover:text-[color:var(--t1)]"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={atMax}
          onClick={onStartAddCustom}
          className="inline-flex items-center gap-2 text-sm font-medium text-[color:var(--t3)] transition-all duration-200 ease-in-out hover:text-[color:var(--t1)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus className="size-4" aria-hidden strokeWidth={2.25} />
          + Add custom skill
        </button>
      )}
    </section>
  )
}

export type DnaAttachmentItem = {
  id: string
  name: string
  size: number
  status: 'parsing' | 'ready' | 'error'
  text: string
  error?: string
}

function contextFileGlyph(fileName: string) {
  const n = fileName.toLowerCase()
  if (/\.(xlsx|xls|csv)$/i.test(n))
    return <FileSpreadsheet className="size-4 shrink-0 text-[color:var(--blue)]" aria-hidden strokeWidth={2} />
  return <FileText className="size-4 shrink-0 text-[color:var(--blue)]" aria-hidden strokeWidth={2} />
}

function formatCtxSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

export function DnaAdditionalContextField({
  value,
  maxLen,
  onChange,
  attachments,
  onRemoveAttachment,
  onFilesSelected,
  maxFiles = DNA_CONTEXT_MAX_FILES,
}: {
  value: string
  maxLen: number
  onChange: (v: string) => void
  attachments: DnaAttachmentItem[]
  onRemoveAttachment: (id: string) => void
  onFilesSelected: (files: File[]) => void
  /** Max uploaded files allowed (excluding removed rows). Default 5. */
  maxFiles?: number
}) {
  const len = value.length
  const fid = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)

  const atCapacity = attachments.length >= maxFiles
  const mergedId = `${fid}-context-files`

  const openPicker = useCallback(() => {
    inputRef.current?.click()
  }, [])

  const onInputChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const picked = e.target.files
      e.target.value = ''
      if (picked?.length && !atCapacity) onFilesSelected(Array.from(picked))
    },
    [atCapacity, onFilesSelected],
  )

  const onDropCb = useCallback(
    (e: DragEvent) => {
      e.preventDefault()
      setDragOver(false)
      if (atCapacity) return
      if (e.dataTransfer.files?.length) onFilesSelected(Array.from(e.dataTransfer.files))
    },
    [atCapacity, onFilesSelected],
  )

  const helpLine = useMemo(
    () => 'PDF · Word (.docx) · Excel (.xlsx) · CSV · TXT — max 15 MB each',
    [],
  )

  return (
    <section className="space-y-5">
      <div>
        <h3 className="text-sn-lg font-semibold text-[color:var(--t1)]">
          Additional context <span className="font-normal text-[color:var(--t2)]">(optional)</span>
        </h3>
        <p className="mt-1 text-sn-base text-[color:var(--t2)]">
          Brief notes plus optional uploads — scenarios, decks, objection lists. We pull text locally; nothing is saved to
          your Company Information unless you upload there separately.
        </p>
      </div>

      <div className="relative">
        <textarea
          value={value}
          maxLength={maxLen}
          onChange={(e) => onChange(e.target.value)}
          rows={5}
          aria-describedby={mergedId}
          placeholder="Add scenarios, talk tracks, or constraints..."
          className={cn(
            'min-h-[160px] w-full resize-y rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] px-5 py-5 pb-10 text-sm leading-relaxed text-[color:var(--t1)] outline-none transition-all duration-200 ease-in-out',
            'placeholder:text-[color:var(--t3)] focus-visible:border-[color:var(--blue)]',
          )}
        />
        <span className="pointer-events-none absolute bottom-4 right-4 text-xs tabular-nums text-[color:var(--t3)]">
          {len}/{maxLen}
        </span>
      </div>

      <div className="space-y-3">
        <label id={mergedId} className="text-sn-sm font-semibold text-[color:var(--t1)]">
          Attach files <span className="font-normal text-[color:var(--t2)]">(optional)</span>
        </label>
        <p className="text-sn-sm text-[color:var(--t3)]">{helpLine}</p>

        <input
          ref={inputRef}
          type="file"
          multiple
          accept={DNA_CONTEXT_ACCEPT}
          className="sr-only"
          aria-hidden
          tabIndex={-1}
          onChange={onInputChange}
        />

        <button
          type="button"
          disabled={atCapacity}
          onClick={openPicker}
          onDragOver={(e: DragEvent) => {
            if (atCapacity) return
            e.preventDefault()
            setDragOver(true)
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDropCb}
          className={cn(
            'flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-5 py-8 text-center transition-colors duration-200',
            dragOver
              ? 'border-[color:var(--bb)] bg-[color:var(--bt)]'
              : 'border-[color:var(--line2)] bg-[color:var(--s1)]',
            atCapacity
              ? 'cursor-not-allowed opacity-45'
              : 'cursor-pointer hover:border-[color:var(--bb)] hover:bg-[color:var(--bt)]',
          )}
        >
          <span className="flex size-11 items-center justify-center rounded-xl border border-[color:var(--line2)] bg-[color:var(--bg)] text-[color:var(--blue)]">
            <UploadCloud className="size-5 shrink-0" aria-hidden strokeWidth={2} />
          </span>
          <span className="text-sn-base font-semibold text-[color:var(--t1)]">
            {atCapacity ? 'Maximum files attached' : 'Drop files or click to browse'}
          </span>
          <span className="max-w-[32ch] text-sn-xs leading-snug text-[color:var(--t3)]">
            {!atCapacity ? `Up to ${maxFiles} files.` : `Remove one to attach another (${maxFiles} max).`}
          </span>
        </button>

        {attachments.length > 0 ? (
          <ul className="space-y-2" aria-label="Attached context files">
            {attachments.map((a) => (
              <li
                key={a.id}
                className={cn(
                  'flex items-center gap-3 rounded-xl border px-4 py-3',
                  a.status === 'error'
                    ? 'border-[color:var(--r)]/35 bg-[color:var(--rt)]'
                    : 'border-[color:var(--line2)] bg-[color:var(--s3)]',
                )}
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)]">
                  {a.status === 'parsing' ? (
                    <Loader2 className="size-4 animate-spin text-[color:var(--blue)]" aria-hidden strokeWidth={2} />
                  ) : (
                    contextFileGlyph(a.name)
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sn-sm font-semibold text-[color:var(--t1)]">{a.name}</p>
                  <p className="text-sn-xs text-[color:var(--t3)]">
                    {formatCtxSize(a.size)}
                    {a.status === 'ready' && ` · ${a.text.length.toLocaleString()} chars`}
                    {a.status === 'error' && a.error ? ` · ${a.error}` : null}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${a.name}`}
                  className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-transparent text-[color:var(--t3)] transition-colors hover:border-[color:var(--line2)] hover:bg-[color:var(--s1)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--bb)]"
                  onClick={() => onRemoveAttachment(a.id)}
                >
                  <Trash2 className="size-4" aria-hidden strokeWidth={2} />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  )
}

export function DnaStepOneFooter({
  canGenerate,
  onCancel,
  onGenerate,
}: {
  canGenerate: boolean
  onCancel: () => void
  onGenerate: () => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-4 pt-2">
      <button
        type="button"
        onClick={onCancel}
        className="px-2 py-2.5 text-sm font-medium text-[color:var(--t3)] transition-all duration-200 ease-in-out hover:text-[color:var(--t1)]"
      >
        Cancel
      </button>
      <button
        type="button"
        disabled={!canGenerate}
        onClick={onGenerate}
        className="inline-flex items-center justify-center gap-2 rounded-full bg-[color:var(--blue)] px-6 py-3 text-sm font-bold text-white transition-all duration-200 ease-in-out hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
      >
        Finalize
        <ArrowRight className="size-4" aria-hidden strokeWidth={2.25} />
      </button>
    </div>
  )
}
