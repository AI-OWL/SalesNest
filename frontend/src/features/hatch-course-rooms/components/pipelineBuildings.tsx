'use client';

/**
 * pipelineBuildings.tsx
 * 10 unique 3D building SVG components — one per sales module.
 * Each accepts variant: 'completed' | 'active' | 'locked'
 *
 * locked  → visible slate/grey tones (NOT near-black — must be legible on dark bg)
 * active  → purple/violet accent, glowing badge
 * completed → gold windows, green/teal accents, filled checkmark badge
 */

export type BuildingVariant = 'completed' | 'active' | 'locked';

function tokens(v: BuildingVariant) {
  return {
    done: v === 'completed',
    act:  v === 'active',
    lock: v === 'locked',
    // window fill
    wc: v === 'completed' ? '#f5d060' : v === 'active' ? '#c4b5fd' : '#6b7280',
    // window opacity
    wo: v === 'completed' ? 0.95 : v === 'active' ? 0.80 : 0.55,
  };
}

function DoneBadge({ cx, cy }: { cx: number; cy: number }) {
  return (
    <>
      <circle cx={cx} cy={cy} r={11} fill="#6d28d9" />
      <path
        d={`M${cx - 5} ${cy} L${cx - 1.5} ${cy + 4} L${cx + 5.5} ${cy - 4.5}`}
        stroke="white" strokeWidth="2" fill="none"
        strokeLinecap="round" strokeLinejoin="round"
      />
    </>
  );
}

function ActiveBadge({ cx, cy }: { cx: number; cy: number }) {
  return (
    <>
      <circle cx={cx} cy={cy} r={13} fill="#7c3aed" opacity=".18" />
      <circle cx={cx} cy={cy} r={9}  fill="#6d28d9" />
      <circle cx={cx} cy={cy} r={4}  fill="#a78bfa" />
    </>
  );
}

/* ─── Shared: ground shadow ellipse ─── */
function Shadow({ cx, cy, rx = 36 }: { cx: number; cy: number; rx?: number }) {
  return <ellipse cx={cx} cy={cy} rx={rx} ry={5} fill="#000" opacity=".35" />;
}

/* ══════════════════════════════════════════════════════════════════
   01 — Company Info   Glass curtain-wall HQ tower
══════════════════════════════════════════════════════════════════ */
export function BuildingCompanyInfo({ variant }: { variant: BuildingVariant }) {
  const { done, act, wc, wo } = tokens(variant);

  const front = done ? '#1e3a6e' : act ? '#1a2d5a' : '#3b4663';
  const side  = done ? '#122850' : act ? '#0f1e40' : '#2c3452';
  const top   = done ? '#2a4a80' : act ? '#1e3068' : '#4a5578';

  const windowRows = [26, 40, 54, 68, 82];
  const windowCols = [24, 42, 60];

  return (
    <svg width="110" height="128" viewBox="0 0 110 128" fill="none" aria-hidden>
      <Shadow cx={56} cy={122} rx={38} />
      {/* body */}
      <polygon points="20,116 20,22 74,22 74,116" fill={front} />
      <polygon points="74,22 74,116 92,107 92,31"  fill={side} />
      <polygon points="20,22 36,13 92,13 74,22"    fill={top} />
      {/* curtain-wall grid */}
      {[36, 50, 64, 78, 92].map(y => (
        <line key={y} x1="20" y1={y} x2="74" y2={y} stroke={top} strokeWidth=".8" opacity=".6" />
      ))}
      {[38, 56].map(x => (
        <line key={x} x1={x} y1="22" x2={x} y2="116" stroke={top} strokeWidth=".8" opacity=".5" />
      ))}
      {/* front windows */}
      {windowRows.map(y =>
        windowCols.map(x => (
          <rect key={`${x}${y}`} x={x} y={y} width="14" height="9" rx=".5"
            fill={wc} opacity={wo} />
        ))
      )}
      {/* side windows */}
      {[36, 50, 64, 78].map(y => (
        <rect key={y} x="77" y={y} width="9" height="7" rx=".3"
          fill={wc} opacity={wo * 0.5} />
      ))}
      {/* door */}
      <rect x="35" y="100" width="20" height="16" rx="1" fill={side} />
      {/* roof plant box */}
      <rect x="38" y="13" width="14" height="10" rx="1" fill={front} stroke={top} strokeWidth=".5" />
      {/* antenna */}
      <line x1="45" y1="13" x2="45" y2="4" stroke="#7a9aba" strokeWidth="1.5" />
      <circle cx="45" cy="3" r="3"
        fill={done ? '#7c3aed' : act ? '#a78bfa' : '#9ca3af'} />
      {done && <DoneBadge cx={90} cy={20} />}
      {act  && <ActiveBadge cx={90} cy={20} />}
    </svg>
  );
}

