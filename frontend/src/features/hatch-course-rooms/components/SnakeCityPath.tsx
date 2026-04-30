'use client';

import React, { useMemo, useState } from 'react';
import { type ModuleSummary } from '@/features/hatch-learning/api';
import { X } from 'lucide-react'; // Ensure lucide-react is installed

/* ─── Campus Layout constants (Isometric Path) ──────────── */
const CW = 1400;
const CANVAS_H = 1100; 
const ROW_TOP_Y = 320;
const ROW_BOTTOM_Y = 820;
const ROAD_W = 64; 

const TOP_X = [160, 390, 620, 850, 1080];
const BOT_X = [1080, 850, 620, 390, 160];
const U_TURN_X = 1310;

/* ─── Persona meta & Descriptions ───────────────────────────────────────── */
type PersonaSlug =
  | 'scout' | 'diplomat' | 'marksman' | 'detective' | 'judge'
  | 'guardian' | 'strategist' | 'negotiator' | 'closer' | 'champion';

interface PersonaMeta {
  slug: PersonaSlug;
  name: string;
  role: string;
  burstLight: string;
  burstDark: string;
  ringColor: string;
  desc: string;
}

const PERSONAS: PersonaMeta[] = [
  { slug: 'scout',      name: 'Scout',      role: 'Prospecting Expert',    burstLight: '#5DCAA5', burstDark: '#0F6E56', ringColor: '#0F6E56', desc: "Master the art of prospecting. Learn how to identify high-value targets, navigate company structures, and find the right entry points." },
  { slug: 'diplomat',   name: 'Diplomat',   role: 'Relationship Manager',  burstLight: '#ED93B1', burstDark: '#993556', ringColor: '#7d2942', desc: "Build undeniable rapport. Discover how to establish trust instantly and map out the internal dynamics of your buyer's organization." },
  { slug: 'marksman',   name: 'Marksman',   role: 'Targeting Specialist',  burstLight: '#85B7EB', burstDark: '#0C447C', ringColor: '#0C447C', desc: "Sharpen your Ideal Customer Profile. Learn to qualify leads with precision and focus your energy only on deals that will close." },
  { slug: 'detective',  name: 'Detective',  role: 'Discovery Lead',        burstLight: '#FAC775', burstDark: '#854F0B', ringColor: '#5a3d00', desc: "Uncover the real pain points. Master active listening and the specific questioning frameworks needed to execute a flawless discovery call." },
  { slug: 'judge',      name: 'Judge',      role: 'Qualification Pro',     burstLight: '#B4B2A9', burstDark: '#444441', ringColor: '#444441', desc: "Evaluate the deal's viability. Learn the strict criteria for moving a prospect forward or knowing exactly when to walk away." },
  { slug: 'guardian',   name: 'Guardian',   role: 'Objection Handler',     burstLight: '#5DCAA5', burstDark: '#085041', ringColor: '#085041', desc: "Defend the value of your solution. Equip yourself with the exact talk-tracks needed to disarm the most common and difficult sales objections." },
  { slug: 'strategist', name: 'Strategist', role: 'Deal Architect',        burstLight: '#AFA9EC', burstDark: '#26215C', ringColor: '#26215C', desc: "Map the path to signature. Learn how to navigate complex procurement processes and build consensus among multiple stakeholders." },
  { slug: 'negotiator', name: 'Negotiator', role: 'Terms Director',        burstLight: '#FAC775', burstDark: '#412402', ringColor: '#412402', desc: "Protect your margins. Master the psychology of B2B negotiation, giving concessions strategically while securing favorable terms." },
  { slug: 'closer',     name: 'Closer',     role: 'Contract Executive',    burstLight: '#F09595', burstDark: '#501313', ringColor: '#501313', desc: "Bring the deal across the finish line. Learn the closing sequences that turn verbal agreements into signed contracts." },
  { slug: 'champion',   name: 'Champion',   role: 'Success Advisor',       burstLight: '#FFE066', burstDark: '#854F0B', ringColor: '#5a3d00', desc: "Solidify the post-sale relationship. Ensure a flawless handoff to customer success and position the account for future expansion." },
];

