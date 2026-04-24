'use client';

import type { SessionScores, ObjectionAnalysis } from '@/types';

interface ScoreHeroProps {
  scores: SessionScores | null;
  xpAwarded?: number;
  objections?: ObjectionAnalysis;
  isGenerating: boolean;
  error?: string | null;
}

function getScoreTier(score: number) {
  if (score >= 70) return 'success' as const;
  if (score >= 50) return 'warning' as const;
  return 'primary' as const;
}

function getScoreLabel(score: number) {
  if (score >= 80) return 'Excellent';
  if (score >= 70) return 'Good Effort';
  if (score >= 50) return 'Needs Work';
  return 'Keep Practicing';
}

const tierStyles = {
  success: {
    stroke: 'hsl(var(--success))',
    glow: 'shadow-glow-success',
    badge: 'bg-success/15 text-success',
    bar: 'bg-success',
  },
  warning: {
    stroke: 'hsl(var(--warning))',
    glow: 'shadow-glow-warning',
    badge: 'bg-warning/15 text-warning',
    bar: 'bg-warning',
  },
  primary: {
    stroke: 'hsl(var(--primary))',
    glow: 'shadow-glow',
    badge: 'bg-primary/15 text-primary',
    bar: 'bg-primary',
  },
};

const CIRCUMFERENCE = 2 * Math.PI * 88;

export function ScoreHero({ scores, xpAwarded, objections, isGenerating, error }: ScoreHeroProps) {
  const hasScores = scores !== null;
  const overall = scores?.overall ?? 0;
  const tier = getScoreTier(overall);
  const colors = tierStyles[tier];

  const categories = [
    { label: 'Tonality & Confidence', value: scores?.tonality ?? 0 },
    { label: 'Pacing & Energy', value: scores?.pacing ?? 0 },
    { label: 'Objection Handling', value: scores?.objection_handling ?? 0 },
    { label: 'Talk/Listen Balance', value: scores?.talk_listen_ratio ?? 0 },
  ];

  return (
    <div className="bg-card rounded-2xl border border-border shadow-card p-6">
      <div className="flex flex-col lg:flex-row gap-8">
        {/* Left: Score circle */}
        <div className="flex flex-col items-center justify-center lg:w-1/3">
          <div className={`relative w-48 h-48 mb-4 rounded-full ${hasScores ? colors.glow : ''}`}>
            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 192 192">
              <circle
                cx="96" cy="96" r="88"
                stroke="hsl(var(--border))"
                strokeWidth="16"
                fill="none"
              />
              {hasScores && (
                <circle
                  cx="96" cy="96" r="88"
                  stroke={colors.stroke}
                  strokeWidth="16"
                  fill="none"
                  strokeDasharray={`${(overall / 100) * CIRCUMFERENCE} ${CIRCUMFERENCE}`}
                  strokeLinecap="round"
                  className="transition-all duration-700 ease-out"
                />
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              {hasScores ? (
                <>
                  <span className="text-5xl font-bold text-foreground">{overall}%</span>
                  <span className="text-sm text-muted-foreground uppercase tracking-wide mt-1">
                    Score
                  </span>
                </>
              ) : error ? (
                <>
                  <span className="text-3xl">⚠️</span>
                  <span className="text-xs text-muted-foreground text-center mt-1 px-4 leading-tight">
                    Scoring failed
                  </span>
                </>
              ) : isGenerating ? (
                <>
                  <div className="h-8 w-8 animate-spin rounded-full border-2 border-emerald-500/40 border-t-emerald-500 mb-1" />
                  <span className="text-xs text-primary uppercase tracking-wide font-semibold">
                    Analyzing…
                  </span>
                </>
              ) : (
                <>
                  <span className="text-4xl font-bold text-muted-foreground">—</span>
                  <span className="text-sm text-muted-foreground uppercase tracking-wide mt-1">
                    Score
                  </span>
                </>
              )}
            </div>
          </div>

          {hasScores ? (
            <span className={`px-4 py-1.5 rounded-full text-sm font-semibold ${colors.badge}`}>
              {getScoreLabel(overall)}
            </span>
          ) : error ? (
            <span className="px-4 py-1.5 bg-destructive/10 rounded-full text-sm font-medium text-destructive max-w-[200px] text-center">
              {error}
            </span>
          ) : (
            <span className="px-4 py-1.5 bg-muted rounded-full text-sm font-medium text-muted-foreground">
              {isGenerating ? 'Analyzing…' : '—'}
            </span>
          )}

          {hasScores && xpAwarded != null && xpAwarded > 0 && (
            <span className="mt-2 px-3 py-1 rounded-full text-xs font-semibold bg-accent/15 text-accent">
              +{xpAwarded} XP
            </span>
          )}
        </div>

        {/* Right: Score breakdown */}
        <div className="flex-1">
          <h2 className="text-sm font-bold uppercase tracking-wide text-foreground mb-5">
            Score Breakdown
          </h2>

          <div className="space-y-5">
            {categories.map((cat) => {
              const catTier = getScoreTier(cat.value);
              const catBar = tierStyles[catTier].bar;
              return (
                <div key={cat.label}>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-sm font-medium text-foreground">{cat.label}</span>
                    <span className="text-sm font-bold text-foreground">
                      {hasScores ? cat.value : '—'}
                    </span>
                  </div>
                  <div className="h-2.5 bg-muted rounded-full overflow-hidden shadow-[inset_0_1px_3px_rgba(0,0,0,0.12)]">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ease-out ${hasScores ? catBar : 'bg-border-strong'}`}
                      style={{ width: hasScores ? `${cat.value}%` : '0%' }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Session info pills */}
          {hasScores && objections && objections.total_raised > 0 && (
            <div className="flex flex-wrap gap-2 mt-5 pt-4 border-t border-border">
              <span className="px-3 py-1 rounded-full text-xs font-medium bg-muted text-muted-foreground">
                {objections.total_overcome}/{objections.total_raised} objections handled
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
