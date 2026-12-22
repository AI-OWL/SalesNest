import type { RagAutofillField, RagAutofillMap } from '@/features/onboarding/rag/onboardingRagApi';
import { getRagAutofillMap, getRagJobStatus } from '@/features/onboarding/rag/onboardingRagApi';
import { getOnboardingRagSessionId } from '@/features/onboarding/rag/onboardingRagSession';
import type { SectionUploadFiles, SectionUploadNotes } from '@/features/onboarding/TeamDocumentUploadStep';
import { TEAM_DOCUMENT_UPLOAD_SECTIONS } from '@/features/onboarding/teamDocumentUploadSections';
import type { CompleteTeamPayload } from '@/lib/onboardingComplete';
import { completeTeamOnboarding, saveTeamOnboardingDraft, teamCompleteRedirectPath } from '@/lib/onboardingComplete';
import { pickBestOrgDisplayName } from '@/lib/orgNewHireCourseTitle';
import { uploadCompanyDocument } from '@/features/hatch-admin/api';

type SubmitStoreSnapshot = {
  organizationName: string;
  industry: string;
  whatSelling: string;
  teamSize: number | null;
  teamCompanyWebsite: string;
  teamExtraNotes: string;
};

function extractDomainFromEmail(email: string): string | null {
  const at = email.lastIndexOf('@');
  if (at < 0) return null;
  const domain = email.slice(at + 1).trim().toLowerCase();
  return domain || null;
}

