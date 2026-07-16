'use client';

/**
 * pipelineBuildings.tsx
 * 10 unique 3D building SVG components — one per sales module.
 * Each accepts variant: 'completed' | 'active' | 'locked'
 *
 * Thematic architecture:
 * 01 Company Info       → Grand corporate HQ campus (multi-wing + flagpole)
 * 02 Role & Impact      → Executive penthouse skyscraper (tallest, fully lit)
 * 03 Company ICP        → Intelligence / data centre (radar dish + target)
 * 04 Your Pitch         → Theatre / concert hall (marquee + spotlights)
 * 05 Discovery Qs       → Classical library (columns + ? pediment)
 * 06 Pain Killers       → Medical clinic (bold green cross)
 * 07 Close              → Law / signing office (columns + CLOSE plate)
 * 08 Building Rapport   → Warm café / lounge (awning + LOUNGE sign)
 * 09 Follow-up          → Post office (envelope facade + calendar)
 * 10 Conversation Arena → Stadium (tiered oval + field + floodlights)
 *
 * locked    → muted slate tones, legible on dark bg
 * active    → dashboard blue (--sn-dash-brand family), glow rings
 * completed → green-lit windows + emerald check badge
 */

import React from 'react';

export type BuildingVariant = 'completed' | 'active' | 'locked';

/** Aligned with globals `--sn-dash-brand` / completed greens */
const SN_BLUE = '#4f8ef7';
const SN_BLUE_SOFT = '#93c5fd';
const SN_BLUE_DEEP = '#2563eb';
const GREEN_LIT = '#86efac';

function tokens(v: BuildingVariant) {
  return {
    done: v === 'completed',
    act: v === 'active',
    lock: v === 'locked',
    wc: v === 'completed' ? GREEN_LIT : v === 'active' ? SN_BLUE_SOFT : '#8b9ab0',
    wo: v === 'completed' ? 0.95 : v === 'active' ? 0.85 : 0.5,
  };
}

function DoneBadge({ cx, cy }: { cx: number; cy: number }) {
  return (
    <>
      <circle cx={cx} cy={cy} r={12} fill="#15803d" />
      <circle cx={cx} cy={cy} r={12} fill="none" stroke="#4ade80" strokeWidth="1" opacity="0.55" />
      <path
        d={`M${cx - 5.5} ${cy} L${cx - 1.5} ${cy + 4.5} L${cx + 6} ${cy - 5}`}
        stroke="white"
        strokeWidth="2.2"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  );
}

function ActiveBadge({ cx, cy }: { cx: number; cy: number }) {
  return (
    <>
      <circle cx={cx} cy={cy} r={18} fill={SN_BLUE} opacity=".10" />
      <circle cx={cx} cy={cy} r={13} fill={SN_BLUE} opacity=".18" />
      <circle cx={cx} cy={cy} r={9} fill={SN_BLUE_DEEP} />
      <circle cx={cx} cy={cy} r={4.5} fill={SN_BLUE_SOFT} />
    </>
  );
}

function Shadow({ cx, cy, rx = 38 }: { cx: number; cy: number; rx?: number }) {
  return <ellipse cx={cx} cy={cy} rx={rx} ry={5} fill="#000" opacity=".32" />;
}

/* ══════════════════════════════════════════════════════════════════
   01 — Company Info
   Grand corporate HQ: wide multi-wing campus, central tower,
   flagpole, rooftop logo bar, stepped entrance plaza
══════════════════════════════════════════════════════════════════ */
export function BuildingCompanyInfo({ variant }: { variant: BuildingVariant }) {
  const { done, act, wc, wo } = tokens(variant);

  const cF  = done ? '#1e3a6e' : act ? '#1a2d5a' : '#3b4a6b';
  const cS  = done ? '#122850' : act ? '#0f1e40' : '#2c3558';
  const cT  = done ? '#2a4a80' : act ? '#1e3068' : '#4a5a88';
  const wF  = done ? '#162848' : act ? '#101e38' : '#303a58'; // wing face
  const wS  = done ? '#0e1c34' : act ? '#0a1428' : '#242e48'; // wing side

  return (
    <svg width="120" height="130" viewBox="0 0 120 130" fill="none" aria-hidden>
      {act && <ellipse cx="58" cy="68" rx="58" ry="42" fill="#4f8ef7" opacity=".06" />}
      <Shadow cx={58} cy={124} rx={46} />

      {/* ── Left wing ── */}
      <polygon points="6,112 6,52 32,52 32,112"   fill={wF} />
      <polygon points="32,52 32,112 42,104 42,60"  fill={wS} />
      <polygon points="6,52 16,44 42,44 32,52"     fill={cT} opacity=".8" />
      {[58, 70, 82, 94].map(y =>
        [10, 22].map(x => (
          <rect key={`lw${x}${y}`} x={x} y={y} width="9" height="7" rx=".5"
            fill={wc} opacity={wo * 0.8} />
        ))
      )}
      {/* Left wing side windows */}
      {[64, 76, 88].map(y => (
        <rect key={`ls${y}`} x={35} y={y} width="5" height="5" rx=".3"
          fill={wc} opacity={wo * 0.4} />
      ))}

      {/* ── Right wing ── */}
      <polygon points="76,112 76,52 102,52 102,112" fill={wF} />
      <polygon points="102,52 102,112 112,104 112,60" fill={wS} />
      <polygon points="76,52 86,44 112,44 102,52"     fill={cT} opacity=".8" />
      {[58, 70, 82, 94].map(y =>
        [80, 90].map(x => (
          <rect key={`rw${x}${y}`} x={x} y={y} width="9" height="7" rx=".5"
            fill={wc} opacity={wo * 0.8} />
        ))
      )}
      {[64, 76, 88].map(y => (
        <rect key={`rs${y}`} x={105} y={y} width="5" height="5" rx=".3"
          fill={wc} opacity={wo * 0.4} />
      ))}

      {/* ── Central tower ── */}
      <polygon points="26,112 26,16 82,16 82,112" fill={cF} />
      <polygon points="82,16 82,112 96,102 96,24"  fill={cS} />
      <polygon points="26,16 38,8 96,8 82,16"      fill={cT} />

      {/* Curtain-wall grid lines */}
      {[32, 48, 64, 80, 96].map(y => (
        <line key={`hg${y}`} x1="26" y1={y} x2="82" y2={y}
          stroke={cT} strokeWidth=".7" opacity=".5" />
      ))}
      {[44, 62].map(x => (
        <line key={`vg${x}`} x1={x} y1="16" x2={x} y2="112"
          stroke={cT} strokeWidth=".7" opacity=".4" />
      ))}

      {/* Front windows — 6 rows × 3 cols */}
      {[22, 36, 50, 64, 78].map(y =>
        [30, 46, 62].map(x => (
          <rect key={`cw${x}${y}`} x={x} y={y} width="12" height="9" rx=".5"
            fill={wc} opacity={wo} />
        ))
      )}
      {/* Side windows */}
      {[28, 44, 60, 76].map(y => (
        <rect key={`csw${y}`} x={85} y={y} width="7" height="6" rx=".3"
          fill={wc} opacity={wo * 0.45} />
      ))}

      {/* Logo band at top of tower */}
      <rect x="26" y="8" width="56" height="10" fill={cT} opacity=".6" />
      <rect x="32" y="11" width="38" height="4" rx=".5"
        fill={done ? '#38bdf8' : act ? '#93c5fd' : '#6b7a9a'} opacity=".7" />

      {/* Entrance plaza steps */}
      <rect x="36" y="108" width="34" height="4" rx="0" fill={cT} opacity=".6" />
      <rect x="40" y="104" width="26" height="4" rx="0" fill={cT} opacity=".5" />
      {/* Double doors */}
      <rect x="42" y="90" width="10" height="18" rx="1" fill={cS} />
      <rect x="56" y="90" width="10" height="18" rx="1" fill={cS} />
      <line x1="54" y1="90" x2="54" y2="108" stroke={cT} strokeWidth=".8" />

      {/* Flagpole */}
      <line x1="54" y1="8" x2="54" y2="-4" stroke="#7a9aba" strokeWidth="1.5" />
      <polygon points="54,-4 68,0 54,4"
        fill={done ? '#22c55e' : act ? '#93c5fd' : '#6b7a9a'} opacity=".85" />

      {/* Rooftop antenna */}
      <line x1="74" y1="8" x2="74" y2="1" stroke="#5a7090" strokeWidth="1.2" />
      <circle cx="74" cy="0" r="2.5"
        fill={done ? '#22c55e' : act ? '#93c5fd' : '#6b7280'} />

      {done && <DoneBadge cx={100} cy={16} />}
      {act  && <ActiveBadge cx={100} cy={16} />}
    </svg>
  );
}

