'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Flag, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { fetchCompanyDna, patchCompanyDna } from '@/lib/api/companyDna';
import {
  fetchFieldFlags,
  resolveFieldFlags,
  type CompanyInfoConflict,
  type FieldFlag,
  type FlagResolution,
  type OrgCompanyHealth,
} from '@/lib/api/companyInformation';
import { CompanyHealthSignals } from '@/features/onboarding/CompanyHealthSignals';
import { ConflictsSection } from '@/features/onboarding/conflicts/ConflictsSection';
import { resolvedConflictPatch } from '@/features/onboarding/conflicts/conflictResolution';
import { DNA_REVIEW_FIELD_DEFS, initialDnaReviewValues } from '@/features/onboarding/teamDnaReviewFields';
import { groupOpenFlags } from '@/features/company-information/fieldFlagging';

type Props = {
  health: OrgCompanyHealth | null;
  onboardingData: Record<string, unknown> | null | undefined;
  /** Field from a notification deep link (`?flagged=`), shown first and highlighted. */
  highlightFieldKey?: string | null;
  /** Called after anything that changes field values or health. */
  onChanged: () => void;
};

/**
 * Company Information follow-ups after onboarding: deferred conflicts carried over from
 * the review step, and fields reps flagged as outdated. Nothing here changes a value on
 * its own; every change is an admin decision.
 */
export function CompanyInformationReviewPanel({ health, onboardingData, highlightFieldKey, onChanged }: Props) {
  const [flags, setFlags] = useState<FieldFlag[] | null>(null);
  const [flagsError, setFlagsError] = useState<string | null>(null);
  const [busyField, setBusyField] = useState<string | null>(null);
  const [resolveError, setResolveError] = useState<{ fieldKey: string; message: string } | null>(null);

  const loadFlags = useCallback(async () => {
    const { data, error } = await fetchFieldFlags();
    if (error || !data) {
      setFlagsError(error ?? 'Could not load flagged fields.');
      return;
    }
    setFlagsError(null);
    setFlags(data.flags);
  }, []);

  useEffect(() => {
    void loadFlags();
  }, [loadFlags]);

  const groups = useMemo(() => groupOpenFlags(flags ?? [], highlightFieldKey), [flags, highlightFieldKey]);

  useEffect(() => {
    if (!highlightFieldKey || !groups.length) return;
    document.getElementById(`flagged-field-${highlightFieldKey}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [highlightFieldKey, groups.length]);

  const applyConflictValue = useCallback(
    async (conflict: CompanyInfoConflict, value: string) => {
      const { data: dna, error } = await fetchCompanyDna();
      if (error || !dna) throw new Error(`Couldn't load Company Information (${error ?? 'no data'}).`);
      const current = initialDnaReviewValues(dna, onboardingData);
      const resolved = resolvedConflictPatch(DNA_REVIEW_FIELD_DEFS, current, conflict, value);
      if (resolved && Object.keys(resolved.patch).length) {
        const { error: saveError } = await patchCompanyDna(resolved.patch);
        if (saveError) throw new Error(`Couldn't save this value (${saveError}).`);
      }
      onChanged();
    },
    [onboardingData, onChanged],
  );

  const resolve = useCallback(
    async (fieldKey: string, resolution: FlagResolution) => {
      setBusyField(fieldKey);
      setResolveError(null);
      const { error } = await resolveFieldFlags(fieldKey, resolution);
      setBusyField(null);
      if (error) {
        setResolveError({ fieldKey, message: error });
        return;
      }
      await loadFlags();
      onChanged();
    },
    [loadFlags, onChanged],
  );

  return (
    <div className="space-y-4">
      <CompanyHealthSignals health={health} />

      <ConflictsSection onApplyValue={applyConflictValue} />

      {flagsError ? (
        <div className="rounded-xl border border-[color:var(--line2)] px-4 py-3 text-sn-sm text-[color:var(--t2)]" role="alert">
          Couldn&apos;t load flagged fields ({flagsError}).{' '}
          <button type="button" className="font-medium underline underline-offset-2" onClick={() => void loadFlags()}>
            Try again
          </button>
        </div>
      ) : groups.length > 0 ? (
        <section className="flex flex-col gap-3" aria-labelledby="flagged-fields-heading">
          <div>
            <h2 id="flagged-fields-heading" className="text-sn-sm font-semibold text-[color:var(--t1)]">
              Flagged as outdated
            </h2>
            <p className="text-sn-xs text-[color:var(--t2)]">
              Your team says these don&apos;t match the field. Update the answer below if needed, then mark it reviewed.
            </p>
          </div>
          {groups.map((group) => {
            const busy = busyField === group.fieldKey;
            return (
              <article
                key={group.fieldKey}
                id={`flagged-field-${group.fieldKey}`}
                className={cn(
                  'rounded-xl border px-4 py-3.5',
                  group.fieldKey === highlightFieldKey
                    ? 'border-amber-500/50 bg-amber-500/[0.06]'
                    : 'border-amber-500/25 bg-amber-500/[0.03]',
                )}
              >
                <div className="flex items-start gap-2.5">
                  <Flag className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
                      {group.fieldLabel} · {group.flags.length} flag{group.flags.length === 1 ? '' : 's'}
                    </p>
                    <ul className="mt-1.5 space-y-1.5">
                      {group.flags.map((flag) => (
                        <li key={flag.id} className="text-sn-sm text-[color:var(--t1)]">
                          “{flag.reason}”
                          <span className="text-sn-xs text-[color:var(--t3)]">
                            {' '}
                            — {flag.flagged_by_name || 'A teammate'}
                            {flag.origin === 'practice_feedback' ? ', after a Practice session' : ''}
                          </span>
                          {flag.suggested_correction ? (
                            <span className="mt-0.5 block text-sn-xs text-[color:var(--t2)]">
                              Suggested: {flag.suggested_correction}
                            </span>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void resolve(group.fieldKey, 'confirmed_current')}>
                        Still current
                      </Button>
                      <Button type="button" size="sm" disabled={busy} onClick={() => void resolve(group.fieldKey, 'corrected')}>
                        I updated it
                      </Button>
                      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin text-[color:var(--t3)]" aria-label="Saving" /> : null}
                    </div>
                    {resolveError?.fieldKey === group.fieldKey ? (
                      <p className="mt-2 text-sn-xs text-[hsl(var(--destructive))]" role="alert">
                        {resolveError.message}
                      </p>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      ) : null}
    </div>
  );
}
