import { OWNER_KPI_ZERO_PCT, OWNER_TABLE_EMPTY } from '@/features/owner-portfolio/ownerKpiDisplay';
import { ownerPanelFriendlyText } from '@/features/owner-portfolio/ownerPanelShort';
import type { DnaCategory, FreshnessStatus, HeatCellLevel } from './api';

/** Owner-facing Training & DNA copy: no em dashes or hyphenated words. */
export function trainingDnaOwnerCopy(text: string): string {
  return ownerPanelFriendlyText(text);
}

export const CATEGORY_LABELS: Record<DnaCategory | string, string> = {
  product: 'Products',
  persona: 'Buyer Personas',
  objection: 'Objections',
  competitive: 'Competitive Positioning',
};

export const FRESHNESS_META: Record<
  FreshnessStatus | string,
  { label: string; chip: string; dot: string; text: string }
> = {
  current: {
    label: 'Current',
    chip: 'bg-[color:var(--g)]/10 text-[color:var(--g)]',
    dot: 'bg-[color:var(--g)]',
    text: 'text-[color:var(--g)]',
  },
  aging: {
    label: 'Aging',
    chip: 'bg-[color:var(--a)]/10 text-[color:var(--a)]',
    dot: 'bg-[color:var(--a)]',
    text: 'text-[color:var(--a)]',
  },
  stale: {
    label: 'Stale',
    chip: 'bg-[color:var(--r)]/10 text-[color:var(--r)]',
    dot: 'bg-[color:var(--r)]',
    text: 'text-[color:var(--r)]',
  },
  gap: {
    label: 'No content',
    chip: 'bg-[color:var(--s2)] text-[color:var(--t2)]',
    dot: 'bg-[color:var(--t3)]',
    text: 'text-[color:var(--t2)]',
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

/** Missing KPI percent on Training & DNA cards. */
export const TRAINING_DNA_KPI_EMPTY = OWNER_KPI_ZERO_PCT;

/** Missing values in Training & DNA tables. */
export const TRAINING_DNA_TABLE_EMPTY = OWNER_TABLE_EMPTY;

export function formatPct(value: number, digits = 0): string {
  return `${value.toFixed(digits)}%`;
}

export function formatRelativeDate(iso?: string | null, now = new Date()): string {
  if (!iso) return '';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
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

export const DNA_CHIP =
  'inline-flex h-8 items-center rounded-full px-3 text-sn-sm font-medium transition-colors';

export const DNA_CHIP_ON =
  'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-sm ring-1 ring-[color:var(--line2)]';

export const DNA_CHIP_OFF =
  'text-[color:var(--t2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]';

export const DNA_ROW =
  'group relative border-b border-[color:var(--line2)] px-5 py-5 transition-colors last:border-b-0 sm:px-6 hover:bg-[color:var(--s2)]/35';

/** Matches API `modules_summary` flagged_count (review flag or unadopted). */
export function moduleNeedsReview(m: {
  flagged_for_review: boolean;
  unadopted: boolean;
}): boolean {
  return m.flagged_for_review || m.unadopted;
}

export function moduleReviewDetail(m: {
  flag_reason?: string | null;
  unadopted_reason?: string | null;
  unadopted: boolean;
}): string {
  if (m.flag_reason?.trim()) return trainingDnaOwnerCopy(m.flag_reason.trim());
  if (m.unadopted_reason?.trim()) return trainingDnaOwnerCopy(m.unadopted_reason.trim());
  if (m.unadopted) return 'Not adopted at any store';
  return 'Flagged for review';
}