/* ══════════════════════════════════════════════════════════════════
   02 — Your Role & Impact
   Prestige executive skyscraper: tallest building, diamond-faceted
   glass crown, full-height illuminated curtain wall, sky lobby
══════════════════════════════════════════════════════════════════ */
export function BuildingRoleImpact({ variant }: { variant: BuildingVariant }) {
  const { done, act, wc, wo } = tokens(variant);

  const f   = done ? '#0f2a4a' : act ? '#0a1c38' : '#2a3655';
  const s   = done ? '#091c32' : act ? '#061428' : '#1e2a44';
  const t   = done ? '#1a3a5e' : act ? '#1020488' : '#3a4a68';
  // Special highlight windows (warm) for active/done
  const wW  = done ? '#fde68a' : act ? '#fde68a' : wc;
  const wWo = done ? 0.85 : act ? 0.90 : wo;

  return (
    <svg width="110" height="148" viewBox="0 0 110 148" fill="none" aria-hidden>
      {act && (
        <>
          <ellipse cx="54" cy="80" rx="54" ry="48" fill="#4f8ef7" opacity=".06" />
          <ellipse cx="54" cy="80" rx="40" ry="36" fill="#4f8ef7" opacity=".04" />
        </>
      )}
      <Shadow cx={54} cy={143} rx={38} />

      {/* Main tower body */}
      <polygon points="18,136 18,8 72,8 72,136"   fill={f} />
      <polygon points="72,8 72,136 90,124 90,18"   fill={s} />
      <polygon points="18,8 30,0 90,0 72,8"         fill={t} />

      {/* Glass facade — dense grid */}
      {[14, 24, 34, 44, 54, 64, 74, 84, 94, 104, 114, 124].map(y =>
        [22, 36, 52].map((x, xi) => (
          <rect key={`w${x}${y}`} x={x} y={y} width="11" height="7" rx=".5"
            fill={xi === 1 && (y === 54 || y === 64) ? wW : wc}
            opacity={xi === 1 && (y === 54 || y === 64) ? wWo : wo} />
        ))
      )}

      {/* Side windows */}
      {[18, 30, 42, 54, 66, 78, 90, 102, 114].map(y => (
        <rect key={`sw${y}`} x={75} y={y} width="9" height="6" rx=".3"
          fill={wc} opacity={wo * 0.42} />
      ))}

      {/* Sky lobby band (mid-building feature) */}
      <rect x="18" y="68" width="54" height="6" fill={t} opacity=".55" />
      <rect x="22" y="70" width="46" height="2"
        fill={done ? '#38bdf8' : act ? '#93c5fd' : '#5a6a88'} opacity=".7" />

      {/* Diamond glass crown */}
      <polygon points="18,8 45,0 72,8 45,16"        fill={t} opacity=".9" />
      <polygon points="45,0 72,8 90,0 63,-8"         fill={done ? '#2a4a70' : act ? '#1e3060' : '#3a4a68'} />

      {/* Spire */}
      <rect x="43" y="-12" width="4" height="16" fill={done ? '#4a7ab0' : act ? '#6060c0' : '#5a6a88'} />
      <polygon points="40,-12 50,-12 45,-22" fill={done ? '#6ab0f5' : act ? '#93c5fd' : '#7a8aaa'} />

      {/* Entrance lobby */}
      <rect x="30" y="116" width="30" height="20" rx="1" fill={s} />
      <rect x="34" y="118" width="10" height="18" rx="0" fill={done ? '#1a4a70' : act ? '#141a50' : '#2a3a58'} opacity=".8" />
      <rect x="46" y="118" width="10" height="18" rx="0" fill={done ? '#1a4a70' : act ? '#141a50' : '#2a3a58'} opacity=".8" />

      {/* Helipad ring on top face */}
      <circle cx="60" cy="2" r="6" fill="none" stroke={done ? '#22c55e' : act ? '#93c5fd' : '#5a6a88'} strokeWidth="1" opacity=".6" />
      <line x1="57" y1="2" x2="63" y2="2" stroke={done ? '#22c55e' : act ? '#93c5fd' : '#5a6a88'} strokeWidth=".7" opacity=".6" />

      {done && <DoneBadge cx={95} cy={14} />}
      {act  && <ActiveBadge cx={95} cy={14} />}
    </svg>
  );
}

