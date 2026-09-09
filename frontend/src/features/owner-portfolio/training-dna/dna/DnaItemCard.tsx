'use client';

import { useState } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import type { DnaContentItem, DnaDiff, DnaVersion } from '../api';
import { CATEGORY_LABELS, FRESHNESS_META, formatRelativeDate } from '../shared';

function DiffView({ before, after, tokens }: { before: string; after: string; tokens?: DnaDiff['tokens'] }) {
  if (tokens?.length) {
    return (
      <p className="text-[13px] leading-relaxed text-[color:var(--t1)]">
        {tokens.map((t, i) => (
          <span
            key={i}
            className={cn(
              t.op === 'delete' &&
                'mx-0.5 line-through decoration-[color:var(--r)]/60 text-[color:var(--r)] bg-[color:var(--r)]/10',
              t.op === 'insert' &&
                'mx-0.5 text-[color:var(--g)] bg-[color:var(--g)]/10',
            )}
          >
            {t.text}{' '}
          </span>
        ))}
      </p>
    );
  }
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <div className="rounded-[6px] border border-[color:var(--r)]/25 bg-[color:var(--r)]/5 px-3 py-2.5">
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-[color:var(--r)]">
          Previous
        </p>
        <p className="text-[12px] leading-relaxed text-[color:var(--t2)] line-through decoration-[color:var(--r)]/50">
          {before}
        </p>
      </div>
      <div className="rounded-[6px] border border-[color:var(--g)]/25 bg-[color:var(--g)]/5 px-3 py-2.5">
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-[color:var(--g)]">
          Current
        </p>
        <p className="text-[12px] leading-relaxed text-[color:var(--t1)]">{after}</p>
      </div>
    </div>
  );
}

