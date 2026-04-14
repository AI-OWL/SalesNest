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

const SEVERITY_COLORS: Record<string, string> = {
  high: 'bg-destructive/10 text-destructive border-destructive/30',
  medium: 'bg-warning/10 text-warning border-warning/30',
  low: 'bg-muted text-muted-foreground border-border',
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
            <AlertTriangle className="h-5 w-5 text-warning" />
            <h3 className="font-semibold text-foreground">
              Generated Objections ({objections.length})
            </h3>
          </div>
          <div className="space-y-2">
            {objections.map((obj, i) => (
              <div
                key={i}
                className={cn(
                  'rounded-xl border p-3',
                  SEVERITY_COLORS[obj.severity] || SEVERITY_COLORS.low,
                )}
              >
                <p className="text-sm font-medium">&ldquo;{obj.objection}&rdquo;</p>
                <div className="flex gap-3 mt-2 text-xs">
                  <span className="capitalize">Category: {obj.category}</span>
                  <span className="capitalize">Severity: {obj.severity}</span>
                  {obj.typical_role && <span>Role: {obj.typical_role}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Industry Trends */}
      {industryTrends.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-muted-foreground" />
            <h3 className="font-semibold text-foreground">Industry Trends</h3>
          </div>
          <ul className="space-y-1.5">
            {industryTrends.map((trend, i) => (
              <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-[var(--sn-red)]/55" />
                {trend}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Pain Points */}
      {painPoints.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Lightbulb className="h-5 w-5 text-muted-foreground" />
            <h3 className="font-semibold text-foreground">Common Pain Points</h3>
          </div>
          <ul className="space-y-1.5">
            {painPoints.map((point, i) => (
              <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-[var(--sn-red)]/45" />
                {point}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Talk Tracks */}
      {talkTracks.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-semibold text-foreground">Recommended Talk Tracks</h3>
          <div className="space-y-3">
            {talkTracks.map((track, i) => (
              <div
                key={i}
                className="rounded-xl border border-border/70 bg-muted/10 p-3 dark:border-white/10"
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