/* ══════════════════════════════════════════════════════════════════
   03 — Company ICP
   Intelligence data centre: wide low-rise, massive target/radar
   display on facade, satellite array on roof, scanning beams
══════════════════════════════════════════════════════════════════ */
export function BuildingCompanyICP({ variant }: { variant: BuildingVariant }) {
  const { done, act, wc, wo } = tokens(variant);

  const rc    = done ? '#1D9E75' : act ? '#93c5fd' : '#5a7a8a';
  const front = done ? '#16203a' : act ? '#0e1830' : '#2e3a52';
  const side  = done ? '#0e1828' : act ? '#061020' : '#222e42';
  const top   = done ? '#1e2e50' : act ? '#10204a' : '#3a4a62';
  const screenBg = done ? '#0a1428' : act ? '#080e22' : '#1a2236';

  return (
    <svg width="120" height="120" viewBox="0 0 120 120" fill="none" aria-hidden>
      {act && <ellipse cx="58" cy="65" rx="60" ry="38" fill="#4f8ef7" opacity=".07" />}
      <Shadow cx={58} cy={115} rx={46} />

      {/* Building body */}
      <polygon points="10,108 10,34 96,34 96,108" fill={front} />
      <polygon points="96,34 96,108 110,98 110,42"  fill={side} />
      <polygon points="10,34 22,24 110,24 96,34"    fill={top} />

      {/* Horizontal tech bands */}
      {[34, 52, 70, 88].map(y => (
        <line key={`hb${y}`} x1="10" y1={y} x2="96" y2={y}
          stroke={top} strokeWidth="2.5" opacity=".5" />
      ))}

      {/* Main surveillance / target display screen */}
      <rect x="18" y="40" width="64" height="54" rx="2" fill={screenBg}
        stroke={rc} strokeWidth="1" opacity=".9" />

      {/* Animated scan ring */}
      {act && (
        <ellipse cx="50" cy="67" rx="26" ry="22" fill={rc} opacity=".06" />
      )}

      {/* Target rings */}
      <circle cx="50" cy="67" r="24" fill="none" stroke={rc} strokeWidth="1" opacity=".8" />
      <circle cx="50" cy="67" r="16" fill="none" stroke={rc} strokeWidth="1.2" opacity=".85" />
      <circle cx="50" cy="67" r="9"  fill="none" stroke={rc} strokeWidth="1.2" opacity=".9" />
      <circle cx="50" cy="67" r="3.5" fill={rc} opacity=".95" />

      {/* Crosshair lines */}
      <line x1="26" y1="67" x2="44" y2="67" stroke={rc} strokeWidth=".8" opacity=".5" />
      <line x1="56" y1="67" x2="74" y2="67" stroke={rc} strokeWidth=".8" opacity=".5" />
      <line x1="50" y1="43" x2="50" y2="61" stroke={rc} strokeWidth=".8" opacity=".5" />
      <line x1="50" y1="73" x2="50" y2="91" stroke={rc} strokeWidth=".8" opacity=".5" />

      {/* Small blip dots */}
      <circle cx="38" cy="54" r="2.5" fill={rc} opacity=".85" />
      <circle cx="38" cy="54" r="5"   fill="none" stroke={rc} strokeWidth=".7" opacity=".4" />
      <circle cx="64" cy="74" r="2"   fill={rc} opacity=".6" />
      <circle cx="64" cy="74" r="4"   fill="none" stroke={rc} strokeWidth=".6" opacity=".3" />

      {/* Flanking status windows */}
      {[[82, 44], [82, 58], [82, 72], [82, 86]].map(([x, y]) => (
        <rect key={`fw${x}${y}`} x={x} y={y} width="9" height="6" rx=".5"
          fill={wc} opacity={wo} />
      ))}
      {[44, 60, 76, 92].map(y => (
        <rect key={`sw${y}`} x={113} y={y} width="5" height="5" rx=".3"
          fill={wc} opacity={wo * 0.38} />
      ))}

      {/* Satellite dish on roof */}
      <line x1="30" y1="24" x2="30" y2="10" stroke="#6a8aaa" strokeWidth="1.5" />
      <ellipse cx="30" cy="10" rx="16" ry="5" fill={done ? '#162040' : act ? '#101830' : '#283448'}
        stroke={rc} strokeWidth="1.2" />
      <ellipse cx="30" cy="9" rx="10" ry="3"
        fill={done ? '#0e1830' : act ? '#080e22' : '#1e2838'} />
      {/* Dish arm */}
      <line x1="30" y1="9" x2="36" y2="4" stroke={rc} strokeWidth="1" opacity=".7" />
      <circle cx="37" cy="3.5" r="2" fill={rc} opacity=".8" />

      {/* Second smaller dish */}
      <line x1="76" y1="24" x2="76" y2="16" stroke="#6a8aaa" strokeWidth="1.2" />
      <ellipse cx="76" cy="16" rx="10" ry="3.5"
        fill={done ? '#162040' : act ? '#101830' : '#283448'}
        stroke={rc} strokeWidth=".9" />

      {/* Door */}
      <rect x="40" y="96" width="22" height="12" rx="1" fill={side} />

      {done && <DoneBadge cx={110} cy={32} />}
      {act  && <ActiveBadge cx={110} cy={32} />}
    </svg>
  );
}

/* ══════════════════════════════════════════════════════════════════
   04 — Your Pitch
   Broadcast / advertising agency: bold art-deco facade,
   illuminated PITCH marquee, stepped crown, spotlight beams,
   large display windows on ground floor
══════════════════════════════════════════════════════════════════ */
export function BuildingYourPitch({ variant }: { variant: BuildingVariant }) {
  const { done, act, wc, wo } = tokens(variant);

  const front  = done ? '#1e1050' : act ? '#16103a' : '#2e2a4a';
  const side   = done ? '#140a3a' : act ? '#0e0a28' : '#221e38';
  const top    = done ? '#281660' : act ? '#1c1448' : '#3a3560';
  const signFg = done ? '#ecfdf5' : act ? '#bfdbfe' : '#8a8aaa';
  const signBg = done ? '#0e0820' : act ? '#0a0618' : '#1a1830';
  const beamC  = done ? '#1e1450' : act ? '#14103a' : '#282545';
  const spotC = done ? '#6ee7b7' : act ? '#93c5fd' : '#7a7898';

  return (
    <svg width="116" height="118" viewBox="0 0 116 118" fill="none" aria-hidden>
      {act && <ellipse cx="54" cy="70" rx="58" ry="38" fill="#4f8ef7" opacity=".07" />}
      <Shadow cx={54} cy={112} rx={44} />

      {/* Art-deco stepped crown */}
      <polygon points="6,46 100,46 94,30 12,30" fill={top} />
      <polygon points="14,30 96,30 90,18 20,18"  fill={done ? '#302070' : act ? '#22186a' : '#403d65'} />
      <polygon points="22,18 88,18 84,10 26,10"  fill={done ? '#382478' : act ? '#281e72' : '#484568'} />
      <polygon points="30,10 80,10 78,4 32,4"    fill={done ? '#402880' : act ? '#302478' : '#504d6e'} />

      {/* Main facade */}
      <polygon points="6,110 6,46 100,46 100,110"  fill={front} />
      <polygon points="100,46 100,110 114,100 114,54" fill={side} />

      {/* Spotlight beams from crown */}
      <polygon points="20,30 6,4 34,30"  fill={beamC} opacity=".55" />
      <polygon points="53,18 40,0 66,18" fill={beamC} opacity=".52" />
      <polygon points="86,30 72,4 100,30" fill={beamC} opacity=".48" />

      {/* Spotlight bulbs */}
      {[20, 53, 86].map((cx, i) => (
        <g key={i}>
          <circle cx={cx} cy={i === 1 ? 3 : 5} r="4.5" fill={spotC} opacity=".9" />
          {(done || act) && (
            <circle cx={cx} cy={i === 1 ? 3 : 5} r="8" fill={spotC} opacity=".18" />
          )}
        </g>
      ))}

      {/* Marquee sign — main attraction */}
      <rect x="10" y="52" width="86" height="20" rx="1.5" fill={signBg}
        stroke={done ? '#22c55e55' : act ? '#4f8ef750' : '#3a3850'} strokeWidth="1.2" />
      {/* Neon border dots */}
      {[14, 22, 30, 38, 46, 54, 62, 70, 78, 86, 88].map(x => (
        <circle key={x} cx={x} cy="57" r="1.2"
          fill={spotC} opacity={done || act ? 0.7 : 0.35} />
      ))}
      {[14, 22, 30, 38, 46, 54, 62, 70, 78, 86, 88].map(x => (
        <circle key={`b${x}`} cx={x} cy="67" r="1.2"
          fill={spotC} opacity={done || act ? 0.7 : 0.35} />
      ))}
      <text x="53" y="66" textAnchor="middle" fontSize="11"
        fill={signFg} fontFamily="serif" fontWeight="800" letterSpacing=".15em">
        PITCH
      </text>

      {/* Show-window display panels (ground floor) */}
      {[10, 42, 66].map(x => (
        <rect key={`sp${x}`} x={x} y="78" width="22" height="24" rx="1"
          fill={done ? '#140a2a' : act ? '#0e081e' : '#221e35'}
          stroke={spotC} strokeWidth=".7" opacity={done || act ? 0.65 : 0.4} />
      ))}
      {(done || act) && [10, 42, 66].map(x => (
        <rect key={`sg${x}`} x={x} y="78" width="22" height="24" rx="1"
          fill="#93c5fd" opacity=".05" />
      ))}

      {/* Upper flanking windows */}
      {[[10, 76], [88, 76]].map(([x, y]) => (
        <rect key={`uw${x}${y}`} x={x} y={y} width="14" height="6" rx=".5"
          fill={wc} opacity={wo} />
      ))}
      {[54, 68, 82, 96].map(y => (
        <rect key={`ssw${y}`} x={106} y={y} width="5" height="5" rx=".3"
          fill={wc} opacity={wo * 0.4} />
      ))}

      {done && <DoneBadge cx={108} cy={42} />}
      {act  && <ActiveBadge cx={108} cy={42} />}
    </svg>
  );
}

