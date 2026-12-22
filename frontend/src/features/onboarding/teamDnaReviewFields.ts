import type { CompanyDnaWire, ObjectionItem } from '@/types/companyDna';
import type { RagGapReport } from '@/features/onboarding/rag/onboardingRagApi';
import {
  TEAM_DOCUMENT_UPLOAD_SECTIONS,
  type TeamDocumentUploadSection,
  type TeamDocumentUploadSectionId,
} from '@/features/onboarding/teamDocumentUploadSections';

export const DNA_REVIEW_COMPLETENESS_THRESHOLD = 80;

export type DnaReviewFieldDef = {
  id: string;
  label: string;
  /** Full question shown in the review Q&A UI. */
  question: string;
  /** Matches a document upload tab from team onboarding. */
  uploadSectionId: TeamDocumentUploadSectionId;
  sectionTitle: string;
  /** Human labels from gap_report.missing_fields that flag this row. */
  gapLabels: string[];
  /** onboarding_rag field registry keys whose extraction feeds this row (freshness tags). */
  ragFieldKeys: string[];
  multiline?: boolean;
  placeholder?: string;
};

export type DnaReviewValues = Record<string, string>;

function s(v: unknown): string {
  if (v == null) return '';
  if (Array.isArray(v)) return v.filter(Boolean).join('\n');
  return String(v).trim();
}

function blockText(block: unknown, key: string): string {
  if (!block || typeof block !== 'object' || Array.isArray(block)) return '';
  return s((block as Record<string, unknown>)[key]);
}

function linesFromList(items: unknown): string {
  if (!Array.isArray(items)) return '';
  return items
    .map((item) => {
      if (typeof item === 'string') return item.trim();
      if (item && typeof item === 'object' && 'text' in item) {
        return s((item as { text?: unknown }).text);
      }
      if (item && typeof item === 'object' && 'name' in item) {
        return s((item as { name?: unknown }).name);
      }
      return '';
    })
    .filter(Boolean)
    .join('\n');
}

