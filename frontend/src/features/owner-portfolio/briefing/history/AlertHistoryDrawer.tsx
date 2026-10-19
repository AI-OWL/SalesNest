'use client';

import { cn } from '@/lib/utils';
import { shortOwnerCopy } from '@/features/owner-portfolio/ownerPanelShort';
import { OwnerSideDrawer } from '@/features/owner-portfolio/overview/OwnerSideDrawer';
import type { AlertHistoryRecord } from '../api';
import { OUTCOME_LABEL, OWNER_ACTION_LABEL } from '../shared';
import { AlertTimeline } from './AlertTimeline';

const OUTCOME_STYLE: Record<string, string> = {
  resolved:
    'bg-[color:color-mix(in_oklab,var(--g)_12%,transparent)] text-[color:var(--g)]',
  still_open:
    'bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] text-[color:var(--blue)]',
  expired_no_action: 'bg-[color:var(--s2)] text-[color:var(--t2)]',
  recurred:
    'bg-[color:color-mix(in_oklab,var(--a)_12%,transparent)] text-[color:var(--a)]',
};

function StatPills({ stats }: { stats: { label: string; value: string }[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {stats.map((s) => (
        <div
          key={s.label}
          className="rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)]/80 px-3 py-1.5"
        >
          <span className="text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
            {s.label}
          </span>
          <span className="ml-1.5 text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">
            {s.value}
          </span>
        </div>
      ))}
    </div>
  );
}

export function AlertHistoryDrawer({
  record,
  open,
  onClose,
}: {
  record: AlertHistoryRecord | null;
  open: boolean;
  onClose: () => void;
}) {
  const title = record?.detail?.headline?.trim() || record?.alert_type || 'Alert';
  const dateLabel = record
    ? new Date(record.date).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : '';
  const subtitle = record
    ? [record.store_name, dateLabel].filter(Boolean).join(' · ')
    : undefined;
  const outcomeStyle = record
    ? OUTCOME_STYLE[record.outcome] ?? OUTCOME_STYLE.expired_no_action
    : OUTCOME_STYLE.expired_no_action;
  const actionLabel = record
    ? OWNER_ACTION_LABEL[record.owner_action_taken] || record.owner_action_taken
    : '';

  return (
    <OwnerSideDrawer
      open={open && record != null}
      onClose={onClose}
      title={shortOwnerCopy(title, 72)}
      subtitle={subtitle}
      widthClassName="max-w-md"
    >
      {!record ? null : (
      <div className="flex flex-col gap-5 pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              'inline-flex rounded-full px-2.5 py-1 text-sn-xs font-semibold',
              outcomeStyle,
            )}
          >
            {OUTCOME_LABEL[record.outcome] || record.outcome}
          </span>
          <span className="text-sn-xs text-[color:var(--t3)]">
            {record.days_open} day{record.days_open === 1 ? '' : 's'} open
          </span>
        </div>

        <StatPills
          stats={[
            { label: 'Type', value: shortOwnerCopy(record.alert_type, 24) },
            { label: 'Your action', value: shortOwnerCopy(actionLabel, 28) },
            { label: 'Days', value: String(record.days_open) },
          ]}
        />

        {record.detail?.detail_line ? (
          <p className="text-sn-sm leading-snug text-[color:var(--t2)]">
            {record.detail.detail_line}
          </p>
        ) : null}

        {record.detail?.trigger_explanation ? (
          <div className="rounded-[12px] border border-[color:var(--line2)]/90 bg-[color:var(--s1)]/40 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
              Why it surfaced
            </p>
            <p className="mt-1 text-sn-sm leading-snug text-[color:var(--t1)]">
              {record.detail.trigger_explanation}
            </p>
          </div>
        ) : null}

        <section>
          <h3 className="mb-3 text-sn-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
            Timeline
          </h3>
          <AlertTimeline points={record.timeline || []} />
        </section>
      </div>
      )}
    </OwnerSideDrawer>
  );
}
