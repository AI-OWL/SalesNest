'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import {
  TEAM_SIZE_PRESETS,
  TEAM_SIZE_PRESET_CUSTOM_ID,
  teamSizeValueForPresetId,
} from '@/lib/onboardingTeamSize';
import { onbFieldHelp, onbFieldLabel } from '@/app/onboarding/onboardingBlockTheme';

const pillBase =
  'rounded-lg border px-3.5 py-2 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_oklab,var(--onb-blue)_40%,transparent)]';

export function resolveTeamSizeFromPicker(presetId: string, customSize: string): number | null {
  if (presetId === TEAM_SIZE_PRESET_CUSTOM_ID) {
    const n = Number.parseInt(customSize.trim(), 10);
    if (!Number.isFinite(n) || n < 1) return null;
    return n;
  }
  return teamSizeValueForPresetId(presetId) ?? null;
}

type PickerProps = {
  presetId: string;
  customSize: string;
  onPresetChange: (id: string) => void;
  onCustomSizeChange: (v: string) => void;
  idPrefix?: string;
  variant?: 'default' | 'entry';
};

export function TeamSizePicker({
  presetId,
  customSize,
  onPresetChange,
  onCustomSizeChange,
  idPrefix = 'team-size',
  variant = 'default',
}: PickerProps) {
  const entry = variant === 'entry';

  return (
    <section className="space-y-3">
      <div>
        <h3 className={onbFieldLabel}>Team size</h3>
        <p className={cn(onbFieldHelp, 'mt-1')}>
          {entry
            ? 'How many people will use SalesNest in this workspace?'
            : 'How many people will use SalesNest in this workspace?'}
        </p>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Team size">
        {TEAM_SIZE_PRESETS.map((p) => {
          const active = presetId === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                onPresetChange(p.id);
                onCustomSizeChange('');
              }}
              className={cn(
                pillBase,
                active
                  ? 'border-[color:var(--onb-blue)] bg-[color:var(--onb-blue-soft)] text-[color:var(--t1)]'
                  : 'border-[color:var(--line2)] bg-[color:var(--s2)]/60 text-[color:var(--t2)] hover:border-[color:var(--line2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
              )}
            >
              {p.label}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => onPresetChange(TEAM_SIZE_PRESET_CUSTOM_ID)}
          className={cn(
            pillBase,
            presetId === TEAM_SIZE_PRESET_CUSTOM_ID
              ? 'border-[color:var(--onb-blue)] bg-[color:var(--onb-blue-soft)] text-[color:var(--t1)]'
              : 'border-[color:var(--line2)] bg-[color:var(--s2)]/60 text-[color:var(--t2)] hover:border-[color:var(--line2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
          )}
        >
          Custom
        </button>
      </div>
      {presetId === TEAM_SIZE_PRESET_CUSTOM_ID ? (
        <Input
          id={`${idPrefix}-custom`}
          inputMode="numeric"
          min={1}
          placeholder="Number of people"
          value={customSize}
          onChange={(e) => onCustomSizeChange(e.target.value.replace(/\D/g, ''))}
          aria-label="Custom team size"
          className="h-10 max-w-[11rem] rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s4)] text-sm text-[color:var(--t1)] placeholder:text-[color:var(--t3)] focus-visible:border-[color:color-mix(in_oklab,var(--onb-blue)_50%,var(--line2)_50%)] focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_oklab,var(--onb-blue)_22%,transparent)]"
        />
      ) : null}
    </section>
  );
}

export function useTeamSizePickerState(initialPreset = '', initialCustom = '') {
  const [presetId, setPresetId] = useState(initialPreset);
  const [customSize, setCustomSize] = useState(initialCustom);
  const teamReady =
    presetId === TEAM_SIZE_PRESET_CUSTOM_ID
      ? (() => {
          const n = Number.parseInt(customSize.trim(), 10);
          return Number.isFinite(n) && n >= 1;
        })()
      : Boolean(presetId && teamSizeValueForPresetId(presetId));
  const resolved = teamReady ? resolveTeamSizeFromPicker(presetId, customSize) : null;
  return { presetId, setPresetId, customSize, setCustomSize, teamReady, resolved };
}
