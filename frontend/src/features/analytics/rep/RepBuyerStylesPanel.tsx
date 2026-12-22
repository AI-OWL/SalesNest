'use client';

import { useState } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { Play, Users } from 'lucide-react';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn, stripHyphensAndDashes } from '@/lib/utils';
import { trainingDiscKey, type TrainingDiscKey } from '@/features/training/trainingHubUi';
import { RepAnalyticsCardHeader, RepAnalyticsEmptyState, scoreTextTone } from './RepAnalyticsCards';
import {
  REP_ANALYTICS_CARD_PAD,
  REP_ANALYTICS_CARD_SURFACE,
  REP_ANALYTICS_PRIMARY_BTN_CLASS,
} from './repAnalyticsUi';

export type BuyerStylePersona = {
  name: string;
  score: number;
  label: string;
  disc?: string;
  session_count?: number;
};

type StyleMeta = {
  letter: TrainingDiscKey;
  name: string;
  trait: string;
  tip: string;
  /** Same hue family as the DISC chips in the Training Hub. */
  color: string;
  /** Wheel quadrant: x and y direction from the centre. */
  dir: readonly [1 | -1, 1 | -1];
};

const STYLES: readonly StyleMeta[] = [
  {
    letter: 'D',
    name: 'Dominant',
    trait: 'Direct, fast paced, outcome focused',
    tip: 'Lead with the result. Keep it short and offer a clear choice.',
    color: 'var(--r)',
    dir: [-1, -1],
  },
  {
    letter: 'I',
    name: 'Influential',
    trait: 'Social, optimistic, story driven',
    tip: 'Share a customer story first, then agree on one next step.',
    color: 'var(--a)',
    dir: [1, -1],
  },
  {
    letter: 'S',
    name: 'Steady',
    trait: 'Calm, loyal, prefers steady proof',
    tip: 'Slow down. Show how the change is supported at each step.',
    color: 'var(--blue)',
    dir: [1, 1],
  },
  {
    letter: 'C',
    name: 'Conscientious',
    trait: 'Precise, risk aware, data led',
    tip: 'Bring numbers and specifics. Say so when you need to check.',
    color: 'var(--pu)',
    dir: [-1, 1],
  },
];

type StyleResult = { score: number; label: string; calls: number };

function discKeyOf(persona: BuyerStylePersona): TrainingDiscKey | null {
  const name = stripHyphensAndDashes(persona.name);
  return trainingDiscKey(persona.disc) ?? trainingDiscKey(name.split(/[\s:.]/)[0]) ?? trainingDiscKey(name);
}

function resultsByStyle(personas: BuyerStylePersona[]): Partial<Record<TrainingDiscKey, StyleResult>> {
  const results: Partial<Record<TrainingDiscKey, StyleResult>> = {};
  for (const persona of personas) {
    const key = discKeyOf(persona);
    if (!key) continue;
    const prev = results[key];
    if (prev && prev.score >= persona.score) continue;
    results[key] = {
      score: Math.min(100, Math.max(0, Math.round(persona.score))),
      label: stripHyphensAndDashes(persona.label ?? ''),
      calls: persona.session_count ?? 0,
    };
  }
  return results;
}

const CENTER = 120;
const RADIUS = 112;
const GAP = 3;

/** Quarter circle in the given quadrant, inset slightly so the four never touch. */
function quarterPath([sx, sy]: StyleMeta['dir'], r: number): string {
  const x = CENTER + sx * GAP;
  const y = CENTER + sy * GAP;
  return `M${x} ${y}L${x + sx * r} ${y}A${r} ${r} 0 0 ${sx * sy > 0 ? 1 : 0} ${x} ${y + sy * r}Z`;
}

