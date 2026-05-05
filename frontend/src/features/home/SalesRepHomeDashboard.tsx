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
  Lock,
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

/** Match /workspace enterprise slabs: `--s3` cards on `--bg` canvas (see `WORKSPACE_CARD_CLASS`). */
const REP_PANEL_CLASS = cn(
  WORKSPACE_CARD_CLASS,
  'shadow-[0_18px_42px_-28px_rgba(0,0,0,0.5)] dark:shadow-[0_18px_42px_-28px_rgba(0,0,0,0.72)]',
);

const REP_SECTION_LABEL = 'text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]';

/* ─────────────────────────────────────────────────────────────────────
   MODULE METADATA — Lucide icons on status gradients (enterprise, non-illustrative)
───────────────────────────────────────────────────────────────────── */

type ModuleMeta = {
  name: string;
  role: string;
  desc: string;
  Icon: ComponentType<{ className?: string; style?: CSSProperties }>;
};

const MODULE_METAS: ModuleMeta[] = [
  {
    name: 'Company Context',
    role: 'Understand our company, mission, products and market.',
    desc: 'Master the art of gathering company intelligence before you ever pick up the phone. Identify org structure, key triggers, and account signals that give you an edge.',
    Icon: Building2,
  },
  {
    name: 'Your Impact',
    role: 'Understand your role, goals and how you create impact.',
    desc: 'Establish professional presence and articulate your value clearly. Navigate gatekeepers and own your seat at every table you enter.',
    Icon: TrendingUp,
  },
  {
    name: 'Ideal Customer Profile (ICP)',
    role: 'Learn who we serve best and how we solve their problems.',
    desc: 'Focus your messaging precisely on the Ideal Customer Profile. Hit the right buyer with the right hook at exactly the right moment.',
    Icon: Target,
  },
  {
    name: 'Your Pitch',
    role: 'Craft a compelling pitch that connects and drives interest.',
    desc: 'Ask questions that uncover the real pain beneath the surface. Command the conversation and move past symptoms to business impact.',
    Icon: Mic2,
  },
  {
    name: 'Discovery Questions',
    role: 'Ask the right questions to uncover real needs and priorities.',
    desc: 'Weigh the facts objectively. Decide if an account is worth your time — or if you must disqualify and move on.',
    Icon: MessageSquare,
  },
  {
    name: 'Solution Mapping (Pain Killers)',
    role: 'Position our solutions as the answer to their problems.',
    desc: 'Deflect hesitation with confidence. Isolate objections, validate concerns, and reframe them as reasons to move forward.',
    Icon: Puzzle,
  },
  {
    name: 'Closing Strategy',
    role: 'Learn proven techniques to close with confidence.',
    desc: 'Map the buying committee, identify internal champions, and know exactly when to push hard — or strategically pull back.',
    Icon: FileCheck,
  },
  {
    name: 'Building Rapport',
    role: 'Build trust and strong relationships that open doors.',
    desc: 'Defend margins and master the trade-off. Create win-win scenarios without giving away the farm.',
    Icon: Users,
  },
  {
    name: 'Follow Up',
    role: 'Stay top of mind and move conversations forward.',
    desc: 'Drive urgency and get the signature. Create clear mutual action plans and bring the deal home.',
    Icon: Mail,
  },
  {
    name: 'Conversation Arena',
    role: 'Put everything together in a realistic AI-powered sales conversation.',
    desc: 'You own the full cycle. Step into any high-stakes conversation, set up a seamless CS handoff, and prime accounts for expansion.',
    Icon: Trophy,
  },
];

type ExtendedStatus = 'completed' | 'active' | 'next' | 'locked';

function moduleHeroStyle(status: ExtendedStatus): CSSProperties {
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
      'linear-gradient(145deg, color-mix(in oklab, var(--t1) 14%, var(--s3)) 0%, color-mix(in oklab, var(--t3) 28%, var(--s2)) 100%)',
  };
}

function moduleHeroIconStyle(status: ExtendedStatus): CSSProperties {
  if (status === 'active' || status === 'completed') {
    return {
      color: 'rgba(255,255,255,0.9)',
      strokeWidth: 1.5,
    };
  }
  return {
    color: 'color-mix(in oklab, var(--t2) 75%, var(--t1))',
    strokeWidth: 1.5,
  };
}

function moduleHeroNumColor(status: ExtendedStatus): string {
  if (status === 'active' || status === 'completed') return 'rgba(255,255,255,0.42)';
  return 'color-mix(in oklab, var(--t3) 80%, transparent)';
}