/* ══════════════════════════════════════════════════════════════════
   02 — Your Role & Impact   Twin towers + sky-bridge + flag
══════════════════════════════════════════════════════════════════ */
export function BuildingRoleImpact({ variant }: { variant: BuildingVariant }) {
  const { done, act, wc, wo } = tokens(variant);

  const lf = done ? '#163050' : act ? '#0e1c44' : '#374060';
  const ls = done ? '#0e2040' : act ? '#091228' : '#2a3050';
  const lt = done ? '#1e4068' : act ? '#142050' : '#4a5578';
  const rf = done ? '#1e3a6e' : act ? '#1a2d5a' : '#3b4663';
  const rs = done ? '#122850' : act ? '#0f1e40' : '#2c3452';
  const rt = done ? '#2a4a80' : act ? '#1e3068' : '#4a5578';
  const bridgeFill = done ? '#1a3560' : act ? '#101c3c' : '#333d58';

  return (
    <svg width="110" height="132" viewBox="0 0 110 132" fill="none" aria-hidden>
      <Shadow cx={54} cy={127} rx={42} />
      {/* left tower */}
      <polygon points="8,122 8,30 38,30 38,122" fill={lf} />
      <polygon points="38,30 38,122 48,115 48,38"  fill={ls} />
      <polygon points="8,30 18,22 48,22 38,30"     fill={lt} />
      {[36, 48, 60, 72, 84, 96].map(y =>
        [11, 23].map(x => (
          <rect key={`l${x}${y}`} x={x} y={y} width="9" height="7" rx=".5"
            fill={wc} opacity={wo} />
        ))
      )}
      {/* sky bridge */}
      <rect x="38" y="55" width="12" height="18" fill={bridgeFill}
        stroke={rt} strokeWidth=".5" />
      <line x1="38" y1="64" x2="50" y2="64" stroke={rt} strokeWidth=".6" opacity=".5" />
      {/* right tower (taller) */}
      <polygon points="48,122 48,12 80,12 80,122" fill={rf} />
      <polygon points="80,12 80,122 94,112 94,20"  fill={rs} />
      <polygon points="48,12 60,4 94,4 80,12"      fill={rt} />
      {[18, 30, 42, 54, 66, 78, 90, 102].map(y =>
        [52, 65].map(x => (
          <rect key={`r${x}${y}`} x={x} y={y} width="10" height="7" rx=".5"
            fill={wc} opacity={wo} />
        ))
      )}
      {[24, 36, 48, 60, 72].map(y => (
        <rect key={y} x="83" y={y} width="7" height="5" rx=".3"
          fill={wc} opacity={wo * 0.45} />
      ))}
      {/* doors */}
      <rect x="14" y="107" width="12" height="15" rx="1" fill={ls} />
      <rect x="57" y="110" width="14" height="12" rx="1" fill={rs} />
      {/* flag */}
      <line x1="74" y1="4" x2="74" y2="-4" stroke="#7a9aba" strokeWidth="1.2" />
      <polygon points="74,-4 86,0 74,4"
        fill={done ? '#7c3aed' : act ? '#a78bfa' : '#9ca3af'} opacity=".9" />
      {done && <DoneBadge cx={94} cy={14} />}
      {act  && <ActiveBadge cx={94} cy={14} />}
    </svg>
  );
}

