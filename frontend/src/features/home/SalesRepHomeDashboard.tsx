'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Flame,
  Zap,
  Bell,
  ChevronRight,
  X,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/store/authStore';
import { useGamificationStore } from '@/store/gamificationStore';
import { displayNameFromAuth } from '@/lib/utils/display';
import { api } from '@/lib/api/authFetch';
import { getTrainingDashboard } from '@/features/training/api';
import { trainingDashboardQueryKey } from '@/features/training/dashboardQuery';
import { getProgress, type ModuleSummary } from '@/features/hatch-learning/api';
import { getUserActivity } from '@/features/gamification/api';
import { mapRawTrainingSessionToDashboardItem } from '@/features/training/DashboardRecentSessions';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/* ─── Helpers ─────────────────────────────────────────────────────────── */
const BRAND_BLUE = 'var(--sn-dash-brand)';
const BRAND_BLUE_SUBTLE = 'var(--sn-dash-brand-subtle)';
const BRAND_TEXT = 'var(--sn-dash-text-brand)';
const BRAND_BORDER = 'var(--sn-dash-brand-border)';
const SURFACE_BASE = 'var(--bg)';
const SURFACE_CARD = 'var(--s3)';
const SURFACE_CARD_ALT = 'var(--s2)';
const BORDER_SOFT = 'var(--line2)';
const TEXT_MUTED = 'var(--t2)';