function ModuleHeroVisual({
  index,
  status,
  className,
  iconClassName,
  showIndex = true,
}: {
  index: number;
  status: ExtendedStatus;
  className?: string;
  iconClassName?: string;
  showIndex?: boolean;
}) {
  const meta = MODULE_METAS[Math.min(index, MODULE_METAS.length - 1)];
  const { Icon } = meta;
  const vivid = status === 'active' || status === 'completed';

  return (
    <div
      className={cn('relative flex items-center justify-center overflow-hidden', className)}
      style={moduleHeroStyle(status)}
    >
      <div
        className={cn(
          'pointer-events-none absolute inset-0',
          vivid ? 'opacity-[0.055]' : 'opacity-[0.085]',
        )}
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.55) 1px, transparent 0)',
          backgroundSize: '22px 22px',
        }}
        aria-hidden
      />
      <div
        className={cn(
          'pointer-events-none absolute inset-0 bg-gradient-to-br via-transparent',
          vivid ? 'from-white/[0.12] to-black/10' : 'from-white/[0.06] to-black/20',
        )}
        aria-hidden
      />
      {showIndex ? (
        <span
          className="absolute left-3 top-2.5 font-mono text-[10px] font-bold tracking-widest"
          style={{ color: moduleHeroNumColor(status) }}
        >
          {String(index + 1).padStart(2, '0')}
        </span>
      ) : null}
      <Icon
        className={cn(
          'relative z-[1] transition-transform duration-300 ease-out group-hover:scale-110',
          iconClassName ?? 'h-11 w-11 sm:h-12 sm:w-12',
        )}
        style={moduleHeroIconStyle(status)}
      />
    </div>
  );
}

function dossierHeroStatus(mod?: ModuleSummary): ExtendedStatus {
  if (!mod) return 'next';
  if (mod.progress_status === 'completed') return 'completed';
  return 'active';
}

/* ─────────────────────────────────────────────────────────────────────
   MASTERY RING
───────────────────────────────────────────────────────────────────── */

