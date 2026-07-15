'use client';

import { Check, Mic, Target } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { humanizeDisplayList, PRACTICE_AGAIN_WITH_HATCH } from '@/lib/copy/humanize';

interface FeedbackCardsProps {
  strengths: string[];
  improvements: string[];
  nextSteps: string[];
  onPracticeWithBot?: () => void;
}

export function FeedbackCards({
  strengths,
  improvements,
  nextSteps,
  onPracticeWithBot,
}: FeedbackCardsProps) {
  if (strengths.length === 0 && improvements.length === 0 && nextSteps.length === 0) {
    return null;
  }

  const showBotPractice =
    improvements.length > 0 || nextSteps.length > 0 || Boolean(onPracticeWithBot);

  const friendlyStrengths = humanizeDisplayList(strengths);
  const friendlyImprovements = humanizeDisplayList(improvements);
  const friendlyNextSteps = humanizeDisplayList(nextSteps);

  return (
    <>
      {(friendlyStrengths.length > 0 || friendlyImprovements.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {friendlyStrengths.length > 0 && (
            <div className="bg-card rounded-2xl border border-border shadow-card p-6">
              <h2 className="text-sm font-bold uppercase tracking-wide text-foreground mb-4">
                What landed
              </h2>
              <div className="space-y-3">
                {friendlyStrengths.map((item, i) => (
                  <div key={i} className="flex gap-3 rounded-xl p-3 bg-success/10 border border-success/20">
                    <div className="flex-shrink-0 w-7 h-7 rounded-full bg-success/20 flex items-center justify-center">
                      <Check className="w-4 h-4 text-success" />
                    </div>
                    <p className="text-sm text-foreground leading-relaxed">{item}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {friendlyImprovements.length > 0 && (
            <div className="bg-card rounded-2xl border border-border shadow-card p-6">
              <h2 className="text-sm font-bold uppercase tracking-wide text-foreground mb-4">
                Level up next
              </h2>
              <div className="space-y-3">
                {friendlyImprovements.map((item, i) => (
                  <div key={i} className="flex gap-3 rounded-xl p-3 bg-warning/10 border border-warning/20">
                    <div className="flex-shrink-0 w-7 h-7 rounded-full bg-warning/20 flex items-center justify-center">
                      <Target className="w-4 h-4 text-warning" />
                    </div>
                    <p className="text-sm text-foreground leading-relaxed">{item}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {showBotPractice && (
        <div className="bg-card rounded-2xl border border-border shadow-card p-6">
          <h2 className="mb-2 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-foreground">
            <Mic className="h-4 w-4 text-primary" aria-hidden />
            {PRACTICE_AGAIN_WITH_HATCH}
          </h2>
          <p className="mb-4 text-sm leading-relaxed text-muted-foreground">
            Hop back in with Hatch. Another quick rep is the fastest way to turn these tips into muscle memory.
          </p>
          {friendlyNextSteps.length > 0 && (
            <div className="mb-4 space-y-3">
              {friendlyNextSteps.map((item, i) => (
                <div key={i} className="flex gap-3 rounded-xl p-3 bg-accent/10 border border-accent/20">
                  <div className="flex-shrink-0 w-7 h-7 rounded-full bg-accent/20 flex items-center justify-center">
                    <span className="text-xs font-bold text-accent">{i + 1}</span>
                  </div>
                  <p className="text-sm text-foreground leading-relaxed">{item}</p>
                </div>
              ))}
            </div>
          )}
          {onPracticeWithBot ? (
            <Button type="button" className="w-full sm:w-auto" size="lg" onClick={onPracticeWithBot}>
              {PRACTICE_AGAIN_WITH_HATCH}
            </Button>
          ) : null}
        </div>
      )}
    </>
  );
}
