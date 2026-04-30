'use client';

import React, { useMemo, useState } from 'react';
import { type ModuleSummary } from '@/features/hatch-learning/api';
import { X } from 'lucide-react';

/* ─── Campus Layout constants ──────────── */
const CW = 1400;
const CANVAS_H = 1100;
const ROW_TOP_Y = 320;
const ROW_BOTTOM_Y = 820;
const ROAD_W = 64;

const TOP_X = [160, 390, 620, 850, 1080];
const BOT_X = [1080, 850, 620, 390, 160];
const U_TURN_X = 1310;

/* ─── Persona meta ───────────────────────────────────────── */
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
  accentColor: string; // facade tint for each building
}

const PERSONAS: PersonaMeta[] = [
  { slug: 'scout',      name: 'Scout',      role: 'Prospecting Expert',   burstLight: '#5DCAA5', burstDark: '#0F6E56', ringColor: '#0F6E56', accentColor: '#1a4a3a', desc: "Master the art of prospecting. Learn how to identify high-value targets, navigate company structures, and find the right entry points." },
  { slug: 'diplomat',   name: 'Diplomat',   role: 'Relationship Manager', burstLight: '#ED93B1', burstDark: '#993556', ringColor: '#7d2942', accentColor: '#4a1a2e', desc: "Build undeniable rapport. Discover how to establish trust instantly and map out the internal dynamics of your buyer's organization." },
  { slug: 'marksman',   name: 'Marksman',   role: 'Targeting Specialist', burstLight: '#85B7EB', burstDark: '#0C447C', ringColor: '#0C447C', accentColor: '#0a2a4a', desc: "Sharpen your Ideal Customer Profile. Learn to qualify leads with precision and focus your energy only on deals that will close." },
  { slug: 'detective',  name: 'Detective',  role: 'Discovery Lead',       burstLight: '#FAC775', burstDark: '#854F0B', ringColor: '#5a3d00', accentColor: '#3a2800', desc: "Uncover the real pain points. Master active listening and the specific questioning frameworks needed to execute a flawless discovery call." },
  { slug: 'judge',      name: 'Judge',      role: 'Qualification Pro',    burstLight: '#B4B2A9', burstDark: '#444441', ringColor: '#444441', accentColor: '#2a2a28', desc: "Evaluate the deal's viability. Learn the strict criteria for moving a prospect forward or knowing exactly when to walk away." },
  { slug: 'guardian',   name: 'Guardian',   role: 'Objection Handler',    burstLight: '#5DCAA5', burstDark: '#085041', ringColor: '#085041', accentColor: '#062e28', desc: "Defend the value of your solution. Equip yourself with the exact talk-tracks needed to disarm the most common and difficult sales objections." },
  { slug: 'strategist', name: 'Strategist', role: 'Deal Architect',       burstLight: '#AFA9EC', burstDark: '#26215C', ringColor: '#26215C', accentColor: '#16123a', desc: "Map the path to signature. Learn how to navigate complex procurement processes and build consensus among multiple stakeholders." },
  { slug: 'negotiator', name: 'Negotiator', role: 'Terms Director',       burstLight: '#FAC775', burstDark: '#412402', ringColor: '#412402', accentColor: '#2a1800', desc: "Protect your margins. Master the psychology of B2B negotiation, giving concessions strategically while securing favorable terms." },
  { slug: 'closer',     name: 'Closer',     role: 'Contract Executive',   burstLight: '#F09595', burstDark: '#501313', ringColor: '#501313', accentColor: '#300a0a', desc: "Bring the deal across the finish line. Learn the closing sequences that turn verbal agreements into signed contracts." },
  { slug: 'champion',   name: 'Champion',   role: 'Success Advisor',      burstLight: '#FFE066', burstDark: '#854F0B', ringColor: '#5a3d00', accentColor: '#3a2c00', desc: "Solidify the post-sale relationship. Ensure a flawless handoff to customer success and position the account for future expansion." },
];

/* ─── Cartoon Persona Symbols ───────── */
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
        <path d="M 24 54 L 76 54 L 73 44 Q 73 28 50 26 Q 27 28 27 44 Z" fill="#2C3E50"/>
        <path d="M 36 56 Q 42 52 47 56" stroke="#3d2817" strokeWidth="3" fill="none" strokeLinecap="round"/>
        <path d="M 53 56 Q 58 52 64 56" stroke="#3d2817" strokeWidth="3" fill="none" strokeLinecap="round"/>
        <ellipse cx="42" cy="62" rx="2.4" ry="3" fill="#1a1a1a"/>
        <circle cx="43" cy="61" r="0.9" fill="white"/>
        <rect x="52" y="58" width="16" height="8" rx="2" fill="#1a1a1a"/>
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

