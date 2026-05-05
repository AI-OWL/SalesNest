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
  Bell, X, ArrowRight, Zap, Lock,
  ChevronRight, Play,
  Building2, TrendingUp, Target, Mic2,
  MessageSquare, Puzzle, FileCheck, Users,
  Mail, Trophy,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/store/authStore';
import { useGamificationStore } from '@/store/gamificationStore';
import { WORKSPACE_CARD_CLASS } from '@/components/hatch/hatchUiTokens';
import { displayNameFromAuth } from '@/lib/utils/display';
import { getProgress, type ModuleSummary } from '@/features/hatch-learning/api';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

const REP_PANEL_CLASS = cn(
  WORKSPACE_CARD_CLASS,
  'shadow-[0_18px_42px_-28px_rgba(0,0,0,0.5)] dark:shadow-[0_18px_42px_-28px_rgba(0,0,0,0.72)]',
);

const REP_SECTION_LABEL =
  'text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]';

/* ─────────────────────────────────────────────────────────────────────
   MODULE DEFINITIONS
   Each module has a gradient background + a single Lucide icon.
   Clean, B2B-appropriate, zero external assets.
───────────────────────────────────────────────────────────────────── */

type ModuleScene = {
  name: string;
  role: string;
  desc: string;
  Icon: ComponentType<{ className?: string; style?: CSSProperties }>;
};

type ExtendedStatus = 'completed' | 'active' | 'next' | 'locked';