export const DNA_REVIEW_FIELD_DEFS: DnaReviewFieldDef[] = [
  {
    id: 'company_name',
    label: 'Company name',
    question: 'What is your company name?',
    uploadSectionId: 'company',
    sectionTitle: 'Company',
    gapLabels: ['Company name'],
    ragFieldKeys: ['company_setup.organization_name'],
    placeholder: 'Your organization name',
  },
  {
    id: 'industry',
    label: 'Industry',
    question: 'What industry are you in?',
    uploadSectionId: 'company',
    sectionTitle: 'Company',
    gapLabels: ['Industry'],
    ragFieldKeys: ['company_setup.industry_description', 'company_setup.industry_detail'],
    placeholder: 'Industry or vertical',
  },
  {
    id: 'market_niche',
    label: 'Market niche',
    question: 'What is your market niche or specialisation?',
    uploadSectionId: 'company',
    sectionTitle: 'Company',
    gapLabels: ['Market niche'],
    ragFieldKeys: ['company_setup.market_niche', 'company_setup.market_niche_detail'],
    placeholder: 'Specific niche or segment you serve',
  },
  {
    id: 'product_description',
    label: 'Products & Services',
    question: 'What does your company sell?',
    uploadSectionId: 'product',
    sectionTitle: 'Products & Services',
    gapLabels: ['Core product or service', 'One-line pitch'],
    ragFieldKeys: ['products.core_product_service', 'products.one_line_pitch'],
    multiline: true,
    placeholder: 'What you sell and how you describe it',
  },
  {
    id: 'key_features',
    label: 'Key features or differentiators',
    question: 'What are the key features or differentiators?',
    uploadSectionId: 'product',
    sectionTitle: 'Products & Services',
    gapLabels: ['Key features or differentiators'],
    ragFieldKeys: ['products.key_features_or_differentiators'],
    multiline: true,
    placeholder: 'What makes your offer distinct',
  },
  {
    id: 'pricing_context',
    label: 'Pricing & deal economics',
    question: 'What does your pricing look like?',
    uploadSectionId: 'product',
    sectionTitle: 'Products & Services',
    gapLabels: ['Pricing & deal economics'],
    ragFieldKeys: ['products.deal_economics', 'products.pricing_model', 'sales_process.acv_deal_size'],
    multiline: true,
    placeholder: 'Pricing model, ACV, contract terms',
  },
  {
    id: 'icp_description',
    label: 'Ideal prospect profile',
    question: 'Who is your ideal prospect?',
    uploadSectionId: 'icp',
    sectionTitle: 'Prospects',
    gapLabels: ['Ideal customer profile'],
    ragFieldKeys: ['icp.ideal_customer_profile'],
    multiline: true,
    placeholder: 'Who you sell to',
  },
  {
    id: 'buyer_role',
    label: 'Primary prospect',
    question: 'Who is the primary prospect?',
    uploadSectionId: 'icp',
    sectionTitle: 'Prospects',
    gapLabels: ['Primary buyer persona'],
    ragFieldKeys: ['icp.primary_buyer_persona', 'icp.primary_buyer_role'],
    placeholder: 'Title, role, or department',
  },
  {
    id: 'pain_points',
    label: 'Prospect pain points',
    question: "What are your prospects' biggest pain points?",
    uploadSectionId: 'icp',
    sectionTitle: 'Prospects',
    gapLabels: ['Customer pain points'],
    ragFieldKeys: ['icp.pain_points'],
    multiline: true,
    placeholder: 'Problems your buyers face',
  },
  {
    id: 'objections',
    label: 'Common objections',
    question: 'What are the most common objections you hear?',
    uploadSectionId: 'objections',
    sectionTitle: 'Objections',
    gapLabels: ['Common objections'],
    ragFieldKeys: ['icp.common_objections'],
    multiline: true,
    placeholder: 'One objection per line',
  },
  {
    id: 'competitors',
    label: 'Top competitors',
    question: 'Who are your top competitors?',
    uploadSectionId: 'objections',
    sectionTitle: 'Objections',
    gapLabels: ['Top competitors'],
    ragFieldKeys: ['products.top_competitors'],
    multiline: true,
    placeholder: 'One competitor per line',
  },
  {
    id: 'sales_motion',
    label: 'Sales motion',
    question: 'What is your sales motion?',
    uploadSectionId: 'sales-process',
    sectionTitle: 'Sales Process',
    gapLabels: ['Sales motion'],
    ragFieldKeys: ['sales_process.sales_motion', 'sales_process.sales_cycle_length'],
    multiline: true,
    placeholder: 'How your team sells (inbound, outbound, PLG, etc.)',
  },
  {
    id: 'scripts_closing',
    label: 'Scripts & closing approach',
    question: 'What are your sales scripts or closing techniques?',
    uploadSectionId: 'sales-process',
    sectionTitle: 'Sales Process',
    gapLabels: ['Sales scripts and closing'],
    ragFieldKeys: ['sales_process.scripts_and_closing'],
    multiline: true,
    placeholder: 'Talk tracks, discovery, closing steps',
  },
  {
    id: 'top_performer',
    label: 'Top performer profile',
    question: 'What does your top performer look like?',
    uploadSectionId: 'team-culture',
    sectionTitle: 'Team & culture',
    gapLabels: ['Top performer profile'],
    ragFieldKeys: ['training.top_performer_description'],
    multiline: true,
    placeholder: 'What great looks like on your team',
  },
  {
    id: 'core_values',
    label: 'Core values',
    question: 'What are your core values or culture principles?',
    uploadSectionId: 'team-culture',
    sectionTitle: 'Team & culture',
    gapLabels: ['Core values', 'Day-one culture message'],
    ragFieldKeys: ['communication.core_values', 'communication.day_one_pride'],
    multiline: true,
    placeholder: 'Values and culture signals',
  },
  {
    id: 'additional_notes',
    label: 'Additional notes',
    question: 'Is there anything else we should know about your business?',
    uploadSectionId: 'anything-else',
    sectionTitle: 'Anything else',
    gapLabels: [],
    ragFieldKeys: ['company_setup.additional_notes'],
    multiline: true,
    placeholder: 'Extra context from your optional uploads or notes',
  },
];

