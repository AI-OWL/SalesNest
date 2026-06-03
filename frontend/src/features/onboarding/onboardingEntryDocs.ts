/** In-memory handoff of uploaded files from `/onboarding` entry to `/onboarding/team` (not persisted). */
let pendingDocs: { id: string; file: File }[] = [];

export function setPendingOnboardingEntryDocs(files: { id: string; file: File }[]): void {
  pendingDocs = files;
}

export function takePendingOnboardingEntryDocs(): { id: string; file: File }[] {
  const files = pendingDocs;
  pendingDocs = [];
  return files;
}
