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
import { ownerPanelFriendlyText } from '@/features/owner-portfolio/ownerPanelShort';
import { cn } from '@/lib/utils';
import type { ActionItem } from '../api';
import {
  BTN_OUTLINE,
  BTN_PRIMARY,
  requestTypeMeta,
} from '../shared';

function DiffPreview({ before, after }: { before: string; after: string }) {
  return (
    <div className="rounded-lg bg-[color:var(--s2)]/50 px-3 py-2 ring-1 ring-[color:var(--line2)]">
      <div className="grid gap-2 sm:grid-cols-2 sm:gap-3">
        <div className="min-w-0">
          <p className="text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
            Current
          </p>
          <p className="mt-0.5 line-clamp-2 text-sn-xs leading-snug text-[color:var(--t2)] line-through decoration-[color:var(--t2)]/35">
            {before}
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--blue)]">
            Proposed
          </p>
          <p className="mt-0.5 line-clamp-2 text-sn-xs leading-snug text-[color:var(--t1)]">
            {after}
          </p>
        </div>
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
      <div className="flex flex-wrap items-center gap-2 text-sn-sm">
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
        <p className="mt-1 line-clamp-2 text-sn-xs leading-snug text-[color:var(--t2)]">
          {summary}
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
    item.request_type === 'module_push';
  const approved = item.status === 'approved';
  const declined = item.status === 'declined';

  return (
    <article
      className={cn(
        'group relative border-b border-[color:var(--line2)] px-4 py-3.5 last:border-b-0 transition-colors sm:px-5',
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

      <div className="flex items-start gap-2.5 sm:gap-3">
        {canSelect ? (
          <label className="mt-1.5 flex shrink-0 cursor-pointer items-center">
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
            'flex size-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset',
            type.iconShell,
          )}
          aria-hidden
        >
          <TypeIcon className="size-3.5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
            <span className="text-sn-xs font-semibold text-[color:var(--t1)]">
              {item.store_name}
            </span>
            <span className="text-[color:var(--t3)]" aria-hidden>
              ·
            </span>
            <span className="text-sn-xs text-[color:var(--t2)]">{type.label}</span>

            {item.is_bulk_approvable && !decided ? (
              <span className="inline-flex items-center rounded-full bg-[color:var(--s2)] px-1.5 py-0.5 text-sn-xs font-medium text-[color:var(--t2)] ring-1 ring-[color:var(--line2)]">
                Low risk
              </span>
            ) : null}

            <div className="ml-auto flex flex-wrap items-center gap-2">
              {decided ? (
                <span
                  className={cn(
                    'inline-flex items-center gap-1 text-sn-xs font-semibold',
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
                    'inline-flex items-center gap-1 text-sn-xs tabular-nums',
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

          <h3 className="mt-1 text-sn-base font-semibold leading-snug tracking-[-0.01em] text-[color:var(--t1)]">
            {ownerPanelFriendlyText(item.headline)}
          </h3>
          <p className="mt-0.5 line-clamp-2 max-w-3xl text-sn-sm leading-snug text-[color:var(--t1)]/75">
            {ownerPanelFriendlyText(item.reason_line)}
          </p>

          {hasPreview ? (
            <div className="mt-2">
              {item.request_type === 'dna_update' && item.diff ? (
                <DiffPreview before={item.diff.before} after={item.diff.after} />
              ) : null}
              {item.request_type === 'module_push' ? (
                <ModulePushPreview data={item.preview_data || {}} />
              ) : null}
            </div>
          ) : null}

          {item.impact_estimate ? (
            <p className="mt-2 inline-flex max-w-full items-start gap-1.5 rounded-md bg-[color:color-mix(in_oklab,var(--g)_8%,transparent)] px-2 py-1 text-sn-xs leading-snug text-[color:var(--g)]">
              <Check className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span>{item.impact_estimate.label}</span>
            </p>
          ) : null}

          {decided ? (
            item.decided_at ? (
              <p className="mt-2 text-sn-xs text-[color:var(--t2)]">
                Decided{' '}
                {new Date(item.decided_at).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </p>
            ) : null
          ) : (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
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
