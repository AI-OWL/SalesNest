'use client';

interface SeatUsageBarProps {
  used: number;
  limit: number;
}

export function SeatUsageBar({ used, limit }: SeatUsageBarProps) {
  const percentage = limit > 0 ? Math.min((used / limit) * 100, 100) : 0;
  const isAtLimit = used >= limit;

  return (
    <div className="flex items-center gap-3">
      <div className="flex-1">
        <div className="flex justify-between text-sm mb-1">
          <span className="text-muted-foreground">Team seats</span>
          <span className={isAtLimit ? 'text-destructive font-medium' : 'text-foreground'}>
            {used} / {limit}
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-muted ring-1 ring-inset ring-border/70 dark:ring-border/50">
          <div
            className={`h-full rounded-full transition-all ${
              isAtLimit
                ? 'bg-destructive'
                : 'bg-gradient-to-r from-violet-600 via-fuchsia-600 to-violet-500 shadow-[0_0_10px_-2px_rgba(139,92,246,0.45)] dark:from-violet-500 dark:via-fuchsia-500 dark:to-violet-400'
            }`}
            style={{ width: `${percentage}%` }}
          />
        </div>
      </div>
    </div>
  );
}
