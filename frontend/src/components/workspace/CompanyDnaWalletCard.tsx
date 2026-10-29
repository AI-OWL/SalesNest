'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  DollarSign,
  MessageCircleWarning,
  Package,
  Target,
  Users,
  type LucideIcon,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { DnaMetricCard, type DnaMetricIconTone } from '@/components/company-dna/DnaMetricCard';
import { DnaStatusBadge } from '@/components/workspace/CompanyDnaDetailSheet';
import {
  DNA_PILLAR_WEIGHT_PCT,
  DNA_READY_OVERALL_PCT,
  type CompanyDnaReadinessStatus,
  type WorkspaceDnaPillarKey,
} from '@/lib/companyDna/dnaGuidance';
import { titleCaseCompanyName } from '@/lib/orgNewHireCourseTitle';
import { cn } from '@/lib/utils';
import type { HealthScores } from '@/types/companyDna';

/** Area is “done” when it reaches the strong threshold used across DNA UI. */
const AREA_DONE_PCT = 80;

/** Matches the carousel mechanics in WorkspaceCoachingAlertsPanel.tsx — see
 * .claude/skills/senior-ux-designer/SKILL.md "Horizontal scroll-card carousels". */
const CARD_WIDTH = 280;
const CARD_GAP = 12;

const PILLARS: {
  key: WorkspaceDnaPillarKey;
  title: string;
  action: string;
  doneHint: string;
  icon: LucideIcon;
  tone: DnaMetricIconTone;
}[] = [
  {
    key: 'product',
    title: 'Product',
    action: 'Describe what you sell',
    doneHint: 'What you sell is documented',
    icon: Package,
    tone: 'sky',
  },
  {
    key: 'icp',
    title: 'Buyers',
    action: 'Describe who you sell to',
    doneHint: 'Ideal buyers are documented',
    icon: Users,
    tone: 'violet',
  },
  {
    key: 'objections',
    title: 'Objections',
    action: 'Add common objections',
    doneHint: 'Common objections are covered',
    icon: MessageCircleWarning,
    tone: 'amber',
  },
  {
    key: 'competitors',
    title: 'Competitors',
    action: 'Add your competitors',
    doneHint: 'Competitive landscape is captured',
    icon: Target,
    // DnaMetricCard has no "rose" tone — orange is the closest unused warm tone
    // among the five pillars (objections already owns amber).
    tone: 'orange',
  },
  {
    key: 'pricing',
    title: 'Pricing',
    action: 'Add your pricing',
    doneHint: 'Pricing context is in place',
    icon: DollarSign,
    tone: 'emerald',
  },
];

function areaScore(hs: HealthScores, key: WorkspaceDnaPillarKey): number {
  return Math.min(100, Math.max(0, Math.round(Number(hs[key]) || 0)));
}

export type CompanyDnaWalletCardProps = {
  companyName: string;
  healthScores: HealthScores;
  /** From {@link resolveCompanyDnaWorkspaceDisplayStatus} — keeps badge and % aligned across banner and cards. */
  readiness: CompanyDnaReadinessStatus;
  /**
   * Opens the detailed report side panel.
   * Pass a pillar key to focus that area’s breakdown (incomplete rows).
   */
  onOpenDetails: (pillar?: WorkspaceDnaPillarKey) => void;
  className?: string;
};

/** Ring color follows the same band as {@link DnaStatusBadge} so the two never disagree. */
const RING_TONE: Record<CompanyDnaReadinessStatus['badgeTone'], string> = {
  ready: 'var(--g)',
  building: 'var(--blue)',
  needs_context: 'var(--a)',
};

/** Prominent overall-strength ring — see senior-ux-designer skill: don't bury the headline
 * number behind text alone when a glanceable visual is cheap and honest (real point-in-time %). */
function ProfileStrengthRing({ overall, tone }: { overall: number; tone: CompanyDnaReadinessStatus['badgeTone'] }) {
  const size = 56;
  const stroke = 5;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const color = RING_TONE[tone];
  return (
    <div className="relative flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg className="-rotate-90" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line2)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - overall / 100)}
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>
      <span
        className="absolute text-[13px] font-bold tabular-nums tracking-tight"
        style={{ color }}
      >
        {overall}%
      </span>
    </div>
  );
}

