import { cn } from '@/lib/utils';

export function skillMatrixScoreClass(score: number): string {
  if (score >= 85) {
    return 'border border-nestGreen/20 bg-nestGreen/30 text-nestGreen';
  }
  if (score >= 65) {
    return 'border border-nestGreen/10 bg-nestGreen/15 text-emerald-300';
  }
  if (score >= 40) {
    return 'border border-nestBorder bg-nestBg text-zinc-400';
  }
  return 'border border-red-500/20 bg-red-500/20 text-red-400';
}

/** Matrix table cell (fixed height, centered). */
export function skillMatrixCellClass(score: number): string {
  return cn(
    'flex h-8 items-center justify-center rounded-lg text-[10px] font-bold',
    skillMatrixScoreClass(score),
  );
}
