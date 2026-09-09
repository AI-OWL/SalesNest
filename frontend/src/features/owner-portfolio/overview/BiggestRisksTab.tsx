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
import { A_META } from '@/components/analytics/analyticsUi';
import { formatUsdCompact, formatUsdExact } from './storeSort';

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
      className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s3)]"
    >
      <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:gap-4 sm:px-5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 flex-1 items-start gap-3 text-left"
          aria-expanded={open}
        >
          <span className="mt-0.5 w-5 shrink-0 text-[12px] font-bold tabular-nums text-[color:var(--t3)]">
            {rank}
          </span>
          <span
            className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--a)]"
            aria-hidden
          >
            <Icon className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-bold text-[color:var(--t1)]">
              {risk.store_name} — {risk.risk_type}
            </span>
            <span className="mt-1 block text-[13px] leading-snug text-[color:var(--t2)]">
              {risk.root_cause}
            </span>
          </span>
          <ChevronDown
            className={cn(
              'mt-1 size-4 shrink-0 text-[color:var(--t3)] transition-transform',
              open && 'rotate-180',
            )}
            aria-hidden
          />
        </button>

        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end sm:gap-1.5">
          <p className="text-[18px] font-bold tabular-nums tracking-[-0.03em] text-[color:var(--r)] sm:text-[20px]">
            {formatUsdExact(risk.impact_usd)}
          </p>
          <p className="text-[11px] font-medium text-[color:var(--t3)]">at risk</p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:pl-2">
          <button
            type="button"
            onClick={runPrimary}
            disabled={message.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3 py-1.5 text-[12px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {verb === 'Message Manager' ? (
              <MessageSquare className="size-3.5" aria-hidden />
            ) : (
              <Eye className="size-3.5" aria-hidden />
            )}
            {message.isPending ? 'Sending…' : verb}
          </button>
          <button
            type="button"
            onClick={() => dismiss.mutate()}
            disabled={dismiss.isPending}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-[color:var(--t2)] hover:text-[color:var(--t1)]"
          >
            <X className="size-3.5" aria-hidden />
            Dismiss
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="rounded-lg p-1.5 text-[color:var(--t3)] hover:bg-[color:var(--s1)] hover:text-[color:var(--t1)]"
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
              <p className="text-[13px] text-[color:var(--t2)]">
                {risk.timeline_note ||
                  (risk.detected_at
                    ? `First detected ${new Date(risk.detected_at).toLocaleDateString()}`
                    : 'Timeline unavailable')}
              </p>
              <div className="h-16 rounded-lg border border-dashed border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                  Related signal (30d)
                </p>
                <div className="mt-2 flex h-6 items-end gap-1">
                  {[40, 55, 48, 62, 58, 70, 65, 78, 72, 85].map((h, i) => (
                    <span
                      key={i}
                      className="flex-1 rounded-sm bg-[color:var(--a)]/50"
                      style={{ height: `${h}%` }}
                      aria-hidden
                    />
                  ))}
                </div>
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
  const totalExposure = open.reduce((sum, r) => sum + r.impact_usd, 0);

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[13px] font-medium text-[color:var(--t2)]">
            {open.length} active risk{open.length !== 1 ? 's' : ''} ·{' '}
            <span className="text-[color:var(--t3)]">total exposure this week</span>
          </p>
          <p className="mt-1 text-[36px] font-bold leading-none tracking-[-0.04em] text-[color:var(--r)] sm:text-[42px]">
            {formatUsdCompact(totalExposure)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onToggleResolved(!showResolved)}
          className={cn(
            'self-start rounded-xl border px-3 py-2 text-[12px] font-semibold transition-colors sm:self-auto',
            showResolved
              ? 'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t1)]'
              : 'border-[color:var(--line2)] text-[color:var(--t2)] hover:text-[color:var(--t1)]',
          )}
        >
          {showResolved ? 'Hide' : 'Show'} resolved ({resolved.length || '…'})
        </button>
      </header>

      {open.length === 0 ? (
        <div className="rounded-2xl border border-[color:var(--g)]/25 bg-[color:var(--gt)]/30 px-5 py-10 text-center">
          <CheckCircle2 className="mx-auto size-8 text-[color:var(--g)]" aria-hidden />
          <p className="mt-3 text-[16px] font-semibold text-[color:var(--t1)]">
            No active risks this week — nice work
          </p>
          <p className={cn('mt-1', A_META)}>
            {resolvedLastWeek > 0
              ? `${resolvedLastWeek} risk${resolvedLastWeek !== 1 ? 's' : ''} resolved last week`
              : 'Portfolio looks clear. Keep watching the pulse above.'}
          </p>
        </div>
      ) : (
        <ol className="space-y-2.5">
          {open.map((risk, index) => (
            <RiskRow
              key={risk.id}
              risk={risk}
              rank={index + 1}
              onViewDetail={onViewDetail}
            />
          ))}
        </ol>
      )}

      {showResolved ? (
        <section
          className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)]/60 px-4 py-4 opacity-90 sm:px-5"
          aria-label="Resolved risks"
        >
          <h3 className="text-[12px] font-semibold uppercase tracking-[0.07em] text-[color:var(--t3)]">
            Closed tickets · last 30 days
          </h3>
          {resolved.length === 0 ? (
            <p className={cn('mt-3', A_META)}>No resolved risks in the last 30 days yet.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {resolved.map((r) => (
                <li
                  key={r.id}
                  className="border-b border-[color:var(--line2)] pb-3 last:border-0 last:pb-0"
                >
                  <p className="text-[13px] font-semibold text-[color:var(--t2)]">
                    {r.store_name} — {r.risk_type}
                  </p>
                  <p className="mt-1 text-[12px] text-[color:var(--t3)]">{r.root_cause}</p>
                  <p className="mt-1.5 text-[12px] text-[color:var(--g)]">
                    {r.resolution_note ||
                      (r.days_to_resolution != null
                        ? `Cleared in ${r.days_to_resolution}d`
                        : 'Risk cleared')}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
