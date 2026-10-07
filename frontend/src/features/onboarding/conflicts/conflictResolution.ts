import type { CitedSource, CompanyInfoConflict, ConflictCandidate } from '@/lib/api/companyInformation';
import {
  buildDnaPatchFromReviewValues,
  buildOnboardingBlocksPatchFromReviewValues,
  type DnaReviewFieldDef,
  type DnaReviewValues,
} from '@/features/onboarding/teamDnaReviewFields';

const MAX_PROMPT_VALUE = 60;

function clip(text: string): string {
  const t = text.trim().replace(/\s+/g, ' ');
  return t.length > MAX_PROMPT_VALUE ? `${t.slice(0, MAX_PROMPT_VALUE - 1)}…` : t;
}

function sourceName(source: CitedSource): string {
  return source.source_type === 'admin_quick_answer' ? 'quick answer' : source.filename;
}

export function sourceLabel(source: CitedSource): string {
  return source.page ? `${sourceName(source)}, p.${source.page}` : sourceName(source);
}

export function candidateSourceLine(candidate: ConflictCandidate): string {
  if (!candidate.sources.length) return 'source not recorded';
  return candidate.sources.map(sourceLabel).join(' · ');
}

/** "Your pricing-deck.pdf says “$99/mo”, your one-pager.pdf says “$129/mo” — which is current?" */
export function conflictPrompt(conflict: Pick<CompanyInfoConflict, 'candidates' | 'field_label'>): string {
  const parts = conflict.candidates.slice(0, 3).map((c) => {
    const file = c.sources[0] ? sourceName(c.sources[0]) : 'one source';
    return `your ${file} says “${clip(c.value)}”`;
  });
  if (parts.length < 2) return `${conflict.field_label}: which value is current?`;
  const sentence = parts.join(', ');
  return `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)} — which is current?`;
}

export function reviewFieldForRagKey(
  defs: readonly DnaReviewFieldDef[],
  fieldKey: string,
): DnaReviewFieldDef | null {
  return defs.find((d) => d.ragFieldKeys.includes(fieldKey)) ?? null;
}

/**
 * Review rows can combine several extracted fields (pricing row = pricing model + deal
 * economics + deal size), so a resolution must not wipe the row's other content.
 */
export function mergeResolvedValueIntoRow(current: string, label: string, value: string): string {
  const cur = current.trim();
  const next = value.trim();
  if (!next) return cur;
  if (!cur) return next;
  if (cur.toLowerCase().includes(next.toLowerCase())) return cur;
  return `${cur}\n\n${label}: ${next}`;
}

export type ResolvedConflictPatch = {
  rowId: string;
  nextRow: string;
  /** Company DNA PATCH body; empty when the value is already present. */
  patch: Record<string, unknown>;
};

/** Company DNA patch that writes a resolved conflict value into its review row, or null if unmapped. */
export function resolvedConflictPatch(
  defs: readonly DnaReviewFieldDef[],
  current: DnaReviewValues,
  conflict: Pick<CompanyInfoConflict, 'field_key' | 'field_label'>,
  value: string,
): ResolvedConflictPatch | null {
  const def = reviewFieldForRagKey(defs, conflict.field_key);
  if (!def) return null;
  const nextRow = mergeResolvedValueIntoRow(current[def.id] ?? '', conflict.field_label, value);
  const next = { ...current, [def.id]: nextRow };
  const patch = buildDnaPatchFromReviewValues(next, current);
  const blockPatch = buildOnboardingBlocksPatchFromReviewValues(next, current);
  if (Object.keys(blockPatch).length) patch.onboarding_blocks = blockPatch;
  return { rowId: def.id, nextRow, patch };
}

export function openConflictCount(conflicts: readonly Pick<CompanyInfoConflict, 'status'>[]): number {
  return conflicts.filter((c) => c.status === 'unresolved').length;
}