export function VersionHistoryPanel({
  item,
  onClose,
  onRestore,
  onDiff,
  restoring,
  diff,
}: {
  item: DnaContentItem;
  onClose: () => void;
  onRestore: (versionId: string) => void;
  onDiff: (fromId: string, toId: string) => void;
  restoring: boolean;
  diff: DnaDiff | null;
}) {
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const versions = item.version_history;
  const [left, setLeft] = useState(versions[1]?.version_id ?? versions[0]?.version_id ?? '');
  const [right, setRight] = useState(versions[0]?.version_id ?? '');

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30" role="dialog" aria-modal>
      <div className="flex h-full w-full max-w-lg flex-col border-l border-[color:var(--line2)] bg-[color:var(--s1)] shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-[color:var(--line2)] px-5 py-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
              Version history
            </p>
            <h2 className="mt-0.5 text-[16px] font-semibold text-[color:var(--t1)]">{item.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-[13px] text-[color:var(--t2)] hover:bg-[color:var(--s3)]"
          >
            Close
          </button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <ol className="space-y-3">
            {versions.map((v: DnaVersion) => (
              <li
                key={v.version_id}
                className="rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-[13px] font-semibold text-[color:var(--t1)]">{v.change_summary}</p>
                    <p className="mt-0.5 text-[12px] text-[color:var(--t3)]">
                      {v.edited_by} · {formatRelativeDate(v.edited_at)}
                    </p>
                  </div>
                  {confirmId === v.version_id ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={restoring}
                        onClick={() => onRestore(v.version_id)}
                        className="rounded-[6px] bg-[color:var(--blue)] px-2.5 py-1 text-[12px] font-semibold text-white"
                      >
                        Confirm restore
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmId(null)}
                        className="rounded-[6px] border border-[color:var(--line2)] px-2.5 py-1 text-[12px]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmId(v.version_id)}
                      className="rounded-[6px] border border-[color:var(--line2)] px-2.5 py-1 text-[12px] font-medium text-[color:var(--t2)] hover:text-[color:var(--t1)]"
                    >
                      Restore this version
                    </button>
                  )}
                </div>
                <p className="mt-2 line-clamp-3 text-[12px] text-[color:var(--t2)]">{v.content_snapshot}</p>
              </li>
            ))}
          </ol>

          {versions.length >= 2 ? (
            <div className="rounded-[6px] border border-[color:var(--line2)] px-3 py-3">
              <p className="text-[12px] font-semibold text-[color:var(--t1)]">Compare versions</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <select
                  value={left}
                  onChange={(e) => setLeft(e.target.value)}
                  className="rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-2 py-1.5 text-[12px]"
                >
                  {versions.map((v) => (
                    <option key={v.version_id} value={v.version_id}>
                      {v.change_summary}
                    </option>
                  ))}
                </select>
                <select
                  value={right}
                  onChange={(e) => setRight(e.target.value)}
                  className="rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-2 py-1.5 text-[12px]"
                >
                  {versions.map((v) => (
                    <option key={v.version_id} value={v.version_id}>
                      {v.change_summary}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => onDiff(left, right)}
                  className="rounded-[6px] border border-[color:var(--line2)] px-2.5 py-1.5 text-[12px] font-semibold"
                >
                  Show diff
                </button>
              </div>
              {diff ? (
                <div className="mt-3">
                  <DiffView before={diff.before} after={diff.after} tokens={diff.tokens} />
                </div>
              ) : null}
            </div>
          ) : null}

          <p className="text-[11px] text-[color:var(--t3)]">
            Restores are recorded here and should complete through{' '}
            <Link href="/owner/briefing?tab=actions" className="underline">
              Agent Briefing → Action Items
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}

export function StoreCustomizationsPanel({
  item,
  onClose,
}: {
  item: DnaContentItem;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30" role="dialog" aria-modal>
      <div className="flex h-full w-full max-w-xl flex-col border-l border-[color:var(--line2)] bg-[color:var(--s1)] shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-[color:var(--line2)] px-5 py-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
              Per-store customizations
            </p>
            <h2 className="mt-0.5 text-[16px] font-semibold text-[color:var(--t1)]">{item.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-[13px] text-[color:var(--t2)] hover:bg-[color:var(--s3)]"
          >
            Close
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">
          <div className="overflow-x-auto rounded-[6px] border border-[color:var(--line2)]">
            <table className="w-full min-w-[420px] text-left text-[12px]">
              <thead>
                <tr className="border-b border-[color:var(--line2)] bg-[color:var(--s2)] text-[10px] uppercase tracking-[0.06em] text-[color:var(--t3)]">
                  <th className="px-3 py-2 font-semibold">Store</th>
                  <th className="px-3 py-2 font-semibold">Uses master?</th>
                  <th className="px-3 py-2 font-semibold">Last customized</th>
                  <th className="px-3 py-2 font-semibold">By</th>
                </tr>
              </thead>
              <tbody>
                {item.store_customizations.map((row) => (
                  <tr key={row.store_id} className="border-b border-[color:var(--line2)] last:border-0">
                    <td className="px-3 py-2.5">
                      <span className="font-medium text-[color:var(--t1)]">{row.store_name}</span>
                      {row.behind_master ? (
                        <p className="mt-0.5 text-[11px] text-[color:var(--a)]">{row.drift_reason}</p>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5 text-[color:var(--t2)]">
                      {row.is_customized ? 'No — customized' : 'Yes'}
                    </td>
                    <td className="px-3 py-2.5 text-[color:var(--t3)]">
                      {row.is_customized ? formatRelativeDate(row.customized_at) : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-[color:var(--t3)]">
                      {row.customized_by || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

export function DnaItemCard({
  item,
  onVersions,
  onCustomizations,
}: {
  item: DnaContentItem;
  onVersions: () => void;
  onCustomizations: () => void;
}) {
  const meta = FRESHNESS_META[item.freshness_status] ?? FRESHNESS_META.current;
  const { customized, total } = item.customization_summary;

  return (
    <article className="rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[14px] font-semibold text-[color:var(--t1)]">{item.title}</h3>
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em]',
                meta.chip,
              )}
            >
              <span className={cn('size-1.5 rounded-full', meta.dot)} aria-hidden />
              {meta.label}
            </span>
            <span className="text-[11px] text-[color:var(--t3)]">
              {CATEGORY_LABELS[item.category] ?? item.category}
            </span>
          </div>
          <p className="mt-1 text-[12px] text-[color:var(--t3)]">
            {item.is_gap ? (
              <>No editor yet</>
            ) : (
              <>
                Last edited {formatRelativeDate(item.last_edited_at)}
                {item.last_edited_by ? ` · ${item.last_edited_by}` : ''}
              </>
            )}
            <span className="mx-1.5 text-[color:var(--line2)]">·</span>
            {customized} of {total} stores customized
            {item.behind_master_count > 0 ? (
              <span className="ml-1 text-[color:var(--a)]">
                · {item.behind_master_count} behind master
              </span>
            ) : null}
          </p>
        </div>
      </div>

      {item.freshness_reason ? (
        <p className="mt-2 rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-[12px] leading-relaxed text-[color:var(--t2)]">
          <span className="font-semibold text-[color:var(--t1)]">
            {item.freshness_reason.type === 'signal_based' ? 'Signal · ' : 'Time · '}
          </span>
          {item.freshness_reason.detail}
        </p>
      ) : item.freshness_status === 'current' ? (
        <p className="mt-2 text-[12px] text-[color:var(--g)]">
          Checked current — no staleness signal.
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onVersions}
          className="rounded-[6px] border border-[color:var(--line2)] px-2.5 py-1.5 text-[12px] font-medium text-[color:var(--t2)] hover:text-[color:var(--t1)]"
        >
          View Version History
        </button>
        <button
          type="button"
          onClick={onCustomizations}
          className="rounded-[6px] border border-[color:var(--line2)] px-2.5 py-1.5 text-[12px] font-medium text-[color:var(--t2)] hover:text-[color:var(--t1)]"
        >
          View Store Customizations
        </button>
        {item.pending_approval ? (
          <Link
            href={item.pending_approval.href}
            className="rounded-[6px] bg-[color:var(--blue)] px-2.5 py-1.5 text-[12px] font-semibold text-white"
            title={item.pending_approval.reason}
          >
            {item.pending_approval.label}
          </Link>
        ) : null}
      </div>
    </article>
  );
}