const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function toLocalDateKey(value: Date | string): string {
  const d = value instanceof Date ? value : new Date(value);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

type CohortLeaderboardEntry = {
  user_id: string;
  rank: number;
  name: string;
  quiz_avg_score: number;
};

function initialsFromName(name: string): string {
  return name.trim().split(/\s+/).filter(Boolean).map((w) => w[0]).join('').toUpperCase().slice(0, 2) || '?';
}

/* ─── Persona meta (from SnakeCityPath) ──────────────────────────────── */
type PersonaSlug =
  | 'scout' | 'diplomat' | 'marksman' | 'detective' | 'judge'
  | 'guardian' | 'strategist' | 'negotiator' | 'closer' | 'champion';

type BldgStyle = 'corporate' | 'brick' | 'glass' | 'civic' | 'industrial';

interface PersonaMeta {
  slug: PersonaSlug;
  name: string;
  role: string;
  accent: string;
  desc: string;
  bldgStyle: BldgStyle;
}

const PERSONAS: PersonaMeta[] = [
  { slug: 'scout',      name: 'Scout',      role: 'Prospecting Expert',   accent: '#5DCAA5', bldgStyle: 'corporate', desc: "Master the art of prospecting. Learn how to identify high-value targets, navigate company structures, and find the right entry points." },
  { slug: 'diplomat',   name: 'Diplomat',   role: 'Relationship Manager', accent: '#ED93B1', bldgStyle: 'glass',     desc: "Build undeniable rapport. Discover how to establish trust instantly and map out the internal dynamics of your buyer's organization." },
  { slug: 'marksman',   name: 'Marksman',   role: 'Targeting Specialist', accent: '#85B7EB', bldgStyle: 'corporate', desc: "Sharpen your Ideal Customer Profile. Learn to qualify leads with precision and focus your energy only on deals that will close." },
  { slug: 'detective',  name: 'Detective',  role: 'Discovery Lead',       accent: '#FAC775', bldgStyle: 'brick',     desc: "Uncover the real pain points. Master active listening and the specific questioning frameworks needed to execute a flawless discovery call." },
  { slug: 'judge',      name: 'Judge',      role: 'Qualification Pro',    accent: '#B4B2A9', bldgStyle: 'civic',     desc: "Evaluate the deal's viability. Learn the strict criteria for moving a prospect forward or knowing exactly when to walk away." },
  { slug: 'guardian',   name: 'Guardian',   role: 'Objection Handler',    accent: '#5DCAA5', bldgStyle: 'industrial', desc: "Defend the value of your solution. Equip yourself with the exact talk-tracks needed to disarm common and difficult sales objections." },
  { slug: 'strategist', name: 'Strategist', role: 'Deal Architect',       accent: '#AFA9EC', bldgStyle: 'glass',     desc: "Map the path to signature. Learn how to navigate complex procurement processes and build consensus among multiple stakeholders." },
  { slug: 'negotiator', name: 'Negotiator', role: 'Terms Director',       accent: '#FAC775', bldgStyle: 'corporate', desc: "Protect your margins. Master the psychology of B2B negotiation, giving concessions strategically while securing favorable terms." },
  { slug: 'closer',     name: 'Closer',     role: 'Contract Executive',   accent: '#F09595', bldgStyle: 'brick',     desc: "Bring the deal across the finish line. Learn the closing sequences that turn verbal agreements into signed contracts." },
  { slug: 'champion',   name: 'Champion',   role: 'Success Advisor',      accent: '#FFE066', bldgStyle: 'civic',     desc: "Solidify the post-sale relationship. Ensure a flawless handoff to customer success and position the account for future expansion." },
];

/* ─── Cartoon persona symbols (from SnakeCityPath) ───────────────────── */
function CartoonPersonaSymbols() {
  return (
    <defs>
      <symbol id="cartoon-scout" viewBox="0 0 100 100">
        <rect x="42" y="78" width="16" height="14" fill="#D4A06E"/>
        <ellipse cx="50" cy="60" rx="22" ry="26" fill="#E8B89A"/>
        <ellipse cx="28" cy="60" rx="3" ry="5" fill="#D4A06E"/>
        <ellipse cx="72" cy="60" rx="3" ry="5" fill="#D4A06E"/>
        <ellipse cx="50" cy="42" rx="34" ry="5" fill="#3d2817"/>
        <path d="M 22 42 Q 22 22 50 22 Q 78 22 78 42 L 78 44 L 22 44 Z" fill="#5a3d00"/>
        <ellipse cx="50" cy="24" rx="22" ry="3" fill="#3d2817"/>
        <rect x="22" y="40" width="56" height="3" fill="#1a0e05"/>
        <path d="M 50 28 L 53 34 L 60 34 L 54.5 38 L 56.5 44 L 50 40 L 43.5 44 L 45.5 38 L 40 34 L 47 34 Z" fill="#FFC857"/>
        <path d="M 38 56 Q 42 53 46 56" stroke="#3d2817" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
        <path d="M 54 56 Q 58 53 62 56" stroke="#3d2817" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
        <ellipse cx="42" cy="62" rx="2.4" ry="3" fill="#1a1a1a"/>
        <ellipse cx="58" cy="62" rx="2.4" ry="3" fill="#1a1a1a"/>
        <circle cx="43" cy="61" r="0.9" fill="white"/>
        <circle cx="59" cy="61" r="0.9" fill="white"/>
        <path d="M 44 80 Q 50 84 56 80" stroke="#3d2817" strokeWidth="1.8" fill="none" strokeLinecap="round"/>
        <ellipse cx="34" cy="74" rx="3" ry="2" fill="#E89090" opacity="0.5"/>
        <ellipse cx="66" cy="74" rx="3" ry="2" fill="#E89090" opacity="0.5"/>
      </symbol>
      <symbol id="cartoon-diplomat" viewBox="0 0 100 100">
        <rect x="42" y="78" width="16" height="14" fill="#C99877"/>
        <ellipse cx="50" cy="60" rx="22" ry="26" fill="#D4A06E"/>
        <ellipse cx="28" cy="60" rx="3" ry="5" fill="#B88959"/>
        <ellipse cx="72" cy="60" rx="3" ry="5" fill="#B88959"/>
        <path d="M 28 44 Q 28 22 50 20 Q 72 22 72 44 Q 72 50 70 50 Q 64 38 54 37 Q 46 37 42 44 Q 36 40 32 47 Q 28 44 28 44" fill="#1a1a1a"/>
        <path d="M 36 32 Q 46 27 60 30" stroke="#3d2817" strokeWidth="1.4" fill="none" opacity="0.7"/>
        <path d="M 38 56 Q 42 53 46 56" stroke="#1a1a1a" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
        <path d="M 54 56 Q 58 53 62 56" stroke="#1a1a1a" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
        <ellipse cx="42" cy="62" rx="2.4" ry="3" fill="#1a1a1a"/>
        <ellipse cx="58" cy="62" rx="2.4" ry="3" fill="#1a1a1a"/>
        <circle cx="43" cy="61" r="0.9" fill="white"/>
        <circle cx="59" cy="61" r="0.9" fill="white"/>
        <path d="M 44 80 Q 50 83 56 80" stroke="#1a1a1a" strokeWidth="1.8" fill="none" strokeLinecap="round"/>
      </symbol>
      <symbol id="cartoon-marksman" viewBox="0 0 100 100">
        <rect x="42" y="78" width="16" height="14" fill="#D4A06E"/>
        <ellipse cx="50" cy="60" rx="22" ry="26" fill="#E8B89A"/>
        <ellipse cx="28" cy="60" rx="3" ry="5" fill="#D4A06E"/>
        <ellipse cx="72" cy="60" rx="3" ry="5" fill="#D4A06E"/>
        <path d="M 24 54 L 76 54 L 73 44 Q 73 28 50 26 Q 27 28 27 44 Z" fill="#A32D2D"/>
        <path d="M 76 50 L 90 46 L 88 56 L 90 60 L 76 56 Z" fill="#A32D2D"/>
        <circle cx="38" cy="40" r="1.4" fill="#791F1F"/>
        <circle cx="50" cy="38" r="1.4" fill="#791F1F"/>
        <circle cx="62" cy="40" r="1.4" fill="#791F1F"/>
        <path d="M 36 56 Q 42 52 47 56" stroke="#3d2817" strokeWidth="3" fill="none" strokeLinecap="round"/>
        <path d="M 53 56 Q 58 52 64 56" stroke="#3d2817" strokeWidth="3" fill="none" strokeLinecap="round"/>
        <ellipse cx="42" cy="62" rx="2.4" ry="3" fill="#1a1a1a"/>
        <circle cx="43" cy="61" r="0.9" fill="white"/>
        <rect x="52" y="58" width="16" height="8" rx="2" fill="#1a1a1a"/>
        <line x1="52" y1="60" x2="40" y2="54" stroke="#1a1a1a" strokeWidth="1.5"/>
        <line x1="68" y1="60" x2="78" y2="54" stroke="#1a1a1a" strokeWidth="1.5"/>
        <path d="M 41 80 Q 50 84 60 79" stroke="#3d2817" strokeWidth="2" fill="none" strokeLinecap="round"/>
      </symbol>
      <symbol id="cartoon-detective" viewBox="0 0 100 100">
        <rect x="42" y="78" width="16" height="14" fill="#C99877"/>
        <ellipse cx="50" cy="60" rx="22" ry="26" fill="#D4A06E"/>
        <ellipse cx="28" cy="60" rx="3" ry="5" fill="#B88959"/>
        <ellipse cx="72" cy="60" rx="3" ry="5" fill="#B88959"/>
        <ellipse cx="50" cy="40" rx="36" ry="5" fill="#3d2817"/>
        <path d="M 22 40 Q 22 18 50 18 Q 78 18 78 40 L 78 42 L 22 42 Z" fill="#5a3d00"/>
        <ellipse cx="50" cy="20" rx="20" ry="3" fill="#3d2817"/>
        <rect x="22" y="38" width="56" height="3" fill="#1a1a1a"/>
        <path d="M 28 44 L 28 60" stroke="#1a1a1a" strokeWidth="3" strokeLinecap="round"/>
        <path d="M 72 44 L 72 60" stroke="#1a1a1a" strokeWidth="3" strokeLinecap="round"/>
        <path d="M 38 56 Q 42 53 46 56" stroke="#1a1a1a" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
        <path d="M 54 56 Q 58 53 62 56" stroke="#1a1a1a" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
        <ellipse cx="42" cy="62" rx="2.4" ry="2.5" fill="#1a1a1a"/>
        <ellipse cx="58" cy="62" rx="2.4" ry="2.5" fill="#1a1a1a"/>
        <path d="M 40 78 Q 45 81 50 80 Q 55 81 60 78" stroke="#1a1a1a" strokeWidth="3.5" fill="none" strokeLinecap="round"/>
        <path d="M 45 84 Q 50 86 55 84" stroke="#1a1a1a" strokeWidth="1.4" fill="none" strokeLinecap="round"/>
      </symbol>
      <symbol id="cartoon-judge" viewBox="0 0 100 100">
        <rect x="42" y="78" width="16" height="14" fill="#C99877"/>
        <ellipse cx="50" cy="60" rx="22" ry="26" fill="#D4A06E"/>
        <ellipse cx="28" cy="60" rx="3" ry="5" fill="#B88959"/>
        <ellipse cx="72" cy="60" rx="3" ry="5" fill="#B88959"/>
        <ellipse cx="29" cy="46" rx="9" ry="7" fill="white"/>
        <ellipse cx="71" cy="46" rx="9" ry="7" fill="white"/>
        <ellipse cx="27" cy="62" rx="10" ry="9" fill="white"/>
        <ellipse cx="73" cy="62" rx="10" ry="9" fill="white"/>
        <ellipse cx="29" cy="78" rx="9" ry="8" fill="white"/>
        <ellipse cx="71" cy="78" rx="9" ry="8" fill="white"/>
        <path d="M 26 40 Q 26 18 50 18 Q 74 18 74 40 L 74 48 Q 64 40 50 40 Q 36 40 26 48 Z" fill="white"/>
        <circle cx="42" cy="62" r="6" fill="none" stroke="#1a1a1a" strokeWidth="2"/>
        <circle cx="58" cy="62" r="6" fill="none" stroke="#1a1a1a" strokeWidth="2"/>
        <line x1="48" y1="62" x2="52" y2="62" stroke="#1a1a1a" strokeWidth="2"/>
        <ellipse cx="42" cy="62" rx="2" ry="2.5" fill="#1a1a1a"/>
        <ellipse cx="58" cy="62" rx="2" ry="2.5" fill="#1a1a1a"/>
        <path d="M 44 84 L 56 84" stroke="#1a1a1a" strokeWidth="2.5" strokeLinecap="round"/>
      </symbol>
      <symbol id="cartoon-guardian" viewBox="0 0 100 100">
        <rect x="42" y="78" width="16" height="14" fill="#D4A06E"/>
        <ellipse cx="50" cy="60" rx="22" ry="26" fill="#E8B89A"/>
        <ellipse cx="28" cy="60" rx="3" ry="5" fill="#D4A06E"/>
        <ellipse cx="72" cy="60" rx="3" ry="5" fill="#D4A06E"/>
        <path d="M 24 44 L 24 28 Q 24 14 50 14 Q 76 14 76 28 L 76 44 L 72 52 L 28 52 Z" fill="#5F5E5A"/>
        <rect x="46" y="14" width="8" height="38" fill="#888780"/>
        <rect x="28" y="54" width="44" height="3" fill="#1a1a1a"/>
        <rect x="32" y="58" width="36" height="6" fill="#1a1a1a"/>
        <ellipse cx="42" cy="62" rx="2" ry="2" fill="white"/>
        <ellipse cx="58" cy="62" rx="2" ry="2" fill="white"/>
        <circle cx="42" cy="62" r="1" fill="#1a1a1a"/>
        <circle cx="58" cy="62" r="1" fill="#1a1a1a"/>
        <path d="M 44 84 L 56 84" stroke="#3d2817" strokeWidth="2.5" strokeLinecap="round"/>
      </symbol>
      <symbol id="cartoon-strategist" viewBox="0 0 100 100">
        <rect x="42" y="78" width="16" height="14" fill="#D4A06E"/>
        <ellipse cx="50" cy="60" rx="22" ry="26" fill="#E8B89A"/>
        <ellipse cx="28" cy="60" rx="3" ry="5" fill="#D4A06E"/>
        <ellipse cx="72" cy="60" rx="3" ry="5" fill="#D4A06E"/>
        <path d="M 28 48 Q 28 26 50 24 Q 72 26 72 48 Q 72 40 64 38 Q 50 36 38 38 Q 28 40 28 48" fill="#3d2817"/>
        <path d="M 30 28 L 30 16 L 38 24 L 44 10 L 50 24 L 56 10 L 62 24 L 70 16 L 70 28 Z" fill="#FFC857" stroke="#854f0b" strokeWidth="2"/>
        <circle cx="38" cy="24" r="2" fill="#A32D2D"/>
        <circle cx="50" cy="22" r="2.5" fill="#5DCAA5"/>
        <circle cx="62" cy="24" r="2" fill="#378ADD"/>
        <rect x="30" y="27" width="40" height="4" fill="#854f0b"/>
        <path d="M 38 56 Q 42 53 46 56" stroke="#3d2817" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
        <path d="M 54 56 Q 58 53 62 56" stroke="#3d2817" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
        <ellipse cx="42" cy="62" rx="2.4" ry="3" fill="#1a1a1a"/>
        <ellipse cx="58" cy="62" rx="2.4" ry="3" fill="#1a1a1a"/>
        <circle cx="43" cy="61" r="0.9" fill="white"/>
        <circle cx="59" cy="61" r="0.9" fill="white"/>
        <path d="M 44 78 Q 50 81 56 78" stroke="#3d2817" strokeWidth="2" fill="none" strokeLinecap="round"/>
        <path d="M 36 80 Q 36 92 50 94 Q 64 92 64 80 L 62 86 Q 50 92 38 86 Z" fill="#3d2817"/>
      </symbol>
      <symbol id="cartoon-negotiator" viewBox="0 0 100 100">
        <rect x="42" y="78" width="16" height="14" fill="#C99877"/>
        <ellipse cx="50" cy="60" rx="22" ry="26" fill="#D4A06E"/>
        <ellipse cx="28" cy="60" rx="3" ry="5" fill="#B88959"/>
        <ellipse cx="72" cy="60" rx="3" ry="5" fill="#B88959"/>
        <path d="M 28 46 Q 28 24 50 22 Q 72 24 72 46 Q 72 50 70 50 Q 64 38 50 38 Q 36 38 32 50 Q 28 50 28 46" fill="#3d2817"/>
        <circle cx="42" cy="62" r="6" fill="rgba(255,255,255,0.2)" stroke="#1a1a1a" strokeWidth="1.8"/>
        <circle cx="58" cy="62" r="6" fill="rgba(255,255,255,0.2)" stroke="#1a1a1a" strokeWidth="1.8"/>
        <line x1="48" y1="62" x2="52" y2="62" stroke="#1a1a1a" strokeWidth="1.8"/>
        <ellipse cx="42" cy="62" rx="2" ry="2.5" fill="#1a1a1a"/>
        <ellipse cx="58" cy="62" rx="2" ry="2.5" fill="#1a1a1a"/>
        <path d="M 41 82 Q 50 86 59 82" stroke="#1a1a1a" strokeWidth="2" fill="none" strokeLinecap="round"/>
      </symbol>
      <symbol id="cartoon-closer" viewBox="0 0 100 100">
        <rect x="42" y="78" width="16" height="14" fill="#E8B89A"/>
        <ellipse cx="50" cy="60" rx="22" ry="26" fill="#F4D4B0"/>
        <ellipse cx="28" cy="60" rx="3" ry="5" fill="#E8B89A"/>
        <ellipse cx="72" cy="60" rx="3" ry="5" fill="#E8B89A"/>
        <path d="M 24 48 Q 24 24 50 22 Q 76 24 76 48 Q 76 52 74 52 Q 66 34 50 34 Q 34 34 26 52 Q 24 52 24 48" fill="#1a1a1a"/>
        <path d="M 38 50 Q 42 47 46 50" stroke="#1a1a1a" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
        <path d="M 54 50 Q 58 47 62 50" stroke="#1a1a1a" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
        <path d="M 32 56 Q 32 68 42 68 Q 50 68 50 56 Z" fill="#1a1a1a"/>
        <path d="M 50 56 Q 50 68 58 68 Q 68 68 68 56 Z" fill="#1a1a1a"/>
        <line x1="32" y1="58" x2="24" y2="52" stroke="#1a1a1a" strokeWidth="2"/>
        <line x1="68" y1="58" x2="76" y2="52" stroke="#1a1a1a" strokeWidth="2"/>
        <path d="M 40 84 Q 48 88 56 86 L 60 84" stroke="#1a1a1a" strokeWidth="2.2" fill="none" strokeLinecap="round"/>
      </symbol>
      <symbol id="cartoon-champion" viewBox="0 0 100 100">
        <rect x="42" y="78" width="16" height="14" fill="#D4A06E"/>
        <ellipse cx="50" cy="60" rx="22" ry="26" fill="#E8B89A"/>
        <ellipse cx="28" cy="60" rx="3" ry="5" fill="#D4A06E"/>
        <ellipse cx="72" cy="60" rx="3" ry="5" fill="#D4A06E"/>
        <path d="M 26 46 Q 26 24 50 22 Q 74 24 74 46 L 74 52 Q 64 42 50 42 Q 36 42 26 52 Z" fill="#3d2817"/>
        <path d="M 28 24 L 28 10 L 38 18 L 44 2 L 50 16 L 56 2 L 62 18 L 72 10 L 72 24 Z" fill="#FFE066" stroke="#854f0b" strokeWidth="2"/>
        <circle cx="38" cy="18" r="2.5" fill="#A32D2D"/>
        <circle cx="50" cy="16" r="3" fill="#5DCAA5"/>
        <circle cx="62" cy="18" r="2.5" fill="#378ADD"/>
        <rect x="28" y="22" width="44" height="5" fill="#FFC857"/>
        <path d="M 38 56 Q 42 53 46 56" stroke="#3d2817" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
        <path d="M 54 56 Q 58 53 62 56" stroke="#3d2817" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
        <ellipse cx="42" cy="62" rx="2.4" ry="3" fill="#1a1a1a"/>
        <ellipse cx="58" cy="62" rx="2.4" ry="3" fill="#1a1a1a"/>
        <circle cx="43" cy="61" r="0.9" fill="white"/>
        <circle cx="59" cy="61" r="0.9" fill="white"/>
        <path d="M 40 80 Q 50 88 60 80" stroke="#3d2817" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
      </symbol>
    </defs>
  );
}

/* ─── Inline Building SVG ─────────────────────────────────────────────── */
interface InlineBuildingProps {
  personaIdx: number;
  isDone: boolean;
  isActive: boolean;
  isLocked: boolean;
  size?: number;
}

function InlineBuilding({ personaIdx, isDone, isActive, isLocked, size = 80 }: InlineBuildingProps) {
  const persona = PERSONAS[personaIdx];

  const styleSpec: Record<BldgStyle, {
    W: number; H: number; D: number;
    floors: number; winCols: number;
    topShape: 'flat' | 'spire' | 'dome' | 'pediment' | 'water-tower';
  }> = {
    corporate:  { W: 46, H: 130, D: 22, floors: 6, winCols: 3, topShape: 'spire' },
    glass:      { W: 44, H: 145, D: 21, floors: 7, winCols: 3, topShape: 'flat' },
    brick:      { W: 50, H: 105, D: 24, floors: 4, winCols: 3, topShape: 'water-tower' },
    civic:      { W: 56, H: 100, D: 26, floors: 3, winCols: 4, topShape: 'pediment' },
    industrial: { W: 48, H:  95, D: 23, floors: 3, winCols: 3, topShape: 'water-tower' },
  };
  const spec = styleSpec[persona.bldgStyle];
  const { W, H, D, floors, winCols, topShape } = spec;

  // Scale everything to fit in a compact viewBox
  const VW = 140;
  const VH = 120;
  const cx = VW / 2;
  const cy = VH - 10;

  const pTop   = `M ${cx},${cy - H - D} L ${cx + W},${cy - H} L ${cx},${cy - H + D} L ${cx - W},${cy - H} Z`;
  const pLeft  = `M ${cx - W},${cy - H} L ${cx},${cy - H + D} L ${cx},${cy + D} L ${cx - W},${cy} Z`;
  const pRight = `M ${cx},${cy - H + D} L ${cx + W},${cy - H} L ${cx + W},${cy} L ${cx},${cy + D} Z`;

  const isBrick = persona.bldgStyle === 'brick';
  const frontFill = isActive ? '#3a4f8a' : isDone ? '#2f3d57' : isBrick ? '#3d3041' : '#2a3447';
  const sideFill  = isActive ? '#2a3a6e' : isDone ? '#222b40' : isBrick ? '#2c2230' : '#1d2535';
  const roofFill  = isActive ? '#4F6BFF' : isDone ? '#3d4d68' : '#374459';

  const winOnColor = isActive ? '#4F6BFF' : isDone ? '#7DA3FF' : 'rgba(220,235,255,0.5)';
  const winOffColor = 'rgba(180,200,255,0.06)';

  const floorTop = cy - H + 12;
  const floorBottom = cy - 16;
  const floorHeight = (floorBottom - floorTop) / floors;
  const winH = Math.min(floorHeight * 0.55, 8);
  const colSpacing = (W - 16) / winCols;
  const colW = colSpacing * 0.62;

  const leftWindows: Array<{ id: string; lit: boolean; path: string }> = [];
  for (let f = 0; f < floors; f++) {
    const yBase = floorTop + (f + 0.3) * floorHeight;
    for (let c = 0; c < winCols; c++) {
      const xLeft = cx - W + 10 + c * colSpacing;
      const skewLeft = (xLeft - cx + W) * (D / W) / 2;
      const yLeftTop = yBase + skewLeft;
      const yLeftBot = yLeftTop + winH;
      const xRight = xLeft + colW;
      const skewRight = (xRight - cx + W) * (D / W) / 2;
      const yRightTop = yBase + skewRight;
      const yRightBot = yRightTop + winH;
      const path = `M ${xLeft},${yLeftTop} L ${xRight},${yRightTop} L ${xRight},${yRightBot} L ${xLeft},${yLeftBot} Z`;
      leftWindows.push({ id: `wl-${f}-${c}`, lit: (f + c) % 3 !== 1, path });
    }
  }

  const rightWindows: Array<{ id: string; lit: boolean; path: string }> = [];
  for (let f = 0; f < floors; f++) {
    const yBase = floorTop + (f + 0.3) * floorHeight;
    for (let c = 0; c < winCols; c++) {
      const xLeft = cx + 6 + c * colSpacing;
      const skewLeft = (W - (xLeft - cx)) * (D / W) / 2;
      const yLeftTop = yBase + skewLeft;
      const yLeftBot = yLeftTop + winH;
      const xRight = xLeft + colW;
      const skewRight = (W - (xRight - cx)) * (D / W) / 2;
      const yRightTop = yBase + skewRight;
      const yRightBot = yRightTop + winH;
      const path = `M ${xLeft},${yLeftTop} L ${xRight},${yRightTop} L ${xRight},${yRightBot} L ${xLeft},${yLeftBot} Z`;
      rightWindows.push({ id: `wr-${f}-${c}`, lit: (f + c) % 4 !== 1, path });
    }
  }

  const topY = cy - H - D;
  const doorH = 14, doorW = 10;
  const doorX = cx - W / 2 - doorW / 2;
  const doorBaseY = cy;
  const doorTopY = cy - doorH;
  const doorSkewBase = (doorX - cx + W) * (D / W) / 2;
  const doorSkewRight = (doorX + doorW - cx + W) * (D / W) / 2;
  const doorPath = `M ${doorX},${doorBaseY + doorSkewBase}
                    L ${doorX + doorW},${doorBaseY + doorSkewRight}
                    L ${doorX + doorW},${doorTopY + doorSkewRight}
                    L ${doorX},${doorTopY + doorSkewBase} Z`;

  return (
    <svg
      viewBox={`0 0 ${VW} ${VH}`}
      width={size}
      height={size * (VH / VW)}
      style={{ display: 'block', flexShrink: 0, opacity: isLocked ? 0.35 : 1 }}
    >
      <defs>
        <filter id={`bldg-glow-${personaIdx}`} x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="4" result="blur"/>
          <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>

      {isActive && (
        <ellipse cx={cx} cy={cy + D + 2} rx={W + 28} ry={D + 14}
          fill="#4F6BFF" opacity="0.18" style={{ filter: 'blur(14px)' }}/>
      )}

      <path d={pRight} fill={sideFill} stroke="rgba(255,255,255,0.06)" strokeWidth="0.7"/>
      <path d={pLeft}  fill={frontFill} stroke="rgba(255,255,255,0.12)" strokeWidth="0.7"/>
      <path d={pTop}   fill={roofFill}  stroke="rgba(255,255,255,0.18)" strokeWidth="0.8"/>

      {leftWindows.map((w) => (
        <path key={w.id} d={w.path}
          fill={w.lit ? winOnColor : winOffColor}
          opacity={w.lit ? (isActive ? 0.9 : isDone ? 0.7 : 0.45) : 0.2}/>
      ))}
      {rightWindows.map((w) => (
        <path key={w.id} d={w.path}
          fill={w.lit ? winOnColor : winOffColor}
          opacity={w.lit ? (isActive ? 0.55 : isDone ? 0.4 : 0.28) : 0.12}/>
      ))}

      <path d={doorPath} fill={isLocked ? '#1a1a1a' : '#4F6BFF'}
        stroke="rgba(0,0,0,0.4)" strokeWidth="0.5" opacity={isLocked ? 0.4 : 0.95}/>

      {/* Neon stripe on roof */}
      {!isLocked && (
        <line
          x1={cx - W + 4} y1={cy - H + 6 + 4 * (D / W) / 2}
          x2={cx - 4}     y2={cy - H + 6 + (W - 4) * (D / W) / 2}
          stroke="#4F6BFF" strokeWidth="2.5"
          opacity={isActive ? 1 : 0.7}
          strokeLinecap="round"/>
      )}

      {/* Top decoration */}
      {topShape === 'spire' && (
        <line x1={cx} y1={topY} x2={cx} y2={topY - (isActive ? 16 : 10)}
          stroke={isActive ? '#4F6BFF' : isDone ? '#7DA3FF' : 'rgba(255,255,255,0.3)'}
          strokeWidth={isActive ? 2 : 1.2} strokeLinecap="round"/>
      )}
      {topShape === 'pediment' && (
        <path d={`M ${cx - W * 0.7},${topY + D * 0.5} L ${cx},${topY - 10} L ${cx + W * 0.7},${topY + D * 0.5} Z`}
          fill="rgba(255,255,255,0.1)" stroke="rgba(255,255,255,0.3)" strokeWidth="0.7"/>
      )}
      {topShape === 'water-tower' && (
        <>
          <ellipse cx={cx} cy={topY - 4} rx="10" ry="3"
            fill="rgba(255,255,255,0.1)" stroke="rgba(255,255,255,0.25)" strokeWidth="0.5"/>
          <rect x={cx - 10} y={topY - 14} width="20" height="10"
            fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.2)" strokeWidth="0.5"/>
        </>
      )}

      {isDone && !isActive && (
        <circle cx={cx} cy={topY - (topShape === 'spire' ? 12 : 8)} r="3"
          fill="#7DA3FF" opacity="0.9"/>
      )}
    </svg>
  );
}

