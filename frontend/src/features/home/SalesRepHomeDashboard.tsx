'use client';

import { useEffect, useId, useMemo, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { WorkspacePageHeader } from '@/components/workspace/WorkspacePageHeader';
import { useAuthStore } from '@/store/authStore';
import { useGamificationStore } from '@/store/gamificationStore';
import { displayNameFromAuth } from '@/lib/utils/display';
import { greetingWithName } from '@/lib/timeGreeting';
import { cn } from '@/lib/utils';
import { RepOverviewBody } from '@/features/home/RepOverviewBody';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import { useRepHomeEnrollmentsSync } from '@/features/home/useRepHomeEnrollmentsSync';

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
    desc: 'Defend margins and master the trade off. Create win win scenarios without giving away the farm.',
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
    role: 'Put it together in a realistic AI powered sales conversation.',
    desc: 'You own the full cycle. Step into any high stakes conversation, set up a seamless CS handoff, and prime accounts for expansion.',
    estimatedMin: 35,
    artId: 'arena',
  },
];

/** Safe art meta for module cards — supports 0-based and 1-based `order_index`. */
export function resolveModuleArtMeta(
  orderIndex: number | null | undefined,
  fallbackIndex = 0,
): (typeof MODULE_METAS)[number] {
  const raw =
    typeof orderIndex === 'number' && Number.isFinite(orderIndex) ? orderIndex : fallbackIndex;
  // 0 → first art; 1+ treated as 1-based (legacy UI convention).
  const zeroBased = raw <= 0 ? 0 : raw - 1;
  // Cycle the 10 hand-designed visuals for courses with more modules — never clamp
  // so modules 11+ all look like the arena card.
  const n = MODULE_METAS.length;
  const idx = ((Math.max(0, Math.floor(zeroBased)) % n) + n) % n;
  return MODULE_METAS[idx] ?? MODULE_METAS[0];
}

/** Taglines for modules past the 10 hand-designed metas (art cycles, taglines must not). */
const MODULE_TAGLINES_BY_TITLE: Record<string, string> = {
  'mindset and performance': 'Read buyer styles, adapt your approach and stay resilient.',
  'advanced sales conversations': 'Handle multiple stakeholders and layered objections with control.',
  'live readiness': 'Prove you can run a full, realistic call end to end.',
};

const NEW_HIRE_TEMPLATE_TITLES = new Set([
  'company information',
  'your role and impact',
  'understanding your icp',
  'your pitch',
  'discovery',
  'presenting solutions',
  'objection handling',
  'your close',
  'leaving a voicemail',
  'follow-up',
  'mindset and performance',
  'advanced sales conversations',
  'live readiness',
]);

/** Fallback for when `library_audience` has not loaded yet: most titles match the 13-module template. */
export function looksLikeNewHireTemplate(modules: { title?: string | null }[]): boolean {
  if (modules.length < 10) return false;
  const matches = modules.filter((m) =>
    NEW_HIRE_TEMPLATE_TITLES.has((m.title ?? '').trim().toLowerCase()),
  ).length;
  return matches >= 10;
}

const CARD_TAGLINE_MAX_CHARS = 90;

