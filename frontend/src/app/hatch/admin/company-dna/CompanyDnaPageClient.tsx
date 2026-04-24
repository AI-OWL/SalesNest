'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, Check, ChevronLeft, ChevronRight, FileUp, Loader2, Pencil, Plug2 } from 'lucide-react';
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
import { analyzeCompany, getCrmEnrichmentStatus, getDnaEnrichmentStatus, uploadCompanyDocument, type CrmEnrichmentStatusApi } from '@/features/hatch-admin/api';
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

const COMPANY_SIZES = ['1-10', '11-50', '51-200', '201-500', '501-1000', '1000+'];
const PROSPECT_SIZES = ['1-10', '11-50', '51-200', '201-1000', '1001-5000', '5000+'];
const INDUSTRIES = [
  'SaaS', 'Healthcare', 'Financial Services', 'Manufacturing', 'Retail',
  'Automotive', 'Real Estate', 'Professional Services', 'Education',
  'Government', 'Energy', 'Logistics', 'Other',
] as const;

const dna = {
  // Page root — centered onboarding style
  pageRoot: 'w-full max-w-2xl mx-auto px-4 py-8 text-foreground sm:px-0 sm:py-10',
  inner: 'w-full',
  loadSpinner: 'text-primary',
  // Header
  eyebrow: 'text-center text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground',
  title: 'mt-2 text-center text-2xl font-semibold leading-tight tracking-tight text-foreground sm:text-3xl',
  subtitle: 'mt-2 text-center text-sm leading-relaxed text-muted-foreground',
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
  saveSuccess: 'mb-4 flex w-full items-start justify-between gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-left text-sm text-foreground [text-wrap:pretty] sm:items-center',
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
  label: 'text-[11px] font-semibold uppercase leading-none tracking-[0.06em] text-muted-foreground',
  subSectionLabel: 'mt-6 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/80 first:mt-0',
  input: 'mt-1 flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
  textarea: 'mt-1 min-h-[88px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
  select: 'mt-1 flex h-9 w-full cursor-pointer rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
  dnaListWrap: 'mt-1 [&_input]:bg-background [&_input]:text-foreground [&_input]:border-border [&_button]:border-border',
  chipRow: 'mt-1.5 flex flex-wrap gap-1.5',
  chip: 'inline-flex items-center rounded-md border-0 bg-muted/40 px-2 py-1 text-xs leading-snug text-foreground',
  tinyChip: 'inline-flex items-center rounded-md bg-muted/35 px-1.5 py-0.5 text-[12px] leading-snug text-foreground/90',
  valueText: 'mt-1 text-[15px] font-normal leading-[1.6] text-foreground',
  valueMuted: 'mt-1 text-[15px] text-muted-foreground',
  emptyRow: 'mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5',
  addLink: 'text-xs font-medium text-primary hover:underline decoration-primary/50 underline-offset-2',
  cardBodyAnimate: 'animate-in fade-in slide-in-from-right-2 duration-200',
  draftActions: 'mt-4 flex flex-wrap justify-end gap-2',
  // Nav row
  navRow: 'mt-8 flex flex-wrap items-center justify-between gap-3',
  stepDotsRow: 'flex items-center gap-2',
  stepDot: 'h-[3px] w-8 rounded-full bg-border transition-all',
  stepDotActive: 'h-[3px] w-12 rounded-full bg-primary transition-all',
  stepDotDone: 'h-[3px] w-8 rounded-full bg-foreground/30 transition-all',
  navStepCaption: 'ml-2 text-[10px] font-medium uppercase tracking-wide text-muted-foreground',
  navButtons: 'flex flex-wrap gap-2',
  // Confirm button row
  confirmRow: 'mt-6 flex justify-center',
} as const;

const ENRICHMENT_AGENT_PILLS: { key: string; label: string }[] = [
  { key: 'web_agent', label: 'Web' },
  { key: 'review_agent', label: 'Reviews' },
  { key: 'search_agent', label: 'Search' },
  { key: 'social_agent', label: 'Social' },
  { key: 'competitor_agent', label: 'Competitor' },
];

