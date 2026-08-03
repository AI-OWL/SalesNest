'use client';

import { cn } from '@/lib/utils';

/** Stylized bust portraits M1, M10; indices 0 to 9. Uses theme-friendly accents via CSS vars where possible. */
export function PersonaPortraitSvg({
  index,
  className,
  dimmed,
}: {
  index: number;
  className?: string;
  dimmed?: boolean;
}) {
  const i = Math.min(Math.max(index, 0), 9);
  const skin = '#e0b897';
  const skinShadow = '#c99872';
  const line = '#1e293b';
  const suit = '#1e3a5f';
  const suitLight = '#2d4a6f';
  const accent = 'var(--blue, #3b82f6)';
  const gold = '#d4af37';
  const white = '#f1f5f9';

  return (
    <svg
      className={cn(className, dimmed && 'opacity-[0.48] saturate-[0.65]')}
      viewBox="0 0 80 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      {/* shoulders / torso base */}
      <path
        d="M12 88c4-18 12-28 28-28s24 10 28 28H12z"
        fill={suit}
        stroke={line}
        strokeWidth="1.1"
      />
      <path d="M22 72c6-4 14-6 18-6s12 2 18 6" stroke={suitLight} strokeWidth="1.2" strokeLinecap="round" />

      {/* neck */}
      <rect x="34" y="52" width="12" height="14" rx="2" fill={skinShadow} stroke={line} strokeWidth="1" />

      {/* face */}
      <ellipse cx="40" cy="38" rx="15" ry="17" fill={skin} stroke={line} strokeWidth="1.1" />

      {i === 0 && <ScoutExtras skin={skin} line={line} accent={accent} />}
      {i === 1 && <DiplomatExtras skin={skin} line={line} suit={suit} accent={accent} />}
      {i === 2 && <MarksmanExtras skin={skin} line={line} suit={suit} accent={accent} />}
      {i === 3 && <DetectiveExtras skin={skin} line={line} suit={suit} accent={accent} />}
      {i === 4 && <JudgeExtras skin={skin} line={line} suit={suit} white={white} accent={accent} />}
      {i === 5 && <GuardianExtras skin={skin} line={line} suit={suit} accent={accent} />}
      {i === 6 && <StrategistExtras skin={skin} line={line} suit={suit} gold={gold} accent={accent} />}
      {i === 7 && <NegotiatorExtras skin={skin} line={line} suit={suit} accent={accent} />}
      {i === 8 && <CloserExtras skin={skin} line={line} suit={suit} accent={accent} paper={white} />}
      {i === 9 && <ChampionExtras skin={skin} line={line} suit={suit} gold={gold} accent={accent} />}

      {/* default hair when not fully covered by hat , light touch */}
      {![0, 3, 4, 5, 6, 9].includes(i) && (
        <path
          d="M26 34c2-10 10-16 14-16s12 6 14 16c-4-6-10-9-14-9s-10 3-14 9z"
          fill="#3d2e24"
          stroke={line}
          strokeWidth="0.9"
        />
      )}
    </svg>
  );
}

function ScoutExtras({ skin, line, accent }: { skin: string; line: string; accent: string }) {
  return (
    <>
      <path d="M22 22c2-8 8-12 18-12s16 4 18 12l-4 8H26l-4-8z" fill="#4a7c59" stroke={line} strokeWidth="1" />
      <ellipse cx="40" cy="26" rx="22" ry="5" fill="#3d6b4a" stroke={line} strokeWidth="1" />
      <rect x="28" y="8" width="24" height="8" rx="2" fill="#3d6b4a" stroke={line} strokeWidth="0.9" />
      <circle cx="33" cy="66" r="3.5" fill={skin} stroke={line} strokeWidth="0.9" />
      <circle cx="47" cy="66" r="3.5" fill={skin} stroke={line} strokeWidth="0.9" />
      <rect x="38" y="63" width="4" height="6" rx="1" fill="#64748b" stroke={line} strokeWidth="0.8" />
      <circle cx="40" cy="40" r="2" fill="#2d2319" />
      <circle cx="48" cy="40" r="2" fill="#2d2319" />
    </>
  );
}

