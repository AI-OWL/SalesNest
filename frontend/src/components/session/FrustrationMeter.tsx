'use client';

const LEVEL_LABELS = [
  'Calm',
  'Mildly annoyed',
  'Irritated',
  'Frustrated',
  'Hostile',
  'Disengaged',
];

const LEVEL_COLORS = ['#22C55E', '#84CC16', '#F59E0B', '#F97316', '#EF4444', '#991B1B'];

export interface FrustrationMeterProps {
  level: number;
  score: number;
  direction: 'up' | 'down' | 'stable';
  personaName: string;
}

export function FrustrationMeter({ level, score, direction, personaName }: FrustrationMeterProps) {
  const lv = Math.min(Math.max(level, 0), 5);
  const color = LEVEL_COLORS[lv];
  const label = LEVEL_LABELS[lv];

  return (
    <div
      className="flex min-w-[200px] flex-col gap-2 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-3 transition-colors"
      aria-label={`${personaName} is ${label}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          {personaName}
        </span>
        <span className="flex items-center gap-1 text-xs font-medium" style={{ color }}>
          {label}
          {direction === 'up' && lv > 0 && (
            <span className="text-[9px] leading-none text-red-500" aria-hidden>
              ▲
            </span>
          )}
          {direction === 'down' && (
            <span className="text-[9px] leading-none text-emerald-500" aria-hidden>
              ▼
            </span>
          )}
        </span>
      </div>

      <div
        className="flex h-[5px] gap-[3px]"
        role="progressbar"
        aria-valuenow={Math.round(score)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        {[0, 1, 2, 3, 4].map((seg) => (
          <div
            key={seg}
            className="flex-1 rounded-[3px] bg-border transition-colors duration-300"
            style={lv > seg ? { background: LEVEL_COLORS[seg + 1] } : undefined}
          />
        ))}
      </div>

      {lv >= 3 && (
        <p className="m-0 border-t border-[color:var(--line2)] pt-2 text-[11px] leading-snug text-muted-foreground animate-in fade-in duration-300">
          {lv === 3 && 'Address their concern directly , they are losing patience.'}
          {lv === 4 && 'Critical: acknowledge the frustration now before the call ends.'}
          {lv === 5 && 'The call is at risk. Listen first, speak second.'}
        </p>
      )}
    </div>
  );
}