/* ══════════════════════════════════════════════════════════════════
   03 — Company ICP   Intelligence centre — radar dish + target rings
══════════════════════════════════════════════════════════════════ */
export function BuildingCompanyICP({ variant }: { variant: BuildingVariant }) {
  const { done, act, wc, wo } = tokens(variant);

  const rc    = done ? '#1D9E75' : act ? '#a78bfa' : '#6b7280';
  const front = done ? '#16203a' : act ? '#1a2d5a' : '#3b4663';
  const side  = done ? '#0e1828' : act ? '#0f1e40' : '#2c3452';
  const top   = done ? '#1e2e50' : act ? '#1e3068' : '#4a5578';

  return (
    <svg width="115" height="126" viewBox="0 0 115 126" fill="none" aria-hidden>
      {act && (
        <ellipse cx="56" cy="75" rx="54" ry="40" fill="#7c3aed" opacity=".07" />
      )}
      <Shadow cx={58} cy={122} rx={40} />
      <polygon points="18,118 18,28 78,28 78,118" fill={front} />
      <polygon points="78,28 78,118 96,108 96,38"  fill={side} />
      <polygon points="18,28 34,18 96,18 78,28"    fill={top} />
      {/* horizontal bands */}
      {[28, 46, 64, 82, 100].map(y => (
        <line key={y} x1="18" y1={y} x2="78" y2={y}
          stroke={top} strokeWidth="3" opacity=".55" />
      ))}
      {/* target circle on facade */}
      <circle cx="48" cy="68" r="22" fill={done ? '#0d1830' : act ? '#0d1830' : '#2a3252'}
        stroke={rc} strokeWidth="1.2" opacity=".9" />
      <circle cx="48" cy="68" r="14" fill="none" stroke={rc} strokeWidth="1" opacity=".8" />
      <circle cx="48" cy="68" r="7"  fill="none" stroke={rc} strokeWidth="1" opacity=".85" />
      <circle cx="48" cy="68" r="3"  fill={rc} opacity=".9" />
      <line x1="26" y1="68" x2="70" y2="68" stroke={rc} strokeWidth=".7" opacity=".45" />
      <line x1="48" y1="46" x2="48" y2="90" stroke={rc} strokeWidth=".7" opacity=".45" />
      <circle cx="36" cy="53" r="2.5" fill={rc} opacity=".85" />
      <circle cx="36" cy="53" r="5.5" fill="none" stroke={rc} strokeWidth=".7" opacity=".4" />
      {/* corner windows */}
      {[[22, 32], [62, 32], [22, 96], [62, 96]].map(([x, y]) => (
        <rect key={`${x}${y}`} x={x} y={y} width="9" height="6" rx=".5"
          fill={wc} opacity={wo} />
      ))}
      {[36, 52, 68, 84].map(y => (
        <rect key={y} x="81" y={y} width="9" height="6" rx=".3"
          fill={wc} opacity={wo * 0.45} />
      ))}
      {/* radar dish */}
      <line x1="48" y1="18" x2="48" y2="8" stroke="#7a9aba" strokeWidth="1.5" />
      <ellipse cx="48" cy="8" rx="14" ry="4"
        fill={done ? '#1a2848' : act ? '#1a2848' : '#3a4560'}
        stroke={rc} strokeWidth="1.2" />
      <ellipse cx="48" cy="7" rx="9" ry="2.5"
        fill={done ? '#0f1c38' : act ? '#0f1c38' : '#2a3450'} />
      {/* door */}
      <rect x="35" y="107" width="20" height="11" rx="1" fill={side} />
      {done && <DoneBadge cx={96} cy={26} />}
      {act  && <ActiveBadge cx={96} cy={26} />}
    </svg>
  );
}

