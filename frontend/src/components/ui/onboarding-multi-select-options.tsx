'use client';

import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface OnboardingMultiSelectOption {
  id: string;
  label: string;
}

export interface OnboardingMultiSelectOptionsProps {
  options: OnboardingMultiSelectOption[];
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  className?: string;
  /** Shown above options (e.g. “Select 1 to 3”). */
  selectionHint?: string;
  /** Cap how many options can be selected at once. */
  maxSelections?: number;
  /** Only show the custom field when this option id is selected. */
  showCustomWhenId?: string;
  /** Optional free-text field shown below the list (e.g. “Other” nuance). */
  customLabel?: string;
  customPlaceholder?: string;
  customValue?: string;
  onCustomChange?: (v: string) => void;
  customHint?: string;
}

/**
 * Full-width stacked choices for onboarding (multi-select toggles + optional custom text).
 * Styled for dark onboarding shells using CSS variables (--line, --onb-blue, --s3, --t1, …).
 */
export function OnboardingMultiSelectOptions({
  options,
  value,
  onChange,
  disabled = false,
  className,
  selectionHint,
  maxSelections,
  showCustomWhenId,
  customLabel,
  customPlaceholder,
  customValue = '',
  onCustomChange,
  customHint,
}: OnboardingMultiSelectOptionsProps) {
  const selected = new Set(value);
  const showCustom =
    customLabel != null &&
    onCustomChange != null &&
    (showCustomWhenId ? selected.has(showCustomWhenId) : true);

  function toggle(id: string) {
    if (disabled) return;
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else {
      if (maxSelections != null && next.size >= maxSelections) return;
      next.add(id);
    }
    onChange([...next]);
  }

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      {selectionHint ? (
        <p className="text-[12px] leading-relaxed text-[color:var(--t2)]">{selectionHint}</p>
      ) : null}
      <div className="flex flex-col gap-2.5" role="group" aria-label="Selectable options">
        {options.map((opt) => {
          const isOn = selected.has(opt.id);
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={isOn}
              disabled={disabled}
              onClick={() => toggle(opt.id)}
              className={cn(
                'flex w-full items-center justify-between gap-3 rounded-xl border-2 px-4 py-3.5 text-left text-[14px] font-medium transition-[border-color,background-color,color,opacity]',
                isOn
                  ? 'border-[color:color-mix(in_oklab,var(--onb-blue)_55%,var(--line)_45%)] bg-[color:color-mix(in_oklab,var(--s4)_72%,transparent)] text-[color:var(--t1)] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]'
                  : 'border-[color:var(--line)] bg-[color:color-mix(in_oklab,var(--s3)_85%,transparent)] text-[color:var(--t2)] hover:border-[color:color-mix(in_oklab,var(--onb-blue)_38%,var(--line)_62%)] hover:bg-[color:var(--s4)]/60',
                disabled && 'pointer-events-none opacity-45',
              )}
            >
              <span className="min-w-0 flex-1">{opt.label}</span>
              {isOn ? (
                <Check
                  className="h-5 w-5 shrink-0 text-[color:var(--onb-blue)]"
                  strokeWidth={2.5}
                  aria-hidden
                />
              ) : (
                <span
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] border-2 border-[color:color-mix(in_oklab,var(--t3)_55%,var(--line)_45%)] bg-[color:var(--s2)]"
                  aria-hidden
                />
              )}
            </button>
          );
        })}
      </div>

      {showCustom ? (
        <div className="mt-1">
          <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
            {customLabel}
          </label>
          <textarea
            value={customValue}
            onChange={(e) => onCustomChange(e.target.value)}
            disabled={disabled}
            rows={3}
            placeholder={customPlaceholder}
            className={cn(
              'mt-2 w-full resize-y rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)]/90 px-3 py-2.5 text-[13px] leading-relaxed text-[color:var(--t1)] placeholder:text-[color:var(--t3)]/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--onb-blue)]/35 disabled:opacity-45',
            )}
          />
          {customHint ? (
            <p className="mt-1.5 text-[11px] leading-snug text-[color:var(--t3)]">{customHint}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
