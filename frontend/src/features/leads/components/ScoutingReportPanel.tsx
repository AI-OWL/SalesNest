'use client'

/**
 * ScoutingReportPanel Component
 *
 * Right-side slide-out panel showing full scouting report for a lead.
 * Redesigned with 3 tabs: Profile, Playbook, Practice
 */

import { useState } from 'react'
import { Lead, ScoutingReport } from '@/types'
import { PracticeGrade } from '@/features/training/api'

type DISCType = 'D' | 'I' | 'S' | 'C'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  X,
  Phone,
  Search,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  ChevronRightIcon,
  Loader2,
  Sparkles,
  TrendingUp,
  Trophy,
  Mic,
  Timer,
  MessageSquare,
  BarChart2,
  Linkedin,
  Twitter,
  Github,
  Globe,
  Clock,
  Award,
  GraduationCap,
  Info,
} from 'lucide-react'
import { PracticeDetailModal } from './PracticeDetailModal'
import { cn } from '@/lib/utils'

interface ResearchProgress {
  isResearching: boolean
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
  /** When set, only this lead shows the streaming research overlay (avoids showing A's progress on B's panel). */
  researchingLeadId?: string | null
  practiceGrades?: PracticeGrade[]
  token: string
  onClose: () => void
  onStartResearch: () => void
  onStartCall: () => void
}

// Extract primary DISC letter from full description
function extractDISCLetter(discDescription?: string): DISCType | null {
  if (!discDescription) return null
  const upper = discDescription.toUpperCase()
  const parenMatch = upper.match(/\(([DISC])\)/)
  if (parenMatch) return parenMatch[1] as DISCType
  if (upper[0] && 'DISC'.includes(upper[0])) return upper[0] as DISCType
  if (upper.includes('DOMINANT')) return 'D'
  if (upper.includes('INFLUENTIAL') || upper.includes('INFLUENCER')) return 'I'
  if (upper.includes('STEADY')) return 'S'
  if (upper.includes('CONSCIENTIOUS') || upper.includes('COMPLIANT')) return 'C'
  return null
}

function isNotFoundString(value: unknown): boolean {
  if (typeof value !== 'string') return false
  return value.trim().toUpperCase() === 'NOT_FOUND'
}

function parseCareerEntry(job: any): {
  role: string
  company: string | null
  dates: string | null
} {
  // If already structured with separate fields
  if (job?.company && job?.title && typeof job.title === 'string' && !job.title.includes(' at ')) {
    const dates = job.start_date
      ? job.end_date
        ? `${job.start_date} – ${job.end_date}`
        : String(job.start_date)
      : null
    return { role: job.title, company: job.company, dates }
  }

  const text = job?.title || job?.description || ''
  const safeText = typeof text === 'string' ? text : String(text || '')
  if (safeText.trim().toUpperCase() === 'NOT_FOUND') {
    return { role: '', company: job?.company ?? null, dates: null }
  }

  // Try to extract "Role at Company, Dates" pattern
  const atMatch = safeText.match(/^(.+?)\s+at\s+(.+?)(?:,\s*(.+))?$/i)
  if (atMatch) {
    return {
      role: atMatch[1].trim(),
      company: atMatch[2].trim(),
      dates: atMatch[3]?.trim() || null,
    }
  }

  // Try "Role @ Company, Dates" pattern
  const atSymMatch = safeText.match(/^(.+?)\s*@\s*(.+?)(?:,\s*(.+))?$/i)
  if (atSymMatch) {
    return {
      role: atSymMatch[1].trim(),
      company: atSymMatch[2].trim(),
      dates: atSymMatch[3]?.trim() || null,
    }
  }

  // Fallback: show whole string as role
  const dates = job?.start_date
    ? job?.end_date
      ? `${job.start_date} – ${job.end_date}`
      : String(job.start_date)
    : null

  return {
    role: safeText,
    company: job?.company ?? null,
    dates,
  }
}