/* ─── Original Cartoon Persona Artwork ───────── */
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
        <path d="M 50 64 Q 49 70 48 73 Q 50 75 52 73 Q 51 70 50 64" fill="#D4A06E" opacity="0.5"/>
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
        <path d="M 50 65 Q 49 71 48 74 Q 50 76 52 74 Q 51 71 50 65" fill="#B88959" opacity="0.5"/>
        <path d="M 44 80 Q 50 83 56 80" stroke="#1a1a1a" strokeWidth="1.8" fill="none" strokeLinecap="round"/>
      </symbol>

      <symbol id="cartoon-marksman" viewBox="0 0 100 100">
        <rect x="42" y="78" width="16" height="14" fill="#D4A06E"/>
        <ellipse cx="50" cy="60" rx="22" ry="26" fill="#E8B89A"/>
        <ellipse cx="28" cy="60" rx="3" ry="5" fill="#D4A06E"/>
        <ellipse cx="72" cy="60" rx="3" ry="5" fill="#D4A06E"/>
        <path d="M 24 54 L 76 54 L 73 44 Q 73 28 50 26 Q 27 28 27 44 Z" fill="#2C3E50"/>
        <ellipse cx="50" cy="80" rx="14" ry="5" fill="#3d2817" opacity="0.3"/>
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
        <path d="M 38 56 Q 42 53 46 56" stroke="#1a1a1a" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
        <path d="M 54 56 Q 58 53 62 56" stroke="#1a1a1a" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
        <ellipse cx="42" cy="62" rx="2.4" ry="2.5" fill="#1a1a1a"/>
        <ellipse cx="58" cy="62" rx="2.4" ry="2.5" fill="#1a1a1a"/>
        <path d="M 40 78 Q 45 81 50 80 Q 55 81 60 78" stroke="#1a1a1a" strokeWidth="3.5" fill="none" strokeLinecap="round"/>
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
        <circle cx="30" cy="44" r="1.5" fill="#3d3d3d"/>
        <circle cx="70" cy="44" r="1.5" fill="#3d3d3d"/>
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
        <path d="M 38 56 Q 42 53 46 56" stroke="#3d2817" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
        <path d="M 54 56 Q 58 53 62 56" stroke="#3d2817" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
        <ellipse cx="42" cy="62" rx="2.4" ry="3" fill="#1a1a1a"/>
        <ellipse cx="58" cy="62" rx="2.4" ry="3" fill="#1a1a1a"/>
        <circle cx="43" cy="61" r="0.9" fill="white"/>
        <circle cx="59" cy="61" r="0.9" fill="white"/>
        <path d="M 44 78 Q 50 81 56 78" stroke="#3d2817" strokeWidth="2" fill="none" strokeLinecap="round"/>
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
        <path d="M 38 52 Q 42 49 46 52" stroke="#1a1a1a" strokeWidth="2" fill="none" strokeLinecap="round"/>
        <path d="M 54 52 Q 58 49 62 52" stroke="#1a1a1a" strokeWidth="2" fill="none" strokeLinecap="round"/>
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
        <ellipse cx="38" cy="60" rx="3" ry="1.5" fill="white" opacity="0.4"/>
        <ellipse cx="56" cy="60" rx="3" ry="1.5" fill="white" opacity="0.4"/>
        <path d="M 40 84 Q 48 88 56 86 L 60 84" stroke="#1a1a1a" strokeWidth="2.2" fill="none" strokeLinecap="round"/>
      </symbol>

      <symbol id="cartoon-champion" viewBox="0 0 100 100">
        <rect x="42" y="78" width="16" height="14" fill="#D4A06E"/>
        <ellipse cx="50" cy="60" rx="22" ry="26" fill="#E8B89A"/>
        <ellipse cx="28" cy="60" rx="3" ry="5" fill="#D4A06E"/>
        <ellipse cx="72" cy="60" rx="3" ry="5" fill="#D4A06E"/>
        <path d="M 26 46 Q 26 24 50 22 Q 74 24 74 46 L 74 52 Q 64 42 50 42 Q 36 42 26 52 Z" fill="#3d2817"/>
        <path d="M 28 24 L 28 10 L 38 18 L 44 2 L 50 16 L 56 2 L 62 18 L 72 10 L 72 24 Z" fill="#FFE066" stroke="#854f0b" strokeWidth="2"/>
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

