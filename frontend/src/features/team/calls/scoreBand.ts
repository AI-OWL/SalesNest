import type { TeamCallScoreBand } from './api';

/** Mirrors the Strong / On track / Needs work thresholds used across Training History. */
export function scoreBandLabel(band: TeamCallScoreBand): string {
  switch (band) {
    case 'strong':
      return 'Strong';
    case 'on_track':
      return 'On track';
    case 'needs_work':
      return 'Needs work';
    default:
      return 'Unscored';
  }
}

export function scoreBandDotClass(band: TeamCallScoreBand): string {
  switch (band) {
    case 'strong':
      return 'bg-emerald-500';
    case 'on_track':
      return 'bg-[color:var(--blue)]';
    case 'needs_work':
      return 'bg-rose-500';
    default:
      return 'bg-[color:var(--t3)]';
  }
}

export function scoreBandBadgeClass(band: TeamCallScoreBand): string {
  switch (band) {
    case 'strong':
      return 'bg-emerald-500/10 text-emerald-600 border-emerald-500/25 dark:text-emerald-400';
    case 'on_track':
      return 'bg-[color:var(--blue)]/10 text-[color:var(--blue)] border-[color:var(--blue)]/25';
    case 'needs_work':
      return 'bg-rose-500/10 text-rose-600 border-rose-500/25 dark:text-rose-400';
    default:
      return 'bg-[color:var(--s3)] text-[color:var(--t2)] border-[color:var(--line)]';
  }
}

export function scoreBandRingColor(band: TeamCallScoreBand): string {
  switch (band) {
    case 'strong':
      return 'rgb(16 185 129)';
    case 'on_track':
      return 'var(--blue)';
    case 'needs_work':
      return 'rgb(244 63 94)';
    default:
      return 'var(--t3)';
  }
}

export function formatDuration(seconds: number | null): string {
  if (!seconds || seconds <= 0) return '--';
  const min = Math.floor(seconds / 60);
  const sec = seconds % 60;
  return `${min}m ${sec < 10 ? '0' : ''}${sec}s`;
}

export function formatOccurredAt(iso: string | null): string {
  if (!iso) return '--';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '--';
  return dt.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