function parseEducationEntry(edu: any): {
  degree: string
  school: string | null
  dates: string | null
} {
  const text = edu?.description || ''
  const safeText = typeof text === 'string' ? text : String(text || '')
  if (safeText.trim().toUpperCase() === 'NOT_FOUND') {
    return { degree: '', school: null, dates: null }
  }

  // If already has structured fields
  if (edu?.degree && edu?.school) {
    return {
      degree: String(edu.degree),
      school: String(edu.school),
      dates: edu.year ? String(edu.year) : null,
    }
  }

  const parts = safeText.split(/,\s*/)
  if (parts.length >= 3) {
    const lastPart = parts[parts.length - 1].trim()
    const hasYear = /\d{4}/.test(lastPart)
    if (hasYear) {
      const dates = lastPart
      const school = parts[parts.length - 2].trim()
      const degree = parts.slice(0, parts.length - 2).join(', ').trim()
      return { degree, school, dates }
    }
  }

  if (parts.length === 2) {
    const hasYear = /\d{4}/.test(parts[1])
    if (hasYear) {
      return { degree: parts[0].trim(), school: null, dates: parts[1].trim() }
    }
    return { degree: parts[0].trim(), school: parts[1].trim(), dates: null }
  }

  return { degree: safeText, school: null, dates: null }
}

function normalizeKeyPart(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '')
}

/** True when two org/company strings refer to the same entity (fuzzy). */
function roughSameOrg(a: string, b: string): boolean {
  const na = normalizeKeyPart(a)
  const nb = normalizeKeyPart(b)
  if (!na || !nb) return false
  if (na === nb) return true
  if (na.length < 4 || nb.length < 4) return false
  return na.includes(nb) || nb.includes(na)
}

function institutionRoughMatch(a: string, b: string): boolean {
  const na = normalizeKeyPart(a)
  const nb = normalizeKeyPart(b)
  if (!na || !nb) return false
  if (na === nb) return true
  const shorter = na.length <= nb.length ? na : nb
  const longer = na.length > nb.length ? na : nb
  return shorter.length >= 12 && longer.includes(shorter)
}

type ParsedCareer = { role: string; company: string | null; dates: string | null }

/** Avoid "Role @ Acme @ Acme" / "AI OWL @ AI Owl" when structured company repeats the @ suffix. */
function sanitizeCareerCompanyRedundancy(p: ParsedCareer): ParsedCareer {
  const company = p.company?.trim() || null
  let role = p.role.trim()
  if (!company) return { ...p, role, company }

  const sym = role.match(/^(.+?)\s*@\s*(.+)$/i)
  if (sym) {
    const left = sym[1].trim()
    const right = sym[2].trim().replace(/[,;]\s*$/, '')
    if (roughSameOrg(right, company)) {
      return { role: left, company, dates: p.dates }
    }
  }
  const atWord = role.match(/^(.+?)\s+at\s+(.+)$/i)
  if (atWord) {
    const left = atWord[1].trim()
    const right = atWord[2].trim().replace(/[,;]\s*$/, '')
    if (roughSameOrg(right, company)) {
      return { role: left, company, dates: p.dates }
    }
  }
  return { ...p, role, company }
}

function careerRichness(p: ParsedCareer): number {
  return (p.role?.length || 0) + (p.company?.length || 0) + (p.dates?.length || 0)
}

