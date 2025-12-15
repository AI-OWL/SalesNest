'use client'

/**
 * GradingResultsModal Component
 *
 * Shows AI grading results after a practice call ends
 * Displays scores, strengths, improvements, and next steps
 */

import { DetailedSessionScore } from '@/types'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import {
  X,
  CheckCircle2,
  TrendingUp,
  Target,
  Loader2,
  AlertCircle,
  Mic,
  MessageSquare,
  Timer,
  BarChart2,
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface GradingResultsModalProps {
  isOpen: boolean
  isLoading: boolean
  error: string | null
  scores: DetailedSessionScore | null
  personaName: string
  leadName: string
  onClose: () => void
  onRetry?: () => void
}

// Score category config
const scoreCategories = [
  { key: 'tonality', label: 'Tonality & Confidence', icon: Mic },
  { key: 'pacing', label: 'Pacing & Energy', icon: Timer },
  { key: 'objection_handling', label: 'Objection Handling', icon: MessageSquare },
  { key: 'talk_listen_ratio', label: 'Talk/Listen Balance', icon: BarChart2 },
] as const

function getScoreColor(score: number): string {
  if (score >= 80) return 'text-green-500'
  if (score >= 60) return 'text-amber-500'
  return 'text-red-500'
}

function getScoreLabel(score: number): string {
  if (score >= 90) return 'Excellent'
  if (score >= 80) return 'Great'
  if (score >= 70) return 'Good'
  if (score >= 60) return 'Fair'
  return 'Needs Work'
}

function getProgressColor(score: number): string {
  if (score >= 80) return 'bg-green-500'
  if (score >= 60) return 'bg-amber-500'
  return 'bg-red-500'
}

export function GradingResultsModal({
  isOpen,
  isLoading,
  error,
  scores,
  personaName,
  leadName,
  onClose,
  onRetry,
}: GradingResultsModalProps) {
  if (!isOpen) return null

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 z-[110]"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="fixed inset-4 md:inset-auto md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:w-[600px] md:max-h-[85vh] bg-background border border-border rounded-xl shadow-elevated z-[120] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-surface">
          <div>
            <h2 className="font-bold text-lg text-foreground">Practice Results</h2>
            <p className="text-sm text-muted-foreground">
              {personaName} call with {leadName}
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="w-5 h-5" />
          </Button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* Loading State */}
          {isLoading && (
            <div className="flex flex-col items-center justify-center py-16">
              <Loader2 className="w-12 h-12 text-primary animate-spin mb-4" />
              <h3 className="font-semibold text-foreground mb-1">Analyzing Your Call</h3>
              <p className="text-sm text-muted-foreground text-center">
                AI is reviewing your transcript and audio for detailed feedback...
              </p>
            </div>
          )}

          {/* Error State */}
          {error && !isLoading && (
            <div className="flex flex-col items-center justify-center py-16">
              <AlertCircle className="w-12 h-12 text-destructive mb-4" />
              <h3 className="font-semibold text-foreground mb-1">Analysis Failed</h3>
              <p className="text-sm text-muted-foreground text-center mb-4">{error}</p>
              {onRetry && (
                <Button variant="outline" onClick={onRetry}>
                  Try Again
                </Button>
              )}
            </div>
          )}

          {/* Results */}
          {scores && !isLoading && !error && (
            <div className="space-y-6">
              {/* Overall Score */}
              <Card className="bg-gradient-to-br from-primary/10 to-primary/5 border-primary/20">
                <CardContent className="p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-muted-foreground mb-1">Overall Score</p>
                      <div className="flex items-baseline gap-2">
                        <span className={cn('text-4xl font-bold', getScoreColor(scores.scores.overall))}>
                          {scores.scores.overall}
                        </span>
                        <span className="text-lg text-muted-foreground">/100</span>
                      </div>
                      <Badge variant="outline" className="mt-2">
                        {getScoreLabel(scores.scores.overall)}
                      </Badge>
                    </div>
                    <div className="w-24 h-24 rounded-full border-4 border-primary/20 flex items-center justify-center">
                      <span className={cn('text-2xl font-bold', getScoreColor(scores.scores.overall))}>
                        {scores.scores.overall >= 70 ? '✓' : '→'}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Score Breakdown */}
              <div>
                <h3 className="font-semibold text-foreground mb-3">Score Breakdown</h3>
                <div className="space-y-3">
                  {scoreCategories.map(({ key, label, icon: Icon }) => {
                    const score = scores.scores[key]
                    return (
                      <div key={key} className="flex items-center gap-3">
                        <Icon className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-sm text-foreground">{label}</span>
                            <span className={cn('text-sm font-semibold', getScoreColor(score))}>
                              {score}
                            </span>
                          </div>
                          <div className="h-2 bg-muted rounded-full overflow-hidden">
                            <div
                              className={cn('h-full rounded-full transition-all', getProgressColor(score))}
                              style={{ width: `${score}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Strengths */}
              {scores.strengths.length > 0 && (
                <div>
                  <h3 className="font-semibold text-foreground mb-3 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-green-500" />
                    Strengths
                  </h3>
                  <ul className="space-y-2">
                    {scores.strengths.map((strength, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm">
                        <span className="text-green-500 mt-0.5">•</span>
                        <span className="text-muted-foreground">{strength}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Areas for Improvement */}
              {scores.improvements.length > 0 && (
                <div>
                  <h3 className="font-semibold text-foreground mb-3 flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-amber-500" />
                    Areas for Improvement
                  </h3>
                  <ul className="space-y-2">
                    {scores.improvements.map((improvement, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm">
                        <span className="text-amber-500 mt-0.5">•</span>
                        <span className="text-muted-foreground">{improvement}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Next Steps */}
              {scores.next_steps.length > 0 && (
                <div>
                  <h3 className="font-semibold text-foreground mb-3 flex items-center gap-2">
                    <Target className="w-4 h-4 text-primary" />
                    Next Steps
                  </h3>
                  <ul className="space-y-2">
                    {scores.next_steps.map((step, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm">
                        <span className="text-primary font-semibold mt-0.5">{i + 1}.</span>
                        <span className="text-muted-foreground">{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex-shrink-0 px-6 py-4 border-t border-border bg-surface">
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
            {scores && (
              <Button onClick={onClose}>
                Practice Again
              </Button>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
