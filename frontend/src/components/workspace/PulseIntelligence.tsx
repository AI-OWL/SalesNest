'use client';

import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import IncidentBarChart from '@/components/ui/incident-bar-chart';
import { cn } from '@/lib/utils';

export type PulseIntelRow = {
  dot: 'g' | 'a' | 'r' | 'b';
  title: string;
  subtitle: string;
};

const DOT: Record<PulseIntelRow['dot'], string> = {
  g: 'var(--g)',
  a: 'var(--a)',
  r: 'var(--r)',
  b: 'var(--blue)',
};

const PRI: Record<PulseIntelRow['dot'], number> = { r: 0, a: 1, b: 2, g: 3 };

const pulseCardClass =
  'overflow-hidden rounded-[12px] border border-[color:var(--line)] bg-[color:var(--s2)] antialiased [font-family:var(--font-inter),system-ui,sans-serif] shadow-[0_1px_0_rgba(255,255,255,0.04)]';

/** Matches `RecentActivityFeed` / dashboard-activities list motion. */
const pulseItemVariants = {
  hidden: { opacity: 0, y: 10 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.3, ease: 'easeOut' as const } },
  exit: { opacity: 0, x: -20, transition: { duration: 0.2, ease: 'easeIn' as const } },
};

export function PulseIntelligence({
  rows,
  fillHeight,
  className,
}: {
  rows: PulseIntelRow[];
  /** Stretch to match a sibling column (e.g. Company DNA). */
  fillHeight?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const sorted = [...rows].sort((a, b) => PRI[a.dot] - PRI[b.dot]).slice(0, 4);

  return (
    <div
      className={cn(
        'flex min-h-0 w-full flex-col gap-3',
        fillHeight && 'h-full min-h-0',
        className,
      )}
    >
      {/* Card 1: operations / incident chart */}
      <section
        className={cn(
          pulseCardClass,
          'bg-[color:var(--s2)]',
          fillHeight && 'flex min-h-0 flex-1 flex-col overflow-hidden',
        )}
        aria-label="Incident report"
      >
        <header className="shrink-0 border-b border-[color:var(--line)] bg-[color:var(--s3)]/25 px-[18px] pb-2.5 pt-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">Operations</p>
          <h2 className="mt-1 text-[15px] font-semibold tracking-tight text-[color:var(--t1)]">Incident report</h2>
          <p className="mt-1 text-[11px] leading-snug text-[color:var(--t3)]">Sample mix · response health</p>
        </header>
        <div className={cn('min-h-0 flex-1 px-0', fillHeight && 'flex min-h-0 flex-col overflow-hidden')}>
          <IncidentBarChart
            fillVertical={!!fillHeight}
            className={fillHeight ? 'flex min-h-0 flex-1 flex-col px-0' : 'px-0 pb-2 pt-1'}
            showChrome={false}
          />
        </div>
      </section>

      {/* Card 2: pulse signals */}
      <section className={cn(pulseCardClass, fillHeight && 'flex min-h-0 flex-1 flex-col')} aria-label="Pulse intelligence">
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-[color:var(--line)] bg-[color:var(--s3)]/25 px-[18px] pb-3.5 pt-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--blue)]">
              Pulse intelligence
            </p>
            <h2 className="mt-1.5 text-lg font-semibold leading-tight tracking-[-0.02em] text-[color:var(--t1)]">
              What changed this week
            </h2>
            <p className="mt-1 max-w-[42ch] text-[11px] leading-snug text-[color:var(--t3)]">
              Highlights from your program — act on these first.
            </p>
          </div>
          <button
            type="button"
            onClick={() => router.push('/notifications')}
            className="shrink-0 cursor-pointer border-0 bg-transparent p-0 text-[11px] font-medium text-[color:var(--blue)] transition-colors hover:text-[color:var(--blue-h)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--blue)]"
          >
            View all →
          </button>
        </header>
        <div
          className={cn(
            'min-h-0 px-[18px]',
            fillHeight
              ? 'flex min-h-0 flex-1 flex-col justify-evenly overflow-hidden py-3'
              : 'overflow-hidden pb-4 pt-2',
          )}
        >
          {sorted.length === 0 ? (
            <p className="py-5 text-[12px] leading-relaxed text-[color:var(--t3)]">No pulse signals yet.</p>
          ) : (
            <motion.div
              layout
              className={cn(fillHeight && 'flex min-h-0 flex-1 flex-col justify-evenly')}
            >
              <AnimatePresence initial={false}>
                {sorted.map((row, i) => (
                  <motion.div
                    key={`${row.title}-${i}`}
                    variants={pulseItemVariants}
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                    layout
                    className={cn(
                      'flex gap-3 transition-colors duration-200 hover:bg-[color:var(--s3)]/50',
                      fillHeight ? 'shrink-0 py-3' : 'py-3.5',
                    )}
                  >
                    <span
                      className="mt-1.5 size-[7px] shrink-0 rounded-full ring-2 ring-[color:var(--line)] ring-offset-2 ring-offset-[color:var(--s2)]"
                      style={{ background: DOT[row.dot] }}
                      aria-hidden
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold leading-snug text-[color:var(--t1)]">{row.title}</p>
                      <p className="mt-1.5 text-[12px] leading-relaxed text-[color:var(--t3)]">{row.subtitle}</p>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </motion.div>
          )}
        </div>
      </section>
    </div>
  );
}
