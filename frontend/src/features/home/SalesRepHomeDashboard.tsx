'use client';

import {
  useEffect,
  useId,
  useMemo,
  useState,
  type CSSProperties,
} from 'react';
import {
  Bell,
  X,
  ArrowRight,
  Zap,
  Flame,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  Check,
  CheckCircle2,
  Lock,
  Clock,
  Sparkles,
  CalendarDays,
  Target,
  TrendingUp,
  Play,
  Loader2,
  GraduationCap,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  postRepHomeCoachingBrief,
  type RepHomeCoachingBriefResponse,
} from '@/features/hatch-learning/api';
import { useAuthStore } from '@/store/authStore';
import { useGamificationStore } from '@/store/gamificationStore';
import { getUserActivity } from '@/features/gamification/api';
import { WORKSPACE_CARD_CLASS } from '@/components/hatch/hatchUiTokens';
import { displayNameFromAuth } from '@/lib/utils/display';
import { api } from '@/lib/api/authFetch';
import { getTrainingDashboard } from '@/features/training/api';
import { trainingDashboardQueryKey } from '@/features/training/dashboardQuery';
import { getProgress, type ModuleSummary } from '@/features/hatch-learning/api';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { startPlaygroundSession } from '@/features/playground/api';
import { useVoiceSessionStore } from '@/store/voiceSessionStore';

const REP_PANEL_CLASS = cn(
  WORKSPACE_CARD_CLASS,
  'shadow-[0_18px_42px_-28px_rgba(0,0,0,0.5)] dark:shadow-[0_18px_42px_-28px_rgba(0,0,0,0.72)]',
);

/** Rep home AI coach nudge — grey slab only (no `--line2` hairline or inset white rim). */
const REP_NUDGE_CARD_CLASS = cn(
  'rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] text-[color:var(--t1)]',
  'shadow-[0_14px_40px_-28px_rgba(0,0,0,0.45)] dark:shadow-[0_14px_40px_-28px_rgba(0,0,0,0.6)]',
);

function repHomeSkillFocusCopy(weakModule: string | undefined | null): { label: string; title: string } {
  const raw = (weakModule ?? '').trim();
  if (!raw) {
    return { label: 'Getting started', title: 'Complete a module first' };
  }
  if (/^getting\s*started$/i.test(raw)) {
    return { label: 'Getting started', title: 'Build momentum on your first modules' };
  }
  return { label: 'Skill focus', title: raw };
}

type ExtendedStatus = 'completed' | 'active' | 'next' | 'locked';

type ArtId =
  | 'company'
  | 'impact'
  | 'icp'
  | 'pitch'
  | 'discovery'
  | 'solution'
  | 'closing'
  | 'rapport'
  | 'followup'
  | 'arena';

type ModuleMeta = {
  name: string;
  role: string;
  desc: string;
  estimatedMin: number;
  artId: ArtId;
};

type DiscType = 'driver' | 'influencer' | 'steady' | 'conscientious';
type DifficultyLevel = 'beginner' | 'intermediate' | 'advanced';

const DISC_META: Record<DiscType, {
  label: string;
  color: string;
  borderColor: string;
  bgColor: string;
  tagline: string;
  traits: string;
}> = {
  driver: {
    label: 'Driver',
    color: 'text-red-400',
    borderColor: 'border-red-400/30',
    bgColor: 'bg-red-400/10',
    tagline: 'Direct · Impatient · Results-first',
    traits: 'Challenges you hard, wants ROI fast, hates fluff',
  },
  influencer: {
    label: 'Influencer',
    color: 'text-amber-400',
    borderColor: 'border-amber-400/30',
    bgColor: 'bg-amber-400/10',
    tagline: 'Enthusiastic · Social · Big-picture',
    traits: 'Loves ideas, goes off-script, needs to feel excited',
  },
  steady: {
    label: 'Steady',
    color: 'text-emerald-400',
    borderColor: 'border-emerald-400/30',
    bgColor: 'bg-emerald-400/10',
    tagline: 'Patient · Loyal · Risk-averse',
    traits: 'Needs trust built, dislikes pressure, slow to commit',
  },
  conscientious: {
    label: 'Conscientious',
    color: 'text-blue-400',
    borderColor: 'border-blue-400/30',
    bgColor: 'bg-blue-400/10',
    tagline: 'Analytical · Detail-driven · Skeptical',
    traits: 'Wants data, asks deep questions, spots every gap',
  },
};

const DIFFICULTY_META: Record<DifficultyLevel, {
  label: string;
  color: string;
  bgColor: string;
  dotColor: string;
}> = {
  beginner: {
    label: 'Beginner',
    color: 'text-emerald-400',
    bgColor: 'bg-emerald-400/12',
    dotColor: 'bg-emerald-400',
  },
  intermediate: {
    label: 'Intermediate',
    color: 'text-amber-400',
    bgColor: 'bg-amber-400/12',
    dotColor: 'bg-amber-400',
  },
  advanced: {
    label: 'Advanced',
    color: 'text-red-400',
    bgColor: 'bg-red-400/12',
    dotColor: 'bg-red-400',
  },
};

/* ─── AI COACH NUDGE CARD ───────────────────────────────────────────
 * Shows AI-decided scenario preview after plan loads.
 * Skeleton while loading. Static prompt before first fetch.
 */

function AiCoachNudgeCard({
  isLoading,
  hasActivity,
  plan,
  onOpenPlan,
}: {
  isLoading: boolean;
  hasActivity: boolean;
  plan: RepHomeCoachingBriefResponse | null | undefined;
  onOpenPlan: () => void;
}) {
  if (isLoading) {
    return (
      <div className={cn(REP_NUDGE_CARD_CLASS, 'flex min-h-[280px] flex-col p-6')}>
        <div className="mb-4 flex items-center gap-2">
          <Skeleton className="h-7 w-7 rounded-lg bg-[color:var(--t2)]/12" />
          <Skeleton className="h-4 w-24 rounded bg-[color:var(--t2)]/12" />
        </div>
        <div className="flex flex-1 flex-col gap-3">
          <Skeleton className="h-[4.5rem] w-full rounded-xl bg-[color:var(--t2)]/10" />
          <Skeleton className="h-9 w-full rounded-lg bg-[color:var(--t2)]/10" />
          <Skeleton className="min-h-[4rem] flex-1 w-full rounded-lg bg-[color:var(--t2)]/10" />
        </div>
        <Skeleton className="mt-4 h-4 w-2/3 rounded bg-[color:var(--t2)]/10" />
      </div>
    );
  }

  // If plan is loaded — show the actual AI-decided scenario
  if (plan) {
    const validDiscTypes: DiscType[] = ['driver', 'influencer', 'steady', 'conscientious'];
    const validDiffLevels: DifficultyLevel[] = ['beginner', 'intermediate', 'advanced'];
    const discKey: DiscType = validDiscTypes.includes(plan.disc_type as DiscType)
      ? (plan.disc_type as DiscType)
      : 'conscientious';
    const diffKey: DifficultyLevel = validDiffLevels.includes(plan.difficulty as DifficultyLevel)
      ? (plan.difficulty as DifficultyLevel)
      : 'beginner';
    const disc = DISC_META[discKey];
    const diff = DIFFICULTY_META[diffKey];
    const skillFocus = repHomeSkillFocusCopy(plan.weak_module);

  return (
      <button
        type="button"
        onClick={onOpenPlan}
        className={cn(
          REP_NUDGE_CARD_CLASS,
          'flex min-h-[300px] w-full flex-col p-6 text-left transition-colors hover:bg-[color:var(--s3)]/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]',
        )}
        aria-label="Open your AI coaching plan"
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-lg"
              style={{ background: 'color-mix(in oklab, var(--blue) 20%, transparent)' }}
            >
              <Sparkles className="h-4 w-4 text-[color:var(--blue)]" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
                Your AI coach
              </p>
              <p className="text-[10.5px] text-[color:var(--t2)]">Suggested practice for you</p>
            </div>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-[color:var(--t2)]" aria-hidden />
        </div>

        {/* Suggested scenario first — full analysis lives in the modal */}
        <div className="mb-3 rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)]/55 px-4 py-3.5">
          <div className="mb-1.5 flex items-center gap-1.5">
            <Target className="h-3.5 w-3.5 shrink-0 text-[color:var(--blue)]" aria-hidden />
            <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-[color:var(--blue)]">
              Suggested scenario
            </p>
          </div>
          <p className="text-[16px] font-bold leading-snug tracking-[-0.02em] text-[color:var(--t1)]">
            {plan.scenario_title}
          </p>
          {plan.buyer_snapshot?.trim() ? (
            <p className="mt-2 line-clamp-2 text-[12.5px] leading-relaxed text-[color:var(--t2)]">
              {plan.buyer_snapshot}
            </p>
          ) : null}
        </div>

        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11.5px] font-semibold',
              disc.bgColor,
              disc.color,
            )}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
            {disc.label} buyer
          </span>
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11.5px] font-semibold',
              diff.bgColor,
              diff.color,
            )}
          >
            <span className={cn('h-1.5 w-1.5 rounded-full', diff.dotColor)} />
            {diff.label}
          </span>
        </div>

        <div className="rounded-lg border border-[color:var(--line)] bg-[color:var(--s3)]/45 px-3 py-2.5">
          <p className="text-[9px] font-bold uppercase tracking-[0.1em] text-[color:var(--t2)]">{skillFocus.label}</p>
          <p className="mt-0.5 text-[13px] font-semibold leading-snug text-[color:var(--t1)]">{skillFocus.title}</p>
        </div>

        
        <div className="mt-auto border-t border-[color:var(--line)] pt-4">
          <p className="text-[12px] font-semibold text-[color:var(--blue)]">Full coaching plan →</p>
        </div>
      </button>
    );
  }

  // No plan yet — static entry point
  return (
      <button
        type="button"
      onClick={onOpenPlan}
      disabled={!hasActivity}
      className={cn(
        REP_NUDGE_CARD_CLASS,
        'flex min-h-[280px] w-full flex-col p-6 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]',
        hasActivity
          ? 'hover:bg-[color:var(--s3)]/35'
          : 'cursor-default opacity-60',
      )}
      aria-label="Open your AI coaching plan"
    >
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-lg"
            style={{ background: 'color-mix(in oklab, var(--blue) 20%, transparent)' }}
          >
            <Sparkles className="h-4 w-4 text-[color:var(--blue)]" />
        </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
              Your AI coach
            </p>
            <p className="text-[10.5px] text-[color:var(--t2)]">Personal practice guidance</p>
    </div>
        </div>
        {hasActivity && <ChevronRight className="h-5 w-5 shrink-0 text-[color:var(--t2)]" aria-hidden />}
      </div>

      <div className="flex flex-1 flex-col rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)]/50 px-4 py-4">
        <p className="text-[14px] font-semibold leading-snug text-[color:var(--t1)]">
          {hasActivity ? 'Ready when you are' : 'Welcome — your coach is ready'}
        </p>
        <p className="mt-2 text-[12.5px] leading-relaxed text-[color:var(--t2)]">
          {hasActivity
            ? 'I’ll read your module scores and line up the buyer type and difficulty that will stretch you in the right place — tap below when you want the full plan.'
            : 'Complete your first module or a scored practice session so we can see how you perform and suggest your next scenario. Pick anything below to get started.'}
        </p>
      </div>

      {hasActivity && (
        <div className="mt-auto border-t border-[color:var(--line)] pt-4">
          <p className="text-[12px] font-semibold text-[color:var(--blue)]">
            Get your coaching plan →
          </p>
        </div>
      )}
    </button>
  );
}