/* ─── Campus walkway path ───────────────────────────────────────────────── */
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

  const selectedPersona = selectedModuleIdx !== null ? PERSONAS[selectedModuleIdx] : null;

  return (
    <div style={{ fontFamily: "'DM Sans', sans-serif", width: '100%', height: '100%', position: 'relative' }}>
      <style>{`
        @keyframes path-energy { from { stroke-dashoffset: 60; } to { stroke-dashoffset: 0; } }
        @keyframes beacon-pulse { 0%,100% { r: 8; opacity: 0.7; } 50% { r: 14; opacity: 0.2; } }
        @keyframes float-badge { 0%,100% { transform: translateY(0px); } 50% { transform: translateY(-5px); } }
        @keyframes modal-in { from { opacity: 0; transform: scale(0.93) translateY(14px); } to { opacity: 1; transform: scale(1) translateY(0); } }
        @keyframes shimmer-win { 0%,100% { opacity: 0.12; } 50% { opacity: 0.28; } }

        .campus-node-group[data-clickable="true"] { cursor: pointer; }
        .campus-bldg-lift {
          transition: transform 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275), filter 0.3s ease;
        }
        .campus-node-group[data-clickable="true"]:hover .campus-bldg-lift {
          transform: translateY(-12px);
          filter: brightness(1.25);
        }
        .active-path-energy { animation: path-energy 0.7s linear infinite; }
        .meeting-modal-content { animation: modal-in 0.22s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
        .active-badge { animation: float-badge 2s ease-in-out infinite; }
        .shimmer-win { animation: shimmer-win 2s ease-in-out infinite; }

        .enter-btn {
          width: 100%;
          padding: 14px 24px;
          border-radius: 12px;
          background: var(--sn-dash-brand);
          color: white;
          border: none;
          font-size: 15px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s ease;
          font-family: 'DM Sans', sans-serif;
          letter-spacing: 0.01em;
        }
        .enter-btn:hover { opacity: 0.88; transform: translateY(-1px); }
        .enter-btn:active { transform: translateY(0); }

        .view-btn {
          padding: 6px 20px;
          font-size: 12px;
          font-weight: 600;
          border: none;
          cursor: pointer;
          border-radius: 100px;
          transition: all 0.2s ease;
          letter-spacing: 0.03em;
          font-family: 'DM Sans', sans-serif;
        }
      `}</style>

      {/* ── Top Header ── */}
      <div style={{
        position: 'absolute', top: 22, left: 22, right: 22, zIndex: 10,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', pointerEvents: 'none'
      }}>
        <div style={{
          background: 'rgba(10,14,20,0.7)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          border: '1px solid rgba(255,255,255,0.09)',
          padding: '9px 22px',
          borderRadius: '100px',
          pointerEvents: 'auto',
          boxShadow: '0 4px 20px rgba(0,0,0,0.3)',
        }}>
          <p style={{ fontSize: 12, fontWeight: 700, color: 'rgba(255,255,255,0.75)', letterSpacing: '.1em', textTransform: 'uppercase', margin: 0 }}>
            🏙️ Campus Map
          </p>
        </div>

        <div style={{
          display: 'flex',
          background: 'rgba(10,14,20,0.7)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          border: '1px solid rgba(255,255,255,0.09)',
          borderRadius: '100px',
          padding: '4px',
          pointerEvents: 'auto',
          boxShadow: '0 4px 20px rgba(0,0,0,0.3)',
        }}>
          {(['journey', 'overview'] as const).map((v) => (
            <button
              key={v}
              className="view-btn"
              onClick={() => setView(v)}
              style={{
                background: view === v ? 'var(--sn-dash-brand)' : 'transparent',
                color: view === v ? 'white' : 'rgba(255,255,255,0.4)',
              }}
            >
              {v === 'journey' ? 'Journey' : 'Overview'}
            </button>
          ))}
        </div>
      </div>

      {view === 'journey' && (
        <JourneyView
          items={items}
          nextModuleId={nextModuleId}
          completedCount={completedCount}
          overallPct={overallPct}
          completedSegment={completedSegment}
          onBuildingClick={(i: number) => setSelectedModuleIdx(i)}
        />
      )}

      {view === 'overview' && (
        <OverviewView
          items={items}
          nextModuleId={nextModuleId}
          completedSegment={completedSegment}
          overallPct={overallPct}
          completedCount={completedCount}
          onBuildingClick={(i: number) => setSelectedModuleIdx(i)}
        />
      )}

      {/* ── MEETING MODAL ── */}
      {selectedModuleIdx !== null && selectedPersona && (
        <div
          onClick={() => setSelectedModuleIdx(null)}
          style={{
            position: 'absolute', inset: 0, zIndex: 50,
            background: 'rgba(0,0,0,0.72)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: 24,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="meeting-modal-content"
            style={{
              width: '100%', maxWidth: 420,
              background: 'linear-gradient(160deg, #0f141d 0%, #080c12 100%)',
              borderRadius: 24,
              border: '1px solid rgba(255,255,255,0.1)',
              boxShadow: '0 32px 80px rgba(0,0,0,0.7), inset 0 1px 0 rgba(255,255,255,0.08)',
              overflow: 'hidden',
              position: 'relative',
            }}
          >
            {/* Close button */}
            <button
              onClick={() => setSelectedModuleIdx(null)}
              style={{
                position: 'absolute', top: 14, right: 14, zIndex: 5,
                background: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: '50%',
                width: 32, height: 32,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: 'rgba(255,255,255,0.7)',
                cursor: 'pointer',
                transition: 'all 0.2s',
              }}
            >
              <X size={15} />
            </button>

            {/* Persona color top glow */}
            <div style={{
              position: 'absolute', top: 0, left: 0, right: 0, height: 180,
              background: `radial-gradient(ellipse at 50% -20%, ${selectedPersona.burstDark}88 0%, transparent 70%)`,
              pointerEvents: 'none',
            }} />

            {/* Content */}
            <div style={{
              padding: '40px 32px 32px',
              position: 'relative', zIndex: 1,
              display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center',
            }}>
              {/* Avatar */}
              <div style={{
                width: 104, height: 104, borderRadius: '50%',
                background: `radial-gradient(circle at 35% 35%, ${selectedPersona.burstLight}33, ${selectedPersona.ringColor})`,
                border: `2.5px solid ${selectedPersona.burstLight}88`,
                boxShadow: `0 0 0 6px ${selectedPersona.burstDark}44, 0 12px 32px ${selectedPersona.burstDark}80`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                marginBottom: 22, overflow: 'hidden',
              }}>
                <svg width="90" height="90" viewBox="0 0 100 100">
                  <use href={`#cartoon-${selectedPersona.slug}`} />
                </svg>
              </div>

              {/* Role badge */}
              <div style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                background: `${selectedPersona.burstDark}44`,
                border: `1px solid ${selectedPersona.burstLight}44`,
                borderRadius: 100, padding: '4px 14px', marginBottom: 12,
              }}>
                <div style={{ width: 6, height: 6, borderRadius: '50%', background: selectedPersona.burstLight }} />
                <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', color: selectedPersona.burstLight, textTransform: 'uppercase' }}>
                  {selectedPersona.role}
                </span>
              </div>

              <h2 style={{ fontSize: 22, fontWeight: 700, color: 'white', margin: '0 0 6px', lineHeight: 1.25 }}>
                {items[selectedModuleIdx].title}
              </h2>
              <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.38)', fontWeight: 500, marginBottom: 20, display: 'block' }}>
                Level {selectedModuleIdx + 1} · {(selectedModuleIdx + 1) * 25} pts
              </span>

              <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.72)', lineHeight: 1.7, marginBottom: 28, textAlign: 'left' }}>
                {selectedPersona.desc}
              </p>

              {/* Divider */}
              <div style={{ width: '100%', height: 1, background: 'rgba(255,255,255,0.07)', marginBottom: 24 }} />

              <button
                className="enter-btn"
                onClick={() => handleEnterBuilding(items[selectedModuleIdx].id)}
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

/* ─── JOURNEY VIEW ──────────────────────────────────────────────────────── */
function JourneyView({ items, nextModuleId, completedCount, overallPct, completedSegment, onBuildingClick }: any) {
  return (
    <div style={{
      position: 'relative', width: '100%', height: '100%',
      minHeight: '800px', overflow: 'hidden',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <svg
        viewBox={`0 0 ${CW} ${CANVAS_H}`}
        width="100%" height="100%"
        preserveAspectRatio="xMidYMid meet"
        style={{ display: 'block' }}
      >
        <CartoonPersonaSymbols />

        <defs>
          {/* Glass facade gradients */}
          <linearGradient id="glassLeft" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(200,220,255,0.18)" />
            <stop offset="60%" stopColor="rgba(180,210,255,0.09)" />
            <stop offset="100%" stopColor="rgba(120,160,220,0.04)" />
          </linearGradient>
          <linearGradient id="glassRight" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="rgba(180,200,240,0.10)" />
            <stop offset="100%" stopColor="rgba(100,140,200,0.02)" />
          </linearGradient>
          <linearGradient id="glassLeftActive" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(var(--sn-dash-brand-rgb, 79,107,255),0.35)" />
            <stop offset="100%" stopColor="rgba(var(--sn-dash-brand-rgb, 79,107,255),0.06)" />
          </linearGradient>
          <linearGradient id="glassRightActive" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="rgba(var(--sn-dash-brand-rgb, 79,107,255),0.18)" />
            <stop offset="100%" stopColor="rgba(var(--sn-dash-brand-rgb, 79,107,255),0.03)" />
          </linearGradient>
          <linearGradient id="glassLeftDone" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(93,202,165,0.22)" />
            <stop offset="100%" stopColor="rgba(15,110,86,0.06)" />
          </linearGradient>

          {/* Roof gradients */}
          <linearGradient id="roofNeutral" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1c2333" />
            <stop offset="100%" stopColor="#0d1018" />
          </linearGradient>
          <linearGradient id="roofActive" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--sn-dash-brand, #4F6BFF)" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#0d1018" />
          </linearGradient>
          <linearGradient id="roofDone" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1a3a2e" />
            <stop offset="100%" stopColor="#0a1a14" />
          </linearGradient>

          {/* Glow filters */}
          <filter id="energyGlow" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="8" result="blur"/>
            <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
          <filter id="softShadow" x="-20%" y="-10%" width="140%" height="140%">
            <feDropShadow dx="0" dy="16" stdDeviation="18" floodColor="rgba(0,0,0,0.8)"/>
          </filter>
          <filter id="brandGlow" x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="14" result="blur"/>
            <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>

          {/* Ground grid pattern */}
          <pattern id="cityGrid" x="0" y="0" width="100" height="100" patternUnits="userSpaceOnUse">
            <path d="M 100 0 L 0 0 0 100" fill="none" stroke="rgba(148,163,200,0.025)" strokeWidth="1"/>
            <circle cx="100" cy="100" r="1.2" fill="rgba(148,163,200,0.04)"/>
          </pattern>
        </defs>

        {/* Background grid */}
        <rect width={CW} height={CANVAS_H} fill="url(#cityGrid)"/>

        {/* ── CAMPUS ROAD ── */}
        {/* Road shadow */}
        <path
          d={CAMPUS_WALKWAY_PATH}
          stroke="rgba(0,0,0,0.6)"
          strokeWidth={ROAD_W + 20}
          strokeLinecap="round" strokeLinejoin="round" fill="none"
          style={{ filter: 'blur(14px)' }}
        />
        {/* Road surface */}
        <path
          d={CAMPUS_WALKWAY_PATH}
          stroke="rgba(255,255,255,0.04)"
          strokeWidth={ROAD_W}
          strokeLinecap="round" strokeLinejoin="round" fill="none"
        />
        {/* Road edge glow */}
        <path
          d={CAMPUS_WALKWAY_PATH}
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1.5"
          strokeLinecap="round" strokeLinejoin="round" fill="none"
          strokeDasharray="16 10"
        />

        {/* ── COMPLETED ROAD HIGHLIGHT ── */}
        {completedSegment && (
          <g>
            <path
              d={completedSegment}
              stroke="var(--sn-dash-brand)"
              strokeWidth={ROAD_W}
              strokeLinecap="round" strokeLinejoin="round" fill="none"
              opacity="0.12"
              style={{ filter: 'blur(16px)' }}
            />
            <path
              d={completedSegment}
              stroke="var(--sn-dash-brand)"
              strokeWidth="5"
              strokeLinecap="round" strokeLinejoin="round" fill="none"
              filter="url(#energyGlow)"
              opacity="0.9"
            />
            <path
              className="active-path-energy"
              d={completedSegment}
              stroke="rgba(255,255,255,0.95)"
              strokeWidth="2"
              strokeLinecap="round" strokeLinejoin="round" fill="none"
              strokeDasharray="6 54"
            />
          </g>
        )}

        {/* ── BUILDINGS ── */}
        {items.map((mod: any, i: number) => {
          const persona = PERSONAS[i];
          const isDone = mod.progress_status === 'completed';
          const isActive = mod.id === nextModuleId;
          const isLocked = !isDone && !isActive;
          const pos = stationPos(i);
          return (
            <IsoBuildingNode
              key={mod.id}
              i={i}
              pos={pos}
              persona={persona}
              isDone={isDone}
              isActive={isActive}
              isLocked={isLocked}
              moduleTitle={mod.title}
              onClick={() => { if (!isLocked) onBuildingClick(i); }}
            />
          );
        })}
      </svg>

      {/* ── Progress HUD ── */}
      <div style={{
        position: 'absolute', bottom: 28, left: '50%', transform: 'translateX(-50%)',
        display: 'flex', alignItems: 'center', gap: 18, padding: '13px 28px',
        background: 'rgba(8,12,20,0.75)',
        backdropFilter: 'blur(24px)',
        WebkitBackdropFilter: 'blur(24px)',
        borderRadius: '100px',
        border: '1px solid rgba(255,255,255,0.09)',
        width: 'calc(100% - 48px)', maxWidth: '580px',
        boxShadow: '0 8px 32px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.06)',
      }}>
        <span style={{
          fontSize: 10, fontWeight: 800, letterSpacing: '.14em',
          color: 'rgba(255,255,255,0.35)', textTransform: 'uppercase', whiteSpace: 'nowrap',
        }}>
          Campus Progress
        </span>
        <div style={{ flex: 1, height: 5, background: 'rgba(255,255,255,0.07)', borderRadius: 3, overflow: 'hidden' }}>
          <div style={{
            height: '100%',
            width: `${overallPct}%`,
            background: 'var(--sn-dash-brand)',
            borderRadius: 3,
            transition: 'width 1.2s cubic-bezier(0.4,0,0.2,1)',
            boxShadow: '0 0 10px var(--sn-dash-brand)',
          }}/>
        </div>
        <span style={{
          fontSize: 13, fontWeight: 700,
          color: 'rgba(255,255,255,0.9)',
          fontVariantNumeric: 'tabular-nums',
          whiteSpace: 'nowrap',
        }}>
          {completedCount}<span style={{ color: 'rgba(255,255,255,0.3)', fontWeight: 400 }}> / {items.length}</span>
        </span>
      </div>
    </div>
  );
}

/* ─── REALISTIC ISOMETRIC BUILDING NODE ──────────────────────────────────── */
function IsoBuildingNode({ i, pos, persona, isDone, isActive, isLocked, moduleTitle, onClick }: any) {
  const opacity = isLocked ? 0.38 : 1;
  const clickable = !isLocked;

  // Building geometry — vary heights per persona for a real skyline feel
  const heights = [110, 140, 95, 125, 105, 130, 115, 145, 100, 135];
  const widths  = [ 44,  40, 48,  42,  50,  38,  44,  40,  46,  42];

  const H = heights[i] ?? 110;
  const W = widths[i] ?? 44;
  const D = Math.round(W * 0.48); // depth tilt

  // ── Isometric face paths (origin at base-center) ──
  // Top face (roof diamond)
  const pTop   = `M 0,${-H-D} L ${W},${-H} L 0,${-H+D} L ${-W},${-H} Z`;
  // Left face
  const pLeft  = `M ${-W},${-H} L 0,${-H+D} L 0,${D} L ${-W},0 Z`;
  // Right face
  const pRight = `M 0,${-H+D} L ${W},${-H} L ${W},0 L 0,${D} Z`;

  // ── Window grid helpers ──
  // Generate window rows for left face
  const leftWindows: string[] = [];
  const winRows = Math.floor((H - 20) / 22);
  for (let r = 0; r < winRows; r++) {
    const yOff = -H + 18 + r * 22;
    // 2 window columns on left face
    for (let c = 0; c < 2; c++) {
      const x1 = -W + 8 + c * 16;
      const y1 = yOff + (x1 + W) * (D / W) / 2; // iso skew
      const wx = 10, wy = 7;
      // Left-face window parallelogram
      leftWindows.push(`M ${x1},${y1} L ${x1+wx},${y1 - wx*(D/W)/2} L ${x1+wx},${y1-wy - wx*(D/W)/2} L ${x1},${y1-wy} Z`);
    }
  }

  // Window rows for right face
  const rightWindows: string[] = [];
  for (let r = 0; r < winRows; r++) {
    const yOff = -H + 18 + r * 22;
    for (let c = 0; c < 2; c++) {
      const x1 = 6 + c * 16;
      const skew = x1 * (D / W) / 2;
      const y1 = yOff + D - skew;
      rightWindows.push(`M ${x1},${y1} L ${x1+10},${y1 - 10*(D/W)/2} L ${x1+10},${y1-7 - 10*(D/W)/2} L ${x1},${y1-7} Z`);
    }
  }

  // Floor ledges (horizontal stripes)
  const ledgeCount = Math.min(3, Math.floor(H / 35));
  const ledgesLeft: string[] = [];
  const ledgesRight: string[] = [];
  for (let l = 1; l <= ledgeCount; l++) {
    const yL = -H + (H / (ledgeCount + 1)) * l;
    ledgesLeft.push(`M ${-W},${yL} L 0,${yL+D}`);
    ledgesRight.push(`M 0,${yL+D} L ${W},${yL}`);
  }

  // Facade fill colors
  const leftFill  = isActive ? 'url(#glassLeftActive)' : isDone ? 'url(#glassLeftDone)' : 'url(#glassLeft)';
  const rightFill = isActive ? 'url(#glassRightActive)' : 'url(#glassRight)';
  const roofFill  = isActive ? 'url(#roofActive)' : isDone ? 'url(#roofDone)' : 'url(#roofNeutral)';

  // Window lit color
  const winLitColor  = isActive  ? 'var(--sn-dash-brand)' : isDone ? persona.burstLight : 'rgba(220,235,255,0.25)';
  const winDimColor  = 'rgba(180,200,255,0.08)';

  return (
    <g
      className="campus-node-group"
      data-clickable={clickable ? 'true' : 'false'}
      transform={`translate(${pos.cx}, ${pos.cy})`}
      onClick={onClick}
      style={{ opacity }}
    >
      {/* Hit area */}
      <rect x={-W - 20} y={-H - D - 40} width={(W + 20) * 2} height={H + D + 80} fill="transparent" />

      <g className="campus-bldg-lift">

        {/* Ground shadow */}
        <ellipse
          cx="0" cy={D + 6}
          rx={W + 10} ry={D * 0.7}
          fill="rgba(0,0,0,0.7)"
          style={{ filter: 'blur(10px)' }}
        />

        {/* Brand aura for active */}
        {isActive && (
          <ellipse
            cx="0" cy={D + 4}
            rx={W + 24} ry={D + 14}
            fill="var(--sn-dash-brand)"
            opacity="0.18"
            style={{ filter: 'blur(20px)' }}
          />
        )}

        {/* ── Building shell ── */}
        <g filter={isActive ? 'url(#softShadow)' : undefined}>

          {/* Left facade */}
          <path d={pLeft} fill={leftFill} stroke="rgba(255,255,255,0.13)" strokeWidth="0.8" strokeLinejoin="round"/>

          {/* Right facade */}
          <path d={pRight} fill={rightFill} stroke="rgba(255,255,255,0.07)" strokeWidth="0.8" strokeLinejoin="round"/>

          {/* Roof */}
          <path d={pTop} fill={roofFill} stroke="rgba(255,255,255,0.22)" strokeWidth="0.9" strokeLinejoin="round"/>

          {/* Active roof brand color overlay */}
          {isActive && (
            <path d={pTop} fill="var(--sn-dash-brand)" opacity="0.28" strokeLinejoin="round"/>
          )}

          {/* ── Floor ledges (architectural detail) ── */}
          {ledgesLeft.map((d, li) => (
            <path key={`ll${li}`} d={d} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="1.5"/>
          ))}
          {ledgesRight.map((d, li) => (
            <path key={`lr${li}`} d={d} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="1.5"/>
          ))}

          {/* ── Windows — Left facade ── */}
          {leftWindows.map((d, wi) => {
            const lit = wi % 3 !== 2;
            return (
              <path
                key={`wl${wi}`} d={d}
                fill={lit ? winLitColor : winDimColor}
                stroke="rgba(255,255,255,0.1)" strokeWidth="0.5"
                className={isActive && lit ? 'shimmer-win' : undefined}
                opacity={lit ? (isActive ? 0.85 : isDone ? 0.6 : 0.45) : 0.15}
              />
            );
          })}

          {/* ── Windows — Right facade ── */}
          {rightWindows.map((d, wi) => {
            const lit = wi % 4 !== 1;
            return (
              <path
                key={`wr${wi}`} d={d}
                fill={lit ? winLitColor : winDimColor}
                stroke="rgba(255,255,255,0.06)" strokeWidth="0.5"
                opacity={lit ? (isActive ? 0.5 : isDone ? 0.35 : 0.22) : 0.08}
              />
            );
          })}

          {/* Active glow lines on windows */}
          {isActive && (
            <>
              <path
                d={`M ${-W+6},${-H+30} L -4,${-H+D+30}`}
                stroke="var(--sn-dash-brand)" strokeWidth="3"
                strokeLinecap="round" filter="url(#energyGlow)" opacity="0.9"
              />
              <path
                d={`M 4,${-H+D+54} L ${W-6},${-H+54}`}
                stroke="var(--sn-dash-brand)" strokeWidth="3"
                strokeLinecap="round" filter="url(#energyGlow)" opacity="0.7"
              />
            </>
          )}

          {/* ── Rooftop detail ── */}
          {/* Antenna / spire */}
          <line
            x1="0" y1={-H - D}
            x2="0" y2={-H - D - (isActive ? 28 : 18)}
            stroke={isActive ? 'var(--sn-dash-brand)' : isDone ? persona.burstLight : 'rgba(255,255,255,0.25)'}
            strokeWidth={isActive ? 2.5 : 1.5}
            strokeLinecap="round"
            filter={isActive ? 'url(#energyGlow)' : undefined}
          />
          {/* Rooftop ring */}
          <ellipse
            cx="0" cy={-H - D}
            rx={W * 0.32} ry={D * 0.32}
            fill="none"
            stroke={isActive ? 'var(--sn-dash-brand)' : isDone ? persona.burstLight : 'rgba(255,255,255,0.2)'}
            strokeWidth={isActive ? 2 : 1}
          />
          {/* Completed beacon */}
          {isDone && (
            <circle cx="0" cy={-H - D - 18} r="4" fill={persona.burstLight} opacity="0.9"/>
          )}
          {/* Active pulsing beacon */}
          {isActive && (
            <>
              <circle cx="0" cy={-H - D - 28} r="6" fill="var(--sn-dash-brand)" filter="url(#brandGlow)" opacity="0.9"/>
              <circle cx="0" cy={-H - D - 28} r="11" fill="none" stroke="var(--sn-dash-brand)" strokeWidth="1.5" opacity="0.5"/>
            </>
          )}
        </g>

        {/* ── ACTIVE "NEXT" BADGE ── */}
        {isActive && (
          <g className="active-badge" transform={`translate(0, ${-H - D - 58})`}>
            <rect x="-30" y="-14" width="60" height="22" rx="11"
              fill="var(--sn-dash-brand)"
              stroke="rgba(255,255,255,0.3)" strokeWidth="1"
            />
            <text
              y="2" textAnchor="middle"
              fill="white" fontSize="9" fontWeight="800"
              letterSpacing="0.12em"
              fontFamily="DM Sans, sans-serif"
            >
              NEXT
            </text>
          </g>
        )}

        {/* ── LABELS (below building) ── */}
        <g transform={`translate(0, ${D + 18})`}>
          <text
            y={0} textAnchor="middle"
            fill={isActive ? 'var(--sn-dash-brand)' : isDone ? persona.burstLight : 'rgba(255,255,255,0.25)'}
            fontSize="9" fontWeight="800"
            letterSpacing="0.12em"
            fontFamily="DM Sans, sans-serif"
          >
            MODULE {i + 1}
          </text>
          <text
            y={16} textAnchor="middle"
            fill={isLocked ? 'rgba(255,255,255,0.3)' : isActive ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.8)'}
            fontSize="12" fontWeight="600"
            fontFamily="DM Sans, sans-serif"
          >
            {moduleTitle.length > 16 ? moduleTitle.substring(0, 16) + '…' : moduleTitle}
          </text>
          <text
            y={30} textAnchor="middle"
            fill="rgba(255,255,255,0.22)"
            fontSize="10" fontWeight="500"
            letterSpacing="0.04em"
            fontFamily="DM Sans, sans-serif"
          >
            {(i + 1) * 25} pts
          </text>
        </g>

      </g>
    </g>
  );
}

/* ─── OVERVIEW VIEW ──────────────────────────────────────────────────────── */
function OverviewView({ items, nextModuleId, completedSegment, overallPct, completedCount, onBuildingClick }: any) {
  return (
    <div style={{ width: '100%', height: '100%', minHeight: '800px', overflow: 'hidden', position: 'relative' }}>
      <svg
        viewBox={`0 0 ${CW} ${CANVAS_H}`}
        width="100%" height="100%"
        preserveAspectRatio="xMidYMid meet"
        style={{ display: 'block' }}
      >
        {/* Road */}
        <path
          d={CAMPUS_WALKWAY_PATH}
          stroke="rgba(255,255,255,0.05)"
          strokeWidth={ROAD_W}
          strokeLinecap="round" strokeLinejoin="round" fill="none"
        />
        <path
          d={CAMPUS_WALKWAY_PATH}
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1.5"
          strokeLinecap="round" strokeLinejoin="round" fill="none"
          strokeDasharray="10 14"
        />

        {completedSegment && (
          <g>
            <path
              d={completedSegment}
              stroke="var(--sn-dash-brand)"
              strokeWidth={ROAD_W}
              strokeLinecap="round" strokeLinejoin="round" fill="none"
              opacity="0.15"
            />
            <path
              d={completedSegment}
              stroke="var(--sn-dash-brand)"
              strokeWidth="3"
              strokeLinecap="round" strokeLinejoin="round" fill="none"
              opacity="0.9"
            />
          </g>
        )}

        {items.map((mod: any, i: number) => {
          const persona = PERSONAS[i];
          const isDone = mod.progress_status === 'completed';
          const isActive = mod.id === nextModuleId;
          const isLocked = !isDone && !isActive;
          const pos = stationPos(i);

          const W = 28, D = 13, H = 56;
          const pTop   = `M 0,${-H-D} L ${W},${-H} L 0,${-H+D} L ${-W},${-H} Z`;
          const pLeft  = `M ${-W},${-H} L 0,${-H+D} L 0,${D} L ${-W},0 Z`;
          const pRight = `M 0,${-H+D} L ${W},${-H} L ${W},0 L 0,${D} Z`;

          return (
            <g
              key={mod.id}
              className="campus-node-group"
              data-clickable={isLocked ? 'false' : 'true'}
              transform={`translate(${pos.cx}, ${pos.cy})`}
              style={{ cursor: isLocked ? 'default' : 'pointer', opacity: isLocked ? 0.4 : 1 }}
              onClick={() => { if (!isLocked) onBuildingClick(i); }}
            >
              <rect x={-W - 16} y={-H - D - 20} width={(W + 16) * 2} height={H + D + 60} fill="transparent"/>

              <g className="campus-bldg-lift">
                <ellipse cx="0" cy={D + 4} rx={W + 6} ry={D * 0.6} fill="rgba(0,0,0,0.5)" style={{ filter: 'blur(6px)' }}/>

                <path d={pLeft}
                  fill={isActive ? 'rgba(79,107,255,0.3)' : isDone ? `${persona.burstLight}22` : 'rgba(255,255,255,0.08)'}
                  stroke="rgba(255,255,255,0.12)" strokeWidth="0.8" strokeLinejoin="round"
                />
                <path d={pRight}
                  fill={isActive ? 'rgba(79,107,255,0.15)' : 'rgba(255,255,255,0.04)'}
                  stroke="rgba(255,255,255,0.06)" strokeWidth="0.8" strokeLinejoin="round"
                />
                <path d={pTop}
                  fill={isActive ? 'var(--sn-dash-brand)' : isDone ? persona.burstLight : '#1a2030'}
                  stroke="rgba(255,255,255,0.2)" strokeWidth="0.9" strokeLinejoin="round"
                  opacity={isActive ? 0.9 : isDone ? 0.8 : 1}
                />

                {/* Rooftop beacon */}
                {isDone && <circle cx="0" cy={-H - D} r="4" fill={persona.burstLight}/>}
                {isActive && <circle cx="0" cy={-H - D} r="6" fill="var(--sn-dash-brand)" opacity="0.9"/>}

                <text
                  y={D + 22} textAnchor="middle"
                  fill={isActive ? 'var(--sn-dash-brand)' : isDone ? persona.burstLight : 'rgba(255,255,255,0.3)'}
                  fontSize="10" fontWeight="800"
                  fontFamily="DM Sans, sans-serif"
                  letterSpacing="0.08em"
                >
                  {i + 1}
                </text>
              </g>
            </g>
          );
        })}
      </svg>

      {/* Overview progress strip */}
      <div style={{
        position: 'absolute', bottom: 28, left: '50%', transform: 'translateX(-50%)',
        display: 'flex', alignItems: 'center', gap: 16, padding: '12px 24px',
        background: 'rgba(8,12,20,0.75)',
        backdropFilter: 'blur(20px)',
        borderRadius: '100px',
        border: '1px solid rgba(255,255,255,0.08)',
        width: 'calc(100% - 48px)', maxWidth: '480px',
      }}>
        <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.1em', color: 'rgba(255,255,255,0.3)', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>
          Progress
        </span>
        <div style={{ flex: 1, height: 4, background: 'rgba(255,255,255,0.07)', borderRadius: 2, overflow: 'hidden' }}>
          <div style={{
            height: '100%', width: `${overallPct}%`,
            background: 'var(--sn-dash-brand)',
            borderRadius: 2, transition: 'width 1s',
          }}/>
        </div>
        <span style={{ fontSize: 12, fontWeight: 700, color: 'rgba(255,255,255,0.85)', whiteSpace: 'nowrap' }}>
          {completedCount}<span style={{ color: 'rgba(255,255,255,0.3)', fontWeight: 400 }}> / {items.length}</span>
        </span>
      </div>
    </div>
  );
}