function dedupeCareerHistoryItems(
  parsedList: Array<{ parsed: ParsedCareer; idx: number }>
): Array<{ parsed: ParsedCareer; idx: number }> {
  let items = parsedList.map(({ parsed, idx }) => ({
    parsed: sanitizeCareerCompanyRedundancy(parsed),
    idx,
  }))

  const byKey = new Map<string, { parsed: ParsedCareer; idx: number }>()
  for (const item of items) {
    const { role, company, dates } = item.parsed
    const key = `${normalizeKeyPart(role)}|${normalizeKeyPart(company || '')}|${normalizeKeyPart(dates || '')}`
    const existing = byKey.get(key)
    if (!existing || careerRichness(item.parsed) > careerRichness(existing.parsed)) {
      byKey.set(key, item)
    }
  }
  items = Array.from(byKey.values())

  items = items.filter(item => {
    const { role, company } = item.parsed
    if (company) return true
    const roleKey = normalizeKeyPart(role)
    if (roleKey.length < 3) return true
    return !items.some(
      other =>
        other !== item &&
        other.parsed.company &&
        normalizeKeyPart(other.parsed.company) === roleKey &&
        normalizeKeyPart(other.parsed.role) !== roleKey
    )
  })

  return items.sort((a, b) => a.idx - b.idx)
}

type ParsedEdu = { degree: string; school: string | null; dates: string | null }

function schoolNormKey(s: string | null): string {
  if (!s) return ''
  return normalizeKeyPart(s.replace(/\s*-\s*/g, ' '))
}

function educationRichness(p: ParsedEdu): number {
  return (p.degree?.length || 0) + (p.school?.length || 0) + (p.dates?.length || 0)
}

function dedupeEducationItems(
  parsedList: Array<{ parsed: ParsedEdu; idx: number }>
): Array<{ parsed: ParsedEdu; idx: number }> {
  let items = [...parsedList]

  const byKey = new Map<string, { parsed: ParsedEdu; idx: number }>()
  for (const item of items) {
    const { degree, school } = item.parsed
    const key = `${normalizeKeyPart(degree)}|${schoolNormKey(school)}`
    const existing = byKey.get(key)
    if (!existing || educationRichness(item.parsed) > educationRichness(existing.parsed)) {
      byKey.set(key, { ...item, idx: existing ? Math.min(item.idx, existing.idx) : item.idx })
    }
  }
  items = Array.from(byKey.values())

  items = items.filter(item => {
    const { degree, school } = item.parsed
    if (school) return true
    const dk = normalizeKeyPart(degree)
    if (dk.length < 12) return true
    return !items.some(
      other =>
        other !== item &&
        other.parsed.school &&
        institutionRoughMatch(degree, other.parsed.school)
    )
  })

  return items.sort((a, b) => a.idx - b.idx)
}

function shouldAppendCurrentCompany(role: string, company: string): boolean {
  const r = role.trim()
  const c = company.trim()
  if (!r || !c) return false
  const sym = r.match(/@\s*(.+)$/i)
  if (sym && roughSameOrg(sym[1].trim(), c)) return false
  const atWord = r.match(/\bat\s+(.+)$/i)
  if (atWord && roughSameOrg(atWord[1].trim().replace(/[,;]\s*$/, ''), c)) return false
  return true
}

