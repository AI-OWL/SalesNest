'use client';

import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Store,
  X,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ActionItem } from '../api';
import {
  BTN_OUTLINE,
  BTN_PRIMARY,
  requestTypeMeta,
} from '../shared';

function formatUnit(value: unknown, unit: string): string {
  const n = Number(value);
  if (unit === 'usd') {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    }).format(n);
  }
  if (unit === 'pct') return `${n}%`;
  if (Number.isFinite(n)) {
    return new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(n);
  }
  return String(value ?? '—');
}

function DiffPreview({ before, after }: { before: string; after: string }) {
  return (
    <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      <div className="min-w-0">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[color:var(--t2)]">
          Current
        </p>
        <p className="mt-1.5 text-[13px] leading-relaxed text-[color:var(--t2)] line-through decoration-[color:var(--t2)]/35">
          {before}
        </p>
      </div>
      <div className="min-w-0">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[color:var(--blue)]">
          Proposed
        </p>
        <p className="mt-1.5 text-[13px] leading-relaxed text-[color:var(--t1)]">{after}</p>
      </div>
    </div>
  );
}

function ModulePushPreview({ data }: { data: Record<string, unknown> }) {
  const source = String(data.source_store || 'Source store');
  const targets = Array.isArray(data.target_stores) ? (data.target_stores as string[]) : [];
  const summary = String(data.module_summary || '');
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <span className="inline-flex items-center gap-1.5 font-medium text-[color:var(--t1)]">
          <Store className="size-3.5 text-[color:var(--t2)]" aria-hidden />
          {source}
        </span>
        {targets.length ? (
          <>
            <ArrowRight className="size-3.5 shrink-0 text-[color:var(--t3)]" aria-hidden />
            <span className="text-[color:var(--t1)]">{targets.join(', ')}</span>
          </>
        ) : null}
      </div>
      {summary ? (
        <p className="mt-2 text-[12.5px] leading-relaxed text-[color:var(--t2)]">{summary}</p>
      ) : null}
    </div>
  );
}

function BudgetPreview({ data }: { data: Record<string, unknown> }) {
  const rows = Array.isArray(data.rows) ? (data.rows as Record<string, unknown>[]) : [];
  const note = data.simulator_note ? String(data.simulator_note) : '';

  return (
    <div>
      <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(84px,0.85fr)_minmax(84px,0.85fr)] gap-3 py-1.5 text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[color:var(--t2)]">
        <span>Allocation</span>
        <span className="text-right">Current</span>
        <span className="text-right">Suggested</span>
      </div>
      <div className="divide-y divide-[color:var(--line2)]/70">
        {rows.map((row, i) => {
          const unit = String(row.unit || '');
          const before = Number(row.before);
          const after = Number(row.after);
          const delta = after - before;
          const hasDelta = Number.isFinite(delta) && delta !== 0;
          const up = delta > 0;

          return (
            <div
              key={i}
              className="grid grid-cols-[minmax(0,1.3fr)_minmax(84px,0.85fr)_minmax(84px,0.85fr)] gap-3 py-2.5 text-[13px]"
            >
              <div className="min-w-0">
                <span className="block font-medium text-[color:var(--t1)]">{String(row.label)}</span>
                {hasDelta ? (
                  <span
                    className={cn(
                      'mt-1 block text-[12px] font-medium',
                      up ? 'text-[color:var(--g)]' : 'text-[color:var(--r)]',
                    )}
                  >
                    {up ? '+' : '−'}
                    {formatUnit(Math.abs(delta), unit)}
                  </span>
                ) : null}
              </div>
              <span className="text-right tabular-nums text-[color:var(--t2)]">
                {formatUnit(row.before, unit)}
              </span>
              <span className="text-right font-semibold tabular-nums text-[color:var(--t1)]">
                {formatUnit(row.after, unit)}
              </span>
            </div>
          );
        })}
      </div>
      {note ? (
        <p className="pt-1.5 text-[12px] text-[color:var(--t2)]">
          {note}
        </p>
      ) : null}
    </div>
  );
}