export const MODULE_METAS: ModuleMeta[] = [
  {
    name: 'Company Context',
    role: 'Understand our company, mission, products and market.',
    desc: 'Master the art of gathering company intelligence before you ever pick up the phone. Identify org structure, key triggers, and account signals that give you an edge.',
    estimatedMin: 18,
    artId: 'company',
  },
  {
    name: 'Your Impact',
    role: 'Understand your role, goals and how you create impact.',
    desc: 'Establish professional presence and articulate your value clearly. Navigate gatekeepers and own your seat at every table you enter.',
    estimatedMin: 22,
    artId: 'impact',
  },
  {
    name: 'Ideal Customer Profile',
    role: 'Learn who we serve best and how we solve their problems.',
    desc: 'Focus your messaging precisely on the Ideal Customer Profile. Hit the right buyer with the right hook at exactly the right moment.',
    estimatedMin: 25,
    artId: 'icp',
  },
  {
    name: 'Your Pitch',
    role: 'Craft a compelling pitch that connects and drives interest.',
    desc: 'Ask questions that uncover the real pain beneath the surface. Command the conversation and move past symptoms to business impact.',
    estimatedMin: 28,
    artId: 'pitch',
  },
  {
    name: 'Discovery Questions',
    role: 'Ask the right questions to uncover real needs and priorities.',
    desc: 'Weigh the facts objectively. Decide if an account is worth your time — or if you must disqualify and move on.',
    estimatedMin: 30,
    artId: 'discovery',
  },
  {
    name: 'Solution Mapping',
    role: 'Position our solutions as the answer to their problems.',
    desc: 'Deflect hesitation with confidence. Isolate objections, validate concerns, and reframe them as reasons to move forward.',
    estimatedMin: 24,
    artId: 'solution',
  },
  {
    name: 'Closing Strategy',
    role: 'Learn proven techniques to close with confidence.',
    desc: 'Map the buying committee, identify internal champions, and know exactly when to push hard — or strategically pull back.',
    estimatedMin: 26,
    artId: 'closing',
  },
  {
    name: 'Building Rapport',
    role: 'Build trust and strong relationships that open doors.',
    desc: 'Defend margins and master the trade-off. Create win-win scenarios without giving away the farm.',
    estimatedMin: 20,
    artId: 'rapport',
  },
  {
    name: 'Follow Up',
    role: 'Stay top of mind and move conversations forward.',
    desc: 'Drive urgency and get the signature. Create clear mutual action plans and bring the deal home.',
    estimatedMin: 16,
    artId: 'followup',
  },
  {
    name: 'Conversation Arena',
    role: 'Put it together in a realistic AI-powered sales conversation.',
    desc: 'You own the full cycle. Step into any high-stakes conversation, set up a seamless CS handoff, and prime accounts for expansion.',
    estimatedMin: 35,
    artId: 'arena',
  },
];

/* ─── ART STYLING ───────────────────────────────────────────────────── */

export function moduleArtBgStyle(status: ExtendedStatus): CSSProperties {
  if (status === 'active') {
    return {
      background:
        'linear-gradient(148deg, color-mix(in oklab, var(--blue) 20%, var(--s2)) 0%, color-mix(in oklab, var(--blue-h) 30%, var(--s2)) 100%)',
    };
  }
  if (status === 'completed') {
    return {
      background:
        'linear-gradient(148deg, color-mix(in oklab, var(--g) 18%, var(--s2)) 0%, color-mix(in oklab, var(--g) 28%, var(--s2)) 100%)',
    };
  }
  return {
    background:
      'linear-gradient(148deg, var(--s2) 0%, color-mix(in oklab, var(--s3) 70%, var(--s2)) 100%)',
  };
}

function artColors(status: ExtendedStatus) {
  if (status === 'active') {
    return {
      primary: 'var(--blue)',
      primaryDim: 'color-mix(in oklab, var(--blue) 55%, transparent)',
      faint: 'color-mix(in oklab, var(--blue) 22%, transparent)',
      fill: 'color-mix(in oklab, var(--blue) 25%, transparent)',
      mid: 'color-mix(in oklab, var(--blue) 40%, transparent)',
      bright: 'color-mix(in oklab, var(--blue) 90%, white)',
    };
  }
  if (status === 'completed') {
    return {
      primary: 'var(--g)',
      primaryDim: 'color-mix(in oklab, var(--g) 55%, transparent)',
      faint: 'color-mix(in oklab, var(--g) 22%, transparent)',
      fill: 'color-mix(in oklab, var(--g) 25%, transparent)',
      mid: 'color-mix(in oklab, var(--g) 40%, transparent)',
      bright: 'color-mix(in oklab, var(--g) 90%, white)',
    };
  }
  return {
    primary: 'color-mix(in oklab, var(--t2) 80%, var(--t3))',
    primaryDim: 'color-mix(in oklab, var(--t2) 35%, transparent)',
    faint: 'color-mix(in oklab, var(--t3) 30%, transparent)',
    fill: 'color-mix(in oklab, var(--t3) 25%, transparent)',
    mid: 'color-mix(in oklab, var(--t3) 45%, transparent)',
    bright: 'color-mix(in oklab, var(--t2) 95%, white)',
  };
}

/* ─── SVG ART COMPOSITIONS ─────────────────────────────────────────── */

