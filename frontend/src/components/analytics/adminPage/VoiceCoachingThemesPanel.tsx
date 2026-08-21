'use client';

import { useMemo } from 'react';
import { AnalyticsCard, CardHeading } from '@/components/analytics/analyticsUi';
import type { VoiceThemeRow } from '@/lib/analytics/voiceAnalyticsDerived';

type Props = {
  themes: VoiceThemeRow[];
  scopeLabel?: string;
};

export function VoiceCoachingThemesPanel({ themes, scopeLabel }: Props) {
  const maxCount = useMemo(() => Math.max(...themes.map((t) => t.count), 1), [themes]);

  if (themes.length === 0) {
    return null;
  }

  const scopeSuffix =
    scopeLabel && scopeLabel !== 'All reps' ? ` · ${scopeLabel}` : ' · org-wide';

  return (
    <AnalyticsCard className="flex h-full min-w-0 flex-col">
      <CardHeading
        title="Coaching themes"
        subtitle={`Report-card focus areas${scopeSuffix} — ranked by mentions.`}
      />
      <ul className="mt-4 space-y-2.5">
        {themes.slice(0, 12).map((theme, index) => {
          const widthPct = Math.round((theme.count / maxCount) * 100);
          return (
            <li
              key={theme.label}
              className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/25 px-3.5 py-3"
            >
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-[color:var(--bt)] text-[11px] font-semibold tabular-nums text-[color:var(--blue)]">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-[13px] font-medium leading-snug text-[color:var(--t1)]">{theme.label}</p>
                    <span className="shrink-0 rounded-full bg-[color:var(--s3)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[color:var(--t2)]">
                      {theme.count}
                    </span>
                  </div>
                  <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-[color:var(--s3)]">
                    <div
                      className="h-full rounded-full bg-[color:var(--blue)] transition-all duration-300"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </AnalyticsCard>
  );
}