function blockFrom(
  onboardingData: Record<string, unknown> | null | undefined,
  dna: CompanyDnaWire | null,
  key: string,
): unknown {
  const fromProfile = onboardingData?.[key];
  const fromDna = dna?.onboarding_blocks?.[key];
  if (fromProfile && typeof fromProfile === 'object' && !Array.isArray(fromProfile)) {
    const profileBlock = fromProfile as Record<string, unknown>;
    const dnaBlock =
      fromDna && typeof fromDna === 'object' && !Array.isArray(fromDna)
        ? (fromDna as Record<string, unknown>)
        : {};
    const merged: Record<string, unknown> = { ...dnaBlock };
    for (const [field, value] of Object.entries(profileBlock)) {
      if (value != null && String(value).trim()) merged[field] = value;
    }
    return merged;
  }
  return fromDna ?? fromProfile;
}

export function initialDnaReviewValues(
  dna: CompanyDnaWire | null,
  onboardingData: Record<string, unknown> | null | undefined,
): DnaReviewValues {
  const od = onboardingData ?? {};
  const ci = blockFrom(od, dna, 'company_identity');
  const wyb = blockFrom(od, dna, 'what_you_sell_block');
  const icpB = blockFrom(od, dna, 'icp_block');
  const sp = blockFrom(od, dna, 'sales_process_block');
  const gt = blockFrom(od, dna, 'great_looks_block');
  const cult = blockFrom(od, dna, 'culture_block');

  const icp = dna?.icp;
  const values: DnaReviewValues = {};

  values.company_name =
    s(dna?.company_name) ||
    blockText(ci, 'organization_name') ||
    blockText(ci, 'company_name');

  values.industry = s(dna?.industry) || s(od.industry_label) || blockText(ci, 'industry_description');

  values.market_niche =
    blockText(ci, 'market_niche') || blockText(ci, 'market_niche_detail');

  values.product_description =
    s(dna?.product_description) ||
    blockText(wyb, 'core_product') ||
    blockText(wyb, 'one_line_pitch');

  values.key_features =
    linesFromList(dna?.value_propositions) ||
    blockText(wyb, 'key_features') ||
    blockText(wyb, 'key_features_or_differentiators');

  values.pricing_context =
    s(dna?.pricing_context) ||
    [blockText(wyb, 'pricing_model'), blockText(wyb, 'deal_economics')]
      .filter(Boolean)
      .join('\n\n');

  values.icp_description =
    s(icp?.description) ||
    blockText(icpB, 'ideal_customer_profile') ||
    blockText(icpB, 'primary_buyer_persona');

  values.buyer_role =
    s(icp?.buyer_role) ||
    blockText(icpB, 'primary_buyer_role') ||
    blockText(icpB, 'primary_buyer_persona');

  values.pain_points =
    linesFromList(icp?.pain_points) || blockText(icpB, 'pain_points');

  values.objections =
    linesFromList(dna?.objections?.map((o) => o.text)) ||
    blockText(icpB, 'common_objections');

  values.competitors =
    linesFromList(dna?.competitors?.map((c) => c.name)) ||
    blockText(wyb, 'competitors') ||
    blockText(wyb, 'top_competitors');

  values.sales_motion =
    s(dna?.winning_patterns) ||
    blockText(sp, 'sales_motion');

  values.scripts_closing = blockText(sp, 'scripts_and_closing');

  values.top_performer = blockText(gt, 'top_performer_description');

  values.core_values =
    [blockText(cult, 'core_values'), blockText(cult, 'day_one_pride')]
      .filter(Boolean)
      .join('\n\n');

  values.additional_notes =
    s(od.onboarding_closing_notes) ||
    s(dna?.onboarding_closing_notes) ||
    blockText(ci, 'additional_notes');

  for (const def of DNA_REVIEW_FIELD_DEFS) {
    if (!(def.id in values)) values[def.id] = '';
  }
  return values;
}

function splitLines(raw: string): string[] {
  return raw
    .split(/\n+/)
    .map((line) => line.replace(/^[-*•]\s*/, '').trim())
    .filter((line) => line.length > 0);
}

function splitObjections(raw: string): ObjectionItem[] {
  const lines = splitLines(raw);
  let items: string[] = lines;

  if (lines.length === 1 && lines[0].length > 100) {
    const sentences = lines[0]
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 25);
    if (sentences.length > 1) {
      items = sentences;
    }
  }

  return items.map((text) => ({
    text: text.slice(0, 500),
    frequency: 'common' as const,
    ai_response: '',
  }));
}