/** First sentence of a backend description, without dashes/hyphens, capped for a 2-line card. */
export function shortenModuleDescription(description: string | null | undefined): string {
  let text = (description ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  text = text.split(/(?<=[.!?])\s/)[0] ?? text;
  text = text
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/\s+-\s+/g, ', ')
    .replace(/(\w)-(\w)/g, '$1 $2')
    .replace(/-/g, '')
    .replace(/,\s*,/g, ',')
    .replace(/,\s*([.!?])$/, '$1')
    .trim();
  if (text.length <= CARD_TAGLINE_MAX_CHARS) return text;
  const cut = text.slice(0, CARD_TAGLINE_MAX_CHARS);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 40 ? cut.slice(0, lastSpace) : cut).replace(/[,;:]$/, '')}…`;
}

export function resolveModuleTagline(
  mod: { title?: string | null; description?: string | null },
  meta: (typeof MODULE_METAS)[number],
  isNewHireCourse: boolean,
): string {
  if (isNewHireCourse) {
    const key = mod.title?.trim().toLowerCase();
    return (key && MODULE_TAGLINES_BY_TITLE[key]) || meta.role;
  }
  return shortenModuleDescription(mod.description) || meta.role;
}

/* ─── ART STYLING ───────────────────────────────────────────────────── */

export function moduleArtBgStyle(_status: ExtendedStatus): CSSProperties {
  return {
    background:
      'var(--map-art-bg, linear-gradient(180deg, color-mix(in oklab, var(--s3) 50%, var(--s2)) 0%, var(--s2) 100%))',
  };
}

function artColors(status: ExtendedStatus) {
  /* `--map-mix-base` / `--map-bright-mix` are set in light mode on #rep-course-map only */
  const mix = 'var(--map-mix-base, transparent)';
  const brightMix = 'var(--map-bright-mix, white)';
  if (status === 'active') {
    return {
      primary: 'var(--blue)',
      primaryDim: `color-mix(in oklab, var(--blue) 55%, ${mix})`,
      faint: `color-mix(in oklab, var(--blue) 22%, ${mix})`,
      fill: `color-mix(in oklab, var(--blue) 25%, ${mix})`,
      mid: `color-mix(in oklab, var(--blue) 40%, ${mix})`,
      bright: `color-mix(in oklab, var(--blue) 90%, ${brightMix})`,
    };
  }
  if (status === 'completed') {
    return {
      primary: 'var(--map-g-primary, var(--g))',
      primaryDim: `var(--map-g-dim, color-mix(in oklab, var(--g) 55%, ${mix}))`,
      faint: `var(--map-g-faint, color-mix(in oklab, var(--g) 22%, ${mix}))`,
      fill: `var(--map-g-fill, color-mix(in oklab, var(--g) 25%, ${mix}))`,
      mid: `var(--map-g-mid, color-mix(in oklab, var(--g) 40%, ${mix}))`,
      bright: `var(--map-g-bright, color-mix(in oklab, var(--g) 90%, ${brightMix}))`,
    };
  }
  return {
    primary: 'color-mix(in oklab, var(--t2) 80%, var(--t3))',
    primaryDim: `color-mix(in oklab, var(--t2) 35%, ${mix})`,
    faint: `color-mix(in oklab, var(--t3) 30%, ${mix})`,
    fill: `color-mix(in oklab, var(--t3) 25%, ${mix})`,
    mid: `color-mix(in oklab, var(--t3) 45%, ${mix})`,
    bright: `color-mix(in oklab, var(--t2) 95%, ${brightMix})`,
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


/* ─── MAIN DASHBOARD ───────────────────────────────────────────────── */

export function SalesRepHomeDashboard({ layout = 'home' }: { layout?: 'home' | 'hatch' } = {}) {
  const { user, profile, session, initialized: authInitialized } = useAuthStore();
  useRepHomeEnrollmentsSync();
  const [dateRange] = useState<AnalyticsDateRange>({ mode: 'preset', days: 7 });

  const { initialize: initGam, initialized: gamInitialized } = useGamificationStore();
  useEffect(() => {
    if (authInitialized && user && session && !gamInitialized) void initGam();
  }, [authInitialized, user, session, gamInitialized, initGam]);

  const firstName = displayNameFromAuth(user, profile).split(' ')[0] || 'there';
  const greeting = useMemo(() => greetingWithName(firstName), [firstName]);

  const header = (
    <WorkspacePageHeader
      roleLabel="Rep"
      greeting={greeting}
      displayFirstName={firstName}
      company=""
      subtitle="Start with practice signals, then check your monthly goal."
      actions={
        <Link
          href="/training#training-hub-practice"
          className="inline-flex h-9 items-center justify-center rounded-lg bg-[color:var(--blue)] px-3.5 text-sn-sm font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
        >
          Start practice
        </Link>
      }
    />
  );

  const body = <RepOverviewBody header={header} dateRange={dateRange} />;

  if (layout === 'hatch') {
    return <div className="min-h-0 min-w-0 flex-1">{body}</div>;
  }

  return <HatchLearnDashboardShell>{body}</HatchLearnDashboardShell>;
}