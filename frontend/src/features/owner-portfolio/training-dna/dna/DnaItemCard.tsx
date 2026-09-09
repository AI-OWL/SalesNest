'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import {
  OWNER_TABLE_SHELL_CLASS,
  TeamTableCell,
  TeamTableHeadCell,
  TeamTableDataRow,
  TeamTableHeadRow,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import {
  Table,
  TableBody,
  TableHeader,
} from '@/components/ui/animated-table';
import { cn } from '@/lib/utils';
import type { DnaContentItem, DnaDiff, DnaVersion } from '../api';
import { CATEGORY_LABELS, DNA_ROW, FRESHNESS_META, formatRelativeDate } from '../shared';

function DiffView({
  before,
  after,
  tokens,
}: {
  before: string;
  after: string;
  tokens?: DnaDiff['tokens'];
}) {
  if (tokens?.length) {
    return (
      <p className="text-[13px] leading-relaxed text-[color:var(--t1)]">
        {tokens.map((t, i) => (
          <span
            key={i}
            className={cn(
              t.op === 'delete' &&
                'mx-0.5 bg-[color:var(--r)]/10 text-[color:var(--r)] line-through decoration-[color:var(--r)]/60',
              t.op === 'insert' && 'mx-0.5 bg-[color:var(--g)]/10 text-[color:var(--g)]',
            )}
          >
            {t.text}{' '}
          </span>
        ))}
      </p>
    );
  }
  return (
    <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      <div>
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[color:var(--t2)]">
          Previous
        </p>
        <p className="mt-1.5 text-[13px] leading-relaxed text-[color:var(--t2)] line-through decoration-[color:var(--t2)]/35">
          {before}
        </p>
      </div>
      <div>
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[color:var(--blue)]">
          Current
        </p>
        <p className="mt-1.5 text-[13px] leading-relaxed text-[color:var(--t1)]">{after}</p>
      </div>
    </div>
  );
}