/* ══════════════════════════════════════════════════════════════════
   04 — Your Pitch   Theatre / concert hall — marquee + spotlights
══════════════════════════════════════════════════════════════════ */
export function BuildingYourPitch({ variant }: { variant: BuildingVariant }) {
  const { done, act, wc, wo } = tokens(variant);

  const front  = done ? '#1e1050' : act ? '#1e1538' : '#3a3558';
  const side   = done ? '#160c3c' : act ? '#16102e' : '#2c2848';
  const top    = done ? '#281660' : act ? '#281848' : '#4a4568';
  const signFg = done ? '#c4b5fd' : act ? '#a78bfa' : '#9ca3af';
  const beamC  = done ? '#281660' : act ? '#281848' : '#38345a';

  return (
    <svg width="112" height="112" viewBox="0 0 112 112" fill="none" aria-hidden>
      <Shadow cx={52} cy={107} rx={38} />
      <polygon points="6,100 6,38 88,38 88,100"   fill={front} />
      <polygon points="88,38 88,100 102,92 102,46" fill={side} />
      <polygon points="6,38 20,28 102,28 88,38"    fill={top} />
      {/* spotlight beams */}
      <polygon points="22,28 6,6 38,28"  fill={beamC} opacity=".6" />
      <polygon points="50,28 36,6 64,28" fill={beamC} opacity=".55" />
      <polygon points="78,28 64,6 90,28" fill={beamC} opacity=".5" />
      {/* spotlight bulbs */}
      {[22, 50, 78].map((cx, i) => (
        <circle key={i} cx={cx} cy={i === 1 ? 4 : 5} r="3.5"
          fill={done ? '#c4b5fd' : act ? '#a78bfa' : '#6b7280'} opacity=".85" />
      ))}
      {/* marquee sign */}
      <rect x="10" y="44" width="74" height="16" rx="1"
        fill={done ? '#0e0828' : act ? '#100c20' : '#242040'}
        stroke={done ? '#6d28d960' : act ? '#3a2a60' : '#4a4565'} strokeWidth="1" />
      <text x="47" y="56" textAnchor="middle" fontSize="10"
        fill={signFg} fontFamily="sans-serif" fontWeight="800" letterSpacing=".1em">
        PITCH
      </text>
      {/* arched entrance */}
      <ellipse cx="47" cy="100" rx="18" ry="9" fill={side} />
      <rect x="29" y="82" width="36" height="18" fill={side} />
      {/* flanking windows */}
      {[[10, 64], [28, 64], [66, 64], [80, 64], [10, 80], [80, 80]].map(([x, y]) => (
        <rect key={`${x}${y}`} x={x} y={y} width="11" height="8" rx=".5"
          fill={wc} opacity={wo} />
      ))}
      {[48, 62, 76].map(y => (
        <rect key={y} x="90" y={y} width="8" height="6" rx=".3"
          fill={wc} opacity={wo * 0.45} />
      ))}
      {done && <DoneBadge cx={96} cy={34} />}
      {act  && <ActiveBadge cx={96} cy={34} />}
    </svg>
  );
}

/* ══════════════════════════════════════════════════════════════════
   05 — Discovery Questions   Classical library — columns + "?" pediment
══════════════════════════════════════════════════════════════════ */
export function BuildingDiscovery({ variant }: { variant: BuildingVariant }) {
  const { done, act, wc, wo } = tokens(variant);

  const front  = done ? '#2a1e08' : act ? '#1a1510' : '#3c3828';
  const side   = done ? '#1c1404' : act ? '#120f08' : '#2e2c1e';
  const ped    = done ? '#3a2c10' : act ? '#241c10' : '#4a4632';
  const colFg  = done ? '#3a2c10' : act ? '#241c0e' : '#4a4632';
  const qColor = done ? '#c4b5fd' : act ? '#a78bfa' : '#9ca3af';

  return (
    <svg width="108" height="106" viewBox="0 0 108 106" fill="none" aria-hidden>
      <Shadow cx={50} cy={101} rx={36} />
      <polygon points="8,96 8,32 86,32 86,96"    fill={front} />
      <polygon points="86,32 86,96 100,88 100,40" fill={side} />
      <polygon points="8,32 22,24 100,24 86,32"   fill={ped} />
      {/* pediment triangle */}
      <polygon points="8,32 47,14 86,32" fill={ped} />
      <polygon points="10,31 47,16 84,31" fill={front} />
      {/* "?" in pediment */}
      <text x="47" y="30" textAnchor="middle" fontSize="13"
        fill={qColor} fontFamily="sans-serif" fontWeight="900"
        opacity={done || act ? 1 : 0.8}>?</text>
      {/* columns */}
      {[14, 26, 60, 72].map(x => (
        <rect key={x} x={x} y="32" width="6" height="62"
          fill={colFg} stroke={ped} strokeWidth=".5" />
      ))}
      {/* interior */}
      <rect x="20" y="32" width="40" height="64" fill={done ? '#201608' : act ? '#161008' : '#302e1e'} />
      <rect x="62" y="32" width="10" height="64" fill={done ? '#201608' : act ? '#161008' : '#302e1e'} />
      {/* arched windows */}
      {[24, 44].map(x => (
        <g key={x}>
          <ellipse cx={x + 7} cy="52" rx="7" ry="10"
            fill={done ? '#140e04' : act ? '#0e0a04' : '#28261a'}
            stroke={ped} strokeWidth=".7" />
          <rect x={x} y="52" width="14" height="10"
            fill={done ? '#140e04' : act ? '#0e0a04' : '#28261a'} />
        </g>
      ))}
      {/* door arch */}
      <ellipse cx="47" cy="96" rx="11" ry="7" fill={side} />
      <rect x="36" y="78" width="22" height="18" fill={side} />
      {/* side windows */}
      {[42, 56].map(y => (
        <rect key={y} x="88" y={y} width="8" height="5" rx=".3"
          fill={wc} opacity={wo * 0.5} />
      ))}
      {done && <DoneBadge cx={100} cy={28} />}
      {act  && <ActiveBadge cx={100} cy={28} />}
    </svg>
  );
}

