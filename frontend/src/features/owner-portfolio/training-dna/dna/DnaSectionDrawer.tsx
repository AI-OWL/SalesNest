'use client';

import Link from 'next/link';
import { cn } from '@/lib/utils';
import { OwnerSideDrawer } from '@/features/owner-portfolio/overview/OwnerSideDrawer';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { SETTINGS_PRIMARY_BUTTON } from '@/components/settings/settingsFormTokens';
import type { DnaContentItem } from '../api';
import {
  CATEGORY_LABELS,
  FRESHNESS_META,
  formatRelativeDate,
  TRAINING_DNA_TABLE_EMPTY,
  trainingDnaOwnerCopy,
} from '../shared';

export function DnaSectionDrawer({
  item,
  open,
  onClose,
  onOpenHistory,
  onOpenStores,
  onOpenDnaEditor,
}: {
  item: DnaContentItem | null;
  open: boolean;
  onClose: () => void;
  onOpenHistory: () => void;
  onOpenStores: () => void;
  onOpenDnaEditor?: () => void;
}) {
  if (!item) return null;

  const meta = FRESHNESS_META[item.freshness_status] ?? FRESHNESS_META.current;
  const { customized, total } = item.customization_summary;
  const preview = item.content?.trim();

  return (
    <OwnerSideDrawer
      open={open}
      onClose={onClose}
      title={item.title}
      subtitle={CATEGORY_LABELS[item.category] ?? item.category}
      widthClassName="max-w-lg"
    >
      <div className="flex flex-col gap-5 pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sn-xs font-semibold',
              meta.chip,
            )}
          >
            <span className={cn('size-1.5 rounded-full', meta.dot)} aria-hidden />
            {meta.label}
          </span>
          {item.behind_master_count > 0 ? (
            <span className="text-sn-xs font-medium text-[color:var(--a)]">
              {item.behind_master_count} store{item.behind_master_count === 1 ? '' : 's'} behind
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { label: 'Modules', value: String(item.modules_referencing) },
            { label: 'Stores customized', value: `${customized}/${total}` },
            {
              label: 'Last edit',
              value: item.is_gap
                ? TRAINING_DNA_TABLE_EMPTY
                : formatRelativeDate(item.last_edited_at) || TRAINING_DNA_TABLE_EMPTY,
            },
          ].map((s) => (
            <div
              key={s.label}
              className="rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)]/80 px-3 py-1.5"
            >
              <span className="text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                {s.label}
              </span>
              <span className="ml-1.5 text-sn-sm font-semibold text-[color:var(--t1)]">{s.value}</span>
            </div>
          ))}
        </div>

        {item.freshness_reason?.detail ? (
          <div className={cn(ENTERPRISE_SURFACE_STATIC, 'p-4')}>
            <p className="text-sn-sm font-semibold text-[color:var(--t1)]">Why this status</p>
            <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--t2)] [hyphens:none]">
              {trainingDnaOwnerCopy(item.freshness_reason.detail)}
            </p>
          </div>
        ) : null}

        {preview ? (
          <div className={cn(ENTERPRISE_SURFACE_STATIC, 'p-4')}>
            <p className="text-sn-sm font-semibold text-[color:var(--t1)]">Content preview</p>
            <p className="mt-2 line-clamp-[12] text-sn-sm leading-relaxed text-[color:var(--t2)] [hyphens:none]">
              {preview}
            </p>
          </div>
        ) : item.is_gap ? (
          <p className="text-sn-sm text-[color:var(--t2)]">No content in this section yet.</p>
        ) : null}

        <div className="flex flex-wrap gap-2 border-t border-[color:var(--line2)] pt-4">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenHistory();
            }}
            className={cn(
              'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-2 text-sn-sm font-semibold',
              'text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]',
            )}
          >
            Version history
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenStores();
            }}
            className={cn(
              'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-2 text-sn-sm font-semibold',
              'text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]',
            )}
          >
            Store alignment
          </button>
          {item.pending_approval ? (
            <Link href={item.pending_approval.href} className={SETTINGS_PRIMARY_BUTTON}>
              Review approval
            </Link>
          ) : onOpenDnaEditor ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenDnaEditor();
              }}
              className={SETTINGS_PRIMARY_BUTTON}
            >
              Edit in Company Information
            </button>
          ) : (
            <Link href="/companydna" className={SETTINGS_PRIMARY_BUTTON}>
              Edit in Company Information
            </Link>
          )}
        </div>
      </div>
    </OwnerSideDrawer>
  );
}
