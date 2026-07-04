import type { RagSessionDocument } from '@/features/onboarding/rag/onboardingRagApi';
import {
  createEmptySectionUploadFiles,
  type SectionUploadFiles,
} from '@/features/onboarding/TeamDocumentUploadStep';
import type { SectionUploadNotes } from '@/features/onboarding/TeamDocumentUploadStep';
import { isTeamDocumentUploadSectionId } from '@/lib/onboardingGapReport';
import type { TeamDocumentUploadSectionId } from '@/features/onboarding/teamDocumentUploadSections';

export function buildFileSectionMap(sectionFiles: SectionUploadFiles): Record<string, string> {
  const map: Record<string, string> = {};
  for (const [sectionId, entries] of Object.entries(sectionFiles)) {
    if (!isTeamDocumentUploadSectionId(sectionId)) continue;
    for (const entry of entries) {
      const name = entry.file?.name ?? entry.priorUpload?.filename;
      if (name) map[name] = sectionId;
    }
  }
  return map;
}

export function buildSectionNotesMap(sectionNotes: SectionUploadNotes): Record<string, string> {
  const map: Record<string, string> = {};
  for (const [sectionId, note] of Object.entries(sectionNotes)) {
    if (!isTeamDocumentUploadSectionId(sectionId)) continue;
    const trimmed = (note ?? '').trim();
    if (trimmed) map[sectionId] = trimmed;
  }
  return map;
}

export function hydrateSectionFilesFromDocuments(docs: RagSessionDocument[]): SectionUploadFiles {
  // Docs without section_id (older uploads, direct API) bucket into anything-else.
  const base = createEmptySectionUploadFiles();
  for (const doc of docs) {
    let sectionId: TeamDocumentUploadSectionId = 'anything-else';
    if (doc.section_id && isTeamDocumentUploadSectionId(doc.section_id)) {
      sectionId = doc.section_id;
    }
    base[sectionId].push({
      id: `prior-${doc.id}`,
      priorUpload: {
        documentId: doc.id,
        filename: doc.filename,
        sizeBytes: doc.char_count,
      },
    });
  }
  return base;
}

export function mergeHydratedSectionFiles(
  current: SectionUploadFiles,
  hydrated: SectionUploadFiles,
): SectionUploadFiles {
  const next = { ...current };
  for (const section of Object.keys(hydrated) as TeamDocumentUploadSectionId[]) {
    if ((next[section]?.length ?? 0) > 0) continue;
    if (hydrated[section]?.length) {
      next[section] = hydrated[section];
    }
  }
  return next;
}