/* ══════════════════════════════════════════════════════════════════
   06 — Pain Killers   Medical building — bold green cross on facade
══════════════════════════════════════════════════════════════════ */
export function BuildingPainKillers({ variant }: { variant: BuildingVariant }) {
  const { done, act } = tokens(variant);

  const gc    = done ? '#22c55e' : act ? '#22c55e' : '#4b7a5e';
  const gd    = done ? '#16a34a' : act ? '#16a34a' : '#335544';
  const front = done ? '#0a1a0c' : act ? '#0a1a0c' : '#1e2e24';
  const side  = done ? '#061008' : act ? '#061008' : '#162018';
  const top   = done ? '#102012' : act ? '#102012' : '#253828';
  const winOp = done ? 0.5 : act ? 0.5 : 0.45;

  return (
    <svg width="105" height="105" viewBox="0 0 105 105" fill="none" aria-hidden>
      <Shadow cx={48} cy={100} rx={34} />
      <polygon points="8,95 8,22 74,22 74,95"  fill={front} />
      <polygon points="74,22 74,95 90,86 90,30" fill={side} />
      <polygon points="8,22 22,14 90,14 74,22"  fill={top} />
      {/* cross — vertical */}
      <rect x="34" y="28" width="16" height="56" rx="2" fill={gd} />
      {/* cross — horizontal */}
      <rect x="14" y="46" width="52" height="16" rx="2" fill={gd} />
      {/* cross highlights */}
      <rect x="36" y="30" width="12" height="52" rx="1" fill={gc} opacity=".85" />
      <rect x="16" y="48" width="48" height="12" rx="1" fill={gc} opacity=".85" />
      <rect x="38" y="32" width="8"  height="48" rx="1" fill={gc} opacity=".4" />
      <rect x="18" y="50" width="44" height="8"  rx="1" fill={gc} opacity=".4" />
      {/* flanking windows */}
      {[[10, 28], [10, 68], [64, 28], [64, 68]].map(([x, y]) => (
        <rect key={`${x}${y}`} x={x} y={y} width="8" height="6" rx=".5"
          fill={gc} opacity={winOp} />
      ))}
      {[30, 46, 62].map(y => (
        <rect key={y} x="78" y={y} width="8" height="5" rx=".3"
          fill={gc} opacity={winOp * 0.65} />
      ))}
      {/* door */}
      <rect x="34" y="82" width="16" height="13" rx="1" fill={side} />
      {done && <DoneBadge cx={90} cy={20} />}
      {act  && <ActiveBadge cx={90} cy={20} />}
    </svg>
  );
}

/* ══════════════════════════════════════════════════════════════════
   07 — Close   Law / signing office — columns + CLOSE nameplate
══════════════════════════════════════════════════════════════════ */
export function BuildingClose({ variant }: { variant: BuildingVariant }) {
  const { done, act, wc, wo } = tokens(variant);

  const front   = done ? '#2a2408' : act ? '#1e1a08' : '#3c3820';
  const side    = done ? '#1c1804' : act ? '#141206' : '#2e2c18';
  const top     = done ? '#382e0e' : act ? '#282010' : '#4a4628';
  const plateC  = done ? '#f5d060' : act ? '#fbbf24' : '#9ca3af';
  const plateBg = done ? '#2a2408' : act ? '#201808' : '#38341e';

  return (
    <svg width="110" height="112" viewBox="0 0 110 112" fill="none" aria-hidden>
      <Shadow cx={54} cy={107} rx={38} />
      <polygon points="12,102 12,26 80,26 80,102" fill={front} />
      <polygon points="80,26 80,102 96,94 96,34"  fill={side} />
      <polygon points="12,26 26,18 96,18 80,26"   fill={top} />
      {/* classical columns */}
      <rect x="18" y="26" width="5" height="76" fill={top} opacity=".9" />
      <rect x="72" y="26" width="5" height="76" fill={top} opacity=".9" />
      {/* horizontal ledge */}
      <rect x="12" y="42" width="68" height="5" fill={top} />
      {/* windows */}
      {[[22, 50], [46, 50], [62, 50], [22, 68], [62, 68]].map(([x, y]) => (
        <rect key={`${x}${y}`} x={x} y={y} width="12" height="10" rx=".5"
          fill={wc} opacity={wo} />
      ))}
      {[36, 50, 64, 78].map(y => (
        <rect key={y} x="83" y={y} width="8" height="6" rx=".3"
          fill={wc} opacity={wo * 0.45} />
      ))}
      {/* double doors */}
      <rect x="32" y="82" width="14" height="20" rx="1" fill={side} />
      <rect x="48" y="82" width="14" height="20" rx="1" fill={side} />
      <line x1="46" y1="82" x2="46" y2="102" stroke={top} strokeWidth=".8" />
      {/* CLOSE nameplate */}
      <rect x="30" y="75" width="32" height="8" rx=".5" fill={plateBg}
        stroke={done ? '#f5d06050' : act ? '#fbbf2440' : '#4a4628'} strokeWidth=".6" />
      <text x="46" y="81.5" textAnchor="middle" fontSize="5.5"
        fill={plateC} fontFamily="monospace" letterSpacing=".06em">CLOSE</text>
      {done && <DoneBadge cx={96} cy={24} />}
      {act  && <ActiveBadge cx={96} cy={24} />}
    </svg>
  );
}

