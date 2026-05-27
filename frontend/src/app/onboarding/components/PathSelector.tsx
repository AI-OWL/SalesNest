'use client';

import { useState } from 'react';
import { ArrowUpRight, Building2, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import {
  TEAM_SIZE_PRESETS,
  TEAM_SIZE_PRESET_CUSTOM_ID,
  teamSizeValueForPresetId,
} from '@/lib/onboardingTeamSize';
import {
  onbCapsLabel,
  onbIconTile,
  onbPathCardShell,
  onbPrimaryCta,
  onbSecondaryCta,
} from '@/app/onboarding/onboardingBlockTheme';

export type OnboardingPathChoice =
  | { path: 'team'; teamSize: number }
  | { path: 'organization' };

interface PathSelectorProps {
  onSelect: (choice: OnboardingPathChoice) => void;
  /** When set, hide enterprise path (team users cannot switch to organization). */
  lockedPath?: 'team' | null;
}

const pillBase =
  'rounded-full border px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_oklab,var(--onb-blue)_40%,transparent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--bg)] sm:px-3 sm:text-sm';

export function PathSelector({ onSelect, lockedPath = null }: PathSelectorProps) {
  const [presetId, setPresetId] = useState<string>('');
  const [customSize, setCustomSize] = useState('');
  const teamLocked = lockedPath === 'team';
  const orgDisabled = teamLocked || Boolean(presetId);

  const teamReady =
    presetId === TEAM_SIZE_PRESET_CUSTOM_ID
      ? (() => {
          const n = Number.parseInt(customSize.trim(), 10);
          return Number.isFinite(n) && n >= 1;
        })()
      : Boolean(presetId && teamSizeValueForPresetId(presetId));

  const resolveTeamSize = (): number | null => {
    if (presetId === TEAM_SIZE_PRESET_CUSTOM_ID) {
      const n = Number.parseInt(customSize.trim(), 10);
      if (!Number.isFinite(n) || n < 1) return null;
      return n;
    }
    const v = teamSizeValueForPresetId(presetId);
    return v ?? null;
  };

  return (
    <div className="mx-auto w-full max-w-lg space-y-4 sm:space-y-5">
      <header className="space-y-2 text-center sm:space-y-2.5">
        <h1 className="text-balance text-2xl font-semibold tracking-tight text-black dark:text-[color:var(--t1)] sm:text-3xl">
          Welcome to SalesNest
        </h1>
        <p className="mx-auto max-w-md text-pretty text-sm leading-relaxed text-[color:var(--t2)] sm:text-[15px]">
          To provide the best experience, please select your primary workspace type.
        </p>
      </header>

      {/* Team workspace */}
      <section className={onbPathCardShell} aria-labelledby="team-workspace-title">
        <div className="space-y-5">
          <div className="flex gap-3 sm:gap-4">
            <span className={onbIconTile} aria-hidden>
              <Users className="h-[18px] w-[18px] sm:h-5 sm:w-5" strokeWidth={1.75} />
            </span>
            <div className="min-w-0 flex-1 space-y-1.5">
              <h2 id="team-workspace-title" className="text-lg font-semibold tracking-tight text-black dark:text-[color:var(--t1)] sm:text-xl">
                Team Workspace
              </h2>
              <p className="text-sm leading-relaxed text-[color:var(--t2)]">
                A collaborative space for shared resources and analytics.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <p className={onbCapsLabel}>Team size</p>
            <div className="flex flex-wrap gap-1.5 sm:gap-2">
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
                      pillBase,
                      active
                        ? 'border-[color:var(--line2)] bg-[color:var(--s4)] text-[color:var(--t1)]'
                        : 'border-[color:var(--line)] bg-[color:var(--s2)] text-[color:var(--t1)] hover:border-[color:var(--line2)] hover:bg-[color:var(--s3)]',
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
                  pillBase,
                  presetId === TEAM_SIZE_PRESET_CUSTOM_ID
                    ? 'border-[color:var(--line2)] bg-[color:var(--s4)] text-[color:var(--t1)]'
                    : 'border-[color:var(--line)] bg-[color:var(--s2)] text-[color:var(--t1)] hover:border-[color:var(--line2)] hover:bg-[color:var(--s3)]',
                )}
              >
                Custom
              </button>
            </div>

            {presetId === TEAM_SIZE_PRESET_CUSTOM_ID ? (
              <div className="pt-0.5">
                <label htmlFor="path-custom-team" className="sr-only">
                  Custom team size
                </label>
                <Input
                  id="path-custom-team"
                  inputMode="numeric"
                  min={1}
                  placeholder="Number of people"
                  value={customSize}
                  onChange={(e) => setCustomSize(e.target.value.replace(/\D/g, ''))}
                  className="h-10 max-w-[11rem] rounded-lg border border-[color:var(--line)] bg-[color:var(--s3)] text-sm text-[color:var(--t1)] placeholder:text-[color:var(--t3)] focus-visible:border-[color:var(--line2)] focus-visible:ring-1 focus-visible:ring-[color:color-mix(in_oklab,var(--onb-blue)_35%,transparent)] sm:h-11"
                />
              </div>
            ) : null}
          </div>
        </div>

        <Button
          type="button"
          size="lg"
          disabled={!teamReady}
          className={onbPrimaryCta}
          onClick={() => {
            const n = resolveTeamSize();
            if (n == null) return;
            onSelect({ path: 'team', teamSize: n });
          }}
        >
          Create Team Workspace
        </Button>
      </section>

      {/* Organization workspace — hidden once team path is chosen or team size is selected */}
      {!teamLocked ? (
      <section
        className={cn(onbPathCardShell, orgDisabled && 'pointer-events-none opacity-45')}
        aria-labelledby="org-workspace-title"
      >
        <div className="flex min-h-0 flex-1 flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-2 sm:gap-3">
            <div className="flex min-w-0 flex-1 gap-3 sm:gap-4">
              <span className={onbIconTile} aria-hidden>
                <Building2 className="h-[18px] w-[18px] sm:h-5 sm:w-5" strokeWidth={1.75} />
              </span>
              <div className="min-w-0 space-y-1.5">
                <h2 id="org-workspace-title" className="text-lg font-semibold tracking-tight text-black dark:text-[color:var(--t1)] sm:text-xl">
                  Organization Workspace
                </h2>
                <p className="text-sm leading-relaxed text-[color:var(--t2)]">
                  A tailored space with enterprise security, dedicated support, and scalable tools.
                </p>
              </div>
            </div>
            <ArrowUpRight
              className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--t3)] sm:mt-1 sm:h-5 sm:w-5"
              strokeWidth={1.75}
              aria-hidden
            />
          </div>
        </div>

        <Button
          type="button"
          size="lg"
          className={onbSecondaryCta}
          disabled={orgDisabled}
          onClick={() => onSelect({ path: 'organization' })}
        >
          Contact Enterprise Sales
        </Button>
      </section>
      ) : null}
    </div>
  );
}