function DiplomatExtras({ skin, line, suit, accent }: { skin: string; line: string; suit: string; accent: string }) {
  return (
    <>
      <path d="M25 60h30v12H25z" fill={suit} stroke={line} strokeWidth="1" />
      <path d="M32 48 L40 54 L48 48 L46 56 L34 56 Z" fill={accent} stroke={line} strokeWidth="0.9" />
      <circle cx="36" cy="40" r="2" fill="#2d2319" />
      <circle cx="44" cy="40" r="2" fill="#2d2319" />
      <path d="M36 46q4 3 8 0" stroke={line} strokeWidth="1" fill="none" strokeLinecap="round" />
    </>
  );
}

function MarksmanExtras({ skin, line, suit, accent }: { skin: string; line: string; suit: string; accent: string }) {
  return (
    <>
      <path d="M28 62h24v14H28z" fill={suit} stroke={line} strokeWidth="1" />
      <circle cx="48" cy="36" r="6" fill="#1e293b" stroke={line} strokeWidth="1" />
      <circle cx="36" cy="40" r="2" fill="#2d2319" />
      <circle cx="44" cy="40" r="2" fill="#2d2319" />
      <circle cx="40" cy="72" r="7" fill="none" stroke={accent} strokeWidth="1.5" />
      <circle cx="40" cy="72" r="4" fill="none" stroke={accent} strokeWidth="1.2" />
      <circle cx="40" cy="72" r="1.5" fill={accent} />
    </>
  );
}

function DetectiveExtras({ skin, line, suit, accent }: { skin: string; line: string; suit: string; accent: string }) {
  return (
    <>
      <path d="M24 18c2-6 8-10 16-10s14 4 16 10l-2 6H26l-2-6z" fill="#2c2416" stroke={line} strokeWidth="1" />
      <ellipse cx="40" cy="22" rx="18" ry="4" fill="#1a1510" stroke={line} strokeWidth="0.9" />
      <circle cx="56" cy="44" r="7" fill="none" stroke={accent} strokeWidth="1.4" />
      <path d="M62 48l6 8" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" />
      <circle cx="36" cy="40" r="2" fill="#2d2319" />
      <circle cx="44" cy="40" r="2" fill="#2d2319" />
      <path d="M28 58h24v14H28z" fill={suit} stroke={line} strokeWidth="1" />
    </>
  );
}

function JudgeExtras({ skin, line, suit, white, accent }: { skin: string; line: string; suit: string; white: string; accent: string }) {
  return (
    <>
      <path
        d="M22 20c0-8 8-14 18-14s18 6 18 14c0 6-4 10-8 12H30c-4-2-8-6-8-12z"
        fill={white}
        stroke={line}
        strokeWidth="1"
      />
      <path d="M26 24c4 6 8 8 14 8s10-2 14-8" stroke="#cbd5e1" strokeWidth="2" fill="none" />
      <circle cx="36" cy="38" r="2" fill="#2d2319" />
      <circle cx="44" cy="38" r="2" fill="#2d2319" />
      <path d="M28 58h24v14H28z" fill="#1e1b4b" stroke={line} strokeWidth="1" />
      <line x1="40" y1="50" x2="40" y2="68" stroke={line} strokeWidth="1.2" />
      <line x1="32" y1="56" x2="48" y2="56" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="32" cy="62" r="3" fill="none" stroke={accent} strokeWidth="1" />
      <circle cx="48" cy="62" r="3" fill="none" stroke={accent} strokeWidth="1" />
    </>
  );
}

