'use client';

import { ForecastOutlookChart } from '@/components/analytics/ForecastOutlookChart';
import { InsightSidePanel } from '@/components/analytics/InsightSidePanel';
import { projectSeries } from '@/lib/analytics/forecastSeries';

export type AnalyticsKpiPart = {
  label: string;
  value: string;
  secondary?: string;
  onSelect?: () => void;
};

export function readinessKpiDetail(
  tile: { id: string; label: string; value: string; hint: string; actionHint: string; people: { userId: string; name: string; why: string }[] },
  onOpen: (userId: string) => void,
): { why: string; parts: AnalyticsKpiPart[]; ramp: string } {
  const shown: AnalyticsKpiPart[] = tile.people.map((person) => ({
    label: person.name,
    value: person.why,
    onSelect: () => onOpen(person.userId),
  }));
  const parts = shown.length > 0 ? shown : [{ label: tile.label, value: tile.value }];

  switch (tile.id) {
    case 'at_risk':
      return {
        why: '',
        parts,
        ramp: tile.people[0] ? `Open ${tile.people[0].name}.` : '',
      };
    case 'ready':
      return {
        why: '',
        parts,
        ramp: tile.people[0] ? `Give live work to ${tile.people[0].name}.` : '',
      };
    case 'live_score':
      return {
        why: '',
        parts,
        ramp: tile.people[0] ? `Open ${tile.people[0].name} before the next conversation.` : '',
      };
    case 'ramp':
      return {
        why: '',
        parts,
        ramp: tile.people[0] ? `Move ${tile.people[0].name} to the next lesson.` : '',
      };
    case 'coaching':
      return {
        why: '',
        parts,
        ramp: tile.people[0] ? `Close last week with ${tile.people[0].name} before you assign more.` : '',
      };
    default:
      return { why: '', parts, ramp: tile.actionHint };
  }
}

export function AnalyticsKpiDrawer({
  open,
  onClose,
  title,
  subtitle,
  value,
  why,
  parts,
  ramp,
  learnSteps,
  factsTitle = 'Breakdown',
  series,
  wide,
  action,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  value: string;
  why: string;
  parts: AnalyticsKpiPart[];
  ramp: string;
  /** When set, replaces the single `ramp` line (up to 4 steps). */
  learnSteps?: string[];
  factsTitle?: string;
  /** Observed points. A short pace line is drawn when there are at least two. */
  series?: ReadonlyArray<number>;
  wide?: boolean;
  action?: { label: string; href: string };
}) {
  const facts = parts
    .filter((part) => part.label.trim())
    .map((part) => ({
      label: part.label,
      detail: part.value?.trim() ? part.value : undefined,
      secondary: part.secondary,
      onSelect: part.onSelect
        ? () => {
            part.onSelect?.();
            onClose();
          }
        : undefined,
    }));

  const outlook = projectSeries([...(series ?? [])].filter((point) => Number.isFinite(point)), {
    horizon: 3,
    clamp: [0, 100],
  });
  const showOutlook = outlook.some((point) => point.forecast != null);

  const learn =
    learnSteps && learnSteps.length > 0
      ? learnSteps.slice(0, 4)
      : ramp
        ? [ramp]
        : [];

  const denseFacts = facts.length > 5;

  return (
    <InsightSidePanel
      open={open}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      value={value}
      summary={why}
      facts={facts}
      factsTitle={factsTitle}
      factsDense={denseFacts}
      learnTitle="What to do"
      learn={learn}
      action={action}
      wide={wide ?? showOutlook}
      extra={
        showOutlook ? (
          <section>
            <h3 className="text-sn-sm font-semibold text-[color:var(--t1)]">If this pace holds</h3>
            <div className="mt-3">
              <ForecastOutlookChart points={outlook} height={180} />
            </div>
          </section>
        ) : null
      }
    />
  );
}
