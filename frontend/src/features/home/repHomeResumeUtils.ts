import type { ModuleSummary, ProgressOverview } from '@/features/hatch-learning/api';

export function orderedModules(progress: ProgressOverview | null): ModuleSummary[] {
  if (!progress?.modules?.length) return [];
  return [...progress.modules].sort((a, b) => a.order_index - b.order_index);
}

export function sortModulesRecentFirst(modules: ModuleSummary[]): ModuleSummary[] {
  return [...modules].sort((a, b) => {
    const ta = a.last_touched_at ? new Date(a.last_touched_at).getTime() : 0;
    const tb = b.last_touched_at ? new Date(b.last_touched_at).getTime() : 0;
    if (tb !== ta) return tb - ta;
    return a.order_index - b.order_index;
  });
}

export function pickResumeModule(sorted: ModuleSummary[]): ModuleSummary | null {
  if (!sorted.length) return null;
  const inProg = sorted.find((m) => m.progress_status === 'in_progress');
  if (inProg) return inProg;
  const recent = sortModulesRecentFirst(sorted);
  const touched = recent.find((m) => (m.blocks_completed ?? 0) > 0);
  if (touched) return touched;
  return sorted.find((m) => m.progress_status !== 'completed') ?? sorted[0] ?? null;
}

export function moduleBlockPct(mod: ModuleSummary): number {
  if (mod.progress_status === 'completed') return 100;
  const total = mod.blocks_total ?? 0;
  if (total <= 0) return 0;
  return Math.round(((mod.blocks_completed ?? 0) / total) * 100);
}
