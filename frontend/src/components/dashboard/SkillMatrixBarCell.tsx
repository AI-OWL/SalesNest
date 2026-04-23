'use client';

import { cn } from '@/lib/utils';

function barTone(score: number | null | undefined): { fill: string; label: string } {
  if (score == null || score <= 0) return { fill: '#334155', label: 'No data' };
  if (score >= 80) return { fill: '#2DD4BF', label: 'Mastery' };
  if (score >= 60) return { fill: '#6366F1', label: 'Developing' };
  return { fill: '#F59E0B', label: 'Gap' };
}

export function SkillMatrixBarCell({
  score,
  repName,
  category,
}: {
  score: number;
  repName: string;
  category: string;
}) {
  const hasData = score > 0;
  const { fill, label } = barTone(hasData ? score : null);
  const width = hasData ? `${Math.min(100, Math.max(8, score))}%` : '32%';
  const opacity = hasData ? 1 : 0.35;

  const title = hasData
    ? `${category}: ${score} — ${label}`
    : `${repName} has not completed ${category} simulations yet`;

  return (
    <div
      className="flex cursor-default items-center justify-center gap-2 px-1"
      title={title}
    >
      <div className="h-1 w-[72px] max-w-full shrink-0 overflow-hidden rounded-full bg-white/[0.08]">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width, background: fill, opacity }}
        />
      </div>
      <span
        className={cn(
          'min-w-[22px] text-center text-[10px] font-bold tabular-nums',
          hasData ? 'text-zinc-100' : 'text-zinc-600',
        )}
      >
        {hasData ? score : '—'}
      </span>
    </div>
  );
}