/** DISC wheel plus a detail panel. Each quarter fills outward to its average score. */
export function BuyerStylesWheel({
  personas,
  className,
}: {
  personas: BuyerStylePersona[];
  className?: string;
}) {
  const reduceMotion = useReducedMotion() ?? false;
  const [picked, setPicked] = useState<TrainingDiscKey | null>(null);
  const results = resultsByStyle(personas);

  const practiced = STYLES.filter((style) => results[style.letter]);
  const weakest = [...practiced].sort((a, b) => results[a.letter]!.score - results[b.letter]!.score)[0];
  const active = STYLES.find((style) => style.letter === picked) ?? weakest ?? STYLES[0]!;
  const result = results[active.letter];
  const isWeakest = practiced.length > 1 && active.letter === weakest?.letter;

  return (
    <div className={cn('flex flex-col items-center gap-6 sm:flex-row sm:gap-8', className)}>
      {/* The buttons beside the wheel carry the same data for keyboard and screen readers. */}
      <svg viewBox="0 0 240 240" className="w-full max-w-[240px] shrink-0" aria-hidden>
        {STYLES.map((style) => {
          const hit = results[style.letter];
          const selected = style.letter === active.letter;
          const labelX = CENTER + style.dir[0] * 40;
          const labelY = CENTER + style.dir[1] * 40;
          return (
            <g key={style.letter} onClick={() => setPicked(style.letter)} className="group cursor-pointer">
              <path
                d={quarterPath(style.dir, RADIUS)}
                className="fill-[color:color-mix(in_oklab,var(--t1)_6%,transparent)] transition-colors group-hover:fill-[color:color-mix(in_oklab,var(--t1)_11%,transparent)]"
              />
              {hit ? (
                <motion.path
                  d={quarterPath(style.dir, (RADIUS * hit.score) / 100)}
                  fill={`color-mix(in oklab, ${style.color} ${selected ? 50 : 32}%, var(--s1))`}
                  style={{ transformBox: 'view-box', transformOrigin: '50% 50%' }}
                  initial={reduceMotion ? false : { scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ duration: reduceMotion ? 0 : 0.42, ease: [0.22, 1, 0.36, 1] }}
                />
              ) : null}
              {selected ? (
                <path d={quarterPath(style.dir, RADIUS)} fill="none" stroke={style.color} strokeWidth="2" strokeLinejoin="round" />
              ) : null}
              <text x={labelX} y={labelY - 6} textAnchor="middle" fontSize="12" fontWeight={600} fill="var(--t2)">
                {style.letter}
              </text>
              <text
                x={labelX}
                y={labelY + 14}
                textAnchor="middle"
                fontSize={hit ? 20 : 12}
                fontWeight={600}
                fill={hit ? 'var(--t1)' : 'var(--t2)'}
              >
                {hit ? hit.score : 'New'}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="w-full min-w-0 flex-1">
        <div role="group" aria-label="Choose a buyer style" className="grid grid-cols-2 gap-1.5 lg:grid-cols-4">
          {STYLES.map((style) => {
            const selected = style.letter === active.letter;
            const hit = results[style.letter];
            return (
              <button
                key={style.letter}
                type="button"
                aria-pressed={selected}
                aria-label={`${style.name}, ${hit ? `average score ${hit.score}` : 'not practiced yet'}`}
                onClick={() => setPicked(style.letter)}
                className={cn(
                  'flex min-h-9 min-w-0 items-center gap-2 rounded-lg px-2.5 text-left text-sn-xs transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/50',
                  selected
                    ? 'bg-[color:color-mix(in_oklab,var(--t1)_8%,transparent)] font-semibold text-[color:var(--t1)]'
                    : 'font-medium text-[color:var(--t2)] hover:bg-[color:color-mix(in_oklab,var(--t1)_4%,transparent)]',
                )}
              >
                <span className="size-2 shrink-0 rounded-full" style={{ background: style.color }} aria-hidden />
                <span className="truncate">{style.name}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-5 px-2.5" aria-live="polite">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h3 className="text-sn-base font-semibold text-[color:var(--t1)]">{active.name} buyers</h3>
              <p className="mt-0.5 text-sn-sm text-[color:var(--t2)]">{active.trait}</p>
            </div>
            {result ? (
              <div className="shrink-0 text-right">
                <p className={cn('text-3xl font-semibold leading-none tabular-nums', scoreTextTone(result.score))}>
                  {result.score}
                </p>
                <p className="mt-1 text-sn-xs text-[color:var(--t3)]">average score</p>
              </div>
            ) : null}
          </div>

          <p className="mt-3 text-sn-xs text-[color:var(--t2)]">
            {result
              ? [
                  `${result.calls} scored call${result.calls === 1 ? '' : 's'}`,
                  result.label,
                  isWeakest ? 'Your lowest style, so start here' : '',
                ]
                  .filter(Boolean)
                  .join(' · ')
              : 'Not practiced in this range yet'}
          </p>

          <div className="mt-4 flex flex-col gap-3 border-t border-[color:var(--line2)] pt-4 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
            <p className="min-w-0 flex-1 text-sn-sm leading-relaxed text-[color:var(--t2)]">
              <span className="font-semibold text-[color:var(--t1)]">Try this: </span>
              {active.tip}
            </p>
            <Link
              href="/training"
              className={cn(REP_ANALYTICS_PRIMARY_BTN_CLASS, 'w-full shrink-0 sm:w-auto')}
            >
              <Play className="size-3.5" aria-hidden />
              Practice
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export function RepBuyerStylesPanel({
  personas,
  loading = false,
  className,
}: {
  personas: BuyerStylePersona[] | null | undefined;
  loading?: boolean;
  className?: string;
}) {
  const hasAny = (personas?.length ?? 0) > 0;

  return (
    <div className={cn(REP_ANALYTICS_CARD_SURFACE, REP_ANALYTICS_CARD_PAD, 'min-w-0', className)}>
      <RepAnalyticsCardHeader
        icon={Users}
        iconShell={WORKSPACE_KPI_ICON_SHELL.blue}
        title="Buyer styles"
        subtitle="How you score with each type of buyer"
      />

      {loading ? (
        <div
          className="flex flex-col items-center gap-6 sm:flex-row sm:gap-8"
          aria-busy="true"
          aria-label="Loading buyer styles"
        >
          <div className="size-[224px] shrink-0 overflow-hidden rounded-full">
            <div className="sn-sk size-full" />
          </div>
          <div className="w-full flex-1 space-y-4">
            <div className="sn-sk h-9 w-full rounded-lg" />
            <div className="sn-sk h-12 w-2/3 rounded-lg" />
            <div className="sn-sk h-12 w-full rounded-lg" />
          </div>
        </div>
      ) : hasAny ? (
        <BuyerStylesWheel personas={personas ?? []} />
      ) : (
        <div className="space-y-3">
          <RepAnalyticsEmptyState
            message="No buyer style data yet"
            hint="Practice with different buyer types to compare scores."
          />
          <Link href="/training" className={cn(REP_ANALYTICS_PRIMARY_BTN_CLASS, 'w-fit')}>
            <Play className="size-3.5" aria-hidden />
            Start practice
          </Link>
        </div>
      )}
    </div>
  );
}
