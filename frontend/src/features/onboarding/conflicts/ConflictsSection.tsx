'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  deferAllConflicts,
  deferConflict,
  fetchConflicts,
  resolveConflict,
  type CompanyInfoConflict,
  type ConflictList,
  type ResolveConflictBody,
} from '@/lib/api/companyInformation';
import { ConflictResolutionCard } from '@/features/onboarding/conflicts/ConflictResolutionCard';

type Props = {
  /**
   * Saves the chosen value into Company Information before the decision is recorded.
   * Throwing aborts the resolution so a conflict is never marked resolved without its value.
   */
  onApplyValue?: (conflict: CompanyInfoConflict, value: string) => Promise<void>;
  onCountsChange?: (counts: { unresolved: number; deferred: number }) => void;
  className?: string;
};

function chosenValue(conflict: CompanyInfoConflict, body: ResolveConflictBody): string {
  if ('custom_value' in body) return body.custom_value.trim();
  return conflict.candidates[body.candidate_index]?.value.trim() ?? '';
}

/**
 * Conflicts to resolve, shown apart from the completeness gap list. Unresolved conflicts
 * block continuing until each is resolved or explicitly deferred; deferred ones stay
 * listed (and counted) here and on the Company Information page.
 */
export function ConflictsSection({ onApplyValue, onCountsChange, className }: Props) {
  const [data, setData] = useState<ConflictList | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cardError, setCardError] = useState<{ id: string; message: string } | null>(null);
  const [deferAllBusy, setDeferAllBusy] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    const { data: list, error } = await fetchConflicts();
    if (error || !list) {
      setLoadError(error ?? 'Could not load conflicts.');
      return;
    }
    setData(list);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (data) onCountsChange?.({ unresolved: data.unresolved_count, deferred: data.deferred_count });
  }, [data, onCountsChange]);

  const handleResolve = useCallback(
    async (conflict: CompanyInfoConflict, body: ResolveConflictBody) => {
      setBusyId(conflict.id);
      setCardError(null);
      try {
        const value = chosenValue(conflict, body);
        if (onApplyValue) await onApplyValue(conflict, value);
        const { error } = await resolveConflict(conflict.id, body);
        if (error) throw new Error(`Saved the value, but couldn't record your decision (${error}). Try again.`);
        await load();
      } catch (e) {
        setCardError({ id: conflict.id, message: e instanceof Error ? e.message : 'Could not save.' });
      } finally {
        setBusyId(null);
      }
    },
    [load, onApplyValue],
  );

  const handleDefer = useCallback(async (conflict: CompanyInfoConflict) => {
    setBusyId(conflict.id);
    setCardError(null);
    const { data: list, error } = await deferConflict(conflict.id);
    if (error || !list) setCardError({ id: conflict.id, message: error ?? 'Could not defer.' });
    else setData(list);
    setBusyId(null);
  }, []);

  const handleDeferAll = useCallback(async () => {
    setDeferAllBusy(true);
    setLoadError(null);
    const { data: list, error } = await deferAllConflicts();
    if (error || !list) setLoadError(error ?? 'Could not defer conflicts.');
    else setData(list);
    setDeferAllBusy(false);
  }, []);

  if (loadError && !data) {
    return (
      <div className={cn('rounded-xl border border-[color:var(--line2)] px-4 py-3 text-sn-sm text-[color:var(--t2)]', className)} role="alert">
        Couldn&apos;t check for conflicting answers ({loadError}).{' '}
        <button type="button" className="font-medium underline underline-offset-2" onClick={() => void load()}>
          Try again
        </button>
      </div>
    );
  }
  if (!data) {
    return (
      <div className={cn('flex items-center gap-2 px-1 text-sn-xs text-[color:var(--t3)]', className)} role="status">
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
        Checking your documents for conflicting answers…
      </div>
    );
  }

  const open = data.conflicts.filter((c) => c.status !== 'resolved');
  if (open.length === 0) return null;
  const unresolved = data.unresolved_count;

  return (
    <section className={cn('flex flex-col gap-3', className)} aria-labelledby="conflicts-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="conflicts-heading" className="text-sn-sm font-semibold text-[color:var(--t1)]">
            Conflicts to resolve
          </h2>
          <p className="text-sn-xs text-[color:var(--t2)]">
            Your documents disagree. We didn&apos;t fill these in — pick what&apos;s current.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'rounded-full px-2.5 py-1 text-sn-xs font-semibold tabular-nums',
              unresolved > 0
                ? 'bg-sky-500/10 text-sky-700 dark:text-sky-300'
                : 'bg-[color:var(--s2)] text-[color:var(--t2)]',
            )}
            role="status"
          >
            Unresolved conflicts: {unresolved}
            {data.deferred_count > 0 ? ` · ${data.deferred_count} deferred` : ''}
          </span>
          {unresolved > 1 ? (
            <Button type="button" size="sm" variant="ghost" disabled={deferAllBusy || Boolean(busyId)} onClick={() => void handleDeferAll()}>
              {deferAllBusy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden /> : null}
              Defer all
            </Button>
          ) : null}
        </div>
      </div>

      {loadError ? (
        <p className="text-sn-xs text-[hsl(var(--destructive))]" role="alert">
          {loadError}
        </p>
      ) : null}

      {open.map((conflict) => (
        <ConflictResolutionCard
          key={conflict.id}
          conflict={conflict}
          busy={busyId === conflict.id || deferAllBusy}
          error={cardError?.id === conflict.id ? cardError.message : null}
          onResolve={(body) => void handleResolve(conflict, body)}
          onDefer={() => void handleDefer(conflict)}
        />
      ))}
    </section>
  );
}