/* ══════════════════════════════════════════════════════════════════
   08 — Building Rapport   Warm café / lounge — awning + LOUNGE sign
══════════════════════════════════════════════════════════════════ */
export function BuildingRapport({ variant }: { variant: BuildingVariant }) {
  const { done, act, wc, wo } = tokens(variant);

  const front  = done ? '#2c1c08' : act ? '#201408' : '#3e3020';
  const side   = done ? '#1e1204' : act ? '#160e04' : '#302818';
  const top    = done ? '#3a2408' : act ? '#2a1a0a' : '#4a3e28';
  const gc     = done ? '#fb923c' : act ? '#fb923c' : '#7a6040';
  const awning = done ? '#8c3010' : act ? '#7c2d0a' : '#5a4828';

  return (
    <svg width="112" height="108" viewBox="0 0 112 108" fill="none" aria-hidden>
      {act && (
        <ellipse cx="55" cy="70" rx="52" ry="32" fill="#fb923c" opacity=".05" />
      )}
      <Shadow cx={55} cy={103} rx={40} />
      <polygon points="10,98 10,30 86,30 86,98"   fill={front} />
      <polygon points="86,30 86,98 102,90 102,38" fill={side} />
      <polygon points="10,30 24,22 102,22 86,30"  fill={top} />
      {/* awning */}
      <polygon points="10,48 86,48 88,42 8,42" fill={awning} />
      {/* large café windows */}
      {[14, 38, 60].map(x => (
        <rect key={x} x={x} y="52" width="18" height="20" rx="1"
          fill={done ? '#1c1004' : act ? '#1a0e04' : '#302818'}
          stroke={gc} strokeWidth=".8" opacity={done || act ? 0.7 : 0.5} />
      ))}
      {/* warm glow */}
      {(done || act) && [14, 38, 60].map(x => (
        <rect key={`g${x}`} x={x} y="52" width="18" height="20" rx="1"
          fill="#fb923c" opacity=".07" />
      ))}
      {/* upper windows */}
      {[14, 36, 58, 76].map(x => (
        <rect key={`u${x}`} x={x} y="34" width="12" height="8" rx=".5"
          fill={wc} opacity={wo} />
      ))}
      {[38, 56, 74].map(y => (
        <rect key={y} x="89" y={y} width="9" height="7" rx=".3"
          fill={wc} opacity={wo * 0.45} />
      ))}
      {/* door */}
      <rect x="44" y="76" width="12" height="22" rx="1" fill={side} />
      {/* LOUNGE sign */}
      <rect x="22" y="30" width="52" height="12" rx="1" fill={top}
        stroke={done ? '#fb923c30' : act ? '#fb923c25' : '#5a4828'} strokeWidth=".5" />
      <text x="48" y="39" textAnchor="middle" fontSize="6.5"
        fill={done ? '#fb923c' : act ? '#c2600a' : '#7a6040'}
        fontFamily="sans-serif" fontWeight="700" letterSpacing=".08em">LOUNGE</text>
      {done && <DoneBadge cx={100} cy={26} />}
      {act  && <ActiveBadge cx={100} cy={26} />}
    </svg>
  );
}