/* ══════════════════════════════════════════════════════════════════
   05 — Discovery Questions
   Grand classical library / consulting firm: Doric columns,
   triangular pediment with giant "?" glyph, arched windows,
   stone steps, ornamental lanterns
══════════════════════════════════════════════════════════════════ */
export function BuildingDiscovery({ variant }: { variant: BuildingVariant }) {
  const { done, act, wc, wo } = tokens(variant);

  const stone  = done ? '#3a2c14' : act ? '#2a2010' : '#4a4228';
  const dark   = done ? '#28200c' : act ? '#1a1608' : '#38341e';
  const light  = done ? '#4e3c1e' : act ? '#3a2c14' : '#5a5236';
  const colFg  = done ? '#4a3818' : act ? '#362a10' : '#524a30';
  const pedFg  = done ? '#5a4624' : act ? '#44341a' : '#605a38';
  const qColor = done ? '#86efac' : act ? '#93c5fd' : '#a09870';
  const archFg = done ? '#1e1608' : act ? '#140e04' : '#2e2a18';
  const lantern = done ? '#f5d060' : act ? '#fde68a' : '#8a8050';

  return (
    <svg width="112" height="112" viewBox="0 0 112 112" fill="none" aria-hidden>
      {act && <ellipse cx="52" cy="68" rx="56" ry="36" fill="#4f8ef7" opacity=".06" />}
      <Shadow cx={52} cy={107} rx={42} />

      {/* Roof/top face */}
      <polygon points="4,38 18,28 100,28 86,38"  fill={light} />

      {/* Pediment triangle */}
      <polygon points="4,38 50,12 96,38"    fill={pedFg} />
      <polygon points="8,37 50,16 92,37"    fill={stone} />

      {/* "?" in pediment — hero glyph */}
      <text x="50" y="35" textAnchor="middle" fontSize="16"
        fill={qColor} fontFamily="serif" fontWeight="900"
        opacity={done || act ? 0.95 : 0.75}>?</text>

      {/* Entablature / frieze band */}
      <rect x="4" y="38" width="92" height="8" fill={light} />

      {/* Main facade */}
      <polygon points="4,108 4,46 86,46 86,108" fill={stone} />
      <polygon points="86,46 86,108 100,100 100,54" fill={dark} />

      {/* Ionic columns — 5 across */}
      {[10, 24, 38, 58, 72].map(x => (
        <g key={`col${x}`}>
          {/* Capital */}
          <rect x={x - 1} y="38" width="8" height="4" rx=".5" fill={pedFg} />
          {/* Shaft */}
          <rect x={x} y="42" width="6" height="62" fill={colFg}
            stroke={light} strokeWidth=".4" />
          {/* Base */}
          <rect x={x - 2} y="104" width="10" height="4" rx=".5" fill={pedFg} />
        </g>
      ))}

      {/* Interior between columns */}
      <rect x="16" y="46" width="42" height="62" fill={dark} />
      <rect x="64" y="46" width="14" height="62" fill={dark} />

      {/* Arched windows — double */}
      {[20, 40].map(x => (
        <g key={`aw${x}`}>
          <rect x={x} y="52" width="16" height="28" rx="8" fill={archFg} />
          <rect x={x + 2} y="54" width="12" height="24" rx="6"
            fill={wc} opacity={wo * 0.55} />
        </g>
      ))}

      {/* Right section window */}
      <rect x="66" y="54" width="11" height="16" rx="1"
        fill={wc} opacity={wo * 0.7} />
      <rect x="66" y="74" width="11" height="12" rx="1"
        fill={wc} opacity={wo * 0.6} />

      {/* Side windows */}
      {[56, 72].map(y => (
        <rect key={`sw${y}`} x={88} y={y} width="8" height="6" rx=".3"
          fill={wc} opacity={wo * 0.42} />
      ))}

      {/* Entrance arch + steps */}
      <ellipse cx="46" cy="108" rx="12" ry="8" fill={dark} />
      <rect x="34" y="86" width="24" height="22" fill={dark} />
      <rect x="4"  y="106" width="92" height="4" rx="0" fill={pedFg} />
      <rect x="0"  y="110" width="100" height="4" rx="0" fill={light} opacity=".7" />

      {/* Ornamental lanterns */}
      {[10, 82].map(x => (
        <g key={`ln${x}`}>
          <line x1={x + 3} y1="38" x2={x + 3} y2="28" stroke={pedFg} strokeWidth="1.2" />
          <rect x={x} y="22" width="6" height="8" rx="2"
            fill={lantern} opacity={done || act ? 0.85 : 0.45} />
          {(done || act) && (
            <circle cx={x + 3} cy="26" r="5" fill={lantern} opacity=".2" />
          )}
        </g>
      ))}

      {done && <DoneBadge cx={102} cy={34} />}
      {act  && <ActiveBadge cx={102} cy={34} />}
    </svg>
  );
}

