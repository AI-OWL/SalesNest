'use client';

import { InsightSidePanel } from '@/components/analytics/InsightSidePanel';

export type AnalyticsKpiPart = {
  label: string;
  value: string;
  onSelect?: () => void;
};

export function readinessKpiDetail(
  tile: { id: string; label: string; value: string; hint: string; actionHint: string; people: { userId: string; name: string; why: string }[] },
  onOpen: (userId: string) => void,
): { why: string; parts: AnalyticsKpiPart[]; ramp: string } {
  const shown: AnalyticsKpiPart[] = tile.people.slice(0, 6).map((person) => ({
    label: person.name,
    value: person.why,
    onSelect: () => onOpen(person.userId),
  }));
  const extra = tile.people.length - shown.length;
  if (extra > 0) shown.push({ label: `${extra} more`, value: '' });
  const parts = shown.length > 0 ? shown : [{ label: tile.label, value: tile.value }];

  switch (tile.id) {
    case 'at_risk':
      return { why: 'Reps who need you today. This is not a team average.', parts, ramp: 'Talk to the first name on this list.' };
    case 'ready':
      return { why: 'Reps who finished training and can take live work.', parts, ramp: 'Give live work to a certified rep.' };
    case 'live_score':
      return {
        why: 'Average of scored practice. Training completion is separate.',
        parts,
        ramp: 'Practice the weak skill before the next conversation.',
      };
    case 'ramp':
      return { why: 'Share of new hires who are on the plan.', parts, ramp: 'Move each new hire who is off the plan to the next lesson.' };
    case 'coaching':
      return { why: 'Coaching assigned last week versus what was finished.', parts, ramp: 'Close last week before you assign more.' };
    default:
      return { why: tile.hint, parts, ramp: tile.actionHint };
  }
}

export function AnalyticsKpiDrawer({
  open,
  onClose,
  title,
  value,
  why,
  parts,
  ramp,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  value: string;
  why: string;
  parts: AnalyticsKpiPart[];
  ramp: string;
}) {
  const facts = parts
    .filter((part) => part.label.trim())
    .slice(0, 6)
    .map((part) => ({
      label: part.label,
      detail: part.value,
      onSelect: part.onSelect,
    }));

  return (
    <InsightSidePanel
      open={open}
      onClose={onClose}
      title={title}
      value={value}
      summary={why}
      facts={facts}
      learnTitle="What to do"
      learn={ramp ? [ramp] : []}
    />
  );
}
