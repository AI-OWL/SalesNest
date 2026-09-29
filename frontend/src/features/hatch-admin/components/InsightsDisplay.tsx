'use client';

import { AlertTriangle, Lightbulb, TrendingUp } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Objection {
  objection: string;
  category: string;
  severity: string;
  typical_role?: string;
}

interface InsightsDisplayProps {
  objections: Objection[] | null;
  insights: Record<string, unknown> | null;
  className?: string;
}

/** Restrained severity — left accent only; body text stays readable (not full red panels). */
const SEVERITY_COLORS: Record<string, string> = {
  high:
    'border border-border/70 border-l-[3px] border-l-rose-500/70 bg-muted/25 text-foreground shadow-sm dark:border-white/[0.07] dark:bg-white/[0.03]',
  medium:
    'border border-border/70 border-l-[3px] border-l-amber-500/60 bg-muted/25 text-foreground shadow-sm dark:border-white/[0.07] dark:bg-white/[0.03]',
  low: 'border border-border/70 bg-muted/20 text-foreground dark:border-white/[0.07] dark:bg-white/[0.03]',
};

export function InsightsDisplay({
  objections,
  insights,
  className,
}: InsightsDisplayProps) {
  if (!objections?.length && !insights) return null;

  const industryTrends = (insights?.industry_trends as string[]) || [];
  const painPoints = (insights?.common_pain_points as string[]) || [];
  const talkTracks =
    (insights?.recommended_talk_tracks as Array<{
      scenario: string;
      approach: string;
    }>) || [];

  return (
    <div className={cn('space-y-6', className)}>
      {/* Objections */}
      {objections && objections.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-muted-foreground" aria-hidden />
            <h3 className="text-sn-base font-semibold tracking-tight text-foreground">
              Likely objections ({objections.length})
            </h3>
          </div>
          <div className="space-y-2">
            {objections.map((obj, i) => {
              const sevKey = (obj.severity || 'low').toLowerCase();
              return (
              <div
                key={i}
                className={cn(
                  'rounded-xl border p-3.5',
                  SEVERITY_COLORS[sevKey] || SEVERITY_COLORS.low,
                )}
              >
                <p className="text-sm font-medium">&ldquo;{obj.objection}&rdquo;</p>
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span className="capitalize">{obj.category}</span>
                  <span className="capitalize">{obj.severity}</span>
                  {obj.typical_role ? <span>{obj.typical_role}</span> : null}
                </div>
              </div>
            );
            })}
          </div>
        </div>
      )}

      {/* Industry Trends */}
      {industryTrends.length > 0 && (
        <div
          className={cn(
            'space-y-3 rounded-2xl border border-border/70 bg-muted/20 p-4 shadow-sm',
            'dark:border-white/[0.06] dark:bg-white/[0.03] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)]',
          )}
        >
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
            <h3 className="font-semibold text-foreground">Industry trends</h3>
          </div>
          <ul className="space-y-1.5">
            {industryTrends.map((trend, i) => (
              <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-foreground/25" />
                {trend}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Pain Points */}
      {painPoints.length > 0 && (
        <div
          className={cn(
            'space-y-3 rounded-2xl border border-border/70 bg-muted/20 p-4 shadow-sm',
            'dark:border-white/[0.06] dark:bg-white/[0.03] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)]',
          )}
        >
          <div className="flex items-center gap-2">
            <Lightbulb className="h-4 w-4 text-muted-foreground" />
            <h3 className="font-semibold text-foreground">Common pain points</h3>
          </div>
          <ul className="space-y-1.5">
            {painPoints.map((point, i) => (
              <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-foreground/25" />
                {point}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Talk Tracks */}
      {talkTracks.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-semibold text-foreground">Recommended talk tracks</h3>
          <div className="space-y-3">
            {talkTracks.map((track, i) => (
              <div
                key={i}
                className="rounded-xl border border-border/70 bg-muted/15 p-3.5 shadow-sm dark:border-white/[0.07] dark:bg-white/[0.04] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)]"
              >
                <p className="text-sm font-medium text-foreground">{track.scenario}</p>
                <p className="text-sm text-muted-foreground mt-1">{track.approach}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
