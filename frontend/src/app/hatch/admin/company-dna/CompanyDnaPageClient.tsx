'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, Bot, Check, FileUp, Loader2, Plug2 } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useCRMStore } from '@/store/crmStore';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';
import { useIndustryContextStore } from '@/store/industryContextStore';
import { CompanyDocInput } from '@/features/hatch-admin/components/CompanyDocInput';
import { DynamicListInput } from '@/features/hatch-admin/components/DynamicListInput';
import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';
import { cn } from '@/lib/utils';
import type { CompanyDnaInput, HatchConfigInput } from '@/features/hatch-admin/api';
import { getCrmEnrichmentStatus, getDnaEnrichmentStatus, uploadCompanyDocument, type CrmEnrichmentStatusApi } from '@/features/hatch-admin/api';
import {
  buildCustomMethodology,
  CUSTOM_METHODOLOGY_MIN_LENGTH,
  getCustomMethodologyDetail,
  getMethodologySelectValue,
  isSalesMethodologyComplete,
  METHODOLOGY_OPTION_LABELS,
  METHODOLOGY_SELECT_VALUES,
} from '@/features/hatch-admin/lib/salesMethodology';
import { Button } from '@/components/ui/button';
import { HATCH_COMMAND_DEEP_TILE_CLASS } from '@/components/hatch/hatchUiTokens';
import { playCompanyDnaMessagePop, tryResumeUserAudio } from '@/lib/sounds/companyDnaMessagePop';

const COMPANY_SIZES = ['1-10', '11-50', '51-200', '201-500', '501-1000', '1000+'];
const PROSPECT_SIZES = ['1-10', '11-50', '51-200', '201-1000', '1001-5000', '5000+'];
const INDUSTRIES = [
  'SaaS', 'Healthcare', 'Financial Services', 'Manufacturing', 'Retail',
  'Automotive', 'Real Estate', 'Professional Services', 'Education',
  'Government', 'Energy', 'Logistics', 'Other',
] as const;

const dna = {
  // Page root — wide enough for main conversation + optional add-ons column
  pageRoot: 'w-full max-w-6xl mx-auto px-4 py-6 text-foreground sm:px-5 sm:py-8 lg:px-8 lg:py-9',
  inner: 'w-full',
  pageGrid:
    'mt-6 flex min-w-0 w-full flex-col gap-6 lg:mt-8 lg:grid lg:max-w-none lg:grid-cols-[minmax(0,1fr)_17.5rem] xl:grid-cols-[minmax(0,1fr)_20.5rem] lg:items-start lg:gap-8 xl:gap-10',
  mainDnaColumn: 'min-w-0 order-1',
  /** Framed “chat canvas” for the review thread (conversation-first) */
  dnaConvoShell:
    'min-w-0 rounded-2xl border border-slate-700/50 bg-slate-950/40 p-1.5 shadow-[0_0_0_1px_rgba(45,212,191,0.06),0_1px_0_0_rgba(255,255,255,0.04),inset_0_1px_0_0_rgba(255,255,255,0.03)] sm:p-2 lg:p-2.5',
  addOnsAside:
    'min-w-0 w-full self-start order-2 lg:sticky lg:top-4 lg:max-h-[min(100dvh,56rem)] lg:max-w-none lg:overflow-y-auto lg:overscroll-y-contain lg:pr-1 [scrollbar-gutter:stable]',
  loadSpinner: 'text-primary',
  // Header
  pageHeader: 'w-full text-center lg:max-w-2xl lg:text-left',
  eyebrow: 'text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground/90',
  title: 'mt-2 text-2xl font-semibold leading-tight tracking-tight text-foreground sm:text-[1.85rem] sm:leading-tight',
  subtitle: 'mt-2.5 text-sm leading-relaxed text-muted-foreground/95 [text-wrap:balance]',
  addOnsHint:
    'mt-3 inline-flex w-full max-w-md flex-col items-center gap-1.5 sm:max-w-xl lg:items-start',
  stepLabel: 'mt-8 text-center text-xs text-muted-foreground',
  // Source pills row
  sourcesRow: 'mt-4 flex flex-wrap items-center justify-center gap-2',
  sourcePill: 'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium',
  sourcePillOk: 'border-border/60 bg-card text-foreground',
  sourcePillFail: 'border-border/40 bg-muted/30 text-muted-foreground',
  // Progress
  progressRow: 'mt-4 flex items-center justify-center gap-3',
  completenessBar: 'h-[3px] w-40 overflow-hidden rounded-full bg-muted',
  completenessFill: 'h-full rounded-full transition-all duration-300 [background-color:hsl(var(--primary))]',
  progressText: 'text-xs text-muted-foreground tabular-nums',
  savingHint: 'min-h-[1em] text-center text-xs text-muted-foreground',
  // Alert
  alert: 'mb-4 flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive',
  enrichError: 'mb-3 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-2.5 py-2 text-xs text-destructive',
  // Card
  card: cn(HATCH_COMMAND_DEEP_TILE_CLASS, 'group mt-6 min-h-[22rem] p-6 sm:p-8'),
  cardEyebrow: 'text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground/50',
  cardHeader: 'mt-1.5 flex items-start justify-between gap-4',
  cardTitle: 'text-[20px] font-semibold leading-snug tracking-tight text-foreground',
  cardSub: 'mt-1 text-sm leading-relaxed text-muted-foreground',
  cardEdit: 'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border-0 bg-transparent px-0 text-sm font-medium text-muted-foreground opacity-0 transition-opacity duration-150 [pointer-events:none] group-hover:opacity-100 group-hover:[pointer-events:auto] hover:text-primary hover:underline',
  cardHeaderRule: 'my-5 border-0 border-t border-border',
  fieldGrid2: 'grid grid-cols-1 gap-0 divide-y divide-border py-0 md:grid-cols-2 md:gap-x-10 md:divide-y-0',
  fieldCol: 'min-w-0 space-y-1.5 border-t border-border py-4 first:border-t-0 first:pt-0 md:py-4 md:[&:nth-child(1)]:border-t-0 md:[&:nth-child(2)]:border-t-0',
  fieldFull: 'min-w-0 space-y-1.5 border-t border-border py-4 first:border-t-0 first:pt-0',
  field: 'min-w-0 space-y-1.5 border-t border-border py-4 first:border-t-0 first:pt-0 last:pb-0',
  fieldLabelRow: 'flex flex-wrap items-baseline gap-x-2 gap-y-0.5',
  label: 'text-[11px] font-semibold uppercase leading-none tracking-[0.06em] text-slate-500',
  subSectionLabel: 'mt-6 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 first:mt-0',
  input: 'mt-1 flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
  textarea: 'mt-1 min-h-[88px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
  select: 'mt-1 flex h-9 w-full cursor-pointer rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
  dnaListWrap: 'mt-1 [&_input]:bg-background [&_input]:text-foreground [&_input]:border-border [&_button]:border-border',
  chipRow: 'mt-1.5 flex flex-wrap gap-1.5',
  chip: 'inline-flex items-center rounded-lg border border-slate-600/40 bg-slate-800/50 px-2.5 py-1 text-xs leading-snug text-slate-200',
  tinyChip: 'inline-flex items-center rounded-md border border-slate-600/30 bg-slate-800/40 px-1.5 py-0.5 text-[12px] leading-snug text-slate-200/90',
  valueText: 'mt-1 text-[15px] font-normal leading-[1.6] text-slate-200',
  valueMuted: 'mt-1 text-[15px] text-slate-500',
  emptyRow: 'mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5',
  addLink: 'text-xs font-bold text-[#2dd4bf] hover:underline decoration-[#2dd4bf]/50 underline-offset-2',
  cardBodyAnimate: 'animate-in fade-in slide-in-from-right-2 duration-200',
  draftActions: 'mt-4 flex flex-wrap justify-end gap-2 [&_button]:rounded-full [&_button]:text-xs',
  // Nav row
  navRow: 'mt-8 flex flex-wrap items-center justify-between gap-3',
  stepDotsRow: 'flex items-center gap-2',
  stepDot: 'h-[3px] w-8 rounded-full bg-border transition-all',
  stepDotActive: 'h-[3px] w-12 rounded-full bg-primary transition-all',
  stepDotDone: 'h-[3px] w-8 rounded-full bg-foreground/30 transition-all',
  navStepCaption: 'ml-2 text-[10px] font-medium uppercase tracking-wide text-muted-foreground',
  navButtons: 'flex flex-wrap gap-2',
  // Confirm + generate — full-width in the last review step (no floating CTA until then)
  confirmRowFinal: 'mt-4 w-full min-w-0 pl-0 sm:pl-12',
  saveHintStrip:
    'flex w-full min-w-0 items-center justify-center border-t border-slate-700/50 bg-slate-950/30 px-3 py-2.5 sm:px-4',
  /** Conversation strip — inner padding for the “review canvas” */
  convoFloat: cn(
    'convo-dna-float mt-0 w-full min-w-0 px-1.5 pb-2.5 pt-0 sm:px-2 sm:pb-3 lg:px-3.5 lg:pb-4',
    // Edit-mode fields sit inside dark bubbles; keep this scoped styling on the float container
    '[&_input]:!border-slate-600/45 [&_input]:!bg-slate-950/50 [&_input]:!text-slate-200 [&_input]:!placeholder:text-slate-500',
    '[&_input]:focus-visible:!ring-2 [&_input]:focus-visible:!ring-[#2dd4bf]/25',
    '[&_textarea]:!border-slate-600/45 [&_textarea]:!bg-slate-950/50 [&_textarea]:!text-slate-200',
    '[&_textarea]:focus-visible:!ring-2 [&_textarea]:focus-visible:!ring-[#2dd4bf]/25',
    '[&_select]:!border-slate-600/45 [&_select]:!bg-slate-950/50 [&_select]:!text-slate-200',
  ),
  // Chat thread
  sectionRule: 'mt-0 flex w-full items-center gap-3',
  sectionRuleLine: 'h-px min-w-0 flex-1 bg-gradient-to-r from-transparent via-border/55 to-transparent dark:via-border/30',
  sectionRuleLabel:
    'shrink-0 max-w-[min(100%,24rem)] text-center text-[9px] font-bold uppercase leading-snug tracking-[0.22em] text-[#2dd4bf]/[0.85]',
  thread: 'mt-7 flex w-full min-w-0 flex-col gap-9 sm:mt-8 sm:gap-10',
  avatarCol: 'flex w-10 shrink-0 flex-col items-center pt-0.5',
  avatarColSpacer: 'w-10 shrink-0',
  avatar:
    'flex h-9 w-9 items-center justify-center rounded-full border border-[#2dd4bf]/35 bg-[#2dd4bf]/[0.1] text-[#2dd4bf] shadow-[0_0_20px_-4px_rgba(45,212,191,0.35)] ring-1 ring-inset ring-[#2dd4bf]/20',
  avatarLabel: 'mt-1.5 text-center text-[8px] font-bold uppercase leading-tight tracking-widest text-[#2dd4bf]/[0.75]',
  groupRow: 'flex min-w-0 gap-2.5',
  groupRowSpacer: 'mt-4 sm:mt-6',
  /** AI bubble: floating on canvas (self-contained dark slab + shadow) */
  aiBubble: cn(
    'min-w-0 max-w-[min(100%,40rem)] rounded-2xl rounded-bl-[6px] border border-slate-700/60 bg-gradient-to-b from-[#131d2b] to-[#0d1520] px-4 py-3.5 text-sm leading-[1.58] text-slate-100/95',
    'shadow-xl shadow-black/25 ring-1 ring-inset ring-white/[0.06] dark:shadow-2xl dark:shadow-black/50',
    'animate-in fade-in-0 slide-in-from-bottom-2 zoom-in-95 [animation-duration:0.4s] [animation-timing-function:cubic-bezier(0.22,0.8,0.2,1)]',
  ),
  aiBubbles: 'min-w-0 flex-1 space-y-4',
  userBubble: cn(
    'ml-auto max-w-[min(100%,18rem)] rounded-2xl rounded-br-[6px] border border-[#2dd4bf]/30 bg-[#2dd4bf]/[0.1] px-3.5 py-2.5 text-sm font-semibold text-slate-100',
    'shadow-lg shadow-black/30 dark:shadow-black/50',
    'animate-in fade-in-0 slide-in-from-bottom-1 zoom-in-95 [animation-duration:0.32s] [animation-timing-function:cubic-bezier(0.22,0.8,0.2,1)]',
  ),
  dataCard: cn(
    'mt-4 rounded-2xl border border-slate-600/45 bg-[#0a0f16]/50 p-3.5 backdrop-blur-sm sm:p-4',
    'shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]',
  ),
  chatActions: 'mt-3.5 flex min-w-0 flex-wrap items-stretch gap-2.5',
  chatBtnPrimary:
    'h-9 min-h-9 rounded-full !border-0 !bg-[#2dd4bf] px-5 !text-xs !font-bold !text-[#0a1520] shadow-md shadow-[#2dd4bf]/20 transition-all duration-150 hover:!bg-[#5eead4] active:translate-y-px',
  chatBtnSecondary:
    'h-9 min-h-9 rounded-full border border-slate-600/50 bg-slate-900/50 px-5 text-xs font-medium text-slate-100 shadow-sm transition-colors hover:bg-slate-800/60',
  confirmCta:
    'h-12 w-full min-w-0 !rounded-2xl !px-6 !text-sm !font-bold !text-[#0a1520] !bg-[#2dd4bf] shadow-md shadow-[#2dd4bf]/25 transition-all duration-150 hover:!bg-[#5eead4] disabled:opacity-50',
  generateCta:
    'h-11 w-full max-w-sm !rounded-2xl !text-sm !font-bold !text-[#0a1520] !bg-[#2dd4bf] shadow-md shadow-[#2dd4bf]/25 transition-all duration-150 hover:!bg-[#5eead4]',
  userReplyRow: 'mt-2 flex w-full min-w-0 items-start justify-end gap-3',
  reEditLink:
    'text-right text-xs font-medium text-[#2dd4bf] underline decoration-[#2dd4bf]/40 underline-offset-2 hover:decoration-[#2dd4bf]/90',
  fieldGridSnap: 'grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-x-6 sm:gap-y-0',
} as const;

