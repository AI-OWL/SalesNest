import type { TeamCallScoreBand } from './api';
import { scoreBandRingColor } from './scoreBand';

export function ScoreRing({
  score,
  band,
  size = 48,
  strokeWidth = 4,
}: {
  score: number | null;
  band: TeamCallScoreBand;
  size?: number;
  strokeWidth?: number;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = score == null ? 0 : Math.max(0, Math.min(100, score)) / 100;
  const offset = circumference * (1 - pct);
  const color = scoreBandRingColor(band);

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--line)"
          strokeWidth={strokeWidth}
        />
        {score != null ? (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
          />
        ) : null}
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-sn-sm font-bold tabular-nums text-[color:var(--t1)]">
        {score ?? '--'}
      </div>
    </div>
  );
}
