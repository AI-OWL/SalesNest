'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  MoreHorizontal,
  MessageSquare,
  TrendingDown,
  UserMinus,
  Eye,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  dismissPortfolioRisk,
  messageStoreManager,
  type PortfolioRisk,
} from '@/features/owner-portfolio/api';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import {
  OWNER_TABLE_PAGINATION_CLASS,
  OWNER_TABLE_SHELL_CLASS,
  PEOPLE_TABLE_BODY_CLASS,
  PEOPLE_TABLE_PAGE_SIZE,
  usePeoplePagedRows,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { PeopleEmptyState } from '@/features/owner-portfolio/people-readiness/peopleUi';

function riskIcon(type: string) {
  const t = type.toLowerCase();
  if (t.includes('turnover')) return UserMinus;
  if (t.includes('ramp') || t.includes('readiness')) return TrendingDown;
  if (t.includes('manager') || t.includes('disengagement')) return AlertTriangle;
  return AlertTriangle;
}

function primaryVerb(action: string, riskType: string): string {
  if (action) return action;
  const t = riskType.toLowerCase();
  if (t.includes('manager') || t.includes('ramp')) return 'Message Manager';
  if (t.includes('readiness')) return 'Approve Fix';
  return 'View Detail';
}

function RiskRow({
  risk,
  rank,
  onViewDetail,
}: {
  risk: PortfolioRisk;
  rank: number;
  onViewDetail: (dealershipId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const qc = useQueryClient();
  const Icon = riskIcon(risk.risk_type);
  const verb = primaryVerb(risk.primary_action, risk.risk_type);

  const dismiss = useMutation({
    mutationFn: async () => {
      const res = await dismissPortfolioRisk(risk.id);
      if (res.error) throw new Error(res.error);
      return res.data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['owner-overview'] });
    },
  });

  const message = useMutation({
    mutationFn: async () => {
      const res = await messageStoreManager(risk.dealership_id, risk.id);
      if (res.error) throw new Error(res.error);
      return res.data;
    },
  });

  const runPrimary = () => {
    if (verb === 'Message Manager') {
      message.mutate();
      return;
    }
    onViewDetail(risk.dealership_id);
  };

  return (
    <motion.li
      layout
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      className="border-b border-[color:var(--line2)]"
    >
      <div className="grid grid-cols-1 gap-3 px-0 py-4 lg:grid-cols-[minmax(0,1fr)_8.25rem_auto] lg:items-center lg:gap-5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 items-start gap-3 text-left"
          aria-expanded={open}
        >
          <span className="mt-0.5 w-5 shrink-0 text-[12px] font-bold tabular-nums text-[color:var(--t2)]">
            {rank}
          </span>
          <span
            className="mt-0.5 flex size-8 shrink-0 items-center justify-center text-[color:var(--a)]"
            aria-hidden
          >
            <Icon className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-bold text-[color:var(--t1)]">
              {risk.store_name} · {risk.risk_type}
            </span>
            <span className="mt-1 block text-[13px] leading-snug text-[color:var(--t1)]/80">
              {risk.root_cause}
            </span>
          </span>
          <ChevronDown
            className={cn(
              'mt-1 size-4 shrink-0 text-[color:var(--t2)] transition-transform',
              open && 'rotate-180',
            )}
            aria-hidden
          />
        </button>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={runPrimary}
            disabled={message.isPending}
            className="inline-flex h-8 w-[9.75rem] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3 text-[12px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {verb === 'Message Manager' ? (
              <MessageSquare className="size-3.5 shrink-0" aria-hidden />
            ) : (
              <Eye className="size-3.5 shrink-0" aria-hidden />
            )}
            <span className="truncate">{message.isPending ? 'Sending…' : verb}</span>
          </button>
          <button
            type="button"
            onClick={() => dismiss.mutate()}
            disabled={dismiss.isPending}
            className="inline-flex h-8 w-[5.5rem] shrink-0 items-center justify-center gap-1 rounded-lg text-[12px] font-medium text-[color:var(--t1)]/75 hover:text-[color:var(--t1)]"
          >
            <X className="size-3.5 shrink-0" aria-hidden />
            Dismiss
          </button>
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="flex size-8 items-center justify-center rounded-lg text-[color:var(--t2)] hover:bg-[color:var(--s1)] hover:text-[color:var(--t1)]"
              aria-label="More actions"
            >
              <MoreHorizontal className="size-4" aria-hidden />
            </button>
            {menuOpen ? (
              <div className="absolute right-0 z-20 mt-1 min-w-[10rem] rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] py-1 shadow-lg">
                <button
                  type="button"
                  className="block w-full px-3 py-2 text-left text-[12px] text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
                  onClick={() => {
                    setMenuOpen(false);
                    dismiss.mutate();
                  }}
                >
                  Snooze 7 days
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-[color:var(--line2)]"
          >
            <div className="space-y-3 px-5 py-4 pl-[3.25rem] sm:pl-16">
              <p className="text-[13px] text-[color:var(--t1)]/80">
                {risk.timeline_note ||
                  (risk.detected_at
                    ? `First detected ${new Date(risk.detected_at).toLocaleDateString()}`
                    : 'Timeline unavailable')}
              </p>
              <div className="h-16 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">
                  Health signal (30d)
                </p>
                {risk.signal_30d && risk.signal_30d.length > 0 ? (
                  <div className="mt-2 flex h-6 items-end gap-1">
                    {risk.signal_30d.map((h, i) => (
                      <span
                        key={i}
                        className="flex-1 rounded-sm bg-[color:var(--a)]/50"
                        style={{ height: `${Math.max(8, Math.min(100, h))}%` }}
                        aria-hidden
                      />
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-[12px] text-[color:var(--t3)]">
                    Not enough LMS history for a sparkline yet.
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => message.mutate()}
                  className="rounded-lg border border-[color:var(--line2)] px-3 py-1.5 text-[12px] font-semibold text-[color:var(--t1)]"
                >
                  Message Manager
                </button>
                <button
                  type="button"
                  onClick={() => onViewDetail(risk.dealership_id)}
                  className="rounded-lg border border-[color:var(--line2)] px-3 py-1.5 text-[12px] font-semibold text-[color:var(--t1)]"
                >
                  View Detail
                </button>
                <button
                  type="button"
                  onClick={() => dismiss.mutate()}
                  className="rounded-lg px-3 py-1.5 text-[12px] font-medium text-[color:var(--t2)]"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </motion.li>
  );
}

export function BiggestRisksTab({
  risks,
  showResolved,
  onToggleResolved,
  onViewDetail,
  resolvedLastWeek,
}: {
  risks: PortfolioRisk[];
  showResolved: boolean;
  onToggleResolved: (v: boolean) => void;
  onViewDetail: (dealershipId: string) => void;
  resolvedLastWeek: number;
}) {
  const open = risks.filter((r) => r.status !== 'resolved');
  const resolved = risks.filter((r) => r.status === 'resolved');
  const openPaged = usePeoplePagedRows(open, PEOPLE_TABLE_PAGE_SIZE);
  const resolvedPaged = usePeoplePagedRows(resolved, PEOPLE_TABLE_PAGE_SIZE);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[12px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
            Active intervention signals
          </p>
          <p className="mt-1.5 text-[32px] font-bold leading-none tracking-[-0.04em] text-[color:var(--r)] sm:text-[36px]">
            {open.length}
          </p>
          <p className="mt-2 text-[13px] text-[color:var(--t1)]/80">
            active risk{open.length !== 1 ? 's' : ''}
            {resolvedLastWeek > 0
              ? ` · ${resolvedLastWeek} resolved last week`
              : null}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onToggleResolved(!showResolved)}
          className={cn(
            'self-start text-[13px] font-semibold transition-colors sm:self-auto',
            showResolved
              ? 'text-[color:var(--blue)]'
              : 'text-[color:var(--t1)]/80 hover:text-[color:var(--t1)]',
          )}
        >
          {showResolved ? 'Hide resolved' : 'Show resolved'}
        </button>
      </header>

      {open.length === 0 ? (
        <section className={OWNER_TABLE_SHELL_CLASS}>
          <PeopleEmptyState
            icon={CheckCircle2}
            title="Nothing is on fire right now"
            detail="Risks show up when a rooftop has stalled hires, slow ramp, a coaching backlog, or weak module completion. Keep training moving and this list stays quiet."
          />
        </section>
      ) : (
        <section className={OWNER_TABLE_SHELL_CLASS}>
          <ol className={cn(PEOPLE_TABLE_BODY_CLASS, 'space-y-0 px-1')}>
            {openPaged.slice.map((risk, index) => (
              <RiskRow
                key={risk.id}
                risk={risk}
                rank={(openPaged.page - 1) * openPaged.pageSize + index + 1}
                onViewDetail={onViewDetail}
              />
            ))}
          </ol>
          <DataTablePagination
            currentPage={openPaged.page}
            totalPages={openPaged.totalPages}
            totalItems={openPaged.totalItems}
            itemsPerPage={openPaged.pageSize}
            onPageChange={openPaged.setPage}
            showWhenEmpty
            className={OWNER_TABLE_PAGINATION_CLASS}
          />
        </section>
      )}

      {showResolved ? (
        <section className="pt-2" aria-label="Resolved risks">
          <h3 className="text-[12px] font-semibold uppercase tracking-[0.07em] text-[color:var(--t2)]">
            Closed tickets · last 30 days
          </h3>
          {resolved.length === 0 ? (
            <PeopleEmptyState
              icon={CheckCircle2}
              title="No closed risks yet"
              detail="When you dismiss or resolve a flag, it lands here so you can see what you already handled."
            />
          ) : (
            <section className={cn(OWNER_TABLE_SHELL_CLASS, 'mt-3')}>
              <ul className={cn(PEOPLE_TABLE_BODY_CLASS, 'space-y-0 px-4 py-2')}>
                {resolvedPaged.slice.map((r) => (
                  <li
                    key={r.id}
                    className="border-b border-[color:var(--line2)] py-3 last:border-0"
                  >
                    <p className="text-[13px] font-semibold text-[color:var(--t1)]">
                      {r.store_name} · {r.risk_type}
                    </p>
                    <p className="mt-1 text-[12px] text-[color:var(--t1)]/75">{r.root_cause}</p>
                    <p className="mt-1.5 text-[12px] text-[color:var(--g)]">
                      {r.resolution_note ||
                        (r.days_to_resolution != null
                          ? `Cleared in ${r.days_to_resolution}d`
                          : 'Risk cleared')}
                    </p>
                  </li>
                ))}
              </ul>
              <DataTablePagination
                currentPage={resolvedPaged.page}
                totalPages={resolvedPaged.totalPages}
                totalItems={resolvedPaged.totalItems}
                itemsPerPage={resolvedPaged.pageSize}
                onPageChange={resolvedPaged.setPage}
                showWhenEmpty
                className={OWNER_TABLE_PAGINATION_CLASS}
              />
            </section>
          )}
        </section>
      ) : null}
    </div>
  );
}