/* ─── Module row with inline building ────────────────────────────────── */
interface ModuleRowProps {
  mod: ModuleSummary;
  personaIdx: number;
  isActive: boolean;
  isDone: boolean;
  isLocked: boolean;
  onClick: () => void;
}

function ModuleRow({ mod, personaIdx, isActive, isDone, isLocked, onClick }: ModuleRowProps) {
  const persona = PERSONAS[personaIdx];
  return (
    <div
      onClick={!isLocked ? onClick : undefined}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        padding: '10px 14px',
        borderRadius: 12,
        border: `0.5px solid ${isActive ? 'rgba(79,107,255,0.5)' : 'rgba(255,255,255,0.06)'}`,
        background: isActive ? 'rgba(79,107,255,0.08)' : 'rgba(255,255,255,0.02)',
        cursor: isLocked ? 'default' : 'pointer',
        opacity: isLocked ? 0.35 : 1,
        transition: 'border-color 0.15s, background 0.15s',
        marginBottom: 6,
      }}
    >
      <InlineBuilding
        personaIdx={personaIdx}
        isDone={isDone}
        isActive={isActive}
        isLocked={isLocked}
        size={72}
      />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{
          fontSize: 13, fontWeight: 500,
          color: isActive ? '#fff' : isDone ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.5)',
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
        }}>
          {mod.title}
        </div>
        <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)', marginTop: 2 }}>
          {persona.name} · {persona.role}
        </div>
      </div>
      <span style={{
        fontSize: 10,
        padding: '2px 9px',
        borderRadius: 20,
        whiteSpace: 'nowrap',
        flexShrink: 0,
        ...(isActive
          ? { background: 'rgba(79,107,255,0.2)', color: '#c6d2ff', border: '0.5px solid rgba(79,107,255,0.5)' }
          : isDone
          ? { background: 'rgba(79,107,255,0.14)', color: '#9fb7ff', border: '0.5px solid rgba(79,107,255,0.28)' }
          : { background: 'rgba(255,255,255,0.04)', color: 'rgba(255,255,255,0.3)', border: '0.5px solid rgba(255,255,255,0.08)' }),
      }}>
        {isActive ? 'In progress' : isDone ? 'Done' : 'Locked'}
      </span>
    </div>
  );
}

