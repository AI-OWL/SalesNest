import type { RagUnreadableFile } from '@/features/onboarding/rag/onboardingRagApi';

/** Union by filename; a later report for the same file replaces the earlier one. */
export function mergeUnreadableFiles(
  current: RagUnreadableFile[],
  incoming: RagUnreadableFile[] | null | undefined,
): RagUnreadableFile[] {
  if (!incoming?.length) return current;
  const byName = new Map(current.map((f) => [f.filename, f]));
  for (const f of incoming) byName.set(f.filename, f);
  return Array.from(byName.values());
}