const MODULE_SCENES: ModuleScene[] = [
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
    name: 'Solution Mapping',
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

function moduleHeroStyle(status: ExtendedStatus): CSSProperties {
  if (status === 'active') {
    return {
      background:
        'linear-gradient(145deg, var(--blue-p) 0%, var(--blue) 52%, var(--blue-h) 100%)',
    };
  }
  if (status === 'completed') {
    return {
      background:
        'linear-gradient(145deg, color-mix(in oklab, var(--g) 55%, #14532d) 0%, var(--g) 100%)',
    };
  }
  return {
    background:
      'linear-gradient(145deg, color-mix(in oklab, var(--t1) 14%, var(--s3)) 0%, color-mix(in oklab, var(--t3) 28%, var(--s2)) 100%)',
  };
}

function moduleHeroIconStyle(status: ExtendedStatus): CSSProperties {
  const vivid = status === 'active' || status === 'completed';
  return {
    color: vivid ? 'rgba(255,255,255,0.92)' : 'color-mix(in oklab, var(--t2) 75%, var(--t1))',
    strokeWidth: 1.5,
  };
}

function moduleHeroNumColor(status: ExtendedStatus): string {
  if (status === 'active' || status === 'completed') return 'rgba(255,255,255,0.38)';
  return 'color-mix(in oklab, var(--t3) 80%, transparent)';
}

/* ─────────────────────────────────────────────────────────────────────
   MODULE THUMBNAIL
   Gradient background + centred Lucide icon + module number.
───────────────────────────────────────────────────────────────────── */

function ModuleThumbnail({
  index,
  status,
  className,
}: {
  index: number;
  status: ExtendedStatus;
  className?: string;
}) {
  const scene = MODULE_SCENES[Math.min(index, MODULE_SCENES.length - 1)];
  const { Icon } = scene;

  return (
    <div
      className={cn('relative flex items-center justify-center', className)}
      style={moduleHeroStyle(status)}
    >
      <span
        className="absolute left-3 top-2.5 font-mono text-[10px] font-bold tracking-widest"
        style={{ color: moduleHeroNumColor(status) }}
      >
        {String(index + 1).padStart(2, '0')}
      </span>

      <Icon
        className="h-9 w-9 transition-transform duration-300 ease-out group-hover:scale-110"
        style={moduleHeroIconStyle(status)}
      />
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────
   PERFORMANCE SNAPSHOT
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
    <div className="relative flex h-[132px] w-[132px] shrink-0 items-center justify-center">
      <svg
        className="absolute inset-0 text-[color:var(--s3)]"
        width="132"
        height="132"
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
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--blue, #4f8ef7)" />
            <stop offset="100%" stopColor="var(--g, #30d158)" />
          </linearGradient>
        </defs>
      </svg>
      <div
        className="relative z-10 flex h-[76px] w-[76px] flex-col items-center justify-center rounded-full bg-[color:var(--s1)] shadow-[inset_0_1px_0_color-mix(in_oklab,var(--t1)_6%,transparent)] ring-1 ring-[color:var(--line2)]"
        aria-label={`Course progress ${Math.round(percent)} percent`}
      >
        <span className="text-[24px] font-bold tabular-nums leading-none tracking-tight text-[color:var(--t1)]">
          {Math.round(percent)}
          <span className="text-[12px] font-semibold text-[color:var(--t2)]">%</span>
        </span>
      </div>
    </div>
  );
}

function PerformanceSnapshot({
  proficiencyPercent,
  modulesComplete,
  modulesInProgress,
  modulesUpcoming,
  moduleTotal,
}: {
  proficiencyPercent: number;
  modulesComplete: number;
  modulesInProgress: number;
  modulesUpcoming: number;
  moduleTotal: number;
}) {
  const denom = Math.max(
    modulesComplete + modulesInProgress + modulesUpcoming,
    moduleTotal,
    1,
  );
  const wComplete = (modulesComplete / denom) * 100;
  const wProgress = (modulesInProgress / denom) * 100;
  const wUpcoming = (modulesUpcoming / denom) * 100;

  const legend = [
    {
      key: 'done',
      label: 'Completed',
      count: modulesComplete,
      dotClass: 'bg-[color:var(--g)] ring-2 ring-[color:color-mix(in_oklab,var(--g)_35%,transparent)]',
    },
    {
      key: 'prog',
      label: 'In progress',
      count: modulesInProgress,
      dotClass: 'bg-[color:var(--blue)] ring-2 ring-[color:color-mix(in_oklab,var(--blue)_35%,transparent)]',
    },
    {
      key: 'up',
      label: 'Upcoming',
      count: modulesUpcoming,
      dotClass: 'bg-[color:var(--t3)] ring-2 ring-[color:var(--line2)]',
    },
  ] as const;

  return (
    <div className={cn(REP_PANEL_CLASS, 'p-5 sm:p-6')}>
      <div className="mb-5">
        <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
          Performance snapshot
        </p>
        <p className="mt-1 text-[13px] font-semibold leading-snug tracking-[-0.02em] text-[color:var(--t1)]">
          Course progress
        </p>
        <p className="mt-1.5 text-[11px] leading-relaxed text-[color:var(--t3)]">
          Enrollment progress and how your modules break down.
        </p>
      </div>

      <div className="mb-5 flex flex-col items-center gap-3">
        <MasteryRing percent={proficiencyPercent} />
        <div className="text-center">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
            Enrollment progress
          </p>
          {moduleTotal > 0 ? (
            <p className="mt-1 text-[12px] tabular-nums text-[color:var(--t2)]">
              <span className="font-semibold text-[color:var(--t1)]">{modulesComplete}</span>
              {' of '}
              <span className="font-semibold text-[color:var(--t1)]">{moduleTotal}</span>
              {' modules complete'}
            </p>
          ) : (
            <p className="mt-1 text-[12px] text-[color:var(--t3)]">Modules load with your course.</p>
          )}
        </div>
      </div>

      <div className="mb-4">
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">
          Module mix
        </p>
        <div
          className="flex h-2.5 w-full overflow-hidden rounded-full bg-[color:var(--s3)] ring-1 ring-[color:var(--line2)]"
          role="img"
          aria-label={`Completed ${modulesComplete}, in progress ${modulesInProgress}, upcoming ${modulesUpcoming}`}
        >
          {wComplete > 0 && (
            <div
              className="h-full min-w-[3px] bg-[color:var(--g)] transition-[width] duration-500"
              style={{ width: `${wComplete}%` }}
            />
          )}
          {wProgress > 0 && (
            <div
              className="h-full min-w-[3px] bg-[color:var(--blue)] transition-[width] duration-500"
              style={{ width: `${wProgress}%` }}
            />
          )}
          {wUpcoming > 0 && (
            <div
              className="h-full min-w-[3px] bg-[color:color-mix(in_oklab,var(--t3)_55%,var(--s2))] transition-[width] duration-500"
              style={{ width: `${wUpcoming}%` }}
            />
          )}
        </div>
        <ul className="mt-3 space-y-2">
          {legend.map((row) => (
            <li key={row.key} className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className={cn('h-2 w-2 shrink-0 rounded-full', row.dotClass)} aria-hidden />
                <span className="truncate text-[12px] text-[color:var(--t2)]">{row.label}</span>
              </div>
              <span className="shrink-0 text-[13px] font-bold tabular-nums text-[color:var(--t1)]">
                {row.count}
              </span>
            </li>
          ))}
        </ul>
      </div>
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
  const scene = MODULE_SCENES[Math.min(index, MODULE_SCENES.length - 1)];
  const isCompleted = status === 'completed';
  const isActive = status === 'active';
  const isLocked = status === 'locked' || status === 'next';
  const label = mod?.title?.trim() ? mod.title : scene.name;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isLocked}
      className={cn(
        'group flex h-full min-h-[200px] flex-col overflow-hidden rounded-2xl border text-left transition-all duration-200',
        'border-[color:var(--line2)] bg-[color:var(--bg)] shadow-[0_12px_40px_-28px_rgba(0,0,0,0.55)]',
        isActive &&
          'border-[color:var(--bb)] ring-1 ring-[color:var(--bb)] shadow-[0_16px_44px_-24px_color-mix(in_oklab,var(--blue)_40%,transparent)]',
        isCompleted &&
          'border-[color:color-mix(in_oklab,var(--g)_42%,var(--line2))] ring-1 ring-[color:color-mix(in_oklab,var(--g)_38%,transparent)] shadow-[0_16px_44px_-24px_color-mix(in_oklab,var(--g)_28%,transparent)]',
        isLocked && 'cursor-not-allowed opacity-[0.48] saturate-[0.8]',
        !isLocked &&
          !isActive &&
          !isCompleted &&
          'hover:border-[color:var(--line2)] hover:shadow-[0_18px_48px_-26px_rgba(0,0,0,0.65)]',
        !isLocked &&
          isCompleted &&
          'hover:border-[color:color-mix(in_oklab,var(--g)_50%,var(--line2))] hover:shadow-[0_18px_48px_-26px_color-mix(in_oklab,var(--g)_22%,transparent)]',
      )}
    >
      {/* Thumbnail */}
      <div className="relative aspect-[5/4] w-full shrink-0 overflow-hidden">
        <ModuleThumbnail
          index={index}
          status={status}
          className="absolute inset-0 h-full w-full"
        />

        {isLocked && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-[2px]">
            <Lock className="h-5 w-5 text-white/70" strokeWidth={2} />
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="flex flex-1 flex-col justify-center border-t border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-3">
        <p
          className={cn(
            'text-[12px] font-semibold leading-snug tracking-[-0.01em]',
            isLocked ? 'text-[color:var(--t3)]' : 'text-[color:var(--t1)]',
          )}
        >
          {label}
        </p>
        {mod && mod.progress_status !== 'completed' && mod.blocks_total > 0 && (
          <div className="mt-2 h-1 w-full rounded-full bg-[color:var(--line2)]">
            <div
              className="h-full rounded-full bg-[color:var(--blue)] transition-all duration-500"
              style={{
                width: `${Math.round((mod.blocks_completed / mod.blocks_total) * 100)}%`,
              }}
            />
          </div>
        )}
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
  const scene = MODULE_SCENES[Math.min(skillIdx, MODULE_SCENES.length - 1)];
  const { Icon } = scene;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-6 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex w-full max-w-[480px] flex-col overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] shadow-[0_24px_64px_rgba(0,0,0,0.85)]"
      >
        <div
          className="relative flex h-[160px] items-center justify-center"
          style={moduleHeroStyle(status)}
        >
          <Icon className="h-16 w-16" style={moduleHeroIconStyle(status)} />
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/25 text-white/80 backdrop-blur-sm transition-colors hover:bg-black/40"
          >
            <X size={15} />
          </button>
          {/* Bottom fade */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-12"
            style={{
              background:
                'linear-gradient(to bottom, transparent, color-mix(in oklab, var(--s2) 90%, transparent))',
            }}
          />
        </div>

        <div className="p-6">
          <p className="mb-1 font-mono text-[10px] uppercase tracking-widest text-[color:var(--t2)]">
            Module {String(skillIdx + 1).padStart(2, '0')}
          </p>
          <h2 className="mb-1 text-[20px] font-bold leading-tight tracking-[-0.02em] text-[color:var(--t1)]">
            {scene.name}
          </h2>
          <p className="mb-4 text-[13px] text-[color:var(--t2)]">{scene.role}</p>

          <div className="mb-6 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
            <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
              {scene.desc}
            </p>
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

export function SalesRepHomeDashboard({
  layout = 'home',
}: { layout?: 'home' | 'hatch' } = {}) {
  const router = useRouter();
  const {
    user,
    profile,
    session,
    initialized: authInitialized,
  } = useAuthStore();
  const [timeGreeting, setTimeGreeting] = useState('Welcome');
  const [selectedModuleIdx, setSelectedModuleIdx] = useState<number | null>(null);
  const [carouselIndex, setCarouselIndex] = useState(0);

  const { initialize: initGam, initialized: gamInitialized } = useGamificationStore();

  useEffect(() => {
    if (authInitialized && user && session && !gamInitialized) void initGam();
  }, [authInitialized, user, session, gamInitialized, initGam]);

  const { data: learnProgressResult } = useQuery({
    queryKey: ['hatch-learn-progress', user?.id],
    queryFn: getProgress,
    enabled: Boolean(user?.id && authInitialized),
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: false,
  });

  const learnProgress = learnProgressResult?.data ?? null;
  const firstName = displayNameFromAuth(user, profile).split(' ')[0] || '';
  const proficiencyPercent =
    typeof learnProgress?.progress_percent === 'number'
      ? Math.max(0, Math.min(100, learnProgress.progress_percent))
      : 0;

  const allModules = useMemo(
    () => learnProgress?.modules ?? [],
    [learnProgress?.modules],
  );
  const nextModuleId = useMemo(
    () =>
      allModules.find((m: ModuleSummary) => m.progress_status !== 'completed')
        ?.id,
    [allModules],
  );
  const recommendedModule = useMemo(
    () =>
      allModules.find((m: ModuleSummary) => m.id === nextModuleId) ??
      allModules[0] ??
      null,
    [allModules, nextModuleId],
  );
  const activeModuleNum =
    allModules.findIndex((m: ModuleSummary) => m.id === nextModuleId) + 1;

  useEffect(() => {
    const h = new Date().getHours();
    setTimeGreeting(
      h >= 5 && h < 12
        ? 'Good morning'
        : h >= 12 && h < 17
          ? 'Good afternoon'
          : h >= 17 && h < 21
            ? 'Good evening'
            : 'Welcome',
    );
  }, []);

  useEffect(() => {
    if (activeModuleNum > 0) setCarouselIndex(activeModuleNum - 1);
  }, [activeModuleNum]);

  const carouselScene =
    MODULE_SCENES[Math.min(carouselIndex, MODULE_SCENES.length - 1)];
  const carouselMod = allModules[carouselIndex];
  const safeActiveIndex = allModules.findIndex(
    (m: ModuleSummary) => m.id === nextModuleId,
  );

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

  const carouselStatus = resolveStatus(carouselIndex);

  const modulePathBreakdown = useMemo(() => {
    let complete = 0;
    let inProgress = 0;
    let upcoming = 0;
    for (const m of allModules) {
      if (m.progress_status === 'completed') {
        complete++;
      } else if (
        m.id === nextModuleId ||
        (m.blocks_total > 0 && m.blocks_completed > 0)
      ) {
        inProgress++;
      } else {
        upcoming++;
      }
    }
    return { complete, inProgress, upcoming };
  }, [allModules, nextModuleId]);

  const { Icon: CarouselIcon } = carouselScene;

  if (!authInitialized)
    return (
      <Skeleton className="h-[min(560px,70vh)] w-full rounded-xl bg-[color:var(--s2)]" />
    );

  return (
    <div
      className={cn(
        'flex flex-col antialiased [font-family:var(--font-inter),system-ui,sans-serif]',
        'bg-[color:var(--bg)] text-[13px] leading-normal text-[color:var(--t1)] tracking-[-0.01em]',
        layout === 'hatch'
          ? 'min-h-0 flex-1 overflow-y-auto'
          : 'min-h-screen overflow-y-auto',
      )}
    >
      {/* ── HEADER ── */}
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

      {/* ── BODY ── */}
      <div className="mx-auto flex w-full max-w-[min(100%,92rem)] flex-col gap-8 px-7 pb-10 pt-0 xl:flex-row xl:items-start xl:gap-10">
        <div className="flex min-w-0 flex-1 flex-col gap-[14px]">

          {/* ── CONTINUE TRAINING CAROUSEL ── */}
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

                {/* Gradient thumbnail for carousel */}
                <div
                  className="relative flex h-32 w-full shrink-0 items-center justify-center overflow-hidden sm:h-40 lg:h-auto lg:min-h-[180px] lg:w-[min(200px,32%)]"
                  style={moduleHeroStyle(carouselStatus)}
                >
                  <span
                    className="absolute left-3 top-2.5 font-mono text-[10px] font-bold tracking-widest"
                    style={{ color: moduleHeroNumColor(carouselStatus) }}
                  >
                    {String(carouselIndex + 1).padStart(2, '0')}
                  </span>
                  <CarouselIcon
                    className="h-12 w-12"
                    style={moduleHeroIconStyle(carouselStatus)}
                  />
                </div>

                {/* Info */}
                <div className="flex min-w-0 flex-1 flex-col justify-between gap-3 p-4 sm:p-5 lg:p-6">
                  <div className="min-w-0">
                    <p className="mb-1 font-mono text-[10px] uppercase tracking-widest text-[color:var(--blue)]">
                      Current module
                    </p>
                    <h2 className="mb-1.5 text-[17px] font-bold leading-snug tracking-[-0.02em] text-[color:var(--t1)] sm:text-[19px]">
                      {carouselScene.name}
                    </h2>
                    <p className="max-w-[min(100%,56ch)] text-[12px] leading-snug text-[color:var(--t2)] sm:text-[13px]">
                      {carouselScene.role}
                    </p>

                    <div className="mt-3">
                      {carouselMod ? (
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
                              className={cn(
                                'h-full rounded-full transition-all duration-500',
                                carouselMod.progress_status === 'completed'
                                  ? 'bg-[color:var(--g)]'
                                  : 'bg-[color:var(--blue)]',
                              )}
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
                      ) : (
                        <>
                          <p className="mb-1.5 text-[11px] font-medium text-[color:var(--t3)]">
                            0% complete
                          </p>
                          <div className="h-2 max-w-md rounded-full bg-[color:var(--s3)] ring-1 ring-[color:var(--line2)]" />
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        router.push(
                          recommendedModule
                            ? `/hatch/learn/modules/${recommendedModule.id}`
                            : '/hatch/learn',
                        )
                      }
                      className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[color:var(--blue)] px-4 py-2.5 text-[12px] font-bold text-white transition-colors hover:bg-[color:var(--blue-h)] sm:w-fit sm:text-[13px]"
                    >
                      Resume module <ArrowRight className="h-4 w-4 shrink-0" />
                    </button>
                  </div>

                  {/* Carousel dots */}
                  <div className="flex flex-wrap items-center gap-2 pt-0">
                    {MODULE_SCENES.slice(0, 5).map((_, i) => (
                      <button
                        key={i}
                        type="button"
                        aria-label={`Module ${i + 1}`}
                        onClick={() => setCarouselIndex(i)}
                        className={cn(
                          'h-1.5 rounded-full transition-all',
                          carouselIndex === i
                            ? 'w-6 bg-[color:var(--blue)]'
                            : 'w-1.5 bg-[color:var(--line2)]',
                        )}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* ── TRAINING PATH GRID ── */}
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
              {MODULE_SCENES.map((_, index) => {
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

        {/* ── RIGHT PANEL ── */}
        <div className="hidden w-[min(100%,320px)] shrink-0 flex-col gap-[14px] bg-[color:var(--bg)] px-6 py-7 xl:flex">

          <PerformanceSnapshot
            proficiencyPercent={proficiencyPercent}
            modulesComplete={modulePathBreakdown.complete}
            modulesInProgress={modulePathBreakdown.inProgress}
            modulesUpcoming={modulePathBreakdown.upcoming}
            moduleTotal={allModules.length}
          />

          {/* AI Coach */}
          <div className={cn(REP_PANEL_CLASS, 'p-5')}>
            <div className="mb-3 flex items-center gap-2">
              <Zap className="h-4 w-4 text-[color:var(--blue)]" />
              <p className={REP_SECTION_LABEL}>AI coach</p>
            </div>
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
              Focus area
            </p>
            <h3 className="mb-2 text-[15px] font-bold text-[color:var(--t1)]">
              Discovery questions
            </h3>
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

      {/* ── DOSSIER MODAL ── */}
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