export function ModuleArt({ artId, status }: { artId: ArtId; status: ExtendedStatus }) {
  const c = artColors(status);
  const uid = useId().replace(/:/g, '');

  const common = {
    width: '100%',
    height: '100%',
    viewBox: '0 0 160 80',
    fill: 'none',
    xmlns: 'http://www.w3.org/2000/svg',
    preserveAspectRatio: 'xMidYMid meet',
  } as const;

  switch (artId) {
    case 'company': {
      const gradSkyId = `sky-${uid}`;
      const gradBldgId = `bldg-${uid}`;
      const gradBldg2Id = `bldg2-${uid}`;
      return (
        <svg {...common}>
          <defs>
            <linearGradient id={gradSkyId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={c.faint} stopOpacity="0.6" />
              <stop offset="100%" stopColor={c.fill} stopOpacity="0.9" />
            </linearGradient>
            <linearGradient id={gradBldgId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={c.fill} stopOpacity="0.95" />
              <stop offset="100%" stopColor={c.faint} stopOpacity="0.7" />
            </linearGradient>
            <linearGradient id={gradBldg2Id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={c.faint} stopOpacity="0.7" />
              <stop offset="100%" stopColor={c.faint} stopOpacity="0.3" />
            </linearGradient>
          </defs>
          <rect x="0" y="0" width="160" height="80" fill={`url(#${gradSkyId})`} />
          <ellipse cx="80" cy="72" rx="80" ry="14" fill={c.primaryDim} opacity="0.35" />
          <rect x="0" y="70" width="160" height="10" fill={c.fill} opacity="0.6" />
          <rect x="6" y="52" width="13" height="20" rx="0.5" fill={`url(#${gradBldg2Id})`} stroke={c.primaryDim} strokeWidth="0.6" />
          {[55, 60, 65].map(y => [8, 13].map(x => (
            <rect key={`${x}-${y}`} x={x} y={y} width="3" height="2.5" rx="0.3" fill={c.primaryDim} opacity={y === 60 ? 0.9 : 0.5} />
          )))}
          <rect x="23" y="43" width="18" height="29" rx="0.5" fill={`url(#${gradBldg2Id})`} stroke={c.primaryDim} strokeWidth="0.6" />
          {[46, 51, 56, 61].map((y, ri) => [26, 33].map((x, ci) => (
            <rect key={`${x}-${y}`} x={x} y={y} width="4" height="3" rx="0.3" fill={c.primary} opacity={(ri + ci) % 3 === 0 ? 0.8 : 0.35} />
          )))}
          <rect x="21" y="41" width="22" height="2.5" rx="0.4" fill={c.primaryDim} opacity="0.5" />
          <rect x="58" y="18" width="28" height="54" rx="0.5" fill={`url(#${gradBldgId})`} stroke={c.primary} strokeWidth="0.8" />
          <rect x="83" y="18" width="3" height="54" rx="0" fill={c.primaryDim} opacity="0.3" />
          {[22, 28, 34, 40, 46, 52, 58].map((y, ri) =>
            [61, 67, 73].map((x, ci) => (
              <rect key={`${x}-${y}`} x={x} y={y} width="4" height="4" rx="0.4" fill={c.primary} opacity={(ri * 3 + ci) % 5 === 0 ? 0.95 : (ri + ci) % 2 === 0 ? 0.6 : 0.25} />
            ))
          )}
          <rect x="60" y="14" width="24" height="4.5" rx="0.5" fill={c.primary} opacity="0.5" />
          <rect x="66" y="10" width="12" height="4.5" rx="0.5" fill={c.primary} opacity="0.35" />
          <rect x="71.5" y="4" width="1.2" height="7" rx="0.3" fill={c.primary} opacity="0.9" />
          <circle cx="72.1" cy="3.5" r="1.2" fill={c.bright} opacity="0.95" />
          <circle cx="72.1" cy="3.5" r="2.5" fill={c.primary} opacity="0.2" />
          <rect x="92" y="36" width="20" height="36" rx="0.5" fill={`url(#${gradBldg2Id})`} stroke={c.primaryDim} strokeWidth="0.6" />
          <rect x="109" y="36" width="3" height="36" fill={c.faint} opacity="0.4" />
          {[39, 45, 51, 57].map((y, ri) => [95, 102].map((x, ci) => (
            <rect key={`${x}-${y}`} x={x} y={y} width="4.5" height="3.5" rx="0.3" fill={c.primary} opacity={(ri + ci) % 3 === 1 ? 0.85 : 0.3} />
          )))}
          <rect x="90" y="33" width="24" height="3" rx="0.3" fill={c.primaryDim} opacity="0.4" />
          <rect x="118" y="55" width="12" height="17" rx="0.4" fill={`url(#${gradBldg2Id})`} stroke={c.primaryDim} strokeWidth="0.5" />
          {[57, 62, 67].map(y => (
            <rect key={y} x={120} y={y} width="3" height="2.5" rx="0.3" fill={c.primaryDim} opacity="0.55" />
          ))}
          <rect x="0" y="70" width="160" height="1.5" fill={c.primary} opacity="0.4" />
          <ellipse cx="80" cy="71" rx="55" ry="2" fill={c.primary} opacity="0.08" />
          <rect x="38" y="58" width="1" height="13" fill={c.primaryDim} />
          <path d="M38.5 58 Q38.5 54 43 54" stroke={c.primaryDim} strokeWidth="0.8" fill="none" />
          <ellipse cx="43" cy="54" rx="2.5" ry="1" fill={c.bright} opacity="0.7" />
          <rect x="128" y="58" width="1" height="13" fill={c.primaryDim} />
          <path d="M128.5 58 Q128.5 54 124 54" stroke={c.primaryDim} strokeWidth="0.8" fill="none" />
          <ellipse cx="124" cy="54" rx="2.5" ry="1" fill={c.bright} opacity="0.7" />
        </svg>
      );
    }
    case 'impact': {
      const gradAreaId = `area-${uid}`;
      const gradBarId = `bar-${uid}`;
      return (
        <svg {...common}>
          <defs>
            <linearGradient id={gradAreaId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={c.primary} stopOpacity="0.35" />
              <stop offset="100%" stopColor={c.primary} stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id={gradBarId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={c.bright} stopOpacity="0.9" />
              <stop offset="100%" stopColor={c.primary} stopOpacity="0.5" />
            </linearGradient>
          </defs>
          <rect x="18" y="8" width="128" height="62" rx="3" fill={c.faint} opacity="0.3" />
          <rect x="18" y="8" width="128" height="62" rx="3" stroke={c.primaryDim} strokeWidth="0.5" />
          {[62, 50, 38, 26].map(y => (
            <line key={y} x1="32" y1={y} x2="140" y2={y} stroke={c.primaryDim} strokeWidth="0.4" strokeDasharray="3 3" />
          ))}
          <line x1="32" y1="14" x2="32" y2="64" stroke={c.primaryDim} strokeWidth="0.6" />
          <line x1="32" y1="64" x2="140" y2="64" stroke={c.primaryDim} strokeWidth="0.6" />
          {[{ x: 40, h: 22 }, { x: 60, h: 28 }, { x: 80, h: 18 }, { x: 100, h: 36 }, { x: 120, h: 44 }].map(({ x, h }) => (
            <g key={x}>
              <rect x={x - 7} y={64 - h} width="14" height={h} rx="1" fill={`url(#${gradBarId})`} opacity="0.65" />
              <rect x={x - 7} y={64 - h} width="14" height="2.5" rx="0.5" fill={c.bright} opacity="0.55" />
              <rect x={x + 7} y={64 - h + 2} width="2.5" height={h - 2} rx="0" fill={c.primaryDim} opacity="0.4" />
            </g>
          ))}
          <path d="M 33 58 L 53 54 L 73 52 L 93 41 L 113 33 L 139 20" stroke={c.primary} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M 33 58 L 53 54 L 73 52 L 93 41 L 113 33 L 139 20 L 139 64 L 33 64 Z" fill={`url(#${gradAreaId})`} />
          <circle cx="139" cy="20" r="4" fill={c.primary} opacity="0.2" />
          <circle cx="139" cy="20" r="2.5" fill={c.bright} opacity="0.9" />
          {[[53, 54], [73, 52], [93, 41], [113, 33]].map(([px, py]) => (
            <circle key={`${px}`} cx={px} cy={py} r="1.8" fill={c.fill} stroke={c.primary} strokeWidth="1" />
          ))}
          <path d="M 133 12 L 138 7 L 143 12" stroke={c.bright} strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity="0.85" />
          <line x1="138" y1="7" x2="138" y2="15" stroke={c.bright} strokeWidth="1.5" strokeLinecap="round" opacity="0.85" />
        </svg>
      );
    }
    case 'icp': {
      const gradRadarId = `radar-${uid}`;
      return (
        <svg {...common}>
          <defs>
            <radialGradient id={gradRadarId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={c.primary} stopOpacity="0.2" />
              <stop offset="60%" stopColor={c.fill} stopOpacity="0.1" />
              <stop offset="100%" stopColor={c.faint} stopOpacity="0.05" />
            </radialGradient>
          </defs>
          <circle cx="80" cy="40" r="36" fill={`url(#${gradRadarId})`} />
          <circle cx="80" cy="40" r="34" stroke={c.faint} strokeWidth="0.6" />
          <circle cx="80" cy="40" r="26" fill={c.faint} opacity="0.15" stroke={c.primaryDim} strokeWidth="0.7" />
          <circle cx="80" cy="40" r="18" fill={c.fill} opacity="0.3" stroke={c.primaryDim} strokeWidth="0.9" />
          <circle cx="80" cy="40" r="10" fill={c.mid} opacity="0.5" stroke={c.primary} strokeWidth="1" />
          <circle cx="80" cy="40" r="4" fill={c.primary} opacity="0.9" />
          {[0, 60, 120, 180, 240, 300].map(deg => {
            const rad = (deg * Math.PI) / 180;
            return <line key={deg} x1={80 + 10 * Math.cos(rad)} y1={40 + 10 * Math.sin(rad)} x2={80 + 34 * Math.cos(rad)} y2={40 + 34 * Math.sin(rad)} stroke={c.faint} strokeWidth="0.4" />;
          })}
          <line x1="46" y1="40" x2="58" y2="40" stroke={c.primaryDim} strokeWidth="0.8" strokeLinecap="round" />
          <line x1="102" y1="40" x2="114" y2="40" stroke={c.primaryDim} strokeWidth="0.8" strokeLinecap="round" />
          <line x1="80" y1="6" x2="80" y2="18" stroke={c.primaryDim} strokeWidth="0.8" strokeLinecap="round" />
          <line x1="80" y1="62" x2="80" y2="74" stroke={c.primaryDim} strokeWidth="0.8" strokeLinecap="round" />
          <line x1="80" y1="40" x2="124" y2="14" stroke={c.primary} strokeWidth="2" strokeLinecap="round" />
          <circle cx="80" cy="40" r="1.5" fill={c.bright} />
          <rect x="96" y="22" width="22" height="3.5" rx="1" fill={c.fill} stroke={c.primary} strokeWidth="0.8" transform="rotate(-33 96 22)" />
          <path d="M 122 13 L 130 8 L 128 16 Z" fill={c.primary} opacity="0.8" />
          <path d="M 122 13 L 130 8 L 126 10 Z" fill={c.bright} opacity="0.6" />
          <circle cx="80" cy="40" r="6" fill={c.primary} opacity="0.12" />
        </svg>
      );
    }
    case 'pitch': {
      const gradBodyId = `micbody-${uid}`;
      const gradGrilleId = `grille-${uid}`;
      return (
        <svg {...common}>
          <defs>
            <linearGradient id={gradBodyId} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={c.primaryDim} stopOpacity="0.5" />
              <stop offset="30%" stopColor={c.fill} stopOpacity="0.9" />
              <stop offset="70%" stopColor={c.bright} stopOpacity="0.4" />
              <stop offset="100%" stopColor={c.primaryDim} stopOpacity="0.3" />
            </linearGradient>
            <linearGradient id={gradGrilleId} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={c.faint} stopOpacity="0.4" />
              <stop offset="50%" stopColor={c.primary} stopOpacity="0.6" />
              <stop offset="100%" stopColor={c.faint} stopOpacity="0.3" />
            </linearGradient>
          </defs>
          <path d="M 58 32 Q 52 40 58 48" stroke={c.primary} strokeWidth="1.5" fill="none" strokeLinecap="round" opacity="0.7" />
          <path d="M 51 27 Q 41 40 51 53" stroke={c.primaryDim} strokeWidth="1.2" fill="none" strokeLinecap="round" opacity="0.5" />
          <path d="M 44 22 Q 30 40 44 58" stroke={c.faint} strokeWidth="1" fill="none" strokeLinecap="round" opacity="0.35" />
          <path d="M 102 32 Q 108 40 102 48" stroke={c.primary} strokeWidth="1.5" fill="none" strokeLinecap="round" opacity="0.7" />
          <path d="M 109 27 Q 119 40 109 53" stroke={c.primaryDim} strokeWidth="1.2" fill="none" strokeLinecap="round" opacity="0.5" />
          <path d="M 116 22 Q 130 40 116 58" stroke={c.faint} strokeWidth="1" fill="none" strokeLinecap="round" opacity="0.35" />
          <rect x="70" y="14" width="20" height="30" rx="10" fill={`url(#${gradBodyId})`} stroke={c.primary} strokeWidth="1.2" />
          {[20, 24, 28, 32, 38].map(y => (
            <line key={y} x1="72" y1={y} x2="88" y2={y} stroke={`url(#${gradGrilleId})`} strokeWidth="0.7" />
          ))}
          {[74, 78, 82, 86].map(x => (
            <line key={x} x1={x} y1="16" x2={x} y2="42" stroke={c.primaryDim} strokeWidth="0.4" opacity="0.4" />
          ))}
          <rect x="73" y="16" width="4" height="24" rx="2" fill={c.bright} opacity="0.12" />
          <ellipse cx="80" cy="44" rx="13" ry="3" stroke={c.primary} strokeWidth="1" fill={c.fill} opacity="0.6" />
          <ellipse cx="80" cy="44" rx="10" ry="2" stroke={c.primaryDim} strokeWidth="0.5" fill="none" />
          <path d="M 63 44 Q 63 58 80 58 Q 97 58 97 44" stroke={c.primary} strokeWidth="1.5" fill="none" strokeLinecap="round" />
          <rect x="79" y="58" width="2" height="12" rx="1" fill={c.primaryDim} />
          <ellipse cx="80" cy="70" rx="10" ry="3" fill={c.fill} stroke={c.primaryDim} strokeWidth="0.8" />
          <ellipse cx="80" cy="70" rx="7" ry="2" fill={c.primaryDim} opacity="0.3" />
          <circle cx="80" cy="10" r="3" fill={c.primary} opacity="0.9" />
          <circle cx="80" cy="10" r="5" fill={c.primary} opacity="0.15" />
        </svg>
      );
    }
    case 'discovery': {
      const gradDocId = `doc-${uid}`;
      const gradLensId = `lens-${uid}`;
      return (
        <svg {...common}>
          <defs>
            <linearGradient id={gradDocId} x1="0" y1="0" x2="0.2" y2="1">
              <stop offset="0%" stopColor={c.bright} stopOpacity="0.25" />
              <stop offset="100%" stopColor={c.fill} stopOpacity="0.7" />
            </linearGradient>
            <radialGradient id={gradLensId} cx="40%" cy="35%" r="60%">
              <stop offset="0%" stopColor={c.bright} stopOpacity="0.25" />
              <stop offset="100%" stopColor={c.fill} stopOpacity="0.1" />
            </radialGradient>
          </defs>
          <rect x="26" y="12" width="46" height="58" rx="2.5" fill={c.primaryDim} opacity="0.15" transform="translate(2,2)" />
          <rect x="26" y="12" width="46" height="58" rx="2.5" fill={`url(#${gradDocId})`} stroke={c.primaryDim} strokeWidth="0.8" />
          <path d="M 63 12 L 72 12 L 72 21 Z" fill={c.faint} stroke={c.primaryDim} strokeWidth="0.5" />
          <path d="M 63 12 L 63 21 L 72 21" fill="none" stroke={c.primaryDim} strokeWidth="0.5" />
          {[{ y: 26, w: 36 }, { y: 31, w: 28 }, { y: 36, w: 34 }, { y: 41, w: 22 }, { y: 46, w: 32 }, { y: 51, w: 26 }, { y: 56, w: 30 }].map(({ y, w }) => (
            <rect key={y} x="32" y={y} width={w} height="2.5" rx="1" fill={c.primaryDim} opacity="0.55" />
          ))}
          <rect x="32" y="36" width="34" height="2.5" rx="1" fill={c.primary} opacity="0.6" />
          <rect x="32" y="18" width="28" height="4" rx="1" fill={c.primary} opacity="0.5" />
          <circle cx="102" cy="42" r="19" fill={c.primaryDim} opacity="0.1" transform="translate(1.5,2)" />
          <circle cx="102" cy="42" r="19" fill="none" stroke={c.primaryDim} strokeWidth="5" opacity="0.3" />
          <circle cx="102" cy="42" r="19" fill="none" stroke={c.primary} strokeWidth="2.2" />
          <circle cx="102" cy="42" r="17" fill={`url(#${gradLensId})`} opacity="0.8" />
          <circle cx="102" cy="42" r="14" fill="none" stroke={c.primaryDim} strokeWidth="0.5" />
          <ellipse cx="97" cy="37" rx="4" ry="2.5" fill={c.bright} opacity="0.15" transform="rotate(-30 97 37)" />
          {[38, 43, 48].map((y, i) => (
            <rect key={y} x="92" y={y} width={[16, 12, 14][i]} height="2.5" rx="1" fill={i === 0 ? c.bright : c.primaryDim} opacity={i === 0 ? 0.8 : 0.45} />
          ))}
          <rect x="117" y="55" width="5.5" height="20" rx="2.5" fill={c.fill} stroke={c.primary} strokeWidth="1.2" transform="rotate(45 117 55)" />
          {[0, 4, 8].map(offset => (
            <line key={offset} x1={119 + offset * 0.7} y1={57 + offset * 0.7} x2={121 + offset * 0.7} y2={59 + offset * 0.7} stroke={c.primaryDim} strokeWidth="0.6" opacity="0.5" />
          ))}
        </svg>
      );
    }
    case 'solution': {
      const gradPuzLId = `puzL-${uid}`;
      const gradPuzRId = `puzR-${uid}`;
      return (
        <svg {...common}>
          <defs>
            <linearGradient id={gradPuzLId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={c.bright} stopOpacity="0.6" />
              <stop offset="100%" stopColor={c.fill} stopOpacity="0.8" />
            </linearGradient>
            <linearGradient id={gradPuzRId} x1="1" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={c.fill} stopOpacity="0.9" />
              <stop offset="100%" stopColor={c.primaryDim} stopOpacity="0.5" />
            </linearGradient>
          </defs>
          <path d="M 42 20 L 74 20 L 74 32 Q 81 32 81 40 Q 81 48 74 48 L 74 62 L 42 62 L 42 50 Q 35 50 35 42 Q 35 34 42 34 Z" fill={c.primaryDim} opacity="0.15" transform="translate(2,2)" />
          <path d="M 86 20 L 118 20 L 118 36 Q 125 36 125 44 Q 125 52 118 52 L 118 62 L 86 62 L 86 48 Q 79 48 79 40 Q 79 32 86 32 Z" fill={c.primaryDim} opacity="0.15" transform="translate(2,2)" />
          <path d="M 42 20 L 74 20 L 74 32 Q 81 32 81 40 Q 81 48 74 48 L 74 62 L 42 62 L 42 50 Q 35 50 35 42 Q 35 34 42 34 Z" fill={`url(#${gradPuzLId})`} stroke={c.primary} strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M 42 20 L 74 20 L 74 24 L 42 24 Z" fill={c.bright} opacity="0.2" />
          {[30, 38, 46].map(y => <line key={y} x1="44" y1={y} x2="72" y2={y} stroke={c.primaryDim} strokeWidth="0.4" opacity="0.4" />)}
          <circle cx="52" cy="41" r="2" fill={c.primary} opacity="0.7" />
          <circle cx="58" cy="41" r="2" fill={c.bright} opacity="0.8" />
          <circle cx="64" cy="41" r="2" fill={c.primary} opacity="0.7" />
          <path d="M 86 20 L 118 20 L 118 36 Q 125 36 125 44 Q 125 52 118 52 L 118 62 L 86 62 L 86 48 Q 79 48 79 40 Q 79 32 86 32 Z" fill={`url(#${gradPuzRId})`} stroke={c.primary} strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M 86 20 L 118 20 L 118 24 L 86 24 Z" fill={c.bright} opacity="0.15" />
          {[30, 38, 46].map(y => <line key={y} x1="88" y1={y} x2="116" y2={y} stroke={c.primaryDim} strokeWidth="0.4" opacity="0.3" />)}
          <circle cx="96" cy="41" r="2" fill={c.primary} opacity="0.6" />
          <circle cx="102" cy="41" r="2" fill={c.bright} opacity="0.75" />
          <circle cx="108" cy="41" r="2" fill={c.primary} opacity="0.6" />
          <circle cx="80" cy="40" r="5" fill={c.primary} opacity="0.15" />
          <circle cx="80" cy="40" r="2.5" fill={c.bright} opacity="0.9" />
          <line x1="75" y1="35" x2="72" y2="32" stroke={c.bright} strokeWidth="0.8" opacity="0.5" />
          <line x1="85" y1="35" x2="88" y2="32" stroke={c.bright} strokeWidth="0.8" opacity="0.5" />
          <line x1="80" y1="33" x2="80" y2="29" stroke={c.bright} strokeWidth="0.8" opacity="0.5" />
        </svg>
      );
    }
    case 'closing': {
      const gradPaperId = `paper-${uid}`;
      const gradSealId = `seal-${uid}`;
      const gradPenId = `pen-${uid}`;
      return (
        <svg {...common}>
          <defs>
            <linearGradient id={gradPaperId} x1="0" y1="0" x2="0.1" y2="1">
              <stop offset="0%" stopColor={c.bright} stopOpacity="0.5" />
              <stop offset="100%" stopColor={c.fill} stopOpacity="0.85" />
            </linearGradient>
            <radialGradient id={gradSealId} cx="40%" cy="35%" r="60%">
              <stop offset="0%" stopColor={c.bright} stopOpacity="0.8" />
              <stop offset="100%" stopColor={c.primary} stopOpacity="0.9" />
            </radialGradient>
            <linearGradient id={gradPenId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={c.bright} stopOpacity="0.6" />
              <stop offset="100%" stopColor={c.primaryDim} stopOpacity="0.5" />
            </linearGradient>
          </defs>
          <rect x="36" y="10" width="70" height="56" rx="2" fill={c.primaryDim} opacity="0.12" transform="translate(2,2)" />
          <rect x="36" y="10" width="70" height="56" rx="2" fill={`url(#${gradPaperId})`} stroke={c.primaryDim} strokeWidth="0.8" />
          <path d="M 96 66 Q 106 66 106 56 Q 106 66 96 66 Z" fill={c.primaryDim} opacity="0.2" />
          <path d="M 96 66 L 106 56" stroke={c.primaryDim} strokeWidth="0.5" />
          <rect x="42" y="18" width="58" height="1" rx="0.5" fill={c.primary} opacity="0.4" />
          <rect x="42" y="22" width="36" height="3.5" rx="1" fill={c.primary} opacity="0.5" />
          {[{ y: 29, w: 50 }, { y: 34, w: 42 }, { y: 39, w: 48 }, { y: 44, w: 38 }, { y: 49, w: 44 }].map(({ y, w }) => (
            <rect key={y} x="42" y={y} width={w} height="2" rx="0.8" fill={c.primaryDim} opacity="0.45" />
          ))}
          <line x1="42" y1="58" x2="72" y2="58" stroke={c.primaryDim} strokeWidth="0.8" />
          <path d="M 44 57 Q 48 54 52 57 Q 56 60 60 57 Q 64 54 68 57" stroke={c.primary} strokeWidth="0.9" fill="none" strokeLinecap="round" opacity="0.8" />
          <circle cx="96" cy="57" r="11" fill={c.primaryDim} opacity="0.3" transform="translate(0.5,1)" />
          <circle cx="96" cy="57" r="11" fill={`url(#${gradSealId})`} opacity="0.85" />
          <circle cx="96" cy="57" r="10" fill="none" stroke={c.bright} strokeWidth="0.5" opacity="0.4" />
          <path d="M 93 57 L 95.5 59.5 L 100 53.5" stroke={c.bright} strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity="0.9" />
          <rect x="108" y="12" width="5" height="28" rx="2" fill={`url(#${gradPenId})`} stroke={c.primary} strokeWidth="0.8" transform="rotate(35 108 12)" />
          <path d="M 120 8 L 126 4 L 124 10 Z" fill={c.primary} opacity="0.9" />
          <line x1="110" y1="14" x2="112" y2="32" stroke={c.primaryDim} strokeWidth="0.5" opacity="0.6" transform="rotate(35 108 12)" />
          <path d="M 96 58 Q 100 54 105 50 Q 110 46 115 42" stroke={c.primary} strokeWidth="0.8" fill="none" strokeLinecap="round" strokeDasharray="1.5 2" opacity="0.5" />
        </svg>
      );
    }
    case 'rapport': {
      const gradFigId = `fig-${uid}`;
      const gradHandId = `hand-${uid}`;
      return (
        <svg {...common}>
          <defs>
            <linearGradient id={gradFigId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={c.fill} stopOpacity="0.9" />
              <stop offset="100%" stopColor={c.primaryDim} stopOpacity="0.6" />
            </linearGradient>
            <radialGradient id={gradHandId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={c.bright} stopOpacity="0.4" />
              <stop offset="100%" stopColor={c.primary} stopOpacity="0.6" />
            </radialGradient>
          </defs>
          <ellipse cx="80" cy="73" rx="55" ry="4" fill={c.primaryDim} opacity="0.2" />
          <circle cx="44" cy="22" r="8" fill={`url(#${gradFigId})`} stroke={c.primary} strokeWidth="0.8" />
          <path d="M 37 20 Q 39 15 44 14 Q 49 15 51 20" fill={c.primaryDim} opacity="0.5" />
          <path d="M 32 68 Q 32 46 44 46 Q 56 46 56 68" fill={`url(#${gradFigId})`} stroke={c.primary} strokeWidth="0.8" strokeLinejoin="round" />
          <path d="M 40 46 L 44 52 L 48 46" stroke={c.primaryDim} strokeWidth="0.7" fill="none" />
          <path d="M 53 54 Q 62 52 70 58" stroke={c.primary} strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <path d="M 53 54 Q 62 52 70 58" stroke={c.fill} strokeWidth="2" fill="none" strokeLinecap="round" />
          <circle cx="116" cy="22" r="8" fill={`url(#${gradFigId})`} stroke={c.primary} strokeWidth="0.8" />
          <path d="M 109 20 Q 111 15 116 14 Q 121 15 123 20" fill={c.primaryDim} opacity="0.5" />
          <path d="M 104 68 Q 104 46 116 46 Q 128 46 128 68" fill={`url(#${gradFigId})`} stroke={c.primary} strokeWidth="0.8" strokeLinejoin="round" />
          <path d="M 112 46 L 116 52 L 120 46" stroke={c.primaryDim} strokeWidth="0.7" fill="none" />
          <path d="M 107 54 Q 98 52 90 58" stroke={c.primary} strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <path d="M 107 54 Q 98 52 90 58" stroke={c.fill} strokeWidth="2" fill="none" strokeLinecap="round" />
          <ellipse cx="80" cy="58" rx="12" ry="6" fill={`url(#${gradHandId})`} opacity="0.7" />
          <line x1="74" y1="55" x2="86" y2="61" stroke={c.primary} strokeWidth="0.7" strokeLinecap="round" opacity="0.6" />
          <line x1="74" y1="58" x2="86" y2="58" stroke={c.primary} strokeWidth="0.7" strokeLinecap="round" opacity="0.5" />
          <line x1="74" y1="61" x2="86" y2="55" stroke={c.primary} strokeWidth="0.7" strokeLinecap="round" opacity="0.6" />
          <path d="M 80 34 C 78 31 74 31 74 35 C 74 38 80 43 80 43 C 80 43 86 38 86 35 C 86 31 82 31 80 34 Z" fill={c.primary} opacity="0.85" />
          {[-45, 0, 45, 90, 135, 180, 225, 270].map((deg, i) => {
            const rad = (deg * Math.PI) / 180;
            const r1 = 14, r2 = i % 2 === 0 ? 19 : 17;
            return <line key={deg} x1={80 + r1 * Math.cos(rad)} y1={58 + r1 * Math.sin(rad)} x2={80 + r2 * Math.cos(rad)} y2={58 + r2 * Math.sin(rad)} stroke={c.primaryDim} strokeWidth="0.6" opacity="0.5" />;
          })}
        </svg>
      );
    }
    case 'followup': {
      const gradEnvId = `env-${uid}`;
      const gradPlaneId = `plane-${uid}`;
      return (
        <svg {...common}>
          <defs>
            <linearGradient id={gradEnvId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={c.fill} stopOpacity="0.9" />
              <stop offset="100%" stopColor={c.primaryDim} stopOpacity="0.6" />
            </linearGradient>
            <linearGradient id={gradPlaneId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={c.bright} stopOpacity="0.8" />
              <stop offset="100%" stopColor={c.primary} stopOpacity="0.7" />
            </linearGradient>
          </defs>
          <rect x="24" y="27" width="66" height="44" rx="3" fill={c.primaryDim} opacity="0.15" transform="translate(2,2)" />
          <rect x="24" y="27" width="66" height="44" rx="3" fill={`url(#${gradEnvId})`} stroke={c.primary} strokeWidth="1" />
          <rect x="24" y="27" width="66" height="8" rx="0" fill={c.primaryDim} opacity="0.2" />
          <path d="M 24 29 L 57 52 L 90 29" fill="none" stroke={c.primary} strokeWidth="1" />
          <path d="M 24 29 L 57 52 L 90 29 L 90 33 L 57 56 L 24 33 Z" fill={c.primaryDim} opacity="0.1" />
          <path d="M 28 71 L 57 52 L 86 71" fill={c.fill} opacity="0.4" stroke={c.primaryDim} strokeWidth="0.5" />
          <path d="M 24 31 L 44 52 L 24 68" fill={c.fill} opacity="0.2" stroke={c.primaryDim} strokeWidth="0.4" />
          <path d="M 90 31 L 70 52 L 90 68" fill={c.fill} opacity="0.2" stroke={c.primaryDim} strokeWidth="0.4" />
          <circle cx="88" cy="30" r="7" fill={c.primary} opacity="0.95" />
          <circle cx="88" cy="30" r="10" fill="none" stroke={c.primary} strokeWidth="1" opacity="0.3" />
          <path d="M 86 27 Q 90 27 90 30 Q 90 32 88 32 Q 90 32 90 35 Q 90 33 86 33" stroke="white" strokeWidth="0.9" fill="none" strokeLinecap="round" opacity="0.9" />
          <path d="M 108 20 L 134 10 L 126 26 L 115 23 Z" fill={`url(#${gradPlaneId})`} stroke={c.primary} strokeWidth="0.8" strokeLinejoin="round" />
          <line x1="108" y1="20" x2="126" y2="26" stroke={c.primaryDim} strokeWidth="0.6" />
          <path d="M 115 23 L 118 30 L 126 26" fill={c.fill} opacity="0.5" stroke={c.primaryDim} strokeWidth="0.5" />
          <ellipse cx="112" cy="35" rx="8" ry="2" fill={c.primaryDim} opacity="0.15" />
          <path d="M 103 34 Q 107 30 111 27" stroke={c.primaryDim} strokeWidth="1" fill="none" strokeLinecap="round" strokeDasharray="1.5 2.5" opacity="0.6" />
          <path d="M 97 40 Q 102 36 106 33" stroke={c.faint} strokeWidth="0.8" fill="none" strokeLinecap="round" strokeDasharray="1.5 2.5" opacity="0.4" />
          <path d="M 91 46 Q 96 43 100 40" stroke={c.faint} strokeWidth="0.6" fill="none" strokeLinecap="round" strokeDasharray="1.5 2.5" opacity="0.25" />
        </svg>
      );
    }
    case 'arena': {
      const gradCupId = `cup-${uid}`;
      const gradPedId = `ped-${uid}`;
      const gradStarId = `star-${uid}`;
      return (
        <svg {...common}>
          <defs>
            <linearGradient id={gradCupId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={c.bright} stopOpacity="0.8" />
              <stop offset="40%" stopColor={c.primary} stopOpacity="0.9" />
              <stop offset="100%" stopColor={c.primaryDim} stopOpacity="0.7" />
            </linearGradient>
            <linearGradient id={gradPedId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={c.fill} stopOpacity="0.9" />
              <stop offset="100%" stopColor={c.primaryDim} stopOpacity="0.5" />
            </linearGradient>
            <radialGradient id={gradStarId} cx="50%" cy="30%" r="60%">
              <stop offset="0%" stopColor={c.bright} stopOpacity="0.95" />
              <stop offset="100%" stopColor={c.primary} stopOpacity="0.6" />
            </radialGradient>
          </defs>
          <ellipse cx="80" cy="40" rx="30" ry="26" fill={c.primary} opacity="0.07" />
          <path d="M 58 14 L 102 14 L 98 46 Q 80 58 62 46 Z" fill={c.primaryDim} opacity="0.2" transform="translate(2,2)" />
          <path d="M 58 14 L 102 14 L 98 46 Q 80 58 62 46 Z" fill={`url(#${gradCupId})`} stroke={c.primary} strokeWidth="1.2" strokeLinejoin="round" />
          <rect x="56" y="12" width="48" height="4" rx="2" fill={c.fill} stroke={c.primary} strokeWidth="0.8" />
          <path d="M 65 18 Q 68 20 65 35" stroke={c.bright} strokeWidth="1.5" fill="none" strokeLinecap="round" opacity="0.35" />
          <path d="M 96 14 L 99 46 Q 96 50 94 48 L 98 14 Z" fill={c.primaryDim} opacity="0.2" />
          <path d="M 60 18 Q 48 18 48 30 Q 48 42 60 42" stroke={c.primary} strokeWidth="2.5" fill="none" strokeLinecap="round" />
          <path d="M 60 18 Q 48 18 48 30 Q 48 42 60 42" stroke={c.fill} strokeWidth="1.2" fill="none" strokeLinecap="round" opacity="0.5" />
          <path d="M 100 18 Q 112 18 112 30 Q 112 42 100 42" stroke={c.primary} strokeWidth="2.5" fill="none" strokeLinecap="round" />
          <path d="M 100 18 Q 112 18 112 30 Q 112 42 100 42" stroke={c.fill} strokeWidth="1.2" fill="none" strokeLinecap="round" opacity="0.5" />
          <path d="M 80 22 L 83 31 L 92 31 L 85 36 L 87 45 L 80 40 L 73 45 L 75 36 L 68 31 L 77 31 Z" fill={`url(#${gradStarId})`} stroke={c.bright} strokeWidth="0.5" opacity="0.9" />
          <rect x="77" y="56" width="6" height="10" rx="1" fill={`url(#${gradPedId})`} stroke={c.primary} strokeWidth="0.7" />
          <rect x="80" y="56" width="3" height="10" fill={c.primaryDim} opacity="0.3" rx="1" />
          <rect x="66" y="66" width="28" height="6" rx="1.5" fill={`url(#${gradPedId})`} stroke={c.primary} strokeWidth="0.8" />
          <rect x="66" y="66" width="28" height="2" rx="1" fill={c.bright} opacity="0.15" />
          <rect x="60" y="72" width="40" height="5" rx="1.5" fill={c.fill} stroke={c.primaryDim} strokeWidth="0.6" opacity="0.8" />
          {[{ cx: 30, cy: 12, r: 2 }, { cx: 134, cy: 14, r: 2 }, { cx: 22, cy: 52, r: 1.5 }, { cx: 142, cy: 50, r: 1.5 }].map(({ cx, cy, r }) => (
            <g key={`${cx}-${cy}`}>
              <circle cx={cx} cy={cy} r={r} fill={c.primary} opacity="0.8" />
              <line x1={cx - r * 2.5} y1={cy} x2={cx + r * 2.5} y2={cy} stroke={c.primaryDim} strokeWidth="0.7" opacity="0.6" />
              <line x1={cx} y1={cy - r * 2.5} x2={cx} y2={cy + r * 2.5} stroke={c.primaryDim} strokeWidth="0.7" opacity="0.6" />
            </g>
          ))}
          <ellipse cx="80" cy="78" rx="22" ry="2.5" fill={c.primary} opacity="0.12" />
        </svg>
      );
    }
    default:
      return null;
  }
}

/* ─── TRAINING STREAK PANEL ─────────────────────────────────────────── */

const CAL_WEEK_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;

function RepTrainingCalendarPanel() {
  const { user, initialized: authInitialized } = useAuthStore();

  const { data, isLoading, isError } = useQuery({
    queryKey: ['rep-home-training-calendar', user?.id],
    queryFn: () => getUserActivity(400),
    enabled: Boolean(user?.id && authInitialized),
    staleTime: 60_000,
  });

  const trainedDates = useMemo(() => {
    const set = new Set<string>();
    if (!data?.activities?.length) return set;
    for (const a of data.activities) {
      const day = (a.date || '').slice(0, 10);
      if (day && a.training_sessions > 0) {
        set.add(day);
      }
    }
    return set;
  }, [data?.activities]);

  const weekCells = useMemo(() => {
    const today = new Date();
    const todayDow = today.getDay();
    return CAL_WEEK_LABELS.map((label, dow) => {
      const d = new Date(today);
      d.setDate(today.getDate() - todayDow + dow);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return { label, key, dayNum: d.getDate(), isToday: dow === todayDow, trained: trainedDates.has(key) };
    });
  }, [trainedDates]);

  const streakCount = useMemo(() => {
    let count = 0;
    const cursor = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const toKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    if (!trainedDates.has(toKey(cursor))) cursor.setDate(cursor.getDate() - 1);
    for (let i = 0; i < 365; i++) {
      if (!trainedDates.has(toKey(cursor))) break;
      count++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return count;
  }, [trainedDates]);

  if (isLoading) {
  return (
      <div className={cn(REP_PANEL_CLASS, 'p-5')}>
        <Skeleton className="mb-4 h-4 w-28 rounded bg-white/8" />
        <Skeleton className="h-[140px] w-full rounded-lg bg-white/8" />
      </div>
    );
  }

  return (
    <div className={cn(REP_PANEL_CLASS, 'p-5')}>
      {/* Header row */}
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div
            className="flex h-6 w-6 items-center justify-center rounded-md"
            style={{ background: 'color-mix(in oklab, var(--blue) 18%, transparent)' }}
          >
            <Flame className="h-3.5 w-3.5 text-[color:var(--blue)]" />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
              Training streak
            </p>
          </div>
        </div>
        {streakCount > 0 && (
          <span
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-bold tabular-nums"
            style={{
              background: 'color-mix(in oklab, var(--blue) 18%, transparent)',
              color: 'var(--blue)',
            }}
          >
            <Flame className="h-3 w-3" />
            {streakCount}d
          </span>
        )}
      </div>

      {isError ? (
        <p className="py-4 text-center text-[12px] text-[color:var(--t2)]">
          Could not load activity.
        </p>
      ) : (
        <>
          {/* Week strip — single-layer cells: solid check when trained, calm ring + date otherwise */}
          <div className="grid grid-cols-7 gap-2 sm:gap-2.5">
            {weekCells.map((cell) => (
              <div key={cell.key} className="flex flex-col items-center gap-1.5">
                <span
                  className={cn(
                    'text-[9.5px] font-semibold uppercase tracking-wider',
                    cell.isToday ? 'text-[color:var(--blue)]' : 'text-[color:var(--t2)]',
                  )}
                >
                  {cell.label}
                </span>

                <div
                  className={cn(
                    'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums transition-[transform,box-shadow,background-color,border-color,color] duration-200',
                    cell.trained &&
                      'bg-[color:var(--blue)] text-white shadow-[0_2px_10px_color-mix(in_oklab,var(--blue)_42%,transparent)]',
                    !cell.trained &&
                      'border bg-[color:var(--s2)]/35 text-[color:var(--t2)] border-[color:var(--line)]',
                    !cell.trained && cell.isToday && 'border-[color:var(--blue)] text-[color:var(--blue)] shadow-[0_0_0_1px_color-mix(in_oklab,var(--blue)_35%,transparent)]',
                  )}
                  title={cell.trained ? 'Training logged' : `No training · ${cell.key}`}
                >
                  {cell.trained ? (
                    <Check className="h-[15px] w-[15px]" strokeWidth={2.75} aria-hidden />
                  ) : (
                    <span aria-hidden>{cell.dayNum}</span>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Status line */}
          <p className="mt-3.5 text-center text-[10.5px] text-[color:var(--t2)]">
            {streakCount > 0
              ? `${streakCount} day${streakCount > 1 ? 's' : ''} in a row · keep it up`
              : 'Complete any activity to start your streak'}
          </p>
        </>
      )}
    </div>
  );
}

/* ─── AI COACH MODAL ────────────────────────────────────────────────
 * Focused, readable layout.
 * Top: scenario card (what to practice).
 * Middle: why (reason + coach notes).
 * Bottom: do this + opening line + success checks.
 */

const PLAYGROUND_PROMPT_MAX = 2000;

function trainingCaseFromCoachDifficulty(d: DifficultyLevel): 'worst_case' | 'typical' | 'best_case' {
  if (d === 'beginner') return 'best_case';
  if (d === 'advanced') return 'worst_case';
  return 'typical';
}

function buildCoachVoiceSessionPrompt(
  plan: RepHomeCoachingBriefResponse,
  discLabel: string,
  discTagline: string,
  diffLabel: string,
): string {
  const parts = [
    'SalesNest AI coach voice practice.',
    `Skill focus: ${plan.weak_module}.`,
    `Practice intensity: ${diffLabel}.`,
    `Buyer DISC style: ${discLabel} (${discTagline}).`,
    `Scenario title: ${plan.scenario_title}`,
    plan.buyer_snapshot?.trim() || '',
  ].filter(Boolean);
  const text = parts.join('\n');
  if (text.length <= PLAYGROUND_PROMPT_MAX) return text;
  return `${text.slice(0, PLAYGROUND_PROMPT_MAX - 3)}...`;
}

function RepHomeCoachPlanModal({
  open,
  onOpenChange,
  plan,
  coachingIsLoading,
  coachingIsError,
  coachingError,
  onRefetchCoaching,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  plan: RepHomeCoachingBriefResponse | null | undefined;
  coachingIsLoading: boolean;
  coachingIsError: boolean;
  coachingError: Error | null;
  onRefetchCoaching: () => void;
}) {
  const router = useRouter();
  const { getToken } = useAuthStore();
  const [isStarting, setIsStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) setStartError(null);
  }, [open]);

  const validDiscTypes: DiscType[] = ['driver', 'influencer', 'steady', 'conscientious'];
  const validDiffLevels: DifficultyLevel[] = ['beginner', 'intermediate', 'advanced'];
  const discKey: DiscType = plan && validDiscTypes.includes(plan.disc_type as DiscType)
    ? (plan.disc_type as DiscType) : 'conscientious';
  const diffKey: DifficultyLevel = plan && validDiffLevels.includes(plan.difficulty as DifficultyLevel)
    ? (plan.difficulty as DifficultyLevel) : 'beginner';
  const disc = DISC_META[discKey];
  const diff = DIFFICULTY_META[diffKey];

  async function handleStart() {
    if (!plan) return;
    setStartError(null);
    setIsStarting(true);
    try {
      const token = await getToken();
      if (!token) {
        setStartError('You need to be signed in to start a call.');
        return;
      }
      const custom_prompt = buildCoachVoiceSessionPrompt(plan, disc.label, disc.tagline, diff.label);
      useVoiceSessionStore.getState().disconnect();
      const result = await startPlaygroundSession(
        {
          custom_prompt,
          call_direction: 'outbound',
          training_case: trainingCaseFromCoachDifficulty(diffKey),
        },
        token,
      );
      onOpenChange(false);
      router.push(`/training/${result.session_id}?mode=ai-practice`);
    } catch (e) {
      setStartError(e instanceof Error ? e.message : 'Could not start the voice session.');
    } finally {
      setIsStarting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          'max-h-[min(92vh,860px)] gap-0 overflow-y-auto sm:max-w-[min(96vw,720px)]',
          'border border-[color:var(--line2)]/80 bg-[color:var(--s1)] p-0 text-[color:var(--t1)] shadow-[0_28px_72px_rgba(0,0,0,0.65)]',
          'ring-1 ring-[color:var(--line2)]/35 ring-offset-0',
        )}
        overlayClassName="bg-black/80 backdrop-blur-md"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Your coaching plan</DialogTitle>
          <DialogDescription>
            Personalized voice-practice guidance based on your Hatch progress, written for you to read before you practice.
          </DialogDescription>
        </DialogHeader>

        {/* ── Loading ── */}
        {open && coachingIsLoading && !plan && (
          <div className="flex flex-col items-center gap-5 px-8 py-14">
            <div
              className="flex h-14 w-14 items-center justify-center rounded-2xl"
              style={{ background: 'color-mix(in oklab, var(--blue) 20%, transparent)' }}
            >
              <Sparkles className="h-7 w-7 animate-pulse text-[color:var(--blue)]" />
            </div>
            <div className="max-w-[280px] text-center">
              <p className="text-[15px] font-semibold tracking-tight text-[color:var(--t1)]">Hang tight — I’m building your plan</p>
              <p className="mt-2 text-[13px] leading-relaxed text-[color:var(--t2)]">
                I’m looking at your modules and practice history so the scenario fits where you actually need reps.
              </p>
            </div>
            <div className="w-full max-w-md space-y-3 pt-2">
              <Skeleton className="h-24 w-full rounded-xl bg-[color:var(--s3)]" />
              <Skeleton className="h-20 w-full rounded-xl bg-[color:var(--s3)]" />
              <Skeleton className="h-28 w-full rounded-xl bg-[color:var(--s3)]" />
            </div>
          </div>
        )}

        {/* ── Error ── */}
        {open && coachingIsError && (
          <div className="px-8 py-10">
            <div className="rounded-xl border border-red-400/25 bg-red-400/10 p-5 text-center">
              <p className="text-[14px] font-semibold text-red-200">I couldn’t pull up your plan</p>
              <p className="mt-2 text-[13px] leading-relaxed text-red-200/75">
                {coachingError?.message ?? 'Something went wrong on our side.'}
              </p>
              <button
                type="button"
                onClick={() => onRefetchCoaching()}
                className="mt-4 rounded-lg bg-[color:var(--blue)] px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:opacity-90"
              >
                Try again
              </button>
            </div>
          </div>
        )}

        {/* ── Plan ── */}
        {open && plan && (
          <div className="flex flex-col">

            {/* ── SCENARIO HERO ── */}
            <div
              className="px-8 pb-6 pt-8"
              style={{
                background:
                  'linear-gradient(165deg, color-mix(in oklab, var(--blue) 12%, var(--s1)) 0%, var(--s1) 55%, var(--s1) 100%)',
              }}
            >
              <div className="mb-2 flex items-center gap-2">
                <Target className="h-4 w-4 shrink-0 text-[color:var(--blue)]" />
                <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[color:var(--blue)]">
                  Here’s what I want you to practice
                </p>
              </div>
              <h2 className="mb-2 text-[24px] font-bold leading-[1.15] tracking-[-0.025em] text-[color:var(--t1)]">
                {plan.scenario_title}
              </h2>
              <p className="mb-5 text-[14px] leading-[1.65] text-[color:var(--t2)]">
                {plan.buyer_snapshot}
              </p>

              {/* Scenario tags */}
              <div className="flex flex-wrap items-center gap-2">
                <span className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-semibold',
                  disc.bgColor, disc.color,
                )}>
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                  {disc.label} buyer
                </span>
                <span className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-semibold',
                  diff.bgColor, diff.color,
                )}>
                  <span className={cn('h-1.5 w-1.5 rounded-full', diff.dotColor)} />
                  {diff.label}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--line2)]/60 bg-[color:var(--s3)]/50 px-3 py-1.5 text-[12px] font-medium text-[color:var(--t2)]">
                  {disc.tagline}
                </span>
              </div>
            </div>

            <div className="space-y-2 bg-[color:var(--s1)] px-2 pb-2 pt-2">

              {/* ── WHY THIS ── */}
              <div className="rounded-xl bg-[color:var(--s2)]/25 px-6 py-5 sm:px-7">
                <div className="mb-2.5 flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 shrink-0 text-[color:var(--blue)]" />
                  <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[color:var(--t2)]">
                    Why I’m having you do this
                  </p>
                </div>
                <p className="text-[14px] leading-[1.65] text-[color:var(--t2)]">
                  {plan.reason}
                </p>
              </div>

              {/* ── COACH NOTES ── */}
              <div className="rounded-xl bg-[color:var(--s2)]/25 px-6 py-5 sm:px-7">
                <div className="mb-2.5 flex items-center gap-2">
                  <Sparkles className="h-4 w-4 shrink-0 text-[color:var(--blue)]" />
                  <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[color:var(--t2)]">
                    My coaching for you
                  </p>
                </div>
                <p className="whitespace-pre-wrap text-[14px] leading-[1.65] text-[color:var(--t2)]">
                  {plan.coaching_summary}
                </p>
              </div>

              {/* ── DO THIS NEXT ── */}
              <div className="rounded-xl bg-[color:var(--s2)]/25 px-6 py-5 sm:px-7">
                <p className="mb-3.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-[color:var(--t2)]">
                  Run through this before you start
                </p>
                <div className="space-y-3">
                  {plan.do_this_next.map((item, i) => (
                    <div key={i} className="flex items-start gap-3.5">
                      <span
                        className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                        style={{
                          background: 'color-mix(in oklab, var(--blue) 20%, transparent)',
                          color: 'var(--blue)',
                        }}
                      >
                        {i + 1}
                      </span>
                      <p className="text-[14px] leading-snug text-[color:var(--t2)]">{item}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* ── OPENING LINE ── */}
              <div className="rounded-xl bg-[color:var(--s2)]/25 px-6 py-5 sm:px-7">
                <p className="mb-3 text-[10.5px] font-bold uppercase tracking-[0.12em] text-[color:var(--t2)]">
                  Try opening with something like this
                </p>
                <div
                  className="rounded-xl px-5 py-4"
                  style={{
                    background: 'color-mix(in oklab, var(--blue) 10%, var(--s2))',
                    border: '1px solid color-mix(in oklab, var(--blue) 28%, transparent)',
                  }}
                >
                  <p className="text-[15px] font-medium italic leading-[1.65] text-[color:var(--t1)]">
                    &ldquo;{plan.practice_script_starter}&rdquo;
                  </p>
                </div>
              </div>

              {/* ── SUCCESS CHECKS ── */}
              <div className="rounded-xl bg-[color:var(--s2)]/25 px-6 py-5 sm:px-7">
                <p className="mb-3.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-[color:var(--t2)]">
                  You’ll know it went well when…
                </p>
                <div className="space-y-3">
                  {plan.success_checks.map((item, i) => (
                    <div key={i} className="flex items-start gap-3">
                      <CheckCircle2
                        className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[color:var(--blue)]"
                        strokeWidth={2}
                      />
                      <p className="text-[14px] leading-snug text-[color:var(--t2)]">{item}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* ── CTA ── */}
            <div className="bg-[color:var(--s2)]/20 px-8 pb-7 pt-6">
              {startError ? (
                <p className="mb-3 rounded-lg bg-red-400/10 px-3 py-2 text-center text-[12px] text-red-200/90">
                  {startError}
                </p>
              ) : null}
              <button
                type="button"
                disabled={isStarting}
                onClick={() => void handleStart()}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-[color:var(--blue)] px-4 py-4 text-[15px] font-bold text-white transition-colors hover:bg-[color:var(--blue-h)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isStarting ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Play className="h-5 w-5" />
                )}
                {isStarting ? 'Starting your call…' : 'Start voice practice'}
              </button>
              <p className="mt-3 text-center text-[11px] leading-relaxed text-[color:var(--t2)]">
                Opens your live AI buyer in a new practice call, using this scenario — no need to pick from the hub first.
              </p>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* ─── DOSSIER MODAL ────────────────────────────────────────────────── */

function DossierModal({
  mod,
  skillIdx,
  status,
  onClose,
  onEnter,
}: {
  mod?: ModuleSummary;
  skillIdx: number;
  status: ExtendedStatus;
  onClose: () => void;
  onEnter: () => void;
}) {
  const meta = MODULE_METAS[Math.min(skillIdx, MODULE_METAS.length - 1)];
  const isLocked = status === 'locked';
  const isCompleted = status === 'completed';
  const isActive = status === 'active';
  const progressPct = mod && mod.blocks_total > 0 ? Math.round((mod.blocks_completed / mod.blocks_total) * 100) : isCompleted ? 100 : 0;
  const ctaLabel = isCompleted ? 'Review module' : isActive ? 'Resume module' : isLocked ? 'Locked' : 'Start module';
  const progressBarColor = isCompleted ? 'var(--g)' : 'var(--blue)';

  return (
    <div onClick={onClose} className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-6 backdrop-blur-md">
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex w-full max-w-[480px] flex-col overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] shadow-[0_24px_64px_rgba(0,0,0,0.85)]"
      >
        <div className="relative h-[200px] overflow-hidden" style={moduleArtBgStyle(status)}>
          <div className="pointer-events-none absolute inset-0 opacity-[0.05]" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.55) 1px, transparent 0)', backgroundSize: '22px 22px' }} aria-hidden />
          <div className="absolute inset-0 flex items-center justify-center px-12">
            <div className="h-full w-full max-w-[280px]">
              <ModuleArt artId={meta.artId} status={status} />
            </div>
          </div>
          <div className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(to bottom, transparent 32%, color-mix(in oklab, var(--s2) 96%, transparent) 100%)' }} />
          <button type="button" onClick={onClose} className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)]/90 text-[color:var(--t2)] backdrop-blur-sm transition-colors hover:border-[color:var(--bb)] hover:text-[color:var(--t1)]">
            <X size={15} />
          </button>
          <div className="absolute bottom-0 left-0 right-0 px-6 pb-5">
            <p className="mb-1 font-mono text-[10px] uppercase tracking-widest text-[color:var(--t2)]">Module {String(skillIdx + 1).padStart(2, '0')} · {meta.estimatedMin} min</p>
            <h2 className="text-[22px] font-bold leading-tight tracking-[-0.025em] text-[color:var(--t1)]">{meta.name}</h2>
            <p className="mt-0.5 text-[13px] text-[color:var(--t2)]">{meta.role}</p>
          </div>
        </div>
        <div className="p-6">
          {(isActive || isCompleted) && (
            <div className="mb-5">
              <div className="mb-1.5 flex items-baseline justify-between">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">Progress</p>
                <p className="font-mono text-[11px] tabular-nums text-[color:var(--t2)]">{progressPct}%{mod ? ` · ${mod.blocks_completed}/${mod.blocks_total} blocks` : ''}</p>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[color:var(--s3)] ring-1 ring-[color:var(--line2)]">
                <div className="h-full rounded-full transition-all duration-700" style={{ width: `${progressPct}%`, backgroundColor: progressBarColor }} />
              </div>
            </div>
          )}
          <p className="mb-5 text-[13px] leading-relaxed text-[color:var(--t2)]">{meta.desc}</p>
          <button
            type="button"
            onClick={onEnter}
            disabled={isLocked}
            className={cn('flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-[13px] font-bold transition-all', isLocked ? 'cursor-not-allowed bg-[color:var(--s3)] text-[color:var(--t2)]' : 'bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)]')}
          >
            {isLocked ? <Lock className="h-3.5 w-3.5" /> : null}
            {ctaLabel}
            {!isLocked ? <ChevronRight className="h-4 w-4" /> : null}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── MODULE CARD ──────────────────────────────────────────────────── */

function ModuleCard({ index, status, mod, onClick }: { index: number; status: ExtendedStatus; mod?: ModuleSummary; onClick: () => void }) {
  const meta = MODULE_METAS[Math.min(index, MODULE_METAS.length - 1)];
  const isLocked = status === 'locked';
  const isActive = status === 'active';
  const isCompleted = status === 'completed';
  const progressPct = mod && mod.blocks_total > 0 ? Math.round((mod.blocks_completed / mod.blocks_total) * 100) : isCompleted ? 100 : 0;
  const numberColor = isCompleted ? 'text-[color:var(--g)]' : isActive ? 'text-[color:var(--blue)]' : 'text-[color:var(--t2)]';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isLocked}
      className={cn('group relative flex flex-col overflow-hidden rounded-xl border bg-[color:var(--s1)] text-left transition-all', 'border-[color:var(--line2)]', !isLocked && 'hover:border-[color:var(--bb)] hover:-translate-y-0.5', isLocked && 'cursor-default opacity-55', isActive && 'ring-1 ring-[color:var(--bb)]')}
    >
      <div className="relative h-[100px] w-full shrink-0 overflow-hidden" style={moduleArtBgStyle(status)}>
        <div className="pointer-events-none absolute inset-0 opacity-[0.06]" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, color-mix(in oklab, var(--t1) 80%, transparent) 1px, transparent 0)', backgroundSize: '14px 14px' }} aria-hidden />
        <span className={cn('absolute left-3 top-2.5 font-mono text-[10px] font-bold tracking-[0.18em]', numberColor)}>{String(index + 1).padStart(2, '0')}</span>
        <div className="absolute right-2.5 top-2.5">
          {isCompleted ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)]/90 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-[color:var(--g)] backdrop-blur-sm"><CheckCircle2 className="h-2.5 w-2.5" strokeWidth={2.5} />Done</span>
          ) : isActive ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-[color:var(--bb)] bg-[color:var(--s1)]/90 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-[color:var(--blue)] backdrop-blur-sm">
              <span className="relative flex h-1.5 w-1.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[color:var(--blue)] opacity-60" /><span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[color:var(--blue)]" /></span>
              Current
            </span>
          ) : isLocked ? (
            <span className="inline-flex items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)]/90 p-1 backdrop-blur-sm"><Lock className="h-2.5 w-2.5 text-[color:var(--t2)]" strokeWidth={2} /></span>
          ) : null}
        </div>
        <div className="absolute inset-0 flex items-center justify-center pt-3">
          <div className="h-[80px] w-[160px] transition-transform duration-300 ease-out group-hover:scale-[1.04]">
            <ModuleArt artId={meta.artId} status={status} />
          </div>
        </div>
      </div>
      <div className="flex min-h-[112px] flex-1 flex-col justify-between gap-2 p-3.5">
        <div>
          <p className={cn('line-clamp-1 text-[13px] font-semibold tracking-[-0.015em]', isLocked ? 'text-[color:var(--t2)]' : 'text-[color:var(--t1)]')}>{meta.name}</p>
          <p className="mt-1 line-clamp-2 text-[11.5px] leading-snug text-[color:var(--t2)]">{meta.role}</p>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 font-mono text-[10px] tabular-nums text-[color:var(--t2)]"><Clock className="h-3 w-3" strokeWidth={1.8} />{meta.estimatedMin}m</span>
          {isCompleted || isActive ? (
            <div className="flex items-center gap-1.5">
              <div className="h-[3px] w-14 overflow-hidden rounded-full bg-[color:var(--s3)]">
                <div className="h-full rounded-full transition-all duration-500" style={{ width: `${progressPct}%`, backgroundColor: isCompleted ? 'var(--g)' : 'var(--blue)' }} />
              </div>
              <span className="font-mono text-[9.5px] tabular-nums text-[color:var(--t2)]">{progressPct}%</span>
            </div>
          ) : (
            <span className="text-[10px] text-[color:var(--t2)]">{isLocked ? 'Locked' : 'Up next'}</span>
          )}
        </div>
      </div>
    </button>
  );
}

/* ─── MAIN DASHBOARD ───────────────────────────────────────────────── */

export function SalesRepHomeDashboard({ layout = 'home' }: { layout?: 'home' | 'hatch' } = {}) {
  const router = useRouter();
  const { user, profile, session, initialized: authInitialized } = useAuthStore();
  const [timeGreeting, setTimeGreeting] = useState('Welcome');
  const [selectedModuleIdx, setSelectedModuleIdx] = useState<number | null>(null);
  const [modulePage, setModulePage] = useState(1);
  const [coachPlanOpen, setCoachPlanOpen] = useState(false);

  const { summary: storeSummary, initialize: initGam, initialized: gamInitialized } = useGamificationStore();
  useEffect(() => {
    if (authInitialized && user && session && !gamInitialized) void initGam();
  }, [authInitialized, user, session, gamInitialized, initGam]);

  const { data: trainingDash } = useQuery({
    queryKey: trainingDashboardQueryKey(user?.id),
    queryFn: ({ signal }) => getTrainingDashboard(signal),
    enabled: Boolean(user?.id && authInitialized),
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: false,
  });

  const { data: learnProgressResult } = useQuery({
    queryKey: ['hatch-learn-progress', user?.id],
    queryFn: getProgress,
    enabled: Boolean(user?.id && authInitialized),
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: false,
  });

  const learnProgress = learnProgressResult?.data ?? null;
  const summary = trainingDash?.gamification ?? storeSummary;
  const firstName = displayNameFromAuth(user, profile).split(' ')[0] || '';
  const proficiencyPercent = typeof learnProgress?.progress_percent === 'number' ? Math.max(0, Math.min(100, learnProgress.progress_percent)) : 0;

  const allModules = useMemo(() => learnProgress?.modules ?? [], [learnProgress?.modules]);
  const nextModuleId = useMemo(() => allModules.find((m: ModuleSummary) => m.progress_status !== 'completed')?.id, [allModules]);
  const recommendedModule = useMemo(() => allModules.find((m: ModuleSummary) => m.id === nextModuleId) ?? allModules[0] ?? null, [allModules, nextModuleId]);
  const safeActiveIndex = Math.max(0, allModules.findIndex((m: ModuleSummary) => m.id === nextModuleId));
  const completedCount = allModules.filter((m: ModuleSummary) => m.progress_status === 'completed').length;
  const overallPct = Math.round((completedCount / MODULE_METAS.length) * 100);
  const modulesPerPage = 8;
  const totalModulePages = Math.max(1, Math.ceil(MODULE_METAS.length / modulesPerPage));
  const safeModulePage = Math.min(modulePage, totalModulePages);
  const moduleStartIndex = (safeModulePage - 1) * modulesPerPage;
  const visibleModuleMetas = MODULE_METAS.slice(moduleStartIndex, moduleStartIndex + modulesPerPage);

  useEffect(() => { setModulePage((p) => Math.min(p, totalModulePages)); }, [totalModulePages]);
  useEffect(() => {
    const h = new Date().getHours();
    setTimeGreeting(h >= 5 && h < 12 ? 'Good morning' : h >= 12 && h < 17 ? 'Good afternoon' : h >= 17 && h < 21 ? 'Good evening' : 'Welcome');
  }, []);

  function resolveStatus(index: number): ExtendedStatus {
    const mod = allModules[index];
    if (!mod) { if (index < safeActiveIndex) return 'completed'; if (index === safeActiveIndex) return 'active'; return 'locked'; }
    if (mod.progress_status === 'completed') return 'completed';
    if (mod.id === nextModuleId) return 'active';
    return 'locked';
  }

  const activeMeta = MODULE_METAS[Math.min(safeActiveIndex, MODULE_METAS.length - 1)];
  const activeMod = allModules[safeActiveIndex];
  const activeProgressPct = activeMod && activeMod.blocks_total > 0 ? Math.round((activeMod.blocks_completed / activeMod.blocks_total) * 100) : 0;
  const hasActivity = completedCount > 0 || (summary?.total_sessions ?? 0) > 0;
  const isProgressLoading = !authInitialized || (Boolean(user?.id) && learnProgress === null);

  const coachingRequestPayload = useMemo(
    () => ({
      course_progress_percent: proficiencyPercent,
      practice_sessions_total: summary?.total_sessions ?? 0,
      gamification_avg_score: typeof summary?.average_score === 'number' ? summary.average_score : null,
      modules_snapshot: allModules.map((m) => ({
        title: m.title,
        progress_status: m.progress_status,
        module_score: typeof m.module_score === 'number' ? m.module_score : null,
        voice_score: typeof m.voice_score === 'number' ? m.voice_score : null,
        assessment_quiz_score: typeof m.assessment_quiz_score === 'number' ? m.assessment_quiz_score : null,
        mcq_score: typeof m.mcq_score === 'number' ? m.mcq_score : null,
        activity_score: typeof m.activity_score === 'number' ? m.activity_score : null,
        blocks_completed: m.blocks_completed ?? 0,
        blocks_total: m.blocks_total ?? 0,
      })),
    }),
    [proficiencyPercent, summary, allModules],
  );

  const coachingCacheKey = useMemo(
    () => allModules.map((m) => `${m.title}:${m.progress_status}:${m.module_score ?? m.voice_score ?? 0}`).join('|'),
    [allModules],
  );

  const coachingBriefQuery = useQuery({
    queryKey: [
      'rep-home-coaching-brief-v2',
      proficiencyPercent,
      summary?.total_sessions,
      summary?.average_score,
      coachingCacheKey,
    ],
    queryFn: async ({ signal }) => {
      const res = await postRepHomeCoachingBrief(coachingRequestPayload, { signal, timeoutMs: 90_000 });
      if (res.error || !res.data) throw new Error(res.error || 'Could not load coaching plan');
      return res.data as RepHomeCoachingBriefResponse;
    },
    enabled: Boolean(user?.id && authInitialized && hasActivity),
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
  });

  const coachingErrorForModal =
    coachingBriefQuery.error instanceof Error
      ? coachingBriefQuery.error
      : coachingBriefQuery.error != null
        ? new Error(String(coachingBriefQuery.error))
        : null;

  if (!authInitialized)
    return <Skeleton className="h-[min(560px,70vh)] w-full rounded-xl bg-[color:var(--s2)]" />;

  const nudgeCard = (
    <AiCoachNudgeCard
      isLoading={isProgressLoading || (hasActivity && coachingBriefQuery.isLoading)}
      hasActivity={hasActivity}
      plan={coachingBriefQuery.data}
      onOpenPlan={() => setCoachPlanOpen(true)}
    />
  );

  return (
    <div className={cn('sn-dashboard-readable flex flex-col antialiased [font-family:var(--font-inter),system-ui,sans-serif]', 'bg-[color:var(--bg)] text-[color:var(--t1)]', layout === 'hatch' ? 'min-h-0 flex-1 overflow-y-auto' : 'min-h-screen overflow-y-auto')}>
      {/* HEADER */}
      <header className="bg-[color:var(--bg)] pb-6 pt-7">
        <div className="mx-auto flex w-full max-w-[min(100%,92rem)] items-start justify-between gap-4 px-10">
          <div className="min-w-0 flex-1">
            <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">Sales Rep</p>
            <h1 className="mb-2 text-[clamp(1.375rem,4vw,1.875rem)] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
              {timeGreeting}{firstName ? `, ${firstName}` : ''}
            </h1>
            <p className="max-w-[min(100%,52ch)] text-[13px] font-normal leading-snug tracking-[-0.01em] text-[color:var(--t2)]">
              {hasActivity
                ? 'Sharpen skills and close more deals.'
                : 'Start with a module or a quick practice run — we will highlight what to work on next as soon as we see your progress.'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-amber-400/35 bg-amber-400/12 px-3 text-[12px] font-semibold text-amber-300">
              <span className="tabular-nums">{(summary?.xp_total ?? 0).toLocaleString()}</span>
              <span className="text-[11px] font-bold uppercase tracking-[0.08em]">XP</span>
            </div>
            <div className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-orange-400/35 bg-orange-400/12 px-3 text-[12px] font-semibold text-orange-300">
              <Flame className="h-3.5 w-3.5 text-orange-300" />
              <span className="tabular-nums">{summary?.streak_current ?? 0}d</span>
            </div>
            <button type="button" onClick={() => router.push('/notifications')} className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] shadow-sm transition-colors hover:border-[color:var(--bb)] hover:text-[color:var(--t1)]" aria-label="Notifications">
              <Bell className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-[min(100%,92rem)] px-10 pb-10 pt-0">
        <div className="flex flex-col gap-6">
          {!isProgressLoading && !hasActivity && (
            <section
              aria-label="Getting started"
              className={cn(
                'rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--blue)]/8 px-5 py-5 sm:px-6',
                'shadow-[0_8px_28px_-20px_rgba(0,0,0,0.45)]',
              )}
            >
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">Getting started</p>
              <h2 className="mt-1 text-[16px] font-semibold leading-snug tracking-[-0.02em] text-[color:var(--t1)]">
                You are set up — take your first step when you are ready
              </h2>
              <p className="mt-2 max-w-[min(100%,52ch)] text-[13px] leading-relaxed text-[color:var(--t2)]">
                Your path, leaderboard, and coaching tips light up as soon as you finish a lesson or complete a scored practice. There is no rush; choose what fits your day.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  href="/hatch/learn"
                  className={cn(
                    'inline-flex h-9 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3.5 text-[12px] font-semibold text-[color:var(--t1)]',
                    'transition-colors hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)]',
                  )}
                >
                  <GraduationCap className="h-3.5 w-3.5 text-[color:var(--blue)]" aria-hidden />
                  Open Training Hub
                  <ChevronRight className="h-3.5 w-3.5 text-[color:var(--t2)]" aria-hidden />
                </Link>
                <Link
                  href="/training"
                  className={cn(
                    'inline-flex h-9 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3.5 text-[12px] font-semibold text-[color:var(--t1)]',
                    'transition-colors hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)]',
                  )}
                >
                  <Play className="h-3.5 w-3.5 text-[color:var(--blue)]" aria-hidden />
                  Try practice
                  <ChevronRight className="h-3.5 w-3.5 text-[color:var(--t2)]" aria-hidden />
                </Link>
              </div>
            </section>
          )}

          <div className="flex flex-col gap-6 xl:flex-row xl:items-start xl:gap-8">
        {/* MAIN COLUMN */}
        <div className="flex min-w-0 flex-1 flex-col gap-6">
          <div className="flex flex-col gap-4 xl:hidden">
            {nudgeCard}
            <RepTrainingCalendarPanel />
          </div>

          {/* RESUME BAR */}
          {recommendedModule && (
            <div className={cn('flex items-center gap-4 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3', 'shadow-[0_8px_24px_-18px_rgba(0,0,0,0.5)]')}>
              <div className="relative flex h-11 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg ring-1 ring-[color:var(--line2)]" style={moduleArtBgStyle('active')}>
                <div className="h-9 w-14"><ModuleArt artId={activeMeta.artId} status="active" /></div>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[color:var(--blue)]">Resume</p>
                  <p className="truncate text-[13.5px] font-semibold tracking-[-0.015em] text-[color:var(--t1)]">{activeMeta.name}</p>
                  <span className="font-mono text-[10.5px] tabular-nums text-[color:var(--t2)]">· {activeProgressPct}% complete</span>
                </div>
                <div className="mt-1.5 h-[3px] w-full max-w-md overflow-hidden rounded-full bg-[color:var(--s3)] ring-1 ring-[color:var(--line2)]">
                  <div className="h-full rounded-full bg-[color:var(--blue)] transition-all duration-500" style={{ width: `${activeProgressPct}%` }} />
                </div>
              </div>
              <button type="button" onClick={() => router.push(`/hatch/learn/modules/${recommendedModule.id}`)} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3.5 py-2 text-[12.5px] font-bold text-white transition-colors hover:bg-[color:var(--blue-h)]">
                Resume<ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* GRID HEADER */}
          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">Your training path</p>
                <h2 className="mt-0.5 text-[18px] font-semibold tracking-[-0.025em] text-[color:var(--t1)]">Modules and milestones</h2>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-[12px] tabular-nums text-[color:var(--t2)]">{completedCount} of {MODULE_METAS.length} complete · {overallPct}%</span>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => setModulePage((p) => Math.max(1, p - 1))} disabled={safeModulePage <= 1} className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)] disabled:cursor-not-allowed disabled:opacity-40" aria-label="Previous modules page"><ChevronLeft className="h-3.5 w-3.5" /></button>
                  <span className="min-w-[44px] text-center font-mono text-[11px] tabular-nums text-[color:var(--t2)]">{safeModulePage}/{totalModulePages}</span>
                  <button type="button" onClick={() => setModulePage((p) => Math.min(totalModulePages, p + 1))} disabled={safeModulePage >= totalModulePages} className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)] disabled:cursor-not-allowed disabled:opacity-40" aria-label="Next modules page"><ChevronRight className="h-3.5 w-3.5" /></button>
                </div>
                <button type="button" onClick={() => router.push('/hatch/learn')} className="text-[12px] font-semibold text-[color:var(--blue)] transition-colors hover:text-[color:var(--blue-h)]">View all</button>
              </div>
            </div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-[color:var(--s3)] ring-1 ring-[color:var(--line2)]">
              <div className="h-full rounded-full bg-[color:var(--blue)] transition-all duration-700" style={{ width: `${overallPct}%` }} />
            </div>
          </section>

          {/* GRID */}
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {visibleModuleMetas.map((_, i) => {
              const absoluteIndex = moduleStartIndex + i;
              return <ModuleCard key={absoluteIndex} index={absoluteIndex} status={resolveStatus(absoluteIndex)} mod={allModules[absoluteIndex]} onClick={() => setSelectedModuleIdx(absoluteIndex)} />;
            })}
          </section>
        </div>

        {/* SIDEBAR */}
        <div className="hidden w-[min(100%,300px)] shrink-0 flex-col gap-4 xl:flex">
          {nudgeCard}
          <RepTrainingCalendarPanel />
        </div>
          </div>
        </div>
      </div>

      <RepHomeCoachPlanModal
        open={coachPlanOpen}
        onOpenChange={setCoachPlanOpen}
        plan={coachingBriefQuery.data}
        coachingIsLoading={coachingBriefQuery.isLoading}
        coachingIsError={coachingBriefQuery.isError}
        coachingError={coachingErrorForModal}
        onRefetchCoaching={() => void coachingBriefQuery.refetch()}
      />

      {selectedModuleIdx !== null && (
        <DossierModal
          mod={allModules[selectedModuleIdx]}
          skillIdx={selectedModuleIdx}
          status={resolveStatus(selectedModuleIdx)}
          onClose={() => setSelectedModuleIdx(null)}
          onEnter={() => {
            const modId = allModules[selectedModuleIdx]?.id;
            if (modId) router.push(`/hatch/learn/modules/${modId}`);
            setSelectedModuleIdx(null);
          }}
        />
      )}
    </div>
  );
}