'use client';

import { useState } from 'react';
import { GitCompareArrows, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { CompanyInfoConflict, ResolveConflictBody } from '@/lib/api/companyInformation';
import { candidateSourceLine, conflictPrompt } from '@/features/onboarding/conflicts/conflictResolution';

const CUSTOM_MAX = 4000;

type Props = {
  conflict: CompanyInfoConflict;
  busy: boolean;
  error?: string | null;
  onResolve: (body: ResolveConflictBody) => void;
  onDefer?: () => void;
};

/** "We found two different somethings" — a decision, visually distinct from a missing-info gap. */
export function ConflictResolutionCard({ conflict, busy, error, onResolve, onDefer }: Props) {
  const [customOpen, setCustomOpen] = useState(false);
  const [custom, setCustom] = useState('');
  const deferred = conflict.status === 'deferred';

  return (
    <div
      className={cn(
        'rounded-xl border px-4 py-3.5',
        deferred
          ? 'border-[color:var(--line2)] bg-[color:var(--s2)]/40'
          : 'border-sky-500/30 bg-sky-500/[0.04]',
      )}
    >
      <div className="flex items-start gap-2.5">
        <GitCompareArrows className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
            {conflict.field_label}
            {deferred ? ' · decided later' : ''}
          </p>
          <p className="mt-1 text-sn-sm leading-relaxed text-[color:var(--t1)]">{conflictPrompt(conflict)}</p>

          <div className="mt-3 flex flex-col gap-2" role="group" aria-label={`Choose the current ${conflict.field_label}`}>
            {conflict.candidates.map((candidate, index) => (
              <button
                key={`${conflict.id}-${index}`}
                type="button"
                disabled={busy}
                onClick={() => onResolve({ candidate_index: index })}
                className="rounded-lg border border-[color:var(--line)] bg-[color:var(--s1)] px-3 py-2 text-left transition-colors hover:border-sky-500/50 hover:bg-sky-500/[0.06] disabled:opacity-60"
              >
                <span className="block text-sn-sm font-medium text-[color:var(--t1)]">{candidate.value}</span>
                <span className="mt-0.5 block text-sn-xs text-[color:var(--t3)]">
                  from {candidateSourceLine(candidate)}
                </span>
              </button>
            ))}
          </div>

          {customOpen ? (
            <form
              className="mt-2 flex flex-col gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (custom.trim()) onResolve({ custom_value: custom.trim() });
              }}
            >
              <label className="sr-only" htmlFor={`conflict-custom-${conflict.id}`}>
                Correct {conflict.field_label}
              </label>
              <textarea
                id={`conflict-custom-${conflict.id}`}
                value={custom}
                maxLength={CUSTOM_MAX}
                rows={2}
                disabled={busy}
                onChange={(e) => setCustom(e.target.value)}
                placeholder={`Type the current ${conflict.field_label.toLowerCase()}`}
                className="w-full rounded-lg border border-[color:var(--line)] bg-[color:var(--s1)] px-3 py-2 text-sn-sm text-[color:var(--t1)] placeholder:text-[color:var(--t3)] focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
              <div className="flex gap-2">
                <Button type="submit" size="sm" disabled={busy || !custom.trim()}>
                  Save this value
                </Button>
                <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setCustomOpen(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          ) : null}

          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1">
            {!customOpen ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => setCustomOpen(true)}
                className="text-sn-xs font-medium text-sky-700 underline-offset-2 hover:underline disabled:opacity-60 dark:text-sky-400"
              >
                Enter the correct value myself
              </button>
            ) : null}
            {onDefer && !deferred ? (
              <button
                type="button"
                disabled={busy}
                onClick={onDefer}
                className="text-sn-xs font-medium text-[color:var(--t2)] underline-offset-2 hover:underline disabled:opacity-60"
              >
                Decide later
              </button>
            ) : null}
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin text-[color:var(--t3)]" aria-label="Saving" /> : null}
          </div>

          {error ? (
            <p className="mt-2 text-sn-xs text-[hsl(var(--destructive))]" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
