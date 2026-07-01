import type { RagGapReport, RagGapReportSection } from '@/features/onboarding/rag/onboardingRagApi';
import type { TeamDocumentUploadSectionId } from '@/features/onboarding/teamDocumentUploadSections';
import { TEAM_DOCUMENT_UPLOAD_SECTIONS } from '@/features/onboarding/teamDocumentUploadSections';

const VALID_SECTION_IDS = new Set(TEAM_DOCUMENT_UPLOAD_SECTIONS.map((s) => s.id));

export function isTeamDocumentUploadSectionId(id: string): id is TeamDocumentUploadSectionId {
  return VALID_SECTION_IDS.has(id as TeamDocumentUploadSectionId);
}

export function parseGapReportFromProfile(
  onboardingData: Record<string, unknown> | null | undefined,
): RagGapReport | null {
  const raw = onboardingData?.gap_report;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const report = raw as RagGapReport;
  if (!Array.isArray(report.sections)) return null;
  return report;
}

export function incompleteSectionsFromReport(
  report: RagGapReport | null | undefined,
): RagGapReportSection[] {
  if (!report?.sections?.length) return [];
  return report.sections.filter((s) => s.status === 'incomplete');
}

export function incompleteSectionIdSet(
  report: RagGapReport | null | undefined,
): Set<TeamDocumentUploadSectionId> {
  const ids = new Set<TeamDocumentUploadSectionId>();
  for (const section of incompleteSectionsFromReport(report)) {
    if (isTeamDocumentUploadSectionId(section.section_id)) {
      ids.add(section.section_id);
    }
  }
  return ids;
}

export function parseGapSectionIdsParam(gapsParam: string | null): Set<TeamDocumentUploadSectionId> {
  const ids = new Set<TeamDocumentUploadSectionId>();
  if (!gapsParam?.trim()) return ids;
  for (const part of gapsParam.split(',')) {
    const id = part.trim();
    if (isTeamDocumentUploadSectionId(id)) ids.add(id);
  }
  return ids;
}

export function firstGapTabIndex(gapSectionIds: Set<TeamDocumentUploadSectionId>): number {
  const idx = TEAM_DOCUMENT_UPLOAD_SECTIONS.findIndex((s) => gapSectionIds.has(s.id));
  return idx >= 0 ? idx : 0;
}