/* ─── Module detail modal ─────────────────────────────────────────────── */
interface ModuleModalProps {
  mod: ModuleSummary;
  personaIdx: number;
  onClose: () => void;
  onEnter: () => void;
}

function ModuleModal({ mod, personaIdx, onClose, onEnter }: ModuleModalProps) {
  const persona = PERSONAS[personaIdx];
  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 100,
        background: 'rgba(0,0,0,0.72)',
        backdropFilter: 'blur(12px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 24,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%', maxWidth: 440,
          background: 'linear-gradient(160deg, #0d1422 0%, #080d16 100%)',
          borderRadius: 24,
          border: '1px solid rgba(255,255,255,0.1)',
          boxShadow: '0 32px 80px rgba(0,0,0,0.7)',
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 4, background: `linear-gradient(90deg, transparent, var(--sn-dash-brand), transparent)` }}/>
        <button
          onClick={onClose}
          style={{
            position: 'absolute', top: 14, right: 14, zIndex: 5,
            background: 'rgba(255,255,255,0.08)',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '50%', width: 32, height: 32,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: 'rgba(255,255,255,0.7)', cursor: 'pointer',
          }}
        >
          <X size={15} />
        </button>
        <div style={{ padding: '40px 32px 32px', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
          <div style={{
            width: 116, height: 116, borderRadius: '50%',
            background: '#1a2030',
            border: `3px solid ${BRAND_BORDER}`,
            boxShadow: `0 0 0 6px rgba(79,107,255,0.18)`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            marginBottom: 24, overflow: 'hidden',
          }}>
            <svg width="100" height="100" viewBox="0 0 100 100">
              <CartoonPersonaSymbols />
              <use href={`#cartoon-${persona.slug}`}/>
            </svg>
          </div>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 7,
            background: 'rgba(79,107,255,0.12)',
            border: '1px solid rgba(79,107,255,0.3)',
            borderRadius: 100, padding: '5px 14px', marginBottom: 14,
          }}>
            <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--sn-dash-brand)', boxShadow: '0 0 6px var(--sn-dash-brand)' }}/>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', color: 'var(--sn-dash-brand)', textTransform: 'uppercase' }}>
              {persona.role}
            </span>
          </div>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: 'white', margin: '0 0 6px', lineHeight: 1.25 }}>
            {mod.title}
          </h2>
          <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.4)', fontWeight: 500, marginBottom: 20, display: 'block' }}>
            {persona.name} · {(personaIdx + 1) * 25} pts
          </span>
          <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.72)', lineHeight: 1.7, marginBottom: 26, textAlign: 'left' }}>
            {persona.desc}
          </p>
          <div style={{ width: '100%', height: 1, background: 'rgba(255,255,255,0.07)', marginBottom: 22 }}/>
          <button
            onClick={onEnter}
            style={{
              width: '100%', padding: '14px 24px', borderRadius: 12,
              background: 'var(--sn-dash-brand)',
              color: 'white', border: 'none', fontSize: 15, fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Enter building →
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── Main Dashboard ──────────────────────────────────────────────────── */
export function SalesRepHomeDashboard({ layout = 'home' }: { layout?: 'home' | 'hatch' } = {}) {
  const router = useRouter();
  const { user, profile, session, initialized: authInitialized } = useAuthStore();
  const [timeGreeting, setTimeGreeting] = useState<string>('Hi');
  const [selectedModuleIdx, setSelectedModuleIdx] = useState<number | null>(null);

  const { summary: storeSummary, initialize: initGam, initialized: gamInitialized } = useGamificationStore();

  useEffect(() => {
    if (authInitialized && user && session && !gamInitialized) {
      void initGam();
    }
  }, [authInitialized, user, session, gamInitialized, initGam]);

  const { data: trainingDash } = useQuery({
    queryKey: trainingDashboardQueryKey(user?.id),
    queryFn: ({ signal }) => getTrainingDashboard(signal),
    enabled: Boolean(user?.id && authInitialized),
    staleTime: 60_000, gcTime: 10 * 60_000, refetchOnWindowFocus: false,
  });

  const { data: learnProgressResult } = useQuery({
    queryKey: ['hatch-learn-progress', user?.id],
    queryFn: getProgress,
    enabled: Boolean(user?.id && authInitialized),
    staleTime: 60_000, gcTime: 10 * 60_000, refetchOnWindowFocus: false,
  });
  const learnProgress = learnProgressResult?.data ?? null;

  const { data: leaderboardEntries = [] } = useQuery({
    queryKey: ['sales-rep-home-cohort-leaderboard', user?.id],
    queryFn: async () => {
      const res = await api.get<CohortLeaderboardEntry[]>('/api/hatch/leaderboard');
      return res.data ?? [];
    },
    enabled: Boolean(user?.id && authInitialized),
    staleTime: 60_000, gcTime: 10 * 60_000, refetchOnWindowFocus: false,
  });

  const { data: activityData } = useQuery({
    queryKey: ['sales-rep-home-activity', user?.id],
    queryFn: () => getUserActivity(14),
    enabled: Boolean(user?.id && authInitialized),
    staleTime: 60_000, gcTime: 10 * 60_000, refetchOnWindowFocus: false,
  });

  /* ── Derived ── */
  const summary = trainingDash?.gamification ?? storeSummary;
  const firstName = (displayNameFromAuth(user, profile)).split(' ')[0] || 'there';

  const recentSessions = useMemo(() => {
    const raw = trainingDash?.recent_sessions || [];
    return (raw as any[]).map(s => mapRawTrainingSessionToDashboardItem(s, new Map()));
  }, [trainingDash]);

  const proficiencyPercent =
    typeof learnProgress?.progress_percent === 'number'
      ? Math.max(0, Math.min(100, learnProgress.progress_percent))
      : summary && summary.xp_to_next > 0
        ? Math.min(100, (summary.xp_in_level / summary.xp_to_next) * 100)
        : 0;

  const allModules = useMemo(() => learnProgress?.modules ?? [], [learnProgress?.modules]);

  const nextModuleId = useMemo(() => {
    const m = allModules.find((m: ModuleSummary) => m.progress_status !== 'completed');
    return m?.id;
  }, [allModules]);

  const recommendedModule = useMemo(() => {
    return allModules.find((m: ModuleSummary) => m.id === nextModuleId) ?? allModules[0] ?? null;
  }, [allModules, nextModuleId]);

  const consistencyByDay = useMemo(() => {
    const recent = (activityData?.activities ?? []).slice(-7);
    const today = new Date();
    const todayKey = toLocalDateKey(today);
    const monday = new Date(today);
    const dayOfWeek = monday.getDay();
    const daysFromMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    monday.setDate(monday.getDate() - daysFromMonday);
    const weekDates = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      return toLocalDateKey(d);
    });
    const trainingByDate = new Map(
      recent.map((day) => [day.date, Boolean(day.training_sessions > 0)] as const),
    );
    const moduleTouchedDates = new Set(
      (learnProgress?.modules ?? [])
        .map((m) => m.last_touched_at)
        .filter((v): v is string => Boolean(v))
        .map((v) => toLocalDateKey(v)),
    );
    return weekDates.map((date) => {
      if (date > todayKey) return false;
      return Boolean(trainingByDate.get(date) || moduleTouchedDates.has(date));
    });
  }, [activityData?.activities, learnProgress?.modules]);

  const myCohortRank = useMemo(() => {
    const myUserId = summary?.user_id ?? user?.id;
    if (!myUserId) return null;
    return leaderboardEntries.find((e) => e.user_id === myUserId)?.rank ?? null;
  }, [leaderboardEntries, summary?.user_id, user?.id]);

  useEffect(() => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) setTimeGreeting('Good morning');
    else if (hour >= 12 && hour < 17) setTimeGreeting('Good afternoon');
    else if (hour >= 17 && hour < 21) setTimeGreeting('Good evening');
    else setTimeGreeting('Good night');
  }, []);

  if (!authInitialized) return <Skeleton className="h-[600px] w-full rounded-xl" />;

  const handleModuleEnter = (modId: string) => {
    router.push(`/hatch/learn/modules/${modId}`);
  };

  /* ── Render ── */
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        minHeight: layout === 'home' ? '100vh' : '100%',
        background: SURFACE_BASE,
        color: 'var(--t1)',
        fontFamily: 'var(--font-inter), system-ui, sans-serif',
        fontSize: 13,
        letterSpacing: '-0.01em',
      }}
    >
      <style>{`
        @keyframes float-badge { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
        .active-badge-float { animation: float-badge 2.4s ease-in-out infinite; }
        .module-hover:hover { border-color: rgba(79,107,255,0.3) !important; background: rgba(79,107,255,0.04) !important; }
      `}</style>

      {/* Header */}
      <div style={{ padding: '24px 24px 10px', borderBottom: '0.5px solid var(--line)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div
              style={{
                fontSize: 11,
                fontWeight: 600,
                textTransform: 'uppercase',
                letterSpacing: '0.2em',
                color: TEXT_MUTED,
                marginBottom: 6,
              }}
            >
              Sales Readiness
            </div>
            <h1
              className="sn-home-welcome-title text-balance"
              style={{
                color: 'var(--sn-dash-text-primary, var(--foreground))',
                margin: 0,
                lineHeight: 1.15,
              }}
            >
              {timeGreeting}, {firstName}
            </h1>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{
              display: 'flex', alignItems: 'center', gap: 5,
              background: 'var(--sn-dash-streak-bg)',
              border: '0.5px solid var(--sn-dash-streak-border)',
              borderRadius: 20, padding: '5px 10px',
              fontSize: 12, color: 'var(--sn-dash-streak)',
            }}>
              <Flame style={{ width: 13, height: 13, color: '#f97316' }} />
              {summary?.streak_current || 0}
            </div>
            <div style={{
              display: 'flex', alignItems: 'center', gap: 5,
              background: BRAND_BLUE_SUBTLE,
              border: `0.5px solid ${BRAND_BORDER}`,
              borderRadius: 20, padding: '5px 10px',
              fontSize: 12, color: BRAND_TEXT,
            }}>
              <Zap style={{ width: 13, height: 13 }} fill="currentColor" />
              {(summary?.xp_total || 0).toLocaleString()} XP
            </div>
            <button style={{
              width: 32, height: 32, borderRadius: '50%',
              background: SURFACE_CARD_ALT,
              border: `0.5px solid ${BORDER_SOFT}`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: TEXT_MUTED, cursor: 'pointer',
            }}>
              <Bell style={{ width: 13, height: 13 }} />
            </button>
          </div>
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 2fr',
          minHeight: 0,
          flex: 1,
        }}
      >
      {/* ── LEFT: Streak + Performance (1 part) ── */}
      <div style={{
        padding: '18px 24px 28px',
        display: 'flex',
        flexDirection: 'column',
        gap: 20,
        overflowY: 'auto',
      }}>

        {/* Streak card */}
        <div>
          <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.07em', color: TEXT_MUTED, marginBottom: 10 }}>
            Streak
          </div>
          <div style={{ background: SURFACE_CARD, borderRadius: 14, padding: 18, border: `0.5px solid ${BORDER_SOFT}` }}>
            <div style={{ fontSize: 36, textAlign: 'center', marginBottom: 2 }}>🔥</div>
            <div style={{ fontSize: 32, fontWeight: 500, color: '#fff', textAlign: 'center' }}>
              {summary?.streak_current || 0}
            </div>
            <div style={{ fontSize: 11, color: TEXT_MUTED, textAlign: 'center', marginBottom: 16 }}>
              day streak
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              {DAY_LABELS.map((day, i) => (
                <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
                  <span style={{ fontSize: 9, color: TEXT_MUTED }}>{day}</span>
                  <div style={{
                    width: 24, height: 24, borderRadius: '50%',
                    background: consistencyByDay[i] ? 'rgba(249,115,22,0.86)' : 'rgba(255,255,255,0.06)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    {consistencyByDay[i] && (
                      <Flame style={{ width: 11, height: 11, color: '#fff' }} fill="white" />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Performance stats */}
        <div>
          <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.07em', color: TEXT_MUTED, marginBottom: 10 }}>
            Performance
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[
              { label: 'Sessions completed', value: String(summary?.total_sessions || 0), delta: null },
              { label: 'Average score', value: `${Math.round(summary?.average_score || 0)}%`, delta: null },
              { label: 'Proficiency index', value: `${Math.round(proficiencyPercent)}%`, delta: null },
              { label: 'Peer rank', value: myCohortRank ? `#${myCohortRank}` : '#—', delta: null },
            ].map((s) => (
              <div key={s.label} style={{
                background: SURFACE_CARD, borderRadius: 10, padding: '12px 14px',
                border: `0.5px solid ${BORDER_SOFT}`,
              }}>
                <div style={{ fontSize: 22, fontWeight: 500, color: 'var(--t1)' }}>{s.value}</div>
                <div style={{ fontSize: 11, color: TEXT_MUTED, marginTop: 2 }}>{s.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Feedback */}
        <div>
          <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.07em', color: TEXT_MUTED, marginBottom: 10 }}>
            Latest feedback
          </div>
          <div style={{ background: SURFACE_CARD, borderRadius: 10, padding: 14, border: `0.5px solid ${BORDER_SOFT}` }}>
            <div style={{ fontSize: 10, color: TEXT_MUTED, marginBottom: 6 }}>
              From <span style={{ color: BRAND_TEXT }}>Detective</span>
            </div>
            <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.65)', lineHeight: 1.6 }}>
              Pitch is clear and value-focused. Add a stronger stat early to hook your prospect faster.
            </div>
            <div style={{ fontSize: 11, color: BRAND_TEXT, marginTop: 8, cursor: 'pointer' }}>
              View full feedback →
            </div>
          </div>
        </div>
      </div>

      {/* ── RIGHT: Module exploration (2 parts) ── */}
      <div style={{ display: 'flex', flexDirection: 'column', overflowY: 'auto' }}>

        {/* Continue banner */}
        <div style={{
          margin: '24px 24px 0',
          background: `linear-gradient(135deg, ${BRAND_BLUE} 0%, #2f4acb 100%)`,
          borderRadius: 16,
          padding: '20px 24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          flexShrink: 0,
        }}>
          <div>
            <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.5)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 6 }}>
              Continue learning
            </div>
            <div style={{ fontSize: 16, fontWeight: 500, color: '#fff', lineHeight: 1.4, maxWidth: 340 }}>
              {recommendedModule?.title || 'Your pitch — deliver a crisp, value-led story'}
            </div>
            <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.5)', marginTop: 4 }}>
              Module {allModules.findIndex((m: ModuleSummary) => m.id === nextModuleId) + 1} of {allModules.length}
            </div>
            <div style={{ marginTop: 12 }}>
              <div style={{ height: 3, background: 'rgba(255,255,255,0.2)', borderRadius: 2, width: 240 }}>
                <div style={{ height: 3, background: '#fff', borderRadius: 2, width: `${proficiencyPercent}%` }}/>
              </div>
              <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.4)', marginTop: 4 }}>
                {Math.round(proficiencyPercent)}% complete
              </div>
            </div>
          </div>
          <button
            onClick={() => router.push(recommendedModule ? `/hatch/learn/modules/${recommendedModule.id}` : '/hatch/learn')}
            style={{
              background: 'rgba(255,255,255,0.18)',
              border: '0.5px solid rgba(255,255,255,0.3)',
              color: '#fff', borderRadius: 10,
              padding: '10px 18px', fontSize: 13, fontWeight: 500,
              cursor: 'pointer', whiteSpace: 'nowrap', flexShrink: 0,
            }}
          >
            ▶ Resume
          </button>
        </div>

        {/* Module list */}
        <div style={{ padding: '20px 24px 28px', flex: 1 }}>
          <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.07em', color: TEXT_MUTED, marginBottom: 14 }}>
            Exploration modules
          </div>

          {allModules.slice(0, 10).map((mod: ModuleSummary, i: number) => {
            const isDone = mod.progress_status === 'completed';
            const isActive = mod.id === nextModuleId;
            const isLocked = !isDone && !isActive;
            return (
              <ModuleRow
                key={mod.id}
                mod={mod}
                personaIdx={Math.min(i, PERSONAS.length - 1)}
                isActive={isActive}
                isDone={isDone}
                isLocked={isLocked}
                onClick={() => setSelectedModuleIdx(i)}
              />
            );
          })}

          {allModules.length === 0 && (
            <div style={{ color: TEXT_MUTED, fontSize: 13, padding: '20px 0' }}>
              No modules available yet.
            </div>
          )}
        </div>
      </div>
      </div>

      {/* Module modal */}
      {selectedModuleIdx !== null && allModules[selectedModuleIdx] && (
        <ModuleModal
          mod={allModules[selectedModuleIdx]}
          personaIdx={Math.min(selectedModuleIdx, PERSONAS.length - 1)}
          onClose={() => setSelectedModuleIdx(null)}
          onEnter={() => {
            handleModuleEnter(allModules[selectedModuleIdx].id);
            setSelectedModuleIdx(null);
          }}
        />
      )}
    </div>
  );
}