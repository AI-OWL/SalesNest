'use client';

import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { onbCardShell, onbStepPrimaryBtn } from '@/app/onboarding/onboardingBlockTheme';
import { OnboardingCardFooter } from '@/features/onboarding/onboardingStepChrome';
import {
  TEAM_SIZE_PRESETS,
  TEAM_SIZE_PRESET_CUSTOM_ID,
} from '@/lib/onboardingTeamSize';
import { useTeamSizePickerState } from './TeamSizePicker';

export type OnboardingPathChoice =
  | { path: 'team'; teamSize: number }
  | { path: 'organization' };

interface PathSelectorProps {
  onSelect: (choice: OnboardingPathChoice) => void;
  lockedPath?: 'team' | null;
}

const sizeOptionCls =
  'rounded-lg border px-3 py-2.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_oklab,var(--onb-blue)_35%,transparent)]';

export function PathSelector({ onSelect, lockedPath = null }: PathSelectorProps) {
  const { presetId, setPresetId, customSize, setCustomSize, teamReady, resolved } =
    useTeamSizePickerState();
  const teamLocked = lockedPath === 'team';

  return (
    <div className="mx-auto w-full max-w-2xl">
      <header className="mb-6 space-y-2 text-center sm:mb-8">
        <p className="text-[12px] font-medium uppercase tracking-[0.1em] text-[color:var(--onb-blue)]">
          Welcome
        </p>
        <h1 className="text-balance text-2xl font-semibold tracking-tight text-[color:var(--t1)] sm:text-[1.75rem]">
          Welcome to SalesNest
        </h1>
        <p className="mx-auto max-w-md text-pretty text-[14px] leading-relaxed text-[color:var(--t2)] sm:text-[15px]">
          Set up your team workspace in a few minutes — starting with your team size, then your
          company documents.
        </p>
      </header>

      <div className={cn(onbCardShell, 'overflow-hidden')}>
        <div className="space-y-4 px-6 py-5 sm:px-8 sm:py-6">
          <div className="space-y-1">
            <p className="text-[14px] font-medium text-[color:var(--t1)]">How big is your team?</p>
            <p className="text-[13px] text-[color:var(--t2)]">
              We&apos;ll tailor your workspace for the right number of people.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label="Team size">
            {TEAM_SIZE_PRESETS.map((p) => {
              const active = presetId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setPresetId(p.id);
                    setCustomSize('');
                  }}
                  className={cn(
                    sizeOptionCls,
                    active
                      ? 'border-[color:var(--onb-blue)] bg-[color:var(--onb-blue-soft)] text-[color:var(--t1)]'
                      : 'border-[color:var(--line2)] bg-[color:var(--s2)]/40 text-[color:var(--t2)] hover:border-[color:var(--line2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
                  )}
                >
                  {p.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setPresetId(TEAM_SIZE_PRESET_CUSTOM_ID)}
              className={cn(
                sizeOptionCls,
                presetId === TEAM_SIZE_PRESET_CUSTOM_ID
                  ? 'border-[color:var(--onb-blue)] bg-[color:var(--onb-blue-soft)] text-[color:var(--t1)]'
                  : 'border-[color:var(--line2)] bg-[color:var(--s2)]/40 text-[color:var(--t2)] hover:border-[color:var(--line2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
              )}
            >
              Custom
            </button>
          </div>

          {presetId === TEAM_SIZE_PRESET_CUSTOM_ID ? (
            <Input
              id="path-team-size-custom"
              inputMode="numeric"
              min={1}
              placeholder="Number of people"
              value={customSize}
              onChange={(e) => setCustomSize(e.target.value.replace(/\D/g, ''))}
              aria-label="Custom team size"
              className="h-10 max-w-[12rem] rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] text-sm text-[color:var(--t1)] placeholder:text-[color:var(--t3)] focus-visible:border-[color:var(--onb-blue)] focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_oklab,var(--onb-blue)_22%,transparent)]"
            />
          ) : null}
        </div>

        <OnboardingCardFooter>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {!teamLocked ? (
              <button
                type="button"
                onClick={() => onSelect({ path: 'organization' })}
                className="text-left text-[12px] text-[color:var(--t2)] transition-colors hover:text-[color:var(--onb-blue)]"
              >
                Enterprise?{' '}
                <span className="font-medium text-[color:var(--onb-blue)]">Contact sales</span>
              </button>
            ) : (
              <span className="text-[12px] text-[color:var(--t2)]">Team workspace</span>
            )}
            <Button
              type="button"
              size="lg"
              disabled={!teamReady || resolved == null}
              className={cn(onbStepPrimaryBtn, 'rounded-xl')}
              onClick={() => {
                if (resolved == null) return;
                onSelect({ path: 'team', teamSize: resolved });
              }}
            >
              Continue
              <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
            </Button>
          </div>
        </OnboardingCardFooter>
      </div>
    </div>
  );
}
