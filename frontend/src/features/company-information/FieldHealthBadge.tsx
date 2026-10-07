'use client';

import { useState } from 'react';
import { Flag } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { OrgFieldHealth } from '@/lib/api/companyInformation';
import { FRESHNESS_LABEL } from '@/features/onboarding/reviewFieldFreshness';
import { FlagOutdatedDialog } from '@/features/company-information/FlagOutdatedDialog';

type Props = {
  ragFieldKey: string;
  health: OrgFieldHealth | null;
  onFlagged?: () => void;
};

/** Freshness tag (when known) plus a flag button for one Company Information field. */
export function FieldHealthBadge({ ragFieldKey, health, onFlagged }: Props) {
  const [open, setOpen] = useState(false);
  const freshness = health?.freshness;
  const showTag = freshness && freshness !== 'fresh';

  return (
    <span className="inline-flex items-center gap-1.5">
      {showTag ? (
        <span
          className={cn(
            'rounded-md px-2 py-0.5 text-sn-xs font-semibold',
            freshness === 'unknown_age'
              ? 'bg-[color:var(--s3)] text-[color:var(--t2)]'
              : 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
          )}
          title={health?.latest_flag_reason ?? undefined}
        >
          {FRESHNESS_LABEL[freshness]}
          {health && health.open_flags > 1 ? ` (${health.open_flags})` : ''}
        </span>
      ) : null}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex size-6 items-center justify-center rounded-md text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
        aria-label="Flag this answer as outdated"
        title="Flag as outdated"
      >
        <Flag className="size-3.5" aria-hidden />
      </button>
      <FlagOutdatedDialog
        open={open}
        onOpenChange={setOpen}
        origin="company_information"
        defaultFieldKey={ragFieldKey}
        lockField
        title="Flag this answer as outdated"
        onFlagged={() => onFlagged?.()}
      />
    </span>
  );
}