/* ══════════════════════════════════════════════════════════════════
   06 — Pain Killers
   Medical plaza / pharmacy: clean modernist white block,
   oversized glowing green cross, sliding glass entrance,
   ground-level pharmacy signage, ambulance bay markings
══════════════════════════════════════════════════════════════════ */
export function BuildingPainKillers({ variant }: { variant: BuildingVariant }) {
  const { done, act } = tokens(variant);

  const gc    = done ? '#22c55e' : act ? '#22c55e' : '#4b7a5e';
  const gd    = done ? '#16a34a' : act ? '#16a34a' : '#2e5a3e';
  const gl    = done ? '#86efac' : act ? '#86efac' : '#5a8a6a'; // cross highlight
  const front = done ? '#e8f5ec' : act ? '#eaf5ee' : '#3a4a46';
  const side  = done ? '#c8e8d0' : act ? '#cce8d4' : '#2a3a36';
  const top   = done ? '#d8f0de' : act ? '#daf0e2' : '#344440';
  const signBg = done ? '#ffffff' : act ? '#f0fff4' : '#2e3e3a';
  const winC  = done ? '#a7f3d0' : act ? '#a7f3d0' : '#4a6a60';
  const winO  = done ? 0.55 : act ? 0.55 : 0.45;

  return (
    <svg width="106" height="108" viewBox="0 0 106 108" fill="none" aria-hidden>
      {act && <ellipse cx="48" cy="66" rx="52" ry="34" fill="#4f8ef7" opacity=".06" />}
      <Shadow cx={48} cy={103} rx={40} />

      {/* Building body */}
      <polygon points="6,98 6,18 80,18 80,98"  fill={front} />
      <polygon points="80,18 80,98 96,88 96,26" fill={side} />
      <polygon points="6,18 18,10 96,10 80,18"  fill={top} />

      {/* Clean horizontal bands */}
      {[18, 38, 58, 78].map(y => (
        <line key={`band${y}`} x1="6" y1={y} x2="80" y2={y}
          stroke={done ? '#c0e8ca' : act ? '#c4e8cc' : '#2e3e3a'} strokeWidth="1.5" opacity=".6" />
      ))}

      {/* Oversized cross — vertical bar */}
      <rect x="34" y="22" width="18" height="64" rx="3"
        fill={gd} />
      {/* Oversized cross — horizontal bar */}
      <rect x="12" y="42" width="56" height="18" rx="3"
        fill={gd} />
      {/* Cross highlight layer */}
      <rect x="38" y="24" width="10" height="60" rx="2" fill={gl} opacity=".7" />
      <rect x="14" y="46" width="52" height="10" rx="2" fill={gl} opacity=".7" />
      {/* Cross inner glow */}
      {(done || act) && (
        <>
          <rect x="36" y="26" width="14" height="56" rx="2" fill={gc} opacity=".25" />
          <rect x="16" y="44" width="48" height="14" rx="2" fill={gc} opacity=".25" />
        </>
      )}

      {/* Flanking windows */}
      {[[8, 22], [68, 22], [8, 64], [68, 64]].map(([x, y]) => (
        <rect key={`fw${x}${y}`} x={x} y={y} width="11" height="9" rx=".5"
          fill={winC} opacity={winO} />
      ))}

      {/* Side windows */}
      {[28, 44, 60, 76].map(y => (
        <rect key={`sw${y}`} x={83} y={y} width="8" height="6" rx=".3"
          fill={winC} opacity={winO * 0.55} />
      ))}

      {/* Entrance canopy */}
      <rect x="22" y="82" width="34" height="4" rx="1" fill={gc} opacity=".8" />
      {/* Sliding doors */}
      <rect x="24" y="86" width="13" height="12" rx=".5" fill={done ? '#c0e8ca' : act ? '#c4e8cc' : '#3a4e48'} opacity=".6" />
      <rect x="39" y="86" width="13" height="12" rx=".5" fill={done ? '#c0e8ca' : act ? '#c4e8cc' : '#3a4e48'} opacity=".6" />
      <line x1="37" y1="86" x2="37" y2="98" stroke={gc} strokeWidth=".8" opacity=".7" />

      {/* Rx pharmacy sign */}
      <rect x="26" y="75" width="28" height="8" rx="1" fill={signBg} opacity=".9" />
      <text x="40" y="81.5" textAnchor="middle" fontSize="6"
        fill={gc} fontFamily="monospace" fontWeight="800" letterSpacing=".1em">PHARMACY</text>

      {/* Ambulance bay ground marking */}
      {[24, 32, 40].map(x => (
        <line key={`bay${x}`} x1={x} y1="100" x2={x} y2="104"
          stroke={gc} strokeWidth="1.8" opacity=".5" />
      ))}

      {done && <DoneBadge cx={96} cy={18} />}
      {act  && <ActiveBadge cx={96} cy={18} />}
    </svg>
  );
}

/* ══════════════════════════════════════════════════════════════════
   07 — Close
   Law office / deal-signing chamber: classical civic building,
   imposing columns, "CLOSE" brass nameplate, double doors,
   sealed/official aesthetic
══════════════════════════════════════════════════════════════════ */
export function BuildingClose({ variant }: { variant: BuildingVariant }) {
  const { done, act, wc, wo } = tokens(variant);

  const stone  = done ? '#3a2e10' : act ? '#28200c' : '#3e3a22';
  const dark   = done ? '#241e08' : act ? '#181408' : '#302c1a';
  const light  = done ? '#4e4018' : act ? '#3a2e10' : '#504c30';
  const colC   = done ? '#5a4820' : act ? '#443618' : '#605a36';
  const plateC = done ? '#f5d060' : act ? '#fbbf24' : '#8a8460';
  const plateBg = done ? '#221a06' : act ? '#181206' : '#2e2c18';
  const sealC = done ? '#6ee7b7' : act ? '#93c5fd' : '#7a7860';

  return (
    <svg width="112" height="114" viewBox="0 0 112 114" fill="none" aria-hidden>
      {act && <ellipse cx="54" cy="70" rx="56" ry="36" fill="#4f8ef7" opacity=".05" />}
      <Shadow cx={54} cy={108} rx={44} />

      {/* Top/roof face */}
      <polygon points="8,34 22,24 100,24 86,34" fill={light} />

      {/* Pediment */}
      <polygon points="8,34 47,10 86,34"  fill={done ? '#4a3c18' : act ? '#36280e' : '#504c2e'} />
      <polygon points="12,33 47,14 82,33" fill={stone} />

      {/* Official seal in pediment */}
      <circle cx="47" cy="27" r="8" fill={dark}
        stroke={sealC} strokeWidth=".8" opacity=".8" />
      <text x="47" y="31" textAnchor="middle" fontSize="9"
        fill={sealC} fontFamily="serif" fontWeight="700" opacity=".9">⚖</text>

      {/* Entablature */}
      <rect x="8" y="34" width="78" height="10" fill={light} />
      <line x1="8" y1="42" x2="86" y2="42" stroke={colC} strokeWidth="1" opacity=".5" />

      {/* Main facade */}
      <polygon points="8,108 8,44 86,44 86,108" fill={stone} />
      <polygon points="86,44 86,108 100,100 100,52" fill={dark} />

      {/* Imposing columns — 5 */}
      {[12, 24, 36, 60, 72].map(x => (
        <g key={`c${x}`}>
          <rect x={x - 2} y="34" width="10" height="5" rx=".5" fill={colC} />
          <rect x={x} y="39" width="6" height="67" fill={colC}
            stroke={light} strokeWidth=".4" />
          <rect x={x - 3} y="106" width="12" height="4" rx=".5" fill={colC} />
        </g>
      ))}

      {/* Interior wall */}
      <rect x="18" y="44" width="42" height="64" fill={dark} />
      <rect x="66" y="44" width="16" height="64" fill={dark} />

      {/* Windows — tall formal */}
      {[[20, 50], [36, 50], [20, 72], [36, 72], [68, 52], [68, 70]].map(([x, y]) => (
        <rect key={`w${x}${y}`} x={x} y={y} width="11" height="16" rx=".5"
          fill={wc} opacity={wo} />
      ))}
      {[52, 68, 84].map(y => (
        <rect key={`sw${y}`} x={88} y={y} width="8" height="6" rx=".3"
          fill={wc} opacity={wo * 0.4} />
      ))}

      {/* "CLOSE" brass nameplate */}
      <rect x="24" y="84" width="38" height="11" rx="1" fill={plateBg}
        stroke={done ? '#f5d06060' : act ? '#fbbf2450' : '#4a4830'} strokeWidth=".8" />
      <text x="43" y="92" textAnchor="middle" fontSize="6"
        fill={plateC} fontFamily="monospace" fontWeight="700" letterSpacing=".12em">CLOSE</text>

      {/* Grand double doors */}
      <rect x="28" y="90" width="14" height="18" rx="1" fill={dark}
        stroke={colC} strokeWidth=".5" />
      <rect x="44" y="90" width="14" height="18" rx="1" fill={dark}
        stroke={colC} strokeWidth=".5" />
      <line x1="42" y1="90" x2="42" y2="108" stroke={light} strokeWidth=".8" />
      {/* Door handles */}
      <circle cx="40" cy="100" r="1.5" fill={plateC} opacity=".8" />
      <circle cx="46" cy="100" r="1.5" fill={plateC} opacity=".8" />

      {done && <DoneBadge cx={100} cy={32} />}
      {act  && <ActiveBadge cx={100} cy={32} />}
    </svg>
  );
}

