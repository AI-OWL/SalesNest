'use client';

import React, { useMemo, useState } from 'react';
import { type ModuleSummary } from '@/features/hatch-learning/api';
import { X } from 'lucide-react';

/* ─── Campus layout ─────────────────────────────────────────────────────── */
const CW = 1400;
const CANVAS_H = 1100;
const ROW_TOP_Y = 320;
const ROW_BOTTOM_Y = 820;
const ROAD_W = 64;

const TOP_X = [160, 390, 620, 850, 1080];
const BOT_X = [1080, 850, 620, 390, 160];
const U_TURN_X = 1310;

/* ─── Persona meta ─────────────────────────────────────────────────────── */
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
  { slug: 'guardian',   name: 'Guardian',   role: 'Objection Handler',    accent: '#5DCAA5', bldgStyle: 'industrial',desc: "Defend the value of your solution. Equip yourself with the exact talk-tracks needed to disarm common and difficult sales objections." },
  { slug: 'strategist', name: 'Strategist', role: 'Deal Architect',       accent: '#AFA9EC', bldgStyle: 'glass',     desc: "Map the path to signature. Learn how to navigate complex procurement processes and build consensus among multiple stakeholders." },
  { slug: 'negotiator', name: 'Negotiator', role: 'Terms Director',       accent: '#FAC775', bldgStyle: 'corporate', desc: "Protect your margins. Master the psychology of B2B negotiation, giving concessions strategically while securing favorable terms." },
  { slug: 'closer',     name: 'Closer',     role: 'Contract Executive',   accent: '#F09595', bldgStyle: 'brick',     desc: "Bring the deal across the finish line. Learn the closing sequences that turn verbal agreements into signed contracts." },
  { slug: 'champion',   name: 'Champion',   role: 'Success Advisor',      accent: '#FFE066', bldgStyle: 'civic',     desc: "Solidify the post-sale relationship. Ensure a flawless handoff to customer success and position the account for future expansion." },
];

/* ─── Persona avatars ──────────────────────────────────────────────────── */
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

/* ─── Walkway ──────────────────────────────────────────────────────────── */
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

/** Shared gradients / filters for {@link Building} — used by horizontal and vertical journey SVGs. */
function SnakeCitySvgDefs() {
  return (
    <defs>
      <linearGradient id="facadeFront" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#2a3447"/>
        <stop offset="100%" stopColor="#161c2a"/>
      </linearGradient>
      <linearGradient id="facadeSide" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#1d2535"/>
        <stop offset="100%" stopColor="#0e131e"/>
      </linearGradient>
      <linearGradient id="facadeRoof" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#374459"/>
        <stop offset="100%" stopColor="#1a2233"/>
      </linearGradient>
      <linearGradient id="facadeFrontActive" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#3a4f8a"/>
        <stop offset="100%" stopColor="#1a2452"/>
      </linearGradient>
      <linearGradient id="facadeSideActive" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#2a3a6e"/>
        <stop offset="100%" stopColor="#0f1638"/>
      </linearGradient>
      <linearGradient id="facadeRoofActive" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#4F6BFF"/>
        <stop offset="100%" stopColor="#1a2452"/>
      </linearGradient>
      <linearGradient id="facadeFrontDone" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#2f3d57"/>
        <stop offset="100%" stopColor="#181f30"/>
      </linearGradient>
      <linearGradient id="facadeSideDone" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#222b40"/>
        <stop offset="100%" stopColor="#101622"/>
      </linearGradient>
      <linearGradient id="facadeRoofDone" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#3d4d68"/>
        <stop offset="100%" stopColor="#1c2538"/>
      </linearGradient>
      <linearGradient id="facadeFrontBrick" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#3d3041"/>
        <stop offset="100%" stopColor="#1f1822"/>
      </linearGradient>
      <linearGradient id="facadeSideBrick" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#2c2230"/>
        <stop offset="100%" stopColor="#15101a"/>
      </linearGradient>

      <filter id="energyGlow" x="-60%" y="-60%" width="220%" height="220%">
        <feGaussianBlur stdDeviation="6" result="blur"/>
        <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
      <filter id="softShadow" x="-30%" y="-10%" width="160%" height="160%">
        <feDropShadow dx="0" dy="20" stdDeviation="14" floodColor="rgba(0,0,0,0.7)"/>
      </filter>
      <pattern id="cityGrid" x="0" y="0" width="120" height="120" patternUnits="userSpaceOnUse">
        <path d="M 120 0 L 0 0 0 120" fill="none" stroke="rgba(148,163,200,0.025)" strokeWidth="1"/>
      </pattern>
    </defs>
  );
}

interface SnakeCityPathProps {
  modules: ModuleSummary[];
  nextModuleId?: string;
  onEnter?: (moduleId: string) => void;
}