/* ══════════════════════════════════════════════════════════════════
   09 — Follow-up   Post office — envelope facade + calendar + antenna
══════════════════════════════════════════════════════════════════ */
export function BuildingFollowup({ variant }: { variant: BuildingVariant }) {
  const { done, act, wc, wo } = tokens(variant);

  const front = done ? '#0a1c34' : act ? '#0a1828' : '#2a3448';
  const side  = done ? '#061420' : act ? '#061020' : '#1e2838';
  const top   = done ? '#102436' : act ? '#101e30' : '#384458';
  const mc    = done ? '#38bdf8' : act ? '#38bdf8' : '#6b8ca8';

  return (
    <svg width="108" height="110" viewBox="0 0 108 110" fill="none" aria-hidden>
      <Shadow cx={52} cy={105} rx={38} />
      <polygon points="10,100 10,28 80,28 80,100" fill={front} />
      <polygon points="80,28 80,100 96,92 96,36"  fill={side} />
      <polygon points="10,28 22,20 96,20 80,28"   fill={top} />
      {/* envelope on facade */}
      <rect x="22" y="44" width="48" height="32" rx="2"
        fill={done ? '#0e2440' : act ? '#0e2038' : '#263448'}
        stroke={done ? '#38bdf860' : act ? '#38bdf840' : '#4a6080'} strokeWidth="1.2" />
      <polyline points="22,44 46,64 70,44" fill="none"
        stroke={mc} strokeWidth="1.4" opacity={done || act ? 0.75 : 0.55} />
      {/* corner windows */}
      {[[14, 32], [62, 32], [14, 82], [62, 82]].map(([x, y]) => (
        <rect key={`${x}${y}`} x={x} y={y} width="10" height="7" rx=".5"
          fill={wc} opacity={wo} />
      ))}
      {[36, 52, 68].map(y => (
        <rect key={y} x="83" y={y} width="8" height="5" rx=".3"
          fill={wc} opacity={wo * 0.45} />
      ))}
      {/* calendar */}
      <rect x="24" y="80" width="20" height="16" rx="1" fill={front}
        stroke={done ? '#38bdf850' : act ? '#38bdf830' : '#4a6080'} strokeWidth=".7" />
      <rect x="24" y="80" width="20" height="5" rx="1"
        fill={done ? '#1e4868' : act ? '#1a4060' : '#2e4a66'} />
      <line x1="30" y1="89" x2="38" y2="89" stroke={mc} strokeWidth=".6" opacity=".5" />
      <line x1="30" y1="93" x2="38" y2="93" stroke={mc} strokeWidth=".6" opacity=".5" />
      {/* letterbox slot */}
      <rect x="58" y="80" width="14" height="3" rx="1" fill={mc} opacity=".65" />
      {/* door */}
      <rect x="38" y="92" width="14" height="8" rx="1" fill={side} />
      {/* notification badge */}
      <circle cx="78" cy="18" r="5"
        fill={done ? '#38bdf8' : act ? '#38bdf8' : '#4a6a80'} opacity=".75" />
      <text x="78" y="21.5" textAnchor="middle" fontSize="6.5"
        fill={done ? '#0a1828' : act ? '#0a1828' : '#1a2838'} fontWeight="700">3</text>
      {/* antenna */}
      <rect x="48" y="20" width="6" height="10" rx="1" fill={top} />
      <line x1="51" y1="20" x2="51" y2="14" stroke="#4a6a8a" strokeWidth="1.2" />
      <rect x="46" y="12" width="10" height="5" rx=".5" fill={top} stroke="#4a6a8a" strokeWidth=".5" />
      {done && <DoneBadge cx={96} cy={26} />}
      {act  && <ActiveBadge cx={96} cy={26} />}
    </svg>
  );
}