function companyGuessFromDomain(domain: string): string {
  const base = domain.split('.')[0] ?? domain;
  return base
    .split(/[-_]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function isPersonalDomain(domain: string): boolean {
  const personal = new Set([
    'gmail.com',
    'yahoo.com',
    'hotmail.com',
    'outlook.com',
    'icloud.com',
    'proton.me',
    'protonmail.com',
    'aol.com',
    'live.com',
    'me.com',
  ]);
  return personal.has(domain);
}

export function flattenSectionFiles(sectionFiles: SectionUploadFiles): File[] {
  const out: File[] = [];
  for (const section of TEAM_DOCUMENT_UPLOAD_SECTIONS) {
    for (const row of sectionFiles[section.id] ?? []) {
      if (row.file) out.push(row.file);
    }
  }
  return out;
}

export function buildIngestNotes(
  sectionFiles: SectionUploadFiles,
  sectionNotes: SectionUploadNotes,
): string {
  const lines: string[] = [];
  for (const section of TEAM_DOCUMENT_UPLOAD_SECTIONS) {
    const rows = sectionFiles[section.id] ?? [];
    const sectionNote = (sectionNotes[section.id] ?? '').trim();
    if (!rows.length && !sectionNote) continue;

    const parts: string[] = [];
    if (rows.length) {
      parts.push(
        `Files:\n${rows.map((r) => `- ${r.file?.name ?? r.priorUpload?.filename ?? 'Document'}`).join('\n')}`,
      );
    }
    if (sectionNote) {
      parts.push(`Notes:\n${sectionNote}`);
    }
    lines.push(`${section.label}:\n${parts.join('\n\n')}`);
  }
  return lines.join('\n\n');
}

export function combineSectionNotes(sectionNotes: SectionUploadNotes): string {
  return TEAM_DOCUMENT_UPLOAD_SECTIONS.map((section) => {
    const note = (sectionNotes[section.id] ?? '').trim();
    if (!note) return '';
    return `${section.label}:\n${note}`;
  })
    .filter(Boolean)
    .join('\n\n');
}

export function fieldText(fields: Record<string, RagAutofillField>, key: string): string {
  const f = fields[key];
  if (!f?.value || f.autofill === 'conflict') return '';
  if (Array.isArray(f.value)) return f.value.filter(Boolean).join('\n');
  return String(f.value).trim();
}

function pickOrgName(
  fields: Record<string, RagAutofillField>,
  store: Pick<SubmitStoreSnapshot, 'organizationName'>,
  email?: string | null,
): string {
  const fromRag =
    fieldText(fields, 'company_setup.organization_name') ||
    fieldText(fields, 'company_setup.organization_name_detail');
  const fromStore = (store.organizationName || '').trim();
  const best = pickBestOrgDisplayName([fromStore, fromRag]);
  if (best) return best.slice(0, 255);
  const domain = email ? extractDomainFromEmail(email) : null;
  if (domain && !isPersonalDomain(domain)) return companyGuessFromDomain(domain);
  return 'My Company';
}

function pickIndustry(
  fields: Record<string, RagAutofillField>,
  store: Pick<SubmitStoreSnapshot, 'industry'>,
  sectionNotes?: SectionUploadNotes,
): string {
  const fromRag =
    fieldText(fields, 'company_setup.industry_description') ||
    fieldText(fields, 'company_setup.industry_detail') ||
    fieldText(fields, 'company_setup.market_niche');
  const fromNotes = (sectionNotes?.company ?? '').trim();
  const fromStore = (store.industry || '').trim();
  return (fromRag || fromNotes || fromStore || 'General').slice(0, 500);
}

function buildWhatSelling(
  fields: Record<string, RagAutofillField>,
  store: Pick<SubmitStoreSnapshot, 'whatSelling' | 'teamExtraNotes'>,
  extraNotes: string,
): string {
  const pitch =
    fieldText(fields, 'products.one_line_pitch') ||
    fieldText(fields, 'products.core_product_service') ||
    (store.whatSelling || '').trim();
  let ws = pitch || 'Product or service (to be refined from uploaded documents)';
  const notes = (extraNotes || store.teamExtraNotes || '').trim();
  if (notes) ws = `${ws}\n\n---\nContext:\n${notes}`;
  return ws;
}

function blocksFromRagFields(fields: Record<string, RagAutofillField>) {
  const what_you_sell_block: Record<string, unknown> = {};
  const pitch = fieldText(fields, 'products.one_line_pitch');
  const core = fieldText(fields, 'products.core_product_service');
  const features = fieldText(fields, 'products.key_features_or_differentiators');
  const economics = fieldText(fields, 'products.deal_economics');
  const competitors = fieldText(fields, 'products.top_competitors');
  const pricing = fieldText(fields, 'products.pricing_model');
  if (pitch) what_you_sell_block.one_line_pitch = pitch;
  if (core) what_you_sell_block.core_product = core;
  if (features) what_you_sell_block.key_features = features;
  if (economics) what_you_sell_block.deal_economics = economics;
  if (competitors) what_you_sell_block.top_competitors = competitors;
  if (pricing) what_you_sell_block.pricing_model = pricing;

  const icp_block: Record<string, unknown> = {};
  const icp = fieldText(fields, 'icp.ideal_customer_profile');
  const persona = fieldText(fields, 'icp.primary_buyer_persona');
  const role = fieldText(fields, 'icp.primary_buyer_role');
  const pains = fieldText(fields, 'icp.pain_points');
  const objections = fieldText(fields, 'icp.common_objections');
  const triggers = fieldText(fields, 'icp.trigger_events');
  if (icp) icp_block.ideal_customer_profile = icp;
  if (persona) icp_block.primary_buyer_persona = persona;
  if (role) icp_block.primary_buyer_role = role;
  if (pains) icp_block.pain_points = pains;
  if (objections) icp_block.common_objections = objections;
  if (triggers) icp_block.trigger_events = triggers;

  const sales_team_block: Record<string, unknown> = {};
  const structure = fieldText(fields, 'sales_team.team_structure');
  const geography = fieldText(fields, 'sales_team.geography');
  if (structure) sales_team_block.team_structure = structure;
  if (geography) sales_team_block.geography_markets = geography;

  const sales_process_block: Record<string, unknown> = {};
  const motion = fieldText(fields, 'sales_process.sales_motion');
  const scripts = fieldText(fields, 'sales_process.scripts_and_closing');
  const acv = fieldText(fields, 'sales_process.acv_deal_size');
  const cycle = fieldText(fields, 'sales_process.sales_cycle_length');
  if (motion) sales_process_block.sales_motion = motion;
  if (scripts) sales_process_block.scripts_and_closing = scripts;
  if (acv) {
    sales_process_block.acv_deal_size = acv;
    what_you_sell_block.acv_deal_size = acv;
  }
  if (cycle) {
    sales_process_block.sales_cycle_length = cycle;
    what_you_sell_block.sales_cycle_length = cycle;
  }
  if (economics && !what_you_sell_block.pricing_model) {
    what_you_sell_block.pricing_model = economics;
  }

  const great_looks_block: Record<string, unknown> = {};
  const top = fieldText(fields, 'training.top_performer_description');
  const metrics = fieldText(fields, 'training.key_metrics');
  const failures = fieldText(fields, 'training.new_hire_failure_reasons');
  if (top) great_looks_block.top_performer_description = top;
  if (metrics) great_looks_block.key_metrics = metrics;
  if (failures) great_looks_block.new_hire_failure_reasons = failures;

  const culture_block: Record<string, unknown> = {};
  const values = fieldText(fields, 'communication.core_values');
  const pride = fieldText(fields, 'communication.day_one_pride');
  const offLimits = fieldText(fields, 'communication.off_limits_topics');
  if (values) culture_block.core_values = values;
  if (pride) culture_block.day_one_pride = pride;
  if (offLimits) culture_block.off_limits = offLimits;

  return {
    what_you_sell_block: Object.keys(what_you_sell_block).length ? what_you_sell_block : undefined,
    icp_block: Object.keys(icp_block).length ? icp_block : undefined,
    sales_team_block: Object.keys(sales_team_block).length ? sales_team_block : undefined,
    sales_process_block: Object.keys(sales_process_block).length ? sales_process_block : undefined,
    great_looks_block: Object.keys(great_looks_block).length ? great_looks_block : undefined,
    culture_block: Object.keys(culture_block).length ? culture_block : undefined,
  };
}

/** Merge per-tab user notes into structured blocks when RAG did not fill a field. */
function mergeSectionNotesIntoBlocks(
  blocks: ReturnType<typeof blocksFromRagFields>,
  sectionNotes: SectionUploadNotes,
): ReturnType<typeof blocksFromRagFields> {
  const setBlock = <K extends keyof ReturnType<typeof blocksFromRagFields>>(
    key: K,
    patch: Record<string, unknown>,
  ) => {
    const cur = (blocks[key] ?? {}) as Record<string, unknown>;
    const next = { ...cur };
    for (const [k, v] of Object.entries(patch)) {
      if (!next[k] && typeof v === 'string' && v.trim()) next[k] = v.trim();
    }
    if (Object.keys(next).length) {
      (blocks as Record<string, unknown>)[key] = next;
    }
  };

  const company = (sectionNotes.company ?? '').trim();
  const product = (sectionNotes.product ?? '').trim();
  const icp = (sectionNotes.icp ?? '').trim();
  const objections = (sectionNotes.objections ?? '').trim();
  const salesProcess = (sectionNotes['sales-process'] ?? '').trim();
  const teamCulture = (sectionNotes['team-culture'] ?? '').trim();

  if (company) {
    // Industry / market niche handled via company_identity + pickIndustry
  }
  if (product) {
    setBlock('what_you_sell_block', {
      core_product: product,
      key_features: product,
      pricing_model: product,
      deal_economics: product,
    });
  }
  if (icp) {
    setBlock('icp_block', {
      ideal_customer_profile: icp,
      primary_buyer_persona: icp,
      primary_buyer_role: icp,
      pain_points: icp,
    });
  }
  if (objections) {
    setBlock('icp_block', { common_objections: objections });
    setBlock('what_you_sell_block', { top_competitors: objections });
  }
  if (salesProcess) {
    setBlock('sales_process_block', {
      sales_motion: salesProcess,
      scripts_and_closing: salesProcess,
      acv_deal_size: salesProcess,
      sales_cycle_length: salesProcess,
    });
    setBlock('what_you_sell_block', {
      acv_deal_size: salesProcess,
      sales_cycle_length: salesProcess,
      pricing_model: salesProcess,
    });
  }
  if (teamCulture) {
    setBlock('great_looks_block', { top_performer_description: teamCulture });
    setBlock('culture_block', { core_values: teamCulture, day_one_pride: teamCulture });
  }

  return blocks;
}

export function buildSimplifiedTeamPayload(input: {
  store: SubmitStoreSnapshot;
  sectionFiles: SectionUploadFiles;
  sectionNotes: SectionUploadNotes;
  ragMap?: RagAutofillMap | null;
  email?: string | null;
  ragSessionId?: string | null;
}): CompleteTeamPayload {
  const fields = input.ragMap?.fields ?? {};
  const teamSize = input.store.teamSize && input.store.teamSize >= 1 ? input.store.teamSize : 10;
  const combinedNotes = combineSectionNotes(input.sectionNotes);
  const ragNotes = fieldText(fields, 'company_setup.additional_notes');
  const closing = [combinedNotes.trim(), ragNotes].filter(Boolean).join('\n\n');

  const company_identity: Record<string, unknown> = {
    simplified_onboarding: true,
    upload_sections: TEAM_DOCUMENT_UPLOAD_SECTIONS.map((section) => {
      const sectionNote = (input.sectionNotes[section.id] ?? '').trim();
      return {
        section_id: section.id,
        label: section.label,
        files: (input.sectionFiles[section.id] ?? []).map(
          (r) => r.file?.name ?? r.priorUpload?.filename ?? 'Document',
        ),
        ...(sectionNote ? { section_notes: sectionNote } : {}),
      };
    }),
    context_notes: closing || undefined,
    source_document_names: flattenSectionFiles(input.sectionFiles).map((f) => f.name),
  };

  const marketNiche =
    fieldText(fields, 'company_setup.market_niche') ||
    fieldText(fields, 'company_setup.market_niche_detail') ||
    (input.sectionNotes.company ?? '').trim();
  if (marketNiche) {
    company_identity.market_niche = marketNiche.slice(0, 2000);
  }
  const industryDetail = fieldText(fields, 'company_setup.industry_detail');
  if (industryDetail) {
    company_identity.industry_detail = industryDetail.slice(0, 2000);
  }

  const blocks = mergeSectionNotesIntoBlocks(blocksFromRagFields(fields), input.sectionNotes);
  const website = (input.store.teamCompanyWebsite || '').trim();
  const orgName = pickOrgName(fields, input.store, input.email);

  return {
    organization_name: orgName,
    industry: pickIndustry(fields, input.store, input.sectionNotes),
    what_selling: buildWhatSelling(fields, input.store, combinedNotes),
    team_size: teamSize,
    lead_acquisition_methods: ['Outbound Prospecting'],
    connection_method: 'manual',
    team_comparison_enabled: false,
    hatch_enabled: true,
    ...(website ? { company_website: website } : {}),
    company_identity: {
      ...company_identity,
      organization_name: orgName,
    },
    ...blocks,
    ...(closing ? { onboarding_closing_notes: closing.slice(0, 8000) } : {}),
    ...(input.ragSessionId ? { rag_session_id: input.ragSessionId } : {}),
  };
}

const TERMINAL_JOB = new Set(['completed', 'failed']);

export async function waitForRagAutofill(
  jobId: string,
  sessionId: string,
  opts?: {
    timeoutMs?: number;
    pollMs?: number;
    /** Return as soon as the map is useful — do not wait for every RAG group. */
    isReady?: (map: RagAutofillMap) => boolean;
  },
): Promise<RagAutofillMap | null> {
  const timeoutMs = opts?.timeoutMs ?? 180_000;
  const pollMs = opts?.pollMs ?? 2500;
  const started = Date.now();

  while (Date.now() - started < timeoutMs) {
    const [job, map] = await Promise.all([
      getRagJobStatus(jobId),
      getRagAutofillMap(sessionId),
    ]);
    if (job?.status === 'failed') return map;
    if (map?.status === 'failed') return map;
    if (map && opts?.isReady?.(map)) return map;
    if (job && TERMINAL_JOB.has(job.status)) {
      if (map?.status === 'completed') {
        return map;
      }
      const latest = await getRagAutofillMap(sessionId);
      if (
        latest?.status === 'completed' ||
        latest?.status === 'failed' ||
        (latest && opts?.isReady?.(latest))
      ) {
        return latest ?? map;
      }
    }
    await new Promise((r) => setTimeout(r, pollMs));
  }
  const timedOut = await getRagAutofillMap(sessionId);
  // A partial map is not ready to save. Returning it made complete-team persist
  // empty answers and the next screen re-asked questions the PDF already covered.
  if (timedOut?.status === 'completed' || timedOut?.status === 'failed') return timedOut;
  if (timedOut && opts?.isReady?.(timedOut)) return timedOut;
  return null;
}

export type SimplifiedTeamSubmitResult = {
  redirectPath: string;
  organizationId: string;
  organizationName: string;
};

export async function submitSimplifiedTeamOnboarding(input: {
  store: SubmitStoreSnapshot;
  sectionFiles: SectionUploadFiles;
  sectionNotes: SectionUploadNotes;
  email?: string | null;
  ragJobId?: string | null;
  ragSessionId?: string | null;
  /** When set (e.g. after waitForRagAutofill), used to populate complete-team payload. */
  ragMap?: RagAutofillMap | null;
  targetOrganizationId?: string;
}): Promise<SimplifiedTeamSubmitResult> {
  const sessionId = input.ragSessionId || getOnboardingRagSessionId();
  let ragMap: RagAutofillMap | null = null;
  if (input.ragMap !== undefined) {
    ragMap = input.ragMap;
  } else if (!input.ragJobId) {
    ragMap = await getRagAutofillMap(sessionId);
  }

  const payload = buildSimplifiedTeamPayload({
    store: input.store,
    sectionFiles: input.sectionFiles,
    sectionNotes: input.sectionNotes,
    ragMap,
    email: input.email,
    ragSessionId: sessionId,
  });
  if (input.targetOrganizationId) {
    payload.target_organization_id = input.targetOrganizationId;
  }

  const blocks = blocksFromRagFields(ragMap?.fields ?? {});
  try {
    await saveTeamOnboardingDraft({
      company_identity: payload.company_identity,
      onboarding_closing_notes: payload.onboarding_closing_notes,
      ...blocks,
      flow_progress: { team_flow_step: 8 },
    });
  } catch {
    /* draft is best-effort before org exists */
  }

  const result = await completeTeamOnboarding(payload);

  const files = flattenSectionFiles(input.sectionFiles);
  for (const file of files) {
    void uploadCompanyDocument(file).then(({ error }) => {
      if (error) console.warn('Document upload after onboarding', error);
    });
  }

  let redirectPath = teamCompleteRedirectPath(result);
  if (
    redirectPath === '/hatch/dashboard' ||
    redirectPath === '/home' ||
    redirectPath === '/workspace' ||
    redirectPath === '/companydna'
  ) {
    redirectPath = '/library/create?cohort=new_hire&from=onboarding';
  }

  return {
    redirectPath,
    organizationId: result.organization_id,
    organizationName: payload.organization_name,
  };
}