function splitCompetitors(raw: string) {
  const lines = splitLines(raw);
  return lines.map((name) => ({
    name: name.slice(0, 160),
    positioning: '',
    our_differentiator: '',
    intel_score: 42,
  }));
}

/** Build a Company Information PATCH from edited review values (only changed keys). */
export function buildDnaPatchFromReviewValues(
  values: DnaReviewValues,
  baseline: DnaReviewValues,
): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  const changed = (id: string) => (values[id] ?? '').trim() !== (baseline[id] ?? '').trim();

  if (changed('company_name')) patch.company_name = values.company_name.trim().slice(0, 255);
  if (changed('industry')) {
    const industry = values.industry.trim();
    const niche = values.market_niche.trim();
    patch.industry = niche ? `${industry}\n\nNiche: ${niche}`.slice(0, 500) : industry.slice(0, 500);
  } else if (changed('market_niche')) {
    const industry = values.industry.trim();
    const niche = values.market_niche.trim();
    patch.industry = niche ? `${industry}\n\nNiche: ${niche}`.slice(0, 500) : industry.slice(0, 500);
  }

  if (changed('product_description')) {
    patch.product_description = values.product_description.trim().slice(0, 16000);
  }
  if (changed('key_features')) {
    patch.value_propositions = splitLines(values.key_features).map((line) => line.slice(0, 500));
  }
  if (changed('pricing_context')) {
    patch.pricing_context = values.pricing_context.trim().slice(0, 4000);
  }

  const icpPatch: Record<string, unknown> = {};
  if (changed('icp_description')) icpPatch.description = values.icp_description.trim().slice(0, 20000);
  if (changed('buyer_role')) icpPatch.buyer_role = values.buyer_role.trim().slice(0, 500);
  if (changed('pain_points')) {
    icpPatch.pain_points = splitLines(values.pain_points).map((line) => line.slice(0, 500));
  }
  if (Object.keys(icpPatch).length) patch.icp = icpPatch;

  if (changed('objections')) patch.objections = splitObjections(values.objections);
  if (changed('competitors')) patch.competitors = splitCompetitors(values.competitors);

  const motionParts = [values.sales_motion.trim(), values.scripts_closing.trim()].filter(Boolean);
  const baselineMotion = [baseline.sales_motion.trim(), baseline.scripts_closing.trim()]
    .filter(Boolean)
    .join('\n\n');
  const nextMotion = motionParts.join('\n\n');
  if (nextMotion !== baselineMotion) {
    patch.winning_patterns = nextMotion.slice(0, 16000);
  }

  return patch;
}

/** Merge team_onboarding_blocks for fields gap_check reads from ai_insights blocks. */
export function buildOnboardingBlocksPatchFromReviewValues(
  values: DnaReviewValues,
  baseline: DnaReviewValues,
): Record<string, Record<string, string>> {
  const blocks: Record<string, Record<string, string>> = {};
  const changed = (id: string) => (values[id] ?? '').trim() !== (baseline[id] ?? '').trim();
  const setBlock = (blockKey: string, fieldKey: string, text: string) => {
    if (!text.trim()) return;
    blocks[blockKey] = { ...(blocks[blockKey] ?? {}), [fieldKey]: text.trim().slice(0, 8000) };
  };

  if (changed('market_niche')) {
    setBlock('company_identity', 'market_niche', values.market_niche);
  }
  if (changed('company_name')) {
    setBlock('company_identity', 'organization_name', values.company_name);
  }
  if (changed('key_features')) {
    setBlock('what_you_sell_block', 'key_features', values.key_features);
  }
  if (changed('sales_motion')) {
    setBlock('sales_process_block', 'sales_motion', values.sales_motion);
  }
  if (changed('scripts_closing')) {
    setBlock('sales_process_block', 'scripts_and_closing', values.scripts_closing);
  }
  if (changed('top_performer')) {
    setBlock('great_looks_block', 'top_performer_description', values.top_performer);
  }
  if (changed('core_values')) {
    setBlock('culture_block', 'core_values', values.core_values);
  }
  if (changed('icp_description')) {
    setBlock('icp_block', 'ideal_customer_profile', values.icp_description);
  }
  if (changed('buyer_role')) {
    setBlock('icp_block', 'primary_buyer_persona', values.buyer_role);
    setBlock('icp_block', 'primary_buyer_role', values.buyer_role);
  }
  if (changed('pain_points')) {
    setBlock('icp_block', 'pain_points', values.pain_points);
  }
  if (changed('objections')) {
    setBlock('icp_block', 'common_objections', values.objections);
  }
  if (changed('competitors')) {
    setBlock('what_you_sell_block', 'top_competitors', values.competitors);
  }
  if (changed('pricing_context')) {
    setBlock('what_you_sell_block', 'pricing_model', values.pricing_context);
  }
  if (changed('product_description')) {
    setBlock('what_you_sell_block', 'core_product', values.product_description);
  }
  if (changed('additional_notes')) {
    setBlock('company_identity', 'additional_notes', values.additional_notes);
  }

  return blocks;
}

