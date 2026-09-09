'use client';

import { cn } from '@/lib/utils';
import type { ActionItem } from '../api';
import { REQUEST_TYPE_LABEL } from '../shared';

function DiffPreview({ before, after }: { before: string; after: string }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <div className="rounded-[6px] border border-[color:var(--r)]/25 bg-[color:var(--r)]/5 px-3 py-2.5">
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-[color:var(--r)]">
          Current
        </p>
        <p className="text-[12px] leading-relaxed text-[color:var(--t2)] line-through decoration-[color:var(--r)]/50">
          {before}
        </p>
      </div>
      <div className="rounded-[6px] border border-[color:var(--g)]/25 bg-[color:var(--g)]/5 px-3 py-2.5">
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-[color:var(--g)]">
          Proposed
        </p>
        <p className="text-[12px] leading-relaxed text-[color:var(--t1)]">{after}</p>
      </div>
    </div>
  );
}

function ModulePushPreview({ data }: { data: Record<string, unknown> }) {
  const source = String(data.source_store || 'Source store');
  const targets = Array.isArray(data.target_stores)
    ? (data.target_stores as string[])
    : [];
  const summary = String(data.module_summary || '');
  return (
    <div className="rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5">
      <p className="text-[12px] text-[color:var(--t2)]">
        Copy from <span className="font-semibold text-[color:var(--t1)]">{source}</span>
        {targets.length ? (
          <>
            {' '}
            → <span className="font-semibold text-[color:var(--t1)]">{targets.join(', ')}</span>
          </>
        ) : null}
      </p>
      {summary ? <p className="mt-1 text-[12px] text-[color:var(--t3)]">{summary}</p> : null}
    </div>
  );
}

function BudgetPreview({ data }: { data: Record<string, unknown> }) {
  const rows = Array.isArray(data.rows) ? (data.rows as Record<string, unknown>[]) : [];
  return (
    <div className="overflow-x-auto rounded-[6px] border border-[color:var(--line2)]">
      <table className="w-full min-w-[320px] text-left text-[12px]">
        <thead>
          <tr className="border-b border-[color:var(--line2)] bg-[color:var(--s2)] text-[10px] uppercase tracking-[0.06em] text-[color:var(--t3)]">
            <th className="px-3 py-2 font-semibold">Allocation</th>
            <th className="px-3 py-2 font-semibold">Current</th>
            <th className="px-3 py-2 font-semibold">Suggested</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => {
            const unit = String(row.unit || '');
            const fmt = (v: unknown) => {
              const n = Number(v);
              if (unit === 'usd') {
                return new Intl.NumberFormat(undefined, {
                  style: 'currency',
                  currency: 'USD',
                  maximumFractionDigits: 0,
                }).format(n);
              }
              if (unit === 'pct') return `${n}%`;
              return String(v);
            };
            return (
              <tr key={i} className="border-b border-[color:var(--line2)] last:border-0">
                <td className="px-3 py-2 text-[color:var(--t2)]">{String(row.label)}</td>
                <td className="px-3 py-2 tabular-nums text-[color:var(--t3)]">{fmt(row.before)}</td>
                <td className="px-3 py-2 font-semibold tabular-nums text-[color:var(--t1)]">
                  {fmt(row.after)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {data.simulator_note ? (
        <p className="border-t border-[color:var(--line2)] px-3 py-2 text-[11px] text-[color:var(--t3)]">
          {String(data.simulator_note)}
        </p>
      ) : null}
    </div>
  );
}

function expiresLabel(iso?: string | null): string | null {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - Date.now();
  if (Number.isNaN(ms)) return null;
  if (ms <= 0) return 'Expired — awaiting cleanup';
  const days = Math.ceil(ms / 86_400_000);
  return `Auto-expires in ${days} day${days === 1 ? '' : 's'} if no action taken`;
}

export function ActionItemCard({
  item,
  selected,
  onToggleSelect,
  onDecide,
  pending,
  showCheckbox,
}: {
  item: ActionItem;
  selected?: boolean;
  onToggleSelect?: () => void;
  onDecide: (decision: 'approved' | 'declined') => void;
  pending?: boolean;
  showCheckbox?: boolean;
}) {
  const typeLabel = REQUEST_TYPE_LABEL[item.request_type] || item.request_type;
  const expiry = expiresLabel(item.expires_at);
  const decided = item.status !== 'pending';

  return (
    <article className="rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-4 sm:px-5">
      <div className="flex items-start gap-3">
        {showCheckbox && item.is_bulk_approvable && item.status === 'pending' ? (
          <input
            type="checkbox"
            checked={Boolean(selected)}
            onChange={onToggleSelect}
            className="mt-1 size-4 rounded border-[color:var(--line2)]"
            aria-label={`Select ${item.headline}`}
          />
        ) : null}
        <div className="min-w-0 flex-1 space-y-3">
          <div>
            <span className="inline-flex rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.05em] text-[color:var(--t2)]">
              {typeLabel}
            </span>
            <h3 className="mt-2 text-[14px] font-bold leading-snug text-[color:var(--t1)]">
              {item.headline}
            </h3>
            <p className="mt-1 text-[13px] leading-snug text-[color:var(--t2)]">
              <span className="font-medium text-[color:var(--t1)]">Why this is suggested: </span>
              {item.reason_line}
            </p>
          </div>

          {item.request_type === 'dna_update' && item.diff ? (
            <DiffPreview before={item.diff.before} after={item.diff.after} />
          ) : null}
          {item.request_type === 'module_push' ? (
            <ModulePushPreview data={item.preview_data || {}} />
          ) : null}
          {item.request_type === 'budget_suggestion' ? (
            <BudgetPreview data={item.preview_data || {}} />
          ) : null}

          {item.impact_estimate ? (
            <p className="text-[12px] font-medium text-[color:var(--g)]">
              {item.impact_estimate.label}
            </p>
          ) : null}

          {decided ? (
            <p className="text-[12px] text-[color:var(--t3)]">
              {item.status === 'approved' ? 'Approved' : item.status === 'declined' ? 'Declined' : 'Auto-expired'}
              {item.decided_at
                ? ` · ${new Date(item.decided_at).toLocaleDateString()}`
                : null}
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={() => onDecide('approved')}
                className="rounded-[6px] bg-[color:var(--blue)] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:opacity-90 disabled:opacity-60"
              >
                Approve
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => onDecide('declined')}
                className={cn(
                  'rounded-[6px] border border-[color:var(--line2)] bg-transparent px-3.5 py-1.5 text-[12px] font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s2)] disabled:opacity-60',
                )}
              >
                Decline
              </button>
              <button
                type="button"
                className="px-2 text-[12px] font-medium text-[color:var(--t3)] hover:text-[color:var(--t1)]"
              >
                Request changes
              </button>
              {expiry ? (
                <span className="ml-auto text-[11px] text-[color:var(--t3)]">{expiry}</span>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
