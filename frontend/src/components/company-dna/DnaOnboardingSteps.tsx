'use client'

/**
 * DnaOnboardingSteps
 *
 * Each onboarding step = one Udemy-style card.
 * Card shows: step title, status badge, a 1-line summary, and key data points.
 * Click any card → drawer showing all Q&A from that step. Admin can edit + save.
 *
 * Data: profile.onboarding_data.team_onboarding_draft
 * Save: saveTeamOnboardingDraft from @/lib/onboardingComplete
 */

import { useState, useCallback, useEffect, useRef, useMemo, startTransition, type ReactNode } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import {
  BookOpen,
  Building2,
  CheckCircle2,
  Circle,
  Database,
  FileText,
  Globe,
  Layers,
  Link2,
  MinusCircle,
  Pencil,
  Plug,
  Save,
  Package,
  Upload,
  Trophy,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { createPortal } from 'react-dom'
import { saveTeamOnboardingDraft } from '@/lib/onboardingComplete'
import { getTeamOnboardingDraft, isRecord } from '@/lib/teamOnboardingPersistence'
import { useAuthStore } from '@/store/authStore'
import type { OrgCompanyHealth } from '@/lib/api/companyInformation'
import { FieldHealthBadge } from '@/features/company-information/FieldHealthBadge'
import { ragKeyForDnaField } from '@/features/company-information/fieldFlagging'
import { DNA_LABEL_UPPER, DNA_CARD_MUTED } from '@/components/company-dna/companyDnaTokens'
import { ProfileStrengthFillCard } from '@/components/company-dna/ProfileStrengthFillCard'
import { ProfileStrengthGapPanel } from '@/components/company-dna/ProfileStrengthGapPanel'
import { CompanyDnaAdminGapsStrip } from '@/components/company-dna/CompanyDnaAdminGapsStrip'
import { ProfileStrengthGuidedModal } from '@/components/company-dna/ProfileStrengthGuidedModal'
import { buildProfileStrengthGaps } from '@/lib/profileStrength/buildProfileStrengthGaps'
import { buildDnaEnhancementRemindersFromWire } from '@/features/onboarding/buildOnboardingDnaGapHints'
import {
  collectOnboardingUrlHosts,
  extractBodiesForChannelsFromField,
  fieldHasMergeSegmentChannel,
  filterDnaSourcesByOnboardingDocNames,
  filterDnaSourcesByOnboardingUrls,
  filterDnaSourcesCrmPipeline,
  getOnboardingAiAnalysis,
  getOnboardingDraftDocExcerpts,
  getOnboardingDraftUrls,
  getWebDerivedAnalyzerSnippets,
  mergeChannelUiTitle,
  onboardingDraftSuggestsCrmContext,
  parseMergedOnboardingField,
} from '@/components/company-dna/onboardingDraftSources'
import {
  crmPipelineHasContent,
  crmPipelineHighlights,
  effectiveBadges,
  effectiveStats,
  getEffectiveStepStatus,
  mergeStepValuesForDisplay,
} from '@/components/company-dna/dnaCrmStepOverlay'
import type { CompanyDnaWire, ProfileStrengthDimension } from '@/types/companyDna'
import { DNA_FOCUS_QUERY_KEY, isProfileStrengthDimension } from '@/lib/companyDna/dnaGuidance'

function formatDnaLastUpdated(iso: string | null | undefined): string {
  if (!iso) return 'Not saved yet'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'Not saved yet'
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function resolveTeamDraftFromProfile(
  profile: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  if (!profile) return {}
  const standard = getTeamOnboardingDraft(profile)
  if (standard && Object.keys(standard).length > 0) return standard
  const od = profile.onboarding_data
  if (isRecord(od)) {
    const draft2 = od.team_onboarding_draft
    if (isRecord(draft2) && Object.keys(draft2).length > 0) return draft2
    if (od.company_identity || od.what_you_sell_block || od.icp_block) return od
  }
  if (profile.company_identity || profile.what_you_sell_block || profile.icp_block) {
    return profile
  }
  return {}
}

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

type StepStatus = 'complete' | 'partial' | 'empty'
type TabType = 'all' | 'docs' | 'urls' | 'crm'

export type DnaOnboardingDrawerSourceActions = {
  onAddDocument?: () => void
  onAddWebsite?: () => void
  onConnectCrm?: () => void
}

interface StepField {
  key: string
  label: string
  placeholder: string
  multiline?: boolean
}

interface StepDef {
  id: string
  title: string
  subtitle: string
  icon: React.ComponentType<{ className?: string }>
  accentColor: string
  blockKey: string | null
  fields: StepField[]
  getValues: (draft: Record<string, unknown>) => Record<string, string>
  getSummary: (draft: Record<string, unknown>) => string
  getStats: (draft: Record<string, unknown>) => string[]
  getBadges: (draft: Record<string, unknown>) => string[]
  buildBlock: (values: Record<string, string>) => Record<string, unknown>
  getDraftPayload: (block: Record<string, unknown>) => Record<string, unknown>
}

// ─────────────────────────────────────────────────────────────────────────────
// Step definitions
// ─────────────────────────────────────────────────────────────────────────────

const STEPS: StepDef[] = [
  {
    id: 'company_identity',
    title: 'Company identity',
    subtitle: 'Name, industry, stage, geography, and website.',
    icon: Building2,
    accentColor: 'bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s3))]',
    blockKey: 'company_identity',
    fields: [
      { key: 'organization_name',    label: 'Company name',       placeholder: 'Acme Corp' },
      { key: 'industry_subvertical', label: 'Sub vertical',       placeholder: 'e.g. Outbound SaaS for logistics' },
      { key: 'company_stage',        label: 'Company stage',      placeholder: 'e.g. Series A, Growth' },
      { key: 'geography_markets',    label: 'Target markets',     placeholder: 'e.g. North America, UK' },
      { key: 'headcount_total',      label: 'Company headcount',  placeholder: 'e.g. 50–200' },
      { key: 'onboarding_team_size', label: 'Sales team size',    placeholder: 'e.g. 12 reps' },
      { key: 'company_website',      label: 'Website',            placeholder: 'https://yourcompany.com' },
      { key: 'context_notes',        label: 'Additional context', placeholder: 'Anything else you want us to know (optional)', multiline: true },
    ],
    getValues: (draft) => {
      const b = isRecord(draft.company_identity) ? draft.company_identity : {}
      return {
        organization_name:    String(b.organization_name    ?? ''),
        industry_subvertical: String(b.industry_subvertical ?? ''),
        company_stage:        String(b.company_stage        ?? ''),
        geography_markets:    String(b.geography_markets    ?? ''),
        headcount_total:      String(b.headcount_total      ?? ''),
        onboarding_team_size: String(b.onboarding_team_size ?? ''),
        company_website:      String(b.company_website      ?? ''),
        context_notes:        String(b.context_notes        ?? ''),
      }
    },
    getSummary: (draft) => {
      const b = isRecord(draft.company_identity) ? draft.company_identity : {}
      const name  = String(b.organization_name ?? '').trim()
      const stage = String(b.company_stage     ?? '').trim()
      const geo   = String(b.geography_markets ?? '').trim()
      return [name, stage, geo].filter(Boolean).join(' · ')
    },
    getStats: (draft) => {
      const b = isRecord(draft.company_identity) ? draft.company_identity : {}
      return [
        String(b.headcount_total      ?? '').trim() && `Headcount: ${b.headcount_total}`,
        String(b.onboarding_team_size ?? '').trim() && `Sales team: ${b.onboarding_team_size}`,
        String(b.company_website      ?? '').trim() && String(b.company_website).replace(/^https?:\/\//, ''),
      ].filter(Boolean) as string[]
    },
    getBadges: (draft) => {
      const b = isRecord(draft.company_identity) ? draft.company_identity : {}
      const out: string[] = []
      if (String(b.company_stage ?? '').trim()) out.push(String(b.company_stage))
      if (String(b.geography_markets ?? '').trim()) out.push(String(b.geography_markets ?? '').includes('Global') ? 'Global' : String(b.geography_markets).split(',')[0].trim())
      return out.slice(0, 3)
    },
    buildBlock: (v) => ({
      organization_name: v.organization_name, industry_subvertical: v.industry_subvertical,
      company_stage: v.company_stage, company_stage_preset: v.company_stage,
      geography_markets: v.geography_markets, headcount_total: v.headcount_total,
      onboarding_team_size: v.onboarding_team_size, company_website: v.company_website,
      context_notes: v.context_notes,
    }),
    getDraftPayload: (block) => ({ company_identity: block }),
  },

  {
    id: 'what_you_sell',
    title: 'What you sell',
    subtitle: 'Pitch, product, pricing model, deal size, and competitors.',
    icon: Package,
    accentColor: 'bg-[color:color-mix(in_oklab,#a855f7_14%,var(--s3))]',
    blockKey: 'what_you_sell_block',
    fields: [
      { key: 'one_line_pitch',                  label: 'One line pitch',              placeholder: 'We help X do Y so they can Z', multiline: true },
      { key: 'core_product_service',             label: 'Core product / service',      placeholder: 'What exactly do you sell?' },
      { key: 'key_features_or_differentiators',  label: 'Key features / differentiators', placeholder: 'What makes you different?', multiline: true },
      { key: 'pricing_model',                    label: 'Pricing model',               placeholder: 'e.g. SaaS subscription, per seat' },
      { key: 'acv_deal_size',                    label: 'Avg deal size / ACV',         placeholder: 'e.g. $15k–$80k ACV' },
      { key: 'sales_cycle_length',               label: 'Sales cycle length',          placeholder: 'e.g. 30–90 days' },
      { key: 'top_competitors',                  label: 'Top competitors',             placeholder: 'e.g. Competitor A, Competitor B', multiline: true },
    ],
    getValues: (draft) => {
      const b = isRecord(draft.what_you_sell_block) ? draft.what_you_sell_block : {}
      return {
        one_line_pitch:                  String(b.one_line_pitch                  ?? ''),
        core_product_service:             String(b.core_product_service             ?? ''),
        key_features_or_differentiators:  String(b.key_features_or_differentiators  ?? ''),
        pricing_model:                    String(b.pricing_model                    ?? ''),
        acv_deal_size:                    String(b.acv_deal_size                    ?? ''),
        sales_cycle_length:               String(b.sales_cycle_length               ?? ''),
        top_competitors:                  String(b.top_competitors                  ?? ''),
      }
    },
    getSummary: (draft) => {
      const b = isRecord(draft.what_you_sell_block) ? draft.what_you_sell_block : {}
      return String(b.one_line_pitch ?? b.core_product_service ?? '').trim().slice(0, 100)
    },
    getStats: (draft) => {
      const b = isRecord(draft.what_you_sell_block) ? draft.what_you_sell_block : {}
      return [
        String(b.pricing_model   ?? '').trim() && `Pricing: ${b.pricing_model}`,
        String(b.acv_deal_size   ?? '').trim() && `ACV: ${b.acv_deal_size}`,
        String(b.sales_cycle_length ?? '').trim() && `Cycle: ${b.sales_cycle_length}`,
      ].filter(Boolean) as string[]
    },
    getBadges: (draft) => {
      const b = isRecord(draft.what_you_sell_block) ? draft.what_you_sell_block : {}
      const out: string[] = []
      if (String(b.pricing_model ?? '').trim()) out.push(String(b.pricing_model))
      if (String(b.top_competitors ?? '').trim()) out.push('Competitors mapped')
      return out.slice(0, 3)
    },
    buildBlock: (v) => ({
      one_line_pitch: v.one_line_pitch, core_product_service: v.core_product_service,
      key_features_or_differentiators: v.key_features_or_differentiators,
      pricing_model: v.pricing_model, acv_deal_size: v.acv_deal_size,
      sales_cycle_length: v.sales_cycle_length, top_competitors: v.top_competitors,
    }),
    getDraftPayload: (block) => ({ what_you_sell_block: block }),
  },

  {
    id: 'icp',
    title: 'Prospects',
    subtitle: 'Who you sell to, what they care about, and the objections they raise.',
    icon: Globe,
    accentColor: 'bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s3))]',
    blockKey: 'icp_block',
    fields: [
      { key: 'ideal_customer_profile', label: 'Ideal prospect profile',   placeholder: 'Describe your best fit prospect', multiline: true },
      { key: 'primary_buyer_persona',  label: 'Primary prospect',    placeholder: 'VP of Sales at a mid size SaaS company' },
      { key: 'secondary_personas',     label: 'Secondary personas',       placeholder: 'e.g. CFO, RevOps lead', multiline: true },
      { key: 'pain_points',            label: 'Pain points',              placeholder: 'What problems are they solving?', multiline: true },
      { key: 'common_objections',      label: 'Common objections',        placeholder: 'e.g. "We already have a solution"', multiline: true },
      { key: 'trigger_events',         label: 'Trigger events',           placeholder: 'e.g. New CRO hire, funding round', multiline: true },
    ],
    getValues: (draft) => {
      const b = isRecord(draft.icp_block) ? draft.icp_block : {}
      return {
        ideal_customer_profile: String(b.ideal_customer_profile ?? ''),
        primary_buyer_persona:  String(b.primary_buyer_persona  ?? ''),
        secondary_personas:     String(b.secondary_personas     ?? ''),
        pain_points:            String(b.pain_points            ?? ''),
        common_objections:      String(b.common_objections      ?? ''),
        trigger_events:         String(b.trigger_events         ?? ''),
      }
    },
    getSummary: (draft) => {
      const b = isRecord(draft.icp_block) ? draft.icp_block : {}
      return String(b.ideal_customer_profile ?? b.primary_buyer_persona ?? '').trim().slice(0, 100)
    },
    getStats: (draft) => {
      const b = isRecord(draft.icp_block) ? draft.icp_block : {}
      return [
        String(b.primary_buyer_persona ?? '').trim() && `Buyer: ${b.primary_buyer_persona}`,
        String(b.pain_points           ?? '').trim() && 'Pain points captured',
        String(b.common_objections     ?? '').trim() && 'Objections mapped',
      ].filter(Boolean) as string[]
    },
    getBadges: (draft) => {
      const b = isRecord(draft.icp_block) ? draft.icp_block : {}
      const out: string[] = []
      if (String(b.primary_buyer_persona ?? '').trim()) out.push('Persona defined')
      if (String(b.pain_points           ?? '').trim()) out.push('Pain points')
      if (String(b.trigger_events        ?? '').trim()) out.push('Triggers')
      return out.slice(0, 3)
    },
    buildBlock: (v) => ({
      ideal_customer_profile: v.ideal_customer_profile, primary_buyer_persona: v.primary_buyer_persona,
      secondary_personas: v.secondary_personas, pain_points: v.pain_points,
      common_objections: v.common_objections, trigger_events: v.trigger_events,
    }),
    getDraftPayload: (block) => ({ icp_block: block }),
  },

  {
    id: 'great_looks',
    title: 'What "great" looks like',
    subtitle: 'Top performer traits, key metrics, and win/loss stories.',
    icon: Trophy,
    accentColor: 'bg-[color:color-mix(in_oklab,#f59e0b_14%,var(--s3))]',
    blockKey: 'great_looks_block',
    fields: [
      { key: 'top_performer_description', label: 'Top performer description', placeholder: 'What separates your best reps?', multiline: true },
      { key: 'key_metrics',               label: 'Key metrics',               placeholder: 'e.g. 120% quota, 40% win rate', multiline: true },
      { key: 'new_hire_failure_reasons',  label: 'New hire failure reasons',  placeholder: 'Why do new reps typically struggle?', multiline: true },
      { key: 'win_story_example',         label: 'Win story',                 placeholder: 'A recent deal you won and why', multiline: true },
      { key: 'loss_story_example',        label: 'Loss story',                placeholder: 'A recent deal you lost and why', multiline: true },
    ],
    getValues: (draft) => {
      const b = isRecord(draft.great_looks_block) ? draft.great_looks_block : {}
      return {
        top_performer_description: String(b.top_performer_description ?? ''),
        key_metrics:               String(b.key_metrics               ?? ''),
        new_hire_failure_reasons:  String(b.new_hire_failure_reasons  ?? ''),
        win_story_example:         String(b.win_story_example         ?? ''),
        loss_story_example:        String(b.loss_story_example        ?? ''),
      }
    },
    getSummary: (draft) => {
      const b = isRecord(draft.great_looks_block) ? draft.great_looks_block : {}
      return String(b.top_performer_description ?? b.key_metrics ?? '').trim().slice(0, 100)
    },
    getStats: (draft) => {
      const b = isRecord(draft.great_looks_block) ? draft.great_looks_block : {}
      return [
        String(b.key_metrics              ?? '').trim() && 'Key metrics captured',
        String(b.win_story_example        ?? '').trim() && 'Win story included',
        String(b.new_hire_failure_reasons ?? '').trim() && 'Failure patterns noted',
      ].filter(Boolean) as string[]
    },
    getBadges: (draft) => {
      const b = isRecord(draft.great_looks_block) ? draft.great_looks_block : {}
      const out: string[] = []
      if (String(b.key_metrics      ?? '').trim()) out.push('Metrics')
      if (String(b.win_story_example ?? '').trim()) out.push('Win story')
      if (String(b.loss_story_example ?? '').trim()) out.push('Loss story')
      return out.slice(0, 3)
    },
    buildBlock: (v) => ({
      top_performer_description: v.top_performer_description, key_metrics: v.key_metrics,
      new_hire_failure_reasons: v.new_hire_failure_reasons,
      win_story_example: v.win_story_example, loss_story_example: v.loss_story_example,
    }),
    getDraftPayload: (block) => ({ great_looks_block: block }),
  },

  {
    id: 'culture',
    title: 'Culture & voice',
    subtitle: 'Communication style, core values, and team identity.',
    icon: BookOpen,
    accentColor: 'bg-[color:color-mix(in_oklab,#ec4899_12%,var(--s3))]',
    blockKey: 'culture_block',
    fields: [
      { key: 'core_values',     label: 'Core values',          placeholder: 'e.g. Transparency, accountability', multiline: true },
      { key: 'day_one_pride',   label: 'Day one pride',        placeholder: 'What should new hires be proud of on day one?', multiline: true },
      { key: 'off_limits',      label: 'Off limits topics',    placeholder: 'Topics or language to avoid', multiline: true },
      { key: 'voice_style_ids', label: 'Communication style',  placeholder: 'e.g. Direct, consultative, challenger' },
    ],
    getValues: (draft) => {
      const b = isRecord(draft.culture_block) ? draft.culture_block : {}
      return {
        core_values:     String(b.core_values     ?? ''),
        day_one_pride:   String(b.day_one_pride   ?? ''),
        off_limits:      String(b.off_limits      ?? ''),
        voice_style_ids: String(b.voice_style_ids ?? b.voice_style_label ?? ''),
      }
    },
    getSummary: (draft) => {
      const b = isRecord(draft.culture_block) ? draft.culture_block : {}
      return String(b.core_values ?? b.day_one_pride ?? '').trim().slice(0, 100)
    },
    getStats: (draft) => {
      const b = isRecord(draft.culture_block) ? draft.culture_block : {}
      return [
        String(b.core_values   ?? '').trim() && 'Core values defined',
        String(b.off_limits    ?? '').trim() && 'Off-limits topics set',
        String(b.day_one_pride ?? '').trim() && 'Day-one pride captured',
      ].filter(Boolean) as string[]
    },
    getBadges: (draft) => {
      const b = isRecord(draft.culture_block) ? draft.culture_block : {}
      const out: string[] = []
      if (String(b.voice_style_ids ?? '').trim()) out.push(String(b.voice_style_ids).split(',')[0].trim())
      if (String(b.core_values     ?? '').trim()) out.push('Values')
      return out.slice(0, 3)
    },
    buildBlock: (v) => ({
      core_values: v.core_values, day_one_pride: v.day_one_pride,
      off_limits: v.off_limits, voice_style_ids: v.voice_style_ids,
    }),
    getDraftPayload: (block) => ({ culture_block: block }),
  },
]

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function formatSourceAddedAt(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

// ─────────────────────────────────────────────────────────────────────────────
// NEW: Smart text formatter — parses raw draft text into readable structure
// ─────────────────────────────────────────────────────────────────────────────

type ParsedBlock =
  | { kind: 'heading'; level: 1 | 2 | 3; text: string }
  | { kind: 'numbered'; index: number; body: string }
  | { kind: 'bullet'; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'keyvalue'; key: string; value: string }

/**
 * Detects whether a position in text looks like a list-item boundary.
 * A valid list boundary is:  (non-digit)(whitespace or start)(1–2 digits)(". ")(uppercase letter)
 * This avoids splitting on years like "2026" mid-sentence, or "10 hours" etc.
 *
 * Requirements for a REAL numbered-list transition:
 *   - The digit sequence is 1–2 digits (list items 1–99, not years like 2026)
 *   - Followed by ". " and then an uppercase letter or quote
 *   - NOT preceded by another digit (rules out "1,200. Something" or "2026. foo")
 */
function isListBoundary(text: string, pos: number): boolean {
  // Match: (non-digit or start)(1-2 digits)(". ")(uppercase / quote)
  const before = pos > 0 ? text[pos - 1] : ' '
  if (/\d/.test(before)) return false // preceded by digit → year or large number
  const after = text.slice(pos)
  return /^\d{1,2}\.\s+[A-Z"'(]/.test(after)
}

/**
 * Splits a wall of text at true numbered-list boundaries (1–99),
 * leaving mid-sentence numbers like "2026", "10 hours", "12 employees" intact.
 */
function splitAtListBoundaries(raw: string): string[] {
  const segments: string[] = []
  let start = 0
  let i = 0
  while (i < raw.length) {
    if (raw[i] >= '1' && raw[i] <= '9' && isListBoundary(raw, i)) {
      // Only split if this isn't the very start of the string
      if (i > start) {
        segments.push(raw.slice(start, i).trim())
      }
      start = i
    }
    i++
  }
  segments.push(raw.slice(start).trim())
  return segments.filter(Boolean)
}

/**
 * Parses raw draft text into structured blocks for clean rendering.
 *
 * Strategy:
 *   1. Normalise line endings
 *   2. If the text has newline-delimited numbered items, split on newlines first
 *   3. Otherwise use the inline boundary splitter (handles AI-generated walls of text)
 *   4. Each segment is then classified: numbered / bullet / keyvalue / heading / paragraph
 *
 * Key rule: only treat N. as a list item when N is 1–2 digits AND not preceded by a digit.
 * This prevents "2026.", "1,200.", "10 hours" from becoming false list items.
 */
function parseDraftText(raw: string): ParsedBlock[] {
  const blocks: ParsedBlock[] = []
  if (!raw?.trim()) return blocks

  const normalised = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n')

  // ── Phase 1: Check if text is already newline-delimited (each item on its own line)
  const lines = normalised.split('\n').map(l => l.trim()).filter(Boolean)

  // Detect if we have a proper newline-based numbered list (≥2 lines starting with N.)
  const newlineListCount = lines.filter(l => /^\d{1,2}\.\s+/.test(l)).length
  const isNewlineList = newlineListCount >= 2

  let segments: string[]

  if (isNewlineList) {
    // Already line-broken — group lines belonging to each numbered item
    segments = []
    let current = ''
    for (const line of lines) {
      if (/^\d{1,2}\.\s+/.test(line)) {
        if (current) segments.push(current.trim())
        current = line
      } else {
        current = current ? `${current} ${line}` : line
      }
    }
    if (current) segments.push(current.trim())
  } else {
    // Inline wall of text — split at true list boundaries
    const hasInlineList = /(?<!\d)\d{1,2}\.\s+[A-Z"'(]/.test(normalised)
    if (hasInlineList) {
      segments = splitAtListBoundaries(normalised.replace(/\n/g, ' '))
    } else {
      // Plain text — just use lines
      segments = lines
    }
  }

  for (const seg of segments) {
    if (!seg) continue

    // ── Markdown heading
    const mdH = seg.match(/^(#{1,3})\s+(.+)$/)
    if (mdH) {
      blocks.push({ kind: 'heading', level: Math.min(mdH[1].length, 3) as 1|2|3, text: mdH[2].trim() })
      continue
    }

    // ── Numbered item: starts with 1–2 digits followed by ". "
    const numMatch = seg.match(/^(\d{1,2})\.\s+([\s\S]+)$/)
    if (numMatch) {
      blocks.push({ kind: 'numbered', index: parseInt(numMatch[1], 10), body: numMatch[2].trim() })
      continue
    }

    // ── Bullet: "- text" "• text" "* text"
    const bulletMatch = seg.match(/^[-•*]\s+([\s\S]+)$/)
    if (bulletMatch) {
      blocks.push({ kind: 'bullet', text: bulletMatch[1].trim() })
      continue
    }

    // ── Lettered items: "A. text" "a) text" — only single letters, not words
    const letteredMatch = seg.match(/^[A-Za-z][.)]\s+([\s\S]+)$/)
    if (letteredMatch) {
      blocks.push({ kind: 'bullet', text: letteredMatch[1].trim() })
      continue
    }

    // ── Em dash / en dash key — value (e.g. "Empowerment — make AI accessible…")
    const emDashMatch = seg.match(/^([^—–\n]+?)\s*[—–]\s+([\s\S]+)$/)
    if (emDashMatch && emDashMatch[1].trim().length <= 48) {
      blocks.push({ kind: 'keyvalue', key: emDashMatch[1].trim(), value: emDashMatch[2].trim() })
      continue
    }

    // ── Key: value — "Pitch Drill: ..." "The Problem: ..."
    // Key must be 2–35 chars, no digits, no sentence punctuation before colon
    const kvMatch = seg.match(/^([A-Za-z][A-Za-z\s]{1,33}[A-Za-z]):\s+([\s\S]{4,})$/)
    if (kvMatch && !kvMatch[1].includes('.') && kvMatch[1].split(' ').length <= 5) {
      blocks.push({ kind: 'keyvalue', key: kvMatch[1].trim(), value: kvMatch[2].trim() })
      continue
    }

    // ── Short ALL CAPS line → section heading
    if (seg === seg.toUpperCase() && seg.length < 60 && /[A-Z]/.test(seg) && !seg.includes('"')) {
      blocks.push({ kind: 'heading', level: 2, text: seg })
      continue
    }

    // ── Paragraph fallback
    blocks.push({ kind: 'paragraph', text: seg })
  }

  return blocks
}

/** Renders a single parsed block */
function DraftBlock({ block }: { block: ParsedBlock }) {
  if (block.kind === 'heading') {
    if (block.level === 1) {
      return <h3 className="text-sn-base font-semibold text-[color:var(--t1)] mt-1">{block.text}</h3>
    }
    if (block.level === 2) {
      return (
        <div className="flex items-center gap-2 pt-1">
          <div className="h-px flex-1 bg-[color:var(--line2)]" aria-hidden />
          <span className="shrink-0 text-sn-xs font-semibold uppercase tracking-widest text-[color:var(--t2)]">{block.text}</span>
          <div className="h-px flex-1 bg-[color:var(--line2)]" aria-hidden />
        </div>
      )
    }
    return <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t2)]">{block.text}</p>
  }

  if (block.kind === 'numbered') {
    return (
      <div className="flex items-start gap-3">
        <span className="mt-[3px] flex size-5 shrink-0 items-center justify-center rounded-full bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-sn-xs font-bold tabular-nums text-[color:var(--blue)]">
          {block.index}
        </span>
        <p className="flex-1 text-sn-sm leading-relaxed text-[color:var(--t1)]">{block.body}</p>
      </div>
    )
  }

  if (block.kind === 'bullet') {
    return (
      <div className="flex items-start gap-2.5">
        <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-[color:var(--blue)] opacity-60" aria-hidden />
        <p className="flex-1 text-sn-sm leading-relaxed text-[color:var(--t1)]">{block.text}</p>
      </div>
    )
  }

  if (block.kind === 'keyvalue') {
    return (
      <div className="flex gap-3 py-2.5 first:pt-0 last:pb-0">
        <span className="mt-0.5 size-1.5 shrink-0 rounded-full bg-[color:var(--blue)] opacity-70" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{block.key}</p>
          <p className="mt-1 text-sn-sm leading-relaxed text-[color:var(--t2)]">{block.value}</p>
        </div>
      </div>
    )
  }

  // paragraph
  return <p className="text-sn-sm leading-relaxed text-[color:var(--t1)]">{block.text}</p>
}

/**
 * Renders draft text as clean structured content.
 * Groups consecutive bullets/numbered items, separates key-value cards.
 */
function FormatDraftText({ text, label, showLabel = true, compact = false }: { text: string; label?: string; showLabel?: boolean; compact?: boolean }) {
  const t = (text ?? '').trim()
  if (!t) {
    return <p className={cn('text-sn-sm', DNA_CARD_MUTED)}>No saved text yet.</p>
  }

  const blocks = parseDraftText(t)

  // Group consecutive same-kind blocks for tighter rendering
  type Group =
    | { type: 'numbered'; items: Extract<ParsedBlock, { kind: 'numbered' }>[] }
    | { type: 'bullets'; items: Extract<ParsedBlock, { kind: 'bullet' }>[] }
    | { type: 'keyvalues'; items: Extract<ParsedBlock, { kind: 'keyvalue' }>[] }
    | { type: 'single'; block: ParsedBlock }

  const groups: Group[] = []
  let gi = 0
  while (gi < blocks.length) {
    const b = blocks[gi]
    if (b.kind === 'numbered') {
      const items: Extract<ParsedBlock, { kind: 'numbered' }>[] = []
      while (gi < blocks.length && blocks[gi].kind === 'numbered') {
        items.push(blocks[gi] as Extract<ParsedBlock, { kind: 'numbered' }>)
        gi++
      }
      groups.push({ type: 'numbered', items })
    } else if (b.kind === 'bullet') {
      const items: Extract<ParsedBlock, { kind: 'bullet' }>[] = []
      while (gi < blocks.length && blocks[gi].kind === 'bullet') {
        items.push(blocks[gi] as Extract<ParsedBlock, { kind: 'bullet' }>)
        gi++
      }
      groups.push({ type: 'bullets', items })
    } else if (b.kind === 'keyvalue') {
      const items: Extract<ParsedBlock, { kind: 'keyvalue' }>[] = []
      while (gi < blocks.length && blocks[gi].kind === 'keyvalue') {
        items.push(blocks[gi] as Extract<ParsedBlock, { kind: 'keyvalue' }>)
        gi++
      }
      groups.push({ type: 'keyvalues', items })
    } else {
      groups.push({ type: 'single', block: b })
      gi++
    }
  }

  return (
    <div className={cn(compact ? 'space-y-2' : 'space-y-3')}>
      {label && showLabel ? (
        <p className={cn('text-sn-xs font-semibold uppercase tracking-wide', DNA_CARD_MUTED)}>{label}</p>
      ) : null}
      {groups.map((g, gi) => {
        if (g.type === 'numbered') {
          return (
            <div key={gi} className="divide-y divide-[color:var(--line2)] rounded-xl border border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--t1)_2%,var(--s2))] px-4 py-1">
              {g.items.map((item, ii) => (
                <div key={ii} className="py-3">
                  <DraftBlock block={item} />
                </div>
              ))}
            </div>
          )
        }
        if (g.type === 'bullets') {
          return (
            <div key={gi} className="space-y-2 rounded-xl border border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--t1)_2%,var(--s2))] px-4 py-3.5">
              {g.items.map((item, ii) => (
                <DraftBlock key={ii} block={item} />
              ))}
            </div>
          )
        }
        if (g.type === 'keyvalues') {
          return (
            <div key={gi} className="divide-y divide-[color:var(--line2)] rounded-xl border border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--t1)_2%,var(--s2))] px-4 py-1">
              {g.items.map((item, ii) => (
                <DraftBlock key={ii} block={item} />
              ))}
            </div>
          )
        }
        return <DraftBlock key={gi} block={g.block} />
      })}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// UPDATED: MergedReadOnlySegmented — now uses FormatDraftText instead of <pre>
// ─────────────────────────────────────────────────────────────────────────────

function MergedReadOnlySegmented({ text }: { text: string }) {
  const { preamble, segments } = parseMergedOnboardingField(text)
  const hasMarkers = segments.length > 0

  if (!hasMarkers) {
    const t = String(text ?? '').trim()
    if (!t) {
      return <p className={cn('text-sn-sm', DNA_CARD_MUTED)}>No saved text yet.</p>
    }
    return <FormatDraftText text={t} showLabel={false} compact />
  }

  return (
    <div className="space-y-3">
      {preamble ? <FormatDraftText text={preamble} showLabel={false} compact /> : null}
      {segments.map((seg, i) => (
        <div
          key={`${seg.header}-${i}`}
          className="rounded-lg border border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--blue)_4%,var(--s2))] px-3.5 py-3"
        >
          <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--blue)]">
            {mergeChannelUiTitle(seg.channel)}
          </p>
          <FormatDraftText text={seg.body} showLabel={false} compact />
        </div>
      ))}
    </div>
  )
}

const DRAWER_TABS: { id: TabType; label: string; icon: typeof Layers }[] = [
  { id: 'all', label: 'Answers', icon: Layers },
  { id: 'docs', label: 'Files', icon: FileText },
  { id: 'urls', label: 'Websites', icon: Link2 },
  { id: 'crm', label: 'CRM', icon: Database },
]

function DrawerTabBar({ active, onChange }: { active: TabType; onChange: (tab: TabType) => void }) {
  return (
    <div className="px-5 pb-4">
      <div
        role="tablist"
        aria-label="Section sources"
        className="grid grid-cols-4 gap-1 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-1"
      >
        {DRAWER_TABS.map((tab) => {
          const TabIcon = tab.icon
          const isActive = active === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChange(tab.id)}
              className={cn(
                'flex flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-sn-xs font-medium transition-colors sm:flex-row sm:gap-1.5 sm:px-2.5 sm:py-2 sm:text-sn-xs',
                isActive
                  ? 'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-sm ring-1 ring-inset ring-[color:var(--line2)]'
                  : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
              )}
            >
              <TabIcon className={cn('size-3.5 shrink-0', isActive ? 'text-[color:var(--blue)]' : 'opacity-60')} aria-hidden />
              <span className="truncate">{tab.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function DrawerFieldCard({
  label,
  badge,
  children,
}: {
  label: string
  badge?: ReactNode
  children: ReactNode
}) {
  return (
    <article className="overflow-hidden rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--t1)_2%,var(--s1))] px-4 py-2.5">
        <h3 className="text-sn-sm font-semibold tracking-tight text-[color:var(--t1)]">{label}</h3>
        {badge}
      </div>
      <div className="px-4 py-4">{children}</div>
    </article>
  )
}

function DrawerEmptyState({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof Link2
  title: string
  description: string
}) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-[color:var(--line2)] bg-[color:var(--s2)] px-6 py-14 text-center">
      <span className="flex size-10 items-center justify-center rounded-xl bg-[color:var(--s3)] text-[color:var(--t2)]">
        <Icon className="size-5 opacity-70" aria-hidden />
      </span>
      <p className="mt-4 text-sn-base font-medium text-[color:var(--t1)]">{title}</p>
      <p className={cn('mt-1.5 max-w-xs text-sn-xs leading-relaxed', DNA_CARD_MUTED)}>{description}</p>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Rest of file — unchanged from original
// ─────────────────────────────────────────────────────────────────────────────

function DnaWorkspaceSourceRow({ raw }: { raw: Record<string, unknown> }) {
  const name = String(raw.name ?? 'Untitled')
  const type = String(raw.type ?? '')
  const source = String(raw.source ?? '')
  const url = String(raw.url ?? raw.source_url ?? '').trim()
  const added = formatSourceAddedAt((raw.added_at as string | null | undefined) ?? null)
  const href = url && (url.startsWith('http') ? url : `https://${url}`)
  return (
    <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3.5 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-sn-sm font-medium text-[color:var(--t1)]">{name}</p>
        <div className="flex shrink-0 flex-wrap gap-1.5">
          {type ? (
            <span className="rounded bg-[color:var(--s3)] px-1.5 py-0.5 text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t2)]">
              {type}
            </span>
          ) : null}
          {source ? (
            <span className="rounded bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s3))] px-1.5 py-0.5 text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--blue)]">
              {source}
            </span>
          ) : null}
        </div>
      </div>
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer"
          className="mt-1.5 block truncate text-sn-xs font-medium text-[color:var(--blue)] hover:underline">
          {url}
        </a>
      ) : null}
      {added ? <p className={cn('mt-1 text-sn-xs', DNA_CARD_MUTED)}>Added {added}</p> : null}
    </div>
  )
}

function OnboardingUrlsTab({ draft, dnaSourceFiles, fieldWebSlices }: {
  draft: Record<string, unknown>
  dnaSourceFiles?: Record<string, unknown>[]
  fieldWebSlices?: { fieldLabel: string; text: string }[]
}) {
  const { primary, linked } = getOnboardingDraftUrls(draft)
  const hosts = collectOnboardingUrlHosts(draft)
  const matched = filterDnaSourcesByOnboardingUrls(dnaSourceFiles, draft)
  const ai = getOnboardingAiAnalysis(draft)
  const sourcesUsed = Array.isArray(ai?.sources_used)
    ? (ai!.sources_used as unknown[]).filter((x): x is string => typeof x === 'string')
    : []
  const scraped = ai && typeof ai.website_scraped === 'boolean' ? ai.website_scraped : null
  const analyzerSnippets = getWebDerivedAnalyzerSnippets(draft)
  const hasFieldWeb = (fieldWebSlices?.length ?? 0) > 0
  const hasDraftUrls = Boolean(primary) || linked.length > 0
  const hasFromDraft = hasDraftUrls || scraped !== null || sourcesUsed.length > 0

  if (!hasFromDraft && matched.length === 0 && !hasFieldWeb && analyzerSnippets.length === 0) {
    return (
      <DrawerEmptyState
        icon={Link2}
        title="No website content yet"
        description="Add your company website during onboarding or save a URL to your DNA library."
      />
    )
  }

  return (
    <div className="space-y-6">
      {hasFieldWeb ? (
        <section className="space-y-3">
          <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t2)]">From this step</p>
          <div className="space-y-3">
            {fieldWebSlices!.map((row) => (
              <DrawerFieldCard key={row.fieldLabel} label={row.fieldLabel}>
                <FormatDraftText text={row.text} showLabel={false} compact />
              </DrawerFieldCard>
            ))}
          </div>
        </section>
      ) : null}

      {analyzerSnippets.length > 0 ? (
        <section className="space-y-3">
          <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t2)]">Website analysis</p>
          <div className="space-y-3">
            {analyzerSnippets.map((sn) => (
              <DrawerFieldCard key={sn.label} label={sn.label}>
                <FormatDraftText text={sn.value} showLabel={false} compact />
              </DrawerFieldCard>
            ))}
          </div>
        </section>
      ) : null}

      {hasFromDraft && (
        <section className="space-y-3">
          <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t2)]">Saved URLs</p>
          <div className="space-y-2 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3">
            {primary ? (
              <div className="py-1">
                <p className={cn('text-sn-xs font-semibold uppercase tracking-wide', DNA_CARD_MUTED)}>Primary</p>
                <a href={primary.startsWith('http') ? primary : `https://${primary}`} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-sn-sm font-medium text-[color:var(--blue)] hover:underline break-all">
                  {primary}
                </a>
              </div>
            ) : null}
            {linked.length > 0 ? (
              <div className={cn(primary ? 'border-t border-[color:var(--line2)] pt-3' : 'py-1')}>
                <p className={cn('text-sn-xs font-semibold uppercase tracking-wide', DNA_CARD_MUTED)}>Linked</p>
                <ul className="mt-2 space-y-2">
                  {linked.map((u) => (
                    <li key={u}>
                      <a href={u.startsWith('http') ? u : `https://${u}`} target="_blank" rel="noopener noreferrer" className="text-sn-sm text-[color:var(--blue)] hover:underline break-all">
                        {u}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {scraped !== null ? (
              <p className={cn('text-sn-xs border-t border-[color:var(--line2)] pt-3', DNA_CARD_MUTED)}>
                Live site read during analysis:{' '}
                <span className="font-medium text-[color:var(--t1)]">{scraped ? 'Yes' : 'No'}</span>
              </p>
            ) : null}
            {sourcesUsed.length > 0 ? (
              <div className="border-t border-[color:var(--line2)] pt-3">
                <p className={cn('text-sn-xs font-semibold uppercase tracking-wide', DNA_CARD_MUTED)}>Analyzer sources</p>
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {sourcesUsed.map((s) => (
                    <li key={s} className="rounded-md bg-[color:var(--s3)] px-2 py-0.5 text-sn-xs font-medium text-[color:var(--t1)]">
                      {s}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </section>
      )}

      {hosts.size > 0 && (
        <section className="space-y-3">
          <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t2)]">DNA library matches</p>
          {matched.length === 0 ? (
            <p className={cn('rounded-xl border border-dashed border-[color:var(--line2)] px-4 py-8 text-center text-sn-xs', DNA_CARD_MUTED)}>
              No matching website sources yet.
            </p>
          ) : (
            <div className="space-y-2">
              {matched.map((row, idx) => (
                <DnaWorkspaceSourceRow key={String((row as { id?: string }).id ?? `url-${idx}`)} raw={row} />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  )
}

function OnboardingDocsTab({ draft, dnaSourceFiles, hasBlendedInMergedFields }: {
  draft: Record<string, unknown>
  dnaSourceFiles?: Record<string, unknown>[]
  hasBlendedInMergedFields?: boolean
}) {
  const { excerpts, namesOnly } = getOnboardingDraftDocExcerpts(draft)
  const matched = filterDnaSourcesByOnboardingDocNames(dnaSourceFiles, draft)

  if (excerpts.length === 0 && namesOnly.length === 0 && matched.length === 0 && !hasBlendedInMergedFields) {
    return (
      <DrawerEmptyState
        icon={FileText}
        title="No files saved yet"
        description="Documents you upload during onboarding or in your DNA library appear here."
      />
    )
  }

  return (
    <div className="space-y-6">
      {hasBlendedInMergedFields && excerpts.length === 0 && namesOnly.length === 0 && matched.length === 0 ? (
        <p className={cn('rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 text-sn-xs leading-relaxed', DNA_CARD_MUTED)}>
          Combined file and website text is in Answers; no file excerpts on this draft yet.
        </p>
      ) : null}

      {excerpts.length > 0 ? (
        <section className="space-y-3">
          <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t2)]">File excerpts</p>
          <div className="space-y-3">
            {excerpts.map((ex) => (
              <DrawerFieldCard
                key={ex.filename}
                label={ex.filename}
                badge={
                  typeof ex.char_count === 'number' ? (
                    <span className={cn('text-sn-xs tabular-nums', DNA_CARD_MUTED)}>
                      {ex.char_count.toLocaleString()} chars
                    </span>
                  ) : undefined
                }
              >
                {ex.excerpt
                  ? <FormatDraftText text={ex.excerpt} showLabel={false} compact />
                  : <p className={cn('text-sn-sm', DNA_CARD_MUTED)}>No excerpt saved yet.</p>}
              </DrawerFieldCard>
            ))}
          </div>
        </section>
      ) : null}

      {namesOnly.length > 0 ? (
        <section className="space-y-3">
          <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t2)]">Attached files</p>
          <ul className="flex flex-wrap gap-2">
            {namesOnly.map((n) => (
              <li key={n} className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 text-sn-xs font-medium text-[color:var(--t1)]">
                {n}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="space-y-3">
        <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t2)]">DNA library matches</p>
        {matched.length === 0 ? (
          <p className={cn('rounded-xl border border-dashed border-[color:var(--line2)] px-4 py-8 text-center text-sn-xs', DNA_CARD_MUTED)}>
            No matching documents in your library yet.
          </p>
        ) : (
          <div className="space-y-2">
            {matched.map((row, idx) => (
              <DnaWorkspaceSourceRow key={String((row as { id?: string }).id ?? `doc-${idx}`)} raw={row} />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

function OnboardingCrmTab({
  dna,
  stepId,
}: {
  dna?: CompanyDnaWire | null
  stepId: string
}) {
  const pipeline = crmPipelineHighlights(dna, stepId)
  const hasContent = crmPipelineHasContent(pipeline)

  if (!hasContent) {
    return (
      <DrawerEmptyState
        icon={Database}
        title="No CRM data for this section"
        description={
          stepId === 'icp'
            ? 'Connect HubSpot or Salesforce and sync deals. Objections and buyer language appear here.'
            : stepId === 'what_you_sell'
              ? 'Connect HubSpot or Salesforce and sync deals. Deal size, cycle, and competitors appear here.'
              : 'Connect HubSpot or Salesforce and sync deals. Pipeline insights for this section appear here.'
        }
      />
    )
  }

  return (
    <div className="space-y-6">
      {(pipeline.dealSizeLabel || pipeline.salesCycleLabel || pipeline.winRate) && (
        <section className="space-y-3">
          <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t2)]">Deal metrics</p>
          <div className="flex flex-wrap gap-2">
            {pipeline.dealSizeLabel ? (
              <span className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 text-sn-xs font-medium text-[color:var(--t1)]">
                {pipeline.dealSizeLabel}
              </span>
            ) : null}
            {pipeline.salesCycleLabel ? (
              <span className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 text-sn-xs font-medium text-[color:var(--t1)]">
                {pipeline.salesCycleLabel}
              </span>
            ) : null}
            {pipeline.winRate ? (
              <span className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 text-sn-xs font-medium text-[color:var(--t1)]">
                Win rate: {pipeline.winRate}
              </span>
            ) : null}
          </div>
        </section>
      )}

      {pipeline.objections.length > 0 ? (
        <section className="space-y-3">
          <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t2)]">
            Objections ({pipeline.objections.length})
          </p>
          <ul className="divide-y divide-[color:var(--line2)] rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-1">
            {pipeline.objections.map((o) => (
              <li key={o} className="py-2.5 text-sn-sm leading-relaxed text-[color:var(--t1)]">
                {o}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {pipeline.competitors.length > 0 ? (
        <DrawerFieldCard label="Competitors in lost deals">
          <p className="text-sn-sm leading-relaxed text-[color:var(--t1)]">{pipeline.competitors.join(', ')}</p>
        </DrawerFieldCard>
      ) : null}

      {pipeline.lostStages.length > 0 ? (
        <DrawerFieldCard label="Top lost deal stages">
          <p className="text-sn-sm text-[color:var(--t1)]">{pipeline.lostStages.join(', ')}</p>
        </DrawerFieldCard>
      ) : null}

      {pipeline.buyerLanguage.length > 0 ? (
        <section className="space-y-3">
          <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t2)]">Buyer language</p>
          <ul className="divide-y divide-[color:var(--line2)] rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-1">
            {pipeline.buyerLanguage.map((phrase) => (
              <li key={phrase} className="py-2.5 text-sn-sm italic leading-relaxed text-[color:var(--t1)]">
                {phrase}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}

function DrawerDnaLibraryActionStrip({
  variant, actions,
}: {
  variant: 'docs' | 'urls' | 'crm'
  actions: DnaOnboardingDrawerSourceActions
}) {
  const { onAddDocument, onAddWebsite, onConnectCrm } = actions

  if (variant === 'docs' && onAddDocument) {
    return (
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3">
        <p className="text-sn-xs text-[color:var(--t2)]">Add a document to your DNA library</p>
        <button type="button" onClick={onAddDocument}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3.5 py-1.5 text-sn-xs font-semibold text-white transition hover:brightness-110">
          <Upload className="size-3.5 shrink-0 opacity-90" aria-hidden />
          Upload
        </button>
      </div>
    )
  }
  if (variant === 'urls' && onAddWebsite) {
    return (
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3">
        <p className="text-sn-xs text-[color:var(--t2)]">Save a public URL to your library</p>
        <button type="button" onClick={onAddWebsite}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3.5 py-1.5 text-sn-xs font-semibold text-white transition hover:brightness-110">
          <Link2 className="size-3.5 shrink-0 opacity-90" aria-hidden />
          Add URL
        </button>
      </div>
    )
  }
  if (variant === 'crm' && onConnectCrm) {
    return (
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3">
        <p className="text-sn-xs text-[color:var(--t2)]">Connect HubSpot or Salesforce</p>
        <button type="button" onClick={onConnectCrm}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3.5 py-1.5 text-sn-xs font-semibold text-white transition hover:brightness-110">
          <Plug className="size-3.5 shrink-0 opacity-90" aria-hidden />
          Integrations
        </button>
      </div>
    )
  }
  return null
}

// ─────────────────────────────────────────────────────────────────────────────
// Auto-Resizing Textarea — unchanged
// ─────────────────────────────────────────────────────────────────────────────

function AutoResizeTextarea({
  value, onChange, editable, placeholder, id,
}: {
  value: string
  onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void
  editable: boolean
  placeholder?: string
  id?: string
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`
    }
  }, [value, editable])

  return (
    <textarea
      id={id}
      ref={textareaRef}
      rows={3}
      readOnly={!editable}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      className={cn(
        'w-full resize-none overflow-hidden rounded-lg border px-4 py-3 text-sn-base leading-relaxed transition-all',
        editable
          ? 'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)] placeholder:text-[color:var(--t2)] shadow-sm focus:border-[color:var(--blue)] focus:outline-none focus:ring-1 focus:ring-[color:var(--blue)]'
          : 'cursor-default border-transparent bg-[color:color-mix(in_oklab,var(--t1)_3%,var(--s2))] text-[color:var(--t1)] focus:outline-none'
      )}
    />
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Edit Drawer — unchanged
// ─────────────────────────────────────────────────────────────────────────────

function EditDrawer({
  step, stepIndex, draft, lastUpdatedAt, dnaSourceFiles, dna,
  drawerSourceActions, fieldHealth, onFieldFlagged, onClose, onSaved,
}: {
  step: StepDef
  stepIndex: number
  draft: Record<string, unknown>
  lastUpdatedAt?: string | null
  dnaSourceFiles?: Record<string, unknown>[]
  dna?: CompanyDnaWire | null
  drawerSourceActions?: DnaOnboardingDrawerSourceActions
  fieldHealth?: OrgCompanyHealth | null
  onFieldFlagged?: () => void
  onClose: () => void
  onSaved: (updatedDraft: Record<string, unknown>) => void
}) {
  const [activeTab, setActiveTab] = useState<TabType>('all')
  const initialMerged = useMemo(
    () => mergeStepValuesForDisplay(step.id, step.getValues(draft), dna),
    [step, draft, dna],
  )
  const [values, setValues] = useState<Record<string, string>>(() => initialMerged.values)
  const [crmFieldKeys, setCrmFieldKeys] = useState<Set<string>>(() => initialMerged.crmFieldKeys)
  const [dnaFieldKeys, setDnaFieldKeys] = useState<Set<string>>(() => initialMerged.dnaFieldKeys)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [editable, setEditable] = useState(false)
  const [isClosing, setIsClosing] = useState(false)
  const [mounted, setMounted] = useState(false)

  const drawerActions = drawerSourceActions ?? {}
  const Icon = step.icon
  const canEditFields = step.fields.length > 0

  useEffect(() => { setMounted(true) }, [])

  const handleClose = useCallback(() => {
    if (saving) return
    setIsClosing(true)
    setTimeout(() => onClose(), 300)
  }, [saving, onClose])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !saving) handleClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [handleClose, saving])

  const handleCancelEdit = useCallback(() => {
    setEditable(false)
    const merged = mergeStepValuesForDisplay(step.id, step.getValues(draft), dna)
    setValues(merged.values)
    setCrmFieldKeys(merged.crmFieldKeys)
    setDnaFieldKeys(merged.dnaFieldKeys)
    setError(null)
  }, [step, draft, dna])

  const handleSave = useCallback(async () => {
    if (!canEditFields || !editable) return
    setSaving(true); setError(null)
    try {
      const block = step.buildBlock(values)
      const payload = step.getDraftPayload(block)
      await saveTeamOnboardingDraft(payload as Parameters<typeof saveTeamOnboardingDraft>[0])
      try { await useAuthStore.getState().fetchProfile() } catch { /* best effort */ }
      const p = useAuthStore.getState().profile as Record<string, unknown> | null | undefined
      const serverDraft = getTeamOnboardingDraft(p)
      const localMerge = { ...draft, ...(step.blockKey ? { [step.blockKey]: block } : block) }
      const updatedDraft = serverDraft && Object.keys(serverDraft).length > 0 ? { ...localMerge, ...serverDraft } : localMerge
      onSaved(updatedDraft)
      setEditable(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Try again.')
    } finally {
      setSaving(false)
    }
  }, [values, step, draft, onSaved, editable, canEditFields])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!editable || !canEditFields || saving || activeTab !== 'all') return
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); void handleSave() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editable, canEditFields, saving, activeTab, handleSave])

  useEffect(() => {
    if (!editable) {
      const merged = mergeStepValuesForDisplay(step.id, step.getValues(draft), dna)
      setValues(merged.values)
      setCrmFieldKeys(merged.crmFieldKeys)
      setDnaFieldKeys(merged.dnaFieldKeys)
    }
  }, [draft, step, editable, dna])

  const fieldWebSlices = useMemo(
    () => step.fields.map((f) => {
      const t = values[f.key] ?? ''
      const body = extractBodiesForChannelsFromField(t, ['web_site'])
      return body ? { fieldLabel: f.label, text: body } : null
    }).filter((x): x is { fieldLabel: string; text: string } => x !== null),
    [step.fields, values],
  )

  const hasBlendedInMergedFields = useMemo(
    () => step.fields.some((f) => fieldHasMergeSegmentChannel(values[f.key] ?? '', 'ai_docs_and_web')),
    [step.fields, values],
  )

  const draftUpdatedAt = typeof draft.updated_at === 'string' ? draft.updated_at : null
  const displayUpdatedAt = draftUpdatedAt || lastUpdatedAt

  return createPortal(
    <div
      className={cn(
        'fixed inset-0 z-[500] flex justify-end bg-black/40 backdrop-blur-md transition-opacity duration-300',
        mounted && !isClosing ? 'opacity-100' : 'opacity-0',
      )}
      role="presentation"
      onClick={(e) => { if (e.target === e.currentTarget && !saving) handleClose() }}
    >
      <div
        role="dialog" aria-modal="true" aria-labelledby="dna drawer title"
        className={cn(
          'flex h-[100dvh] w-full max-w-[min(100vw-1rem,34rem)] flex-col bg-[color:var(--s1)] shadow-2xl transition-transform duration-300 sm:border-l sm:border-[color:var(--line)]',
          mounted && !isClosing ? 'translate-x-0' : 'translate-x-full',
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 border-b border-[color:var(--line2)] bg-[color:var(--s1)]">
          <div className="flex items-start justify-between px-5 pb-1 pt-5">
            <div className="flex items-center gap-3">
              <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ring-black/5', step.accentColor)}>
                <Icon className="size-5 text-[color:var(--t1)]" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-sn-xs font-semibold uppercase tracking-wider text-[color:var(--t3)]">
                  Step {stepIndex} of {STEPS.length}
                </p>
                <h2 id="dna-drawer-title" className="text-sn-md font-semibold tracking-tight text-[color:var(--t1)]">
                  {step.title}
                </h2>
              </div>
            </div>
            <button type="button" onClick={handleClose}
              className="flex size-8 shrink-0 items-center justify-center rounded-lg text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
              aria-label="Close panel">
              <X className="size-4" aria-hidden />
            </button>
          </div>

          <DrawerTabBar active={activeTab} onChange={setActiveTab} />
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-5">

          {activeTab === 'all' && (
            step.fields.length === 0 ? (
              <p className="text-sn-sm text-[color:var(--t2)]">No editable fields for this step.</p>
            ) : (
              <div className="space-y-4">
                {!editable && (
                  <p className="text-sn-xs text-[color:var(--t2)]">
                    {crmFieldKeys.size > 0 || dnaFieldKeys.size > 0
                      ? 'Saved answers with Company Information / CRM data merged in. Empty fields were pre-filled from sources — use Edit section to refine.'
                      : 'Saved answers. Use Edit section below to update wording.'}
                  </p>
                )}
                {step.fields.map((field) => {
                  const ragKey = ragKeyForDnaField(step.id, field.key)
                  const sourceBadge = crmFieldKeys.has(field.key) ? (
                        <span className="rounded-md bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s3))] px-2 py-0.5 text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--blue)]">
                          CRM
                        </span>
                      ) : dnaFieldKeys.has(field.key) ? (
                        <span className="rounded-md bg-[color:color-mix(in_oklab,var(--g)_12%,var(--s3))] px-2 py-0.5 text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--g)]">
                          From DNA
                        </span>
                      ) : null
                  return (
                  <DrawerFieldCard
                    key={field.key}
                    label={field.label}
                    badge={
                      sourceBadge || ragKey ? (
                        <span className="inline-flex items-center gap-1.5">
                          {sourceBadge}
                          {ragKey ? (
                            <FieldHealthBadge
                              ragFieldKey={ragKey}
                              health={fieldHealth?.fields?.[ragKey] ?? null}
                              onFlagged={onFieldFlagged}
                            />
                          ) : null}
                        </span>
                      ) : undefined
                    }
                  >
                    {field.multiline ? (
                      editable ? (
                        <AutoResizeTextarea
                          id={`drawer-${field.key}`}
                          value={values[field.key] ?? ''}
                          onChange={(e) => setValues((p) => ({ ...p, [field.key]: e.target.value }))}
                          editable
                          placeholder={field.placeholder}
                        />
                      ) : (
                        <MergedReadOnlySegmented text={values[field.key] ?? ''} />
                      )
                    ) : (
                      <input
                        id={`drawer-${field.key}`}
                        type="text"
                        readOnly={!editable}
                        value={values[field.key] ?? ''}
                        onChange={(e) => setValues((p) => ({ ...p, [field.key]: e.target.value }))}
                        placeholder={field.placeholder}
                        className={cn(
                          'h-10 w-full rounded-lg border px-3 text-sn-sm transition-all',
                          editable
                            ? 'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)] placeholder:text-[color:var(--t3)] focus:border-[color:var(--blue)] focus:outline-none focus:ring-1 focus:ring-[color:var(--blue)]'
                            : 'cursor-default border-transparent bg-transparent px-0 text-[color:var(--t1)] focus:outline-none',
                        )}
                      />
                    )}
                  </DrawerFieldCard>
                  )
                })}
              </div>
            )
          )}

          {activeTab === 'urls' && (
            <div className="pb-2">
              <DrawerDnaLibraryActionStrip variant="urls" actions={drawerActions} />
              <OnboardingUrlsTab draft={draft} dnaSourceFiles={dnaSourceFiles} fieldWebSlices={fieldWebSlices} />
            </div>
          )}
          {activeTab === 'docs' && (
            <div className="pb-2">
              <DrawerDnaLibraryActionStrip variant="docs" actions={drawerActions} />
              <OnboardingDocsTab draft={draft} dnaSourceFiles={dnaSourceFiles} hasBlendedInMergedFields={hasBlendedInMergedFields} />
            </div>
          )}
          {activeTab === 'crm' && (
            <div className="pb-2">
              <DrawerDnaLibraryActionStrip variant="crm" actions={drawerActions} />
              <OnboardingCrmTab dna={dna} stepId={step.id} />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-col-reverse items-center justify-between gap-3 border-t border-[color:var(--line2)] bg-[color:var(--s1)] px-5 py-4 sm:flex-row">
          <div className="w-full sm:w-auto">
            {error ? (
              <p className="text-sn-xs font-medium text-red-500">{error}</p>
            ) : (
              <p className="text-sn-xs text-[color:var(--t3)]">Updated {formatDnaLastUpdated(displayUpdatedAt)}</p>
            )}
          </div>
          <div className="flex w-full shrink-0 gap-3 sm:w-auto">
            {activeTab === 'all' && canEditFields ? (
              !editable ? (
                <>
                  <button type="button" onClick={handleClose}
                    className="flex h-10 flex-1 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-5 text-sn-base font-medium text-[color:var(--t1)] shadow-sm transition hover:bg-[color:var(--s2)] sm:flex-none">
                    Close
                  </button>
                  <button type="button" onClick={() => setEditable(true)}
                    className="flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-[color:var(--blue)] px-5 text-sn-base font-medium text-white shadow-sm transition hover:brightness-110 sm:flex-none">
                    <Pencil className="size-4" aria-hidden />
                    Edit section
                  </button>
                </>
              ) : (
                <>
                  <button type="button" onClick={handleCancelEdit} disabled={saving}
                    className="flex h-10 flex-1 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-5 text-sn-base font-medium text-[color:var(--t1)] shadow-sm transition hover:bg-[color:var(--s2)] disabled:opacity-50 sm:flex-none">
                    Cancel
                  </button>
                  <button type="button" onClick={() => void handleSave()} disabled={saving}
                    className="flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-[color:var(--blue)] px-6 text-sn-base font-medium text-white shadow-sm transition hover:brightness-110 disabled:opacity-50 sm:flex-none">
                    <Save className="size-4 opacity-90" aria-hidden />
                    {saving ? 'Saving' : 'Save changes'}
                  </button>
                </>
              )
            ) : (
              <button type="button" onClick={handleClose}
                className="flex h-10 w-full items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-6 text-sn-base font-medium text-[color:var(--t1)] shadow-sm transition hover:bg-[color:var(--s2)] sm:w-auto">
                Close
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Step card — unchanged
// ─────────────────────────────────────────────────────────────────────────────

function StepCard({
  step, stepIndex, draft, dna, onClick,
}: {
  step: StepDef
  stepIndex: number
  draft: Record<string, unknown>
  dna?: CompanyDnaWire | null
  onClick: () => void
}) {
  const status = getEffectiveStepStatus(step.id, draft, dna, {
    blockKey: step.blockKey,
    fieldCount: step.fields.length,
    getValues: step.getValues,
    getSummary: step.getSummary,
  })
  const Icon = step.icon
  const totalFields = step.fields.length
  const mergedForCount = mergeStepValuesForDisplay(step.id, step.getValues(draft), dna)
  const filledFields =
    totalFields === 0
      ? status === 'complete'
        ? 1
        : 0
      : Object.values(mergedForCount.values).filter((v) => String(v ?? '').trim()).length
  const progressPct = totalFields === 0
    ? (status === 'complete' ? 100 : 0)
    : Math.round((filledFields / totalFields) * 100)
  const displayProgressPct = status === 'complete' ? 100 : progressPct
  const stats = effectiveStats(step.id, draft, step.getStats(draft), step.getValues, dna)
  const badges = effectiveBadges(step.id, draft, step.getBadges(draft), step.getValues, dna)

  return (
    <button
      type="button"
      id={`company-dna-step-${step.id}`}
      onClick={onClick}
      className={cn(
        'group relative scroll-mt-24 flex h-full flex-col overflow-hidden rounded-xl border bg-[color:var(--s2)] text-left transition-all duration-200',
        'hover:-translate-y-[2px] hover:shadow-[0_12px_28px_-12px_rgba(0,0,0,0.4)]',
        status === 'empty'
          ? 'border-dashed border-[color:var(--line2)] hover:border-[color:var(--blue)]'
          : 'border-[color:var(--line2)] hover:border-[color:var(--line)]',
      )}>
      <div className="flex flex-1 flex-col p-5">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className={cn('flex size-10 shrink-0 items-center justify-center rounded-lg', step.accentColor)}>
            <Icon className="size-5 text-[color:var(--t1)]" aria-hidden />
          </div>
          <span className={cn(
            'inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-1 text-sn-xs font-semibold uppercase tracking-wider',
            status === 'complete' && 'bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[color:var(--blue)]',
            status === 'partial'  && 'bg-amber-500/10 text-amber-400',
            status === 'empty'    && 'bg-[color:var(--s3)] text-[color:color-mix(in_oklab,var(--t1)_58%,var(--t2))]',
          )}>
            {status === 'complete'
              ? <><CheckCircle2 className="size-3" aria-hidden /> Complete</>
              : status === 'partial'
                ? <><MinusCircle className="size-3" aria-hidden /> Partial</>
                : <><Circle className="size-3" aria-hidden /> Empty</>}
          </span>
        </div>
        <div className="mb-4">
          <h3 className="text-sn-base font-semibold tracking-tight text-[color:var(--t1)] transition-colors group-hover:text-[color:var(--blue)]">
            {step.title}
          </h3>
          <p className={cn('mt-1.5 text-sn-sm leading-snug line-clamp-2', DNA_CARD_MUTED)}>
            {step.subtitle}
          </p>
        </div>
        <div className="mb-5 flex-1">
          {status !== 'empty' && (stats.length > 0 || badges.length > 0) ? (
            <div className="flex flex-col gap-3">
              {stats.length > 0 && (
                <ul className="flex flex-col gap-1.5">
                  {stats.slice(0, 2).map((stat, i) => (
                    <li key={i} className={cn('flex items-start gap-2 text-sn-xs leading-snug', DNA_CARD_MUTED)}>
                      <CheckCircle2 className={cn('mt-[2px] size-3.5 shrink-0', DNA_CARD_MUTED)} aria-hidden />
                      <span className="line-clamp-1">{stat}</span>
                    </li>
                  ))}
                </ul>
              )}
              {badges.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {badges.map((badge, i) => (
                    <span key={i} className={cn('inline-flex items-center rounded-md border border-[color:var(--line2)] bg-[color:var(--s1)] px-2 py-0.5 text-sn-xs font-medium leading-tight shadow-sm', DNA_CARD_MUTED)}>
                      {badge}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="flex h-full items-start">
              <p className={cn('text-sn-xs leading-snug italic', DNA_CARD_MUTED)}>
                {status === 'empty' ? 'No data added yet.' : 'Details saved.'}
              </p>
            </div>
          )}
        </div>
        <div className="mt-auto border-t border-[color:var(--line2)] pt-4">
          {totalFields > 0 ? (
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className={cn('text-sn-xs font-medium uppercase tracking-wider', DNA_CARD_MUTED)}>Step {stepIndex}</p>
                <p className={cn('text-sn-xs font-semibold tabular-nums', DNA_CARD_MUTED)}>{displayProgressPct}%</p>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[color:var(--s3)]">
                <div
                  className={cn(
                    'h-full rounded-full transition-all duration-500 ease-out',
                    status === 'complete' ? 'bg-[color:var(--blue)]' : status === 'partial' ? 'bg-amber-400' : 'bg-transparent',
                  )}
                  style={{ width: `${displayProgressPct}%` }}
                />
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <p className={cn('text-sn-xs font-medium uppercase tracking-wider', DNA_CARD_MUTED)}>Step {stepIndex}</p>
              <p className={cn('text-sn-xs font-semibold', DNA_CARD_MUTED)}>
                {status === 'complete' ? 'Setup complete' : 'Action required'}
              </p>
            </div>
          )}
        </div>
      </div>
    </button>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Main export — unchanged
// ─────────────────────────────────────────────────────────────────────────────

function wrapDrawerSourceActionsForModal(
  actions: DnaOnboardingDrawerSourceActions | undefined,
  closeDrawer: () => void,
): DnaOnboardingDrawerSourceActions | undefined {
  if (!actions) return undefined
  const wrap = (fn?: () => void) =>
    fn ? () => { closeDrawer(); queueMicrotask(fn) } : undefined
  return {
    onAddDocument: wrap(actions.onAddDocument),
    onAddWebsite: wrap(actions.onAddWebsite),
    onConnectCrm: wrap(actions.onConnectCrm),
  }
}

export function DnaOnboardingSteps({
  profile, dna, dnaLastUpdatedAt, dnaSourceFiles, drawerSourceActions,
  onNotify, onDnaUpdated, onAddSource, onRegisterGuidedOpen, fieldHealth, onFieldFlagged,
}: {
  profile: Record<string, unknown> | null | undefined
  /** Admin-only freshness per Company Information field; null hides the tags. */
  fieldHealth?: OrgCompanyHealth | null
  onFieldFlagged?: () => void
  dna?: CompanyDnaWire | null
  dnaLastUpdatedAt?: string | null
  dnaSourceFiles?: Record<string, unknown>[]
  drawerSourceActions?: DnaOnboardingDrawerSourceActions
  onNotify?: (text: string, kind?: 'success' | 'info' | 'error') => void
  onDnaUpdated?: () => void
  onAddSource?: () => void
  onRegisterGuidedOpen?: (open: ((dimension?: ProfileStrengthDimension) => void) | null) => void
}) {
  const [draft, setDraft] = useState<Record<string, unknown>>(() => resolveTeamDraftFromProfile(profile))
  const [openStep, setOpenStep] = useState<StepDef | null>(null)
  const [guidedOpen, setGuidedOpen] = useState(false)
  const [guidedFocus, setGuidedFocus] = useState<ProfileStrengthDimension | null>(null)
  const searchParams = useSearchParams()
  const router = useRouter()
  const pathname = usePathname() ?? '/companydna'
  const handledFocusParam = useRef<string | null>(null)

  const strengthGaps = useMemo(
    () => (dna ? buildProfileStrengthGaps(dna) : null),
    [dna],
  )
  const enhancementReminders = useMemo(
    () => (dna ? buildDnaEnhancementRemindersFromWire(dna) : []),
    [dna],
  )

  const openGuided = useCallback((dimension?: ProfileStrengthDimension) => {
    startTransition(() => {
      setGuidedFocus(dimension ?? null)
      setGuidedOpen(true)
    })
  }, [])

  const closeGuided = useCallback(() => {
    setGuidedOpen(false)
    setGuidedFocus(null)
  }, [])

  useEffect(() => {
    if (!onRegisterGuidedOpen) return
    onRegisterGuidedOpen(openGuided)
    return () => onRegisterGuidedOpen(null)
  }, [onRegisterGuidedOpen, openGuided])

  useEffect(() => {
    if (!dna) return
    const focus = searchParams.get(DNA_FOCUS_QUERY_KEY)
    if (!focus || !isProfileStrengthDimension(focus)) {
      handledFocusParam.current = null
      return
    }
    if (handledFocusParam.current === focus) return

    handledFocusParam.current = focus
    const hash = typeof window !== 'undefined' ? window.location.hash : ''
    const t = window.setTimeout(() => {
      const el = document.getElementById('company-dna-fill-gaps')
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      openGuided(focus)
      const qs = new URLSearchParams(searchParams.toString())
      qs.delete(DNA_FOCUS_QUERY_KEY)
      const nextQs = qs.toString()
      router.replace(`${pathname}${nextQs ? `?${nextQs}` : ''}${hash}`, { scroll: false })
    }, 160)
    return () => window.clearTimeout(t)
  }, [dna, openGuided, pathname, router, searchParams])

  useEffect(() => {
    if (openStep) return
    const next = resolveTeamDraftFromProfile(profile)
    if (next && Object.keys(next).length > 0) setDraft(next)
  }, [profile, openStep])

  const completedCount = STEPS.filter(
    (s) =>
      getEffectiveStepStatus(s.id, draft, dna, {
        blockKey: s.blockKey,
        fieldCount: s.fields.length,
        getValues: s.getValues,
        getSummary: s.getSummary,
      }) === 'complete',
  ).length

  return (
    <>
      <section id="company-dna-profile-checklist">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Onboarding profile</h2>
            <p className={cn('mt-0.5 text-sn-sm leading-snug', DNA_CARD_MUTED)}>
              {completedCount} of {STEPS.length} steps saved
              {strengthGaps ? (
                <>
                  {' · '}
                  <span className="font-semibold text-[color:var(--t1)]">{strengthGaps.overall}%</span> profile strength
                  {strengthGaps.remaining > 0 ? (
                    <span className={DNA_CARD_MUTED}> ({strengthGaps.remaining}% to reach 100%)</span>
                  ) : null}
                </>
              ) : null}
              {' · tap a card to review'}
            </p>
          </div>
        </div>

        {enhancementReminders.length > 0 && onAddSource ? (
          <div id="company-dna-fill-gaps">
            <CompanyDnaAdminGapsStrip
              gaps={enhancementReminders}
              onAddUrl={onAddSource}
              onAddFile={onAddSource}
            />
          </div>
        ) : null}

        {strengthGaps && strengthGaps.remaining > 0 ? (
          <ProfileStrengthGapPanel
            className="mb-4"
            gaps={strengthGaps}
            onGapClick={(dimension) => openGuided(dimension)}
            onStartGuided={() => openGuided()}
            onAddSource={onAddSource}
          />
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {STEPS.map((step, idx) => (
            <StepCard
              key={step.id}
              step={step}
              stepIndex={idx + 1}
              draft={draft}
              dna={dna}
              onClick={() => setOpenStep(step)}
            />
          ))}
          {dna && strengthGaps ? (
            <ProfileStrengthFillCard
              remaining={strengthGaps.remaining}
              onClick={() => openGuided()}
            />
          ) : null}
        </div>
      </section>

      {dna && guidedOpen ? (
        <ProfileStrengthGuidedModal
          open={guidedOpen}
          dna={dna}
          focusDimension={guidedFocus}
          onClose={() => {
            closeGuided()
            onDnaUpdated?.()
          }}
          onUpdated={(_next, summary) => {
            onNotify?.(
              summary
                ? `${summary} Profile cards update from this DNA content.`
                : 'Saved to your profile. Cards update from DNA.',
              'success',
            )
            // Cache already updated in the modal; defer full refetch until close so the
            // follow-up question is not interrupted by a mid-session query bounce.
          }}
        />
      ) : null}

      {openStep && (
        <EditDrawer
          step={openStep}
          stepIndex={STEPS.findIndex((s) => s.id === openStep.id) + 1}
          draft={draft}
          dna={dna}
          lastUpdatedAt={dnaLastUpdatedAt}
          dnaSourceFiles={dnaSourceFiles}
          drawerSourceActions={wrapDrawerSourceActionsForModal(drawerSourceActions, () => setOpenStep(null))}
          fieldHealth={fieldHealth}
          onFieldFlagged={onFieldFlagged}
          onClose={() => setOpenStep(null)}
          onSaved={(updatedDraft) => setDraft(updatedDraft)}
        />
      )}
    </>
  )
}