function MasteryRing({ percent }: { percent: number }) {
  const uid = useId().replace(/:/g, '');
  const gradId = `rep-mastery-ring-${uid}`;
  const r = 48;
  const sw = 8;
  const circ = 2 * Math.PI * r;
  const dash = (percent / 100) * circ * 0.75;
  const gap = circ - dash;
  return (
    <div className="flex flex-col items-center gap-2.5">
      <div className="relative flex h-[136px] w-[136px] shrink-0 items-center justify-center">
        <svg
          className="absolute inset-0 text-[color:var(--s3)]"
          width="136"
          height="136"
          viewBox="0 0 148 148"
          aria-hidden
        >
          <circle
            cx="74"
            cy="74"
            r={r}
            fill="none"
            stroke="currentColor"
            strokeWidth={sw}
            strokeDasharray={`${circ * 0.75} ${circ}`}
            strokeLinecap="round"
            transform="rotate(135 74 74)"
          />
          <circle
            cx="74"
            cy="74"
            r={r}
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth={sw}
            strokeDasharray={`${dash} ${gap + circ * 0.25}`}
            strokeLinecap="round"
            transform="rotate(135 74 74)"
          />
        <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#14b8a6" />
              <stop offset="100%" stopColor="var(--blue, #4f8ef7)" />
          </linearGradient>
        </defs>
      </svg>
        <div className="relative z-10 flex h-[72px] w-[72px] items-center justify-center rounded-full">
          <span className="text-[26px] font-bold tabular-nums leading-none tracking-tight text-[color:var(--t1)]">
            {Math.round(percent)}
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

/* ─────────────────────────────────────────────────────────────────────
   MODULE CARD (grid item)
───────────────────────────────────────────────────────────────────── */

function ModuleCard({
  index,
  mod,
  status,
  onClick,
}: {
  index: number;
  mod: ModuleSummary | undefined;
  status: ExtendedStatus;
  onClick: () => void;
}) {
  const meta = MODULE_METAS[Math.min(index, MODULE_METAS.length - 1)];
  const isActive = status === 'active';
  const isLocked = status === 'locked';
  const label = mod?.title?.trim() ? mod.title : meta.name;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isLocked}
      className={cn(
        'group flex h-full min-h-[220px] flex-col overflow-hidden rounded-2xl border text-left transition-all duration-200',
        'border-[color:var(--line2)] bg-[color:var(--bg)] shadow-[0_12px_40px_-28px_rgba(0,0,0,0.55)]',
        isActive &&
          'border-[color:var(--bb)] ring-1 ring-[color:var(--bb)] shadow-[0_16px_44px_-24px_color-mix(in_oklab,var(--blue)_40%,transparent)]',
        isLocked && 'cursor-not-allowed opacity-[0.48] saturate-[0.8]',
        !isLocked && !isActive && 'hover:border-[color:var(--line2)] hover:shadow-[0_18px_48px_-26px_rgba(0,0,0,0.65)]',
      )}
    >
      <div className="relative aspect-[5/6] w-full shrink-0 overflow-hidden bg-[color:var(--bg)]">
        <ModuleHeroVisual
          index={index}
          status={status}
          className="absolute inset-0 h-full w-full transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/10"
          aria-hidden
        />
        {isLocked ? (
          <div
            className="pointer-events-none absolute right-2 top-2 z-[2] flex h-8 w-8 items-center justify-center rounded-[10px] border border-white/20 bg-black/55 text-white/95 shadow-sm backdrop-blur-sm"
            aria-hidden
          >
            <Lock className="h-4 w-4" strokeWidth={2.25} />
          </div>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col justify-center border-t border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-4">
        <p
          className={cn(
            'text-[13px] font-bold leading-snug tracking-[-0.02em]',
            isLocked ? 'text-[color:var(--t3)]' : 'text-[color:var(--t1)]',
          )}
        >
          <span className="tabular-nums text-[color:var(--t2)]">{String(index + 1).padStart(2, '0')}</span>
          <span className="text-[color:var(--line2)]"> — </span>
          <span>{label}</span>
        </p>
      </div>
    </button>
  );
}

/* ─────────────────────────────────────────────────────────────────────
   DOSSIER MODAL
───────────────────────────────────────────────────────────────────── */

function DossierModal({
  mod,
  skillIdx,
  onClose,
  onEnter,
}: {
  mod?: ModuleSummary;
  skillIdx: number;
  onClose: () => void;
  onEnter: () => void;
}) {
  const meta = MODULE_METAS[Math.min(skillIdx, MODULE_METAS.length - 1)];
  const heroStatus = dossierHeroStatus(mod);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-6 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex w-full max-w-[480px] flex-col overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] shadow-[0_24px_64px_rgba(0,0,0,0.85)]"
      >
        <div className="relative overflow-hidden" style={{ height: 200 }}>
          <ModuleHeroVisual
            index={skillIdx}
            status={heroStatus}
            showIndex={false}
            iconClassName="h-14 w-14 sm:h-16 sm:w-16"
            className="absolute inset-0 h-full w-full"
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(to bottom, transparent 28%, color-mix(in oklab, var(--s2) 94%, transparent) 100%)',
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
            </p>
            <h2 className="text-[22px] font-bold leading-tight text-[color:var(--t1)]">{meta.name}</h2>
            <p className="text-[13px] text-[color:var(--t2)]">{meta.role}</p>
          </div>
        </div>
        <div className="p-6">
          <div className="mb-6 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
            <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">{meta.desc}</p>
          </div>
          <button
            type="button"
            onClick={onEnter}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[color:var(--blue)] px-4 py-3.5 text-[14px] font-bold text-white transition-all hover:bg-[color:var(--blue-h)]"
          >
            Initiate Training <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────
   MAIN DASHBOARD
───────────────────────────────────────────────────────────────────── */

export function SalesRepHomeDashboard({ layout = 'home' }: { layout?: 'home' | 'hatch' } = {}) {
  const router = useRouter();
  const { user, profile, session, initialized: authInitialized } = useAuthStore();
  const [timeGreeting, setTimeGreeting] = useState('Welcome');
  const [selectedModuleIdx, setSelectedModuleIdx] = useState<number | null>(null);
  const [carouselIndex, setCarouselIndex] = useState(0);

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
  const activeModuleNum = allModules.findIndex((m: ModuleSummary) => m.id === nextModuleId) + 1;
  const completedCount = allModules.filter((m: ModuleSummary) => m.progress_status === 'completed').length;

  useEffect(() => {
    const h = new Date().getHours();
    setTimeGreeting(
      h >= 5 && h < 12 ? 'Good morning'
        : h >= 12 && h < 17 ? 'Good afternoon'
        : h >= 17 && h < 21 ? 'Good evening'
        : 'Welcome',
    );
  }, []);

  useEffect(() => {
    if (activeModuleNum > 0) setCarouselIndex(activeModuleNum - 1);
  }, [activeModuleNum]);

  const safeActiveIndex = allModules.findIndex((m: ModuleSummary) => m.id === nextModuleId);

  function resolveStatus(index: number): ExtendedStatus {
    const mod = allModules[index];
    if (!mod) {
      if (index < safeActiveIndex) return 'completed';
      if (index === safeActiveIndex) return 'active';
      if (index === safeActiveIndex + 1) return 'next';
      return 'locked';
    }
    if (mod.progress_status === 'completed') return 'completed';
    if (mod.id === nextModuleId) return 'active';
    if (index === safeActiveIndex + 1) return 'next';
    return 'locked';
  }

  const carouselMeta = MODULE_METAS[Math.min(carouselIndex, MODULE_METAS.length - 1)];
  const carouselMod = allModules[carouselIndex];
  const carouselStatus = resolveStatus(carouselIndex);

  const strongCount = completedCount;
  const developingCount = Math.max(0, Math.floor((allModules.length - completedCount) * 0.5));
  const needsWorkCount = Math.max(0, allModules.length - completedCount - developingCount);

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
      <header className="flex shrink-0 items-start justify-between gap-4 bg-[color:var(--bg)] px-7 pb-6 pt-7 antialiased">
        <div className="min-w-0 flex-1">
          <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
            Sales Rep
          </p>
          <h1 className="mb-2 text-[clamp(1.375rem,4vw,1.875rem)] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
            {timeGreeting}
            {firstName ? `, ${firstName}` : ''}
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

      <div className="mx-auto flex w-full max-w-[min(100%,92rem)] flex-col gap-8 px-7 pb-10 pt-0 xl:flex-row xl:items-start xl:gap-10">
        <div className="flex min-w-0 flex-1 flex-col gap-[14px]">
          <section className="min-w-0 shrink-0">
            <div className="mb-2">
              <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
                Continue training
              </p>
              <p className="mt-0.5 text-[13px] font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-[14px]">
                Pick up where you left off
              </p>
            </div>
            <div className={cn('overflow-hidden rounded-2xl', REP_PANEL_CLASS)}>
              <div className="flex min-h-[160px] flex-col sm:min-h-0 lg:flex-row">
                <div className="group relative h-32 w-full shrink-0 overflow-hidden sm:h-40 lg:h-auto lg:min-h-[180px] lg:w-[min(200px,32%)]">
                  <ModuleHeroVisual
                    index={carouselIndex}
                    status={carouselStatus}
                    showIndex={false}
                    iconClassName="h-12 w-12 sm:h-14 sm:w-14"
                    className="absolute inset-0 h-full w-full transition-transform duration-300 ease-out group-hover:scale-[1.02]"
                  />
                </div>
                <div className="flex min-w-0 flex-1 flex-col justify-between gap-3 p-4 sm:p-5 lg:p-6">
                  <div className="min-w-0">
                    <p className="mb-1 font-mono text-[10px] uppercase tracking-widest text-[color:var(--blue)]">
                      Current module
                    </p>
                    <h2 className="mb-1.5 text-[17px] font-bold leading-snug tracking-[-0.02em] text-[color:var(--t1)] sm:text-[19px]">
                      {carouselMeta.name}
                    </h2>
                    <p className="max-w-[min(100%,56ch)] text-[12px] leading-snug text-[color:var(--t2)] sm:text-[13px]">
                      {carouselMeta.role}
                    </p>
                    <div className="mt-3">
                      {carouselMod && (
                        <>
                          <p className="mb-1.5 text-[11px] font-medium text-[color:var(--t3)]">
                            {carouselMod.progress_status === 'completed'
                              ? '100% complete'
                              : carouselMod.blocks_total > 0
                                ? `${Math.round((carouselMod.blocks_completed / carouselMod.blocks_total) * 100)}% complete`
                                : '0% complete'}
                          </p>
                          <div className="h-2 w-full max-w-md rounded-full bg-[color:var(--s3)] ring-1 ring-[color:var(--line2)]">
                            <div
                              className="h-full rounded-full bg-[color:var(--blue)] transition-all duration-500"
                              style={{
                                width:
                                  carouselMod.progress_status === 'completed'
                                    ? '100%'
                                    : carouselMod.blocks_total > 0
                                      ? `${(carouselMod.blocks_completed / carouselMod.blocks_total) * 100}%`
                                      : '0%',
                              }}
                            />
                          </div>
                        </>
                      )}
                      {!carouselMod && (
                        <>
                          <p className="mb-1.5 text-[11px] font-medium text-[color:var(--t3)]">0% complete</p>
                          <div className="h-2 max-w-md rounded-full bg-[color:var(--s3)] ring-1 ring-[color:var(--line2)]" />
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        router.push(
                          recommendedModule ? `/hatch/learn/modules/${recommendedModule.id}` : '/hatch/learn',
                        )
                      }
                      className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[color:var(--blue)] px-4 py-2.5 text-[12px] font-bold text-white transition-colors hover:bg-[color:var(--blue-h)] sm:w-fit sm:text-[13px]"
                    >
                      Resume module <ArrowRight className="h-4 w-4 shrink-0" />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-0">
                    {MODULE_METAS.map((_, i) => (
                      <button
                        key={i}
                        type="button"
                        aria-label={`Module ${i + 1}`}
                        onClick={() => setCarouselIndex(i)}
                        className={cn(
                          'h-1.5 rounded-full transition-all',
                          carouselIndex === i ? 'w-6 bg-[color:var(--blue)]' : 'w-1.5 bg-[color:var(--line2)]',
                        )}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="min-w-0 pt-2 sm:pt-4">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
                  Your training path
                </p>
                <h2 className="mt-0.5 text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-base">
                  Modules and milestones
                </h2>
                <p className="mt-2 max-w-[min(100%,64ch)] text-[12px] leading-relaxed text-[color:var(--t2)]">
                  Master each area to become a top performer.
                </p>
              </div>
              <button
                type="button"
                onClick={() => router.push('/hatch/learn')}
                className="shrink-0 text-[12px] font-semibold text-[color:var(--blue)] transition-colors hover:text-[color:var(--blue-h)]"
              >
                View all modules
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {MODULE_METAS.map((_, index) => {
                const mod = allModules[index];
                const status = resolveStatus(index);
                return (
                  <ModuleCard
                    key={mod?.id || `mod-${index}`}
                    index={index}
                    mod={mod}
                    status={status}
                    onClick={() => setSelectedModuleIdx(index)}
                  />
                );
              })}
            </div>
          </section>
        </div>

        <div className="hidden w-[min(100%,320px)] shrink-0 flex-col gap-[14px] bg-[color:var(--bg)] px-6 py-7 xl:flex">
          <div className={cn(REP_PANEL_CLASS, 'p-5 sm:p-6')}>
            <div className="mb-4">
              <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
                Performance snapshot
              </p>
              <p className="mt-0.5 text-[13px] leading-snug text-[color:var(--t2)]">
                Course proficiency vs. practice mix
              </p>
            </div>
            <div className="mb-6 flex flex-col items-center">
              <MasteryRing percent={proficiencyPercent} />
            </div>
            <div className="space-y-2.5 mb-4">
              {[
                { label: 'Strong', count: strongCount, color: 'var(--g)' },
                { label: 'Developing', count: developingCount, color: 'var(--a)' },
                { label: 'Needs work', count: needsWorkCount, color: 'var(--r)' },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="text-[12px] text-[color:var(--t2)]">{item.label}</span>
                  </div>
                  <span className="text-[13px] font-bold tabular-nums text-[color:var(--t1)]">{item.count}</span>
                </div>
              ))}
            </div>
            <div className="border-t border-[color:var(--line2)] pt-3">
              <p className="text-[10px] text-[color:var(--t3)]">
                Based on {summary?.total_sessions || 0} practice sessions
              </p>
            </div>
          </div>

          <div className={cn(REP_PANEL_CLASS, 'p-5')}>
            <div className="mb-3 flex items-center gap-2">
              <Zap className="h-4 w-4 text-[color:var(--blue)]" />
              <p className={REP_SECTION_LABEL}>AI coach</p>
            </div>
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
              Focus area
            </p>
            <h3 className="mb-2 text-[15px] font-bold text-[color:var(--t1)]">Discovery questions</h3>
            <p className="mb-4 text-[12px] leading-relaxed text-[color:var(--t2)]">
              You&apos;re improving — try more follow-up and deep-dive questions.
            </p>
            <div className="border-t border-[color:var(--line2)] pt-3">
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                Recommended
              </p>
              <button
                type="button"
                className="flex w-full items-center gap-3 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] p-3 transition-colors hover:border-[color:var(--bb)]"
                onClick={() => router.push('/hatch/learn/history')}
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[color:var(--s3)] text-[color:var(--blue)] ring-1 ring-[color:var(--line2)]">
                  <Play className="h-3.5 w-3.5" />
                </div>
                <span className="flex-1 text-left text-[12px] text-[color:var(--t1)]">
                  Practice a discovery conversation
                </span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[color:var(--t3)]" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {selectedModuleIdx !== null && (
        <DossierModal
          mod={allModules[selectedModuleIdx]}
          skillIdx={selectedModuleIdx}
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