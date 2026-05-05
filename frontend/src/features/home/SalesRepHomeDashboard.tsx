'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import {
  Bell, X, ArrowRight, Activity, BarChart3, Zap, Lock,
  CheckCircle2, ChevronRight, Home, BookOpen, BarChart2,
  GraduationCap, Play, Clock, Settings, HelpCircle, User,
  LogOut, Search, ChevronLeft, Star, Target, Trophy,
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
   MODULE SCENE ILLUSTRATIONS
───────────────────────────────────────────────────────────────────── */

const MODULE_SCENES: {
  name: string;
  role: string;
  bg: string;
  desc: string;
  svg: string;
  icon: string;
}[] = [
  {
    name: 'Company Context',
    role: 'Understand our company, mission, products and market.',
    bg: '#1a2744',
    desc: 'Master the art of gathering company intelligence before you ever pick up the phone. Identify org structure, key triggers, and account signals that give you an edge.',
    icon: '🏢',
    svg: `
      <rect width="136" height="120" fill="#1a2744"/>
      <rect x="0" y="72" width="136" height="48" fill="#131d36"/>
      <rect x="8" y="28" width="52" height="92" fill="#1e3a6e" rx="2"/>
      <rect x="8" y="28" width="52" height="4" fill="#2952a3"/>
      <rect x="76" y="38" width="52" height="82" fill="#16305c" rx="2"/>
      <rect x="76" y="38" width="52" height="4" fill="#2952a3"/>
      <rect x="12" y="36" width="8" height="8" fill="#5ba3f5" rx="1" opacity=".9"/>
      <rect x="24" y="36" width="8" height="8" fill="#5ba3f5" rx="1" opacity=".7"/>
      <rect x="36" y="36" width="8" height="8" fill="#5ba3f5" rx="1" opacity=".9"/>
      <rect x="48" y="36" width="8" height="8" fill="#7cbdff" rx="1"/>
      <rect x="12" y="48" width="8" height="8" fill="#3d80d9" rx="1" opacity=".6"/>
      <rect x="24" y="48" width="8" height="8" fill="#5ba3f5" rx="1"/>
      <rect x="36" y="48" width="8" height="8" fill="#3d80d9" rx="1" opacity=".5"/>
      <rect x="48" y="48" width="8" height="8" fill="#5ba3f5" rx="1" opacity=".8"/>
      <rect x="80" y="46" width="10" height="10" fill="#5ba3f5" rx="1" opacity=".8"/>
      <rect x="94" y="46" width="10" height="10" fill="#7cbdff" rx="1"/>
      <rect x="108" y="46" width="10" height="10" fill="#5ba3f5" rx="1" opacity=".6"/>
      <rect x="24" y="84" width="20" height="36" fill="#2952a3" rx="1"/>
      <line x1="34" y1="28" x2="34" y2="16" stroke="#2952a3" stroke-width="1.2"/>
      <rect x="29" y="12" width="10" height="6" rx="1" fill="#4a7fd4"/>
    `,
  },
  {
    name: 'Your Impact',
    role: 'Understand your role, goals and how you create impact.',
    bg: '#1a1a2e',
    desc: 'Establish professional presence and articulate your value clearly. Navigate gatekeepers and own your seat at every table you enter.',
    icon: '👤',
    svg: `
      <rect width="136" height="120" fill="#1a1a2e"/>
      <rect x="0" y="68" width="136" height="52" fill="#111122"/>
      <rect x="10" y="64" width="116" height="10" fill="#2a2a4a" rx="2"/>
      <rect x="6" y="74" width="6" height="46" fill="#1e1e3a" rx="1"/>
      <rect x="124" y="74" width="6" height="46" fill="#1e1e3a" rx="1"/>
      <rect x="22" y="20" width="70" height="56" fill="#0f0f23" rx="3"/>
      <rect x="24" y="22" width="66" height="52" fill="#1a2a4a" rx="2"/>
      <rect x="26" y="24" width="62" height="48" fill="#0d1f3c" rx="1"/>
      <rect x="30" y="30" width="40" height="3" fill="#2952a3" rx="1" opacity=".8"/>
      <rect x="30" y="37" width="30" height="2" fill="#3a6aaa" rx="1" opacity=".6"/>
      <rect x="30" y="43" width="35" height="2" fill="#3a6aaa" rx="1" opacity=".5"/>
      <circle cx="108" cy="44" r="18" fill="#0d1520"/>
      <circle cx="108" cy="44" r="15" fill="#111d2e"/>
      <circle cx="108" cy="44" r="11" fill="#152540"/>
      <rect x="102" y="42" width="12" height="1.5" fill="#4a8aff" rx="1"/>
      <rect x="102" y="45.5" width="8" height="1.5" fill="#3a6aaa" rx="1" opacity=".7"/>
    `,
  },
  {
    name: 'Ideal Customer Profile (ICP)',
    role: 'Learn who we serve best and how we solve their problems.',
    bg: '#1c1208',
    desc: 'Focus your messaging precisely on the Ideal Customer Profile. Hit the right buyer with the right hook at exactly the right moment.',
    icon: '🎯',
    svg: `
      <rect width="136" height="120" fill="#1c1208"/>
      <rect x="0" y="76" width="136" height="44" fill="#140e06"/>
      <rect x="20" y="10" width="96" height="80" fill="#2a1e0c" rx="2"/>
      <rect x="22" y="12" width="92" height="76" fill="#1e1508" rx="1"/>
      <circle cx="68" cy="52" r="34" fill="#251a09"/>
      <circle cx="68" cy="52" r="25" fill="#2e2010"/>
      <circle cx="68" cy="52" r="16" fill="#3a2812"/>
      <circle cx="68" cy="52" r="7" fill="#c26820"/>
      <circle cx="68" cy="52" r="5" fill="#e88030"/>
      <circle cx="68" cy="52" r="2.5" fill="#ff4444"/>
      <line x1="68" y1="12" x2="68" y2="19" stroke="#5a3a14" stroke-width="1"/>
      <line x1="68" y1="85" x2="68" y2="92" stroke="#5a3a14" stroke-width="1"/>
      <line x1="20" y1="52" x2="27" y2="52" stroke="#5a3a14" stroke-width="1"/>
      <line x1="109" y1="52" x2="116" y2="52" stroke="#5a3a14" stroke-width="1"/>
      <circle cx="99" cy="22" r="2.5" fill="#ff6666"/>
    `,
  },
  {
    name: 'Your Pitch',
    role: 'Craft a compelling pitch that connects and drives interest.',
    bg: '#0a0a14',
    desc: 'Ask questions that uncover the real pain beneath the surface. Command the conversation and move past symptoms to business impact.',
    icon: '📢',
    svg: `
      <rect width="136" height="120" fill="#0a0a14"/>
      <rect x="0" y="86" width="136" height="34" fill="#050508"/>
      <rect x="8" y="8" width="120" height="92" fill="#0f0f1e" rx="2"/>
      <rect x="8" y="8" width="120" height="8" fill="#1a1a30" rx="2"/>
      <rect x="8" y="84" width="120" height="14" fill="#12122a"/>
      <ellipse cx="68" cy="74" rx="32" ry="14" fill="#3a2800" opacity=".5"/>
      <ellipse cx="68" cy="72" rx="22" ry="9" fill="#6a4800" opacity=".6"/>
      <ellipse cx="68" cy="70" rx="13" ry="6" fill="#aa7200" opacity=".7"/>
      <circle cx="68" cy="64" r="6" fill="#e8c070"/>
      <rect x="65" y="62" width="6" height="12" fill="#c09040" rx="1"/>
      <rect x="63" y="73" width="10" height="3" fill="#a07030" rx="1"/>
    `,
  },
  {
    name: 'Discovery Questions',
    role: 'Ask the right questions to uncover real needs and priorities.',
    bg: '#141820',
    desc: 'Weigh the facts objectively. Decide if an account is worth your time — or if you must disqualify and move on.',
    icon: '🔍',
    svg: `
      <rect width="136" height="120" fill="#141820"/>
      <rect x="0" y="72" width="136" height="48" fill="#0e1218"/>
      <rect x="10" y="10" width="80" height="76" fill="#1a2030" rx="2"/>
      <rect x="12" y="12" width="76" height="72" fill="#1e2638" rx="1"/>
      <rect x="16" y="18" width="68" height="58" fill="#161e2e"/>
      <rect x="18" y="30" width="44" height="2" fill="#2a4a6a" rx="1" opacity=".8"/>
      <rect x="18" y="36" width="36" height="2" fill="#2a4a6a" rx="1" opacity=".6"/>
      <rect x="18" y="42" width="40" height="2" fill="#2a4a6a" rx="1" opacity=".7"/>
      <circle cx="108" cy="46" r="18" fill="none" stroke="#3a5a7a" stroke-width="2.5"/>
      <circle cx="108" cy="46" r="13" fill="#0d1520"/>
      <line x1="122" y1="60" x2="132" y2="70" stroke="#4a7aaa" stroke-width="3" stroke-linecap="round"/>
    `,
  },
  {
    name: 'Solution Mapping (Pain Killers)',
    role: 'Position our solutions as the answer to their problems.',
    bg: '#0a1810',
    desc: 'Deflect hesitation with confidence. Isolate objections, validate concerns, and reframe them as reasons to move forward.',
    icon: '🧩',
    svg: `
      <rect width="136" height="120" fill="#0a1810"/>
      <rect x="0" y="78" width="136" height="42" fill="#060e08"/>
      <rect x="10" y="10" width="116" height="86" fill="#0f2018" rx="2"/>
      <rect x="10" y="10" width="116" height="8" fill="#163020" rx="2"/>
      <rect x="16" y="26" width="18" height="60" fill="#0a1a10" rx="1"/>
      <rect x="36" y="38" width="18" height="48" fill="#0a1a10" rx="1"/>
      <rect x="56" y="30" width="18" height="56" fill="#0a1a10" rx="1"/>
      <rect x="76" y="18" width="18" height="68" fill="#0a1a10" rx="1"/>
      <rect x="16" y="52" width="18" height="34" fill="#0d4020" rx="1"/>
      <rect x="36" y="62" width="18" height="24" fill="#0d5028" rx="1"/>
      <rect x="56" y="46" width="18" height="40" fill="#0d4822" rx="1"/>
      <rect x="76" y="32" width="18" height="54" fill="#0d6030" rx="1"/>
    `,
  },
  {
    name: 'Closing Strategy',
    role: 'Learn proven techniques to close with confidence.',
    bg: '#100a1c',
    desc: 'Map the buying committee, identify internal champions, and know exactly when to push hard — or strategically pull back.',
    icon: '🤝',
    svg: `
      <rect width="136" height="120" fill="#100a1c"/>
      <rect x="0" y="76" width="136" height="44" fill="#0a0614"/>
      <rect x="6" y="14" width="124" height="72" fill="#1a1030" rx="3"/>
      <rect x="8" y="24" width="58" height="50" fill="#140e28" rx="2"/>
      <rect x="10" y="26" width="54" height="46" fill="#1a1230" rx="1"/>
      <rect x="14" y="32" width="36" height="2" fill="#4a3a7a" rx="1" opacity=".8"/>
      <rect x="14" y="38" width="26" height="2" fill="#4a3a7a" rx="1" opacity=".6"/>
      <rect x="70" y="24" width="58" height="50" fill="#140e28" rx="2"/>
      <rect x="72" y="26" width="54" height="46" fill="#1a1230" rx="1"/>
      <path d="M44 78 L48 86 L60 68" stroke="#00cc66" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M76 78 L80 86 L92 68" stroke="#00cc66" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    `,
  },
  {
    name: 'Building Rapport',
    role: 'Build trust and strong relationships that open doors.',
    bg: '#1a0e06',
    desc: 'Defend margins and master the trade-off. Create win-win scenarios without giving away the farm.',
    icon: '☕',
    svg: `
      <rect width="136" height="120" fill="#1a0e06"/>
      <rect x="0" y="78" width="136" height="42" fill="#110906"/>
      <rect x="15" y="60" width="106" height="6" fill="#3a2010" rx="2"/>
      <rect x="22" y="28" width="34" height="36" fill="#2a1606" rx="8"/>
      <rect x="24" y="30" width="30" height="32" fill="#1e1004" rx="6"/>
      <ellipse cx="39" cy="28" rx="14" ry="5" fill="#3a2010"/>
      <ellipse cx="39" cy="27" rx="11" ry="3.5" fill="#4a2a14"/>
      <path d="M56 40 Q62 34 58 28 Q54 22 60 18" stroke="#a05030" stroke-width="1.5" fill="none" stroke-linecap="round" opacity=".8"/>
      <rect x="80" y="28" width="34" height="36" fill="#2a1606" rx="8"/>
      <rect x="82" y="30" width="30" height="32" fill="#1e1004" rx="6"/>
      <ellipse cx="97" cy="28" rx="14" ry="5" fill="#3a2010"/>
    `,
  },
  {
    name: 'Follow Up',
    role: 'Stay top of mind and move conversations forward.',
    bg: '#0e1420',
    desc: 'Drive urgency and get the signature. Create clear mutual action plans and bring the deal home.',
    icon: '📧',
    svg: `
      <rect width="136" height="120" fill="#0e1420"/>
      <rect x="8" y="6" width="120" height="108" fill="#111a2c" rx="3"/>
      <rect x="8" y="6" width="120" height="12" fill="#1a2640" rx="3"/>
      <circle cx="18" cy="12" r="2.5" fill="#ff5f56"/>
      <circle cx="26" cy="12" r="2.5" fill="#ffbd2e"/>
      <circle cx="34" cy="12" r="2.5" fill="#27c93f"/>
      <rect x="14" y="24" width="108" height="20" fill="#162036" rx="2"/>
      <circle cx="24" cy="34" r="5" fill="#2a4a7a"/>
      <rect x="32" y="28" width="54" height="2.5" fill="#3a6aaa" rx="1" opacity=".9"/>
      <rect x="32" y="33" width="40" height="2" fill="#2a4a7a" rx="1" opacity=".6"/>
      <rect x="14" y="48" width="108" height="18" fill="#131d30" rx="2"/>
      <circle cx="24" cy="57" r="5" fill="#1e3a5a"/>
      <circle cx="122" cy="16" r="8" fill="#e84040"/>
      <text x="122" y="20" text-anchor="middle" font-size="9" fill="white" font-family="sans-serif" font-weight="bold">3</text>
    `,
  },
  {
    name: 'Conversation Arena',
    role: 'Put everything together in a realistic AI-powered sales conversation.',
    bg: '#0e0808',
    desc: 'You own the full cycle. Step into any high-stakes conversation, set up a seamless CS handoff, and prime accounts for expansion.',
    icon: '🏆',
    svg: `
      <rect width="136" height="120" fill="#0e0808"/>
      <ellipse cx="68" cy="100" rx="64" ry="18" fill="#1a0a0a"/>
      <ellipse cx="68" cy="92" rx="62" ry="16" fill="#2a1010"/>
      <ellipse cx="68" cy="86" rx="60" ry="15" fill="#3a1818"/>
      <ellipse cx="68" cy="80" rx="58" ry="14" fill="#4a2020"/>
      <rect x="10" y="66" width="116" height="14" fill="#4a2020"/>
      <ellipse cx="68" cy="66" rx="58" ry="14" fill="#5a2828" stroke="#8a4040" stroke-width="0.5"/>
      <circle cx="46" cy="48" r="10" fill="#c8905a"/>
      <circle cx="90" cy="48" r="10" fill="#9a7aa0"/>
      <rect x="63" y="56" width="10" height="2.5" fill="#cc2020" rx="1"/>
      <ellipse cx="68" cy="14" rx="34" ry="8" fill="#1e0a0a" stroke="#3a1010" stroke-width="0.5"/>
    `,
  },
];

