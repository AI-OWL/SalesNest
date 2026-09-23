'use client';

/**
 * FingerprintIntelPanel
 *
 * 2029-style executive intelligence panel. Transforms raw LMS/CRM/inventory
 * telemetry into three "Fingerprint" signal families:
 *
 *  1. Rep Readiness   — Rote Compliance vs. Operational Readiness
 *  2. Manager Friction — Manager Enablement Friction Index
 *  3. Product Gap     — Product Line Execution Gap
 *
 * Each signal surfaces a colour-coded "Pinpointer" — one sentence that tells
 * the owner exactly what to do next, without them having to read a table.
 */

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertOctagon,
  AlertTriangle,
  BadgeCheck,
  Brain,
  ChevronDown,
  ChevronRight,
  Clock,
  Fingerprint,
  Gauge,
  ShieldAlert,
  TrendingDown,
  UserCheck,
  UserX,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  A_META,
  TONE,
  type AnalyticsTone,
} from '@/components/analytics/analyticsUi';
import type {
  FingerprintData,
  ManagerFrictionSignal,
  ProductGapSignal,
  RepReadinessSignal,
} from '@/features/owner-portfolio/api';

/* ─── tone maps ─────────────────────────────────────────────── */

function repTone(s: RepReadinessSignal['signal_type']): AnalyticsTone {
  return s === 'high_risk' ? 'red' : s === 'watch' ? 'amber' : 'green';
}
function frictionTone(s: ManagerFrictionSignal['signal_type']): AnalyticsTone {
  return s === 'bottleneck' ? 'red' : s === 'watch' ? 'amber' : 'green';
}
function gapTone(s: ProductGapSignal['signal_type']): AnalyticsTone {
  return s === 'critical' ? 'red' : s === 'watch' ? 'amber' : 'green';
}

/* ─── Tab bar ───────────────────────────────────────────────── */

type TabId = 'rep' | 'friction' | 'gap';

interface Tab {
  id: TabId;
  label: string;
  shortLabel: string;
  icon: React.ElementType;
  count: number;
  criticalCount: number;
}

/* ─── Signal card ───────────────────────────────────────────── */