export function flaggedLabelsFromGapReport(
  report: { sections?: { status?: string; missing_fields?: string[] }[] } | null | undefined,
): Set<string> {
  const labels = new Set<string>();
  for (const section of report?.sections ?? []) {
    if (section.status !== 'incomplete') continue;
    for (const label of section.missing_fields ?? []) {
      const t = label.trim();
      if (t) labels.add(t);
    }
  }
  return labels;
}

export function fieldGapStatus(
  def: DnaReviewFieldDef,
  value: string,
  flaggedLabels: Set<string>,
  editedFieldIds: Set<string>,
): 'needs_attention' | 'confirmed' | 'updated' | null {
  const flagged = def.gapLabels.some((label) => flaggedLabels.has(label));
  const edited = editedFieldIds.has(def.id);
  const hasValue = value.trim().length > 0;
  if (edited) return 'updated';
  if (flagged && hasValue) return 'confirmed';
  if (flagged && !hasValue) return 'needs_attention';
  return null;
}

export function groupReviewFieldsBySection(
  defs: DnaReviewFieldDef[],
): { title: string; fields: DnaReviewFieldDef[] }[] {
  const order: string[] = [];
  const map = new Map<string, DnaReviewFieldDef[]>();
  for (const def of defs) {
    if (!map.has(def.sectionTitle)) {
      map.set(def.sectionTitle, []);
      order.push(def.sectionTitle);
    }
    map.get(def.sectionTitle)!.push(def);
  }
  return order.map((title) => ({ title, fields: map.get(title)! }));
}

/** One review block per document upload tab (7 sections). */
export function groupReviewFieldsByUploadSection(
  defs: DnaReviewFieldDef[],
): { section: TeamDocumentUploadSection; fields: DnaReviewFieldDef[] }[] {
  const map = new Map<TeamDocumentUploadSectionId, DnaReviewFieldDef[]>();
  for (const def of defs) {
    const list = map.get(def.uploadSectionId) ?? [];
    list.push(def);
    map.set(def.uploadSectionId, list);
  }
  return TEAM_DOCUMENT_UPLOAD_SECTIONS.map((section) => ({
    section,
    fields: map.get(section.id) ?? [],
  })).filter((group) => group.fields.length > 0);
}

export function isFieldFlaggedMissing(
  def: DnaReviewFieldDef,
  flaggedLabels: Set<string>,
): boolean {
  return def.gapLabels.some((label) => flaggedLabels.has(label));
}

/** Local review completeness: filled fields / total fields (0–100). */
export function computeReviewCompletenessPct(values: DnaReviewValues): number {
  const total = DNA_REVIEW_FIELD_DEFS.length;
  if (total === 0) return 0;
  const filled = DNA_REVIEW_FIELD_DEFS.filter((def) => (values[def.id] ?? '').trim().length > 0).length;
  return Math.round((filled / total) * 100);
}

/** True when every field flagged in gap_report.missing_fields has a local value. */
export function allFlaggedMissingFieldsFilled(
  values: DnaReviewValues,
  flaggedLabels: Set<string>,
): boolean {
  if (flaggedLabels.size === 0) return false;
  const flaggedDefs = DNA_REVIEW_FIELD_DEFS.filter((def) => isFieldFlaggedMissing(def, flaggedLabels));
  if (flaggedDefs.length === 0) return false;
  return flaggedDefs.every((def) => (values[def.id] ?? '').trim().length > 0);
}

