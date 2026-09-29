import { fetchCompanyDna } from '@/lib/api/companyDna';

export type CompanyDnaHealthSnapshot = {
  overall: number;
  healthScores: Record<string, number>;
};

/** Poll Company Information until health scores are available after complete-team bootstrap. */
export async function waitForCompanyDnaHealth(
  opts?: { timeoutMs?: number; pollMs?: number },
): Promise<CompanyDnaHealthSnapshot> {
  const timeoutMs = opts?.timeoutMs ?? 90_000;
  const pollMs = opts?.pollMs ?? 2000;
  const started = Date.now();
  let lastOverall = 0;
  let lastHealth: Record<string, number> = {};

  while (Date.now() - started < timeoutMs) {
    const { data, error } = await fetchCompanyDna();
    if (!error && data?.health_scores) {
      const overall = Math.round(Number(data.health_scores.overall ?? 0));
      lastOverall = overall;
      lastHealth = { ...data.health_scores };
      if (overall > 0) {
        return { overall, healthScores: lastHealth };
      }
    }
    await new Promise((r) => setTimeout(r, pollMs));
  }

  return { overall: lastOverall, healthScores: lastHealth };
}
