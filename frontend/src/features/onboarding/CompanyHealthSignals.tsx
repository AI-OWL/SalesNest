import { cn } from '@/lib/utils';
import type { RagCompanyHealth } from '@/features/onboarding/rag/onboardingRagApi';

type Props = {
  health: RagCompanyHealth | null | undefined;
  className?: string;
};

/**
 * Freshness and average confidence next to the completeness bar. Informational only:
 * completeness is the single gate for continuing.
 */
export function CompanyHealthSignals({ health, className }: Props) {
  if (!health || health.fields_evaluated === 0) return null;
  const stale = (health.freshness_counts.likely_stale ?? 0) + (health.freshness_counts.manually_flagged ?? 0);
  const unknown = health.freshness_counts.unknown_age ?? 0;

  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/50 px-4 py-2.5 text-sn-xs text-[color:var(--t2)]',
        className,
      )}
    >
      <span>
        Freshness{' '}
        <span className="font-semibold tabular-nums text-[color:var(--t1)]">
          {health.freshness_pct ?? '—'}%
        </span>
      </span>
      <span>
        Avg. confidence{' '}
        <span className="font-semibold tabular-nums text-[color:var(--t1)]">
          {health.confidence_avg ?? '—'}%
        </span>
      </span>
      {stale > 0 ? (
        <span className="text-amber-600 dark:text-amber-400">
          {stale} answer{stale === 1 ? '' : 's'} may be outdated
        </span>
      ) : null}
      {unknown > 0 ? (
        <span>
          {unknown} from undated sources
        </span>
      ) : null}
      <span className="text-[color:var(--t3)]">These don&apos;t block continuing.</span>
    </div>
  );
}
