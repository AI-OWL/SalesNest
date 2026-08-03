import {
  analyzeOnboardingCompany,
  extractOnboardingDocument,
  type OnboardingAnalyzeSourcesResult,
} from '@/features/onboarding/onboardingSourcesApi';
import {
  buildProfileEnrichmentPatch,
  type ProfileEnrichmentPatch,
  type ProfileEnrichmentSnapshot,
} from '@/features/onboarding/companyDnaEnrichment';

function withUrlHost(url: string): string {
  const t = url.trim();
  if (!t) return '';
  return /^https?:\/\//i.test(t) ? t : `https://${t}`;
}

export type AnalyzeOnboardingSourcesInput = {
  website: string;
  linkedUrls: string[];
  docFiles: { id: string; file: File }[];
  extraNotes: string;
  companyName?: string;
  snapshot?: Partial<ProfileEnrichmentSnapshot>;
};

export type AnalyzeOnboardingSourcesResult = {
  ok: boolean;
  errorMessage: string | null;
  enrichment: Record<string, unknown>;
  patch: ProfileEnrichmentPatch;
  mergedPitch: string;
  mergedContextNotes: string;
  analyzeData: OnboardingAnalyzeSourcesResult | null;
};

export async function analyzeOnboardingSources(
  input: AnalyzeOnboardingSourcesInput,
): Promise<AnalyzeOnboardingSourcesResult> {
  const docParts: string[] = [];
  const documentExcerpts: { filename: string; excerpt: string; char_count: number }[] = [];

  for (const row of input.docFiles) {
    // The legacy enrichment endpoint only reads PDF/DOCX. Richer formats (PPTX/XLSX/HTML/
    // images) are handled by the RAG ingest pipeline (Docling), so skip them here instead
    // of failing the whole analyze step.
    if (!/\.(pdf|docx)$/i.test(row.file.name)) {
      continue;
    }
    const { data, error } = await extractOnboardingDocument(row.file);
    if (error || !data?.text) {
      return {
        ok: false,
        errorMessage: error ?? `Could not read ${row.file.name}. Try another PDF or DOCX.`,
        enrichment: { document_excerpts: documentExcerpts, sources_analyzed: false },
        patch: {},
        mergedPitch: '',
        mergedContextNotes: input.extraNotes.trim(),
        analyzeData: null,
      };
    }
    documentExcerpts.push({
      filename: row.file.name,
      excerpt: data.text.slice(0, 8000),
      char_count: data.char_count ?? data.text.length,
    });
    docParts.push(`--- ${row.file.name} ---\n${data.text}`);
  }

  const docBundle = docParts.join('\n\n').slice(0, 120_000);
  const site = withUrlHost(input.website.trim());
  const additionalUrls = input.linkedUrls.map((u) => withUrlHost(u)).filter(Boolean);
  const name = (input.companyName ?? '').trim() || 'Company';
  const productDescription = input.extraNotes.trim() || undefined;

  const baseEnrichment: Record<string, unknown> = {
    document_excerpts: documentExcerpts,
    merged_context_notes: input.extraNotes.trim(),
    sources_analyzed: false,
    linked_urls: additionalUrls,
  };

  const { data, error } = await analyzeOnboardingCompany({
    company_name: name,
    website_url: site || undefined,
    additional_urls: additionalUrls.length ? additionalUrls : undefined,
    product_description: productDescription,
    document_text: docBundle || undefined,
  });

  if (error || !data) {
    return {
      ok: true,
      errorMessage: error ?? 'Could not analyze sources , you can still continue and type answers manually.',
      enrichment: baseEnrichment,
      patch: {},
      mergedPitch: '',
      mergedContextNotes: input.extraNotes.trim(),
      analyzeData: null,
    };
  }

  const snapshot: ProfileEnrichmentSnapshot = {
    companyName: name,
    verticalId: input.snapshot?.verticalId ?? '',
    customVertical: input.snapshot?.customVertical ?? '',
    industrySubvertical: input.snapshot?.industrySubvertical ?? '',
    companyStage: input.snapshot?.companyStage ?? '',
    whatSelling: input.snapshot?.whatSelling ?? '',
    geography: input.snapshot?.geography ?? '',
    headcountTotal: input.snapshot?.headcountTotal ?? '',
  };

  const patch = buildProfileEnrichmentPatch(data, snapshot);
  const pitch = [data.core_value_proposition, data.company_description].filter(Boolean).join(' , ');
  const mergedPitch = (patch.whatSelling ?? (pitch ? pitch.slice(0, 7800) : '')).trim();

  const icp = [data.icp_description, (data.prospect_roles || []).join(', ')].filter(Boolean).join('\n');
  const mergedContextNotes = (
    input.extraNotes.trim() ||
    (icp ? icp.trim().slice(0, 8000) : '')
  ).trim();

  const scrapedUrlExcerpts = Array.isArray(data.scraped_url_excerpts) ? data.scraped_url_excerpts : [];

  const enrichment: Record<string, unknown> = {
    ...baseEnrichment,
    merged_context_notes: mergedContextNotes,
    merged_pitch_for_store: mergedPitch,
    sources_analyzed: true,
    scraped_url_excerpts: scrapedUrlExcerpts,
    sources_used: data.sources_used ?? [],
    ai_analysis: {
      industry: data.industry,
      company_description: data.company_description,
      icp_description: data.icp_description,
      prospect_roles: data.prospect_roles,
      core_value_proposition: data.core_value_proposition,
      website_scraped: data.website_scraped,
      common_objections: data.common_objections,
      analyst_snapshot: data.analyst_snapshot,
      competitive_context: data.competitive_context,
      market_signals: data.market_signals,
      org_culture_ethics: data.org_culture_ethics,
      gaps_and_risks: data.gaps_and_risks,
    },
  };

  return {
    ok: true,
    errorMessage: null,
    enrichment,
    patch,
    mergedPitch,
    mergedContextNotes,
    analyzeData: data,
  };
}

export function analyzeSuccessMessage(enrichment: Record<string, unknown>): string {
  const ai = enrichment.ai_analysis as { website_scraped?: boolean } | undefined;
  const urlCount = Array.isArray(enrichment.scraped_url_excerpts)
    ? enrichment.scraped_url_excerpts.length
    : 0;
  const docCount = Array.isArray(enrichment.document_excerpts)
    ? enrichment.document_excerpts.length
    : 0;

  if (enrichment.sources_analyzed !== true) {
    return 'Saved your sources , continue and we will still suggest answers when we can.';
  }

  const parts: string[] = [];
  if (urlCount > 0) parts.push(`${urlCount} URL${urlCount === 1 ? '' : 's'} read`);
  if (docCount > 0) parts.push(`${docCount} document${docCount === 1 ? '' : 's'} parsed`);
  const detail = parts.length ? ` (${parts.join(', ')})` : '';

  return ai?.website_scraped
    ? `Sources analyzed${detail} , suggested answers are ready for the next steps.`
    : `Profile hints loaded from your sources${detail} , edit any suggestion that looks off.`;
}
