'use client';

import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { OwnerSideDrawer } from '@/features/owner-portfolio/overview/OwnerSideDrawer';
import { ownerPanelFriendlyText, shortOwnerCopy } from '@/features/owner-portfolio/ownerPanelShort';
import { cn } from '@/lib/utils';
import type { OwnerKpiGroup, OwnerKpiListItem, OwnerKpiStat } from '@/features/owner-portfolio/ownerKpiTypes';

function StatChips({ stats }: { stats: { label: string; value: string }[] }) {
  if (stats.length === 0) return null;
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

function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'warn' | 'bad' | 'good' }) {
  return (
    <span
      className={cn(
        'shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide',
        tone === 'bad' && 'bg-[color:var(--rt)] text-[color:var(--r)]',
        tone === 'warn' && 'bg-[color:var(--at)] text-[color:var(--a)]',
        tone === 'good' && 'bg-[color:var(--gt)] text-[color:var(--g)]',
        tone === 'neutral' && 'bg-[color:var(--s3)] text-[color:var(--t2)]',
      )}
    >
      {children}
    </span>
  );
}

function badgeTone(trailing?: string): 'neutral' | 'warn' | 'bad' | 'good' {
  const t = (trailing ?? '').toLowerCase();
  if (t.includes('critical') || t.includes('needs attention') || t.includes('no admin')) return 'bad';
  if (t.includes('warning') || t.includes('pending') || t.includes('invite')) return 'warn';
  if (t.includes('performing') || t.includes('ready') || t.includes('70')) return 'good';
  return 'neutral';
}

function StoreRow({
  item,
  onSelect,
}: {
  item: OwnerKpiListItem;
  onSelect?: () => void;
}) {
  const interactive = Boolean(onSelect);
  const chips = item.chips?.filter(Boolean).slice(0, 4) ?? [];
  const sub = item.detail?.trim();

  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-sn-sm font-semibold leading-snug text-[color:var(--t1)]">
          {ownerPanelFriendlyText(item.title)}
        </p>
        {item.trailing ? (
          <Badge tone={badgeTone(item.trailing)}>{ownerPanelFriendlyText(item.trailing)}</Badge>
        ) : null}
      </div>
      {sub ? (
        <p className="mt-1 text-sn-xs text-[color:var(--t3)] line-clamp-1">{ownerPanelFriendlyText(sub)}</p>
      ) : null}
      {chips.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {chips.map((chip) => (
            <span
              key={chip}
              className="rounded-md bg-[color:var(--s3)]/90 px-2 py-0.5 text-[11px] font-medium tabular-nums text-[color:var(--t2)]"
            >
              {ownerPanelFriendlyText(chip)}
            </span>
          ))}
        </div>
      ) : null}
    </>
  );

  if (interactive) {
    return (
      <button
        type="button"
        onClick={onSelect}
        className={cn(
          'group w-full rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)]/60 p-3 text-left',
          'transition-[border-color,background-color] hover:border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))] hover:bg-[color:var(--s2)]/50',
        )}
      >
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">{body}</div>
          <ChevronRight
            className="size-4 shrink-0 text-[color:var(--t3)] transition-transform group-hover:translate-x-0.5 group-hover:text-[color:var(--blue)]"
            aria-hidden
          />
        </div>
      </button>
    );
  }

  return (
    <div className="rounded-[12px] border border-[color:var(--line2)]/90 bg-[color:var(--s1)]/40 p-3">
      {body}
    </div>
  );
}

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count?: number;
  children: ReactNode;
}) {
  return (
    <section>
      <div className="mb-2.5 flex items-center gap-2">
        <h3 className="text-sn-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
          {ownerPanelFriendlyText(title)}
        </h3>
        {count != null ? (
          <span className="rounded-full bg-[color:var(--s3)] px-2 py-0.5 text-[10px] font-bold tabular-nums text-[color:var(--t2)]">
            {count}
          </span>
        ) : null}
      </div>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

export function OwnerKpiPanel({
  open,
  onClose,
  title,
  value,
  lede,
  stats,
  groups,
  items,
  listTitle,
  empty,
  action,
  wide,
  onItemSelect,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  value?: string;
  lede?: string;
  stats?: OwnerKpiStat[];
  groups?: OwnerKpiGroup[];
  items?: OwnerKpiListItem[];
  listTitle?: string;
  empty?: string;
  action?: string;
  wide?: boolean;
  onItemSelect?: (item: OwnerKpiListItem) => void;
}) {
  const chipStats =
    stats?.map((s) => ({
      label: ownerPanelFriendlyText(s.label),
      value: ownerPanelFriendlyText(s.hint ? `${s.value} (${s.hint})` : s.value),
    })) ?? [];

  const totalRows =
    (groups?.reduce((n, g) => n + g.items.length, 0) ?? 0) + (items?.length ?? 0);

  const renderItem = (item: OwnerKpiListItem) => (
    <StoreRow
      key={item.id}
      item={item}
      onSelect={
        item.onSelect
          ? () => {
              item.onSelect?.();
              onClose();
            }
          : onItemSelect
            ? () => onItemSelect(item)
            : undefined
      }
    />
  );

  return (
    <OwnerSideDrawer
      open={open}
      onClose={onClose}
      title={ownerPanelFriendlyText(title)}
      widthClassName={wide ? 'max-w-xl' : 'max-w-md'}
    >
      <div className="flex min-h-full flex-col gap-5 pb-2">
        {(value?.trim() || lede?.trim()) ? (
          <div
            className={cn(
              'rounded-[14px] border border-[color:var(--line2)] px-4 py-4',
              'bg-gradient-to-br from-[color:var(--s2)]/70 via-[color:var(--s1)]/40 to-transparent',
            )}
          >
            {value?.trim() ? (
              <p className="text-[2.5rem] font-semibold leading-none tracking-[-0.04em] text-[color:var(--blue)] tabular-nums">
                {value}
              </p>
            ) : null}
            {lede?.trim() ? (
              <p className={cn('text-sn-sm text-[color:var(--t2)]', value?.trim() ? 'mt-2' : '')}>
                {shortOwnerCopy(lede, 88)}
              </p>
            ) : null}
          </div>
        ) : null}

        {chipStats.length > 0 ? <StatChips stats={chipStats} /> : null}

        {groups?.map((group) => {
          if (group.items.length === 0) return null;
          return (
            <Section key={group.title} title={group.title} count={group.count ?? group.items.length}>
              {group.items.map(renderItem)}
            </Section>
          );
        })}

        {items && items.length > 0 ? (
          <Section title={listTitle ?? 'Included'} count={items.length}>
            {items.map(renderItem)}
          </Section>
        ) : null}

        {totalRows === 0 && !groups?.some((g) => g.items.length > 0) ? (
          <p className="rounded-[12px] border border-dashed border-[color:var(--line2)] px-4 py-6 text-center text-sn-sm text-[color:var(--t2)]">
            {shortOwnerCopy(empty ?? 'Nothing here yet.', 80)}
          </p>
        ) : null}

        {action?.trim() ? (
          <div className="mt-auto border-t border-[color:var(--line2)] pt-4">
            <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">
              Do this next
            </p>
            <p className="mt-1.5 text-sn-sm font-medium leading-snug text-[color:var(--t1)]">
              {shortOwnerCopy(action, 100)}
            </p>
          </div>
        ) : null}
      </div>
    </OwnerSideDrawer>
  );
}
