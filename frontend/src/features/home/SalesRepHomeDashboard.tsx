'use client';

import {
  useEffect,
  useId,
  useMemo,
  useState,
  type ComponentType,
  type CSSProperties,
} from 'react';
import {
  Bell,
  X,
  ArrowRight,
  Zap,
  ChevronRight,
  Play,
  Building2,
  TrendingUp,
  Target,
  Mic2,
  MessageSquare,
  Puzzle,
  FileCheck,
  Users,
  Mail,
  Trophy,
  CheckCircle2,
  Lock,
  Clock,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/store/authStore';
import { useGamificationStore } from '@/store/gamificationStore';
import { WORKSPACE_CARD_CLASS } from '@/components/hatch/hatchUiTokens';
import { displayNameFromAuth } from '@/lib/utils/display';
import { getTrainingDashboard } from '@/features/training/api';
import { trainingDashboardQueryKey } from '@/features/training/dashboardQuery';
import { getProgress, type ModuleSummary } from '@/features/hatch-learning/api';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

const REP_PANEL_CLASS = cn(
  WORKSPACE_CARD_CLASS,
  'shadow-[0_18px_42px_-28px_rgba(0,0,0,0.5)] dark:shadow-[0_18px_42px_-28px_rgba(0,0,0,0.72)]',
);

type ModuleMeta = {
  name: string;
  role: string;
  desc: string;
  estimatedMin: number;
  Icon: ComponentType<{ className?: string; style?: CSSProperties }>;
};

type ExtendedStatus = 'completed' | 'active' | 'next' | 'locked';

const MODULE_METAS: ModuleMeta[] = [
  {
    name: 'Company Context',
    role: 'Understand our company, mission, products and market.',
    desc: 'Master the art of gathering company intelligence before you ever pick up the phone. Identify org structure, key triggers, and account signals that give you an edge.',
    estimatedMin: 18,
    Icon: Building2,
  },
  {
    name: 'Your Impact',
    role: 'Understand your role, goals and how you create impact.',
    desc: 'Establish professional presence and articulate your value clearly. Navigate gatekeepers and own your seat at every table you enter.',
    estimatedMin: 22,
    Icon: TrendingUp,
  },
  {
    name: 'Ideal Customer Profile',
    role: 'Learn who we serve best and how we solve their problems.',
    desc: 'Focus your messaging precisely on the Ideal Customer Profile. Hit the right buyer with the right hook at exactly the right moment.',
    estimatedMin: 25,
    Icon: Target,
  },
  {
    name: 'Your Pitch',
    role: 'Craft a compelling pitch that connects and drives interest.',
    desc: 'Ask questions that uncover the real pain beneath the surface. Command the conversation and move past symptoms to business impact.',
    estimatedMin: 28,
    Icon: Mic2,
  },
  {
    name: 'Discovery Questions',
    role: 'Ask the right questions to uncover real needs and priorities.',
    desc: 'Weigh the facts objectively. Decide if an account is worth your time — or if you must disqualify and move on.',
    estimatedMin: 30,
    Icon: MessageSquare,
  },
  {
    name: 'Solution Mapping',
    role: 'Position our solutions as the answer to their problems.',
    desc: 'Deflect hesitation with confidence. Isolate objections, validate concerns, and reframe them as reasons to move forward.',
    estimatedMin: 24,
    Icon: Puzzle,
  },
  {
    name: 'Closing Strategy',
    role: 'Learn proven techniques to close with confidence.',
    desc: 'Map the buying committee, identify internal champions, and know exactly when to push hard — or strategically pull back.',
    estimatedMin: 26,
    Icon: FileCheck,
  },
  {
    name: 'Building Rapport',
    role: 'Build trust and strong relationships that open doors.',
    desc: 'Defend margins and master the trade-off. Create win-win scenarios without giving away the farm.',
    estimatedMin: 20,
    Icon: Users,
  },
  {
    name: 'Follow Up',
    role: 'Stay top of mind and move conversations forward.',
    desc: 'Drive urgency and get the signature. Create clear mutual action plans and bring the deal home.',
    estimatedMin: 16,
    Icon: Mail,
  },
  {
    name: 'Conversation Arena',
    role: 'Put it together in a realistic AI-powered sales conversation.',
    desc: 'You own the full cycle. Step into any high-stakes conversation, set up a seamless CS handoff, and prime accounts for expansion.',
    estimatedMin: 35,
    Icon: Trophy,
  },
];

/* ─── HELPERS ──────────────────────────────────────────────────────── */

function moduleArtStyle(status: ExtendedStatus): CSSProperties {
  if (status === 'active') {
    return {
      background:
        'linear-gradient(148deg, color-mix(in oklab, var(--blue-p) 38%, var(--s3)) 0%, color-mix(in oklab, var(--blue) 62%, var(--s2)) 44%, color-mix(in oklab, var(--blue-h) 48%, var(--s3)) 100%)',
    };
  }
  if (status === 'completed') {
    return {
      background:
        'linear-gradient(148deg, color-mix(in oklab, var(--g) 34%, var(--s3)) 0%, color-mix(in oklab, var(--g) 58%, var(--s2)) 44%, color-mix(in oklab, var(--g) 46%, var(--s3)) 100%)',
    };
  }
  return {
    background:
      'linear-gradient(145deg, color-mix(in oklab, var(--t1) 12%, var(--s3)) 0%, color-mix(in oklab, var(--t3) 22%, var(--s2)) 100%)',
  };
}

function moduleArtIconStyle(status: ExtendedStatus): CSSProperties {
  if (status === 'active' || status === 'completed') {
    return { color: 'rgba(255,255,255,0.94)', strokeWidth: 1.5 };
  }
  return { color: 'color-mix(in oklab, var(--t2) 70%, var(--t1))', strokeWidth: 1.5 };
}

/* ─── MASTERY RING ─────────────────────────────────────────────────── */

function MasteryRing({ percent }: { percent: number }) {
  const uid = useId().replace(/:/g, '');
  const gradId = `rep-mastery-ring-${uid}`;
  const safePercent = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div className="flex flex-col items-center gap-2.5">
      <div className="relative flex h-[126px] w-[156px] shrink-0 items-end justify-center">
        <svg className="absolute inset-0" width="156" height="126" viewBox="0 0 156 126" aria-hidden>
          <path
            d="M 18 108 A 60 60 0 0 1 138 108"
            fill="none"
            stroke="color-mix(in oklab, var(--t3) 42%, var(--s2))"
            strokeWidth="11"
            strokeLinecap="round"
            pathLength={100}
          />
          <path
            d="M 18 108 A 60 60 0 0 1 138 108"
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth="11"
            strokeDasharray={`${safePercent} 100`}
            strokeLinecap="round"
            pathLength={100}
          />
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="var(--blue-p, #60a5fa)" />
              <stop offset="100%" stopColor="var(--blue-h, #2563eb)" />
            </linearGradient>
          </defs>
        </svg>
        <div className="relative z-10 mb-1 flex items-center justify-center">
          <span className="text-[30px] font-bold tabular-nums leading-none tracking-tight text-[color:var(--t1)]">
            {safePercent}
            <span className="text-[13px] font-semibold text-[color:var(--t2)]">%</span>
          </span>
        </div>
      </div>
      <p className="max-w-[12rem] text-center text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
        Overall mastery
      </p>
    </div>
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
  const { Icon } = meta;
  const isLocked = status === 'locked';
  const isCompleted = status === 'completed';
  const isActive = status === 'active';

  const progressPct =
    mod && mod.blocks_total > 0
      ? Math.round((mod.blocks_completed / mod.blocks_total) * 100)
      : isCompleted
        ? 100
        : 0;

  const ctaLabel = isCompleted
    ? 'Review module'
    : isActive
      ? 'Resume module'
      : isLocked
        ? 'Locked'
        : 'Start module';

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-6 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex w-full max-w-[480px] flex-col overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] shadow-[0_24px_64px_rgba(0,0,0,0.85)]"
      >
        <div className="relative h-[180px] overflow-hidden" style={moduleArtStyle(status)}>
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.06]"
            style={{
              backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.55) 1px, transparent 0)',
              backgroundSize: '22px 22px',
            }}
            aria-hidden
          />
          <Icon
            className="absolute left-1/2 top-1/2 h-16 w-16 -translate-x-1/2 -translate-y-1/2"
            style={moduleArtIconStyle(status)}
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(to bottom, transparent 32%, color-mix(in oklab, var(--s2) 96%, transparent) 100%)',
            }}
          />
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)]/90 text-[color:var(--t2)] backdrop-blur-sm transition-colors hover:border-[color:var(--bb)] hover:text-[color:var(--t1)]"
          >
            <X size={15} />
          </button>
          <div className="absolute bottom-0 left-0 right-0 px-6 pb-5">
            <p className="mb-1 font-mono text-[10px] uppercase tracking-widest text-[color:var(--t2)]">
              Module {String(skillIdx + 1).padStart(2, '0')}
              {' · '}
              {meta.estimatedMin} min
            </p>
            <h2 className="text-[22px] font-bold leading-tight tracking-[-0.025em] text-[color:var(--t1)]">
              {meta.name}
            </h2>
            <p className="mt-0.5 text-[13px] text-[color:var(--t2)]">{meta.role}</p>
          </div>
        </div>

        <div className="p-6">
          {(isActive || isCompleted) && (
            <div className="mb-5">
              <div className="mb-1.5 flex items-baseline justify-between">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">
                  Progress
                </p>
                <p className="font-mono text-[11px] tabular-nums text-[color:var(--t2)]">
                  {progressPct}%{mod ? ` · ${mod.blocks_completed}/${mod.blocks_total} blocks` : ''}
                </p>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[color:var(--s3)] ring-1 ring-[color:var(--line2)]">
                <div
                  className="h-full rounded-full transition-all duration-700"
                  style={{
                    width: `${progressPct}%`,
                    backgroundColor: isCompleted ? 'var(--g)' : 'var(--blue)',
                  }}
                />
              </div>
            </div>
          )}

          <p className="mb-5 text-[13px] leading-relaxed text-[color:var(--t2)]">{meta.desc}</p>

          <button
            type="button"
            onClick={onEnter}
            disabled={isLocked}
            className={cn(
              'flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-[13px] font-bold transition-all',
              isLocked
                ? 'cursor-not-allowed bg-[color:var(--s3)] text-[color:var(--t3)]'
                : 'bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)]',
            )}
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

