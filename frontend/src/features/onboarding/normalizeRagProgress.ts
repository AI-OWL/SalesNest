/** Backend RAG job progress is 0 to 100; guard against double-scaling in the UI. */
export function normalizeRagProgress(raw: number | null | undefined): number {
  const n = Number(raw ?? 0);
  if (!Number.isFinite(n) || n <= 0) return 0;
  if (n <= 1) return Math.round(n * 100);
  return Math.min(100, Math.round(n));
}