const ENRICHMENT_AGENT_PILLS: { key: string; label: string }[] = [
  { key: 'web_agent', label: 'Web' },
  { key: 'review_agent', label: 'Reviews' },
  { key: 'search_agent', label: 'Search' },
  { key: 'social_agent', label: 'Social' },
  { key: 'competitor_agent', label: 'Competitor' },
];

type Confidence = 'high' | 'medium' | 'low';

function readFieldConfidence(ai: Record<string, unknown> | null | undefined, key: string): Confidence | null {
  if (!ai || typeof ai !== 'object') return null;
  const fc = (ai as { field_confidence?: Record<string, string> }).field_confidence;
  if (!fc || typeof fc !== 'object') return null;
  const v = fc[key];
  if (v === 'high' || v === 'medium' || v === 'low') return v;
  return null;
}

function readAgentSources(ai: Record<string, unknown> | null | undefined): Record<string, boolean> | null {
  if (!ai || typeof ai !== 'object') return null;
  const s = (ai as { sources?: unknown }).sources;
  if (!s || typeof s !== 'object' || s === null) return null;
  return s as Record<string, boolean>;
}

function readStringList(ai: Record<string, unknown> | null | undefined, k: string): string[] {
  if (!ai) return [];
  const v = ai[k];
  if (!Array.isArray(v)) return [];
  return v.map((x) => (typeof x === 'string' ? x : String(x ?? ''))).filter(Boolean);
}

type RecentNewsItem = { title: string; url?: string; summary?: string };

function readRecentNewsFromAi(ai: Record<string, unknown> | null | undefined): RecentNewsItem[] {
  if (!ai) return [];
  const v = ai.recent_news;
  if (!Array.isArray(v) || v.length === 0) return [];
  const out: RecentNewsItem[] = [];
  for (const item of v) {
    if (typeof item === 'string') { if (item.trim()) out.push({ title: item.trim() }); continue; }
    if (item && typeof item === 'object') {
      const o = item as Record<string, unknown>;
      const title = String(o.title ?? o.headline ?? '').trim();
      if (!title) continue;
      out.push({ title, url: typeof o.url === 'string' ? o.url : undefined, summary: typeof o.summary === 'string' ? o.summary : undefined });
    }
  }
  return out;
}

function readCommunitySentiment(ai: Record<string, unknown> | null | undefined): string {
  if (!ai || typeof ai !== 'object') return '';
  const v = ai.community_sentiment;
  return typeof v === 'string' ? v.trim() : '';
}

function competitiveFromInsights(companyDna: { ai_insights: Record<string, unknown> | null } | null): string {
  if (!companyDna?.ai_insights || typeof companyDna.ai_insights !== 'object') return '';
  const ins = companyDna.ai_insights as { competitive_landscape_notes?: string };
  return typeof ins.competitive_landscape_notes === 'string' ? ins.competitive_landscape_notes : '';
}

function formatMethodologyForView(form: CompanyDnaInput, customMethodologyNotes: string): string {
  const s = (form.sales_methodology || '').trim();
  if (s.startsWith('{')) {
    try { const p = JSON.parse(s) as { type?: string; description?: string }; if (p.type === 'custom' && p.description) return p.description; } catch { return s; }
  }
  if (getMethodologySelectValue(s) === 'Custom') return (customMethodologyNotes || getCustomMethodologyDetail(s) || s).trim();
  return s;
}

function buildSalesMethodologyForApi(form: CompanyDnaInput, customMethodologyNotes: string, customMethodMix: string[]): string {
  const methodSel = getMethodologySelectValue(form.sales_methodology);
  if (methodSel === 'Custom' && (customMethodologyNotes.trim() || customMethodMix.length > 0)) {
    return JSON.stringify({ type: 'custom', description: customMethodologyNotes.trim(), mixed_methods: customMethodMix });
  }
  if (methodSel === 'Custom') { const detail = getCustomMethodologyDetail(form.sales_methodology); return detail ? buildCustomMethodology(detail) : 'Custom'; }
  return (form.sales_methodology || '').trim();
}

function parseStoredMethodology(raw: string | null | undefined) {
  let sm = (raw || '').trim(); let customNotes = ''; let customMix: string[] = [];
  if (sm.startsWith('{')) {
    try { const parsed = JSON.parse(sm) as { type?: string; description?: string; mixed_methods?: string[] }; if (parsed?.type === 'custom') { customNotes = parsed.description || ''; customMix = Array.isArray(parsed.mixed_methods) ? parsed.mixed_methods : []; sm = 'Custom'; } } catch { /* keep */ }
  }
  return { sm, customNotes, customMix };
}

function methodologyFulfilled(form: CompanyDnaInput, customNotes: string, customMix: string[]): boolean {
  return isSalesMethodologyComplete(buildSalesMethodologyForApi(form, customNotes, customMix));
}

function ConfidenceBadge({ level, fieldKey, ai }: { level: Confidence | null; fieldKey: string; ai: Record<string, unknown> | null | undefined }) {
  const resolved = level ?? readFieldConfidence(ai, fieldKey);
  if (!resolved) return <span className="text-[10px] leading-none text-muted-foreground/50" title="Unrated">—</span>;
  if (resolved === 'high') return <span className="inline-flex items-center gap-1.5 text-xs font-medium capitalize text-foreground"><span className="h-1.5 w-1.5 shrink-0 rounded-full [background-color:hsl(var(--success))]" aria-hidden />High</span>;
  if (resolved === 'medium') return <span className="inline-flex items-center gap-1.5 text-xs font-medium capitalize text-foreground"><span className="h-1.5 w-1.5 shrink-0 rounded-full [background-color:hsl(var(--warning))]" aria-hidden />Medium</span>;
  return <span className="inline-flex items-center gap-1.5 text-xs font-medium capitalize text-foreground"><span className="h-1.5 w-1.5 shrink-0 rounded-full [background-color:hsl(var(--destructive))]" aria-hidden /><span>Low</span><span className="text-[10px] font-normal text-muted-foreground">Review</span></span>;
}

function FieldSourceNote({ fieldKey, level, ai }: { fieldKey: string; level: Confidence | null; ai: Record<string, unknown> | null | undefined }) {
  const resolved = level ?? readFieldConfidence(ai, fieldKey);
  const src = readAgentSources(ai);
  if (fieldKey === 'common_objections' && resolved === 'high' && src?.review_agent) return <span className="ml-0.5 text-[10px] text-muted-foreground/75">(from G2 reviews)</span>;
  if (['company_name','industry','company_size','company_website','company_description','core_value_proposition','product_description','company_one_pager'].includes(fieldKey) && src?.web_agent) return <span className="ml-0.5 text-[10px] text-muted-foreground/70">(via website)</span>;
  if (['icp_description','prospect_roles','prospect_company_size_range','competitive_landscape_notes'].includes(fieldKey) && src?.search_agent) return <span className="ml-0.5 text-[10px] text-muted-foreground/70">(via search)</span>;
  return null;
}