export function CompanyDnaWalletCard({
  companyName,
  healthScores: hs,
  readiness,
  onOpenDetails,
  className,
}: CompanyDnaWalletCardProps) {
  const overall = readiness.overallPct;
  const toGoal = Math.max(0, DNA_READY_OVERALL_PCT - overall);

  // Least-complete first — the areas that still need attention should be the
  // ones visible without scrolling, not pushed behind the ones already done.
  const pillars = PILLARS.map((p) => {
    const score = areaScore(hs, p.key);
    return {
      ...p,
      score,
      done: score >= AREA_DONE_PCT,
      gain: (100 - score) * DNA_PILLAR_WEIGHT_PCT[p.key],
    };
  }).sort((a, b) => a.score - b.score);

  const nextStep = pillars.filter((p) => p.gain > 0).sort((a, b) => b.gain - a.gain)[0];
  const areasDone = pillars.filter((p) => p.done).length;
  const allAreasDone = areasDone === pillars.length;

  const description = readiness.isProfileReady
    ? 'Profile complete. Training will sound like your business.'
    : nextStep
      ? `Profile is ${overall}% ready. Next: ${nextStep.action.toLowerCase()}.`
      : toGoal > 0
        ? `Profile is ${overall}% complete — ${toGoal} more points to reach ${DNA_READY_OVERALL_PCT}.`
        : 'Add more company context so training sounds like you.';

  const ctaLabel = readiness.isProfileReady
    ? 'View detailed report'
    : allAreasDone
      ? 'Finish company profile'
      : 'Continue setup';

  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduceMotion(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollState();
  }, [pillars.length, updateScrollState]);

  const scrollByCards = useCallback(
    (direction: 1 | -1) => {
      scrollerRef.current?.scrollBy({
        left: direction * (CARD_WIDTH + CARD_GAP) * 2,
        behavior: reduceMotion ? 'auto' : 'smooth',
      });
    },
    [reduceMotion],
  );

  return (
    <Card
      className={cn(
        'flex h-full w-full flex-col gap-0 py-0 ring-1 ring-border/80',
        'bg-card text-card-foreground shadow-sm',
        className,
      )}
    >
      <CardHeader className="gap-2.5 space-y-0 p-5 pb-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <CardTitle className="truncate text-base font-semibold tracking-tight">
              {titleCaseCompanyName(companyName?.trim() || '') || 'Company Information'}
            </CardTitle>
            <div className="mt-1.5">
              <DnaStatusBadge readiness={readiness} />
            </div>
          </div>
          <ProfileStrengthRing overall={overall} tone={readiness.badgeTone} />
        </div>
        <CardDescription className="text-sm leading-relaxed">{description}</CardDescription>
        <div className="mt-1 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-foreground">Company Information</span>
            <span className="tabular-nums text-muted-foreground">
              <span className="font-medium text-foreground">{areasDone}</span> of {pillars.length}
            </span>
          </div>
          <Progress
            value={pillars.length ? Math.round((areasDone / pillars.length) * 100) : 0}
            className="h-1.5"
            aria-label={`${areasDone} of ${pillars.length} areas complete`}
          />
        </div>
      </CardHeader>

      <CardContent className="min-h-0 flex-1 px-0 pb-0">
        <div className="relative">
          <div
            ref={scrollerRef}
            onScroll={updateScrollState}
            className="flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth px-5 pb-1 pt-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <AnimatePresence mode="popLayout" initial={false}>
              {pillars.map((pillar, idx) => (
                <motion.div
                  key={pillar.key}
                  layout
                  initial={reduceMotion ? false : { opacity: 0, y: 14, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    type: 'spring',
                    stiffness: 420,
                    damping: 28,
                    mass: 0.85,
                    delay: reduceMotion ? 0 : idx * 0.05,
                  }}
                  className="w-[280px] shrink-0 snap-start"
                >
                  <DnaMetricCard
                    title={pillar.title}
                    value={`${pillar.score}%`}
                    subtitle={pillar.done ? pillar.doneHint : pillar.action}
                    icon={pillar.icon}
                    iconTone={pillar.tone}
                    progress={pillar.score}
                    onClick={() => onOpenDetails(pillar.key)}
                    className="h-full"
                  />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>

          {canScrollLeft ? (
            <button
              type="button"
              onClick={() => scrollByCards(-1)}
              aria-label="Scroll to previous areas"
              className="absolute left-1 top-1/2 hidden size-8 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-[0_2px_10px_rgba(0,0,0,0.14)] transition-colors hover:bg-muted sm:flex"
            >
              <ChevronLeft className="size-4" aria-hidden />
            </button>
          ) : null}
          {canScrollRight ? (
            <button
              type="button"
              onClick={() => scrollByCards(1)}
              aria-label="Scroll to more areas"
              className="absolute right-1 top-1/2 hidden size-8 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-[0_2px_10px_rgba(0,0,0,0.14)] transition-colors hover:bg-muted sm:flex"
            >
              <ChevronRight className="size-4" aria-hidden />
            </button>
          ) : null}
        </div>
      </CardContent>

      <CardFooter className="border-t-0 bg-transparent p-5 pt-3.5">
        <Button
          className="w-full gap-2"
          onClick={() => {
            if (readiness.isProfileReady || allAreasDone) {
              onOpenDetails();
              return;
            }
            if (nextStep) {
              onOpenDetails(nextStep.key);
              return;
            }
            onOpenDetails();
          }}
        >
          {ctaLabel}
          <ArrowRight aria-hidden="true" />
        </Button>
      </CardFooter>
    </Card>
  );
}