/* ══════════════════════════════════════════════════════════════════
   08 — Building Rapport
   Warm café / members lounge: welcoming brick-warm facade,
   striped awning, LOUNGE neon sign, bay windows with warm glow,
   sidewalk planters, inviting entrance
══════════════════════════════════════════════════════════════════ */
export function BuildingRapport({ variant }: { variant: BuildingVariant }) {
  const { done, act, wc, wo } = tokens(variant);

  const brick  = done ? '#6b3018' : act ? '#5a2810' : '#5a4028';
  const mortar = done ? '#3e1e0e' : act ? '#321808' : '#3e3020';
  const warm   = done ? '#8c3a18' : act ? '#7a3210' : '#684830';
  const awCol1 = done ? '#8c3010' : act ? '#7a2c0a' : '#5a4828';
  const awCol2 = done ? '#f5d060' : act ? '#fbbf24' : '#786848';
  const neonC  = done ? '#fb923c' : act ? '#fb923c' : '#9a7848';
  const neonBg = done ? '#1e0e02' : act ? '#180c02' : '#28201a';
  const glowC  = done ? '#fb923c' : act ? '#fb923c' : '#7a5830';

  return (
    <svg width="114" height="112" viewBox="0 0 114 112" fill="none" aria-hidden>
      {act && (
        <ellipse cx="54" cy="72" rx="56" ry="36" fill="#fb923c" opacity=".07" />
      )}
      <Shadow cx={54} cy={107} rx={44} />

      {/* Top/roof face */}
      <polygon points="8,36 22,28 102,28 88,36"  fill={warm} />

      {/* Brick facade — main body */}
      <polygon points="8,106 8,36 88,36 88,106" fill={brick} />
      <polygon points="88,36 88,106 104,98 104,44" fill={mortar} />

      {/* Brick coursing lines */}
      {[46, 56, 66, 76, 86, 96].map((y, i) => (
        <g key={y}>
          <line x1="8" y1={y} x2="88" y2={y} stroke={mortar} strokeWidth="1.2" opacity=".5" />
          {/* Staggered vertical mortar joints */}
          {[22, 44, 66].map(x => (
            <line key={`v${x}${y}`} x1={x + (i % 2) * 11} y1={y} x2={x + (i % 2) * 11} y2={y + 10}
              stroke={mortar} strokeWidth=".8" opacity=".35" />
          ))}
        </g>
      ))}

      {/* Awning — striped */}
      <polygon points="8,54 88,54 90,46 6,46" fill={awCol1} />
      {/* Awning stripes */}
      {[14, 26, 38, 50, 62, 74].map(x => (
        <line key={`as${x}`} x1={x} y1="46" x2={x - 2} y2="54"
          stroke={awCol2} strokeWidth="5" opacity=".55" />
      ))}
      {/* Awning scallop edge */}
      {[10, 22, 34, 46, 58, 70, 82].map(cx => (
        <path key={`sc${cx}`} d={`M${cx},54 Q${cx + 6},60 ${cx + 12},54`}
          fill={awCol1} stroke={awCol2} strokeWidth=".6" opacity=".7" />
      ))}

      {/* LOUNGE neon sign */}
      <rect x="18" y="36" width="58" height="14" rx="2" fill={neonBg}
        stroke={done ? '#fb923c40' : act ? '#fb923c35' : '#5a4828'} strokeWidth=".8" />
      {(done || act) && (
        <rect x="19" y="37" width="56" height="12" rx="1.5" fill={neonC} opacity=".08" />
      )}
      <text x="47" y="46" textAnchor="middle" fontSize="8"
        fill={neonC} fontFamily="sans-serif" fontWeight="800" letterSpacing=".12em">LOUNGE</text>

      {/* Bay windows — large with warm glow */}
      {[10, 36, 62].map(x => (
        <g key={`bw${x}`}>
          {/* Window frame */}
          <rect x={x} y="58" width="22" height="28" rx="1" fill={mortar} />
          {/* Glass */}
          <rect x={x + 2} y="60" width="18" height="24" rx=".5"
            fill={done ? '#1e0e02' : act ? '#180c02' : '#2a2018'}
            stroke={glowC} strokeWidth=".6" opacity={done || act ? 0.7 : 0.45} />
          {/* Warm light bloom */}
          {(done || act) && (
            <rect x={x + 2} y="60" width="18" height="24" rx=".5"
              fill={glowC} opacity=".12" />
          )}
          {/* Window divider */}
          <line x1={x + 11} y1="60" x2={x + 11} y2="84"
            stroke={glowC} strokeWidth=".6" opacity=".5" />
          <line x1={x + 2} y1="72" x2={x + 20} y2="72"
            stroke={glowC} strokeWidth=".6" opacity=".4" />
        </g>
      ))}

      {/* Upper windows */}
      {[10, 34, 60, 76].map(x => (
        <rect key={`up${x}`} x={x} y="38" width="16" height="8" rx=".5"
          fill={wc} opacity={wo * 0.7} />
      ))}
      {[48, 64, 80].map(y => (
        <rect key={`sw${y}`} x={91} y={y} width="9" height="7" rx=".3"
          fill={wc} opacity={wo * 0.38} />
      ))}

      {/* Entrance door — arched warm */}
      <ellipse cx="47" cy="106" rx="10" ry="6" fill={mortar} />
      <rect x="37" y="88" width="20" height="18" fill={mortar} />

      {/* Sidewalk planters */}
      <rect x="8"  y="102" width="8" height="6" rx="1" fill={done ? '#16501a' : act ? '#16501a' : '#304228'} />
      <rect x="78" y="102" width="8" height="6" rx="1" fill={done ? '#16501a' : act ? '#16501a' : '#304228'} />
      {/* Shrub tops */}
      <ellipse cx="12" cy="101" rx="5" ry="4"
        fill={done ? '#22c55e' : act ? '#22c55e' : '#4a6a3a'} opacity=".8" />
      <ellipse cx="82" cy="101" rx="5" ry="4"
        fill={done ? '#22c55e' : act ? '#22c55e' : '#4a6a3a'} opacity=".8" />

      {done && <DoneBadge cx={100} cy={34} />}
      {act  && <ActiveBadge cx={100} cy={34} />}
    </svg>
  );
}

