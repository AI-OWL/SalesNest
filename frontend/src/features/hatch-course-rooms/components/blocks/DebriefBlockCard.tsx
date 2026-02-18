'use client';

import { useState } from 'react';
import { Mail, BarChart3, Target, CheckCircle2, TrendingUp } from 'lucide-react';
import type { DebriefBlock as DebriefBlockType } from '../../types';
import { BlockCardHeader } from './BlockCardHeader';

interface DebriefBlockCardProps {
  block: DebriefBlockType;
  isCompleted: boolean;
  onMarkComplete: () => void;
}

/** Returns the CSS variable name for a score level */
const scoreToken = (v: number) =>
  v >= 80 ? 'success' : v >= 60 ? 'accent' : 'destructive';

const scoreGrade = (v: number) =>
  v >= 80 ? 'Excellent' : v >= 60 ? 'Good' : 'Needs Work';

export function DebriefBlockCard({ block, isCompleted, onMarkComplete }: DebriefBlockCardProps) {
  const [commitment, setCommitment] = useState('');
  const { consequenceEmail, skillScores, commitmentPrompt, commitmentPlaceholder } = block.content;

  const scoreEntries = skillScores ? Object.entries(skillScores) : [];
  const canComplete = commitment.trim().length >= 10;

  return (
    <div className="space-y-7">
      <BlockCardHeader
        icon={<Mail className="w-5 h-5 text-primary" />}
        title={block.title}
        isCompleted={isCompleted}
      />

      {/* Consequence email */}
      <div className="rounded-2xl overflow-hidden shadow-xl border-[1.5px] border-primary/20">
        <div
          className="h-1.5"
          style={{ background: 'linear-gradient(90deg, hsl(var(--primary)), hsl(var(--primary) / 0.6), hsl(var(--primary)))' }}
        />

        <div className="p-6 bg-primary/5">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center shadow-sm bg-primary/10">
              <Mail className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h3 className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-primary">
                What the prospect took away
              </h3>
              <p className="text-xs mt-0.5 text-muted-foreground">
                Based on your call performance
              </p>
            </div>
          </div>

          <div className="p-5 rounded-xl bg-card border border-primary/10">
            <p className="text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">
              {consequenceEmail}
            </p>
          </div>
        </div>
      </div>

      {/* Skill scores */}
      {scoreEntries.length > 0 && (
        <div className="rounded-2xl overflow-hidden shadow-xl border-[1.5px] border-success/20">
          <div
            className="h-1.5"
            style={{ background: 'linear-gradient(90deg, hsl(var(--success)), hsl(var(--success) / 0.6), hsl(var(--success)))' }}
          />

          <div className="p-6 bg-success/5">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shadow-sm bg-success/10">
                  <BarChart3 className="w-5 h-5 text-success" />
                </div>
                <div>
                  <h3 className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-success">
                    Skill Scores
                  </h3>
                  <p className="text-xs mt-0.5 text-muted-foreground">
                    Your performance breakdown
                  </p>
                </div>
              </div>

              {/* Average score */}
              <div className="text-right">
                <div className="text-xs font-semibold text-muted-foreground">Avg</div>
                <div
                  className="text-2xl font-bold"
                  style={{
                    color: `hsl(var(--${scoreToken(scoreEntries.reduce((sum, [, v]) => sum + Number(v), 0) / scoreEntries.length)}))`,
                  }}
                >
                  {Math.round(scoreEntries.reduce((sum, [, v]) => sum + Number(v), 0) / scoreEntries.length)}%
                </div>
              </div>
            </div>

            <div className="space-y-4">
              {scoreEntries.map(([skill, score]) => {
                const numScore = Number(score);
                const token = scoreToken(numScore);

                return (
                  <div
                    key={skill}
                    className="p-4 rounded-xl bg-card border border-success/10"
                  >
                    <div className="flex items-center justify-between mb-2.5">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold capitalize text-foreground">
                          {skill.replace(/_/g, ' ')}
                        </span>
                        <span
                          className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                          style={{
                            background: `hsl(var(--${token}) / 0.1)`,
                            color: `hsl(var(--${token}))`,
                          }}
                        >
                          {scoreGrade(numScore)}
                        </span>
                      </div>
                      <span
                        className="text-lg font-bold tabular-nums"
                        style={{ color: `hsl(var(--${token}))` }}
                      >
                        {score}%
                      </span>
                    </div>

                    <div className="w-full h-2.5 rounded-full overflow-hidden bg-muted">
                      <div
                        className="h-full rounded-full transition-all duration-1000 relative overflow-hidden"
                        style={{
                          width: `${score}%`,
                          background: `linear-gradient(90deg, hsl(var(--${token})), hsl(var(--${token}) / 0.8))`,
                        }}
                      >
                        <div
                          className="absolute inset-0 animate-pulse"
                          style={{
                            background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.3), transparent)',
                          }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Commitment */}
      {!isCompleted && (
        <>
          <div className="rounded-2xl overflow-hidden shadow-xl border-[1.5px] border-primary/20">
            <div
              className="h-1.5"
              style={{ background: 'linear-gradient(90deg, hsl(var(--primary)), hsl(var(--primary) / 0.6), hsl(var(--primary)))' }}
            />

            <div className="p-6 bg-primary/5">
              <div className="flex items-center gap-3 mb-5">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shadow-sm bg-primary/10">
                  <Target className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <h3 className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-primary">
                    Real-world commitment
                  </h3>
                  <p className="text-xs mt-0.5 text-muted-foreground">
                    Apply what you learned
                  </p>
                </div>
              </div>

              <p className="text-sm mb-4 leading-relaxed text-foreground">
                {commitmentPrompt}
              </p>

              <div className="relative">
                <textarea
                  value={commitment}
                  onChange={(e) => setCommitment(e.target.value)}
                  placeholder={commitmentPlaceholder ?? 'e.g. I will ask one discovery question before pitching in my next call.'}
                  rows={4}
                  className={`w-full rounded-xl px-5 py-4 text-sm resize-y focus:outline-none transition-all shadow-sm bg-card text-foreground border-2 ${
                    commitment.length > 0
                      ? canComplete ? 'border-success' : 'border-primary/50'
                      : 'border-border'
                  }`}
                  style={{
                    boxShadow: commitment.length > 0
                      ? canComplete
                        ? '0 0 0 3px hsl(var(--success) / 0.15)'
                        : '0 0 0 3px hsl(var(--primary) / 0.1)'
                      : 'none',
                  }}
                />

                {commitment.length > 0 && (
                  <div className="absolute bottom-3 right-4">
                    <span
                      className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                        canComplete ? 'text-success bg-success/10' : 'text-muted-foreground bg-muted'
                      }`}
                    >
                      {canComplete ? '✓ Ready' : `${11 - commitment.length} more`}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onMarkComplete}
            disabled={!canComplete}
            className="w-full py-5 px-8 rounded-xl font-bold text-lg text-primary-foreground transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100 shadow-xl flex items-center justify-center gap-3 group relative overflow-hidden"
            style={{
              background: canComplete
                ? 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--primary-hover)))'
                : 'hsl(var(--muted))',
              boxShadow: canComplete
                ? '0 4px 24px hsl(var(--primary) / 0.35), inset 0 1px 0 rgba(255,255,255,0.2)'
                : 'none',
            }}
          >
            {canComplete && (
              <div
                className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000"
                style={{
                  background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.2), transparent)',
                }}
              />
            )}
            <CheckCircle2 className="w-5 h-5 relative" />
            <span className="relative">Complete debrief</span>
          </button>
        </>
      )}
    </div>
  );
}
