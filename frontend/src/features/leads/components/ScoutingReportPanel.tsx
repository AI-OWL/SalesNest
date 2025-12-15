'use client'

/**
 * ScoutingReportPanel Component
 *
 * Right-side slide-out panel showing full scouting report for a lead
 */

import { Lead, ScoutingReport } from '@/types'
import { PracticeGrade } from '@/features/training/api'

type DISCType = 'D' | 'I' | 'S' | 'C'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  X,
  Phone,
  Search,
  User,
  Briefcase,
  Brain,
  MessageSquare,
  Lightbulb,
  AlertTriangle,
  ExternalLink,
  Linkedin,
  Mail,
  Building,
  GraduationCap,
  Award,
  Loader2,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  Mic,
  Timer,
  BarChart2,
  CheckCircle2,
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface ResearchProgress {
  isResearching: boolean
  currentAgent: string | null
  message: string | null
  progress: number
}

interface ScoutingReportPanelProps {
  lead: Lead
  report: ScoutingReport | null
  loading: boolean
  error: string | null
  isCallActive: boolean
  researchProgress?: ResearchProgress
  practiceGrades?: PracticeGrade[]
  onClose: () => void
  onStartResearch: () => void
  onStartCall: () => void
}

// Extract primary DISC letter from full description
function extractDISCLetter(discDescription?: string): DISCType | null {
  if (!discDescription) return null
  const upper = discDescription.toUpperCase()
  // Look for pattern like "(C)" or "(D)"
  const parenMatch = upper.match(/\(([DISC])\)/)
  if (parenMatch) return parenMatch[1] as DISCType
  // Look for first letter if it's D, I, S, or C
  if (upper[0] && 'DISC'.includes(upper[0])) return upper[0] as DISCType
  // Look for keywords
  if (upper.includes('DOMINANT')) return 'D'
  if (upper.includes('INFLUENTIAL') || upper.includes('INFLUENCER')) return 'I'
  if (upper.includes('STEADY')) return 'S'
  if (upper.includes('CONSCIENTIOUS') || upper.includes('COMPLIANT')) return 'C'
  return null
}

// DISC type styling
const discStyles: Record<DISCType, { bg: string; text: string; label: string; description: string }> = {
  D: {
    bg: 'bg-red-500',
    text: 'text-white',
    label: 'Dominant',
    description: 'Direct, results-oriented, decisive',
  },
  I: {
    bg: 'bg-amber-500',
    text: 'text-white',
    label: 'Influential',
    description: 'Enthusiastic, optimistic, collaborative',
  },
  S: {
    bg: 'bg-green-500',
    text: 'text-white',
    label: 'Steady',
    description: 'Patient, reliable, team-oriented',
  },
  C: {
    bg: 'bg-blue-500',
    text: 'text-white',
    label: 'Conscientious',
    description: 'Analytical, detail-focused, systematic',
  },
}