/* ══════════════════════════════════════════════════════════════════
   09 — Follow-Up
   Post office / mail hub: civic neoclassical block, giant
   envelope mosaic on facade, notification badge, calendar widget,
   letterbox slot, antenna with signal indicator
══════════════════════════════════════════════════════════════════ */
export function BuildingFollowup({ variant }: { variant: BuildingVariant }) {
  const { done, act, wc, wo } = tokens(variant);

  const navy   = done ? '#0a1c34' : act ? '#081828' : '#243248';
  const navyS  = done ? '#061420' : act ? '#040e1a' : '#1c2638';
  const navyT  = done ? '#102436' : act ? '#0c1c2e' : '#2e3e52';
  const envC   = done ? '#38bdf8' : act ? '#38bdf8' : '#4a6a88';
  const envBg  = done ? '#0e2440' : act ? '#0a1c34' : '#1e2e44';
  const badgeC = done ? '#22c55e' : act ? '#22c55e' : '#4a6a58';

  return (
    <svg width="110" height="112" viewBox="0 0 110 112" fill="none" aria-hidden>
      {act && <ellipse cx="52" cy="68" rx="54" ry="36" fill="#4f8ef7" opacity=".06" />}
      <Shadow cx={52} cy={107} rx={42} />

      {/* Building body */}
      <polygon points="8,102 8,24 84,24 84,102" fill={navy} />
      <polygon points="84,24 84,102 100,92 100,32"  fill={navyS} />
      <polygon points="8,24 20,16 100,16 84,24"     fill={navyT} />

      {/* Facade pilaster lines */}
      {[8, 36, 64, 84].map(x => (
        <line key={`pil${x}`} x1={x} y1="24" x2={x} y2="102"
          stroke={navyT} strokeWidth="2" opacity=".4" />
      ))}
      <line x1="8" y1="44" x2="84" y2="44" stroke={navyT} strokeWidth="2" opacity=".4" />

      {/* Large envelope on facade — hero element */}
      <rect x="16" y="50" width="58" height="40" rx="2"
        fill={envBg}
        stroke={envC} strokeWidth="1.4" opacity=".95" />
      {/* Envelope flap (V shape) */}
      <polyline points="16,50 45,72 74,50"
        fill="none" stroke={envC} strokeWidth="1.6" opacity={done || act ? 0.8 : 0.55} />
      {/* Envelope bottom-left to center */}
      <line x1="16" y1="90" x2="36" y2="72" stroke={envC} strokeWidth=".9" opacity={done || act ? 0.5 : 0.35} />
      {/* Envelope bottom-right to center */}
      <line x1="74" y1="90" x2="54" y2="72" stroke={envC} strokeWidth=".9" opacity={done || act ? 0.5 : 0.35} />

      {/* Notification badge — "3 unread" */}
      <circle cx="76" cy="49" r="8" fill={badgeC} opacity={done || act ? 0.92 : 0.55} />
      {(done || act) && (
        <circle cx="76" cy="49" r="12" fill={badgeC} opacity=".18" />
      )}
      <text x="76" y="53" textAnchor="middle" fontSize="8"
        fill="white" fontWeight="800" fontFamily="sans-serif">3</text>

      {/* Corner windows */}
      {[[10, 28], [68, 28], [10, 94], [68, 94]].map(([x, y]) => (
        <rect key={`cw${x}${y}`} x={x} y={y} width="11" height="8" rx=".5"
          fill={wc} opacity={wo} />
      ))}
      {[32, 48, 64, 80].map(y => (
        <rect key={`sw${y}`} x={87} y={y} width="8" height="5" rx=".3"
          fill={wc} opacity={wo * 0.42} />
      ))}

      {/* Desktop calendar widget — left side */}
      <rect x="10" y="94" width="22" height="18" rx="1"
        fill={navyS} stroke={envC} strokeWidth=".6" opacity=".8" />
      <rect x="10" y="94" width="22" height="6" rx="1"
        fill={done ? '#1e4a68' : act ? '#1a4060' : '#2e4460'} />
      <text x="21" y="99.5" textAnchor="middle" fontSize="4.5"
        fill={envC} fontFamily="sans-serif" opacity=".8">FOLLOW UP</text>
      {[102, 106].map((y, i) => (
        <line key={`cal${y}`} x1="13" y1={y} x2="28" y2={y}
          stroke={envC} strokeWidth=".6" opacity={.45 - i * .1} />
      ))}

      {/* Letterbox slot */}
      <rect x="62" y="97" width="18" height="4" rx="1.5"
        fill={envC} opacity={done || act ? 0.65 : 0.45} />

      {/* Door */}
      <rect x="38" y="94" width="16" height="8" rx="1" fill={navyS} />

      {/* Rooftop antenna + signal */}
      <rect x="48" y="16" width="7" height="12" rx="1" fill={navyT} />
      <line x1="51.5" y1="16" x2="51.5" y2="8"  stroke="#4a6a8a" strokeWidth="1.4" />
      <rect x="46"   y="4"  width="11" height="6" rx=".5"
        fill={navyT} stroke="#4a6a8a" strokeWidth=".5" />
      {/* Signal arcs */}
      {(done || act) && (
        <>
          <path d="M60,7 Q65,5 65,10" fill="none" stroke={envC} strokeWidth="1.1" opacity=".7" strokeLinecap="round"/>
          <path d="M63,4 Q70,2 70,11" fill="none" stroke={envC} strokeWidth=".9" opacity=".5" strokeLinecap="round"/>
        </>
      )}

      {done && <DoneBadge cx={100} cy={24} />}
      {act  && <ActiveBadge cx={100} cy={24} />}
    </svg>
  );
}