/* ─── Paved campus path (Paved walkway) ───────────────────────────────── */
const CAMPUS_WALKWAY_PATH = `
  M ${TOP_X[0]} ${ROW_TOP_Y}
  L ${TOP_X[4]} ${ROW_TOP_Y}
  Q ${U_TURN_X} ${ROW_TOP_Y}, ${U_TURN_X} ${(ROW_TOP_Y + ROW_BOTTOM_Y) / 2}
  Q ${U_TURN_X} ${ROW_BOTTOM_Y}, ${BOT_X[0]} ${ROW_BOTTOM_Y}
  L ${BOT_X[4]} ${ROW_BOTTOM_Y}
`;

interface StationPos { cx: number; cy: number; row: 'top' | 'bottom'; }
function stationPos(i: number): StationPos {
  if (i < 5) return { cx: TOP_X[i], cy: ROW_TOP_Y, row: 'top' };
  return { cx: BOT_X[i - 5], cy: ROW_BOTTOM_Y, row: 'bottom' };
}

/* ─── Props ──────────────────────────────────────────────────────────────── */
interface SnakeCityPathProps {
  modules: ModuleSummary[];
  nextModuleId?: string;
  onEnter?: (moduleId: string) => void;
}

/* ─── Main component ─────────────────────────────────────────────────────── */
export function SnakeCityPath({ modules, nextModuleId, onEnter }: SnakeCityPathProps) {
  const [view, setView] = useState<'journey' | 'overview'>('journey');
  const [selectedModuleIdx, setSelectedModuleIdx] = useState<number | null>(null);

  const items = useMemo(() => modules.slice(0, 10), [modules]);
  const completedCount = items.filter((m) => m.progress_status === 'completed').length;
  const overallPct = items.length ? Math.round((completedCount / items.length) * 100) : 0;

  const completedSegment = useMemo(() => {
    if (completedCount === 0) return '';
    if (completedCount >= 5) {
      const remaining = completedCount - 5;
      if (remaining === 0) return `M ${TOP_X[0]} ${ROW_TOP_Y} L ${TOP_X[4]} ${ROW_TOP_Y}`;
      const endX = BOT_X[Math.min(remaining - 1, 4)];
      return `M ${TOP_X[0]} ${ROW_TOP_Y} L ${TOP_X[4]} ${ROW_TOP_Y}
              Q ${U_TURN_X} ${ROW_TOP_Y}, ${U_TURN_X} ${(ROW_TOP_Y + ROW_BOTTOM_Y) / 2}
              Q ${U_TURN_X} ${ROW_BOTTOM_Y}, ${BOT_X[0]} ${ROW_BOTTOM_Y}
              L ${endX} ${ROW_BOTTOM_Y}`;
    }
    return `M ${TOP_X[0]} ${ROW_TOP_Y} L ${TOP_X[completedCount]} ${ROW_TOP_Y}`;
  }, [completedCount]);

  const handleEnterBuilding = (modId: string) => {
    if (onEnter) onEnter(modId);
    else window.location.href = `/hatch/learn/modules/${modId}`;
  };

  return (
    <div style={{ fontFamily: "'DM Sans', sans-serif", width: '100%', height: '100%', position: 'relative' }}>
      <style>{`
        @keyframes path-energy { from { stroke-dashoffset: 44; } to { stroke-dashoffset: 0; } }
        .campus-node-group[data-clickable="true"] { cursor: pointer; }
        .campus-bldg-lift { transition: transform .3s cubic-bezier(.175,.885,.32,1.275), filter .3s; }
        .campus-node-group[data-clickable="true"]:hover .campus-bldg-lift { 
          transform: translateY(-8px); filter: brightness(1.2);
        }
        .active-path-energy { animation: path-energy 0.8s linear infinite; }

        /* Modal Animations */
        @keyframes modal-fade-in { from { opacity: 0; transform: scale(0.95) translateY(10px); } to { opacity: 1; transform: scale(1) translateY(0); } }
        .meeting-modal-content { animation: modal-fade-in 0.2s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
      `}</style>

      {/* ── Top Header ── */}
      <div style={{
        position: 'absolute', top: 24, left: 24, right: 24, zIndex: 10,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', pointerEvents: 'none'
      }}>
        <div style={{
            background: 'hsl(var(--background)/0.5)', backdropFilter: 'blur(16px)',
            border: '1px solid rgba(255,255,255,0.08)', padding: '8px 20px', borderRadius: '100px', pointerEvents: 'auto'
        }}>
            <p style={{ fontSize: 13, fontWeight: 700, color: 'hsl(var(--foreground))', letterSpacing: '.06em', textTransform: 'uppercase' }}>
              Campus Map
            </p>
        </div>
        <div style={{
          display: 'flex', background: 'hsl(var(--background)/0.5)', backdropFilter: 'blur(16px)',
          border: '1px solid rgba(255,255,255,0.08)', borderRadius: '100px', padding: '4px', pointerEvents: 'auto'
        }}>
          {(['journey', 'overview'] as const).map((v) => (
            <button key={v} onClick={() => setView(v)}
              style={{
                padding: '6px 18px', fontSize: 12, fontWeight: 600, border: 'none', cursor: 'pointer', borderRadius: '100px',
                background: view === v ? 'hsl(var(--primary)/0.2)' : 'transparent',
                color: view === v ? 'hsl(var(--primary))' : 'hsl(var(--muted-foreground))',
                transition: 'all .2s ease', letterSpacing: '.02em',
              }}>
              {v === 'journey' ? 'Journey' : 'Overview'}
            </button>
          ))}
        </div>
      </div>

      {view === 'journey' && (
        <JourneyView
          items={items} nextModuleId={nextModuleId}
          completedCount={completedCount} overallPct={overallPct}
          completedSegment={completedSegment} 
          onBuildingClick={(i: number) => setSelectedModuleIdx(i)}
        />
      )}

      {view === 'overview' && (
        <OverviewView
          items={items} nextModuleId={nextModuleId}
          completedSegment={completedSegment} overallPct={overallPct}
          completedCount={completedCount} 
          onBuildingClick={(i: number) => setSelectedModuleIdx(i)}
        />
      )}

      {/* ── MEETING MODAL (Popup with Cartoon Persona) ── */}
      {selectedModuleIdx !== null && (
        <div 
          onClick={() => setSelectedModuleIdx(null)}
          style={{
            position: 'absolute', inset: 0, zIndex: 50,
            background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: 24
          }}
        >
          <div 
            onClick={(e) => e.stopPropagation()} 
            className="meeting-modal-content"
            style={{
              width: '100%', maxWidth: 420,
              background: '#0F131A', // Deep dark blue/gray
              borderRadius: 24, border: '1px solid rgba(255,255,255,0.1)',
              boxShadow: '0 24px 50px rgba(0,0,0,0.5)',
              overflow: 'hidden', position: 'relative'
            }}
          >
            <button 
              onClick={() => setSelectedModuleIdx(null)}
              style={{
                position: 'absolute', top: 16, right: 16, zIndex: 2,
                background: 'rgba(255,255,255,0.1)', border: 'none', borderRadius: '50%',
                width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: 'white', cursor: 'pointer'
              }}
            >
              <X size={16} />
            </button>

            {/* Top Banner (Persona Color) */}
            <div style={{
              height: 100, width: '100%',
              background: `linear-gradient(to bottom, ${PERSONAS[selectedModuleIdx].burstDark}, transparent)`,
              opacity: 0.5, position: 'absolute', top: 0, left: 0
            }} />

            <div style={{ padding: '32px 32px 24px', position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
              
              {/* Cartoon Avatar Circle */}
              <div style={{
                width: 100, height: 100, borderRadius: '50%',
                background: PERSONAS[selectedModuleIdx].ringColor,
                border: `3px solid ${PERSONAS[selectedModuleIdx].burstLight}`,
                boxShadow: `0 8px 24px ${PERSONAS[selectedModuleIdx].burstDark}80`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                marginBottom: 20, overflow: 'hidden'
              }}>
                <svg width="86" height="86" viewBox="0 0 100 100">
                  <use href={`#cartoon-${PERSONAS[selectedModuleIdx].slug}`} />
                </svg>
              </div>

              {/* Text Info */}
              <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.1em', color: PERSONAS[selectedModuleIdx].burstLight, textTransform: 'uppercase', marginBottom: 6 }}>
                Meeting with {PERSONAS[selectedModuleIdx].name}
              </span>
              <h2 style={{ fontSize: 24, fontWeight: 700, color: 'white', margin: '0 0 4px', lineHeight: 1.2 }}>
                {items[selectedModuleIdx].title}
              </h2>
              <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.5)', fontWeight: 500, marginBottom: 20 }}>
                Level {selectedModuleIdx + 1} • {(selectedModuleIdx + 1) * 25} Points
              </span>

              <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.8)', lineHeight: 1.6, marginBottom: 32 }}>
                {PERSONAS[selectedModuleIdx].desc}
              </p>

              <button 
                onClick={() => handleEnterBuilding(items[selectedModuleIdx].id)}
                style={{
                  width: '100%', padding: '14px 24px', borderRadius: 12,
                  background: 'hsl(var(--primary))', color: 'white',
                  border: 'none', fontSize: 15, fontWeight: 600,
                  cursor: 'pointer', boxShadow: '0 4px 14px rgba(79,142,247,0.3)',
                  transition: 'all 0.2s'
                }}
              >
                Enter Building →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── JOURNEY VIEW (Realistic 3D Isometric SVG) ──────────────────────────── */
function JourneyView({ items, nextModuleId, completedCount, overallPct, completedSegment, onBuildingClick }: any) {
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', minHeight: '800px', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <svg viewBox={`0 0 ${CW} ${CANVAS_H}`} width="100%" height="100%" preserveAspectRatio="xMidYMid meet" style={{ display: 'block' }}>
        <CartoonPersonaSymbols />
        <defs>
          <linearGradient id="officeGlassLeft" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.15)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0.02)" />
          </linearGradient>
          <linearGradient id="officeGlassRight" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.08)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0.01)" />
          </linearGradient>
          <filter id="energyGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="6" result="coloredBlur"/>
            <feMerge>
              <feMergeNode in="coloredBlur"/>
              <feMergeNode in="SourceGraphic"/>
            </feMerge>
          </filter>
          <pattern id="campusPaving" x="0" y="0" width="120" height="120" patternUnits="userSpaceOnUse">
            <path d="M 120 0 L 0 0 0 120" fill="none" stroke="rgba(148, 163, 184, 0.03)" strokeWidth="1"/>
            <circle cx="120" cy="120" r="1.5" fill="rgba(148, 163, 184, 0.06)"/>
          </pattern>
        </defs>

        <rect width={CW} height={CANVAS_H} fill="transparent"/>
        <rect width={CW} height={CANVAS_H} fill="url(#campusPaving)"/>

        {/* ── BASE CAMPUS WALKWAY ── */}
        <path d={CAMPUS_WALKWAY_PATH} stroke="rgba(0,0,0,0.5)" strokeWidth={ROAD_W + 12} strokeLinecap="round" strokeLinejoin="round" fill="none" style={{ filter: 'blur(10px)' }}/>
        <path d={CAMPUS_WALKWAY_PATH} stroke="rgba(255,255,255,0.04)" strokeWidth={ROAD_W} strokeLinecap="round" strokeLinejoin="round" fill="none"/>
        <path d={CAMPUS_WALKWAY_PATH} stroke="rgba(255,255,255,0.1)" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" fill="none"/>

        {/* ── HIGHLIGHTED WALKWAY ── */}
        {completedSegment && (
          <g>
            <path d={completedSegment} stroke="hsl(var(--primary))" strokeWidth={ROAD_W} strokeLinecap="round" strokeLinejoin="round" fill="none" opacity="0.1" style={{ filter: 'blur(12px)' }}/>
            <path d={completedSegment} stroke="hsl(var(--primary))" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none" filter="url(#energyGlow)"/>
            <path className="active-path-energy" d={completedSegment} stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" strokeDasharray="4 40" opacity="0.9"/>
          </g>
        )}

        {/* ── 3D ISOMETRIC BUILDINGS ── */}
        {items.map((mod: any, i: number) => {
          const persona = PERSONAS[i];
          const isDone = mod.progress_status === 'completed';
          const isActive = mod.id === nextModuleId;
          const isLocked = !isDone && !isActive;
          const pos = stationPos(i);
          return (
            <IsoBuildingNode
              key={mod.id} i={i} pos={pos} persona={persona}
              isDone={isDone} isActive={isActive} isLocked={isLocked}
              moduleTitle={mod.title} isTerminus={i === 9}
              onClick={() => { if (!isLocked) onBuildingClick(i); }}
            />
          );
        })}
      </svg>

      {/* Floating HUD Progress Strip */}
      <div style={{
        position: 'absolute', bottom: 32, left: '50%', transform: 'translateX(-50%)',
        display: 'flex', alignItems: 'center', gap: 20, padding: '14px 28px',
        background: 'hsl(var(--background)/0.6)', backdropFilter: 'blur(20px)',
        borderRadius: '100px', border: '1px solid rgba(255,255,255,0.08)',
        width: '100%', maxWidth: '640px', boxShadow: '0 12px 40px rgba(0,0,0,0.3)'
      }}>
        <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.18em', color: 'hsl(var(--muted-foreground))', textTransform: 'uppercase' }}>Campus Progress</span>
        <div style={{ flex: 1, height: 4, background: 'rgba(255,255,255,0.08)', borderRadius: 2, overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${overallPct}%`, background: 'hsl(var(--primary))', borderRadius: 2, transition: 'width 1s' }}/>
        </div>
        <span style={{ fontSize: 13, fontWeight: 700, color: 'hsl(var(--foreground))', fontFamily: "'DM Mono', monospace" }}>
          {completedCount} <span style={{color: 'hsl(var(--muted-foreground))'}}>/ {items.length}</span>
        </span>
      </div>
    </div>
  );
}

/* ─── TRUE 3D ISOMETRIC BUILDING NODE ───────────────────────── */
function IsoBuildingNode({ i, pos, persona, isDone, isActive, isLocked, moduleTitle, onClick, isTerminus }: any) {
  const opacity = isLocked ? 0.4 : 1;
  const clickable = !isLocked;
  const themeColor = isLocked ? '#444' : persona.burstLight;

  // Isometric Geometry (Width: 80, Tilt Depth: 40, Height: 120)
  const W = 40; // half-width
  const D = 20; // half-depth tilt
  const H = 100; // building height

  // SVG Paths for the 3 visible faces of an isometric box
  const pathTop = `M 0 ${-H - D} L ${W} ${-H} L 0 ${-H + D} L ${-W} ${-H} Z`;
  const pathLeft = `M ${-W} ${-H} L 0 ${-H + D} L 0 ${D} L ${-W} 0 Z`;
  const pathRight = `M 0 ${-H + D} L ${W} ${-H} L ${W} 0 L 0 ${D} Z`;

  return (
    <g
      className="campus-node-group"
      data-clickable={clickable ? 'true' : 'false'}
      transform={`translate(${pos.cx}, ${pos.cy})`}
      onClick={onClick}
      style={{ opacity, color: themeColor }}
    >
      {/* Invisible Hitbox */}
      <rect x="-60" y="-160" width="120" height="200" fill="transparent" />

      <g className="campus-bldg-lift">
        
        {/* Base shadow */}
        <ellipse cx="0" cy="10" rx="40" ry="15" fill="rgba(0,0,0,0.8)" style={{ filter: 'blur(6px)' }} />
        {(isActive || isDone) && (
          <ellipse cx="0" cy="10" rx="60" ry="25" fill="currentColor" opacity="0.2" style={{ filter: 'blur(16px)', mixBlendMode: 'screen' }} />
        )}

        {/* ── 3D ISOMETRIC BUILDING ── */}
        <g>
          {/* Top Roof */}
          <path d={pathTop} fill="#0A0F15" stroke="rgba(255,255,255,0.2)" strokeWidth="1" strokeLinejoin="round"/>
          {isActive && <path d={pathTop} fill="currentColor" opacity="0.1" />}
          
          {/* Left Glass Facade */}
          <path d={pathLeft} fill="url(#officeGlassLeft)" stroke="rgba(255,255,255,0.1)" strokeWidth="1" strokeLinejoin="round"/>
          
          {/* Right Glass Facade */}
          <path d={pathRight} fill="url(#officeGlassRight)" stroke="rgba(255,255,255,0.05)" strokeWidth="1" strokeLinejoin="round"/>

          {/* Isometric Window Stripes (Left) */}
          <path d={`M ${-W+5} ${-H+25} L -5 ${-H+D+25} M ${-W+5} ${-H+45} L -5 ${-H+D+45} M ${-W+5} ${-H+65} L -5 ${-H+D+65} M ${-W+5} ${-H+85} L -5 ${-H+D+85}`} stroke="rgba(255,255,255,0.15)" strokeWidth="2" strokeLinecap="round" />
          
          {/* Isometric Window Stripes (Right) */}
          <path d={`M 5 ${-H+D+25} L ${W-5} ${-H+25} M 5 ${-H+D+45} L ${W-5} ${-H+45} M 5 ${-H+D+65} L ${W-5} ${-H+65} M 5 ${-H+D+85} L ${W-5} ${-H+85}`} stroke="rgba(255,255,255,0.05)" strokeWidth="2" strokeLinecap="round" />

          {/* Active Building Interior Glow Lines */}
          {isActive && (
            <g opacity="0.8">
              <path d={`M ${-W+5} ${-H+45} L -5 ${-H+D+45}`} stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" filter="url(#energyGlow)" />
              <path d={`M 5 ${-H+D+65} L ${W-5} ${-H+65}`} stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" filter="url(#energyGlow)" />
            </g>
          )}

          {/* Helipad/Roof Ring */}
          <ellipse cx="0" cy={-H} rx="14" ry="7" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="1"/>
          {isDone && <circle cx="0" cy={-H} r="4" fill="hsl(var(--primary))" />}
          {isActive && <circle cx="0" cy={-H} r="6" fill="currentColor" filter="url(#energyGlow)" />}
        </g>

        {/* ── STATUS TAGS ── */}
        {isActive && (
          <g transform={`translate(0, ${-H - 30})`}>
            <path d="M 0 4 L -6 -6 L 6 -6 Z" fill="hsl(var(--primary))"/>
            <rect x="-40" y="-24" width="80" height="20" rx="10" fill="hsl(var(--primary))"/>
            <text y="-10" textAnchor="middle" fill="white" fontSize="9" fontWeight="800" letterSpacing="0.1em">NEXT</text>
          </g>
        )}

        {/* ── MODULE TYPOGRAPHY ── */}
        <g transform="translate(0, 35)">
          <text y={0} textAnchor="middle" fill={isLocked ? 'hsl(var(--muted-foreground))' : 'hsl(var(--primary))'} fontSize="10" fontWeight="800" letterSpacing="0.1em" opacity={isLocked ? 0.6 : 1}>
            MODULE {i + 1}
          </text>
          <text y={16} textAnchor="middle" fill={isLocked ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.95)'} fontSize="13" fontWeight="600">
            {moduleTitle.length > 18 ? moduleTitle.substring(0, 18) + '...' : moduleTitle}
          </text>
          <text y={32} textAnchor="middle" fill="rgba(255,255,255,0.3)" fontSize="10" fontWeight="600" letterSpacing="0.05em">
            {(i + 1) * 25} PTS
          </text>
        </g>
      </g>
    </g>
  );
}

/* ─── OVERVIEW VIEW (compact map) ───────────────────────────────────────────── */
function OverviewView({ items, nextModuleId, completedSegment, overallPct, completedCount, onBuildingClick }: any) {
  return (
    <div style={{ width: '100%', height: '100%', minHeight: '800px', overflow: 'hidden', position: 'relative' }}>
      <svg viewBox={`0 0 ${CW} ${CANVAS_H}`} width="100%" height="100%" preserveAspectRatio="xMidYMid meet" style={{ display: 'block' }}>
        <path d={CAMPUS_WALKWAY_PATH} stroke="rgba(255,255,255,0.04)" strokeWidth={ROAD_W} strokeLinecap="round" strokeLinejoin="round" fill="none"/>
        <path d={CAMPUS_WALKWAY_PATH} stroke="rgba(255,255,255,0.1)" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" fill="none" strokeDasharray="8 12"/>
        
        {completedSegment && (
          <g>
            <path d={completedSegment} stroke="hsl(var(--primary))" strokeWidth={ROAD_W} strokeLinecap="round" strokeLinejoin="round" fill="none" opacity="0.2"/>
             <path d={completedSegment} stroke="hsl(var(--primary))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
          </g>
        )}

        {items.map((mod: any, i: number) => {
          const isDone = mod.progress_status === 'completed';
          const isActive = mod.id === nextModuleId;
          const isLocked = !isDone && !isActive;
          const pos = stationPos(i);
          
          const W = 25; const D = 12; const H = 50;
          const pathTop = `M 0 ${-H - D} L ${W} ${-H} L 0 ${-H + D} L ${-W} ${-H} Z`;
          const pathLeft = `M ${-W} ${-H} L 0 ${-H + D} L 0 ${D} L ${-W} 0 Z`;
          const pathRight = `M 0 ${-H + D} L ${W} ${-H} L ${W} 0 L 0 ${D} Z`;

          return (
            <g key={mod.id} className="campus-node-group" transform={`translate(${pos.cx}, ${pos.cy})`} style={{ cursor: isLocked ? 'default' : 'pointer', opacity: isLocked ? 0.5 : 1 }}
              onClick={() => { if (!isLocked) onBuildingClick(i); }}>
              
              <rect x="-40" y="-80" width="80" height="120" fill="transparent" />

              <g className="campus-bldg-lift">
                <path d={pathTop} fill="#0A0F15" stroke="rgba(255,255,255,0.2)" strokeWidth="1" strokeLinejoin="round"/>
                <path d={pathLeft} fill="rgba(255,255,255,0.1)" stroke="rgba(255,255,255,0.1)" strokeWidth="1" strokeLinejoin="round"/>
                <path d={pathRight} fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.05)" strokeWidth="1" strokeLinejoin="round"/>
                
                {isDone && <circle cx="0" cy={-H} r="4" fill="hsl(var(--primary))" />}
                {isActive && <circle cx="0" cy={-H} r="6" fill="none" stroke="hsl(var(--primary))" strokeWidth="2" />}
                
                <text y={20} textAnchor="middle" fill={isLocked ? 'hsl(var(--muted-foreground))' : 'hsl(var(--primary))'} fontSize="10" fontWeight="800">
                  MOD {i + 1}
                </text>
              </g>
            </g>
          );
        })}
      </svg>
    </div>
  );
}