/* ─── Main component ───────────────────────────────────────────────────── */
export function SnakeCityPath({
  modules, nextModuleId, onEnter,
}: SnakeCityPathProps) {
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
        @keyframes float-badge { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
        @keyframes modal-in { from { opacity: 0; transform: scale(.94) translateY(12px); } to { opacity: 1; transform: scale(1) translateY(0); } }
        @keyframes win-flicker { 0%,100% { opacity: 0.85; } 50% { opacity: 0.55; } }
        @keyframes neon-buzz { 0%,100% { opacity: 1; } 50% { opacity: 0.78; } }

        .campus-node-group[data-clickable="true"] { cursor: pointer; }
        .campus-bldg-lift { transition: transform .3s cubic-bezier(.175,.885,.32,1.275), filter .3s; }
        .campus-node-group[data-clickable="true"]:hover .campus-bldg-lift {
          transform: translateY(-10px);
          filter: brightness(1.15);
        }
        .active-path-energy { animation: path-energy 0.7s linear infinite; }
        .meeting-modal-content { animation: modal-in .22s cubic-bezier(.16,1,.3,1) forwards; }
        .active-badge-float { animation: float-badge 2.4s ease-in-out infinite; transform-origin: center bottom; }
        .win-flicker { animation: win-flicker 2.5s ease-in-out infinite; }
        .neon-sign { animation: neon-buzz 1.6s ease-in-out infinite; }

        .enter-btn {
          width: 100%; padding: 14px 24px; border-radius: 12px;
          background: var(--sn-dash-brand);
          color: white; border: none; font-size: 15px; font-weight: 600;
          cursor: pointer; transition: all .2s;
          font-family: 'DM Sans', sans-serif; letter-spacing: .01em;
        }
        .enter-btn:hover { opacity: .9; transform: translateY(-1px); box-shadow: 0 8px 24px rgba(79,107,255,.35); }
        .enter-btn:active { transform: translateY(0); }

        .module-row {
          display: flex; align-items: center; gap: 16px;
          padding: 16px 20px;
          background: rgba(255,255,255,0.02);
          border: 1px solid rgba(255,255,255,0.06);
          border-radius: 14px;
          transition: all .2s;
          font-family: 'DM Sans', sans-serif;
        }
        .module-row[data-clickable="true"] { cursor: pointer; }
        .module-row[data-clickable="true"]:hover {
          background: rgba(255,255,255,0.04);
          border-color: rgba(255,255,255,0.12);
          transform: translateX(4px);
        }
        .module-row[data-active="true"] {
          background: rgba(79,107,255,0.08);
          border-color: rgba(79,107,255,0.35);
          box-shadow: 0 0 0 1px rgba(79,107,255,0.1), 0 8px 24px rgba(79,107,255,0.1);
        }
      `}</style>

      {/* Top header */}
      <div style={{
        position: 'absolute', top: 22, left: 22, right: 22, zIndex: 10,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', pointerEvents: 'none'
      }}>
        

        <div />
      </div>

      <JourneyView
        items={items}
        nextModuleId={nextModuleId}
        completedCount={completedCount}
        overallPct={overallPct}
        completedSegment={completedSegment}
        onBuildingClick={(i) => setSelectedModuleIdx(i)}
      />

      {/* Modal */}
      {selectedModuleIdx !== null && selectedPersona && (
        <div
          onClick={() => setSelectedModuleIdx(null)}
          style={{
            position: 'absolute', inset: 0, zIndex: 50,
            background: 'rgba(0,0,0,0.72)',
            backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: 24,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="meeting-modal-content"
            style={{
              width: '100%', maxWidth: 440,
              background: 'linear-gradient(160deg, #0f141d 0%, #080c12 100%)',
              borderRadius: 24,
              border: '1px solid rgba(255,255,255,0.1)',
              boxShadow: '0 32px 80px rgba(0,0,0,0.7), inset 0 1px 0 rgba(255,255,255,0.08)',
              overflow: 'hidden',
              position: 'relative',
            }}
          >
            <div style={{
              position: 'absolute', top: 0, left: 0, right: 0, height: 4,
              background: 'linear-gradient(90deg, transparent, var(--sn-dash-brand), transparent)',
            }}/>
            <div style={{
              position: 'absolute', top: -50, left: '50%', transform: 'translateX(-50%)',
              width: 240, height: 160,
              background: 'radial-gradient(ellipse at 50% 50%, rgba(79,107,255,0.4) 0%, transparent 70%)',
              pointerEvents: 'none',
            }}/>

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
              }}
            >
              <X size={15} />
            </button>

            <div style={{
              padding: '40px 32px 32px',
              position: 'relative', zIndex: 1,
              display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center',
            }}>
              <div style={{
                width: 116, height: 116, borderRadius: '50%',
                background: '#1a2030',
                border: `3px solid ${selectedPersona.accent}`,
                boxShadow: `0 0 0 6px rgba(79,107,255,0.18), 0 12px 32px rgba(0,0,0,0.6)`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                marginBottom: 24, overflow: 'hidden',
              }}>
                <svg width="100" height="100" viewBox="0 0 100 100">
                  <CartoonPersonaSymbols />
                  <use href={`#cartoon-${selectedPersona.slug}`}/>
                </svg>
              </div>

              <div style={{
                display: 'inline-flex', alignItems: 'center', gap: 7,
                background: 'rgba(79,107,255,0.12)',
                border: '1px solid rgba(79,107,255,0.3)',
                borderRadius: 100, padding: '5px 14px', marginBottom: 14,
              }}>
                <div style={{
                  width: 6, height: 6, borderRadius: '50%',
                  background: 'var(--sn-dash-brand)',
                  boxShadow: '0 0 6px var(--sn-dash-brand)',
                }}/>
                <span style={{
                  fontSize: 11, fontWeight: 700, letterSpacing: '0.08em',
                  color: 'var(--sn-dash-brand)', textTransform: 'uppercase',
                }}>
                  {selectedPersona.role}
                </span>
              </div>

              <h2 style={{
                fontSize: 22, fontWeight: 700, color: 'white',
                margin: '0 0 6px', lineHeight: 1.25,
              }}>
                {items[selectedModuleIdx].title}
              </h2>
              <span style={{
                fontSize: 13, color: 'rgba(255,255,255,0.4)',
                fontWeight: 500, marginBottom: 20, display: 'block',
              }}>
                Module {selectedModuleIdx + 1} · {(selectedModuleIdx + 1) * 25} pts
              </span>

              <p style={{
                fontSize: 14, color: 'rgba(255,255,255,0.72)',
                lineHeight: 1.7, marginBottom: 26, textAlign: 'left',
              }}>
                {selectedPersona.desc}
              </p>

              <div style={{ width: '100%', height: 1, background: 'rgba(255,255,255,0.07)', marginBottom: 22 }}/>

              <button
                className="enter-btn"
                onClick={() => handleEnterBuilding(items[selectedModuleIdx].id)}
              >
                Enter building →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default SnakeCityPath;

/* ─── JOURNEY VIEW ──────────────────────────────────────────────────────── */
interface ViewProps {
  items: ModuleSummary[];
  nextModuleId?: string;
  completedCount: number;
  overallPct: number;
  completedSegment: string;
  onBuildingClick: (i: number) => void;
}

function JourneyView({
  items, nextModuleId, completedCount, overallPct, completedSegment, onBuildingClick,
}: ViewProps) {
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

        <SnakeCitySvgDefs />

        <rect width={CW} height={CANVAS_H} fill="url(#cityGrid)"/>

        <path d={CAMPUS_WALKWAY_PATH}
          stroke="rgba(0,0,0,0.6)" strokeWidth={ROAD_W + 20}
          strokeLinecap="round" strokeLinejoin="round" fill="none"
          style={{ filter: 'blur(14px)' }}/>
        <path d={CAMPUS_WALKWAY_PATH}
          stroke="rgba(255,255,255,0.04)" strokeWidth={ROAD_W}
          strokeLinecap="round" strokeLinejoin="round" fill="none"/>
        <path d={CAMPUS_WALKWAY_PATH}
          stroke="rgba(255,255,255,0.13)" strokeWidth="1.5"
          strokeLinecap="round" strokeLinejoin="round" fill="none"
          strokeDasharray="16 10"/>

        {completedSegment && (
          <g>
            <path d={completedSegment}
              stroke="var(--sn-dash-brand)" strokeWidth={ROAD_W}
              strokeLinecap="round" strokeLinejoin="round" fill="none"
              opacity="0.12" style={{ filter: 'blur(16px)' }}/>
            <path d={completedSegment}
              stroke="var(--sn-dash-brand)" strokeWidth="5"
              strokeLinecap="round" strokeLinejoin="round" fill="none"
              filter="url(#energyGlow)" opacity="0.9"/>
            <path className="active-path-energy" d={completedSegment}
              stroke="rgba(255,255,255,0.9)" strokeWidth="2"
              strokeLinecap="round" strokeLinejoin="round" fill="none"
              strokeDasharray="6 54"/>
          </g>
        )}

        {items.map((mod, i) => {
          const persona = PERSONAS[i];
          const isDone = mod.progress_status === 'completed';
          const isActive = mod.id === nextModuleId;
          const isLocked = !isDone && !isActive;
          const pos = stationPos(i);
          return (
            <Building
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

      <div style={{
        position: 'absolute', bottom: 28, left: '50%', transform: 'translateX(-50%)',
        display: 'flex', alignItems: 'center', gap: 18, padding: '13px 28px',
        background: 'rgba(8,12,20,0.75)',
        backdropFilter: 'blur(24px)', WebkitBackdropFilter: 'blur(24px)',
        borderRadius: '100px',
        border: '1px solid rgba(255,255,255,0.09)',
        width: 'calc(100% - 48px)', maxWidth: '580px',
        boxShadow: '0 8px 32px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.06)',
      }}>
        <span style={{
          fontSize: 10, fontWeight: 800, letterSpacing: '.14em',
          color: 'rgba(255,255,255,0.35)', textTransform: 'uppercase', whiteSpace: 'nowrap',
        }}>
          City Progress
        </span>
        <div style={{ flex: 1, height: 5, background: 'rgba(255,255,255,0.07)', borderRadius: 3, overflow: 'hidden' }}>
          <div style={{
            height: '100%', width: `${overallPct}%`,
            background: 'var(--sn-dash-brand)',
            borderRadius: 3,
            transition: 'width 1.2s cubic-bezier(0.4,0,0.2,1)',
            boxShadow: '0 0 10px var(--sn-dash-brand)',
          }}/>
        </div>
        <span style={{
          fontSize: 13, fontWeight: 700, color: 'rgba(255,255,255,0.9)',
          fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap',
        }}>
          {completedCount}<span style={{ color: 'rgba(255,255,255,0.3)', fontWeight: 400 }}> / {items.length}</span>
        </span>
      </div>
    </div>
  );
}

/* ─── BUILDING ──────────────────────────────────────────────────────────── */
interface BuildingProps {
  i: number;
  pos: StationPos;
  persona: PersonaMeta;
  isDone: boolean;
  isActive: boolean;
  isLocked: boolean;
  moduleTitle: string;
  onClick: () => void;
  /** Visual scale (1 = full size on /hatch/learn journey). */
  scale?: number;
}

function Building({
  i, pos, persona, isDone, isActive, isLocked, moduleTitle, onClick, scale = 1,
}: BuildingProps) {
  const opacity = isLocked ? 0.42 : 1;
  const clickable = !isLocked;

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

  const pTop   = `M 0,${-H-D} L ${W},${-H} L 0,${-H+D} L ${-W},${-H} Z`;
  const pLeft  = `M ${-W},${-H} L 0,${-H+D} L 0,${D} L ${-W},0 Z`;
  const pRight = `M 0,${-H+D} L ${W},${-H} L ${W},0 L 0,${D} Z`;

  const isBrick = persona.bldgStyle === 'brick';
  const frontFill = isActive ? 'url(#facadeFrontActive)'
    : isDone ? 'url(#facadeFrontDone)'
    : isBrick ? 'url(#facadeFrontBrick)'
    : 'url(#facadeFront)';
  const sideFill  = isActive ? 'url(#facadeSideActive)'
    : isDone ? 'url(#facadeSideDone)'
    : isBrick ? 'url(#facadeSideBrick)'
    : 'url(#facadeSide)';
  const roofFill  = isActive ? 'url(#facadeRoofActive)'
    : isDone ? 'url(#facadeRoofDone)'
    : 'url(#facadeRoof)';

  const winOnColor = isActive ? 'var(--sn-dash-brand)' : isDone ? '#7DA3FF' : 'rgba(220,235,255,0.5)';
  const winOffColor = 'rgba(180,200,255,0.06)';

  const floorTop = -H + 12;
  const floorBottom = -16;
  const floorHeight = (floorBottom - floorTop) / floors;
  const winH = Math.min(floorHeight * 0.55, 8);
  const colSpacing = (W - 16) / winCols;
  const colW = colSpacing * 0.62;

  interface WinPath { id: string; lit: boolean; pulse: boolean; path: string; }
  const leftWindows: WinPath[] = [];
  for (let f = 0; f < floors; f++) {
    const yBase = floorTop + (f + 0.3) * floorHeight;
    for (let c = 0; c < winCols; c++) {
      const xLeft = -W + 10 + c * colSpacing;
      const skewLeft = (xLeft + W) * (D / W) / 2;
      const yLeftTop = yBase + skewLeft;
      const yLeftBot = yLeftTop + winH;
      const xRight = xLeft + colW;
      const skewRight = (xRight + W) * (D / W) / 2;
      const yRightTop = yBase + skewRight;
      const yRightBot = yRightTop + winH;
      const path = `M ${xLeft},${yLeftTop} L ${xRight},${yRightTop} L ${xRight},${yRightBot} L ${xLeft},${yLeftBot} Z`;
      const lit = (f + c) % 3 !== 1;
      const pulse = isActive && f === Math.floor(floors / 2) && c === Math.floor(winCols / 2);
      leftWindows.push({ id: `wl-${f}-${c}`, lit, pulse, path });
    }
  }

  const rightWindows: WinPath[] = [];
  for (let f = 0; f < floors; f++) {
    const yBase = floorTop + (f + 0.3) * floorHeight;
    for (let c = 0; c < winCols; c++) {
      const xLeft = 6 + c * colSpacing;
      const skewLeft = (W - xLeft) * (D / W) / 2;
      const yLeftTop = yBase + skewLeft;
      const yLeftBot = yLeftTop + winH;
      const xRight = xLeft + colW;
      const skewRight = (W - xRight) * (D / W) / 2;
      const yRightTop = yBase + skewRight;
      const yRightBot = yRightTop + winH;
      const path = `M ${xLeft},${yLeftTop} L ${xRight},${yRightTop} L ${xRight},${yRightBot} L ${xLeft},${yLeftBot} Z`;
      const lit = (f + c) % 4 !== 1;
      rightWindows.push({ id: `wr-${f}-${c}`, lit, pulse: false, path });
    }
  }

  const ledges: string[] = [];
  for (let f = 1; f < floors; f++) {
    const y = floorTop + f * floorHeight;
    ledges.push(`M ${-W},${y} L 0,${y + D} L ${W},${y}`);
  }

  const doorH = 16, doorW = 11;
  const doorX = -doorW / 2 - W / 2;
  const doorBaseY = 0;
  const doorTopY = -doorH;
  const doorSkewBase = (doorX + W) * (D / W) / 2;
  const doorSkewRight = (doorX + doorW + W) * (D / W) / 2;
  const doorPath = `M ${doorX},${doorBaseY + doorSkewBase}
                    L ${doorX + doorW},${doorBaseY + doorSkewRight}
                    L ${doorX + doorW},${doorTopY + doorSkewRight}
                    L ${doorX},${doorTopY + doorSkewBase} Z`;
  const doorColor = isLocked ? '#1a1a1a' : persona.accent;

  const topY = -H - D;

  // Compute the highest point of the building's silhouette (rooftop ornament tip).
  // The "YOU ARE HERE" badge will sit cleanly above this.
  const topClearance: Record<typeof topShape, number> = {
    spire: 50,
    flat: 36,
    'water-tower': 28,
    pediment: 42,
    dome: 22,
  };
  const youAreHereY = topY - topClearance[topShape] - 28;

  return (
    <g
      className="campus-node-group"
      data-clickable={clickable ? 'true' : 'false'}
      transform={`translate(${pos.cx}, ${pos.cy}) scale(${scale})`}
      onClick={onClick}
      style={{ opacity }}
    >
      <rect x={-W - 30} y={youAreHereY - 30} width={(W + 30) * 2}
        height={H + D + 200} fill="transparent"/>

      <g className="campus-bldg-lift">

        <ellipse cx="0" cy={D + 4}
          rx={W + 14} ry={D * 0.7}
          fill="rgba(0,0,0,0.65)"
          style={{ filter: 'blur(10px)' }}/>

        {isActive && (
          <ellipse cx="0" cy={D + 2}
            rx={W + 30} ry={D + 16}
            fill="var(--sn-dash-brand)" opacity="0.22"
            style={{ filter: 'blur(20px)' }}/>
        )}

        <path d={`M ${-(W + 4)},${D - 6} L 0,${D + 6} L ${(W + 4)},${D - 6} L 0,${-12} Z`}
          fill="rgba(0,0,0,0.5)" opacity="0.3"/>

        <g filter={isActive ? 'url(#softShadow)' : undefined}>
          <path d={pRight} fill={sideFill} stroke="rgba(255,255,255,0.06)" strokeWidth="0.7"/>
          <path d={pLeft} fill={frontFill} stroke="rgba(255,255,255,0.12)" strokeWidth="0.7"/>
          <path d={pTop} fill={roofFill} stroke="rgba(255,255,255,0.18)" strokeWidth="0.8"/>

          {ledges.map((d, li) => (
            <path key={`l${li}`} d={d}
              fill="none"
              stroke="rgba(255,255,255,0.14)" strokeWidth="0.7"
              strokeLinejoin="round"/>
          ))}

          {leftWindows.map((w) => (
            <path
              key={w.id} d={w.path}
              fill={w.lit ? winOnColor : winOffColor}
              stroke="rgba(0,0,0,0.4)" strokeWidth="0.4"
              opacity={w.lit ? (isActive ? 0.9 : isDone ? 0.7 : 0.45) : 0.2}
              className={w.pulse ? 'win-flicker' : undefined}
            />
          ))}

          {rightWindows.map((w) => (
            <path
              key={w.id} d={w.path}
              fill={w.lit ? winOnColor : winOffColor}
              stroke="rgba(0,0,0,0.3)" strokeWidth="0.4"
              opacity={w.lit ? (isActive ? 0.55 : isDone ? 0.4 : 0.28) : 0.12}
            />
          ))}

          <path d={doorPath} fill={doorColor}
            stroke="rgba(0,0,0,0.5)" strokeWidth="0.6"
            opacity={isLocked ? 0.5 : 0.95}/>
          <path d={doorPath} fill="none"
            stroke="rgba(255,255,255,0.25)" strokeWidth="0.5"/>
          {!isLocked && (
            <circle
              cx={doorX + doorW * 0.78}
              cy={doorBaseY - doorH / 2 + (doorX + doorW * 0.78 + W) * (D / W) / 2}
              r="0.7" fill="rgba(255,255,255,0.7)"
            />
          )}
          {isActive && (
            <path
              d={`M ${doorX - 2},${doorTopY + (doorX - 2 + W) * (D / W) / 2}
                  L ${doorX + doorW + 2},${doorTopY + (doorX + doorW + 2 + W) * (D / W) / 2}
                  L ${doorX + doorW + 4},${doorTopY - 4 + (doorX + doorW + 4 + W) * (D / W) / 2}
                  L ${doorX - 4},${doorTopY - 4 + (doorX - 4 + W) * (D / W) / 2} Z`}
              fill="var(--sn-dash-brand)"
              stroke="rgba(255,255,255,0.4)" strokeWidth="0.5"
              opacity="0.85"
            />
          )}

          {/* Top decoration */}
          {topShape === 'spire' && (
            <>
              <line x1="0" y1={topY} x2="0" y2={topY - (isActive ? 38 : 28)}
                stroke={isActive ? 'var(--sn-dash-brand)' : isDone ? persona.accent : 'rgba(255,255,255,0.3)'}
                strokeWidth={isActive ? 2.5 : 1.5} strokeLinecap="round"
                filter={isActive ? 'url(#energyGlow)' : undefined}/>
              <ellipse cx="0" cy={topY - 12} rx="6" ry="2"
                fill="none"
                stroke={isActive ? 'var(--sn-dash-brand)' : isDone ? persona.accent : 'rgba(255,255,255,0.25)'}
                strokeWidth="1"/>
            </>
          )}
          {topShape === 'flat' && (
            <>
              <path d={`M ${-W * 0.4},${topY + D * 0.3} L ${W * 0.4},${topY - D * 0.1} L ${W * 0.4},${topY - D * 0.1 - 8} L ${-W * 0.4},${topY + D * 0.3 - 8} Z`}
                fill="rgba(255,255,255,0.1)"
                stroke="rgba(255,255,255,0.2)" strokeWidth="0.5"/>
              <line x1={W * 0.3} y1={topY - D * 0.1 - 8} x2={W * 0.3} y2={topY - D * 0.1 - 22}
                stroke={isActive ? 'var(--sn-dash-brand)' : isDone ? persona.accent : 'rgba(255,255,255,0.3)'}
                strokeWidth="1.4"/>
            </>
          )}
          {topShape === 'pediment' && (
            <>
              <path d={`M ${-W * 0.8},${topY + D * 0.6} L 0,${topY - 14} L ${W * 0.8},${topY + D * 0.6} Z`}
                fill="rgba(255,255,255,0.12)"
                stroke="rgba(255,255,255,0.35)" strokeWidth="0.8"/>
              <line x1="0" y1={topY - 14} x2="0" y2={topY - 30}
                stroke="rgba(255,255,255,0.4)" strokeWidth="1"/>
              <path d={`M 0,${topY - 28} L 8,${topY - 26} L 0,${topY - 22} Z`}
                fill={isActive ? 'var(--sn-dash-brand)' : isDone ? persona.accent : '#888'}/>
            </>
          )}
          {topShape === 'water-tower' && (
            <>
              <ellipse cx="0" cy={topY - 4} rx="12" ry="3.5"
                fill="rgba(255,255,255,0.13)" stroke="rgba(255,255,255,0.3)" strokeWidth="0.6"/>
              <rect x="-12" y={topY - 16} width="24" height="12"
                fill="rgba(255,255,255,0.1)" stroke="rgba(255,255,255,0.25)" strokeWidth="0.6"/>
              <ellipse cx="0" cy={topY - 16} rx="12" ry="3.5"
                fill="rgba(255,255,255,0.18)" stroke="rgba(255,255,255,0.35)" strokeWidth="0.6"/>
              <line x1="-9" y1={topY - 4} x2="-9" y2={topY + D * 0.4} stroke="rgba(255,255,255,0.25)" strokeWidth="0.8"/>
              <line x1="9" y1={topY - 4} x2="9" y2={topY + D * 0.4} stroke="rgba(255,255,255,0.25)" strokeWidth="0.8"/>
            </>
          )}
          {topShape === 'dome' && (
            <ellipse cx="0" cy={topY} rx={W * 0.6} ry="14"
              fill={isActive ? 'var(--sn-dash-brand)' : 'rgba(255,255,255,0.12)'}
              opacity={isActive ? 0.5 : 1}
              stroke="rgba(255,255,255,0.3)" strokeWidth="0.8"/>
          )}

          {/* Beacon — ONLY for done buildings (active uses YOU ARE HERE instead) */}
          {isDone && !isActive && (
            <circle cx="0" cy={topY - (topShape === 'spire' ? 30 : topShape === 'pediment' ? 30 : 16)}
              r="3.5" fill={persona.accent} opacity="0.9"/>
          )}

          {!isLocked && (
            <line
              x1={-W + 4} y1={-H + 6 + (-W + 4 + W) * (D / W) / 2}
              x2={-4} y2={-H + 6 + (W - 4) * (D / W) / 2}
              stroke={persona.accent} strokeWidth="2.5"
              opacity={isActive ? 1 : 0.7}
              filter={isActive ? 'url(#energyGlow)' : undefined}
              strokeLinecap="round"/>
          )}
        </g>

        {/* "YOU ARE HERE" — single clean pill, no detached dot above */}
        {isActive && (
          <g transform={`translate(0, ${youAreHereY})`}>
            <g className="active-badge-float">
              <rect x="-58" y="-12" width="116" height="24" rx="12"
                fill="var(--sn-dash-brand)"
                stroke="rgba(255,255,255,0.5)" strokeWidth="1.2"
                filter="url(#energyGlow)"
              />
              <text y="4" textAnchor="middle"
                fill="white" fontSize="11" fontWeight="800"
                letterSpacing="0.16em"
                fontFamily="DM Sans, sans-serif">
                YOU ARE HERE
              </text>
              {/* Pin tail pointing down toward building rooftop */}
              <path d="M -7,12 L 0,22 L 7,12 Z"
                fill="var(--sn-dash-brand)"
                stroke="rgba(255,255,255,0.5)" strokeWidth="1.2" strokeLinejoin="round"
              />
            </g>
          </g>
        )}

        {/* Labels */}
        <g transform={`translate(0, ${D + 30})`}>
          <text y={0} textAnchor="middle"
            fill={isActive ? 'var(--sn-dash-brand)' : isDone ? persona.accent : 'rgba(255,255,255,0.32)'}
            fontSize="12" fontWeight="800"
            letterSpacing="0.16em"
            fontFamily="DM Sans, sans-serif">
            MODULE {String(i + 1).padStart(2, '0')}
          </text>
          <text y={24} textAnchor="middle"
            fill={isLocked ? 'rgba(255,255,255,0.36)' : isActive ? 'rgba(255,255,255,0.98)' : 'rgba(255,255,255,0.88)'}
            fontSize="17" fontWeight="700"
            fontFamily="DM Sans, sans-serif">
            {moduleTitle.length > 18 ? moduleTitle.substring(0, 18) + '…' : moduleTitle}
          </text>
          <text y={44} textAnchor="middle"
            fill="rgba(255,255,255,0.42)"
            fontSize="13" fontWeight="500"
            letterSpacing="0.04em"
            fontFamily="DM Sans, sans-serif">
            {persona.name} · {(i + 1) * 25} pts
          </text>
        </g>
      </g>
    </g>
  );
}

/** Narrow walkway connecting vertical station centers (same visual language as horizontal campus path). */
const VERTICAL_ROAD_W = 11;

/** Compact buildings for sales rep home card (horizontal /hatch/learn stays at scale 1). */
const VERTICAL_BUILDING_SCALE = 0.5;

const VERTICAL_PATH_LINK = {
  yOut: Math.round(125 * VERTICAL_BUILDING_SCALE),
  yIn: Math.round(-150 * VERTICAL_BUILDING_SCALE),
} as const;

function verticalWalkwayPath(
  positions: { cx: number; cy: number }[],
  link: { yOut: number; yIn: number } = { yOut: 130, yIn: -158 },
): string {
  if (positions.length < 2) return '';
  const { yOut, yIn } = link;
  let d = '';
  for (let i = 0; i < positions.length - 1; i++) {
    const a = positions[i]!;
    const b = positions[i + 1]!;
    const x1 = a.cx;
    const y1 = a.cy + yOut;
    const x2 = b.cx;
    const y2 = b.cy + yIn;
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    if (i === 0) d += `M ${x1} ${y1} `;
    d += `Q ${mx} ${my} ${x2} ${y2} `;
  }
  return d.trim();
}

/**
 * Same facade {@link Building} tiles as `/hatch/learn` journey, stacked vertically with a narrow connecting path.
 */
export function SnakeCityVerticalPath({
  modules,
  nextModuleId,
  onBuildingClick,
  className,
  scrollMaxHeight = 'min(44vh, 400px)',
}: {
  modules: ModuleSummary[];
  nextModuleId?: string;
  onBuildingClick: (orderedIndex: number) => void;
  className?: string;
  /** Scroll clip for long courses (CSS value). */
  scrollMaxHeight?: string;
}) {
  const sorted = useMemo(
    () => [...modules].sort((a, b) => a.order_index - b.order_index),
    [modules],
  );

  const items = sorted;
  const s = VERTICAL_BUILDING_SCALE;
  const CX_MID = 190;
  const ZIG = Math.round(44 * s);
  const Y0 = 168;
  const STEP = Math.round(268 * s);

  const positions = useMemo(
    () =>
      items.map((_, i) => ({
        cx: CX_MID + (i % 2 === 0 ? -ZIG : ZIG),
        cy: Y0 + i * STEP,
      })),
    [items, ZIG, STEP, Y0, CX_MID],
  );

  const completedCount = useMemo(
    () => items.filter((m) => m.progress_status === 'completed').length,
    [items],
  );
  const overallPct = items.length ? Math.round((completedCount / items.length) * 100) : 0;

  const walkwayD = useMemo(
    () => verticalWalkwayPath(positions, VERTICAL_PATH_LINK),
    [positions],
  );
  const completedD = useMemo(() => {
    const nSeg = Math.min(completedCount, positions.length - 1);
    if (nSeg <= 0) return '';
    return verticalWalkwayPath(positions.slice(0, nSeg + 1), VERTICAL_PATH_LINK);
  }, [completedCount, positions]);

  const vbW = 360;
  const vbH = Math.max(340, (positions[positions.length - 1]?.cy ?? Y0) + Math.round(260 * s));

  if (!items.length) {
    return (
      <p className={className} style={{ fontFamily: "'DM Sans', sans-serif" }}>
        No modules yet.
      </p>
    );
  }

  return (
    <div className={className} style={{ fontFamily: "'DM Sans', sans-serif", width: '100%' }}>
      <style>{`
        @keyframes path-energy { from { stroke-dashoffset: 60; } to { stroke-dashoffset: 0; } }
        @keyframes float-badge { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
        @keyframes win-flicker { 0%,100% { opacity: 0.85; } 50% { opacity: 0.55; } }
        .campus-node-group[data-clickable="true"] { cursor: pointer; }
        .campus-bldg-lift { transition: transform .3s cubic-bezier(.175,.885,.32,1.275), filter .3s; }
        .campus-node-group[data-clickable="true"]:hover .campus-bldg-lift {
          transform: translateY(-10px);
          filter: brightness(1.15);
        }
        .active-path-energy { animation: path-energy 0.7s linear infinite; }
        .active-badge-float { animation: float-badge 2.4s ease-in-out infinite; transform-origin: center bottom; }
        .win-flicker { animation: win-flicker 2.5s ease-in-out infinite; }
      `}</style>

      <div
        style={{
          maxHeight: scrollMaxHeight,
          overflowY: 'auto',
          overflowX: 'hidden',
          scrollbarGutter: 'stable',
        }}
      >
        <svg
          viewBox={`0 0 ${vbW} ${vbH}`}
          width="100%"
          style={{ display: 'block' }}
          preserveAspectRatio="xMidYMin meet"
        >
          <SnakeCitySvgDefs />
          <rect width={vbW} height={vbH} fill="url(#cityGrid)"/>

          {walkwayD ? (
            <>
              <path
                d={walkwayD}
                stroke="rgba(0,0,0,0.55)"
                strokeWidth={VERTICAL_ROAD_W + 10}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
                style={{ filter: 'blur(12px)' }}
              />
              <path
                d={walkwayD}
                stroke="rgba(255,255,255,0.05)"
                strokeWidth={VERTICAL_ROAD_W}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
              <path
                d={walkwayD}
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
                strokeDasharray="12 8"
              />
            </>
          ) : null}

          {completedD ? (
            <g>
              <path
                d={completedD}
                stroke="var(--sn-dash-brand)"
                strokeWidth={VERTICAL_ROAD_W}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
                opacity="0.12"
                style={{ filter: 'blur(14px)' }}
              />
              <path
                d={completedD}
                stroke="var(--sn-dash-brand)"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
                filter="url(#energyGlow)"
                opacity="0.88"
              />
              <path
                className="active-path-energy"
                d={completedD}
                stroke="rgba(255,255,255,0.88)"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
                strokeDasharray="5 48"
              />
            </g>
          ) : null}

          {items.map((mod, i) => {
            const persona = PERSONAS[i % PERSONAS.length]!;
            const isDone = mod.progress_status === 'completed';
            const isActive = mod.id === nextModuleId;
            const isLocked = !isDone && !isActive;
            const pos = positions[i] ?? { cx: CX_MID, cy: Y0 + i * STEP, row: 'top' as const };
            return (
              <Building
                key={mod.id}
                i={i}
                pos={{ cx: pos.cx, cy: pos.cy, row: 'top' }}
                persona={persona}
                isDone={isDone}
                isActive={isActive}
                isLocked={isLocked}
                moduleTitle={mod.title}
                scale={VERTICAL_BUILDING_SCALE}
                onClick={() => {
                  if (!isLocked) onBuildingClick(i);
                }}
              />
            );
          })}
        </svg>
      </div>

      <div
        style={{
          marginTop: 8,
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '7px 12px',
          borderRadius: 100,
          border: '1px solid rgba(255,255,255,0.09)',
          background: 'rgba(8,12,20,0.55)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
        }}
      >
        <span
          style={{
            fontSize: 9,
            fontWeight: 800,
            letterSpacing: '.12em',
            color: 'rgba(255,255,255,0.35)',
            textTransform: 'uppercase',
            whiteSpace: 'nowrap',
          }}
        >
          Path progress
        </span>
        <div style={{ flex: 1, height: 4, background: 'rgba(255,255,255,0.07)', borderRadius: 2, overflow: 'hidden' }}>
          <div
            style={{
              height: '100%',
              width: `${overallPct}%`,
              background: 'var(--sn-dash-brand)',
              borderRadius: 2,
              transition: 'width 1s cubic-bezier(0.4,0,0.2,1)',
              boxShadow: '0 0 8px var(--sn-dash-brand)',
            }}
          />
        </div>
        <span
          style={{
            fontSize: 12,
            fontWeight: 700,
            color: 'rgba(255,255,255,0.9)',
            fontVariantNumeric: 'tabular-nums',
            whiteSpace: 'nowrap',
          }}
        >
          {completedCount}
          <span style={{ color: 'rgba(255,255,255,0.3)', fontWeight: 400 }}> / {items.length}</span>
        </span>
      </div>
    </div>
  );
}
