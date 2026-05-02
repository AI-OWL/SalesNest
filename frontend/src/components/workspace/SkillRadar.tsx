'use client';

export type SkillRadarSix = {
  pitch: number;
  discovery: number;
  objections: number;
  closing: number;
  followup: number;
  tone: number;
};

const LABELS = ['Pitch', 'Discovery', 'Objections', 'Closing', 'Follow-up', 'Tone'] as const;

const KEYS: (keyof SkillRadarSix)[] = ['pitch', 'discovery', 'objections', 'closing', 'followup', 'tone'];

function polyPoints(cx: number, cy: number, R: number, vals: SkillRadarSix): string {
  const n = 6;
  return KEYS.map((k, i) => {
    const t = Math.max(0, Math.min(100, vals[k])) / 100;
    const ang = (-Math.PI / 2 + (i * 2 * Math.PI) / n) as number;
    const rr = R * t;
    return `${cx + rr * Math.cos(ang)},${cy + rr * Math.sin(ang)}`;
  }).join(' ');
}

function ringPolygon(cx: number, cy: number, R: number): string {
  const n = 6;
  return Array.from({ length: n }, (_, i) => {
    const ang = (-Math.PI / 2 + (i * 2 * Math.PI) / n) as number;
    return `${cx + R * Math.cos(ang)},${cy + R * Math.sin(ang)}`;
  }).join(' ');
}

export function SkillRadar({
  team_avg,
  top_performer,
}: {
  team_avg: SkillRadarSix;
  top_performer: SkillRadarSix;
}) {
  const cx = 110;
  const cy = 100;
  const R = 62;
  const teamPts = polyPoints(cx, cy, R, team_avg);
  const topPts = polyPoints(cx, cy, R, top_performer);

  return (
    <section
      className="overflow-hidden rounded-[12px] border border-[color:var(--line)] bg-[color:var(--s2)] antialiased [font-family:var(--font-inter),system-ui,sans-serif]"
      aria-label="Team skill radar"
    >
      <div className="border-b border-[color:var(--line)] px-[18px] pb-2.5 pt-3">
        <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[color:var(--t3)]">Skill coverage</p>
        <h2 className="mt-0.5 text-[13px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">Team skill radar</h2>
      </div>
      <div className="flex flex-col items-center px-[18px] pb-4 pt-3">
        <svg width="190" height="172" viewBox="0 0 220 200" className="shrink-0" aria-hidden>
          {[R, R * 0.66, R * 0.33].map((r) => (
            <polygon
              key={r}
              points={ringPolygon(cx, cy, r)}
              fill="none"
              stroke="var(--s4)"
              strokeWidth={1}
            />
          ))}
          {KEYS.map((_, i) => {
            const ang = (-Math.PI / 2 + (i * 2 * Math.PI) / 6) as number;
            const x1 = cx + Math.cos(ang) * (R * 0.33);
            const y1 = cy + Math.sin(ang) * (R * 0.33);
            const x2 = cx + Math.cos(ang) * R;
            const y2 = cy + Math.sin(ang) * R;
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--s4)" strokeWidth={1} />;
          })}
          <polygon points={teamPts} fill="rgba(79,142,247,0.12)" stroke="var(--blue)" strokeWidth={1.5} />
          <polygon
            points={topPts}
            fill="rgba(48,209,88,0.07)"
            stroke="var(--g)"
            strokeWidth={1.5}
            strokeDasharray="3 2"
          />
          {LABELS.map((label, i) => {
            const ang = (-Math.PI / 2 + (i * 2 * Math.PI) / 6) as number;
            const lx = cx + Math.cos(ang) * (R + 22);
            const ly = cy + Math.sin(ang) * (R + 22);
            return (
              <text
                key={label}
                x={lx}
                y={ly}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="var(--t3)"
                fontSize={11}
                fontFamily="var(--font-inter), system-ui, sans-serif"
              >
                {label}
              </text>
            );
          })}
        </svg>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-6 text-[11px] text-[color:var(--t3)]">
          <span className="flex items-center gap-2">
            <span className="h-0.5 w-3 bg-[color:var(--blue)]" aria-hidden />
            Team avg
          </span>
          <span className="flex items-center gap-2">
            <span className="h-0.5 w-3 bg-[color:var(--g)]" aria-hidden />
            Top performer
          </span>
        </div>
      </div>
    </section>
  );
}
