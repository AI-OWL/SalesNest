'use client';

import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle, Lightbulb, PencilSimple, TrendUp } from '@phosphor-icons/react';
import { useReducedMotion } from 'framer-motion';
import type { LabStats } from '@/lib/types/lab';
import { cn } from '@/lib/utils';

function useCountUp(target: number, run: boolean) {
  const reduce = useReducedMotion();
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!run) return;
    if (reduce) {
      setV(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const dur = 900;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / dur);
      const eased = 0.5 - 0.5 * Math.cos(Math.PI * p);
      setV(Math.round(target * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, run, reduce]);
  return reduce ? target : v;
}

type CardDef = {
  label: string;
  Icon: typeof CheckCircle;
  iconColor: string;
  iconBg: string;
  valueNode: (s: LabStats) => ReactNode;
  badge: (s: LabStats) => { text: string; tone: 'signal' | 'pivot' | 'muted'; href?: string };
  tooltip?: string;
};

function toneClass(tone: 'signal' | 'pivot' | 'muted') {
  if (tone === 'signal') return 'text-[var(--signal)] border-[var(--signal-border)] bg-[var(--signal-05)]';
  if (tone === 'pivot') return 'text-[var(--pivot)] border-[var(--pivot-border)] bg-[var(--pivot-05)]';
  return 'text-muted-foreground border-border bg-muted/40';
}

export function StatusStrip({ stats }: { stats: LabStats }) {
  const pub = useCountUp(stats.publishedCount, true);
  const draft = useCountUp(stats.draftCount, true);

  const cards: CardDef[] = [
    {
      label: 'Published modules',
      Icon: CheckCircle,
      iconColor: 'var(--lab-grn)',
      iconBg: 'var(--lab-grn-10)',
      valueNode: () => <span className="text-2xl font-bold tabular-nums text-[var(--lab-t0)]">{pub}</span>,
      badge: () =>
        pub === 0
          ? { text: 'Publish first module', tone: 'pivot' }
          : { text: `${pub} live to reps`, tone: 'signal' },
    },
    {
      label: 'In draft',
      Icon: PencilSimple,
      iconColor: 'var(--lab-piv)',
      iconBg: 'var(--lab-piv-10)',
      valueNode: () => <span className="text-2xl font-bold tabular-nums text-[var(--lab-t0)]">{draft}</span>,
      badge: () =>
        draft === 0
          ? { text: 'No drafts', tone: 'muted' }
          : { text: 'Review drafts →', tone: 'signal', href: '/lab?tab=drafts' },
    },
    {
      label: 'Avg module score',
      Icon: TrendUp,
      iconColor: 'var(--lab-sig)',
      iconBg: 'var(--lab-sig-10)',
      valueNode: (s) =>
        s.avgScore == null ? (
          <span className="text-2xl font-bold text-muted-foreground">—</span>
        ) : (
          <span className="text-2xl font-bold tabular-nums text-[var(--lab-t0)]">{s.avgScore}</span>
        ),
      badge: (s) =>
        s.avgScore == null
          ? { text: 'Populated after sessions', tone: 'muted' }
          : { text: 'Across published modules', tone: 'signal' },
    },
    {
      label: 'AI quality score',
      Icon: Lightbulb,
      iconColor: 'var(--lab-inf)',
      iconBg: 'var(--lab-inf-10)',
      valueNode: (s) =>
        s.aiQualityScore == null ? (
          <span className="text-2xl font-bold text-muted-foreground">—</span>
        ) : (
          <span className="text-2xl font-bold tabular-nums text-[var(--lab-t0)]">{s.aiQualityScore}</span>
        ),
      badge: (s) =>
        s.aiQualityScore == null
          ? { text: 'Publish to score', tone: 'muted' }
          : { text: 'Coverage + depth', tone: 'signal' },
      tooltip: 'AI content coverage and depth across all published modules',
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((c) => {
        const b = c.badge(stats);
        const BadgeInner = (
          <span
            className={cn('mt-2 inline-flex max-w-full rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide', toneClass(b.tone))}
          >
            {b.text}
          </span>
        );
        return (
          <div
            key={c.label}
            title={c.tooltip}
            className="rounded-[11px] border p-4 transition-[border-color] duration-150 sm:px-[18px]"
            style={{
              background: 'var(--bg-1)',
              borderColor: 'var(--lab-bdr-1)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = 'var(--lab-bdr-2)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = 'var(--lab-bdr-1)';
            }}
          >
            <div className="flex items-start gap-3">
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                style={{ background: c.iconBg, color: c.iconColor }}
              >
                <c.Icon className="h-5 w-5" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{c.label}</p>
                <div className="mt-1">{c.valueNode(stats)}</div>
                {b.href ? (
                  <Link href={b.href} className="inline-block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lab-sig)] rounded-full">
                    {BadgeInner}
                  </Link>
                ) : (
                  BadgeInner
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