function EnrichmentSourceRow({ ai }: { ai: Record<string, unknown> | null | undefined }) {
  const src = readAgentSources(ai);
  if (!src) return null;
  return (
    <div className={dna.sourcesRow}>
      {ENRICHMENT_AGENT_PILLS.map(({ key, label }) => {
        const ok = Boolean(src[key]);
        return (
          <span key={key} className={cn(dna.sourcePill, ok ? dna.sourcePillOk : dna.sourcePillFail)} title={ok ? 'Succeeded' : 'Did not run or failed'}>
            {ok ? <span className="h-1.5 w-1.5 rounded-full [background-color:hsl(var(--success))]" aria-hidden /> : <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/30" aria-hidden />}
            {label}
          </span>
        );
      })}
    </div>
  );
}

function DisplayValue({ children, onAdd }: { children: string; onAdd?: () => void }) {
  if (!children.trim()) {
    return (
      <div className={dna.emptyRow}>
        <span className="text-[15px] text-slate-500">Not set</span>
        {onAdd ? <button type="button" onClick={onAdd} className={dna.addLink}>+ Add</button> : null}
      </div>
    );
  }
  return <p className={dna.valueText}>{children}</p>;
}

const DNA_OPTIONAL_CRM_BULLETS = [
  'Deals, stages, and account context in training',
  'Works with HubSpot or Salesforce',
  'You control what syncs; skip anytime',
] as const;

const PROVIDER_ADDON_LABEL: Record<'hubspot' | 'salesforce', string> = {
  hubspot: 'HubSpot',
  salesforce: 'Salesforce',
};

type CrmOptionalCardMode = { kind: 'no_crm' } | { kind: 'connected_no_analysis'; provider: 'hubspot' | 'salesforce'; analysisPending: boolean } | { kind: 'analysis_done'; stats: { objections: number; deals: number } };

function getHubSpotSalesforceConnection(connections: { provider: string; status: string }[]) {
  const c = connections.find(
    (x) => (x.provider === 'hubspot' || x.provider === 'salesforce') && x.status === 'connected',
  );
  if (!c) return null;
  if (c.provider === 'hubspot' || c.provider === 'salesforce') return c.provider;
  return null;
}

function hasCrmEnrichmentInInsights(ai: Record<string, unknown> | null | undefined): boolean {
  if (!ai) return false;
  const c = (ai as { crm_enrichment?: unknown }).crm_enrichment;
  if (!c || typeof c !== 'object' || c === null) return false;
  const o = c as Record<string, unknown>;
  if (Array.isArray(o.crm_objections) && o.crm_objections.length > 0) return true;
  if (typeof o.deals_analyzed === 'number' && o.deals_analyzed > 0) return true;
  if (typeof o.analyzed_at === 'string' && o.analyzed_at) return true;
  return false;
}

function readCrmEnrichmentStats(ai: Record<string, unknown> | null | undefined): { objections: number; deals: number } {
  if (!ai) return { objections: 0, deals: 0 };
  const c = (ai as { crm_enrichment?: Record<string, unknown> | undefined }).crm_enrichment;
  if (!c) return { objections: 0, deals: 0 };
  const objections = Array.isArray(c.crm_objections) ? c.crm_objections.length : 0;
  const deals = typeof c.deals_analyzed === 'number' ? c.deals_analyzed : 0;
  return { objections, deals };
}

function readCrmWinRate(ai: Record<string, unknown> | null | undefined): number {
  if (!ai) return 0;
  const c = (ai as { crm_enrichment?: { win_rate?: unknown } | undefined }).crm_enrichment;
  if (!c) return 0;
  const w = c.win_rate;
  if (typeof w !== 'number' || !Number.isFinite(w)) return 0;
  return w;
}

function formatCrmWinRate(n: number): string {
  if (n === 0) return '0%';
  if (n > 0 && n <= 1) {
    return `${Math.round(n * 1000) / 10}%`;
  }
  const s = n % 1 === 0 ? String(Math.round(n)) : String(Math.round(n * 10) / 10);
  return `${s}%`;
}

function readCrmObjectionChips(ai: Record<string, unknown> | null | undefined, cap: number): string[] {
  if (!ai) return [];
  const c = (ai as { crm_enrichment?: { crm_objections?: unknown } | undefined }).crm_enrichment;
  if (!c) return [];
  const arr = c.crm_objections;
  if (!Array.isArray(arr)) return [];
  return arr
    .slice(0, cap)
    .map((o) => {
      if (typeof o === 'string') return o.trim();
      if (o && typeof o === 'object' && o !== null) {
        const t = o as { text?: unknown; objection?: unknown };
        if (typeof t.text === 'string') return t.text.trim();
        if (typeof t.objection === 'string') return t.objection.trim();
      }
      return '';
    })
    .filter((s) => s.length > 0);
}

function readDocAgentDisplayTags(ai: Record<string, unknown> | null | undefined, cap: number): string[] {
  if (!ai) return [];
  const d = (ai as { doc_agent?: unknown }).doc_agent;
  if (d == null) return [];
  if (typeof d === 'string') {
    const t = d.trim();
    return t ? [t] : [];
  }
  if (Array.isArray(d)) {
    return d
      .map((x) => (typeof x === 'string' ? x.trim() : ''))
      .filter(Boolean)
      .slice(0, cap);
  }
  if (typeof d === 'object' && d !== null) {
    const o = d as Record<string, unknown>;
    const out: string[] = [];
    for (const key of ['objections', 'key_points', 'keyPoints'] as const) {
      const v = o[key];
      if (Array.isArray(v)) {
        for (const item of v) {
          if (typeof item === 'string' && item.trim()) out.push(item.trim());
          else if (item && typeof item === 'object' && item !== null) {
            const t = (item as { text?: string }).text;
            if (typeof t === 'string' && t.trim()) out.push(t.trim());
          }
          if (out.length >= cap) return out;
        }
      }
    }
    for (const v of Object.values(o)) {
      if (typeof v === 'string' && v.trim() && out.length < cap) out.push(v.trim());
    }
    return out.slice(0, cap);
  }
  return [];
}

function hasDocAgentInsights(ai: Record<string, unknown> | null | undefined): boolean {
  if (!ai) return false;
  const d = (ai as { doc_agent?: unknown }).doc_agent;
  if (d == null) return false;
  if (typeof d === 'object' && d !== null && !Array.isArray(d)) {
    return Object.keys(d as Record<string, unknown>).length > 0;
  }
  if (typeof d === 'string' && d.trim().length > 0) return true;
  if (Array.isArray(d) && d.length > 0) return true;
  return Boolean(d);
}

function hasDocumentAddonComplete(
  companyOnePager: string | null | undefined,
  ai: Record<string, unknown> | null | undefined,
): boolean {
  if (typeof companyOnePager === 'string' && companyOnePager.trim().length > 0) return true;
  return hasDocAgentInsights(ai);
}

function DnaOptionalBoostCards({
  crmHref,
  onDocumentExtracted,
  disabled,
  crmCard,
  hasUploadedDocument,
  layout = 'default',
}: {
  crmHref: string;
  onDocumentExtracted: (text: string) => void;
  disabled?: boolean;
  crmCard: CrmOptionalCardMode;
  hasUploadedDocument: boolean;
  /** `sidebar`: stacked in one column, left-aligned, for a sticky add-ons column beside the main thread. */
  layout?: 'default' | 'sidebar';
}) {
  const isSidebar = layout === 'sidebar';
  const paths = useHatchSetupPaths();
  const companyDna = useHatchAdminStore((s) => s.companyDna);
  const aiInsights = companyDna?.ai_insights as Record<string, unknown> | null | undefined;

  const reuploadInputRef = useRef<HTMLInputElement | null>(null);
  const [docReuploading, setDocReuploading] = useState(false);
  const [docReuploadError, setDocReuploadError] = useState<string | null>(null);
  const [docExtractPending, setDocExtractPending] = useState(false);

  const onFirstDocumentExtracted = useCallback(
    (text: string) => {
      setDocExtractPending(true);
      onDocumentExtracted(text);
    },
    [onDocumentExtracted],
  );

  useEffect(() => {
    if (hasDocAgentInsights(aiInsights)) {
      setDocExtractPending(false);
    }
  }, [aiInsights]);

  useEffect(() => {
    if (!docExtractPending) return;
    const t = window.setTimeout(() => {
      setDocExtractPending(false);
    }, 20000);
    return () => {
      clearTimeout(t);
    };
  }, [docExtractPending]);

  const onDocFileChange = useCallback(
    async (e: ChangeEvent<HTMLInputElement>) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (!f) return;
      setDocReuploading(true);
      setDocReuploadError(null);
      const { data, error } = await uploadCompanyDocument(f);
      setDocReuploading(false);
      if (error) {
        setDocReuploadError(error);
        return;
      }
      if (data?.extracted_text) {
        setDocExtractPending(true);
        onDocumentExtracted(data.extracted_text);
      }
    },
    [onDocumentExtracted],
  );

  const dnaWithDocParam = useMemo(
    () => (paths.dna?.includes('?') ? `${paths.dna}&section=doc` : `${paths.dna}?section=doc`),
    [paths.dna],
  );

  const crmWinRate = formatCrmWinRate(readCrmWinRate(aiInsights));
  const topCrmObjections = readCrmObjectionChips(aiInsights, 3);
  const docPreviewTags = readDocAgentDisplayTags(aiInsights, 2);
  const isDocProcessing = docReuploading || docExtractPending;
  const showDocB = hasUploadedDocument && !isDocProcessing;
  const showDocA = !isDocProcessing && !hasUploadedDocument;
  const showDocC = isDocProcessing;

  const crmCtaRow = (inner: ReactNode) => (
    <div className="mt-5 w-full min-w-0 sm:mt-auto">{inner}</div>
  );

  return (
    <div
      className={cn('w-full scroll-mt-4', isSidebar ? 'mt-0' : 'mt-6')}
      id={isSidebar ? 'dna-optional-addons' : undefined}
    >
      {!isSidebar ? <div className="h-px w-full bg-border/50" aria-hidden /> : null}
      <p
        className={cn(
          'text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground',
          isSidebar ? 'mt-0 text-left' : 'mt-5 text-center',
        )}
      >
        Optional add-ons
      </p>
      <p
        className={cn(
          'text-xs leading-relaxed text-muted-foreground/90',
          isSidebar ? 'mt-1.5 text-left' : 'mt-1.5 mx-auto max-w-sm text-center',
        )}
      >
        {isSidebar
          ? 'Add deal intelligence or a file anytime — you can keep reviewing your DNA in the main column without these.'
          : 'Enrich your profile with a CRM and/or a document. Skip for now and add these later.'}
      </p>

      <div
        className={cn(
          'min-w-0',
          isSidebar
            ? 'mt-3 grid w-full grid-cols-1 gap-2.5 sm:gap-3'
            : 'mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-stretch sm:gap-4',
        )}
      >
        <div className="flex h-full min-h-0 w-full min-w-0 flex-col rounded-2xl border border-border/60 bg-gradient-to-b from-card/90 to-card/50 p-4 text-left shadow-sm sm:p-5">
          {crmCard.kind === 'no_crm' ? (
            <>
              <div className="flex items-start justify-between gap-2">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-inset ring-border/30">
                  <Plug2 className="h-5 w-5" aria-hidden />
                </span>
                <span className="inline-flex shrink-0 items-center rounded-full border border-border/50 bg-muted/30 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                  Optional
                </span>
              </div>
              <h3 className="mt-3 text-[14px] font-medium leading-snug text-foreground">Connect your CRM</h3>
              <p className="mt-1.5 min-w-0 text-[12px] leading-[1.55] text-muted-foreground [text-wrap:pretty]">
                Pull live objections, deal patterns, and win context from your pipeline.
              </p>
              <ul className="mt-3.5 min-w-0 space-y-2" aria-label="What CRM connection helps with">
                {DNA_OPTIONAL_CRM_BULLETS.map((line) => (
                  <li
                    key={line}
                    className="flex gap-2 text-[12px] leading-[1.55] text-muted-foreground [text-wrap:pretty]"
                  >
                    <Check
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary/90"
                      strokeWidth={2.5}
                      aria-hidden
                    />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
              {crmCtaRow(
                <Button asChild className="h-9 w-full rounded-xl text-[12px] font-medium" size="sm" variant="outline">
                  <Link href={crmHref}>Open CRM settings →</Link>
                </Button>,
              )}
            </>
          ) : null}

          {crmCard.kind === 'connected_no_analysis' ? (
            <>
              <div className="flex items-start justify-between gap-2">
                <span
                  className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset',
                    crmCard.analysisPending
                      ? 'bg-amber-500/10 text-amber-600 ring-amber-500/15 dark:text-amber-400'
                      : 'bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-300',
                  )}
                >
                  <Plug2 className="h-5 w-5" aria-hidden />
                </span>
                {crmCard.analysisPending ? (
                  <span
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-900 dark:text-amber-200"
                    role="status"
                  >
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
                      aria-hidden
                    />
                    Analysis in progress
                  </span>
                ) : (
                  <span
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-200"
                    role="status"
                  >
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full [background-color:hsl(var(--success))]"
                      aria-hidden
                    />
                    Connected — {PROVIDER_ADDON_LABEL[crmCard.provider]}
                  </span>
                )}
              </div>
              <h3 className="mt-3 text-[14px] font-medium leading-snug text-foreground">
                {crmCard.analysisPending ? 'Analysis in progress' : 'Run deal analysis'}
              </h3>
              <p className="mt-1.5 min-w-0 text-[12px] leading-[1.55] text-muted-foreground [text-wrap:pretty]">
                {crmCard.analysisPending
                  ? "We're analyzing your deals. You can follow progress on the next screen."
                  : 'Your CRM is connected. Analyze closed deals to extract real objections and win patterns.'}
              </p>
              {crmCtaRow(
                <Button asChild className="h-9 w-full rounded-xl text-[12px] font-medium" size="sm" variant="outline">
                  <Link href={crmHref}>
                    {crmCard.analysisPending ? 'View progress →' : 'Analyze deals →'}
                  </Link>
                </Button>,
              )}
            </>
          ) : null}

          {crmCard.kind === 'analysis_done' ? (
            <>
              <div className="flex items-start justify-between gap-2">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 ring-1 ring-inset ring-emerald-500/20 dark:text-emerald-300">
                  <Plug2 className="h-5 w-5" aria-hidden />
                </span>
                <span
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-200"
                  role="status"
                >
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full [background-color:hsl(var(--success))]"
                    aria-hidden
                  />
                  Analysis complete
                </span>
              </div>
              <h3 className="mt-3 text-[14px] font-medium leading-snug text-foreground">CRM deal analysis</h3>
              {(() => {
                const { stats } = crmCard;
                return (
                  <div
                    className="mt-3.5 w-full min-w-0"
                    role="group"
                    aria-label="Analysis summary"
                  >
                    <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                      <div className="min-w-0 rounded-lg border border-border/50 bg-card/50 px-2 py-2 text-center sm:px-2.5">
                        <p className="text-[8px] font-bold uppercase leading-tight tracking-wide text-muted-foreground">
                          Objections
                        </p>
                        <p className="mt-1 text-base font-semibold tabular-nums text-foreground sm:text-lg">
                          {stats.objections}
                        </p>
                      </div>
                      <div className="min-w-0 rounded-lg border border-border/50 bg-card/50 px-2 py-2 text-center sm:px-2.5">
                        <p className="text-[8px] font-bold uppercase leading-tight tracking-wide text-muted-foreground">
                          Deals
                        </p>
                        <p className="mt-1 text-base font-semibold tabular-nums text-foreground sm:text-lg">
                          {stats.deals}
                        </p>
                      </div>
                      <div className="min-w-0 rounded-lg border border-border/50 bg-card/50 px-2 py-2 text-center sm:px-2.5">
                        <p className="text-[8px] font-bold uppercase leading-tight tracking-wide text-muted-foreground">
                          Win rate
                        </p>
                        <p className="mt-1 text-sm font-semibold tabular-nums text-foreground sm:text-base">
                          {crmWinRate}
                        </p>
                      </div>
                    </div>
                    {topCrmObjections.length > 0 ? (
                      <div className="mt-3 min-w-0" aria-label="Top objections">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Top objections
                        </p>
                        <div className="mt-1.5 flex min-w-0 flex-wrap gap-1.5">
                          {topCrmObjections.map((obj, idx) => (
                            <span
                              key={`${obj}-${idx}`}
                              className="inline-flex max-w-full break-words rounded-md border border-border/60 bg-muted/25 px-2 py-0.5 text-[11px] text-foreground/90"
                            >
                              {obj}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : null}
                    <div className="my-3.5 w-full border-t border-border" />
                    {crmCtaRow(
                      <div className="flex w-full min-w-0 flex-col items-center gap-2">
                        <Button
                          asChild
                          className="h-9 w-full rounded-xl text-[12px] font-medium"
                          size="sm"
                          variant="outline"
                        >
                          <Link href={crmHref}>View full analysis →</Link>
                        </Button>
                        <Link
                          href={crmHref}
                          className="w-full text-center text-[11px] text-muted-foreground underline decoration-muted-foreground/30 underline-offset-2 hover:text-foreground"
                        >
                          Re-run with different range
                        </Link>
                      </div>,
                    )}
                  </div>
                );
              })()}
            </>
          ) : null}
        </div>

        {showDocB ? (
          <div className="flex h-full min-h-0 w-full min-w-0 flex-col rounded-2xl border border-border/60 bg-gradient-to-b from-card/90 to-card/50 p-3 text-left shadow-sm sm:p-4">
            <div className="flex items-start justify-between gap-2">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 ring-1 ring-inset ring-emerald-500/20 dark:text-emerald-300">
                <FileUp className="h-[18px] w-[18px]" aria-hidden />
              </span>
              <span
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-200"
                role="status"
              >
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full [background-color:hsl(var(--success))]"
                  aria-hidden
                />
                Extracted
              </span>
            </div>
            <h3 className="mt-3 text-[14px] font-medium leading-snug text-foreground">Document uploaded</h3>
            <p className="mt-1.5 min-w-0 text-[12px] leading-[1.55] text-muted-foreground [text-wrap:pretty]">
              We extracted content from your document to enrich your Company DNA.
            </p>
            {docPreviewTags.length > 0 ? (
              <div className="mt-2.5 flex min-w-0 flex-wrap gap-1.5" aria-label="Key points from document">
                {docPreviewTags.map((t, i) => (
                  <span
                    key={`${t}-${i}`}
                    className="inline-flex max-w-full break-words rounded-md border border-border/60 bg-muted/25 px-2 py-0.5 text-[11px] text-foreground/90"
                  >
                    {t}
                  </span>
                ))}
              </div>
            ) : null}
            <input
              ref={reuploadInputRef}
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="sr-only"
              tabIndex={-1}
              disabled={disabled || docReuploading}
              onChange={onDocFileChange}
              aria-hidden
            />
            {docReuploadError ? <p className="text-xs text-destructive">{docReuploadError}</p> : null}
            <div className="mt-5 w-full min-w-0 border-t border-border pt-3.5 sm:mt-auto">
              <div className="flex w-full min-w-0 flex-col items-center gap-2">
                <Button asChild className="h-9 w-full rounded-xl text-[12px] font-medium" size="sm" variant="outline">
                  <Link href={dnaWithDocParam}>View doc analysis →</Link>
                </Button>
                <Button
                  type="button"
                  className="h-auto w-full rounded-none border-0 bg-transparent p-0 text-[11px] text-muted-foreground shadow-none hover:bg-transparent hover:underline"
                  size="sm"
                  variant="ghost"
                  disabled={disabled || docReuploading}
                  onClick={() => reuploadInputRef.current?.click()}
                >
                  Upload another document
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        {showDocA ? (
          <div className="flex h-full min-h-0 w-full min-w-0 flex-col rounded-2xl border border-border/60 bg-gradient-to-b from-card/90 to-card/50 p-3 text-left shadow-sm sm:p-4">
            <div className="flex items-start justify-between gap-2">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-inset ring-border/30">
                <FileUp className="h-[18px] w-[18px]" aria-hidden />
              </span>
              <span className="inline-flex shrink-0 items-center rounded-full border border-border/50 bg-muted/30 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                Optional
              </span>
            </div>
            <h3 className="mt-3 text-[14px] font-medium leading-snug text-foreground">Upload a document</h3>
            <p className="mt-1.5 min-w-0 text-[12px] leading-[1.55] text-muted-foreground [text-wrap:pretty]">
              Playbook, battlecard, or sales deck — we extract objections and scenarios to enrich your DNA.
            </p>
            <div
              className="mt-2.5 w-full min-w-0 min-h-0 flex-1 sm:mt-3"
              aria-label="Document upload"
            >
              <CompanyDocInput
                layout="cell"
                variant="compact"
                onExtractedText={onFirstDocumentExtracted}
                disabled={disabled}
              />
            </div>
            <p className="mt-1.5 text-center text-[10px] text-muted-foreground/90 sm:mt-2">PDF or DOCX · up to 25 MB</p>
            <div className="mt-2 w-full min-w-0 sm:mt-auto sm:pt-0">
              <button
                type="button"
                onClick={() => {
                  const el = document.querySelector<HTMLElement>('[data-dna-group="0"]');
                  el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="w-full text-center text-[11px] text-muted-foreground underline decoration-muted-foreground/30 underline-offset-2 hover:text-foreground"
              >
                Skip for now — add later
              </button>
            </div>
          </div>
        ) : null}

        {showDocC ? (
          <div className="flex h-full min-h-0 w-full min-w-0 flex-col rounded-2xl border border-border/60 bg-gradient-to-b from-card/90 to-card/50 p-3 text-left shadow-sm sm:p-4">
            <div className="flex items-start justify-between gap-2">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 ring-1 ring-inset ring-amber-500/15 dark:text-amber-400">
                <FileUp className="h-[18px] w-[18px]" aria-hidden />
              </span>
              <span
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-900 dark:text-amber-200"
                role="status"
              >
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
                  aria-hidden
                />
                Processing
              </span>
            </div>
            <h3 className="mt-3 text-[14px] font-medium leading-snug text-foreground">Extracting content…</h3>
            <p className="mt-1.5 min-w-0 text-[12px] leading-[1.55] text-muted-foreground [text-wrap:pretty]">
              We&apos;re reading your document. This takes a few seconds.
            </p>
            <div className="mt-4 flex w-full min-w-0 items-center gap-2 sm:mt-5" aria-label="Extraction in progress" role="status">
              <div className="h-0.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted/80">
                <div
                  className="h-full w-full animate-pulse [animation-duration:1.5s] bg-primary/30"
                />
              </div>
            </div>
            <div className="mt-2 flex w-full min-w-0 items-center justify-center sm:mt-auto sm:pt-2">
              <Loader2
                className="h-4 w-4 shrink-0 animate-spin text-muted-foreground"
                aria-hidden
              />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default function CompanyDnaPageClient() {
  const router = useRouter();
  const paths = useHatchSetupPaths();
  const { isSetup } = paths;
  const { activeContext } = useIndustryContextStore();
  const profile = useAuthStore((s) => s.profile);
  const getToken = useAuthStore((s) => s.getToken);
  const { connections, fetchConnections } = useCRMStore();

  const { companyDna, hatchConfig, saving, error, fetchCompanyDna, saveCompanyDna, fetchHatchConfig, saveHatchConfig, clearError } = useHatchAdminStore();

  const [ready, setReady] = useState(false);
  const [approvedGroups, setApprovedGroups] = useState<Set<number>>(() => new Set());
  const [editingGroup, setEditingGroup] = useState<number | null>(null);
  const [visibleGroups, setVisibleGroups] = useState<number[]>([0]);
  const [dnaSaved, setDnaSaved] = useState(false);
  const [enrichStatus, setEnrichStatus] = useState<import('@/features/hatch-admin/api').DnaEnrichmentStatus | null>(null);
  const [crmDealAnalysisStatus, setCrmDealAnalysisStatus] = useState<CrmEnrichmentStatusApi | null>(null);

  const [form, setForm] = useState<CompanyDnaInput>({ company_name: '', industry: '', company_size: '', company_one_pager: '', company_description: '', company_website: '', prospect_roles: [], icp_description: '', prospect_company_size_range: '', sales_methodology: '' });
  const [hatch, setHatch] = useState<{ product_description: string; core_value_proposition: string; common_objections: string[]; common_buying_scenarios: string[] }>({ product_description: '', core_value_proposition: '', common_objections: [], common_buying_scenarios: [] });
  const [customMethodologyNotes, setCustomMethodologyNotes] = useState('');
  const [customMethodMix, setCustomMethodMix] = useState<string[]>([]);
  const [competitiveNotesDraft, setCompetitiveNotesDraft] = useState('');

  useEffect(() => {
    (async () => {
      try {
        await Promise.all([fetchCompanyDna(), fetchHatchConfig()]);
        const token = await getToken();
        if (token) {
          void fetchConnections(token);
        }
        const oid = useHatchAdminStore.getState().companyDna?.organization_id;
        const poid = (useAuthStore.getState().profile as { organization_id?: string } | null)?.organization_id;
        const org = oid || poid;
        if (org) { const r = await getDnaEnrichmentStatus(org); if (r.data && !r.error) setEnrichStatus(r.data); }
        const crmR = await getCrmEnrichmentStatus();
        if (crmR.data && !crmR.error) setCrmDealAnalysisStatus(crmR.data);
      } finally { setReady(true); }
    })();
  }, [fetchCompanyDna, fetchHatchConfig, getToken, fetchConnections]);

  useEffect(() => {
    if (companyDna) {
      const p = parseStoredMethodology(companyDna.sales_methodology);
      setCustomMethodologyNotes(p.customNotes); setCustomMethodMix(p.customMix);
      setForm({ company_name: companyDna.company_name || '', industry: companyDna.industry || '', company_size: companyDna.company_size || '', company_one_pager: companyDna.company_one_pager || '', company_description: companyDna.company_description || '', company_website: companyDna.company_website || '', prospect_roles: companyDna.prospect_roles || [], icp_description: companyDna.icp_description || '', prospect_company_size_range: companyDna.prospect_company_size_range || '', sales_methodology: p.sm });
    }
  }, [companyDna]);

  useEffect(() => { if (hatchConfig) setHatch({ product_description: hatchConfig.product_description || '', core_value_proposition: hatchConfig.core_value_proposition || '', common_objections: (hatchConfig.common_objections as string[]) || [], common_buying_scenarios: (hatchConfig.common_buying_scenarios as string[]) || [] }); }, [hatchConfig]);
  useEffect(() => { setForm((prev) => { if ((prev.industry || '').trim() || !activeContext?.label) return prev; return { ...prev, industry: activeContext.label }; }); }, [activeContext?.id, activeContext?.label]);

  const orgId = companyDna?.organization_id || (profile?.organization_id as string | undefined) || null;

  useEffect(() => {
    if (!orgId || enrichStatus?.status !== 'pending') return;
    let cancel = false;
    const tick = async () => { const r = await getDnaEnrichmentStatus(orgId); if (cancel) return; if (r.error || !r.data) return; setEnrichStatus(r.data); if (r.data.status === 'complete') { void fetchCompanyDna({ silent: true }); void fetchHatchConfig(); } };
    const interval = setInterval(tick, 3000);
    return () => { cancel = true; clearInterval(interval); };
  }, [orgId, enrichStatus?.status, fetchCompanyDna, fetchHatchConfig]);

  const ai = companyDna?.ai_insights as Record<string, unknown> | null | undefined;

  useEffect(() => {
    setCompetitiveNotesDraft(competitiveFromInsights(companyDna));
  }, [companyDna]);

  const optionalCrmCard = useMemo((): CrmOptionalCardMode => {
    if (hasCrmEnrichmentInInsights(ai)) {
      let stats = readCrmEnrichmentStats(ai);
      const d = crmDealAnalysisStatus?.deals_analyzed;
      if (typeof d === 'number' && d > 0 && stats.deals === 0) {
        stats = { ...stats, deals: d };
      }
      const of = crmDealAnalysisStatus?.objections_found;
      if (typeof of === 'number' && of > 0 && stats.objections === 0) {
        stats = { ...stats, objections: of };
      }
      return { kind: 'analysis_done', stats };
    }
    const p = getHubSpotSalesforceConnection(connections);
    if (p) {
      return {
        kind: 'connected_no_analysis',
        provider: p,
        analysisPending: crmDealAnalysisStatus?.status === 'pending',
      };
    }
    return { kind: 'no_crm' };
  }, [ai, connections, crmDealAnalysisStatus]);

  const hasUploadedDocument = useMemo(
    () => hasDocumentAddonComplete(companyDna?.company_one_pager, ai),
    [companyDna?.company_one_pager, ai],
  );

  const cancelGroupEdit = useCallback(() => {
    if (companyDna) {
      const p = parseStoredMethodology(companyDna.sales_methodology);
      setForm({ company_name: companyDna.company_name || '', industry: companyDna.industry || '', company_size: companyDna.company_size || '', company_one_pager: companyDna.company_one_pager || '', company_description: companyDna.company_description || '', company_website: companyDna.company_website || '', prospect_roles: companyDna.prospect_roles || [], icp_description: companyDna.icp_description || '', prospect_company_size_range: companyDna.prospect_company_size_range || '', sales_methodology: p.sm });
      setCustomMethodologyNotes(p.customNotes);
      setCustomMethodMix(p.customMix);
      setCompetitiveNotesDraft(competitiveFromInsights(companyDna));
    }
    if (hatchConfig) setHatch({ product_description: hatchConfig.product_description || '', core_value_proposition: hatchConfig.core_value_proposition || '', common_objections: (hatchConfig.common_objections as string[]) || [], common_buying_scenarios: (hatchConfig.common_buying_scenarios as string[]) || [] });
    setEditingGroup(null);
  }, [companyDna, hatchConfig]);

  const saveDnaSimplified = useCallback(async () => {
    return saveCompanyDna({
      ...form,
      sales_methodology: buildSalesMethodologyForApi(form, customMethodologyNotes, customMethodMix),
      ai_insights: { ...((ai) ?? {}), competitive_landscape_notes: competitiveNotesDraft } as Record<string, unknown>,
    });
  }, [form, customMethodologyNotes, customMethodMix, competitiveNotesDraft, ai, saveCompanyDna]);
  const saveHatchPart = (patch: Partial<HatchConfigInput>) => saveHatchConfig(patch);

  const saveCurrentCard = async (card: number) => {
    clearError();
    if (card === 0) return saveDnaSimplified();
    if (card === 1) { const ok1 = await saveDnaSimplified(); if (!ok1) return false; return saveHatchPart({ product_description: hatch.product_description, core_value_proposition: hatch.core_value_proposition }); }
    if (card === 2) return saveDnaSimplified();
    if (card === 3) { const ok = await saveDnaSimplified(); if (!ok) return false; return saveHatchPart({ common_buying_scenarios: hatch.common_buying_scenarios }); }
    if (card === 4) {
      const hOk = await saveHatchPart({ common_objections: hatch.common_objections });
      if (!hOk) return false;
      return saveDnaSimplified();
    }
    return false;
  };

  const approveGroup = useCallback((n: number) => {
    setApprovedGroups((prev) => new Set([...prev, n]));
    setEditingGroup(null);
    setVisibleGroups((v) => {
      if (n < 4) return v.includes(n + 1) ? v : [...v, n + 1];
      if (n === 4) return v.includes(5) ? v : [...v, 5];
      return v;
    });
  }, []);

  const allFiveApproved = [0, 1, 2, 3, 4].every((i) => approvedGroups.has(i));

  const handleSaveGroup = async (card: number) => {
    const ok = await saveCurrentCard(card);
    if (ok) approveGroup(card);
  };

  const handleConfirm = async () => {
    clearError();
    if (!allFiveApproved) return;
    const smFinal = buildSalesMethodologyForApi(form, customMethodologyNotes, customMethodMix);
    const dnaOk = await saveCompanyDna({
      ...form,
      sales_methodology: smFinal,
      ai_insights: { ...((ai) ?? {}), competitive_landscape_notes: competitiveNotesDraft } as Record<string, unknown>,
    });
    const hOk = await saveHatchConfig({ product_description: hatch.product_description, core_value_proposition: hatch.core_value_proposition, common_objections: hatch.common_objections, common_buying_scenarios: hatch.common_buying_scenarios } satisfies HatchConfigInput);
    if (dnaOk && hOk) {
      setDnaSaved(true);
      void fetchCompanyDna({ silent: true });
      void fetchHatchConfig();
    }
  };

  const firstName = useMemo(() => {
    const p = profile as { first_name?: string; name?: string } | null;
    if (p?.first_name?.trim()) return p.first_name.trim();
    if (p?.name?.trim()) {
      const w = p.name.trim().split(/\s+/)[0];
      if (w) return w;
    }
    return 'there';
  }, [profile]);

  /** Company DNA → “Generate course” always goes to the setup-wizard course step. */
  const generateCourseWizardHref = paths.isSetup ? paths.courseCreate : '/hatch/setup/course';

  const prevVisibleKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const key = visibleGroups.join(',');
    if (prevVisibleKeyRef.current === null) {
      prevVisibleKeyRef.current = key;
      return;
    }
    if (key === prevVisibleKeyRef.current) return;
    prevVisibleKeyRef.current = key;
    const last = Math.max(0, ...visibleGroups);
    const el = document.querySelector<HTMLElement>(`[data-dna-group="${String(last)}"]`);
    if (!el) return;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  }, [visibleGroups]);

  useEffect(() => {
    if (!dnaSaved) return;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.getElementById('dna-saved-generate-cta')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    });
  }, [dnaSaved]);

  const visibleGroupsKeyRef = useRef<string>('');
  useEffect(() => {
    const key = visibleGroups.join(',');
    if (visibleGroupsKeyRef.current === '') {
      visibleGroupsKeyRef.current = key;
      return;
    }
    if (key !== visibleGroupsKeyRef.current) {
      visibleGroupsKeyRef.current = key;
      playCompanyDnaMessagePop();
    }
  }, [visibleGroups]);

  useEffect(() => {
    const onPointer = () => tryResumeUserAudio();
    document.addEventListener('pointerdown', onPointer, { capture: true, passive: true } as const);
    return () => document.removeEventListener('pointerdown', onPointer, { capture: true } as const);
  }, []);

  const isPendingEnrichment = enrichStatus?.status === 'pending';
  const enrichComplete = enrichStatus?.status === 'complete';
  const enrichFailed = enrichStatus?.status === 'failed';

  if (!ready) {
    const sk = (
      <div className={dna.pageRoot} role="status">
        <div className="flex min-h-[240px] items-center justify-center">
          <Loader2 className={cn('h-7 w-7 shrink-0 animate-spin', dna.loadSpinner)} />
        </div>
      </div>
    );
    return isSetup ? sk : <HatchLeadLibraryPageChrome>{sk}</HatchLeadLibraryPageChrome>;
  }

  if (isPendingEnrichment) {
    const sk = (
      <div className={dna.pageRoot}>
        <p className={dna.eyebrow}>{isSetup ? 'Setup wizard' : 'Hatch admin'}</p>
        <h1 className={dna.title}>Company DNA</h1>
        <p className={dna.subtitle}>We&apos;re enriching your company profile. This can take a minute.</p>
        <div className="mt-8 flex flex-col items-center gap-4">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Analyzing your company…</p>
        </div>
      </div>
    );
    return isSetup ? sk : <HatchLeadLibraryPageChrome>{sk}</HatchLeadLibraryPageChrome>;
  }

  const page = (
    <div className={dna.pageRoot}>
      <div className={dna.inner}>
        {error ? (
          <div className={dna.alert} role="alert">
            <AlertCircle className="h-4 w-4 shrink-0" />{error}
          </div>
        ) : null}
        {enrichFailed && enrichStatus?.error ? (
          <div className={dna.enrichError} role="alert">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span>{enrichStatus.error}</span>
          </div>
        ) : null}
        <header className={dna.pageHeader}>
          <p className={dna.eyebrow}>{isSetup ? 'Setup wizard · Company DNA' : 'Hatch admin'}</p>
          <h1 className={dna.title}>Your company DNA</h1>
          <p className={dna.subtitle}>
            {isSetup
              ? 'Walk through the review below. Each section opens as you go — the conversation is the source of truth.'
              : 'Review and refine your profile in the thread below. Edit any field before you confirm and save.'}
          </p>
          <div className={dna.addOnsHint}>
            <a
              href="#dna-optional-addons"
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#2dd4bf] underline decoration-[#2dd4bf]/30 underline-offset-2 transition-colors hover:decoration-[#2dd4bf]/80 lg:hidden"
            >
              CRM &amp; document add-ons <span aria-hidden>↓</span>
            </a>
            <p className="hidden text-[11px] leading-relaxed text-muted-foreground/90 lg:block">
              Optional add-ons: connect your CRM and upload a document in the right-hand column. They improve training but aren&apos;t required to finish the review.
            </p>
          </div>
        </header>

        <div className={dna.pageGrid}>
          <div className={dna.mainDnaColumn}>
            <div className={dna.dnaConvoShell}>
        <div
          className={dna.convoFloat}
          onPointerDown={tryResumeUserAudio}
        >
        <div className={dna.sectionRule}>
          <div className={dna.sectionRuleLine} />
          <span className={dna.sectionRuleLabel}>The review · What we found</span>
          <div className={dna.sectionRuleLine} />
        </div>
        {enrichComplete ? (
          <div className="mt-4 w-full min-w-0">
            <EnrichmentSourceRow ai={ai} />
          </div>
        ) : null}
        <div className={dna.thread}>
          {visibleGroups.includes(0) && (
            <div className="w-full min-w-0" data-dna-group="0">
              <div className={dna.groupRow}>
                <div className={dna.avatarCol}>
                  <div className={dna.avatar} aria-hidden>
                    <Bot className="h-3.5 w-3.5" strokeWidth={2} />
                  </div>
                  <span className={dna.avatarLabel}>Hatch AI</span>
                </div>
                <div className={dna.aiBubbles}>
                  <div className={dna.aiBubble}>
                    <p className="text-[15px] font-medium leading-snug text-slate-100">
                      Hi {firstName} 👋 I&rsquo;ve been learning everything about your company. Let me walk you through what I found — just tell me if anything looks off.
                    </p>
                    <p className="mt-2.5 text-xs leading-[1.55] text-slate-500/95 [text-wrap:pretty]">
                      Optional: connect your CRM and upload a document in the add-ons — you can do that now or return later. They&rsquo;re not required to finish this review.
                    </p>
                  </div>
                </div>
              </div>
              <div className={cn(dna.groupRow, dna.groupRowSpacer)}>
                <div className={dna.avatarColSpacer} />
                <div className={dna.aiBubbles}>
                  <div className={dna.aiBubble}>
                    <p className="pt-0.5 text-[13.5px] text-slate-400/95">Here&rsquo;s your company snapshot first.</p>
                    {editingGroup === 0 ? (
                      <div className={dna.dataCard}>
                        <div className={dna.fieldGridSnap}>
                          <div>
                            <div className={dna.fieldLabelRow}><span className={dna.label}>Company name</span><ConfidenceBadge level={readFieldConfidence(ai,'company_name')} fieldKey="company_name" ai={ai} /><FieldSourceNote fieldKey="company_name" level={readFieldConfidence(ai,'company_name')} ai={ai} /></div>
                            <input className={dna.input} value={form.company_name} onChange={(e) => setForm((f) => ({ ...f, company_name: e.target.value }))} />
                          </div>
                          <div>
                            <div className={dna.fieldLabelRow}><span className={dna.label}>Industry</span><ConfidenceBadge level={readFieldConfidence(ai,'industry')} fieldKey="industry" ai={ai} /><FieldSourceNote fieldKey="industry" level={readFieldConfidence(ai,'industry')} ai={ai} /></div>
                            <input className={dna.input} value={form.industry||''} onChange={(e)=>setForm((f)=>({...f,industry:e.target.value}))} list="hatch-dna-industry" />
                            <datalist id="hatch-dna-industry">{INDUSTRIES.map((i)=><option key={i} value={i} />)}</datalist>
                          </div>
                          <div>
                            <div className={dna.fieldLabelRow}><span className={dna.label}>Company size</span><ConfidenceBadge level={readFieldConfidence(ai,'company_size')} fieldKey="company_size" ai={ai} /><FieldSourceNote fieldKey="company_size" level={readFieldConfidence(ai,'company_size')} ai={ai} /></div>
                            <select className={dna.select} value={form.company_size||''} onChange={(e)=>setForm((f)=>({...f,company_size:e.target.value}))}><option value="">Select size</option>{COMPANY_SIZES.map((s)=><option key={s} value={s}>{s} employees</option>)}</select>
                          </div>
                          <div>
                            <div className={dna.fieldLabelRow}><span className={dna.label}>Website</span><ConfidenceBadge level={readFieldConfidence(ai,'company_website')} fieldKey="company_website" ai={ai} /><FieldSourceNote fieldKey="company_website" level={readFieldConfidence(ai,'company_website')} ai={ai} /></div>
                            <input className={dna.input} value={form.company_website||''} onChange={(e)=>setForm((f)=>({...f,company_website:e.target.value}))} inputMode="url" placeholder="https://…" />
                          </div>
                          <div className="min-w-0 sm:col-span-2">
                            <div className={dna.fieldLabelRow}><span className={dna.label}>One-line description</span><ConfidenceBadge level={readFieldConfidence(ai,'company_description')} fieldKey="company_description" ai={ai} /><FieldSourceNote fieldKey="company_description" level={readFieldConfidence(ai,'company_description')} ai={ai} /></div>
                            <input className={dna.input} value={form.company_description||''} onChange={(e)=>setForm((f)=>({...f,company_description:e.target.value}))} placeholder="What you do in one line" />
                          </div>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className={dna.dataCard}>
                          <div className={dna.fieldGridSnap}>
                            <div>
                              <div className={dna.fieldLabelRow}><span className={dna.label}>Company name</span><ConfidenceBadge level={readFieldConfidence(ai,'company_name')} fieldKey="company_name" ai={ai} /><FieldSourceNote fieldKey="company_name" level={readFieldConfidence(ai,'company_name')} ai={ai} /></div>
                              <DisplayValue onAdd={() => setEditingGroup(0)}>{form.company_name}</DisplayValue>
                            </div>
                            <div>
                              <div className={dna.fieldLabelRow}><span className={dna.label}>Industry</span><ConfidenceBadge level={readFieldConfidence(ai,'industry')} fieldKey="industry" ai={ai} /><FieldSourceNote fieldKey="industry" level={readFieldConfidence(ai,'industry')} ai={ai} /></div>
                              <DisplayValue onAdd={() => setEditingGroup(0)}>{form.industry || ''}</DisplayValue>
                            </div>
                            <div>
                              <div className={dna.fieldLabelRow}><span className={dna.label}>Company size</span><ConfidenceBadge level={readFieldConfidence(ai,'company_size')} fieldKey="company_size" ai={ai} /><FieldSourceNote fieldKey="company_size" level={readFieldConfidence(ai,'company_size')} ai={ai} /></div>
                              <DisplayValue onAdd={() => setEditingGroup(0)}>{form.company_size ? `${form.company_size} employees` : ''}</DisplayValue>
                            </div>
                            <div>
                              <div className={dna.fieldLabelRow}><span className={dna.label}>Website</span><ConfidenceBadge level={readFieldConfidence(ai,'company_website')} fieldKey="company_website" ai={ai} /><FieldSourceNote fieldKey="company_website" level={readFieldConfidence(ai,'company_website')} ai={ai} /></div>
                              <DisplayValue onAdd={() => setEditingGroup(0)}>{form.company_website || ''}</DisplayValue>
                            </div>
                            <div className="min-w-0 sm:col-span-2">
                              <div className={dna.fieldLabelRow}><span className={dna.label}>One-line description</span><ConfidenceBadge level={readFieldConfidence(ai,'company_description')} fieldKey="company_description" ai={ai} /><FieldSourceNote fieldKey="company_description" level={readFieldConfidence(ai,'company_description')} ai={ai} /></div>
                              <DisplayValue onAdd={() => setEditingGroup(0)}>{form.company_description || ''}</DisplayValue>
                            </div>
                          </div>
                        </div>
                        {readRecentNewsFromAi(ai).length > 0 ? (
                          <div className="mt-2 border-t border-border pt-4">
                            <p className={dna.subSectionLabel}>Recent news</p>
                            <ul className="mt-2 list-none space-y-2 pl-0">
                              {readRecentNewsFromAi(ai).map((n, i) => (
                                <li key={`${n.title}-${i}`} className="flex gap-2 text-[14px] leading-snug text-foreground">
                                  <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-muted-foreground/50" aria-hidden />
                                  <span className="min-w-0">{n.url ? <a href={n.url} target="_blank" rel="noopener noreferrer" className="font-medium text-[#2dd4bf] hover:underline">{n.title}</a> : <span className="font-medium">{n.title}</span>}{n.summary ? <span className="mt-0.5 block text-xs text-muted-foreground">{n.summary}</span> : null}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                      </>
                    )}
                  </div>
                  {editingGroup === 0 ? (
                    <div className={dna.draftActions}>
                      <Button type="button" variant="outline" className="rounded-lg" onClick={cancelGroupEdit}>Cancel</Button>
                      <Button type="button" className="rounded-xl shadow-btn-3d" onClick={() => void handleSaveGroup(0)} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
                    </div>
                  ) : null}
                </div>
              </div>
              {editingGroup !== 0 && approvedGroups.has(0) ? (
                <div className="mt-2 w-full pl-0 sm:pl-12">
                  <div className="flex w-full min-w-0 flex-col items-end">
                    <div className={dna.userBubble} role="status">Looks right ✓</div>
                    <button type="button" className={cn(dna.reEditLink, 'mt-1.5 w-full pr-0')} onClick={() => setEditingGroup(0)}>Edit</button>
                  </div>
                </div>
              ) : null}
              {editingGroup !== 0 && !approvedGroups.has(0) ? (
                <div className="mt-2 flex w-full min-w-0 pl-0 sm:pl-12">
                  <div className={dna.chatActions}>
                    <Button type="button" size="sm" className={dna.chatBtnPrimary} onClick={() => approveGroup(0)}>Looks right ✓</Button>
                    <Button type="button" size="sm" variant="secondary" className={dna.chatBtnSecondary} onClick={() => setEditingGroup(0)}>Edit this</Button>
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {visibleGroups.includes(1) && (
            <div className="w-full min-w-0" data-dna-group="1">
              <div className={dna.groupRow}>
                <div className={dna.avatarCol}>
                  <div className={dna.avatar} aria-hidden>
                    <Bot className="h-3.5 w-3.5" strokeWidth={2} />
                  </div>
                  <span className={dna.avatarLabel}>Hatch AI</span>
                </div>
                <div className={dna.aiBubbles}>
                  <div className={dna.aiBubble}>
                    <p>Great! Now here&rsquo;s what you actually sell — your product and value proposition.</p>
                    {editingGroup === 1 ? (
                      <div className={dna.dataCard}>
                        <div className={dna.field}><div className={dna.fieldLabelRow}><span className={dna.label}>Product or service</span><ConfidenceBadge level={readFieldConfidence(ai,'product_description')} fieldKey="product_description" ai={ai} /><FieldSourceNote fieldKey="product_description" level={readFieldConfidence(ai,'product_description')} ai={ai} /></div><textarea className={dna.textarea} value={hatch.product_description} onChange={(e)=>setHatch((h)=>({...h,product_description:e.target.value}))} rows={4}/></div>
                        <div className={dna.field}><div className={dna.fieldLabelRow}><span className={dna.label}>Value proposition</span><ConfidenceBadge level={readFieldConfidence(ai,'core_value_proposition')} fieldKey="core_value_proposition" ai={ai} /><FieldSourceNote fieldKey="core_value_proposition" level={readFieldConfidence(ai,'core_value_proposition')} ai={ai} /></div><textarea className={dna.textarea} value={hatch.core_value_proposition} onChange={(e)=>setHatch((h)=>({...h,core_value_proposition:e.target.value}))} rows={4}/></div>
                        <div className={dna.field}><div className={dna.fieldLabelRow}><span className={dna.label}>Differentiator</span><ConfidenceBadge level={readFieldConfidence(ai,'company_one_pager')} fieldKey="company_one_pager" ai={ai} /><FieldSourceNote fieldKey="company_one_pager" level={readFieldConfidence(ai,'company_one_pager')} ai={ai} /></div><textarea className={dna.textarea} value={form.company_one_pager||''} onChange={(e)=>setForm((f)=>({...f,company_one_pager:e.target.value}))} rows={3} placeholder="Why you win" /></div>
                      </div>
                    ) : (
                      <div className={dna.dataCard}>
                        <div className={dna.field}><div className={dna.fieldLabelRow}><span className={dna.label}>Product or service</span><ConfidenceBadge level={readFieldConfidence(ai,'product_description')} fieldKey="product_description" ai={ai} /><FieldSourceNote fieldKey="product_description" level={readFieldConfidence(ai,'product_description')} ai={ai} /></div><DisplayValue onAdd={() => setEditingGroup(1)}>{hatch.product_description}</DisplayValue></div>
                        <div className={dna.field}><div className={dna.fieldLabelRow}><span className={dna.label}>Value proposition</span><ConfidenceBadge level={readFieldConfidence(ai,'core_value_proposition')} fieldKey="core_value_proposition" ai={ai} /><FieldSourceNote fieldKey="core_value_proposition" level={readFieldConfidence(ai,'core_value_proposition')} ai={ai} /></div><DisplayValue onAdd={() => setEditingGroup(1)}>{hatch.core_value_proposition}</DisplayValue></div>
                        <div className={dna.field}><div className={dna.fieldLabelRow}><span className={dna.label}>Differentiator</span><ConfidenceBadge level={readFieldConfidence(ai,'company_one_pager')} fieldKey="company_one_pager" ai={ai} /><FieldSourceNote fieldKey="company_one_pager" level={readFieldConfidence(ai,'company_one_pager')} ai={ai} /></div><DisplayValue onAdd={() => setEditingGroup(1)}>{form.company_one_pager || ''}</DisplayValue></div>
                      </div>
                    )}
                  </div>
                  {editingGroup === 1 ? (
                    <div className={dna.draftActions}>
                      <Button type="button" variant="outline" className="rounded-lg" onClick={cancelGroupEdit}>Cancel</Button>
                      <Button type="button" className="rounded-xl shadow-btn-3d" onClick={() => void handleSaveGroup(1)} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
                    </div>
                  ) : null}
                </div>
              </div>
              {editingGroup !== 1 && approvedGroups.has(1) ? (
                <div className="mt-2 w-full pl-0 sm:pl-12">
                  <div className="flex w-full min-w-0 flex-col items-end">
                    <div className={dna.userBubble} role="status">Looks right ✓</div>
                    <button type="button" className={cn(dna.reEditLink, 'mt-1.5 w-full pr-0')} onClick={() => setEditingGroup(1)}>Edit</button>
                  </div>
                </div>
              ) : null}
              {editingGroup !== 1 && !approvedGroups.has(1) ? (
                <div className="mt-2 flex w-full min-w-0 pl-0 sm:pl-12">
                  <div className={dna.chatActions}>
                    <Button type="button" size="sm" className={dna.chatBtnPrimary} onClick={() => approveGroup(1)}>Looks right ✓</Button>
                    <Button type="button" size="sm" variant="secondary" className={dna.chatBtnSecondary} onClick={() => setEditingGroup(1)}>Edit this</Button>
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {visibleGroups.includes(2) && (
            <div className="w-full min-w-0" data-dna-group="2">
              <div className={dna.groupRow}>
                <div className={dna.avatarCol}>
                  <div className={dna.avatar} aria-hidden>
                    <Bot className="h-3.5 w-3.5" strokeWidth={2} />
                  </div>
                  <span className={dna.avatarLabel}>Hatch AI</span>
                </div>
                <div className={dna.aiBubbles}>
                  <div className={dna.aiBubble}>
                    <p>Your ideal buyers — who are you selling to?</p>
                    {editingGroup === 2 ? (
                      <div className={dna.dataCard}>
                        <div className={dna.field}>
                          <div className={dna.fieldLabelRow}><span className={dna.label}>Target roles</span><ConfidenceBadge level={readFieldConfidence(ai,'prospect_roles')} fieldKey="prospect_roles" ai={ai} /><FieldSourceNote fieldKey="prospect_roles" level={readFieldConfidence(ai,'prospect_roles')} ai={ai} /></div>
                          <div className={dna.dnaListWrap}><DynamicListInput items={form.prospect_roles||[]} onChange={(r)=>setForm((f)=>({...f,prospect_roles:r}))} placeholder="Add a role (e.g. VP Sales)…" maxItems={10} /></div>
                        </div>
                        <div className={cn(dna.fieldGrid2, 'mt-2 !divide-y-0 !gap-0')}>
                          <div className="md:!pt-0"><div className={dna.fieldLabelRow}><span className={dna.label}>ICP description</span><ConfidenceBadge level={readFieldConfidence(ai,'icp_description')} fieldKey="icp_description" ai={ai} /><FieldSourceNote fieldKey="icp_description" level={readFieldConfidence(ai,'icp_description')} ai={ai} /></div><textarea className={dna.textarea} value={form.icp_description||''} onChange={(e)=>setForm((f)=>({...f,icp_description:e.target.value}))} rows={4}/></div>
                          <div className="md:!pt-0"><div className={dna.fieldLabelRow}><span className={dna.label}>Prospect company size</span><ConfidenceBadge level={readFieldConfidence(ai,'prospect_company_size_range')} fieldKey="prospect_company_size_range" ai={ai} /><FieldSourceNote fieldKey="prospect_company_size_range" level={readFieldConfidence(ai,'prospect_company_size_range')} ai={ai} /></div><select className={dna.select} value={form.prospect_company_size_range||''} onChange={(e)=>setForm((f)=>({...f,prospect_company_size_range:e.target.value}))}><option value="">Select</option>{PROSPECT_SIZES.map((s)=><option key={s} value={s}>{s} employees</option>)}</select></div>
                        </div>
                      </div>
                    ) : (
                      <div className={dna.dataCard}>
                        <div className={dna.field}>
                          <div className={dna.fieldLabelRow}><span className={dna.label}>Target roles</span><ConfidenceBadge level={readFieldConfidence(ai,'prospect_roles')} fieldKey="prospect_roles" ai={ai} /><FieldSourceNote fieldKey="prospect_roles" level={readFieldConfidence(ai,'prospect_roles')} ai={ai} /></div>
                          <div className={dna.chipRow}>{(form.prospect_roles||[]).length ? (form.prospect_roles||[]).map((r)=><span key={r} className={dna.chip}>{r}</span>) : <div className={dna.emptyRow}><span className="text-[15px] text-slate-500">Not set</span><button type="button" onClick={() => setEditingGroup(2)} className={dna.addLink}>+ Add</button></div>}</div>
                        </div>
                        <div className="space-y-3">
                          <div>
                            <div className={dna.fieldLabelRow}><span className={dna.label}>ICP description</span><ConfidenceBadge level={readFieldConfidence(ai,'icp_description')} fieldKey="icp_description" ai={ai} /><FieldSourceNote fieldKey="icp_description" level={readFieldConfidence(ai,'icp_description')} ai={ai} /></div>
                            <DisplayValue onAdd={() => setEditingGroup(2)}>{form.icp_description || ''}</DisplayValue>
                          </div>
                          <div>
                            <div className={dna.fieldLabelRow}><span className={dna.label}>Prospect company size</span><ConfidenceBadge level={readFieldConfidence(ai,'prospect_company_size_range')} fieldKey="prospect_company_size_range" ai={ai} /><FieldSourceNote fieldKey="prospect_company_size_range" level={readFieldConfidence(ai,'prospect_company_size_range')} ai={ai} /></div>
                            <DisplayValue onAdd={() => setEditingGroup(2)}>{form.prospect_company_size_range ? `${form.prospect_company_size_range} employees` : ''}</DisplayValue>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                  {editingGroup === 2 ? (
                    <div className={dna.draftActions}>
                      <Button type="button" variant="outline" className="rounded-lg" onClick={cancelGroupEdit}>Cancel</Button>
                      <Button type="button" className="rounded-xl shadow-btn-3d" onClick={() => void handleSaveGroup(2)} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
                    </div>
                  ) : null}
                </div>
              </div>
              {editingGroup !== 2 && approvedGroups.has(2) ? (
                <div className="mt-2 w-full pl-0 sm:pl-12">
                  <div className="flex w-full min-w-0 flex-col items-end">
                    <div className={dna.userBubble} role="status">Looks right ✓</div>
                    <button type="button" className={cn(dna.reEditLink, 'mt-1.5 w-full pr-0')} onClick={() => setEditingGroup(2)}>Edit</button>
                  </div>
                </div>
              ) : null}
              {editingGroup !== 2 && !approvedGroups.has(2) ? (
                <div className="mt-2 flex w-full min-w-0 pl-0 sm:pl-12">
                  <div className={dna.chatActions}>
                    <Button type="button" size="sm" className={dna.chatBtnPrimary} onClick={() => approveGroup(2)}>Looks right ✓</Button>
                    <Button type="button" size="sm" variant="secondary" className={dna.chatBtnSecondary} onClick={() => setEditingGroup(2)}>Edit this</Button>
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {visibleGroups.includes(3) && (
            <div className="w-full min-w-0" data-dna-group="3">
              <div className={dna.groupRow}>
                <div className={dna.avatarCol}>
                  <div className={dna.avatar} aria-hidden>
                    <Bot className="h-3.5 w-3.5" strokeWidth={2} />
                  </div>
                  <span className={dna.avatarLabel}>Hatch AI</span>
                </div>
                <div className={dna.aiBubbles}>
                  <div className={dna.aiBubble}>
                    <p>Here&rsquo;s your sales approach and the scenarios your team typically encounters.</p>
                    {editingGroup === 3 ? (
                      <div className={dna.dataCard}>
                        <div className={dna.field}>
                          <div className={dna.fieldLabelRow}><span className={dna.label}>Sales methodology</span><ConfidenceBadge level={readFieldConfidence(ai,'sales_methodology')} fieldKey="sales_methodology" ai={ai} /><FieldSourceNote fieldKey="sales_methodology" level={readFieldConfidence(ai,'sales_methodology')} ai={ai} /></div>
                          <select className={dna.select} value={getMethodologySelectValue(form.sales_methodology)} onChange={(e)=>{const v=e.target.value;if(v==='Custom'){setForm((f)=>({...f,sales_methodology:'Custom'}))}else{setForm((f)=>({...f,sales_methodology:v}))}}}>
                            <option value="">Select</option>{METHODOLOGY_SELECT_VALUES.map((m)=><option key={m} value={m}>{METHODOLOGY_OPTION_LABELS[m]??m}</option>)}
                          </select>
                          {getMethodologySelectValue(form.sales_methodology)==='Custom'?(
                            <div className="mt-3 space-y-2">
                              <div className={dna.fieldLabelRow}><span className={dna.label}>Describe your approach</span><ConfidenceBadge level={readFieldConfidence(ai,'sales_methodology')} fieldKey="sales_methodology" ai={ai} /></div>
                              <textarea className={dna.textarea} value={customMethodologyNotes||getCustomMethodologyDetail(form.sales_methodology)||''} onChange={(e)=>{const v=e.target.value;setCustomMethodologyNotes(v);if(customMethodMix.length>0){setForm((f)=>({...f,sales_methodology:JSON.stringify({type:'custom',description:v,mixed_methods:customMethodMix})}))}else{setForm((f)=>({...f,sales_methodology:buildCustomMethodology(v)}))}}} rows={3} />
                              <p className={dna.savingHint}>{CUSTOM_METHODOLOGY_MIN_LENGTH}+ characters, or add frameworks you blend below.</p>
                              <div className="flex flex-wrap gap-2">
                                {['SPIN Selling','Challenger','Consultative','MEDDIC','Sandler','Solution Selling','Inbound'].map((name)=>{
                                  const on=customMethodMix.includes(name);
                                  return <button key={name} type="button" onClick={()=>{const next=on?customMethodMix.filter((x)=>x!==name):[...customMethodMix,name];const line=(customMethodologyNotes||getCustomMethodologyDetail(form.sales_methodology)||'').trim();setCustomMethodMix(next);setForm((f)=>({...f,sales_methodology:JSON.stringify({type:'custom',description:line,mixed_methods:next})}));if(line)setCustomMethodologyNotes(line)}} className={dna.chip} style={{cursor:'pointer'}}>{name}</button>;
                                })}
                              </div>
                            </div>
                          ):null}
                        </div>
                        <div className={dna.field}>
                          <div className={dna.fieldLabelRow}><span className={dna.label}>Common buying scenarios</span><ConfidenceBadge level={readFieldConfidence(ai,'common_buying_scenarios')} fieldKey="common_buying_scenarios" ai={ai} /><FieldSourceNote fieldKey="common_buying_scenarios" level={readFieldConfidence(ai,'common_buying_scenarios')} ai={ai} /></div>
                          <div className={dna.dnaListWrap}><DynamicListInput items={hatch.common_buying_scenarios} onChange={(c)=>setHatch((h)=>({...h,common_buying_scenarios:c}))} placeholder="Add a scenario…" maxItems={12} /></div>
                        </div>
                        {readCommunitySentiment(ai) ? <div className="mt-2 border-t border-border pt-3"><p className={dna.subSectionLabel}>Community sentiment</p><p className="mt-1.5 text-[15px] leading-[1.6] text-foreground"><span className="text-muted-foreground">Community sentiment: </span>{readCommunitySentiment(ai)}</p></div> : null}
                      </div>
                    ) : (
                      <div className={dna.dataCard}>
                        <div className={dna.field}><div className={dna.fieldLabelRow}><span className={dna.label}>Sales methodology</span><ConfidenceBadge level={readFieldConfidence(ai,'sales_methodology')} fieldKey="sales_methodology" ai={ai} /><FieldSourceNote fieldKey="sales_methodology" level={readFieldConfidence(ai,'sales_methodology')} ai={ai} /></div><DisplayValue onAdd={() => setEditingGroup(3)}>{formatMethodologyForView(form, customMethodologyNotes)}</DisplayValue></div>
                        <div className={dna.field}><div className={dna.fieldLabelRow}><span className={dna.label}>Common buying scenarios</span><ConfidenceBadge level={readFieldConfidence(ai,'common_buying_scenarios')} fieldKey="common_buying_scenarios" ai={ai} /><FieldSourceNote fieldKey="common_buying_scenarios" level={readFieldConfidence(ai,'common_buying_scenarios')} ai={ai} /></div><div className={dna.chipRow}>{hatch.common_buying_scenarios.length ? hatch.common_buying_scenarios.map((c)=><span key={c} className={dna.chip}>{c}</span>) : <div className={dna.emptyRow}><span className="text-[15px] text-slate-500">Not set</span><button type="button" onClick={() => setEditingGroup(3)} className={dna.addLink}>+ Add</button></div>}</div></div>
                        {readCommunitySentiment(ai) ? <div className="mt-2 border-t border-border pt-3"><p className={dna.subSectionLabel}>Community sentiment</p><p className="mt-1.5 text-[15px] leading-[1.6] text-foreground"><span className="text-muted-foreground">Community sentiment: </span>{readCommunitySentiment(ai)}</p></div> : null}
                      </div>
                    )}
                  </div>
                  {editingGroup === 3 ? (
                    <div className={dna.draftActions}>
                      <Button type="button" variant="outline" className="rounded-lg" onClick={cancelGroupEdit}>Cancel</Button>
                      <Button type="button" className="rounded-xl shadow-btn-3d" onClick={() => void handleSaveGroup(3)} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
                    </div>
                  ) : null}
                </div>
              </div>
              {editingGroup !== 3 && approvedGroups.has(3) ? (
                <div className="mt-2 w-full pl-0 sm:pl-12">
                  <div className="flex w-full min-w-0 flex-col items-end">
                    <div className={dna.userBubble} role="status">Looks right ✓</div>
                    <button type="button" className={cn(dna.reEditLink, 'mt-1.5 w-full pr-0')} onClick={() => setEditingGroup(3)}>Edit</button>
                  </div>
                </div>
              ) : null}
              {editingGroup !== 3 && !approvedGroups.has(3) ? (
                <div className="mt-2 flex w-full min-w-0 pl-0 sm:pl-12">
                  <div className={dna.chatActions}>
                    <Button type="button" size="sm" className={dna.chatBtnPrimary} onClick={() => approveGroup(3)}>Looks right ✓</Button>
                    <Button type="button" size="sm" variant="secondary" className={dna.chatBtnSecondary} onClick={() => setEditingGroup(3)}>Edit this</Button>
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {visibleGroups.includes(4) && (
            <div className="w-full min-w-0" data-dna-group="4">
              <div className={dna.groupRow}>
                <div className={dna.avatarCol}>
                  <div className={dna.avatar} aria-hidden>
                    <Bot className="h-3.5 w-3.5" strokeWidth={2} />
                  </div>
                  <span className={dna.avatarLabel}>Hatch AI</span>
                </div>
                <div className={dna.aiBubbles}>
                  <div className={dna.aiBubble}>
                    <p>Finally — here&rsquo;s what buyers push back on and who you&rsquo;re up against.</p>
                    {editingGroup === 4 ? (
                      <div className={dna.dataCard}>
                        <div className={dna.field}>
                          <div className={dna.fieldLabelRow}><span className={dna.label}>Common objections</span><ConfidenceBadge level={readFieldConfidence(ai,'common_objections')} fieldKey="common_objections" ai={ai} /><FieldSourceNote fieldKey="common_objections" level={readFieldConfidence(ai,'common_objections')} ai={ai} /></div>
                          <div className={dna.dnaListWrap}><DynamicListInput items={hatch.common_objections} onChange={(c)=>setHatch((h)=>({...h,common_objections:c}))} placeholder="Add an objection…" maxItems={12} /></div>
                        </div>
                        {readStringList(ai,'buyer_language').length>0||readStringList(ai,'competitor_mentions').length>0||readStringList(ai,'battle_card_points').length>0?(
                          <div className="mt-2 space-y-0 border-t border-border pt-4">
                            {readStringList(ai,'buyer_language').length>0?(<div className="pb-4"><p className={dna.subSectionLabel}>Buyer language</p><p className="mt-2 flex flex-wrap items-baseline gap-x-0.5 text-[12px] italic leading-relaxed text-foreground/90">{readStringList(ai,'buyer_language').map((s,i)=><span key={`${s}-${i}`} className="inline">{i>0?<span className="mx-1 text-muted-foreground/70 not-italic" aria-hidden>·</span>:null}<span className="text-foreground">&ldquo;{s}&rdquo;</span></span>)}</p></div>):null}
                            {readStringList(ai,'competitor_mentions').length>0?(<div className={cn(readStringList(ai,'buyer_language').length>0&&'border-t border-border pt-4')}><p className={dna.subSectionLabel}>Competitor mentions</p><div className="mt-2 flex flex-wrap gap-1.5">{readStringList(ai,'competitor_mentions').map((c)=><span key={c} className={dna.tinyChip}>{c}</span>)}</div></div>):null}
                            {readStringList(ai,'battle_card_points').length>0?(<div className={cn((readStringList(ai,'buyer_language').length>0||readStringList(ai,'competitor_mentions').length>0)&&'border-t border-border pt-4')}><p className={dna.subSectionLabel}>Battle card points</p><ul className="mt-2 list-outside list-disc space-y-1.5 pl-4 text-[15px] leading-[1.6] text-foreground marker:text-muted-foreground">{readStringList(ai,'battle_card_points').map((b,i)=><li key={i} className="pl-0.5">{b}</li>)}</ul></div>):null}
                          </div>
                        ):null}
                        <div className={dna.field}>
                          <div className={dna.fieldLabelRow}>
                            <span className={dna.label}>Competitive &amp; market notes</span>
                            <ConfidenceBadge level={readFieldConfidence(ai, 'competitive_landscape_notes')} fieldKey="competitive_landscape_notes" ai={ai} />
                            <FieldSourceNote fieldKey="competitive_landscape_notes" level={readFieldConfidence(ai, 'competitive_landscape_notes')} ai={ai} />
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            Add your own context on the market and competitors. AI can merge additional notes when you run generation.
                          </p>
                          <textarea
                            className={cn(dna.textarea, 'mt-2 min-h-[100px]')}
                            value={competitiveNotesDraft}
                            onChange={(e) => setCompetitiveNotesDraft(e.target.value)}
                            rows={4}
                            placeholder="e.g. who you compete with, how you differ, key market trends…"
                            aria-label="Competitive and market notes"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className={dna.dataCard}>
                        <div className={dna.field}><div className={dna.fieldLabelRow}><span className={dna.label}>Common objections</span><ConfidenceBadge level={readFieldConfidence(ai,'common_objections')} fieldKey="common_objections" ai={ai} /><FieldSourceNote fieldKey="common_objections" level={readFieldConfidence(ai,'common_objections')} ai={ai} /></div><div className={dna.chipRow}>{hatch.common_objections.length?hatch.common_objections.map((c)=><span key={c} className={dna.chip}>{c}</span>):(<div className={dna.emptyRow}><span className="text-[15px] text-slate-500">Not set</span><button type="button" onClick={() => setEditingGroup(4)} className={dna.addLink}>+ Add</button></div>)}</div></div>
                        {readStringList(ai,'buyer_language').length>0||readStringList(ai,'competitor_mentions').length>0||readStringList(ai,'battle_card_points').length>0?(
                          <div className="mt-2 space-y-0 border-t border-border pt-4">
                            {readStringList(ai,'buyer_language').length>0?(<div className="pb-4"><p className={dna.subSectionLabel}>Buyer language</p><p className="mt-2 flex flex-wrap items-baseline gap-x-0.5 text-[12px] italic leading-relaxed text-foreground/90">{readStringList(ai,'buyer_language').map((s,i)=><span key={`${s}-${i}`} className="inline">{i>0?<span className="mx-1 text-muted-foreground/70 not-italic" aria-hidden>·</span>:null}<span className="text-foreground">&ldquo;{s}&rdquo;</span></span>)}</p></div>):null}
                            {readStringList(ai,'competitor_mentions').length>0?(<div className={cn(readStringList(ai,'buyer_language').length>0&&'border-t border-border pt-4')}><p className={dna.subSectionLabel}>Competitor mentions</p><div className="mt-2 flex flex-wrap gap-1.5">{readStringList(ai,'competitor_mentions').map((c)=><span key={c} className={dna.tinyChip}>{c}</span>)}</div></div>):null}
                            {readStringList(ai,'battle_card_points').length>0?(<div className={cn((readStringList(ai,'buyer_language').length>0||readStringList(ai,'competitor_mentions').length>0)&&'border-t border-border pt-4')}><p className={dna.subSectionLabel}>Battle card points</p><ul className="mt-2 list-outside list-disc space-y-1.5 pl-4 text-[15px] leading-[1.6] text-foreground marker:text-muted-foreground">{readStringList(ai,'battle_card_points').map((b,i)=><li key={i} className="pl-0.5">{b}</li>)}</ul></div>):null}
                          </div>
                        ):null}
                        <div className={dna.field}><div className={dna.fieldLabelRow}><span className={dna.label}>Competitive & market notes</span><ConfidenceBadge level={readFieldConfidence(ai,'competitive_landscape_notes')} fieldKey="competitive_landscape_notes" ai={ai} /><FieldSourceNote fieldKey="competitive_landscape_notes" level={readFieldConfidence(ai,'competitive_landscape_notes')} ai={ai} /></div>{(()=>{const comp=competitiveFromInsights(companyDna);return comp?<p className={dna.valueText}>{comp}</p>:(<div className="space-y-1.5"><p className="text-sm text-muted-foreground">When you run AI insight generation, notes can appear here.</p><div className={dna.emptyRow}><span className="text-[15px] text-slate-500">Not set</span><button type="button" onClick={() => setEditingGroup(4)} className={dna.addLink}>+ Add</button></div></div>);})()}</div>
                      </div>
                    )}
                  </div>
                  {editingGroup === 4 ? (
                    <div className={dna.draftActions}>
                      <Button type="button" variant="outline" className="rounded-lg" onClick={cancelGroupEdit}>Cancel</Button>
                      <Button type="button" className="rounded-xl shadow-btn-3d" onClick={() => void handleSaveGroup(4)} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
                    </div>
                  ) : null}
                </div>
              </div>
              {editingGroup !== 4 && approvedGroups.has(4) ? (
                <div className="mt-2 w-full pl-0 sm:pl-12">
                  <div className="flex w-full min-w-0 flex-col items-end">
                    <div className={dna.userBubble} role="status">Looks right ✓</div>
                    <button type="button" className={cn(dna.reEditLink, 'mt-1.5 w-full pr-0')} onClick={() => setEditingGroup(4)}>Edit</button>
                  </div>
                </div>
              ) : null}
              {editingGroup !== 4 && !approvedGroups.has(4) ? (
                <div className="mt-2 flex w-full min-w-0 pl-0 sm:pl-12">
                  <div className={dna.chatActions}>
                    <Button type="button" size="sm" className={dna.chatBtnPrimary} onClick={() => approveGroup(4)}>Looks right ✓</Button>
                    <Button type="button" size="sm" variant="secondary" className={dna.chatBtnSecondary} onClick={() => setEditingGroup(4)}>Edit this</Button>
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {visibleGroups.includes(5) && (
            <div className="w-full min-w-0" data-dna-group="5">
              <div className={dna.groupRow}>
                <div className={dna.avatarCol}>
                  <div className={dna.avatar} aria-hidden>
                    <Bot className="h-3.5 w-3.5" strokeWidth={2} />
                  </div>
                  <span className={dna.avatarLabel}>Hatch AI</span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className={dna.aiBubbles}>
                    <div className={dna.aiBubble}>
                      <p className="text-[15px] font-medium leading-snug text-slate-100">
                        That&rsquo;s everything 🎉 You&rsquo;ve reviewed it all. Save your company DNA to lock in what we&rsquo;ve captured — then you can start building your training.
                      </p>
                    </div>
                  </div>
                  <div className={dna.confirmRowFinal} role="region" aria-label="Save company DNA">
                    <Button
                      type="button"
                      size="default"
                      className={dna.confirmCta}
                      disabled={saving || !allFiveApproved}
                      onClick={() => { void handleConfirm(); }}
                    >
                      {saving ? 'Saving…' : 'Confirm & save →'}
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {dnaSaved ? (
          <div
            id="dna-saved-generate-cta"
            className="mt-3 flex w-full flex-col items-center text-center sm:mt-4"
            role="status"
          >
            <p className="max-w-sm animate-in fade-in fill-mode-both text-xs leading-relaxed text-slate-500 [text-wrap:pretty] [animation-duration:400ms]">
              Ready to build your training? Continue in the setup wizard to generate your first course from this DNA.
            </p>
            <Button
              type="button"
              size="default"
              className={cn(
                dna.generateCta,
                'mt-2.5 animate-in fade-in fill-mode-both [animation-duration:400ms]',
              )}
              onClick={() => router.push(generateCourseWizardHref)}
            >
              Generate your course →
            </Button>
          </div>
        ) : null}
        <div className="mt-2 min-h-[1.25em]" aria-live="polite">
          {saving ? (
            <div className={cn(dna.saveHintStrip, 'mt-0 rounded-b-xl rounded-t-none')}>
              <span className="text-sm font-medium text-[#2dd4bf]/90">Saving…</span>
            </div>
          ) : null}
        </div>
        </div>
        </div>
        </div>
        <aside className={dna.addOnsAside} aria-label="Optional add-ons">
        <DnaOptionalBoostCards
          crmHref={paths.crmEnrichment}
          onDocumentExtracted={() => {
            void fetchCompanyDna({ silent: true });
            void fetchHatchConfig();
          }}
          disabled={saving}
          crmCard={optionalCrmCard}
          hasUploadedDocument={hasUploadedDocument}
          layout="sidebar"
        />
        </aside>
        </div>
      </div>
    </div>
  );

  return isSetup ? page : <HatchLeadLibraryPageChrome className="bg-transparent">{page}</HatchLeadLibraryPageChrome>;
}