const CARDS: { id: string; eyebrow: string; title: string; sub: string }[] = [
  { id: 'snap', eyebrow: 'Company setup', title: 'Company snapshot', sub: 'Basics the rest of Hatch will reference everywhere.' },
  { id: 'product', eyebrow: 'Offer & story', title: 'What you sell', sub: 'What you offer and why it wins over alternatives.' },
  { id: 'icp', eyebrow: 'Buyer context', title: 'Who you sell to', sub: 'Roles, ICP, and the size of company you target.' },
  { id: 'method', eyebrow: 'Sales motion', title: 'How you sell', sub: 'Methodology and the buying scenarios you train against.' },
  { id: 'objections', eyebrow: 'Objections & market', title: 'Objections & challenges', sub: 'Objections to drill and market context to watch.' },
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
        <span className="text-[15px] text-muted-foreground">Not set</span>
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
}: {
  crmHref: string;
  onDocumentExtracted: (text: string) => void;
  disabled?: boolean;
  crmCard: CrmOptionalCardMode;
  hasUploadedDocument: boolean;
}) {
  const reuploadInputRef = useRef<HTMLInputElement | null>(null);
  const [docReuploading, setDocReuploading] = useState(false);
  const [docReuploadError, setDocReuploadError] = useState<string | null>(null);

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
      if (data?.extracted_text) onDocumentExtracted(data.extracted_text);
    },
    [onDocumentExtracted],
  );

  const crmTitle =
    crmCard.kind === 'no_crm'
      ? 'Connect your CRM'
      : crmCard.kind === 'connected_no_analysis'
        ? crmCard.analysisPending
          ? 'CRM analysis in progress'
          : 'Run CRM analysis'
        : 'CRM deal analysis';
  const crmBody =
    crmCard.kind === 'no_crm'
      ? 'Pull live pipeline and deal context into your program.'
      : crmCard.kind === 'connected_no_analysis'
        ? crmCard.analysisPending
          ? "We're analyzing your deals. You can follow progress on the next screen."
          : 'Your CRM is connected. Analyze deals to extract objections and win patterns.'
        : null;

  return (
    <div className="mt-6 w-full">
      <div className="h-px w-full bg-border/50" aria-hidden />
      <p className="mt-5 text-center text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
        Optional add-ons
      </p>
      <p className="mt-1.5 max-w-sm mx-auto text-center text-xs leading-relaxed text-muted-foreground/90">
        Enrich your profile with a CRM and/or a document. Skip for now and add these later.
      </p>

      <div className="mt-5 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:items-stretch sm:gap-4">
        <div className="flex h-full min-h-0 w-full min-w-0 flex-col rounded-2xl border border-border/60 bg-gradient-to-b from-card/90 to-card/50 p-4 text-left shadow-sm sm:p-5">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary ring-1 ring-inset ring-primary/15">
              <Plug2 className="h-5 w-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold leading-snug text-foreground">{crmTitle}</h3>
              {crmBody ? (
                <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground [text-wrap:pretty]">{crmBody}</p>
              ) : null}
            </div>
          </div>

          {crmCard.kind === 'connected_no_analysis' ? (
            <div className="mt-3" role="status">
              <span className="inline-flex items-center gap-2 rounded-full border border-border/60 bg-card/60 px-2.5 py-1 text-[11px] font-medium text-foreground">
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full [background-color:hsl(var(--success))] ring-1 ring-emerald-500/40"
                  aria-hidden
                />
                {PROVIDER_ADDON_LABEL[crmCard.provider]} connected
              </span>
            </div>
          ) : null}

          {crmCard.kind === 'no_crm' ? (
            <ul className="mt-3.5 min-w-0 space-y-2" aria-label="What CRM connection helps with">
              {DNA_OPTIONAL_CRM_BULLETS.map((line) => (
                <li
                  key={line}
                  className="flex gap-2 text-[11px] leading-snug text-muted-foreground [text-wrap:pretty]"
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
          ) : null}

          {crmCard.kind === 'analysis_done' ? (
            <div className="mt-3.5 w-full min-w-0" role="group" aria-label="Analysis summary">
              {(() => {
                const { stats } = crmCard;
                if (stats.objections === 0 && stats.deals === 0) {
                  return null;
                }
                return (
                  <div className="grid grid-cols-2 gap-2 text-center sm:gap-3">
                    <div className="min-w-0 rounded-lg border border-border/50 bg-card/50 px-2.5 py-2">
                      <p className="text-[9px] font-bold uppercase tracking-wide text-muted-foreground">Objections found</p>
                      <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">{stats.objections}</p>
                    </div>
                    <div className="min-w-0 rounded-lg border border-border/50 bg-card/50 px-2.5 py-2">
                      <p className="text-[9px] font-bold uppercase tracking-wide text-muted-foreground">Deals analyzed</p>
                      <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">{stats.deals}</p>
                    </div>
                  </div>
                );
              })()}
            </div>
          ) : null}

          {crmCard.kind === 'analysis_done' ? (
            <p
              className={cn('min-w-0', crmCard.stats.objections === 0 && crmCard.stats.deals === 0 ? 'mt-3.5' : 'mt-2.5')}
              role="status"
              aria-label="Status"
            >
              <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border/60 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-200">
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full [background-color:hsl(var(--success))]"
                  aria-hidden
                />
                Analysis complete
              </span>
            </p>
          ) : null}

          {crmCard.kind === 'no_crm' || crmCard.kind === 'connected_no_analysis' ? (
            <Button
              asChild
              className="mt-5 h-9 w-full rounded-lg text-xs font-medium sm:mt-auto"
              size="sm"
              variant="secondary"
            >
              <Link href={crmHref}>
                {crmCard.kind === 'no_crm'
                  ? 'Open CRM settings'
                  : crmCard.analysisPending
                    ? 'View progress →'
                    : 'Analyze deals →'}
              </Link>
            </Button>
          ) : null}

          {crmCard.kind === 'analysis_done' ? (
            <Button
              asChild
              className="mt-5 h-9 w-full rounded-lg text-xs font-medium sm:mt-auto"
              size="sm"
              variant="secondary"
            >
              <Link href={crmHref}>View analysis →</Link>
            </Button>
          ) : null}
        </div>

        {hasUploadedDocument ? (
          <div className="flex h-full min-h-0 w-full min-w-0 flex-col rounded-2xl border border-border/60 bg-gradient-to-b from-card/90 to-card/50 p-3 shadow-sm sm:p-4">
            <div className="flex min-w-0 items-center gap-2 px-0.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary ring-1 ring-inset ring-primary/15 sm:h-9 sm:w-9">
                <FileUp className="h-[18px] w-[18px]" aria-hidden />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-foreground">Document uploaded</h3>
                <p className="mt-0.5" role="status" aria-label="Extraction status">
                  <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border/60 bg-emerald-500/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-200">
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full [background-color:hsl(var(--success))]"
                      aria-hidden
                    />
                    Extracted
                  </span>
                </p>
              </div>
            </div>
            <p className="mt-2.5 px-0.5 text-[11px] leading-relaxed text-muted-foreground [text-wrap:pretty]">
              We extracted content from your document to enrich your DNA.
            </p>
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
            <Button
              type="button"
              className="mt-auto h-9 w-full rounded-lg text-xs font-medium"
              size="sm"
              variant="secondary"
              disabled={disabled || docReuploading}
              onClick={() => reuploadInputRef.current?.click()}
            >
              {docReuploading ? 'Uploading…' : 'Upload another →'}
            </Button>
          </div>
        ) : (
          <div className="flex h-full min-h-0 w-full min-w-0 flex-col rounded-2xl border border-border/60 bg-gradient-to-b from-card/90 to-card/50 p-3 shadow-sm sm:p-4">
            <div className="flex min-w-0 items-center gap-2 px-0.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary ring-1 ring-inset ring-primary/15 sm:h-9 sm:w-9">
                <FileUp className="h-[18px] w-[18px]" aria-hidden />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-foreground">Add a document</h3>
                <p className="mt-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground/90">
                  Optional
                </p>
              </div>
            </div>
            <p className="mt-2 px-0.5 text-[11px] leading-relaxed text-muted-foreground [text-wrap:pretty]">
              Playbook, one-pager, or doc — we extract text to enrich your DNA.
            </p>
            <div className="mt-2.5 min-h-0 w-full min-w-0 flex-1 sm:mt-3">
              <CompanyDocInput
                layout="cell"
                variant="compact"
                onExtractedText={onDocumentExtracted}
                disabled={disabled}
              />
            </div>
          </div>
        )}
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
  const [active, setActive] = useState(0);
  const [visited, setVisited] = useState<Set<number>>(() => new Set([0]));
  const [editing, setEditing] = useState(false);
  const [enrichStatus, setEnrichStatus] = useState<import('@/features/hatch-admin/api').DnaEnrichmentStatus | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [crmDealAnalysisStatus, setCrmDealAnalysisStatus] = useState<CrmEnrichmentStatusApi | null>(null);

  const [form, setForm] = useState<CompanyDnaInput>({ company_name: '', industry: '', company_size: '', company_one_pager: '', company_description: '', company_website: '', prospect_roles: [], icp_description: '', prospect_company_size_range: '', sales_methodology: '' });
  const [hatch, setHatch] = useState<{ product_description: string; core_value_proposition: string; common_objections: string[]; common_buying_scenarios: string[] }>({ product_description: '', core_value_proposition: '', common_objections: [], common_buying_scenarios: [] });
  const [customMethodologyNotes, setCustomMethodologyNotes] = useState('');
  const [customMethodMix, setCustomMethodMix] = useState<string[]>([]);
  const [docAnalyzing, setDocAnalyzing] = useState(false);
  const [docMsg, setDocMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const [docUploadedLocally, setDocUploadedLocally] = useState(false);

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
  useEffect(() => { setVisited((v) => new Set([...v, active])); }, [active]);

  const orgId = companyDna?.organization_id || (profile?.organization_id as string | undefined) || null;

  useEffect(() => {
    if (!orgId || enrichStatus?.status !== 'pending') return;
    let cancel = false;
    const tick = async () => { const r = await getDnaEnrichmentStatus(orgId); if (cancel) return; if (r.error || !r.data) return; setEnrichStatus(r.data); if (r.data.status === 'complete') { void fetchCompanyDna({ silent: true }); void fetchHatchConfig(); } };
    const interval = setInterval(tick, 3000);
    return () => { cancel = true; clearInterval(interval); };
  }, [orgId, enrichStatus?.status, fetchCompanyDna, fetchHatchConfig]);

  const allCardsVisited = visited.size >= CARDS.length;

  const ai = companyDna?.ai_insights as Record<string, unknown> | null | undefined;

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
    () => docUploadedLocally || hasDocumentAddonComplete(companyDna?.company_one_pager, ai),
    [docUploadedLocally, companyDna?.company_one_pager, ai],
  );

  const handleDocumentExtracted = useCallback(async (text: string) => {
    setDocAnalyzing(true);
    setDocMsg({ text: 'Analyzing your document…', isError: false });
    try {
      const companyName = form.company_name || companyDna?.company_name || '';
      const { data, error } = await analyzeCompany({
        company_name: companyName || 'Company',
        website_url: form.company_website || undefined,
        product_description: hatch.product_description || undefined,
        value_proposition: hatch.core_value_proposition || undefined,
        document_text: text,
      });

      if (error || !data) {
        setDocMsg({ text: error || 'Could not analyze document. Please try again.', isError: true });
        return;
      }

      // Merge AI-extracted fields on top of the current form so we don't lose existing values
      const dnaUpdate: CompanyDnaInput = {
        ...form,
        company_name: companyName || form.company_name,
        ...(data.industry && { industry: data.industry }),
        ...(data.company_description && { company_description: data.company_description }),
        ...(data.icp_description && { icp_description: data.icp_description }),
        ...(data.prospect_roles?.length && { prospect_roles: data.prospect_roles }),
        ...(data.prospect_company_size_range && { prospect_company_size_range: data.prospect_company_size_range }),
        ...(data.sales_methodology && { sales_methodology: data.sales_methodology }),
      };
      setForm(prev => ({ ...prev, ...dnaUpdate }));
      await saveCompanyDna({ ...dnaUpdate, sales_methodology: buildSalesMethodologyForApi(dnaUpdate, customMethodologyNotes, customMethodMix) });

      const hatchPatch: Partial<HatchConfigInput> = {
        ...(data.core_value_proposition && { core_value_proposition: data.core_value_proposition }),
        ...(data.common_objections?.length && { common_objections: data.common_objections }),
      };
      if (Object.keys(hatchPatch).length > 0) {
        setHatch(prev => ({
          ...prev,
          ...(data.core_value_proposition && { core_value_proposition: data.core_value_proposition }),
          ...(data.common_objections?.length && { common_objections: data.common_objections }),
        }));
        await saveHatchConfig(hatchPatch as HatchConfigInput);
      }

      setDocUploadedLocally(true);
      setDocMsg({ text: 'Company DNA updated from document — review the cards below.', isError: false });
      setTimeout(() => setDocMsg(null), 6000);
    } catch {
      setDocMsg({ text: 'Failed to analyze document. Please try again.', isError: true });
    } finally {
      setDocAnalyzing(false);
      void fetchCompanyDna({ silent: true });
      void fetchHatchConfig();
    }
  }, [
    form,
    companyDna?.company_name,
    hatch.product_description,
    hatch.core_value_proposition,
    customMethodologyNotes,
    customMethodMix,
    saveCompanyDna,
    saveHatchConfig,
    fetchCompanyDna,
    fetchHatchConfig,
  ]);

  const startEdit = () => setEditing(true);

  const cancelEdit = useCallback(() => {
    if (companyDna) { const p = parseStoredMethodology(companyDna.sales_methodology); setForm({ company_name: companyDna.company_name || '', industry: companyDna.industry || '', company_size: companyDna.company_size || '', company_one_pager: companyDna.company_one_pager || '', company_description: companyDna.company_description || '', company_website: companyDna.company_website || '', prospect_roles: companyDna.prospect_roles || [], icp_description: companyDna.icp_description || '', prospect_company_size_range: companyDna.prospect_company_size_range || '', sales_methodology: p.sm }); setCustomMethodologyNotes(p.customNotes); setCustomMethodMix(p.customMix); }
    if (hatchConfig) setHatch({ product_description: hatchConfig.product_description || '', core_value_proposition: hatchConfig.core_value_proposition || '', common_objections: (hatchConfig.common_objections as string[]) || [], common_buying_scenarios: (hatchConfig.common_buying_scenarios as string[]) || [] });
    setEditing(false);
  }, [companyDna, hatchConfig]);

  const saveDnaSimplified = useCallback(async () => { return saveCompanyDna({ ...form, sales_methodology: buildSalesMethodologyForApi(form, customMethodologyNotes, customMethodMix) }); }, [form, customMethodologyNotes, customMethodMix, saveCompanyDna]);
  const saveHatchPart = (patch: Partial<HatchConfigInput>) => saveHatchConfig(patch);

  const saveCurrentCard = async (card: number) => {
    clearError();
    if (card === 0) return saveDnaSimplified();
    if (card === 1) { const ok1 = await saveDnaSimplified(); if (!ok1) return false; return saveHatchPart({ product_description: hatch.product_description, core_value_proposition: hatch.core_value_proposition }); }
    if (card === 2) return saveDnaSimplified();
    if (card === 3) { const ok = await saveDnaSimplified(); if (!ok) return false; return saveHatchPart({ common_buying_scenarios: hatch.common_buying_scenarios }); }
    if (card === 4) return saveHatchPart({ common_objections: hatch.common_objections });
    return false;
  };

  const handleSaveCard = async () => { const ok = await saveCurrentCard(active); if (ok) setEditing(false); };

  const handleConfirm = async () => {
    clearError();
    if (!allCardsVisited) return;
    const smFinal = buildSalesMethodologyForApi(form, customMethodologyNotes, customMethodMix);
    const dnaOk = await saveCompanyDna({ ...form, sales_methodology: smFinal });
    const hOk = await saveHatchConfig({ product_description: hatch.product_description, core_value_proposition: hatch.core_value_proposition, common_objections: hatch.common_objections, common_buying_scenarios: hatch.common_buying_scenarios } satisfies HatchConfigInput);
    if (dnaOk && hOk) {
      setSaveSuccess(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (isSetup) {
        router.push(`${paths.crmEnrichment}?dnaSaved=1`);
      } else {
        void fetchCompanyDna({ silent: true });
        void fetchHatchConfig();
      }
    }
  };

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
        {saveSuccess ? (
          <div className={dna.saveSuccess} role="status">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden />
              </span>
              <div>
                <p className="font-medium text-foreground">Saved</p>
                <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
                  Your company DNA is saved. You can keep editing below or continue from here when you&rsquo;re done.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSaveSuccess(false)}
              className="shrink-0 text-xs font-medium text-muted-foreground underline decoration-muted-foreground/50 underline-offset-2 hover:text-foreground"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {/* Page header — centered onboarding style */}
        <p className={dna.eyebrow}>{isSetup ? 'Setup wizard · Company DNA' : 'Hatch admin'}</p>
        <h1 className={dna.title}>Review what we learned</h1>
        <p className={dna.subtitle}>
          {isSetup ? 'AI-enriched from your website, reviews, and market signals' : 'Review what we learned about your company'}
        </p>

        <DnaOptionalBoostCards
          crmHref={paths.crmEnrichment}
          onDocumentExtracted={handleDocumentExtracted}
          disabled={docAnalyzing || saving}
          crmCard={optionalCrmCard}
          hasUploadedDocument={hasUploadedDocument}
        />

        {(docAnalyzing || docMsg) && (
          <div className={cn(
            'mt-3 flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs',
            docMsg?.isError
              ? 'border border-destructive/30 bg-destructive/5 text-destructive'
              : 'border border-border/50 bg-muted/30 text-muted-foreground',
          )}>
            {docAnalyzing && <Loader2 className="h-3 w-3 shrink-0 animate-spin" />}
            <span>{docAnalyzing ? 'Analyzing document…' : docMsg?.text}</span>
          </div>
        )}

        <p className={dna.stepLabel}>Step {active + 1} of {CARDS.length} · {CARDS[active].title}</p>

        {/* Agent source pills */}
        {enrichComplete ? <EnrichmentSourceRow ai={ai} /> : null}

        {/* Card */}
        <div className={dna.card}>
          <p className={dna.cardEyebrow}>{CARDS[active].eyebrow}</p>
          <div className={dna.cardHeader}>
            <div>
              <h2 className={dna.cardTitle}>{CARDS[active].title}</h2>
              <p className={dna.cardSub}>{CARDS[active].sub}</p>
            </div>
            {editing ? null : (
              <button type="button" className={dna.cardEdit} onClick={startEdit}>
                <Pencil className="h-3.5 w-3.5" />Edit
              </button>
            )}
          </div>
          <hr className={dna.cardHeaderRule} />

          <div key={active} className={cn(dna.cardBodyAnimate, 'min-h-0')}>
            {active === 0 && (
              <section className="space-y-0">
                <div className={dna.fieldGrid2}>
                  <div className={dna.fieldCol}>
                    <div className={dna.fieldLabelRow}><span className={dna.label}>Company name</span><ConfidenceBadge level={readFieldConfidence(ai,'company_name')} fieldKey="company_name" ai={ai} /><FieldSourceNote fieldKey="company_name" level={readFieldConfidence(ai,'company_name')} ai={ai} /></div>
                    {editing ? <input className={dna.input} value={form.company_name} onChange={(e) => setForm((f) => ({ ...f, company_name: e.target.value }))} /> : <DisplayValue onAdd={startEdit}>{form.company_name}</DisplayValue>}
                  </div>
                  <div className={dna.fieldCol}>
                    <div className={dna.fieldLabelRow}><span className={dna.label}>Industry</span><ConfidenceBadge level={readFieldConfidence(ai,'industry')} fieldKey="industry" ai={ai} /><FieldSourceNote fieldKey="industry" level={readFieldConfidence(ai,'industry')} ai={ai} /></div>
                    {editing ? (<><input className={dna.input} value={form.industry||''} onChange={(e)=>setForm((f)=>({...f,industry:e.target.value}))} list="hatch-dna-industry"/><datalist id="hatch-dna-industry">{INDUSTRIES.map((i)=><option key={i} value={i}/>)}</datalist></>) : <DisplayValue onAdd={startEdit}>{form.industry||''}</DisplayValue>}
                  </div>
                </div>
                <div className={dna.fieldGrid2}>
                  <div className={dna.fieldCol}>
                    <div className={dna.fieldLabelRow}><span className={dna.label}>Company size</span><ConfidenceBadge level={readFieldConfidence(ai,'company_size')} fieldKey="company_size" ai={ai} /><FieldSourceNote fieldKey="company_size" level={readFieldConfidence(ai,'company_size')} ai={ai} /></div>
                    {editing ? (<select className={dna.select} value={form.company_size||''} onChange={(e)=>setForm((f)=>({...f,company_size:e.target.value}))}><option value="">Select size</option>{COMPANY_SIZES.map((s)=><option key={s} value={s}>{s} employees</option>)}</select>) : <DisplayValue onAdd={startEdit}>{form.company_size?`${form.company_size} employees`:''}</DisplayValue>}
                  </div>
                  <div className={dna.fieldCol}>
                    <div className={dna.fieldLabelRow}><span className={dna.label}>Website</span><ConfidenceBadge level={readFieldConfidence(ai,'company_website')} fieldKey="company_website" ai={ai} /><FieldSourceNote fieldKey="company_website" level={readFieldConfidence(ai,'company_website')} ai={ai} /></div>
                    {editing ? <input className={dna.input} value={form.company_website||''} onChange={(e)=>setForm((f)=>({...f,company_website:e.target.value}))} inputMode="url" placeholder="https://…"/> : <DisplayValue onAdd={startEdit}>{form.company_website||''}</DisplayValue>}
                  </div>
                </div>
                <div className={dna.fieldFull}>
                  <div className={dna.fieldLabelRow}><span className={dna.label}>One-line description</span><ConfidenceBadge level={readFieldConfidence(ai,'company_description')} fieldKey="company_description" ai={ai} /><FieldSourceNote fieldKey="company_description" level={readFieldConfidence(ai,'company_description')} ai={ai} /></div>
                  {editing ? <input className={dna.input} value={form.company_description||''} onChange={(e)=>setForm((f)=>({...f,company_description:e.target.value}))} placeholder="What you do in one line"/> : <DisplayValue onAdd={startEdit}>{form.company_description||''}</DisplayValue>}
                </div>
                {readRecentNewsFromAi(ai).length > 0 ? (
                  <div className="mt-2 border-t border-border pt-4">
                    <p className={dna.subSectionLabel}>Recent news</p>
                    <ul className="mt-2 list-none space-y-2 pl-0">
                      {readRecentNewsFromAi(ai).map((n, i) => (
                        <li key={`${n.title}-${i}`} className="flex gap-2 text-[14px] leading-snug text-foreground">
                          <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-muted-foreground/50" aria-hidden />
                          <span className="min-w-0">{n.url ? <a href={n.url} target="_blank" rel="noopener noreferrer" className="font-medium text-primary hover:underline">{n.title}</a> : <span className="font-medium">{n.title}</span>}{n.summary ? <span className="mt-0.5 block text-xs text-muted-foreground">{n.summary}</span> : null}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </section>
            )}

            {active === 1 && (
              <section>
                <div className={dna.field}><div className={dna.fieldLabelRow}><span className={dna.label}>Product or service</span><ConfidenceBadge level={readFieldConfidence(ai,'product_description')} fieldKey="product_description" ai={ai} /><FieldSourceNote fieldKey="product_description" level={readFieldConfidence(ai,'product_description')} ai={ai} /></div>{editing?<textarea className={dna.textarea} value={hatch.product_description} onChange={(e)=>setHatch((h)=>({...h,product_description:e.target.value}))} rows={4}/>:<DisplayValue onAdd={startEdit}>{hatch.product_description}</DisplayValue>}</div>
                <div className={dna.field}><div className={dna.fieldLabelRow}><span className={dna.label}>Value proposition</span><ConfidenceBadge level={readFieldConfidence(ai,'core_value_proposition')} fieldKey="core_value_proposition" ai={ai} /><FieldSourceNote fieldKey="core_value_proposition" level={readFieldConfidence(ai,'core_value_proposition')} ai={ai} /></div>{editing?<textarea className={dna.textarea} value={hatch.core_value_proposition} onChange={(e)=>setHatch((h)=>({...h,core_value_proposition:e.target.value}))} rows={4}/>:<DisplayValue onAdd={startEdit}>{hatch.core_value_proposition}</DisplayValue>}</div>
                <div className={dna.field}><div className={dna.fieldLabelRow}><span className={dna.label}>Differentiator</span><ConfidenceBadge level={readFieldConfidence(ai,'company_one_pager')} fieldKey="company_one_pager" ai={ai} /><FieldSourceNote fieldKey="company_one_pager" level={readFieldConfidence(ai,'company_one_pager')} ai={ai} /></div>{editing?<textarea className={dna.textarea} value={form.company_one_pager||''} onChange={(e)=>setForm((f)=>({...f,company_one_pager:e.target.value}))} rows={3} placeholder="Why you win"/>:<DisplayValue onAdd={startEdit}>{form.company_one_pager||''}</DisplayValue>}</div>
              </section>
            )}

            {active === 2 && (
              <section>
                <div className={dna.field}>
                  <div className={dna.fieldLabelRow}><span className={dna.label}>Target roles</span><ConfidenceBadge level={readFieldConfidence(ai,'prospect_roles')} fieldKey="prospect_roles" ai={ai} /><FieldSourceNote fieldKey="prospect_roles" level={readFieldConfidence(ai,'prospect_roles')} ai={ai} /></div>
                  {editing ? (<div className={dna.dnaListWrap}><DynamicListInput items={form.prospect_roles||[]} onChange={(r)=>setForm((f)=>({...f,prospect_roles:r}))} placeholder="Add a role (e.g. VP Sales)…" maxItems={10}/></div>) : (<div className={dna.chipRow}>{(form.prospect_roles||[]).length?(form.prospect_roles||[]).map((r)=><span key={r} className={dna.chip}>{r}</span>):(<div className={dna.emptyRow}><span className="text-[15px] text-muted-foreground">Not set</span><button type="button" onClick={startEdit} className={dna.addLink}>+ Add</button></div>)}</div>)}
                </div>
                <div className={dna.fieldGrid2}>
                  <div className={dna.fieldCol}><div className={dna.fieldLabelRow}><span className={dna.label}>ICP description</span><ConfidenceBadge level={readFieldConfidence(ai,'icp_description')} fieldKey="icp_description" ai={ai} /><FieldSourceNote fieldKey="icp_description" level={readFieldConfidence(ai,'icp_description')} ai={ai} /></div>{editing?<textarea className={dna.textarea} value={form.icp_description||''} onChange={(e)=>setForm((f)=>({...f,icp_description:e.target.value}))} rows={4}/>:<DisplayValue onAdd={startEdit}>{form.icp_description||''}</DisplayValue>}</div>
                  <div className={dna.fieldCol}><div className={dna.fieldLabelRow}><span className={dna.label}>Prospect company size</span><ConfidenceBadge level={readFieldConfidence(ai,'prospect_company_size_range')} fieldKey="prospect_company_size_range" ai={ai} /><FieldSourceNote fieldKey="prospect_company_size_range" level={readFieldConfidence(ai,'prospect_company_size_range')} ai={ai} /></div>{editing?(<select className={dna.select} value={form.prospect_company_size_range||''} onChange={(e)=>setForm((f)=>({...f,prospect_company_size_range:e.target.value}))}><option value="">Select</option>{PROSPECT_SIZES.map((s)=><option key={s} value={s}>{s} employees</option>)}</select>):<DisplayValue onAdd={startEdit}>{form.prospect_company_size_range?`${form.prospect_company_size_range} employees`:''}</DisplayValue>}</div>
                </div>
              </section>
            )}

            {active === 3 && (
              <section>
                <div className={dna.field}>
                  <div className={dna.fieldLabelRow}><span className={dna.label}>Sales methodology</span><ConfidenceBadge level={readFieldConfidence(ai,'sales_methodology')} fieldKey="sales_methodology" ai={ai} /><FieldSourceNote fieldKey="sales_methodology" level={readFieldConfidence(ai,'sales_methodology')} ai={ai} /></div>
                  {editing ? (
                    <>
                      <select className={dna.select} value={getMethodologySelectValue(form.sales_methodology)} onChange={(e)=>{const v=e.target.value;if(v==='Custom'){setForm((f)=>({...f,sales_methodology:'Custom'}))}else{setForm((f)=>({...f,sales_methodology:v}))}}}>
                        <option value="">Select</option>{METHODOLOGY_SELECT_VALUES.map((m)=><option key={m} value={m}>{METHODOLOGY_OPTION_LABELS[m]??m}</option>)}
                      </select>
                      {getMethodologySelectValue(form.sales_methodology)==='Custom'?(
                        <div className="mt-3 space-y-2">
                          <div className={dna.fieldLabelRow}><span className={dna.label}>Describe your approach</span><ConfidenceBadge level={readFieldConfidence(ai,'sales_methodology')} fieldKey="sales_methodology" ai={ai} /></div>
                          <textarea className={dna.textarea} value={customMethodologyNotes||getCustomMethodologyDetail(form.sales_methodology)||''} onChange={(e)=>{const v=e.target.value;setCustomMethodologyNotes(v);if(customMethodMix.length>0){setForm((f)=>({...f,sales_methodology:JSON.stringify({type:'custom',description:v,mixed_methods:customMethodMix})}))}else{setForm((f)=>({...f,sales_methodology:buildCustomMethodology(v)}))}}} rows={3}/>
                          <p className={dna.savingHint}>{CUSTOM_METHODOLOGY_MIN_LENGTH}+ characters, or add frameworks you blend below.</p>
                          <div className="flex flex-wrap gap-2">
                            {['SPIN Selling','Challenger','Consultative','MEDDIC','Sandler','Solution Selling','Inbound'].map((name)=>{
                              const on=customMethodMix.includes(name);
                              return <button key={name} type="button" onClick={()=>{const next=on?customMethodMix.filter((x)=>x!==name):[...customMethodMix,name];const line=(customMethodologyNotes||getCustomMethodologyDetail(form.sales_methodology)||'').trim();setCustomMethodMix(next);setForm((f)=>({...f,sales_methodology:JSON.stringify({type:'custom',description:line,mixed_methods:next})}));if(line)setCustomMethodologyNotes(line)}} className={dna.chip} style={{cursor:'pointer'}}>{name}</button>;
                            })}
                          </div>
                        </div>
                      ):null}
                    </>
                  ) : <DisplayValue onAdd={startEdit}>{formatMethodologyForView(form,customMethodologyNotes)}</DisplayValue>}
                </div>
                <div className={dna.field}>
                  <div className={dna.fieldLabelRow}><span className={dna.label}>Common buying scenarios</span><ConfidenceBadge level={readFieldConfidence(ai,'common_buying_scenarios')} fieldKey="common_buying_scenarios" ai={ai} /><FieldSourceNote fieldKey="common_buying_scenarios" level={readFieldConfidence(ai,'common_buying_scenarios')} ai={ai} /></div>
                  {editing?(<div className={dna.dnaListWrap}><DynamicListInput items={hatch.common_buying_scenarios} onChange={(c)=>setHatch((h)=>({...h,common_buying_scenarios:c}))} placeholder="Add a scenario…" maxItems={12}/></div>):(<div className={dna.chipRow}>{hatch.common_buying_scenarios.length?hatch.common_buying_scenarios.map((c)=><span key={c} className={dna.chip}>{c}</span>):(<div className={dna.emptyRow}><span className="text-[15px] text-muted-foreground">Not set</span><button type="button" onClick={startEdit} className={dna.addLink}>+ Add</button></div>)}</div>)}
                </div>
                {readCommunitySentiment(ai)?(<div className="mt-2 border-t border-border pt-4"><p className={dna.subSectionLabel}>Community sentiment</p><p className="mt-1.5 text-[15px] leading-[1.6] text-foreground"><span className="text-muted-foreground">Community sentiment: </span>{readCommunitySentiment(ai)}</p></div>):null}
              </section>
            )}

            {active === 4 && (
              <section>
                <div className={dna.field}>
                  <div className={dna.fieldLabelRow}><span className={dna.label}>Common objections</span><ConfidenceBadge level={readFieldConfidence(ai,'common_objections')} fieldKey="common_objections" ai={ai} /><FieldSourceNote fieldKey="common_objections" level={readFieldConfidence(ai,'common_objections')} ai={ai} /></div>
                  {editing?(<div className={dna.dnaListWrap}><DynamicListInput items={hatch.common_objections} onChange={(c)=>setHatch((h)=>({...h,common_objections:c}))} placeholder="Add an objection…" maxItems={12}/></div>):(<div className={dna.chipRow}>{hatch.common_objections.length?hatch.common_objections.map((c)=><span key={c} className={dna.chip}>{c}</span>):(<div className={dna.emptyRow}><span className="text-[15px] text-muted-foreground">Not set</span><button type="button" onClick={startEdit} className={dna.addLink}>+ Add</button></div>)}</div>)}
                </div>
                {readStringList(ai,'buyer_language').length>0||readStringList(ai,'competitor_mentions').length>0||readStringList(ai,'battle_card_points').length>0?(
                  <div className="mt-2 space-y-0 border-t border-border pt-4">
                    {readStringList(ai,'buyer_language').length>0?(<div className="pb-4"><p className={dna.subSectionLabel}>Buyer language</p><p className="mt-2 flex flex-wrap items-baseline gap-x-0.5 text-[12px] italic leading-relaxed text-foreground/90">{readStringList(ai,'buyer_language').map((s,i)=><span key={`${s}-${i}`} className="inline">{i>0?<span className="mx-1 text-muted-foreground/70 not-italic" aria-hidden>·</span>:null}<span className="text-foreground">&ldquo;{s}&rdquo;</span></span>)}</p></div>):null}
                    {readStringList(ai,'competitor_mentions').length>0?(<div className={cn(readStringList(ai,'buyer_language').length>0&&'border-t border-border pt-4')}><p className={dna.subSectionLabel}>Competitor mentions</p><div className="mt-2 flex flex-wrap gap-1.5">{readStringList(ai,'competitor_mentions').map((c)=><span key={c} className={dna.tinyChip}>{c}</span>)}</div></div>):null}
                    {readStringList(ai,'battle_card_points').length>0?(<div className={cn((readStringList(ai,'buyer_language').length>0||readStringList(ai,'competitor_mentions').length>0)&&'border-t border-border pt-4')}><p className={dna.subSectionLabel}>Battle card points</p><ul className="mt-2 list-outside list-disc space-y-1.5 pl-4 text-[15px] leading-[1.6] text-foreground marker:text-muted-foreground">{readStringList(ai,'battle_card_points').map((b,i)=><li key={i} className="pl-0.5">{b}</li>)}</ul></div>):null}
                  </div>
                ):null}
                <div className={dna.field}>
                  <div className={dna.fieldLabelRow}><span className={dna.label}>Competitive & market notes</span><ConfidenceBadge level={readFieldConfidence(ai,'competitive_landscape_notes')} fieldKey="competitive_landscape_notes" ai={ai} /><FieldSourceNote fieldKey="competitive_landscape_notes" level={readFieldConfidence(ai,'competitive_landscape_notes')} ai={ai} /></div>
                  {(()=>{const comp=competitiveFromInsights(companyDna);return comp?<p className={dna.valueText}>{comp}</p>:(<div className="space-y-1.5"><p className="text-sm text-muted-foreground">When you run AI insight generation, notes can appear here.</p><div className={dna.emptyRow}><span className="text-[15px] text-muted-foreground">Not set</span><button type="button" onClick={startEdit} className={dna.addLink}>+ Add</button></div></div>)})()}
                </div>
              </section>
            )}
          </div>

          {editing && (
            <div className={dna.draftActions}>
              <Button type="button" variant="outline" className="rounded-lg" onClick={cancelEdit}>Cancel</Button>
              <Button type="button" className="rounded-xl shadow-btn-3d" onClick={handleSaveCard} disabled={saving}>{saving?'Saving…':'Save'}</Button>
            </div>
          )}

          {/* Nav row */}
          <div className={dna.navRow}>
            <div className={dna.stepDotsRow} role="img" aria-label={`Step ${active+1} of ${CARDS.length}`}>
              {CARDS.map((_, i) => (
                <span key={i} className={i===active?dna.stepDotActive:visited.has(i)?dna.stepDotDone:dna.stepDot} />
              ))}
              <span className={dna.navStepCaption}>{active+1} of {CARDS.length}</span>
            </div>
            <div className={dna.navButtons}>
              <Button type="button" variant="ghost" size="sm" className="rounded-md" onClick={()=>{setEditing(false);setActive((a)=>Math.max(0,a-1))}} disabled={active===0}>
                <ChevronLeft className="h-4 w-4"/>Previous
              </Button>
              <Button type="button" size="sm" className="h-8 rounded-xl px-3 text-xs shadow-btn-3d" onClick={()=>{setEditing(false);setActive((a)=>Math.min(CARDS.length-1,a+1))}} disabled={active>=CARDS.length-1}>
                Next card<ChevronRight className="h-4 w-4"/>
              </Button>
            </div>
          </div>
        </div>

        {/* Confirm button centered below card */}
        <div className={dna.confirmRow}>
          <Button type="button" size="default" className="h-12 w-full rounded-xl px-8 shadow-btn-3d sm:w-auto" disabled={saving||!allCardsVisited} onClick={handleConfirm}>
            {saving?'Saving…':allCardsVisited?'Confirm & save →':'Review all cards to confirm'}
          </Button>
        </div>
        <p className={cn(dna.savingHint,'mt-2')} aria-live="polite">{saving?'Saving…':' '}</p>
      </div>
    </div>
  );

  return isSetup ? page : <HatchLeadLibraryPageChrome className="bg-transparent">{page}</HatchLeadLibraryPageChrome>;
}