function GuardianExtras({ skin, line, suit, accent }: { skin: string; line: string; suit: string; accent: string }) {
  return (
    <>
      <path d="M28 14h24l4 12H24l4-12z" fill="#64748b" stroke={line} strokeWidth="1" />
      <path d="M30 18h20v8H30z" fill="#475569" stroke={line} strokeWidth="0.8" />
      <circle cx="36" cy="38" r="2" fill="#2d2319" />
      <circle cx="44" cy="38" r="2" fill="#2d2319" />
      <path d="M26 58h28v16H26z" fill={suit} stroke={line} strokeWidth="1" />
      <path d="M48 62h14v18H48z" fill={accent} fillOpacity="0.35" stroke={line} strokeWidth="1" />
      <path d="M52 66h6v10h-6z" fill="none" stroke={line} strokeWidth="0.9" />
    </>
  );
}

function StrategistExtras({ skin, line, suit, gold, accent }: { skin: string; line: string; suit: string; gold: string; accent: string }) {
  return (
    <>
      <path d="M32 12 L40 6 L48 12 L46 20 H34 Z" fill={gold} stroke={line} strokeWidth="0.9" />
      <path d="M36 12h8v6h-8z" fill={gold} stroke={line} strokeWidth="0.8" />
      <circle cx="36" cy="38" r="2" fill="#2d2319" />
      <circle cx="44" cy="38" r="2" fill="#2d2319" />
      <path d="M28 58h24v14H28z" fill={suit} stroke={line} strokeWidth="1" />
      <path d="M36 64 L40 72 L44 64 L42 68 H38 Z" fill={accent} stroke={line} strokeWidth="0.8" />
      <circle cx="40" cy="66" r="2.5" fill="none" stroke={line} strokeWidth="0.8" />
    </>
  );
}

function NegotiatorExtras({ skin, line, suit, accent }: { skin: string; line: string; suit: string; accent: string }) {
  return (
    <>
      <circle cx="36" cy="38" r="2" fill="#2d2319" />
      <circle cx="44" cy="38" r="2" fill="#2d2319" />
      <path d="M28 58h24v14H28z" fill={suit} stroke={line} strokeWidth="1" />
      <path
        d="M30 68c4-4 8-4 10-2s6-2 10 2"
        stroke={skin}
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M32 70c3-2 6-2 8 0s5-2 8 0"
        stroke={accent}
        strokeWidth="1.5"
        strokeLinecap="round"
        fill="none"
      />
    </>
  );
}

function CloserExtras({ skin, line, suit, accent, paper }: { skin: string; line: string; suit: string; accent: string; paper: string }) {
  return (
    <>
      <rect x="30" y="36" width="20" height="6" rx="1" fill="#0f172a" stroke={line} strokeWidth="0.9" />
      <rect x="32" y="38" width="16" height="2" rx="0.5" fill="#1e293b" />
      <path d="M28 58h24v14H28z" fill={suit} stroke={line} strokeWidth="1" />
      <rect x="46" y="52" width="12" height="16" rx="1" fill={paper} stroke={line} strokeWidth="0.9" />
      <line x1="48" y1="56" x2="56" y2="56" stroke={line} strokeWidth="0.6" />
      <line x1="48" y1="60" x2="55" y2="60" stroke={line} strokeWidth="0.6" />
      <path d="M44 60l8-4" stroke={accent} strokeWidth="1.2" strokeLinecap="round" />
    </>
  );
}

function ChampionExtras({ skin, line, suit, gold, accent }: { skin: string; line: string; suit: string; gold: string; accent: string }) {
  return (
    <>
      <path d="M30 10 L34 18 L40 12 L46 18 L50 10 L48 20 H32 Z" fill={gold} stroke={line} strokeWidth="0.9" />
      <circle cx="36" cy="38" r="2" fill="#2d2319" />
      <circle cx="44" cy="38" r="2" fill="#2d2319" />
      <path d="M26 58h28v16H26z" fill="#1e1b4b" stroke={line} strokeWidth="1" />
      <path d="M34 78 L40 52 L46 78 H34z" fill={gold} stroke={line} strokeWidth="1" />
      <rect x="37" y="48" width="6" height="8" rx="1" fill={gold} stroke={line} strokeWidth="0.8" />
      <circle cx="40" cy="46" r="3" fill={gold} stroke={line} strokeWidth="0.8" />
    </>
  );
}
