'use client';

import Link from 'next/link';
import { Brain, ChevronRight, Play, Shield, Users, Zap } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { TRAINING_DISC_CHIP_CLASS, type TrainingDiscKey } from '@/features/training/trainingHubUi';
import { RepAnalyticsEmptyState, scoreTextTone } from './RepAnalyticsCards';
import { REP_ANALYTICS_PRIMARY_BTN_CLASS } from './repAnalyticsUi';

export type BuyerStylePersona = {
  name: string;
  score: number;
  label: string;
  disc?: string;
  session_count?: number;
};

const DISC_MATRIX = ['D', 'I', 'S', 'C'] as const;
type DiscLetter = (typeof DISC_MATRIX)[number];

const DISC_HINT: Record<DiscLetter, string> = {
  D: 'Dominant',
  I: 'Influential',
  S: 'Steady',
  C: 'Conscientious',
};

const DISC_META: Record<
  DiscLetter,
  { trait: string; emptyHint: string; Icon: LucideIcon }
> = {
  D: {
    trait: 'Direct, fast-paced, outcome-focused',
    emptyHint: 'Try a decisive D-style prospect.',
    Icon: Zap,
  },
  I: {
    trait: 'Social, optimistic, story-driven',
    emptyHint: 'Practice an enthusiastic I-style buyer.',
    Icon: Users,
  },
  S: {
    trait: 'Calm, loyal, prefers steady proof',
    emptyHint: 'Run a patient S-style discovery call.',
    Icon: Shield,
  },
  C: {
    trait: 'Precise, risk-aware, data-led',
    emptyHint: 'Work through a detail-focused C-style eval.',
    Icon: Brain,
  },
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

const DISC_TILE_CLASS =
  'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)]';

const DISC_TILE_EMPTY_CLASS = cn(
  DISC_TILE_CLASS,
  'border-dashed bg-[color:color-mix(in_oklab,var(--s2)_55%,var(--s1))]',
);

type MatrixCell = {
  letter: DiscLetter;
  styleName: string;
  score: number | null;
  scoreLabel: string | null;
  sessionCount: number;
};

function discLetterFromPersona(persona: BuyerStylePersona): DiscLetter | null {
  const fromDisc = persona.disc?.trim().toUpperCase().charAt(0);
  if (fromDisc && DISC_MATRIX.includes(fromDisc as DiscLetter)) {
    return fromDisc as DiscLetter;
  }
  const { letter } = parseBuyerStyleDisplay(persona);
  return DISC_MATRIX.includes(letter as DiscLetter) ? (letter as DiscLetter) : null;
}

function buildDiscMatrix(personas: BuyerStylePersona[]): MatrixCell[] {
  const byLetter = new Map<
    DiscLetter,
    { score: number; scoreLabel: string; sessionCount: number }
  >();
  for (const persona of personas) {
    const key = discLetterFromPersona(persona);
    if (!key) continue;
    const prev = byLetter.get(key);
    const next = {
      score: persona.score,
      scoreLabel: persona.label?.trim() || '',
      sessionCount: persona.session_count ?? 0,
    };
    if (!prev || persona.score > prev.score) {
      byLetter.set(key, next);
    }
  }
  return DISC_MATRIX.map((letter) => {
    const hit = byLetter.get(letter);
    return hit
      ? {
          letter,
          styleName: DISC_HINT[letter],
          score: hit.score,
          scoreLabel: hit.scoreLabel || null,
          sessionCount: hit.sessionCount,
        }
      : {
          letter,
          styleName: DISC_HINT[letter],
          score: null,
          scoreLabel: null,
          sessionCount: 0,
        };
  });
}

function scoreLabelTone(label: string): string {
  const norm = label.trim().toLowerCase();
  if (norm === 'strong') return 'text-[color:var(--g)]';
  if (norm === 'good') return 'text-[color:var(--blue)]';
  if (norm === 'average') return 'text-[color:var(--a)]';
  return 'text-[color:var(--r)]';
}

function DiscMatrixCell({ cell }: { cell: MatrixCell }) {
  const score = cell.score;
  const filled = score != null;
  const pct = filled ? Math.min(100, Math.max(0, score)) : 0;
  const meta = DISC_META[cell.letter];
  const DiscIcon = meta.Icon;
  const discKey = cell.letter as TrainingDiscKey;

  return (
    <div
      className={cn(
        'flex min-h-[9.5rem] flex-col rounded-xl p-3.5 sm:p-4',
        filled ? DISC_TILE_CLASS : DISC_TILE_EMPTY_CLASS,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sn-xs font-bold',
              TRAINING_DISC_CHIP_CLASS[discKey],
            )}
          >
            <DiscIcon className="size-3.5 shrink-0 opacity-90" strokeWidth={2.25} aria-hidden />
            {cell.letter}
          </span>
          <span className="truncate text-sn-sm font-semibold text-[color:var(--t1)]">
            {cell.styleName}
          </span>
        </div>
        {filled && cell.scoreLabel ? (
          <span
            className={cn(
              'shrink-0 rounded-md bg-[color:var(--s2)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
              scoreLabelTone(cell.scoreLabel),
            )}
          >
            {cell.scoreLabel}
          </span>
        ) : null}
      </div>

      <p className="mt-2 line-clamp-2 text-sn-xs leading-snug text-[color:var(--t2)]">{meta.trait}</p>

      <div className="mt-3 flex items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-1">
          <span
            className={cn(
              'text-2xl font-semibold tabular-nums leading-none',
              filled ? scoreTextTone(score) : 'text-[color:var(--t3)]',
            )}
          >
            {filled ? Math.round(score) : '—'}
          </span>
          {filled ? (
            <span className="text-sn-xs font-medium text-[color:var(--t3)]">avg score</span>
          ) : null}
        </div>
        {filled ? (
          <span className="text-sn-xs tabular-nums text-[color:var(--t2)]">
            {cell.sessionCount} call{cell.sessionCount === 1 ? '' : 's'}
          </span>
        ) : null}
      </div>

      {filled ? (
        <div
          className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[color:var(--s4)]"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${cell.styleName}, average score ${score}`}
        >
          <div
            className={cn('h-full rounded-full transition-[width]', scoreFill(score))}
            style={{ width: `${pct}%` }}
          />
        </div>
      ) : (
        <p className="mt-auto pt-3 text-sn-xs leading-snug text-[color:var(--t3)]">{meta.emptyHint}</p>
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
    <div className={cn('grid grid-cols-2 gap-3 sm:gap-3.5', className)} aria-label="DISC buyer styles">
      {cells.map((cell) => (
        <DiscMatrixCell key={cell.letter} cell={cell} />
      ))}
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