function DrawerShell({
  eyebrow,
  title,
  onClose,
  children,
  wide,
}: {
  eyebrow: string;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30" role="dialog" aria-modal>
      <div
        className={cn(
          'flex h-full w-full flex-col border-l border-[color:var(--line2)] bg-[color:var(--s1)] shadow-xl',
          wide ? 'max-w-xl' : 'max-w-lg',
        )}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[color:var(--line2)] px-5 py-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">
              {eyebrow}
            </p>
            <h2 className="mt-0.5 text-[16px] font-semibold text-[color:var(--t1)]">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-[13px] text-[color:var(--t2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
          >
            Close
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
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

  const selectClass =
    'h-8 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] px-2.5 text-[12.5px] text-[color:var(--t1)] outline-none';

  return (
    <DrawerShell eyebrow="Version history" title={item.title} onClose={onClose}>
      <div className="space-y-5">
        <ol className="divide-y divide-[color:var(--line2)]">
          {versions.map((v: DnaVersion) => (
            <li key={v.version_id} className="py-3.5 first:pt-0">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[color:var(--t1)]">
                    {v.change_summary}
                  </p>
                  <p className="mt-0.5 text-[12.5px] text-[color:var(--t2)]">
                    {v.edited_by} · {formatRelativeDate(v.edited_at)}
                  </p>
                </div>
                {confirmId === v.version_id ? (
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      disabled={restoring}
                      onClick={() => onRestore(v.version_id)}
                      className="rounded-full bg-[color:var(--blue)] px-3 text-white hover:bg-[color:var(--blue-h)]"
                    >
                      Confirm
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setConfirmId(null)}
                      className="rounded-full text-[color:var(--t2)]"
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmId(v.version_id)}
                    className="text-[12.5px] font-semibold text-[color:var(--t2)] hover:text-[color:var(--t1)] hover:underline"
                  >
                    Restore
                  </button>
                )}
              </div>
              <p className="mt-2 line-clamp-3 text-[12.5px] leading-relaxed text-[color:var(--t2)]">
                {v.content_snapshot}
              </p>
            </li>
          ))}
        </ol>

        {versions.length >= 2 ? (
          <div className="border-t border-[color:var(--line2)] pt-4">
            <p className="text-[13px] font-semibold text-[color:var(--t1)]">Compare versions</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <select
                value={left}
                onChange={(e) => setLeft(e.target.value)}
                className={selectClass}
                aria-label="From version"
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
                className={selectClass}
                aria-label="To version"
              >
                {versions.map((v) => (
                  <option key={v.version_id} value={v.version_id}>
                    {v.change_summary}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onDiff(left, right)}
                className="rounded-full border-[color:var(--line2)]"
              >
                Show diff
              </Button>
            </div>
            {diff ? (
              <div className="mt-3.5">
                <DiffView before={diff.before} after={diff.after} tokens={diff.tokens} />
              </div>
            ) : null}
          </div>
        ) : null}

        <p className="text-[12px] text-[color:var(--t2)]">
          Restores finish in{' '}
          <Link href="/owner/briefing?tab=actions" className="font-medium text-[color:var(--blue)] hover:underline">
            Agent Briefing → Action Items
          </Link>
          .
        </p>
      </div>
    </DrawerShell>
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
    <DrawerShell eyebrow="Store customizations" title={item.title} onClose={onClose} wide>
      <div className={OWNER_TABLE_SHELL_CLASS}>
        <Table className="min-w-[420px] text-left" containerClassName="overflow-visible">
          <TableHeader>
            <TeamTableHeadRow>
              <TeamTableHeadCell>Store</TeamTableHeadCell>
              <TeamTableHeadCell>Uses master</TeamTableHeadCell>
              <TeamTableHeadCell>Last customized</TeamTableHeadCell>
              <TeamTableHeadCell>By</TeamTableHeadCell>
            </TeamTableHeadRow>
          </TableHeader>
          <TableBody>
            {item.store_customizations.map((row, i) => (
              <TeamTableDataRow key={row.store_id} index={i}>
                <TeamTableCell>
                  <span className="font-medium text-[color:var(--t1)]">{row.store_name}</span>
                  {row.behind_master ? (
                    <p className="mt-0.5 text-[12px] text-[color:var(--a)]">{row.drift_reason}</p>
                  ) : null}
                </TeamTableCell>
                <TeamTableCell className="text-[color:var(--t2)]">
                  {row.is_customized ? 'No' : 'Yes'}
                </TeamTableCell>
                <TeamTableCell className="text-[color:var(--t2)]">
                  {row.is_customized ? formatRelativeDate(row.customized_at) : '—'}
                </TeamTableCell>
                <TeamTableCell className="text-[color:var(--t2)]">
                  {row.customized_by || '—'}
                </TeamTableCell>
              </TeamTableDataRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </DrawerShell>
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
    <article className={cn(DNA_ROW, 'py-4')}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h3 className="text-[14.5px] font-semibold tracking-[-0.015em] text-[color:var(--t1)]">
              {item.title}
            </h3>
            <span className={cn('inline-flex items-center gap-1.5 text-[12.5px] font-medium', meta.text)}>
              <span className={cn('size-1.5 rounded-full', meta.dot)} aria-hidden />
              {meta.label}
            </span>
          </div>

          <p className="mt-1 text-[12.5px] text-[color:var(--t2)]">
            {CATEGORY_LABELS[item.category] ?? item.category}
            <span className="mx-1.5 text-[color:var(--t3)]">·</span>
            {item.is_gap ? (
              'No editor yet'
            ) : (
              <>
                Edited {formatRelativeDate(item.last_edited_at)}
                {item.last_edited_by ? ` by ${item.last_edited_by}` : ''}
              </>
            )}
            <span className="mx-1.5 text-[color:var(--t3)]">·</span>
            {customized}/{total} customized
            {item.behind_master_count > 0 ? (
              <span className="text-[color:var(--a)]">
                {' '}
                · {item.behind_master_count} behind
              </span>
            ) : null}
          </p>

          {item.freshness_reason ? (
            <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-[color:var(--t1)]/75">
              {item.freshness_reason.detail}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 sm:justify-end">
          <button
            type="button"
            onClick={onVersions}
            className="text-[12.5px] font-medium text-[color:var(--t2)] hover:text-[color:var(--t1)] hover:underline"
          >
            History
          </button>
          <button
            type="button"
            onClick={onCustomizations}
            className="text-[12.5px] font-medium text-[color:var(--t2)] hover:text-[color:var(--t1)] hover:underline"
          >
            Stores
          </button>
          {item.pending_approval ? (
            <Link
              href={item.pending_approval.href}
              className="rounded-full bg-[color:var(--blue)] px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[color:var(--blue-h)]"
              title={item.pending_approval.reason}
            >
              {item.pending_approval.label}
            </Link>
          ) : null}
        </div>
      </div>
    </article>
  );
}