// DISC type styling
const discStyles: Record<DISCType, { bg: string; text: string; label: string }> = {
  D: { bg: 'bg-red-500', text: 'text-white', label: 'Dominant' },
  I: { bg: 'bg-amber-500', text: 'text-white', label: 'Influential' },
  S: { bg: 'bg-green-500', text: 'text-white', label: 'Steady' },
  C: { bg: 'bg-blue-500', text: 'text-white', label: 'Conscientious' },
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
  researchingLeadId,
  practiceGrades = [],
  token,
  onClose,
  onStartResearch,
  onStartCall,
}: ScoutingReportPanelProps) {
  const panelResearchActive =
    Boolean(researchProgress?.isResearching) &&
    (researchingLeadId == null || researchingLeadId === lead.id)

  const [sourcesExpanded, setSourcesExpanded] = useState(false)
  const [evidenceExpanded, setEvidenceExpanded] = useState(false)
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null)
  const [showAllCareer, setShowAllCareer] = useState(false)

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2)
  }

  const discDescription = report?.personality.predicted_disc_type
  const discLetter = extractDISCLetter(discDescription)
  const discInfo = discLetter ? discStyles[discLetter] : null

   return (
    <div
      className={cn(
        'h-full bg-card border-l border-border shadow-lg',
        'w-full h-full flex flex-col',
        'flex flex-col'
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-border bg-surface">
        <div className="flex items-center gap-3">
          <Avatar className={cn('w-12 h-12 border-2', discInfo?.bg || 'bg-cyan-700')}>
            <AvatarFallback className={cn('font-bold text-lg', discInfo?.bg || 'bg-cyan-700', 'text-white')}>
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
        {panelResearchActive && researchProgress && (
          <div className="flex items-center justify-center h-full p-6">
            <div className="text-center w-full max-w-sm">
              <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-6 relative">
                <Search className="w-10 h-10 text-primary animate-pulse" />
                <div className="absolute inset-0 rounded-full border-4 border-primary/30 border-t-primary animate-spin" />
              </div>
              <h3 className="text-xl font-bold text-foreground mb-2">Research in progress</h3>
              <p className="text-muted-foreground mb-6 text-pretty">
                {researchProgress.message ??
                  "We're gathering insights on this lead. This usually takes about a minute."}
              </p>
              <div className="space-y-2">
                <Progress value={researchProgress.progress} variant="gradient" className="h-3" />
                <p className="text-sm text-muted-foreground">{researchProgress.progress}% complete</p>
              </div>
            </div>
          </div>
        )}

        {/* Loading State */}
        {loading && !panelResearchActive && (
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

        



      {/* No Report - Empty State */}
      {!loading && !error && !report && !panelResearchActive && (
        <div className="flex-1 overflow-auto p-4">
          <div className="h-full flex flex-col items-center justify-center text-center space-y-4">
            <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center">
              <Search className="w-8 h-8 text-primary" />
            </div>
            <h3 className="text-lg font-bold text-foreground">No research yet</h3>
            <p className="text-sm text-muted-foreground max-w-md">
              Click Run Research below to generate a scouting report for this lead.
            </p>
          </div>
        </div>
      )}

        {/* Full Report - 3 Tab Layout */}
        {!loading && !error && report && (
          <Tabs defaultValue="profile" className="w-full h-full flex flex-col">
            <div className="px-4 pt-4 border-b border-border">
              <TabsList className="w-full grid grid-cols-3">
                <TabsTrigger value="profile">Profile</TabsTrigger>
                <TabsTrigger value="playbook">Playbook</TabsTrigger>
                <TabsTrigger value="practice" className="gap-1">
                  Practice
                  {practiceGrades.length > 0 && (
                    <Badge variant="secondary" size="sm" className="ml-1 px-1.5 text-[10px]">
                      {practiceGrades.length}
                    </Badge>
                  )}
                </TabsTrigger>
              </TabsList>
            </div>

            <div
              className="flex gap-2 border-b border-border/80 bg-muted/20 px-4 py-2.5"
              role="note"
            >
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <p className="text-[11px] leading-snug text-muted-foreground">
                This report is assembled from public sources and AI inference. Not all details may be accurate , verify
                anything critical before you act on it.
              </p>
            </div>

            {/* Profile Tab */}
            <TabsContent value="profile" className="flex-1 overflow-auto p-4 space-y-0 mt-0">
              <div className="divide-y divide-border">
                {/* DISC + Confidence Header */}
                <div className="pb-4 flex items-center gap-4">
                  {discInfo && discLetter && (
                    <div className="flex items-center gap-2">
                      <div className={cn('w-10 h-10 rounded-full flex items-center justify-center', discInfo.bg)}>
                        <span className={cn('text-lg font-bold', discInfo.text)}>{discLetter}</span>
                      </div>
                      <div>
                        <p className="font-semibold text-foreground text-sm">{discInfo.label}</p>
                        <p className="text-xs text-muted-foreground">{discDescription}</p>
                      </div>
                    </div>
                  )}
                  <div className="ml-auto flex items-center gap-3">
                    {/* Social Profile Icons */}
                    {Object.keys(report.social_profiles).length > 0 && (
                      <div className="flex items-center gap-1.5">
                        {report.social_profiles.linkedin && (
                          <a href={report.social_profiles.linkedin} target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-[#0A66C2] transition-colors" title="LinkedIn">
                            <Linkedin className="w-4 h-4" />
                          </a>
                        )}
                        {report.social_profiles.twitter && (
                          <a href={report.social_profiles.twitter} target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-foreground transition-colors" title="Twitter/X">
                            <Twitter className="w-4 h-4" />
                          </a>
                        )}
                        {report.social_profiles.github && (
                          <a href={report.social_profiles.github} target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-foreground transition-colors" title="GitHub">
                            <Github className="w-4 h-4" />
                          </a>
                        )}
                        {report.social_profiles.blog && (
                          <a href={report.social_profiles.blog} target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-foreground transition-colors" title="Blog">
                            <Globe className="w-4 h-4" />
                          </a>
                        )}
                      </div>
                    )}
                    <div className="text-right">
                      <p className="text-2xl font-bold text-gradient-primary">{Math.round(report.confidence_score * 100)}%</p>
                      <p className="text-xs text-muted-foreground">Confidence</p>
                    </div>
                  </div>
                </div>

                {/* Executive Summary */}
                {report.executive_summary && (
                  <div className="py-4">
                    <h3 className="text-sm font-semibold text-foreground mb-2">Summary</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">{report.executive_summary}</p>
                  </div>
                )}

                {/* Communication & Decision Style */}
                {(report.personality.communication_style || report.personality.decision_making_style) && (
                  <div className="py-4 space-y-3">
                    {report.personality.communication_style && (
                      <div>
                        <h3 className="text-sm font-semibold text-foreground mb-1">Communication Style</h3>
                        <p className="text-sm text-muted-foreground">{report.personality.communication_style}</p>
                      </div>
                    )}
                    {report.personality.decision_making_style && (
                      <div>
                        <h3 className="text-sm font-semibold text-foreground mb-1">Decision Making</h3>
                        <p className="text-sm text-muted-foreground">{report.personality.decision_making_style}</p>
                      </div>
                    )}
                  </div>
                )}

                {/* Personality Evidence (expandable) */}
                {report.personality.evidence.length > 0 && (
                  <div className="py-4">
                    <button
                      onClick={() => setEvidenceExpanded(!evidenceExpanded)}
                      className="flex items-center gap-1 text-sm font-semibold text-foreground hover:text-primary transition-colors"
                    >
                      {evidenceExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      <span>Why this type?</span>
                    </button>
                    {evidenceExpanded && (
                      <ul className="mt-2 space-y-1.5">
                        {report.personality.evidence.map((item, idx) => (
                          <li key={idx} className="text-sm text-muted-foreground flex items-start gap-2">
                            <span className="text-primary shrink-0 mt-0.5">-</span>
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {/* Values & Interests */}
                {(report.personality.values.length > 0 || report.personality.interests.length > 0) && (
                  <div className="py-4 space-y-3">
                    {report.personality.values.length > 0 && (
                      <div>
                        <span className="text-sm font-semibold text-foreground mr-2">Values:</span>
                        {report.personality.values.map((value, idx) => (
                          <Badge key={idx} variant="secondary" className="mr-1 mb-1">{value}</Badge>
                        ))}
                      </div>
                    )}
                    {report.personality.interests.length > 0 && (
                      <div>
                        <span className="text-sm font-semibold text-foreground mr-2">Interests:</span>
                        {report.personality.interests.map((interest, idx) => (
                          <Badge key={idx} variant="outline" className="mr-1 mb-1">{interest}</Badge>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Career Timeline */}
                {((report.professional.current_role &&
                  !isNotFoundString(report.professional.current_role)) ||
                  report.professional.career_history.some((job: any) => {
                    const parsed = parseCareerEntry(job)
                    return parsed.role && parsed.role.trim().length > 0
                  })) && (
                  <div className="py-4">
                    <h3 className="text-sm font-semibold text-foreground mb-2">Career</h3>
                    <div className="space-y-2">
                      {report.professional.current_role &&
                        !isNotFoundString(report.professional.current_role) && (
                        <div className="flex items-start gap-2">
                          <div className="w-2 h-2 rounded-full bg-primary mt-1.5 shrink-0" />
                          <div>
                            <p className="text-sm font-medium text-foreground">
                              {report.professional.current_role}
                              {report.professional.current_company &&
                                shouldAppendCurrentCompany(
                                  report.professional.current_role,
                                  report.professional.current_company
                                ) && (
                                  <span className="text-muted-foreground">
                                    {' '}
                                    @ {report.professional.current_company}
                                  </span>
                                )}
                            </p>
                            {report.professional.years_experience && (
                              <p className="text-xs text-muted-foreground">{report.professional.years_experience}+ years experience</p>
                            )}
                          </div>
                        </div>
                      )}
                      {(() => {
                        const history = report.professional.career_history || []
                        const defaultLimit = 5
                        const parsed = history.map((job: any) => parseCareerEntry(job))
                        const renderable = dedupeCareerHistoryItems(
                          parsed
                            .map((p: any, idx: number) => ({ parsed: p, idx }))
                            .filter(x => x.parsed.role && x.parsed.role.trim().length > 0)
                        )
                        const visible = showAllCareer
                          ? renderable
                          : renderable.slice(0, defaultLimit)
                        return (
                          <>
                            {visible.map((item: any) => {
                              const parsed = item.parsed
                              return (
                                <div key={item.idx} className="flex items-start gap-2">
                                  <div className="w-2 h-2 rounded-full bg-border mt-1.5 shrink-0" />
                                  <div>
                                    <p className="text-sm font-medium text-foreground">
                                      {parsed.role}
                                      {parsed.company && (
                                        <span className="text-muted-foreground"> @ {parsed.company}</span>
                                      )}
                                    </p>
                                    {parsed.dates && (
                                      <p className="text-xs text-muted-foreground">{parsed.dates}</p>
                                    )}
                                  </div>
                                </div>
                              )
                            })}
                            {renderable.length > defaultLimit && (
                              <div className="pt-1">
                                <button
                                  type="button"
                                  onClick={() => setShowAllCareer(v => !v)}
                                  className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                                >
                                  {showAllCareer ? 'Show less' : `Show more (${renderable.length - defaultLimit} more)`}
                                </button>
                              </div>
                            )}
                          </>
                        )
                      })()}
                    </div>
                  </div>
                )}

                {/* Education */}
                {report.professional.education.some((edu: any) => {
                  const parsed = parseEducationEntry(edu)
                  return parsed.degree && parsed.degree.trim().length > 0
                }) && (
                  <div className="py-4">
                    <h3 className="text-sm font-semibold text-foreground mb-2">Education</h3>
                    <div className="space-y-2">
                      {(() => {
                        const education = report.professional.education || []
                        const parsed = education.map((edu: any) => parseEducationEntry(edu))
                        const renderable = dedupeEducationItems(
                          parsed
                            .map((p: any, idx: number) => ({ parsed: p, idx }))
                            .filter(x => x.parsed.degree && x.parsed.degree.trim().length > 0)
                        )

                        return renderable.map((item: any) => {
                          const parsed = item.parsed
                          return (
                            <div key={item.idx} className="flex items-start gap-2">
                              <div className="w-2 h-2 rounded-full bg-border mt-1.5 shrink-0" />
                              <div>
                                <p className="text-sm font-medium text-foreground">{parsed.degree}</p>
                                {parsed.school && (
                                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                                    <GraduationCap className="w-3 h-3 shrink-0" />
                                    <span>
                                      {parsed.school}
                                      {parsed.dates ? ` • ${parsed.dates}` : ''}
                                    </span>
                                  </p>
                                )}
                                {!parsed.school && parsed.dates && (
                                  <p className="text-xs text-muted-foreground">{parsed.dates}</p>
                                )}
                              </div>
                            </div>
                          )
                        })
                      })()}
                    </div>
                  </div>
                )}

                {/* Skills */}
                {report.professional.skills.length > 0 && (
                  <div className="py-4">
                    <span className="text-sm font-semibold text-foreground mr-2">Skills:</span>
                    {report.professional.skills.slice(0, 10).map((skill, idx) => (
                      <Badge key={idx} variant="secondary" size="sm" className="mr-1 mb-1">{skill}</Badge>
                    ))}
                  </div>
                )}

                {/* Certifications */}
                {report.professional.certifications.length > 0 && (
                  <div className="py-4">
                    <h3 className="text-sm font-semibold text-foreground mb-2 flex items-center gap-1.5">
                      <Award className="w-4 h-4 text-primary" />
                      Certifications
                    </h3>
                    <div className="space-y-1">
                      {report.professional.certifications.map((cert, idx) => (
                        <p key={idx} className="text-sm text-muted-foreground">{cert}</p>
                      ))}
                    </div>
                  </div>
                )}

                {/* Researched At */}
                {report.researched_at && (
                  <div className="py-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Clock className="w-3 h-3" />
                    <span>Researched {formatDate(report.researched_at)}</span>
                  </div>
                )}

                {/* Collapsible Sources */}
                {report.data_sources.length > 0 && (
                  <div className="py-4">
                    <button
                      onClick={() => setSourcesExpanded(!sourcesExpanded)}
                      className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
                    >
                      {sourcesExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      <span>Sources ({report.data_sources.length})</span>
                    </button>
                    {sourcesExpanded && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {report.data_sources.map((source, idx) => (
                          <Badge key={idx} variant="outline" size="sm">{source}</Badge>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </TabsContent>

            {/* Playbook Tab */}
            <TabsContent value="playbook" className="flex-1 overflow-auto p-4 space-y-0 mt-0">
              <div className="divide-y divide-border">
                {/* Recommended Approach - Keep prominent */}
                {report.recommended_approach && (
                  <div className="pb-4">
                    <Card className="border-success/30 bg-success/5">
                      <CardContent className="p-4">
                        <div className="flex items-center gap-2 mb-2">
                          <TrendingUp className="w-4 h-4 text-success" />
                          <h3 className="text-sm font-semibold text-success">Recommended Approach</h3>
                        </div>
                        <p className="text-sm text-foreground leading-relaxed">{report.recommended_approach}</p>
                      </CardContent>
                    </Card>
                  </div>
                )}

                {/* Ice Breakers */}
                {report.conversation.ice_breakers.length > 0 && (
                  <div className="py-4">
                    <h3 className="text-sm font-semibold text-foreground mb-2 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-primary" />
                      Ice Breakers
                    </h3>
                    <ul className="space-y-1.5">
                      {report.conversation.ice_breakers.map((item, idx) => (
                        <li key={idx} className="text-sm text-foreground/80 flex items-start gap-2">
                          <span className="text-primary shrink-0">•</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Pain Points */}
                {report.conversation.pain_points.length > 0 && (
                  <div className="py-4">
                    <h3 className="text-sm font-semibold text-warning mb-2">Potential Pain Points</h3>
                    <ul className="space-y-1.5">
                      {report.conversation.pain_points.map((item, idx) => (
                        <li key={idx} className="text-sm text-foreground/80 flex items-start gap-2">
                          <span className="text-warning shrink-0">•</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Communication Tips */}
                {report.communication_tips.length > 0 && (
                  <div className="py-4">
                    <h3 className="text-sm font-semibold text-foreground mb-2">Communication Tips</h3>
                    <ol className="space-y-1.5">
                      {report.communication_tips.map((tip, idx) => (
                        <li key={idx} className="text-sm text-foreground/80 flex items-start gap-2">
                          <span className="w-5 h-5 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-bold shrink-0">
                            {idx + 1}
                          </span>
                          <span>{tip}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {/* Recent News */}
                {report.conversation.recent_news.length > 0 && (
                  <div className="py-4">
                    <h3 className="text-sm font-semibold text-foreground mb-2">Recent News</h3>
                    <ul className="space-y-1.5">
                      {report.conversation.recent_news.map((item, idx) => (
                        <li key={idx} className="text-sm text-foreground/80 flex items-start gap-2">
                          <span className="text-muted-foreground shrink-0">•</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Topics to Avoid */}
                {report.conversation.topics_to_avoid.length > 0 && (
                  <div className="py-4">
                    <h3 className="text-sm font-semibold text-destructive mb-2 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4" />
                      Topics to Avoid
                    </h3>
                    <ul className="space-y-1.5">
                      {report.conversation.topics_to_avoid.map((item, idx) => (
                        <li key={idx} className="text-sm text-foreground/80 flex items-start gap-2">
                          <span className="text-destructive shrink-0">•</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </TabsContent>

            {/* Practice Tab - Keep mostly as-is */}
            <TabsContent value="practice" className="flex-1 overflow-auto p-4 mt-0">
              {practiceGrades.length === 0 ? (
                <div className="flex items-center justify-center h-full">
                  <div className="text-center">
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
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Best Score Summary */}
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

                  {/* Practice Session List */}
                  <div className="space-y-3">
                    {practiceGrades.map((grade) => (
                      <Card
                        key={grade.session_id}
                        className="cursor-pointer hover:border-primary/50 transition-colors"
                        onClick={() => setSelectedSessionId(grade.session_id)}
                      >
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between mb-3">
                            <div>
                              <p className="font-medium text-foreground">{grade.persona_name}</p>
                              <p className="text-xs text-muted-foreground">
                                {formatDate(grade.completed_at)} • {formatDuration(grade.duration_seconds)}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <div className="text-right">
                                <span className={cn('text-2xl font-bold', getScoreColor(grade.scores.overall))}>
                                  {grade.scores.overall}
                                </span>
                                <p className="text-xs text-muted-foreground">{getScoreLabel(grade.scores.overall)}</p>
                              </div>
                              <ChevronRightIcon className="w-5 h-5 text-muted-foreground" />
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
                </div>
              )}
            </TabsContent>
          </Tabs>
        )}
      </div>

      {/* Footer */}
      <div className="p-4 border-t border-border">
        {!report && !panelResearchActive ? (
          <Button
            onClick={onStartResearch}
            className="w-full h-12 text-base font-semibold gap-2
              shadow-btn-3d translate-y-0 transition-all duration-100
              hover:shadow-btn-3d hover:-translate-y-0.5 hover:brightness-110
              active:shadow-btn-3d-active active:translate-y-[3px]"
          >
            <Search className="w-5 h-5" />
            Run Research
          </Button>
        ) : (
          <Button
            onClick={onStartCall}
            className="w-full h-12 text-base font-semibold
              shadow-btn-3d translate-y-0 transition-all duration-100
              hover:shadow-btn-3d hover:-translate-y-0.5 hover:brightness-110
              active:shadow-btn-3d-active active:translate-y-[3px]
              disabled:opacity-50 disabled:cursor-not-allowed disabled:active:translate-y-0"
            disabled={panelResearchActive}
          >
            Start Call
          </Button>
        )}
      </div>


      {/* Practice Detail Modal */}
      <PracticeDetailModal
        isOpen={!!selectedSessionId}
        sessionId={selectedSessionId}
        token={token}
        onClose={() => setSelectedSessionId(null)}
      />
    </div>
  )
}