function expiresInfo(iso?: string | null): {
  label: string;
  urgent: boolean;
  expired: boolean;
} | null {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - Date.now();
  if (Number.isNaN(ms)) return null;
  if (ms <= 0) return { label: 'Expired', urgent: true, expired: true };
  const days = Math.ceil(ms / 86_400_000);
  return {
    label: days === 1 ? 'Expires tomorrow' : `Expires in ${days}d`,
    urgent: days <= 2,
    expired: false,
  };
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
  const type = requestTypeMeta(item.request_type);
  const TypeIcon = type.icon;
  const expiry = expiresInfo(item.expires_at);
  const decided = item.status !== 'pending';
  const canSelect = showCheckbox && item.is_bulk_approvable && item.status === 'pending';
  const hasPreview =
    (item.request_type === 'dna_update' && item.diff) ||
    item.request_type === 'module_push' ||
    item.request_type === 'budget_suggestion';
  const approved = item.status === 'approved';
  const declined = item.status === 'declined';

  return (
    <article
      className={cn(
        'group relative border-b border-[color:var(--line2)] px-5 py-5 last:border-b-0 transition-colors sm:px-6',
        selected
          ? 'bg-[color:color-mix(in_oklab,var(--blue)_6%,transparent)]'
          : 'hover:bg-[color:var(--s2)]/40',
        !decided && expiry?.urgent && !selected
          ? 'bg-[color:color-mix(in_oklab,var(--a)_4%,transparent)]'
          : null,
      )}
    >
      {selected ? (
        <span
          className="absolute inset-y-0 left-0 w-[2.5px] bg-[color:var(--blue)]"
          aria-hidden
        />
      ) : null}

      <div className="flex items-start gap-3.5">
        {canSelect ? (
          <label className="mt-2.5 flex shrink-0 cursor-pointer items-center">
            <input
              type="checkbox"
              checked={Boolean(selected)}
              onChange={onToggleSelect}
              className="size-4 rounded border-[color:var(--line2)] accent-[color:var(--blue)]"
              aria-label={`Select ${item.headline}`}
            />
          </label>
        ) : null}

        <div
          className={cn(
            'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset',
            type.iconShell,
          )}
          aria-hidden
        >
          <TypeIcon className="size-4" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <span className="text-[12.5px] font-semibold text-[color:var(--t1)]">
              {item.store_name}
            </span>
            <span className="text-[color:var(--t3)]" aria-hidden>
              ·
            </span>
            <span className="text-[12.5px] text-[color:var(--t2)]">{type.label}</span>

            {item.is_bulk_approvable && !decided ? (
              <span className="inline-flex items-center rounded-full bg-[color:var(--s2)] px-2 py-0.5 text-[11px] font-medium text-[color:var(--t2)] ring-1 ring-[color:var(--line2)]">
                Low risk
              </span>
            ) : null}

            <div className="ml-auto flex flex-wrap items-center gap-2">
              {decided ? (
                <span
                  className={cn(
                    'inline-flex items-center gap-1 text-[12.5px] font-semibold',
                    approved
                      ? 'text-[color:var(--g)]'
                      : declined
                        ? 'text-[color:var(--r)]'
                        : 'text-[color:var(--t2)]',
                  )}
                >
                  {approved ? (
                    <CheckCircle2 className="size-3.5" aria-hidden />
                  ) : declined ? (
                    <XCircle className="size-3.5" aria-hidden />
                  ) : (
                    <Clock className="size-3.5" aria-hidden />
                  )}
                  {approved ? 'Approved' : declined ? 'Declined' : 'Expired'}
                </span>
              ) : expiry ? (
                <span
                  className={cn(
                    'inline-flex items-center gap-1 text-[12.5px] tabular-nums',
                    expiry.urgent
                      ? 'font-medium text-[color:var(--a)]'
                      : 'text-[color:var(--t2)]',
                  )}
                >
                  <Clock className="size-3.5" aria-hidden />
                  {expiry.label}
                </span>
              ) : null}
            </div>
          </div>

          <h3 className="mt-2 text-[15px] font-semibold leading-snug tracking-[-0.015em] text-[color:var(--t1)]">
            {item.headline}
          </h3>
          <p className="mt-1 max-w-3xl text-[13px] leading-relaxed text-[color:var(--t1)]/75">
            {item.reason_line}
          </p>

          {hasPreview ? (
            <div className="mt-3.5">
              {item.request_type === 'dna_update' && item.diff ? (
                <DiffPreview before={item.diff.before} after={item.diff.after} />
              ) : null}
              {item.request_type === 'module_push' ? (
                <ModulePushPreview data={item.preview_data || {}} />
              ) : null}
              {item.request_type === 'budget_suggestion' ? (
                <BudgetPreview data={item.preview_data || {}} />
              ) : null}
            </div>
          ) : null}

          {item.impact_estimate ? (
            <p className="mt-3 inline-flex max-w-full items-start gap-1.5 rounded-lg bg-[color:color-mix(in_oklab,var(--g)_8%,transparent)] px-2.5 py-1.5 text-[12.5px] leading-snug text-[color:var(--g)]">
              <Check className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span>{item.impact_estimate.label}</span>
            </p>
          ) : null}

          {decided ? (
            item.decided_at ? (
              <p className="mt-3.5 text-[12.5px] text-[color:var(--t2)]">
                Decided{' '}
                {new Date(item.decided_at).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </p>
            ) : null
          ) : (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                disabled={pending}
                onClick={() => onDecide('approved')}
                className={cn(BTN_PRIMARY, 'gap-1.5')}
              >
                <Check className="size-3.5" aria-hidden />
                {pending ? 'Saving…' : 'Approve'}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={pending}
                onClick={() => onDecide('declined')}
                className={cn(BTN_OUTLINE, 'gap-1.5')}
              >
                <X className="size-3.5" aria-hidden />
                Decline
              </Button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