function SignalCard({
  tone,
  icon: Icon,
  pinpointer,
  meta,
  flags,
  detail,
}: {
  tone: AnalyticsTone;
  icon: React.ElementType;
  pinpointer: string;
  meta: string;
  flags?: string[];
  detail?: React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const t = TONE[tone];

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.22, ease: [0.25, 0.1, 0.25, 1] }}
      className={cn(
        'rounded-[12px] border bg-[color:var(--s3)]',
        'overflow-hidden transition-[border-color] duration-200',
        tone === 'red'
          ? 'border-[color:var(--r)]/30'
          : tone === 'amber'
            ? 'border-[color:var(--a)]/30'
            : 'border-[color:var(--line2)]',
      )}
    >
      {/* Accent strip */}
      <div
        className={cn(
          'h-[3px] w-full',
          tone === 'red'
            ? 'bg-gradient-to-r from-[color:var(--r)] to-transparent'
            : tone === 'amber'
              ? 'bg-gradient-to-r from-[color:var(--a)] to-transparent'
              : 'bg-gradient-to-r from-[color:var(--g)] to-transparent',
        )}
      />

      <div className="px-4 py-3.5">
        {/* Header row */}
        <div className="flex items-start gap-3">
          <span
            className={cn(
              'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[8px]',
              tone === 'red'
                ? 'bg-[color:var(--rt)] text-[color:var(--r)]'
                : tone === 'amber'
                  ? 'bg-[color:var(--at)] text-[color:var(--a)]'
                  : 'bg-[color:var(--gt)] text-[color:var(--g)]',
            )}
          >
            <Icon className="size-4" aria-hidden />
          </span>

          <div className="min-w-0 flex-1">
            {/* Pinpointer headline */}
            <p className="text-[13px] font-semibold leading-snug tracking-[-0.01em] text-[color:var(--t1)]">
              {pinpointer}
            </p>
            <p className={cn('mt-1', A_META)}>{meta}</p>
          </div>

          {/* Expand chevron if there's detail */}
          {(flags?.length || detail) && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="flex shrink-0 items-center gap-1 text-[11px] text-[color:var(--t3)] hover:text-[color:var(--t2)]"
              aria-label={expanded ? 'Collapse details' : 'Expand details'}
            >
              <motion.span animate={{ rotate: expanded ? 90 : 0 }} transition={{ duration: 0.15 }}>
                <ChevronRight className="size-3.5" aria-hidden />
              </motion.span>
            </button>
          )}
        </div>

        {/* Flag pills */}
        {flags && flags.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {flags.map((f) => (
              <span
                key={f}
                className={cn(
                  'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium',
                  t.chip,
                )}
              >
                {f}
              </span>
            ))}
          </div>
        )}

        {/* Expandable detail */}
        <AnimatePresence>
          {expanded && detail && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="mt-3 border-t border-[color:var(--line2)] pt-3">{detail}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

/* ─── Empty state ───────────────────────────────────────────── */

function AllClear({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-10 text-center">
      <BadgeCheck className="size-8 text-[color:var(--g)]" aria-hidden />
      <p className="text-[13px] font-medium text-[color:var(--t2)]">{label}</p>
      <p className={A_META}>No signals to surface right now.</p>
    </div>
  );
}

/* ─── Main panel ────────────────────────────────────────────── */

export function FingerprintIntelPanel({ data }: { data: FingerprintData }) {
  const [activeTab, setActiveTab] = useState<TabId>('rep');

  const tabs: Tab[] = [
    {
      id: 'rep',
      label: 'Rep Readiness',
      shortLabel: 'Rep',
      icon: Brain,
      count: data.rep_readiness.length,
      criticalCount: data.rep_readiness.filter((r) => r.signal_type === 'high_risk').length,
    },
    {
      id: 'friction',
      label: 'Manager Friction',
      shortLabel: 'Manager',
      icon: Clock,
      count: data.manager_friction.length,
      criticalCount: data.manager_friction.filter((r) => r.signal_type === 'bottleneck').length,
    },
    {
      id: 'gap',
      label: 'Product Gap',
      shortLabel: 'Product',
      icon: TrendingDown,
      count: data.product_gaps.length,
      criticalCount: data.product_gaps.filter((r) => r.signal_type === 'critical').length,
    },
  ];

  const totalCritical = tabs.reduce((n, t) => n + t.criticalCount, 0);

  return (
    <div className="overflow-hidden rounded-[16px] border border-[color:var(--line2)] bg-[color:var(--s2)] shadow-[0_4px_24px_rgba(0,0,0,0.32)]">
      {/* Panel header */}
      <div className="border-b border-[color:var(--line2)] bg-[color:var(--s1)]/40 px-5 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-[color:var(--bt)] text-[color:var(--blue)]">
            <Fingerprint className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="text-[15px] font-bold tracking-[-0.02em] text-[color:var(--t1)]">
                Intelligence Pinpointers
              </h2>
              {totalCritical > 0 && (
                <span className="flex items-center gap-1 rounded-full bg-[color:var(--rt)] px-2 py-0.5 text-[10px] font-bold text-[color:var(--r)]">
                  <AlertOctagon className="size-2.5" aria-hidden />
                  {totalCritical} critical
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[12px] text-[color:var(--t3)]">
              Raw telemetry → executive decisions. Three signal families, one action each.
            </p>
          </div>
        </div>

        {/* Tabs */}
        <div className="mt-4 flex gap-1" role="tablist">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'flex items-center gap-1.5 rounded-[8px] px-3 py-2 text-[12px] font-medium transition-colors',
                  active
                    ? 'bg-[color:var(--blue)] text-white'
                    : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
                )}
              >
                <tab.icon className="size-3.5 shrink-0" aria-hidden />
                <span className="hidden sm:inline">{tab.label}</span>
                <span className="sm:hidden">{tab.shortLabel}</span>
                {tab.count > 0 && (
                  <span
                    className={cn(
                      'flex min-w-[18px] items-center justify-center rounded-full px-1 py-0.5 text-[9px] font-bold',
                      tab.criticalCount > 0
                        ? 'bg-[color:var(--r)] text-white'
                        : 'bg-[color:var(--s3)] text-[color:var(--t2)]',
                      active && 'bg-white/25 text-white',
                    )}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Signal list */}
      <div className="p-4 sm:p-5">
        <AnimatePresence mode="wait">
          {activeTab === 'rep' && (
            <motion.div
              key="rep"
              initial={{ opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8 }}
              transition={{ duration: 0.18 }}
              className="flex flex-col gap-3"
            >
              {/* Legend */}
              <div className="mb-1 flex items-center gap-3 text-[11px] text-[color:var(--t3)]">
                <Gauge className="size-3.5 shrink-0" aria-hidden />
                <span>
                  <strong className="text-[color:var(--t2)]">Rote Compliance vs. Operational Readiness</strong>
                  {' '}— did they pass by guessing, or do they actually know the brand?
                </span>
              </div>

              {data.rep_readiness.length === 0 ? (
                <AllClear label="All reps show genuine readiness signals." />
              ) : (
                data.rep_readiness.map((r, i) => (
                  <SignalCard
                    key={`${r.store}-${r.rep_name}-${i}`}
                    tone={repTone(r.signal_type)}
                    icon={r.signal_type === 'high_risk' ? UserX : r.signal_type === 'watch' ? AlertTriangle : UserCheck}
                    pinpointer={r.pinpointer}
                    meta={`${r.store} · Quiz ${r.quiz_score != null ? `${r.quiz_score}%` : 'n/a'} · ${r.time_spent_minutes} min · ${r.quiz_attempts} attempt${r.quiz_attempts !== 1 ? 's' : ''}`}
                    flags={r.flags}
                    detail={
                      <div className="grid grid-cols-3 gap-3">
                        <Stat label="Quiz score" value={r.quiz_score != null ? `${r.quiz_score}%` : '0'} tone={r.quiz_score != null && r.quiz_score >= 85 && r.time_spent_minutes < 5 ? 'red' : 'neutral'} />
                        <Stat label="Time spent" value={`${r.time_spent_minutes} min`} tone={r.time_spent_minutes < 3 ? 'red' : r.time_spent_minutes < 6 ? 'amber' : 'green'} />
                        <Stat label="Attempts" value={String(r.quiz_attempts)} tone={r.quiz_attempts >= 3 ? 'red' : r.quiz_attempts === 2 ? 'amber' : 'green'} />
                      </div>
                    }
                  />
                ))
              )}
            </motion.div>
          )}

          {activeTab === 'friction' && (
            <motion.div
              key="friction"
              initial={{ opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8 }}
              transition={{ duration: 0.18 }}
              className="flex flex-col gap-3"
            >
              <div className="mb-1 flex items-center gap-3 text-[11px] text-[color:var(--t3)]">
                <Clock className="size-3.5 shrink-0" aria-hidden />
                <span>
                  <strong className="text-[color:var(--t2)]">Manager Enablement Friction Index</strong>
                  {' '}— every day a task sits unreviewed adds to new-hire ramp time.
                </span>
              </div>

              {data.manager_friction.length === 0 ? (
                <AllClear label="All managers are reviewing on time." />
              ) : (
                data.manager_friction.map((m, i) => (
                  <SignalCard
                    key={`${m.store}-${i}`}
                    tone={frictionTone(m.signal_type)}
                    icon={m.signal_type === 'bottleneck' ? ShieldAlert : AlertTriangle}
                    pinpointer={m.pinpointer}
                    meta={`${m.store} · ${m.pending_tasks} pending · ${m.oldest_pending_hours != null ? `${Math.round(m.oldest_pending_hours / 24)}d oldest` : 'unknown age'}`}
                    detail={
                      <div className="grid grid-cols-3 gap-3">
                        <Stat label="Pending tasks" value={String(m.pending_tasks)} tone={m.pending_tasks >= 3 ? 'red' : m.pending_tasks >= 1 ? 'amber' : 'green'} />
                        <Stat label="Oldest task" value={m.oldest_pending_hours != null ? `${Math.round(m.oldest_pending_hours)}h` : '0'} tone={(m.oldest_pending_hours ?? 0) > 72 ? 'red' : (m.oldest_pending_hours ?? 0) > 24 ? 'amber' : 'green'} />
                        <Stat label="Ramp delay" value={`+${m.ramp_delay_days}d`} tone={m.ramp_delay_days > 2 ? 'red' : m.ramp_delay_days > 0.5 ? 'amber' : 'green'} />
                      </div>
                    }
                  />
                ))
              )}
            </motion.div>
          )}

          {activeTab === 'gap' && (
            <motion.div
              key="gap"
              initial={{ opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8 }}
              transition={{ duration: 0.18 }}
              className="flex flex-col gap-3"
            >
              <div className="mb-1 flex items-center gap-3 text-[11px] text-[color:var(--t3)]">
                <TrendingDown className="size-3.5 shrink-0" aria-hidden />
                <span>
                  <strong className="text-[color:var(--t2)]">Product Line Execution Gap</strong>
                  {' '}— inventory demand vs. training readiness at each rooftop.
                </span>
              </div>

              {data.product_gaps.length === 0 ? (
                <AllClear label="All stores are tracking with product demand." />
              ) : (
                data.product_gaps.map((g, i) => (
                  <SignalCard
                    key={`${g.store}-${i}`}
                    tone={gapTone(g.signal_type)}
                    icon={g.signal_type === 'critical' ? Zap : AlertTriangle}
                    pinpointer={g.pinpointer}
                    meta={`${g.store} · ${g.brand} · Gap score ${g.gap_score.toFixed(0)} pts`}
                    flags={[
                      `Training ${g.training_completion_pct.toFixed(0)}% complete`,
                      `${g.inventory_change_pct > 0 ? '+' : ''}${g.inventory_change_pct.toFixed(0)}% demand vs avg`,
                    ]}
                    detail={
                      <div className="grid grid-cols-3 gap-3">
                        <Stat label="Training" value={`${g.training_completion_pct.toFixed(0)}%`} tone={g.training_completion_pct >= 70 ? 'green' : g.training_completion_pct >= 50 ? 'amber' : 'red'} />
                        <Stat label="Demand delta" value={`${g.inventory_change_pct > 0 ? '+' : ''}${g.inventory_change_pct.toFixed(0)}%`} tone="info" />
                        <Stat label="Gap score" value={String(g.gap_score.toFixed(0))} tone={g.gap_score > 20 ? 'red' : g.gap_score > 10 ? 'amber' : 'green'} />
                      </div>
                    }
                  />
                ))
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

/* ─── Inline stat cell ──────────────────────────────────────── */

function Stat({ label, value, tone }: { label: string; value: string; tone: AnalyticsTone }) {
  const t = TONE[tone];
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[10px] font-medium uppercase tracking-[0.05em] text-[color:var(--t3)]">
        {label}
      </span>
      <span className={cn('text-[15px] font-bold tabular-nums tracking-[-0.03em]', t.fg)}>
        {value}
      </span>
    </div>
  );
}
