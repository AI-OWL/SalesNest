'use client';

import Link from 'next/link';
import { ChevronRight, Play, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { RepAnalyticsEmptyState, scoreTextTone } from './RepAnalyticsCards';
import { REP_ANALYTICS_PRIMARY_BTN_CLASS } from './repAnalyticsUi';

export type BuyerStylePersona = { name: string; score: number; label: string; disc?: string };

const DISC_MATRIX = ['D', 'I', 'S', 'C'] as const;
type DiscLetter = (typeof DISC_MATRIX)[number];

const DISC_HINT: Record<DiscLetter, string> = {
  D: 'Dominant',
  I: 'Influential',
  S: 'Steady',
  C: 'Conscientious',
};

/** "I — Influential" / "D - Dominant" → letter + title without punctuation after the letter. */
export function parseBuyerStyleDisplay(persona: BuyerStylePersona): { letter: string; title: string } {
  const fromDisc = persona.disc?.trim().charAt(0).toUpperCase();
  const letter =
    fromDisc && 'DISC'.includes(fromDisc) ? fromDisc : persona.name.trim().charAt(0).toUpperCase() || '?';

  let raw = persona.name.trim().replace(/\s*[–—]\s*/g, ' ').replace(/\s+-\s+/g, ' ');
  raw = raw.replace(/^([DISC])\s*[-–—:.]+\s*/i, '');
  const split = raw.match(/^([DISC])\s+(.+)$/i);
  if (split) {
    return { letter: split[1].toUpperCase(), title: split[2].trim() };
  }
  if (letter !== '?' && new RegExp(`^${letter}\\b`, 'i').test(raw)) {
    const rest = raw.replace(new RegExp(`^${letter}\\s*`, 'i'), '').trim();
    if (rest) return { letter, title: rest };
  }
  const title = raw.replace(/^([DISC])\s*[-–—:.]+\s*/i, '').trim() || raw;
  return {
    letter,
    title: title || DISC_HINT[letter as DiscLetter] || raw,
  };
}

function scoreFill(score: number): string {
  if (score < 65) return 'bg-[color:var(--a)]';
  return 'bg-[color:var(--blue)]';
}

/** Recessed canvas so DISC tiles read as floating above the parent card. */
const DISC_MATRIX_SHELF_CLASS = cn(
  'relative overflow-hidden rounded-2xl border border-[color:var(--line2)] p-3 sm:p-4',
  'bg-[color:color-mix(in_oklab,var(--s3)_65%,var(--s2))]',
  'shadow-[inset_0_2px_8px_rgba(15,23,42,0.06)]',
  'dark:border-[color:var(--line)] dark:bg-[color:color-mix(in_oklab,var(--s2)_90%,var(--bg))]',
  'dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04),inset_0_-12px_24px_rgba(0,0,0,0.22)]',
);

const DISC_FLOAT_TILE_CLASS = cn(
  'border border-[color:color-mix(in_oklab,var(--line2)_90%,var(--s1))] bg-[color:var(--s1)]',
  'shadow-[0_8px_24px_-8px_rgba(15,23,42,0.16),0_2px_8px_-2px_rgba(15,23,42,0.08)]',
  'dark:border-[color:rgba(255,255,255,0.09)] dark:bg-[color:var(--s1)]',
  'dark:shadow-[0_14px_32px_-10px_rgba(0,0,0,0.55),0_0_0_1px_rgba(255,255,255,0.04)]',
  'transition-[box-shadow,transform] duration-200',
);

const DISC_FLOAT_TILE_EMPTY_CLASS = cn(
  DISC_FLOAT_TILE_CLASS,
  'bg-[color:color-mix(in_oklab,var(--s1)_88%,var(--s3))]',
  'shadow-[0_4px_16px_-8px_rgba(15,23,42,0.12)] dark:shadow-[0_10px_24px_-12px_rgba(0,0,0,0.45)]',
);

type MatrixCell = {
  letter: DiscLetter;
  title: string;
  score: number | null;
};

function buildDiscMatrix(personas: BuyerStylePersona[]): MatrixCell[] {
  const best = new Map<DiscLetter, { title: string; score: number }>();
  for (const persona of personas) {
    const { letter, title } = parseBuyerStyleDisplay(persona);
    if (!DISC_MATRIX.includes(letter as DiscLetter)) continue;
    const key = letter as DiscLetter;
    const prev = best.get(key);
    if (!prev || persona.score > prev.score) {
      best.set(key, { title, score: persona.score });
    }
  }
  return DISC_MATRIX.map((letter) => {
    const hit = best.get(letter);
    return hit
      ? { letter, title: hit.title, score: hit.score }
      : { letter, title: DISC_HINT[letter], score: null };
  });
}

function DiscMatrixCell({ cell }: { cell: MatrixCell }) {
  const score = cell.score;
  const filled = score != null;
  const pct = filled ? Math.min(100, Math.max(0, score)) : 0;

  return (
    <div
      className={cn(
        'flex min-h-[5.5rem] flex-col justify-between rounded-xl p-3.5 sm:p-4',
        filled ? DISC_FLOAT_TILE_CLASS : DISC_FLOAT_TILE_EMPTY_CLASS,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span
          className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[color:var(--s2)] text-sn-sm font-bold text-[color:var(--t1)] ring-1 ring-inset ring-[color:var(--line2)]"
          aria-hidden
        >
          {cell.letter}
        </span>
        <span
          className={cn(
            'text-lg font-semibold tabular-nums leading-none',
            filled ? scoreTextTone(score) : 'text-[color:var(--t3)]',
          )}
        >
          {filled ? score : '—'}
        </span>
      </div>
      <p
        className={cn(
          'mt-2 line-clamp-2 text-sn-sm leading-snug',
          filled ? 'font-medium text-[color:var(--t1)]' : 'text-[color:var(--t2)]',
        )}
      >
        {cell.title}
      </p>
      {filled ? (
        <div
          className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-[color:var(--s4)]"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${cell.title}, score ${score}`}
        >
          <div
            className={cn('h-full rounded-full transition-[width]', scoreFill(score))}
            style={{ width: `${pct}%` }}
          />
        </div>
      ) : (
        <p className="mt-2 text-sn-xs text-[color:var(--t3)]">No practice yet</p>
      )}
    </div>
  );
}

/** DISC matrix: D and I on the first row, S and C on the second (2 columns). */
export function BuyerStylesScoreList({
  personas,
  className,
}: {
  personas: BuyerStylePersona[];
  className?: string;
}) {
  const cells = buildDiscMatrix(personas);

  return (
    <div className={cn(DISC_MATRIX_SHELF_CLASS, className)} aria-label="DISC buyer styles">
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_90%_70%_at_50%_30%,color-mix(in_oklab,var(--blue)_7%,transparent),transparent)] opacity-80 dark:opacity-50"
        aria-hidden
      />
      <div className="relative grid grid-cols-2 gap-3 sm:gap-3.5">
        {cells.map((cell) => (
          <DiscMatrixCell key={cell.letter} cell={cell} />
        ))}
      </div>
    </div>
  );
}

export function RepBuyerStylesPanel({
  personas,
  className,
}: {
  personas: BuyerStylePersona[] | null | undefined;
  className?: string;
}) {
  const hasAny = (personas?.length ?? 0) > 0;

  return (
    <div className={cn('min-w-0 flex flex-col', className)}>
      <div className="flex items-start gap-3">
        <span
          className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--s2)] text-[color:var(--blue)] ring-1 ring-inset ring-[color:var(--line2)]"
          aria-hidden
        >
          <Users className="size-[18px]" strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sn-base font-semibold text-[color:var(--t1)]">Buyer styles</h3>
          <p className="mt-0.5 text-sn-xs leading-snug text-[color:var(--t2)]">
            Average score per DISC profile in this range.
          </p>
        </div>
      </div>

      {!hasAny ? (
        <div className="mt-4 space-y-4">
          <RepAnalyticsEmptyState
            message="No buyer style data yet"
            hint="Practice with different DISC profiles to compare scores."
          />
          <Link href="/training" className={cn(REP_ANALYTICS_PRIMARY_BTN_CLASS, 'w-fit')}>
            <Play className="size-3.5" aria-hidden />
            Start practice
          </Link>
        </div>
      ) : (
        <>
          <div className="mt-4">
            <BuyerStylesScoreList personas={personas ?? []} />
          </div>
          <Link
            href="/training"
            className="mt-4 inline-flex items-center gap-1 text-sn-xs font-semibold text-[color:var(--blue)] hover:text-[color:var(--blue-h)]"
          >
            Practice another buyer style
            <ChevronRight className="size-3.5" aria-hidden />
          </Link>
        </>
      )}
    </div>
  );
}