/** Confirm gate: server DNA % or all gap-report flagged fields filled locally. */
export function canConfirmDnaReview(
  serverDnaPct: number,
  _values: DnaReviewValues,
  _flaggedLabels: Set<string>,
): boolean {
  return serverDnaPct >= DNA_REVIEW_COMPLETENESS_THRESHOLD;
}

/** Unfilled flagged fields in a upload tab (for tab badge count). */
export function sectionOpenGapCount(
  fields: DnaReviewFieldDef[],
  values: DnaReviewValues,
  flaggedLabels: Set<string>,
): number {
  return fields.filter((def) => {
    const empty = !(values[def.id] ?? '').trim();
    return empty && isFieldFlaggedMissing(def, flaggedLabels);
  }).length;
}

export function sectionAllFieldsFilled(fields: DnaReviewFieldDef[], values: DnaReviewValues): boolean {
  return fields.every((def) => (values[def.id] ?? '').trim().length > 0);
}

/** Order review fields: populated first, required gaps second, optional last. */
export function partitionReviewFields(
  fields: DnaReviewFieldDef[],
  values: DnaReviewValues,
  flaggedLabels: Set<string>,
  dnaReady: boolean,
  optionalFieldIds: ReadonlySet<string> = new Set(),
): {
  populated: DnaReviewFieldDef[];
  required: DnaReviewFieldDef[];
  optional: DnaReviewFieldDef[];
} {
  const populated: DnaReviewFieldDef[] = [];
  const required: DnaReviewFieldDef[] = [];
  const optional: DnaReviewFieldDef[] = [];

  for (const def of fields) {
    const hasValue = (values[def.id] ?? '').trim().length > 0;
    const flagged = isFieldFlaggedMissing(def, flaggedLabels);
    const isOptional = optionalFieldIds.has(def.id);

    if (hasValue) {
      populated.push(def);
    } else if (dnaReady && (isOptional || !flagged)) {
      optional.push(def);
    } else if (!dnaReady && flagged) {
      required.push(def);
    } else if (!dnaReady) {
      required.push(def);
    } else {
      optional.push(def);
    }
  }

  return { populated, required, optional };
}

/** Sample gap report for `?test=1` review UI preview. */
export function testDnaReviewGapReport(): RagGapReport {
  return {
    session_id: 'ui-preview',
    evaluated_at: new Date().toISOString(),
    overall: 'gaps_found',
    dna_pct: 65,
    scoring_mode: 'dna_health',
    sections: TEAM_DOCUMENT_UPLOAD_SECTIONS.map((section) => {
      if (section.id === 'company') {
        return {
          section_id: section.id,
          label: section.title,
          status: 'incomplete' as const,
          missing_fields: ['Market niche'],
        };
      }
      if (section.id === 'product') {
        return {
          section_id: section.id,
          label: section.title,
          status: 'incomplete' as const,
          missing_fields: ['Key features or differentiators'],
        };
      }
      return {
        section_id: section.id,
        label: section.title,
        status: 'complete' as const,
        missing_fields: [],
      };
    }),
  };
}

/** Sample values for `?test=1` review UI preview — no API calls. */
export function testDnaReviewValues(): DnaReviewValues {
  return {
    company_name: 'Acme Corp',
    industry: 'B2B SaaS',
    market_niche: '',
    product_description:
      'Sales enablement platform that turns company knowledge into practice-ready training and coaching.',
    key_features: '',
    pricing_context: 'Seat-based annual contracts; typical ACV $24k–$80k',
    icp_description: 'VP Sales and RevOps leaders at companies with 20–200 reps',
    buyer_role: 'VP Sales / Chief Revenue Officer',
    pain_points: 'Slow ramp time\nInconsistent messaging\nLow win rates on discovery calls',
    objections: 'Too expensive\nWe already have an LMS\nImplementation timeline concerns',
    competitors: 'Gong\nSeismic\nHighspot',
    sales_motion: 'Outbound-led with inbound supplement; ~45-day average sales cycle',
    scripts_closing: 'Discovery → tailored demo → pilot → security review → close',
    top_performer: 'Runs tight discovery, multi-threads executives, uses customer proof early',
    core_values: 'Customer obsession\nCraftsmanship\nBias for action',
    additional_notes: 'North America mid-market focus; partner-led deals in EMEA.',
  };
}
