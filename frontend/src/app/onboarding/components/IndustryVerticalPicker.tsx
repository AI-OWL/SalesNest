'use client'

import { cn } from '@/lib/utils'
import { INDUSTRY_CONTEXTS, type IndustryContext } from '@/store/industryContextStore'
import { Input } from '@/components/ui/input'

type Props = {
  /** Selected canonical id, or 'other' */
  valueId: string
  customText: string
  onChangeId: (id: string) => void
  onChangeCustom: (text: string) => void
  description?: string
}

/**
 * Single vertical selection aligned with platform Training Hub / industry_context IDs.
 * "Other" captures free text , backend AI maps it to a canonical id at signup.
 */
export function IndustryVerticalPicker({
  valueId,
  customText,
  onChangeId,
  onChangeCustom,
  description = 'We personalize Training Hub, Hatch, and lead coaching to this vertical.',
}: Props) {
  const isOther = valueId === 'other'

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{description}</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {INDUSTRY_CONTEXTS.map((ctx) => {
          const selected = valueId === ctx.id
          return (
            <button
              key={ctx.id}
              type="button"
              onClick={() => {
                onChangeId(ctx.id)
                onChangeCustom('')
              }}
              className={cn(
                'flex flex-col rounded-xl border p-4 text-left transition-all',
                selected
                  ? 'border-primary bg-primary/10 shadow-md ring-1 ring-primary/30'
                  : 'border-border bg-card hover:border-primary/40 hover:bg-muted/30',
              )}
            >
              <span className="text-2xl" aria-hidden>
                {ctx.icon}
              </span>
              <span className="mt-2 text-sm font-semibold text-black dark:text-foreground">{ctx.label}</span>
              <span className="mt-1 line-clamp-2 text-xs text-muted-foreground">{ctx.description}</span>
            </button>
          )
        })}
        <button
          type="button"
          onClick={() => onChangeId('other')}
          className={cn(
            'flex flex-col rounded-xl border p-4 text-left transition-all',
            isOther
              ? 'border-primary bg-primary/10 shadow-md ring-1 ring-primary/30'
              : 'border-dashed border-border bg-muted/20 hover:border-primary/40',
          )}
        >
          <span className="text-2xl" aria-hidden>
            ✏️
          </span>
          <span className="mt-2 text-sm font-semibold text-black dark:text-foreground">Other</span>
          <span className="mt-1 text-xs text-muted-foreground">
            Tell us your niche , we&apos;ll classify it with Hatch to match our training tracks.
          </span>
        </button>
      </div>
      {isOther && (
        <div>
          <label className="mb-1.5 block text-sm font-medium text-black dark:text-foreground">Your industry</label>
          <Input
            value={customText}
            onChange={(e) => onChangeCustom(e.target.value)}
            placeholder="e.g. Commercial solar, MedTech devices, Farm equipment…"
            className="w-full"
          />
        </div>
      )}
    </div>
  )
}

/** Map picker state to the string persisted for onboarding / API (team.industry or industries[0]). */
export function industrySelectionToRawLabel(
  valueId: string,
  customText: string,
  contexts: IndustryContext[],
): string {
  if (valueId === 'other') return customText.trim()
  const ctx = contexts.find((c) => c.id === valueId)
  return ctx?.label ?? valueId
}