/* ─── COMPACT MODULE CARD ──────────────────────────────────────────── */

function ModuleCard({
  index,
  status,
  mod,
  onClick,
}: {
  index: number;
  status: ExtendedStatus;
  mod?: ModuleSummary;
  onClick: () => void;
}) {
  const meta = MODULE_METAS[Math.min(index, MODULE_METAS.length - 1)];
  const { Icon } = meta;
  const isLocked = status === 'locked';
  const isActive = status === 'active';
  const isCompleted = status === 'completed';

  const progressPct =
    mod && mod.blocks_total > 0
      ? Math.round((mod.blocks_completed / mod.blocks_total) * 100)
      : isCompleted
        ? 100
        : 0;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isLocked}
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-xl border bg-[color:var(--s1)] text-left transition-all',
        'border-[color:var(--line2)]',
        !isLocked && 'hover:border-[color:var(--bb)] hover:-translate-y-0.5',
        isLocked && 'cursor-default opacity-55',
        isActive && 'ring-1 ring-[color:var(--bb)]',
      )}
    >
      {/* Art band — short, ~92px */}
      <div className="relative h-[92px] w-full shrink-0 overflow-hidden" style={moduleArtStyle(status)}>
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.55) 1px, transparent 0)',
            backgroundSize: '14px 14px',
          }}
          aria-hidden
        />
        <span
          className="absolute left-3 top-2.5 font-mono text-[10px] font-bold tracking-[0.18em]"
          style={{
            color:
              isActive || isCompleted
                ? 'rgba(255,255,255,0.55)'
                : 'color-mix(in oklab, var(--t3) 80%, transparent)',
          }}
        >
          {String(index + 1).padStart(2, '0')}
        </span>

        {/* Status pill (top-right) */}
        <div className="absolute right-2.5 top-2.5">
          {isCompleted ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-black/30 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-white backdrop-blur-sm">
              <CheckCircle2 className="h-2.5 w-2.5" strokeWidth={2.5} />
              Done
            </span>
          ) : isActive ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-black/30 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-white backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-white" />
              Current
            </span>
          ) : isLocked ? (
            <span className="inline-flex items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)]/80 p-1 backdrop-blur-sm">
              <Lock className="h-2.5 w-2.5 text-[color:var(--t3)]" strokeWidth={2} />
            </span>
          ) : null}
        </div>

        <Icon
          className="absolute left-1/2 top-1/2 h-9 w-9 -translate-x-1/2 -translate-y-1/2 transition-transform duration-300 ease-out group-hover:scale-110"
          style={moduleArtIconStyle(status)}
        />
      </div>

      {/* Body */}
      <div className="flex min-h-[112px] flex-1 flex-col justify-between gap-2 p-3.5">
        <div>
          <p
            className={cn(
              'line-clamp-1 text-[13px] font-semibold tracking-[-0.015em]',
              isLocked ? 'text-[color:var(--t2)]' : 'text-[color:var(--t1)]',
            )}
          >
            {meta.name}
          </p>
          <p className="mt-1 line-clamp-2 text-[11.5px] leading-snug text-[color:var(--t2)]">
            {meta.role}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 font-mono text-[10px] tabular-nums text-[color:var(--t3)]">
            <Clock className="h-3 w-3" strokeWidth={1.8} />
            {meta.estimatedMin}m
          </span>
          {isCompleted || isActive ? (
            <div className="flex items-center gap-1.5">
              <div className="h-[3px] w-14 overflow-hidden rounded-full bg-[color:var(--s3)]">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${progressPct}%`,
                    backgroundColor: isCompleted ? 'var(--g)' : 'var(--blue)',
                  }}
                />
              </div>
              <span className="font-mono text-[9.5px] tabular-nums text-[color:var(--t3)]">
                {progressPct}%
              </span>
            </div>
          ) : (
            <span className="text-[10px] text-[color:var(--t3)]">{isLocked ? 'Locked' : 'Up next'}</span>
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
  const proficiencyPercent =
    typeof learnProgress?.progress_percent === 'number'
      ? Math.max(0, Math.min(100, learnProgress.progress_percent))
      : 0;

  const allModules = useMemo(() => learnProgress?.modules ?? [], [learnProgress?.modules]);
  const nextModuleId = useMemo(
    () => allModules.find((m: ModuleSummary) => m.progress_status !== 'completed')?.id,
    [allModules],
  );
  const recommendedModule = useMemo(
    () => allModules.find((m: ModuleSummary) => m.id === nextModuleId) ?? allModules[0] ?? null,
    [allModules, nextModuleId],
  );
  const safeActiveIndex = Math.max(0, allModules.findIndex((m: ModuleSummary) => m.id === nextModuleId));
  const completedCount = allModules.filter((m: ModuleSummary) => m.progress_status === 'completed').length;
  const overallPct = Math.round((completedCount / MODULE_METAS.length) * 100);

  useEffect(() => {
    const h = new Date().getHours();
    setTimeGreeting(
      h >= 5 && h < 12 ? 'Good morning'
        : h >= 12 && h < 17 ? 'Good afternoon'
        : h >= 17 && h < 21 ? 'Good evening'
        : 'Welcome',
    );
  }, []);

  function resolveStatus(index: number): ExtendedStatus {
    const mod = allModules[index];
    if (!mod) {
      if (index < safeActiveIndex) return 'completed';
      if (index === safeActiveIndex) return 'active';
      return 'locked';
    }
    if (mod.progress_status === 'completed') return 'completed';
    if (mod.id === nextModuleId) return 'active';
    return 'locked';
  }

  const activeMeta = MODULE_METAS[Math.min(safeActiveIndex, MODULE_METAS.length - 1)];
  const ActiveIcon = activeMeta.Icon;
  const activeMod = allModules[safeActiveIndex];
  const activeProgressPct =
    activeMod && activeMod.blocks_total > 0
      ? Math.round((activeMod.blocks_completed / activeMod.blocks_total) * 100)
      : 0;

  if (!authInitialized)
    return <Skeleton className="h-[min(560px,70vh)] w-full rounded-xl bg-[color:var(--s2)]" />;

  return (
    <div
      className={cn(
        'flex flex-col antialiased [font-family:var(--font-inter),system-ui,sans-serif]',
        'bg-[color:var(--bg)] text-[13px] leading-normal text-[color:var(--t1)] tracking-[-0.01em]',
        layout === 'hatch' ? 'min-h-0 flex-1 overflow-y-auto' : 'min-h-screen overflow-y-auto',
      )}
    >
      {/* ── HEADER ── */}
      <header className="flex shrink-0 items-start justify-between gap-4 bg-[color:var(--bg)] px-7 pb-6 pt-7">
        <div className="min-w-0 flex-1">
          <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
            Sales Rep
          </p>
          <h1 className="mb-2 text-[clamp(1.375rem,4vw,1.875rem)] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
            {timeGreeting}{firstName ? `, ${firstName}` : ''}
          </h1>
          <p className="max-w-[min(100%,52ch)] text-[13px] font-normal leading-snug tracking-[-0.01em] text-[color:var(--t2)]">
            Sharpen skills and close more deals.
          </p>
        </div>
        <button
          type="button"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] shadow-sm transition-colors hover:border-[color:var(--bb)] hover:text-[color:var(--t1)]"
          aria-label="Notifications"
        >
          <Bell className="h-4 w-4" />
        </button>
      </header>

      <div className="mx-auto flex w-full max-w-[min(100%,92rem)] flex-col gap-6 px-7 pb-10 pt-0 xl:flex-row xl:items-start xl:gap-8">
        {/* ── MAIN COLUMN ── */}
        <div className="flex min-w-0 flex-1 flex-col gap-6">

          {/* ── SLIM RESUME BAR ── */}
          {recommendedModule && (
            <div
              className={cn(
                'flex items-center gap-4 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3',
                'shadow-[0_8px_24px_-18px_rgba(0,0,0,0.5)]',
              )}
            >
              <div
                className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg ring-1 ring-[color:var(--line2)]"
                style={moduleArtStyle('active')}
              >
                <ActiveIcon className="h-5 w-5" style={moduleArtIconStyle('active')} />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[color:var(--blue)]">
                    Resume
                  </p>
                  <p className="truncate text-[13.5px] font-semibold tracking-[-0.015em] text-[color:var(--t1)]">
                    {activeMeta.name}
                  </p>
                  <span className="font-mono text-[10.5px] tabular-nums text-[color:var(--t3)]">
                    · {activeProgressPct}% complete
                  </span>
                </div>
                <div className="mt-1.5 h-[3px] w-full max-w-md overflow-hidden rounded-full bg-[color:var(--s3)] ring-1 ring-[color:var(--line2)]">
                  <div
                    className="h-full rounded-full bg-[color:var(--blue)] transition-all duration-500"
                    style={{ width: `${activeProgressPct}%` }}
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => router.push(`/hatch/learn/modules/${recommendedModule.id}`)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3.5 py-2 text-[12.5px] font-bold text-white transition-colors hover:bg-[color:var(--blue-h)]"
              >
                Resume
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* ── MODULE GRID HEADER ── */}
          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
                  Your training path
                </p>
                <h2 className="mt-0.5 text-[18px] font-semibold tracking-[-0.025em] text-[color:var(--t1)]">
                  Modules and milestones
                </h2>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-[12px] tabular-nums text-[color:var(--t3)]">
                  {completedCount} of {MODULE_METAS.length} complete · {overallPct}%
                </span>
                <button
                  type="button"
                  onClick={() => router.push('/hatch/learn')}
                  className="text-[12px] font-semibold text-[color:var(--blue)] transition-colors hover:text-[color:var(--blue-h)]"
                >
                  View all
                </button>
              </div>
            </div>

            <div className="h-1 w-full overflow-hidden rounded-full bg-[color:var(--s3)] ring-1 ring-[color:var(--line2)]">
              <div
                className="h-full rounded-full bg-[color:var(--blue)] transition-all duration-700"
                style={{ width: `${overallPct}%` }}
              />
            </div>
          </section>

          {/* ── COMPACT 4-WIDE GRID ── */}
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {MODULE_METAS.map((_, i) => (
              <ModuleCard
                key={i}
                index={i}
                status={resolveStatus(i)}
                mod={allModules[i]}
                onClick={() => setSelectedModuleIdx(i)}
              />
            ))}
          </section>
        </div>

        {/* ── SIDEBAR (mastery + AI coach only) ── */}
        <div className="hidden w-[min(100%,300px)] shrink-0 flex-col gap-4 xl:flex">
          <div className={cn(REP_PANEL_CLASS, 'p-5')}>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
                  Performance
                </p>
                <p className="mt-0.5 text-[12px] leading-snug text-[color:var(--t2)]">
                  Course proficiency
                </p>
              </div>
              <button
                type="button"
                onClick={() => router.push('/hatch/learn/analytics')}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[color:var(--blue)] transition-colors hover:text-[color:var(--blue-h)]"
              >
                Analytics <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex flex-col items-center">
              <MasteryRing percent={proficiencyPercent} />
            </div>
            <div className="mt-4 border-t border-[color:var(--line2)] pt-3">
              <p className="text-[10px] text-[color:var(--t3)]">
                Based on {summary?.total_sessions || 0} practice sessions
              </p>
            </div>
          </div>

          <div className={cn(REP_PANEL_CLASS, 'p-5')}>
            <div className="mb-3 flex items-center gap-2">
              <Zap className="h-4 w-4 text-[color:var(--blue)]" />
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
                AI coach
              </p>
            </div>
            <p className="mb-0.5 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
              Focus area
            </p>
            <h3 className="mb-2 text-[15px] font-bold text-[color:var(--t1)]">Discovery questions</h3>
            <p className="mb-4 text-[12px] leading-relaxed text-[color:var(--t2)]">
              You&apos;re improving — try more follow-up and deep-dive questions.
            </p>
            <div className="border-t border-[color:var(--line2)] pt-3">
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  className="flex w-full items-center gap-3 rounded-lg border border-[color:var(--line2)] bg-[color:var(--blue)]/12 p-3 text-[color:var(--t1)] transition-colors hover:border-[color:var(--bb)] hover:bg-[color:var(--blue)]/18"
                  onClick={() => router.push('/hatch/learn/history')}
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[color:var(--s3)] text-[color:var(--blue)] ring-1 ring-[color:var(--line2)]">
                    <Play className="h-3.5 w-3.5" />
                  </div>
                  <span className="flex-1 text-left text-[12px] font-semibold">Start session</span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[color:var(--t3)]" />
                </button>
                <button
                  type="button"
                  className="flex w-full items-center gap-3 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] p-3 transition-colors hover:border-[color:var(--bb)]"
                  onClick={() => router.push('/hatch/learn/training')}
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[color:var(--s3)] text-[color:var(--blue)] ring-1 ring-[color:var(--line2)]">
                    <MessageSquare className="h-3.5 w-3.5" />
                  </div>
                  <span className="flex-1 text-left text-[12px] font-medium text-[color:var(--t1)]">
                    Ask a question
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[color:var(--t3)]" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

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