/* ══════════════════════════════════════════════════════════════════
   10 — Conversation Arena   Stadium — tiered oval + field + lights
══════════════════════════════════════════════════════════════════ */
export function BuildingArena({ variant }: { variant: BuildingVariant }) {
  const { done, act } = tokens(variant);

  const sc      = done ? '#f59e0b' : act ? '#f59e0b' : '#6b6040';
  const so      = done ? 0.85 : act ? 0.75 : 0.55;
  const gcStroke = done ? '#1D9E75' : act ? '#1D9E75' : '#2e5040';
  const gcField  = done ? '#182a10' : act ? '#182a10' : '#1e2a20';
  const lightC   = done ? '#f59e0b' : act ? '#f59e0b' : '#5a5838';
  const tier1    = done ? '#1c1408' : act ? '#1a1206' : '#2e2c22';
  const tier2    = done ? '#161008' : act ? '#141008' : '#262420';
  const tier3    = done ? '#100c06' : act ? '#0e0c06' : '#1e1c18';

  return (
    <svg width="130" height="110" viewBox="0 0 130 110" fill="none" aria-hidden>
      {act && (
        <ellipse cx="65" cy="65" rx="60" ry="35" fill="#f59e0b" opacity=".04" />
      )}
      <Shadow cx={65} cy={106} rx={55} />
      {/* stadium tiers — outermost first */}
      <ellipse cx="65" cy="75" rx="56" ry="22"
        fill={tier1} stroke={done ? '#2a1e0a' : act ? '#2a1e0a' : '#3e3c2e'} strokeWidth="1" />
      <ellipse cx="65" cy="65" rx="52" ry="20"
        fill={tier2} stroke={done ? '#241a08' : act ? '#241a08' : '#383626'} strokeWidth="1" />
      <ellipse cx="65" cy="55" rx="44" ry="17"
        fill={tier3} stroke={done ? '#1e1608' : act ? '#1e1608' : '#302e20'} strokeWidth="1" />
      {/* inner field */}
      <ellipse cx="65" cy="46" rx="32" ry="12"
        fill={done ? '#14200c' : act ? '#14200c' : '#1e2a1e'}
        stroke={gcStroke} strokeWidth="1.2" />
      <ellipse cx="65" cy="44" rx="26" ry="9" fill={gcField} />
      {/* field lines */}
      <ellipse cx="65" cy="44" rx="18" ry="6" fill="none"
        stroke={gcStroke} strokeWidth=".7" opacity=".75" />
      <line x1="65" y1="38" x2="65" y2="50"
        stroke={gcStroke} strokeWidth=".7" opacity=".55" />
      <line x1="47" y1="44" x2="83" y2="44"
        stroke={gcStroke} strokeWidth=".7" opacity=".55" />
      {/* stadium lights */}
      {[16, 114].map(x => (
        <g key={x}>
          <line x1={x} y1="52" x2={x} y2="22" stroke="#3a3020" strokeWidth="2" />
          <circle cx={x} cy={20} r="4.5" fill={lightC} opacity={done || act ? 0.9 : 0.55} />
          {(done || act) && (
            <circle cx={x} cy={20} r="9" fill="#f59e0b" opacity=".14" />
          )}
        </g>
      ))}
      {/* seating dots — 3 tiers */}
      {[75, 65, 55].map((ry, ti) =>
        [-40, -24, -8, 8, 24, 40].map(dx => (
          <circle key={`${ry}${dx}`} cx={65 + dx} cy={ry} r="2.5"
            fill={sc} opacity={so * (0.9 - ti * 0.15)} />
        ))
      )}
      {/* entrance arches */}
      {[30, 50, 70, 90].map(x => (
        <ellipse key={x} cx={x} cy="86" rx="7" ry="5"
          fill={done ? '#0a0800' : act ? '#0a0800' : '#141210'} opacity=".85" />
      ))}
      {done && <DoneBadge cx={116} cy={36} />}
      {act  && <ActiveBadge cx={116} cy={36} />}
    </svg>
  );
}

/* ══════════════════════════════════════════════════════════════════
   EXPORT MAP
══════════════════════════════════════════════════════════════════ */
export const SALES_BUILDINGS: React.FC<{ variant: BuildingVariant }>[] = [
  BuildingCompanyInfo,   // 0
  BuildingRoleImpact,    // 1
  BuildingCompanyICP,    // 2
  BuildingYourPitch,     // 3
  BuildingDiscovery,     // 4
  BuildingPainKillers,   // 5
  BuildingClose,         // 6
  BuildingRapport,       // 7
  BuildingFollowup,      // 8
  BuildingArena,         // 9
];

export function getSalesBuilding(
  index: number
): React.FC<{ variant: BuildingVariant }> {
  return (
    SALES_BUILDINGS[Math.min(index, SALES_BUILDINGS.length - 1)] ??
    BuildingCompanyInfo
  );
}