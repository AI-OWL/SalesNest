'use client'

/**
 * PracticeDetailModal Component
 *
 * Full-screen modal showing detailed practice session results
 * including scores, objection breakdown, feedback, and transcript
 */

import { useState, useEffect, useCallback } from 'react'
import { PracticeSessionDetail } from '@/types'
import { getPracticeSessionDetail } from '@/features/training/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  X,
  CheckCircle2,
  XCircle,
  TrendingUp,
  Target,
  Loader2,
  AlertCircle,
  Mic,
  MessageSquare,
  Timer,
  BarChart2,
  User,
  Bot,
  Lightbulb,
  ArrowLeft,
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface PracticeDetailModalProps {
  isOpen: boolean
  sessionId: string | null
  token: string
  onClose: () => void
}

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

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

// Score category config
const scoreCategories = [
  { key: 'tonality', label: 'Tonality & Confidence', icon: Mic },
  { key: 'pacing', label: 'Pacing & Energy', icon: Timer },
  { key: 'objection_handling', label: 'Objection Handling', icon: MessageSquare },
  { key: 'talk_listen_ratio', label: 'Talk/Listen Balance', icon: BarChart2 },
] as const

export function PracticeDetailModal({
  isOpen,
  sessionId,
  token,
  onClose,
}: PracticeDetailModalProps) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [detail, setDetail] = useState<PracticeSessionDetail | null>(null)

  const loadDetail = useCallback(async () => {
    if (!sessionId) return

    setLoading(true)
    setError(null)

    try {
      const data = await getPracticeSessionDetail(sessionId, { token })
      setDetail(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load session details')
    } finally {
      setLoading(false)
    }
  }, [sessionId, token])

  useEffect(() => {
    if (isOpen && sessionId) {
      loadDetail()
    }
  }, [isOpen, sessionId, loadDetail])

  if (!isOpen) return null

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/50 z-[110]" onClick={onClose} />

      {/* Modal - Full screen on mobile, large on desktop */}
      <div className="fixed inset-0 md:inset-4 lg:inset-8 bg-background border border-border md:rounded-xl shadow-elevated z-[120] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 md:px-6 py-4 border-b border-border bg-surface">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={onClose} className="md:hidden">
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div>
              <h2 className="font-bold text-lg text-foreground">Practice Session Details</h2>
              {detail && (
                <p className="text-sm text-muted-foreground">
                  {detail.persona_name} • {formatDuration(detail.duration_seconds)}
                </p>
              )}
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} className="hidden md:flex">
            <X className="w-5 h-5" />
          </Button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-hidden">
          {/* Loading State */}
          {loading && (
            <div className="flex flex-col items-center justify-center h-full">
              <Loader2 className="w-12 h-12 text-primary animate-spin mb-4" />
              <p className="text-muted-foreground">Loading session details...</p>
            </div>
          )}

          {/* Error State */}
          {error && !loading && (
            <div className="flex flex-col items-center justify-center h-full">
              <AlertCircle className="w-12 h-12 text-destructive mb-4" />
              <h3 className="font-semibold text-foreground mb-1">Failed to Load</h3>
              <p className="text-sm text-muted-foreground mb-4">{error}</p>
              <Button variant="outline" onClick={loadDetail}>
                Try Again
              </Button>
            </div>
          )}

          {/* Detail View */}
          {detail && !loading && !error && (
            <Tabs defaultValue="overview" className="h-full flex flex-col">
              <div className="px-4 md:px-6 pt-4 border-b border-border">
                <TabsList className="w-full grid grid-cols-3">
                  <TabsTrigger value="overview">Overview</TabsTrigger>
                  <TabsTrigger value="objections">
                    Objections
                    {detail.objections.total_raised > 0 && (
                      <Badge variant="secondary" size="sm" className="ml-1.5 px-1.5 text-[10px]">
                        {detail.objections.total_overcome}/{detail.objections.total_raised}
                      </Badge>
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="transcript">Transcript</TabsTrigger>
                </TabsList>
              </div>

              {/* Overview Tab */}
              <TabsContent value="overview" className="flex-1 overflow-auto p-4 md:p-6 mt-0">
                <div className="max-w-3xl mx-auto space-y-6">
                  {/* Overall Score */}
                  <Card className="bg-gradient-to-br from-primary/10 to-primary/5 border-primary/20">
                    <CardContent className="p-6">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm text-muted-foreground mb-1">Overall Score</p>
                          <div className="flex items-baseline gap-2">
                            <span className={cn('text-5xl font-bold', getScoreColor(detail.scores.overall))}>
                              {detail.scores.overall}
                            </span>
                            <span className="text-xl text-muted-foreground">/100</span>
                          </div>
                          <Badge variant="outline" className="mt-2">
                            {getScoreLabel(detail.scores.overall)}
                          </Badge>
                        </div>
                        <div className="text-right">
                          <p className="text-sm text-muted-foreground">Objections</p>
                          <p className="text-2xl font-bold">
                            <span className="text-green-500">{detail.objections.total_overcome}</span>
                            <span className="text-muted-foreground">/</span>
                            <span className="text-foreground">{detail.objections.total_raised}</span>
                          </p>
                          <p className="text-xs text-muted-foreground">overcome</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Score Breakdown */}
                  <div>
                    <h3 className="font-semibold text-foreground mb-4">Score Breakdown</h3>
                    <div className="grid gap-4 md:grid-cols-2">
                      {scoreCategories.map(({ key, label, icon: Icon }) => {
                        const score = detail.scores[key]
                        return (
                          <Card key={key}>
                            <CardContent className="p-4">
                              <div className="flex items-center gap-3">
                                <div className={cn('w-10 h-10 rounded-lg flex items-center justify-center', getProgressColor(score) + '/20')}>
                                  <Icon className={cn('w-5 h-5', getScoreColor(score))} />
                                </div>
                                <div className="flex-1">
                                  <div className="flex items-center justify-between mb-1">
                                    <span className="text-sm font-medium text-foreground">{label}</span>
                                    <span className={cn('text-lg font-bold', getScoreColor(score))}>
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
                            </CardContent>
                          </Card>
                        )
                      })}
                    </div>
                  </div>

                  {/* Strengths & Improvements */}
                  <div className="grid gap-6 md:grid-cols-2">
                    {/* Strengths */}
                    {detail.strengths.length > 0 && (
                      <div>
                        <h3 className="font-semibold text-foreground mb-3 flex items-center gap-2">
                          <CheckCircle2 className="w-5 h-5 text-green-500" />
                          Strengths
                        </h3>
                        <ul className="space-y-2">
                          {detail.strengths.map((strength, i) => (
                            <li key={i} className="flex items-start gap-2 text-sm">
                              <span className="text-green-500 mt-0.5">•</span>
                              <span className="text-muted-foreground">{strength}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Improvements */}
                    {detail.improvements.length > 0 && (
                      <div>
                        <h3 className="font-semibold text-foreground mb-3 flex items-center gap-2">
                          <TrendingUp className="w-5 h-5 text-amber-500" />
                          Areas for Improvement
                        </h3>
                        <ul className="space-y-2">
                          {detail.improvements.map((improvement, i) => (
                            <li key={i} className="flex items-start gap-2 text-sm">
                              <span className="text-amber-500 mt-0.5">•</span>
                              <span className="text-muted-foreground">{improvement}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Next Steps */}
                  {detail.next_steps.length > 0 && (
                    <div>
                      <h3 className="font-semibold text-foreground mb-3 flex items-center gap-2">
                        <Target className="w-5 h-5 text-primary" />
                        Next Steps
                      </h3>
                      <div className="space-y-2">
                        {detail.next_steps.map((step, i) => (
                          <div key={i} className="flex items-start gap-3 p-3 bg-primary/5 rounded-lg">
                            <span className="w-6 h-6 rounded-full bg-primary/20 text-primary flex items-center justify-center text-sm font-bold shrink-0">
                              {i + 1}
                            </span>
                            <span className="text-sm text-foreground">{step}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </TabsContent>

              {/* Objections Tab */}
              <TabsContent value="objections" className="flex-1 overflow-auto p-4 md:p-6 mt-0">
                <div className="max-w-3xl mx-auto">
                  {detail.objections.total_raised === 0 ? (
                    <div className="text-center py-12">
                      <MessageSquare className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                      <h3 className="font-semibold text-foreground mb-2">No Objections Raised</h3>
                      <p className="text-sm text-muted-foreground">
                        The buyer didn&apos;t raise any objections during this session.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-6">
                      {/* Summary */}
                      <div className="flex items-center gap-4 p-4 bg-muted/50 rounded-lg">
                        <div className="text-center">
                          <p className="text-3xl font-bold text-foreground">{detail.objections.total_raised}</p>
                          <p className="text-xs text-muted-foreground">Objections</p>
                        </div>
                        <div className="h-12 w-px bg-border" />
                        <div className="text-center">
                          <p className="text-3xl font-bold text-green-500">{detail.objections.total_overcome}</p>
                          <p className="text-xs text-muted-foreground">Overcome</p>
                        </div>
                        <div className="h-12 w-px bg-border" />
                        <div className="text-center">
                          <p className="text-3xl font-bold text-red-500">
                            {detail.objections.total_raised - detail.objections.total_overcome}
                          </p>
                          <p className="text-xs text-muted-foreground">Missed</p>
                        </div>
                      </div>

                      {/* Objection Details */}
                      <div className="space-y-4">
                        {detail.objections.details.map((obj, i) => (
                          <Card key={i} className={cn(obj.overcome ? 'border-green-500/30' : 'border-red-500/30')}>
                            <CardContent className="p-4">
                              {/* Header */}
                              <div className="flex items-start gap-3 mb-4">
                                <div className={cn(
                                  'w-8 h-8 rounded-full flex items-center justify-center shrink-0',
                                  obj.overcome ? 'bg-green-500/20' : 'bg-red-500/20'
                                )}>
                                  {obj.overcome ? (
                                    <CheckCircle2 className="w-4 h-4 text-green-500" />
                                  ) : (
                                    <XCircle className="w-4 h-4 text-red-500" />
                                  )}
                                </div>
                                <div className="flex-1">
                                  <div className="flex items-center gap-2 mb-1">
                                    <Badge variant={obj.overcome ? 'default' : 'destructive'} size="sm">
                                      {obj.overcome ? 'Overcome' : 'Not Overcome'}
                                    </Badge>
                                  </div>
                                  <p className="font-medium text-foreground">&quot;{obj.objection}&quot;</p>
                                </div>
                              </div>

                              {/* Your Response */}
                              <div className="mb-4 pl-11">
                                <p className="text-xs text-muted-foreground mb-1">Your Response:</p>
                                <p className="text-sm text-foreground bg-muted/50 p-3 rounded-lg">
                                  &quot;{obj.rep_response}&quot;
                                </p>
                              </div>

                              {/* Better Response (if not overcome) */}
                              {obj.better_response && (
                                <div className="pl-11">
                                  <p className="text-xs text-primary mb-1 flex items-center gap-1">
                                    <Lightbulb className="w-3 h-3" />
                                    Better Approach:
                                  </p>
                                  <p className="text-sm text-foreground bg-primary/5 p-3 rounded-lg border border-primary/20">
                                    &quot;{obj.better_response}&quot;
                                  </p>
                                </div>
                              )}
                            </CardContent>
                          </Card>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </TabsContent>

              {/* Transcript Tab */}
              <TabsContent value="transcript" className="flex-1 overflow-auto p-4 md:p-6 mt-0">
                <div className="max-w-3xl mx-auto">
                  {detail.transcript.length === 0 ? (
                    <div className="text-center py-12">
                      <MessageSquare className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                      <h3 className="font-semibold text-foreground mb-2">No Transcript Available</h3>
                      <p className="text-sm text-muted-foreground">
                        The transcript for this session is not available.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {detail.transcript.map((entry, i) => (
                        <div
                          key={i}
                          className={cn(
                            'flex gap-3',
                            entry.speaker === 'user' ? 'flex-row-reverse' : ''
                          )}
                        >
                          <div className={cn(
                            'w-8 h-8 rounded-full flex items-center justify-center shrink-0',
                            entry.speaker === 'user' ? 'bg-primary/20' : 'bg-muted'
                          )}>
                            {entry.speaker === 'user' ? (
                              <User className="w-4 h-4 text-primary" />
                            ) : (
                              <Bot className="w-4 h-4 text-muted-foreground" />
                            )}
                          </div>
                          <div className={cn(
                            'flex-1 max-w-[80%] p-3 rounded-lg',
                            entry.speaker === 'user'
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-muted'
                          )}>
                            <p className="text-sm">{entry.message}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </TabsContent>
            </Tabs>
          )}
        </div>

        {/* Footer */}
        <div className="flex-shrink-0 px-4 md:px-6 py-4 border-t border-border bg-surface">
          <div className="flex justify-end">
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      </div>
    </>
  )
}