// Helper functions for practice grades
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

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function ScoutingReportPanel({
  lead,
  report,
  loading,
  error,
  isCallActive,
  researchProgress,
  practiceGrades = [],
  onClose,
  onStartResearch,
  onStartCall,
}: ScoutingReportPanelProps) {
  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2)
  }

  const discDescription = report?.personality.predicted_disc_type  // Full description
  const discLetter = extractDISCLetter(discDescription)  // Just the letter for styling
  const discInfo = discLetter ? discStyles[discLetter] : null

  return (
    <div
      className={cn(
        'fixed top-0 right-0 h-full bg-background border-l border-border shadow-elevated z-50',
        'w-full md:w-[500px] lg:w-[600px]',
        'transform transition-transform duration-300 ease-out',
        'flex flex-col'
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-border bg-surface">
        <div className="flex items-center gap-3">
          <Avatar className={cn('w-12 h-12 border-2', discInfo?.bg || 'bg-gradient-primary')}>
            <AvatarFallback className={cn('font-bold text-lg', discInfo?.bg || 'bg-gradient-primary', 'text-white')}>
              {getInitials(lead.full_name)}
            </AvatarFallback>
          </Avatar>
          <div>
            <h2 className="font-bold text-lg text-foreground">{lead.full_name}</h2>
            {lead.job_title && lead.company_name && (
              <p className="text-sm text-muted-foreground">
                {lead.job_title} at {lead.company_name}
              </p>
            )}
          </div>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose}>
          <X className="w-5 h-5" />
        </Button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto">
        {/* Research In Progress State */}
        {researchProgress?.isResearching && (
          <div className="flex items-center justify-center h-full p-6">
            <div className="text-center w-full max-w-sm">
              <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-6 relative">
                <Search className="w-10 h-10 text-primary animate-pulse" />
                <div className="absolute inset-0 rounded-full border-4 border-primary/30 border-t-primary animate-spin" />
              </div>
              <h3 className="text-xl font-bold text-foreground mb-2">Researching...</h3>
              <p className="text-muted-foreground mb-6">
                {researchProgress.message || 'Gathering intelligence data'}
              </p>
              {researchProgress.currentAgent && (
                <Badge variant="outline" className="mb-4">
                  Agent: {researchProgress.currentAgent}
                </Badge>
              )}
              <div className="space-y-2">
                <Progress
                  value={researchProgress.progress}
                  variant="gradient"
                  className="h-3"
                />
                <p className="text-sm text-muted-foreground">
                  {researchProgress.progress}% complete
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Loading State */}
        {loading && !researchProgress?.isResearching && (
          <div className="flex items-center justify-center h-full">
            <div className="text-center">
              <Loader2 className="w-10 h-10 text-primary animate-spin mx-auto mb-4" />
              <p className="text-foreground font-medium">Loading scouting report...</p>
              <p className="text-muted-foreground text-sm">Analyzing intelligence data</p>
            </div>
          </div>
        )}

        {/* Error State */}
        {error && !loading && (
          <div className="flex items-center justify-center h-full p-6">
            <div className="text-center">
              <div className="w-16 h-16 bg-destructive/10 rounded-full flex items-center justify-center mx-auto mb-4">
                <AlertTriangle className="w-8 h-8 text-destructive" />
              </div>
              <p className="text-foreground font-medium mb-2">Failed to load report</p>
              <p className="text-muted-foreground text-sm mb-4">{error}</p>
              <Button variant="outline" onClick={onStartResearch}>
                <Search className="w-4 h-4 mr-2" />
                Start Research
              </Button>
            </div>
          </div>
        )}

        {/* No Report - Research CTA */}
        {!loading && !error && !report && !researchProgress?.isResearching && (
          <div className="flex items-center justify-center h-full p-6">
            <div className="text-center">
              <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                <Sparkles className="w-10 h-10 text-primary" />
              </div>
              <h3 className="text-xl font-bold text-foreground mb-2">Ready for Research</h3>
              <p className="text-muted-foreground mb-6 max-w-sm">
                Run AI-powered research to generate a comprehensive scouting report for this lead.
              </p>
              <Button variant="gradient" onClick={onStartResearch} className="gap-2">
                <Search className="w-5 h-5" />
                Start Research
              </Button>
            </div>
          </div>
        )}

        {/* Full Report */}
        {!loading && !error && report && (
          <div className="p-4 space-y-4">
            {/* Quick Stats */}
            <div className="grid grid-cols-2 gap-3">
              {/* DISC Type */}
              {discInfo && discLetter && (
                <Card className={cn('border-2', `border-${discLetter.toLowerCase()}-500/30`)}>
                  <CardContent className="p-4 text-center">
                    <div className={cn('w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-2', discInfo.bg)}>
                      <span className={cn('text-xl font-bold', discInfo.text)}>{discLetter}</span>
                    </div>
                    <p className="font-semibold text-foreground">{discInfo.label}</p>
                    {/* Show full description if available, otherwise default */}
                    <p className="text-xs text-muted-foreground">
                      {discDescription || discInfo.description}
                    </p>
                  </CardContent>
                </Card>
              )}

              {/* Confidence Score */}
              <Card>
                <CardContent className="p-4 text-center">
                  <div className="text-3xl font-bold text-gradient-primary mb-1">
                    {Math.round(report.confidence_score * 100)}%
                  </div>
                  <p className="text-sm text-muted-foreground">Confidence Score</p>
                  <Progress
                    value={report.confidence_score * 100}
                    variant="gradient"
                    className="h-2 mt-2"
                  />
                </CardContent>
              </Card>
            </div>

            {/* Tabbed Content */}
            <Tabs defaultValue="summary" className="w-full">
              <TabsList className="w-full grid grid-cols-5">
                <TabsTrigger value="summary">Summary</TabsTrigger>
                <TabsTrigger value="personality">Persona</TabsTrigger>
                <TabsTrigger value="background">Background</TabsTrigger>
                <TabsTrigger value="conversation">Tips</TabsTrigger>
                <TabsTrigger value="practice" className="gap-1">
                  Practice
                  {practiceGrades.length > 0 && (
                    <Badge variant="secondary" size="sm" className="ml-1 px-1 text-[10px]">
                      {practiceGrades.length}
                    </Badge>
                  )}
                </TabsTrigger>
              </TabsList>

              {/* Executive Summary Tab */}
              <TabsContent value="summary" className="space-y-4 mt-4">
                {report.executive_summary && (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base flex items-center gap-2">
                        <Target className="w-4 h-4 text-primary" />
                        Executive Summary
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-foreground leading-relaxed">
                        {report.executive_summary}
                      </p>
                    </CardContent>
                  </Card>
                )}

                {report.recommended_approach && (
                  <Card className="border-success/30 bg-success/5">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base flex items-center gap-2 text-success">
                        <TrendingUp className="w-4 h-4" />
                        Recommended Approach
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-foreground leading-relaxed">
                        {report.recommended_approach}
                      </p>
                    </CardContent>
                  </Card>
                )}

                {report.communication_tips.length > 0 && (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base flex items-center gap-2">
                        <Lightbulb className="w-4 h-4 text-warning" />
                        Communication Tips
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ul className="space-y-2">
                        {report.communication_tips.map((tip, idx) => (
                          <li key={idx} className="flex items-start gap-2 text-sm">
                            <span className="w-5 h-5 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-bold shrink-0">
                              {idx + 1}
                            </span>
                            <span className="text-foreground">{tip}</span>
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                )}
              </TabsContent>

              {/* Personality Tab */}
              <TabsContent value="personality" className="space-y-4 mt-4">
                {report.personality.communication_style && (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base flex items-center gap-2">
                        <MessageSquare className="w-4 h-4 text-primary" />
                        Communication Style
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-foreground">{report.personality.communication_style}</p>
                    </CardContent>
                  </Card>
                )}

                {report.personality.decision_making_style && (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base flex items-center gap-2">
                        <Brain className="w-4 h-4 text-accent" />
                        Decision Making
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-foreground">{report.personality.decision_making_style}</p>
                    </CardContent>
                  </Card>
                )}

                {report.personality.values.length > 0 && (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base">Values</CardTitle>
                    </CardHeader>
                    <CardContent className="flex flex-wrap gap-2">
                      {report.personality.values.map((value, idx) => (
                        <Badge key={idx} variant="secondary">{value}</Badge>
                      ))}
                    </CardContent>
                  </Card>
                )}

                {report.personality.interests.length > 0 && (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base">Interests</CardTitle>
                    </CardHeader>
                    <CardContent className="flex flex-wrap gap-2">
                      {report.personality.interests.map((interest, idx) => (
                        <Badge key={idx} variant="outline">{interest}</Badge>
                      ))}
                    </CardContent>
                  </Card>
                )}
              </TabsContent>

              {/* Background Tab */}
              <TabsContent value="background" className="space-y-4 mt-4">
                {/* Current Role */}
                {(report.professional.current_role || report.professional.current_company) && (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base flex items-center gap-2">
                        <Briefcase className="w-4 h-4 text-primary" />
                        Current Position
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="font-medium text-foreground">{report.professional.current_role}</p>
                      <p className="text-sm text-muted-foreground">{report.professional.current_company}</p>
                      {report.professional.years_experience && (
                        <Badge variant="outline" className="mt-2">
                          {report.professional.years_experience}+ years experience
                        </Badge>
                      )}
                    </CardContent>
                  </Card>
                )}

                {/* Career History */}
                {report.professional.career_history.length > 0 && (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base flex items-center gap-2">
                        <Building className="w-4 h-4 text-accent" />
                        Career History
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {report.professional.career_history.slice(0, 3).map((job, idx) => (
                        <div key={idx} className="border-l-2 border-border pl-3">
                          <p className="font-medium text-sm text-foreground">{job.title}</p>
                          <p className="text-xs text-muted-foreground">{job.company}</p>
                          {job.start_date && (
                            <p className="text-xs text-muted-foreground">
                              {job.start_date} - {job.end_date || 'Present'}
                            </p>
                          )}
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                )}

                {/* Education */}
                {report.professional.education.length > 0 && (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base flex items-center gap-2">
                        <GraduationCap className="w-4 h-4 text-success" />
                        Education
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {report.professional.education.map((edu, idx) => (
                        <div key={idx}>
                          <p className="font-medium text-sm text-foreground">{edu.degree}</p>
                          <p className="text-xs text-muted-foreground">
                            {edu.school} {edu.year && `(${edu.year})`}
                          </p>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                )}

                {/* Skills */}
                {report.professional.skills.length > 0 && (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base flex items-center gap-2">
                        <Award className="w-4 h-4 text-warning" />
                        Skills
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="flex flex-wrap gap-2">
                      {report.professional.skills.slice(0, 10).map((skill, idx) => (
                        <Badge key={idx} variant="secondary" size="sm">{skill}</Badge>
                      ))}
                    </CardContent>
                  </Card>
                )}
              </TabsContent>

              {/* Conversation Tab */}
              <TabsContent value="conversation" className="space-y-4 mt-4">
                {/* Ice Breakers */}
                {report.conversation.ice_breakers.length > 0 && (
                  <Card className="border-primary/30 bg-primary/5">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base flex items-center gap-2 text-primary">
                        <Sparkles className="w-4 h-4" />
                        Ice Breakers
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ul className="space-y-2">
                        {report.conversation.ice_breakers.map((item, idx) => (
                          <li key={idx} className="text-sm text-foreground flex items-start gap-2">
                            <span className="text-primary">•</span>
                            {item}
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                )}

                {/* Recent News */}
                {report.conversation.recent_news.length > 0 && (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base">Recent News</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ul className="space-y-2">
                        {report.conversation.recent_news.map((item, idx) => (
                          <li key={idx} className="text-sm text-foreground flex items-start gap-2">
                            <span className="text-muted-foreground">•</span>
                            {item}
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                )}

                {/* Pain Points */}
                {report.conversation.pain_points.length > 0 && (
                  <Card className="border-warning/30 bg-warning/5">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base flex items-center gap-2 text-warning">
                        <Target className="w-4 h-4" />
                        Potential Pain Points
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ul className="space-y-2">
                        {report.conversation.pain_points.map((item, idx) => (
                          <li key={idx} className="text-sm text-foreground flex items-start gap-2">
                            <span className="text-warning">•</span>
                            {item}
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                )}

                {/* Topics to Avoid */}
                {report.conversation.topics_to_avoid.length > 0 && (
                  <Card className="border-destructive/30 bg-destructive/5">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base flex items-center gap-2 text-destructive">
                        <AlertTriangle className="w-4 h-4" />
                        Topics to Avoid
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ul className="space-y-2">
                        {report.conversation.topics_to_avoid.map((item, idx) => (
                          <li key={idx} className="text-sm text-foreground flex items-start gap-2">
                            <span className="text-destructive">•</span>
                            {item}
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                )}
              </TabsContent>

              {/* Practice Grades Tab */}
              <TabsContent value="practice" className="space-y-4 mt-4">
                {practiceGrades.length === 0 ? (
                  <Card>
                    <CardContent className="p-8 text-center">
                      <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                        <Trophy className="w-8 h-8 text-primary" />
                      </div>
                      <h3 className="font-semibold text-foreground mb-2">No Practice Sessions Yet</h3>
                      <p className="text-sm text-muted-foreground mb-4">
                        Start a practice call to get AI-powered feedback on your sales skills.
                      </p>
                      <Button variant="gradient" onClick={onStartCall} className="gap-2">
                        <Phone className="w-4 h-4" />
                        Start Practice Call
                      </Button>
                    </CardContent>
                  </Card>
                ) : (
                  <>
                    {/* Best Score Summary */}
                    {practiceGrades.length > 0 && (
                      <Card className="bg-gradient-to-br from-primary/10 to-primary/5 border-primary/20">
                        <CardContent className="p-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-xs text-muted-foreground mb-1">Best Overall Score</p>
                              <div className="flex items-baseline gap-2">
                                <span className={cn(
                                  'text-3xl font-bold',
                                  getScoreColor(Math.max(...practiceGrades.map(g => g.scores.overall)))
                                )}>
                                  {Math.max(...practiceGrades.map(g => g.scores.overall))}
                                </span>
                                <span className="text-lg text-muted-foreground">/100</span>
                              </div>
                            </div>
                            <div className="text-right">
                              <p className="text-xs text-muted-foreground">Sessions</p>
                              <p className="text-2xl font-bold text-foreground">{practiceGrades.length}</p>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    )}

                    {/* Practice Session List */}
                    <div className="space-y-3">
                      {practiceGrades.map((grade, idx) => (
                        <Card key={grade.session_id}>
                          <CardContent className="p-4">
                            <div className="flex items-start justify-between mb-3">
                              <div>
                                <p className="font-medium text-foreground">{grade.persona_name}</p>
                                <p className="text-xs text-muted-foreground">
                                  {formatDate(grade.completed_at)} • {formatDuration(grade.duration_seconds)}
                                </p>
                              </div>
                              <div className="text-right">
                                <span className={cn(
                                  'text-2xl font-bold',
                                  getScoreColor(grade.scores.overall)
                                )}>
                                  {grade.scores.overall}
                                </span>
                                <p className="text-xs text-muted-foreground">
                                  {getScoreLabel(grade.scores.overall)}
                                </p>
                              </div>
                            </div>

                            {/* Score Breakdown */}
                            <div className="grid grid-cols-2 gap-2">
                              <div className="flex items-center gap-2">
                                <Mic className="w-3 h-3 text-muted-foreground" />
                                <span className="text-xs text-muted-foreground">Tonality</span>
                                <span className={cn('text-xs font-semibold ml-auto', getScoreColor(grade.scores.tonality))}>
                                  {grade.scores.tonality}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <Timer className="w-3 h-3 text-muted-foreground" />
                                <span className="text-xs text-muted-foreground">Pacing</span>
                                <span className={cn('text-xs font-semibold ml-auto', getScoreColor(grade.scores.pacing))}>
                                  {grade.scores.pacing}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <MessageSquare className="w-3 h-3 text-muted-foreground" />
                                <span className="text-xs text-muted-foreground">Objections</span>
                                <span className={cn('text-xs font-semibold ml-auto', getScoreColor(grade.scores.objection_handling))}>
                                  {grade.scores.objection_handling}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <BarChart2 className="w-3 h-3 text-muted-foreground" />
                                <span className="text-xs text-muted-foreground">Talk/Listen</span>
                                <span className={cn('text-xs font-semibold ml-auto', getScoreColor(grade.scores.talk_listen_ratio))}>
                                  {grade.scores.talk_listen_ratio}
                                </span>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>

                    {/* Practice More CTA */}
                    <Button variant="outline" onClick={onStartCall} className="w-full gap-2">
                      <Phone className="w-4 h-4" />
                      Practice Again
                    </Button>
                  </>
                )}
              </TabsContent>
            </Tabs>

            {/* Data Sources */}
            {report.data_sources.length > 0 && (
              <div className="pt-4 border-t border-border">
                <p className="text-xs text-muted-foreground mb-2">Data Sources</p>
                <div className="flex flex-wrap gap-1">
                  {report.data_sources.map((source, idx) => (
                    <Badge key={idx} variant="outline" size="sm">{source}</Badge>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer - Call Button */}
      {!loading && (report || lead.has_scouting_report) && !isCallActive && (
        <div className="p-4 border-t border-border bg-surface">
          <Button
            variant="gradient"
            size="lg"
            onClick={onStartCall}
            className="w-full gap-2"
          >
            <Phone className="w-5 h-5" />
            Start Call
          </Button>
        </div>
      )}
    </div>
  )
}