type ExtendedStatus = 'completed' | 'active' | 'next' | 'locked';

/* ─────────────────────────────────────────────────────────────────────
   SVG SCENE COMPONENT
───────────────────────────────────────────────────────────────────── */

function ModuleSceneSvg({
  index,
  className,
  style,
}: {
  index: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  const scene = MODULE_SCENES[Math.min(index, MODULE_SCENES.length - 1)];
  return (
    <svg
      viewBox="0 0 136 120"
      xmlns="http://www.w3.org/2000/svg"
      preserveAspectRatio="xMidYMid slice"
      className={className}
      style={style}
      aria-hidden
      dangerouslySetInnerHTML={{ __html: scene.svg }}
    />
  );
}

/* ─────────────────────────────────────────────────────────────────────
   MASTERY RING
───────────────────────────────────────────────────────────────────── */

function MasteryRing({ percent }: { percent: number }) {
  const uid = useId().replace(/:/g, '');
  const gradId = `rep-mastery-ring-${uid}`;
  /** Slightly smaller radius + thinner stroke so the arc never intersects the numeric label. */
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
   SIDEBAR
───────────────────────────────────────────────────────────────────── */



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
  const isLocked = status === 'locked';
  const blockPct = mod && mod.blocks_total > 0
    ? Math.round((mod.blocks_completed / mod.blocks_total) * 100)
    : 0;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isLocked}
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-xl border text-left transition-all duration-200',
        'border-[color:var(--line2)] bg-[color:var(--s2)]',
        isActive && 'border-[color:var(--bb)] ring-1 ring-[color:var(--bb)] shadow-[0_12px_36px_-22px_color-mix(in_oklab,var(--blue)_35%,transparent)]',
        isLocked && 'cursor-not-allowed opacity-[0.45] saturate-[0.75]',
        !isLocked && !isActive && 'hover:border-[color:var(--bb)] hover:shadow-md',
      )}
    >
      {/* Scene thumbnail */}
      <div className="relative h-[72px] w-full overflow-hidden shrink-0">
        <ModuleSceneSvg
          index={index}
          className="absolute inset-0 h-full w-full transition-transform duration-300 group-hover:scale-[1.04]"
          style={{ backgroundColor: scene.bg }}
        />
        {isLocked && (
          <div className="absolute inset-0 flex items-center justify-center bg-[color:var(--bg)]/55 backdrop-blur-[1px]">
            <Lock className="h-4 w-4 text-[color:var(--t3)]" />
          </div>
        )}
        {isCompleted && (
          <div className="absolute inset-0 flex items-center justify-center bg-[color:var(--bg)]/35">
            <CheckCircle2 className="h-5 w-5 text-[color:var(--g)]" />
          </div>
        )}
        <div className="absolute left-2 top-2 rounded border border-[color:var(--line2)] bg-[color:var(--bg)]/75 px-1.5 py-0.5 font-mono text-[10px] text-[color:var(--t2)] backdrop-blur-sm">
          {String(index + 1).padStart(2, '0')}
        </div>
      </div>

      {/* Content */}
      <div className="flex flex-col flex-1 p-3">
        <h3 className={cn(
          'mb-1 text-[12px] font-semibold leading-snug',
          isLocked ? 'text-[color:var(--t3)]' : 'text-[color:var(--t1)]',
        )}>
          {scene.name}
        </h3>
        <p className="flex-1 text-[10px] leading-relaxed text-[color:var(--t2)]">{scene.role}</p>

        {/* Status row */}
        <div className="mt-2">
          {isCompleted && (
            <div className="flex items-center gap-1 text-[10px] font-semibold text-[color:var(--g)]">
              <CheckCircle2 className="h-3 w-3" />
              Completed
            </div>
          )}
          {isActive && (
            <>
              <div className="mb-1 flex justify-between text-[9px] text-[color:var(--t2)]">
                <span>Progress</span>
                <span className="font-medium text-[color:var(--t1)]">{blockPct}%</span>
              </div>
              <div className="h-1 w-full rounded-full bg-[color:var(--s3)] ring-1 ring-[color:var(--line2)]">
                <div
                  className="h-full rounded-full bg-[color:var(--blue)] transition-all duration-500"
                  style={{ width: `${blockPct}%` }}
                />
              </div>
            </>
          )}
          {status === 'next' && (
            <div className="flex items-center gap-1 text-[10px] text-[color:var(--t2)]">
              <div className="h-1.5 w-1.5 rounded-full border border-[color:var(--blue)]" />
              Not started
            </div>
          )}
          {isLocked && (
            <div className="text-[10px] text-[color:var(--t3)]">Locked</div>
          )}
        </div>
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
  const scene = MODULE_SCENES[Math.min(skillIdx, MODULE_SCENES.length - 1)];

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
          <svg
            viewBox="0 0 136 120"
            xmlns="http://www.w3.org/2000/svg"
            className="absolute inset-0 h-full w-full"
            style={{ backgroundColor: scene.bg, objectFit: 'cover' }}
            preserveAspectRatio="xMidYMid slice"
            aria-hidden
            dangerouslySetInnerHTML={{ __html: scene.svg }}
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
            <h2 className="text-[22px] font-bold leading-tight text-[color:var(--t1)]">{scene.name}</h2>
            <p className="text-[13px] text-[color:var(--t2)]">{scene.role}</p>
          </div>
        </div>
        <div className="p-6">
          <div className="mb-6 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
            <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">{scene.desc}</p>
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

  // Set carousel to active module on load
  useEffect(() => {
    if (activeModuleNum > 0) setCarouselIndex(activeModuleNum - 1);
  }, [activeModuleNum]);

  const activeScene = MODULE_SCENES[Math.max(0, activeModuleNum - 1)];
  const carouselScene = MODULE_SCENES[carouselIndex];
  const carouselMod = allModules[carouselIndex];

  // Resolve status helper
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

  // Skill distribution for performance snapshot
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
      {/* Top header — scrolls with page (single scroll region below root). */}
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

      {/* One scroll: main + performance share the same document flow (no nested overflow panes). */}
      <div className="mx-auto flex w-full max-w-[min(100%,92rem)] flex-col gap-8 px-7 pb-10 pt-0 xl:flex-row xl:items-start xl:gap-10">
        <div className="flex min-w-0 flex-1 flex-col gap-[14px]">
            {/* ── CONTINUE TRAINING CAROUSEL ── */}
            <section className="min-w-0 shrink-0">
              <div className="mb-3">
                <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
                  Continue training
                </p>
                <p className="mt-0.5 text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-base">
                  Pick up where you left off
                </p>
              </div>
              <div className={cn('overflow-hidden rounded-2xl', REP_PANEL_CLASS)}>
                <div className="flex min-h-[220px] flex-col sm:min-h-0 lg:flex-row">
                  {/* Scene thumbnail */}
                  <div className="relative h-44 w-full shrink-0 overflow-hidden sm:h-52 lg:h-auto lg:min-h-[240px] lg:w-[min(240px,34%)]">
                    <ModuleSceneSvg
                      index={carouselIndex}
                      className="absolute inset-0 h-full w-full object-cover"
                      style={{ backgroundColor: carouselScene.bg }}
                    />
                  </div>
                  {/* Info */}
                  <div className="flex min-w-0 flex-1 flex-col justify-between gap-5 p-5 sm:p-6 lg:p-7">
                    <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-8 xl:gap-10">
                      <div className="min-w-0">
                        <p className="mb-2 font-mono text-[10px] uppercase tracking-widest text-[color:var(--blue)]">
                          Current module
                        </p>
                        <h2 className="mb-2 text-[20px] font-bold leading-snug tracking-[-0.02em] text-[color:var(--t1)] sm:text-[22px]">
                          {carouselScene.name}
                        </h2>
                        <p className="max-w-[min(100%,56ch)] text-[13px] leading-relaxed text-[color:var(--t2)]">
                          {carouselScene.role}
                        </p>
                        <div className="mt-5">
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
                      </div>
                      <div className="min-w-0 pt-2 lg:pt-0 lg:pl-4 xl:pl-6">
                        <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.12em] text-[color:var(--blue)]">
                          Next step
                        </p>
                        <p className="max-w-[min(100%,52ch)] text-[13px] leading-relaxed text-[color:var(--t2)]">
                          {carouselScene.desc}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            router.push(
                              recommendedModule ? `/hatch/learn/modules/${recommendedModule.id}` : '/hatch/learn',
                            )
                          }
                          className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[color:var(--blue)] px-5 py-3 text-[13px] font-bold text-white transition-colors hover:bg-[color:var(--blue-h)] sm:w-fit"
                        >
                          Resume module <ArrowRight className="h-4 w-4 shrink-0" />
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {MODULE_SCENES.slice(0, 5).map((_, i) => (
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

            {/* Performance Snapshot */}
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
              {/* Skill breakdown */}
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

            {/* AI Coach */}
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
                  onClick={() => router.push('/hatch/learn/sessions')}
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