import type { DnaCategory, FreshnessStatus, HeatCellLevel } from './api';

export const CATEGORY_LABELS: Record<DnaCategory | string, string> = {
  product: 'Products',
  persona: 'Buyer Personas',
  objection: 'Objections',
  competitive: 'Competitive Positioning',
};

export const FRESHNESS_META: Record<
  FreshnessStatus | string,
  { label: string; chip: string; dot: string }
> = {
  current: {
    label: 'Current',
    chip: 'border-[color:var(--g)]/30 bg-[color:var(--g)]/10 text-[color:var(--g)]',
    dot: 'bg-[color:var(--g)]',
  },
  aging: {
    label: 'Aging',
    chip: 'border-[color:var(--a)]/30 bg-[color:var(--a)]/10 text-[color:var(--a)]',
    dot: 'bg-[color:var(--a)]',
  },
  stale: {
    label: 'Stale',
    chip: 'border-[color:var(--r)]/30 bg-[color:var(--r)]/10 text-[color:var(--r)]',
    dot: 'bg-[color:var(--r)]',
  },
  gap: {
    label: 'No content',
    chip: 'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t3)]',
    dot: 'bg-[color:var(--t3)]',
  },
};

export const HEAT_META: Record<
  HeatCellLevel | string,
  { label: string; bg: string; text: string }
> = {
  strong: {
    label: 'Strong',
    bg: 'bg-[color:var(--g)]/25 hover:bg-[color:var(--g)]/35',
    text: 'text-[color:var(--g)]',
  },
  moderate: {
    label: 'Moderate',
    bg: 'bg-[color:var(--a)]/25 hover:bg-[color:var(--a)]/35',
    text: 'text-[color:var(--a)]',
  },
  weak: {
    label: 'Weak',
    bg: 'bg-[color:var(--r)]/25 hover:bg-[color:var(--r)]/35',
    text: 'text-[color:var(--r)]',
  },
  insufficient: {
    label: 'Not enough data',
    bg: 'bg-[color:var(--s3)] hover:bg-[color:var(--s2)]',
    text: 'text-[color:var(--t3)]',
  },
};

export function formatPct(value: number, digits = 0): string {
  return `${value.toFixed(digits)}%`;
}

export function formatRelativeDate(iso?: string | null, now = new Date()): string {
  if (!iso) return '—';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '—';
  const days = Math.round((now.getTime() - ts) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return '1 day ago';
  if (days < 14) return `${days} days ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function trendArrow(delta: number): { symbol: string; className: string; label: string } {
  if (delta > 0.5) {
    return { symbol: '↑', className: 'text-[color:var(--g)]', label: `+${delta.toFixed(1)}` };
  }
  if (delta < -0.5) {
    return { symbol: '↓', className: 'text-[color:var(--r)]', label: delta.toFixed(1) };
  }
  return { symbol: '→', className: 'text-[color:var(--t3)]', label: 'flat' };
}

export { MiniSpark } from './MiniSpark';