/* ══════════════════════════════════════════════════════════════════
   10 — Conversation Arena
   Sales colosseum / stadium: tiered oval grandstand,
   pitch-green field with lines, floodlight masts, seating rows,
   entrance arches, scoreboard
══════════════════════════════════════════════════════════════════ */
export function BuildingArena({ variant }: { variant: BuildingVariant }) {
  const { done, act } = tokens(variant);

  const amber    = done ? '#f59e0b' : act ? '#f59e0b' : '#7a6840';
  const amberO   = done ? 0.88 : act ? 0.78 : 0.50;
  const fieldC   = done ? '#15803d' : act ? '#15803d' : '#2a4a2e';
  const fieldL   = done ? '#166534' : act ? '#166534' : '#243e28';
  const lineC    = done ? '#22c55e' : act ? '#22c55e' : '#3a6a42';
  const lightC   = done ? '#fbbf24' : act ? '#fbbf24' : '#6a6038';
  const tier1    = done ? '#2a1e0a' : act ? '#221806' : '#38342a';
  const tier2    = done ? '#1e1606' : act ? '#181004' : '#2c2820';
  const tier3    = done ? '#161004' : act ? '#120e04' : '#22201a';
  const archC    = done ? '#140e02' : act ? '#0e0a02' : '#1e1c16';
  const scoreBg  = done ? '#0a0e02' : act ? '#080c02' : '#181812';
  const scoreC   = done ? '#f59e0b' : act ? '#f59e0b' : '#5a5030';

  return (
    <svg width="135" height="114" viewBox="0 0 135 114" fill="none" aria-hidden>
      {act && (
        <ellipse cx="67" cy="68" rx="66" ry="38" fill="#f59e0b" opacity=".05" />
      )}
      <Shadow cx={67} cy={109} rx={60} />

      {/* Outer tier — largest oval */}
      <ellipse cx="67" cy="82" rx="60" ry="22"
        fill={tier1} stroke={done ? '#38280e' : act ? '#301e0a' : '#48442e'} strokeWidth="1" />

      {/* Second tier */}
      <ellipse cx="67" cy="72" rx="54" ry="20"
        fill={tier2} stroke={done ? '#2e1e0a' : act ? '#261808' : '#3e3a28'} strokeWidth="1" />

      {/* Third tier */}
      <ellipse cx="67" cy="62" rx="46" ry="18"
        fill={tier3} stroke={done ? '#261808' : act ? '#201408' : '#343020'} strokeWidth="1" />

      {/* Inner bowl rim */}
      <ellipse cx="67" cy="53" rx="36" ry="13"
        fill={done ? '#1a2a0e' : act ? '#182808' : '#222e18'}
        stroke={lineC} strokeWidth="1.5" />

      {/* Playing field — striped */}
      <ellipse cx="67" cy="50" rx="30" ry="11" fill={fieldC} />
      {/* Field stripes */}
      {[-18, -6, 6, 18].map(dx => (
        <ellipse key={`fs${dx}`} cx={67 + dx} cy="50" rx="6" ry="11"
          fill={fieldL} opacity=".5" />
      ))}

      {/* Field markings */}
      <ellipse cx="67" cy="50" rx="18" ry="7"
        fill="none" stroke={lineC} strokeWidth=".8" opacity=".7" />
      <ellipse cx="67" cy="50" rx="9" ry="4"
        fill="none" stroke={lineC} strokeWidth=".7" opacity=".75" />
      <circle cx="67" cy="50" r="2" fill={lineC} opacity=".85" />
      <line x1="67" y1="43" x2="67" y2="57"
        stroke={lineC} strokeWidth=".7" opacity=".55" />
      <line x1="37" y1="50" x2="97" y2="50"
        stroke={lineC} strokeWidth=".7" opacity=".55" />

      {/* Floodlight masts */}
      {[10, 124].map((x, i) => (
        <g key={`fl${i}`}>
          <line x1={x} y1="58" x2={x} y2="22"
            stroke={done ? '#3a2e18' : act ? '#302616' : '#4a4430'} strokeWidth="3" />
          {/* Light bar */}
          <rect x={x - 8} y="18" width="16" height="6" rx="1"
            fill={done ? '#2a2010' : act ? '#221a0c' : '#3a3428'} />
          {/* Light bulbs */}
          {[-4, 0, 4].map(dx => (
            <circle key={dx} cx={x + dx} cy="21" r="2.5"
              fill={lightC} opacity={done || act ? 0.92 : 0.5} />
          ))}
          {/* Light glow */}
          {(done || act) && (
            <ellipse cx={x} cy="28" rx="18" ry="8" fill={lightC} opacity=".08" />
          )}
        </g>
      ))}

      {/* Seating rows — coloured dots */}
      {[82, 72, 62].map((cy, ti) =>
        [-38, -26, -14, -2, 10, 22, 34].map(dx => (
          <circle key={`seat${cy}${dx}`} cx={67 + dx} cy={cy} r="2.8"
            fill={amber} opacity={amberO * (0.95 - ti * 0.18)} />
        ))
      )}

      {/* Entrance arches — bottom row */}
      {[22, 42, 62, 82, 102].map(x => (
        <ellipse key={`arch${x}`} cx={x} cy="93" rx="8" ry="6"
          fill={archC} opacity=".88" />
      ))}

      {/* Scoreboard */}
      <rect x="50" y="22" width="36" height="18" rx="2" fill={scoreBg}
        stroke={scoreC} strokeWidth=".8" opacity=".9" />
      <text x="68" y="30" textAnchor="middle" fontSize="5.5"
        fill={scoreC} fontFamily="monospace" letterSpacing=".08em">ARENA</text>
      {/* Score digits */}
      <text x="60" y="37" textAnchor="middle" fontSize="7"
        fill={done ? '#22c55e' : act ? '#22c55e' : '#4a5840'} fontFamily="monospace" fontWeight="700">0</text>
      <text x="68" y="37" textAnchor="middle" fontSize="5"
        fill={scoreC} fontFamily="monospace">:</text>
      <text x="76" y="37" textAnchor="middle" fontSize="7"
        fill={done ? '#ef4444' : act ? '#ef4444' : '#583838'} fontFamily="monospace" fontWeight="700">0</text>

      {done && <DoneBadge cx={122} cy={38} />}
      {act  && <ActiveBadge cx={122} cy={38} />}
    </svg>
  );
}

/* ══════════════════════════════════════════════════════════════════
   EXPORT MAP
══════════════════════════════════════════════════════════════════ */
export const SALES_BUILDINGS: React.FC<{ variant: BuildingVariant }>[] = [
  BuildingCompanyInfo,   // 0 — Company Info
  BuildingRoleImpact,    // 1 — Your Role & Impact
  BuildingCompanyICP,    // 2 — Company ICP
  BuildingYourPitch,     // 3 — Your Pitch
  BuildingDiscovery,     // 4 — Discovery Questions
  BuildingPainKillers,   // 5 — Pain Killers
  BuildingClose,         // 6 — Close
  BuildingRapport,       // 7 — Building Rapport
  BuildingFollowup,      // 8 — Follow-Up
  BuildingArena,         // 9 — Conversation Arena
];

export function getSalesBuilding(
  index: number
): React.FC<{ variant: BuildingVariant }> {
  const n = SALES_BUILDINGS.length;
  if (n <= 0) return BuildingCompanyInfo;
  const idx = ((Math.max(0, Math.floor(index)) % n) + n) % n;
  return SALES_BUILDINGS[idx] ?? BuildingCompanyInfo;
}

export function IsometricBuilding({
  variant,
  size = 120,
  index = 0,
}: {
  variant: BuildingVariant;
  size?: number;
  index?: number;
}) {
  const Building = getSalesBuilding(index);
  return (
    <div
      style={{
        width: size,
        height: size,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Building variant={variant} />
    </div>
  );
}