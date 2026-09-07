import type { AnalyticsTone } from '@/components/analytics/analyticsUi';
import type {
  AdminAssignedScenarioRow,
  VoiceLiveAnalyticsPayload,
} from '@/features/hatch-admin/api';
import {
  createPlaygroundScenarioDraft,
  type PlaygroundConfirmedScenario,
  type PlaygroundScenarioDraft,
} from '@/features/training/api/playgroundScenarioDraft';
import {
  fetchAdminTrainingScenarioPracticeStatus,
  patchAdminTrainingScenarioAssignees,
  postAdminTrainingScenario,
} from '@/features/hatch-admin/api';
import { scoreTone } from '@/lib/analytics/voiceAnalyticsDerived';

export type CoachingQueueRow = {
  userId: string;
  name: string;
  sessionCount: number;
  completedSessions: number;
  abandonedSessions: number;
  scoredSessions: number;
  avgScore: number | null;
  weakestSkill: string | null;
  weakestScore: number | null;
  completionPct: number | null;
  abandonPct: number | null;
  statusLabel: string;
  statusTone: AnalyticsTone;
  severity: number;
  focusSkill: string;
  recommendedAction: string;
  matchedScenario: AdminAssignedScenarioRow | null;
  recommendedStarter: string | null;
  alreadyAssigned: boolean;
  assignedScenarioTitle: string | null;
};

const SKILL_KEYWORDS: Record<string, string[]> = {
  objection: ['objection', 'pushback', 'negotiat', 'price', 'budget', 'stall'],
  tonality: ['tonality', 'tone', 'delivery', 'energy', 'enthusiasm'],
  pacing: ['pacing', 'pace', 'speed', 'talk'],
  discovery: ['discovery', 'qualif', 'question', 'need'],
  closing: ['close', 'closing', 'commit', 'next step'],
  product: ['product', 'demo', 'feature', 'value prop'],
};

function normSkill(label: string | null | undefined): string {
  return (label || '').trim().toLowerCase();
}

function keywordsForSkill(skill: string): string[] {
  const key = normSkill(skill);
  for (const [stem, words] of Object.entries(SKILL_KEYWORDS)) {
    if (key.includes(stem) || words.some((w) => key.includes(w))) {
      return words;
    }
  }
  return key ? [key.split(/\s+/)[0]!] : ['practice'];
}

function scenarioHaystack(s: AdminAssignedScenarioRow): string {
  return [
    s.title,
    s.description,
    s.situation_brief,
    s.practice_prompt,
    ...(s.objection_patterns ?? []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

export function matchScenarioForSkill(
  skill: string,
  scenarios: AdminAssignedScenarioRow[],
): AdminAssignedScenarioRow | null {
  if (scenarios.length === 0) return null;
  const keywords = keywordsForSkill(skill);
  let best: AdminAssignedScenarioRow | null = null;
  let bestScore = 0;
  for (const s of scenarios) {
    const hay = scenarioHaystack(s);
    const hits = keywords.filter((k) => hay.includes(k)).length;
    if (hits > bestScore) {
      bestScore = hits;
      best = s;
    }
  }
  return best ?? scenarios[0]!;
}

export function matchStarterForSkill(skill: string, starters: string[]): string | null {
  if (starters.length === 0) return null;
  const keywords = keywordsForSkill(skill);
  for (const starter of starters) {
    const lower = starter.toLowerCase();
    if (keywords.some((k) => lower.includes(k))) return starter;
  }
  return starters[0]!;
}

function repStatus(
  avg: number | null,
  weakest: number | null,
): Pick<CoachingQueueRow, 'statusLabel' | 'statusTone'> {
  if (avg != null && avg < 60) {
    return { statusLabel: 'Needs coaching', statusTone: 'red' };
  }
  if (weakest != null && weakest < 60) {
    return { statusLabel: 'Weak skill', statusTone: 'amber' };
  }
  if (avg != null && avg < 80) {
    return { statusLabel: 'Solid', statusTone: 'amber' };
  }
  if (avg != null) {
    return { statusLabel: 'Strong', statusTone: 'green' };
  }
  return { statusLabel: 'Unscored', statusTone: 'neutral' };
}

function severityForRep(
  avg: number | null,
  weakest: number | null,
  abandonPct: number | null,
  completionPct: number | null,
): number {
  let score = 0;
  if (avg != null && avg < 60) score += 90;
  else if (avg != null && avg < 70) score += 70;
  else if (weakest != null && weakest < 60) score += 75;
  if (abandonPct != null && abandonPct >= 40) score += 55;
  else if (abandonPct != null && abandonPct >= 25) score += 35;
  if (completionPct != null && completionPct < 50) score += 40;
  else if (completionPct != null && completionPct < 70) score += 20;
  if (avg == null) score += 15;
  return score;
}

function actionForRep(focusSkill: string, weakestScore: number | null): string {
  const skill = focusSkill || 'practice';
  if (weakestScore != null && weakestScore < 60) {
    return `Assign a drill focused on ${skill}`;
  }
  return `Reinforce ${skill} with a targeted scenario`;
}

export function buildCoachingQueue(
  perRep: VoiceLiveAnalyticsPayload['per_rep'],
  scenarios: AdminAssignedScenarioRow[],
  starters: string[],
  opts?: { includeAll?: boolean },
): CoachingQueueRow[] {
  const rows = perRep.map((rep) => {
      const name = rep.full_name?.trim() || 'Rep';
      const completionPct =
        rep.session_count > 0
          ? Math.round((rep.completed_sessions / rep.session_count) * 100)
          : null;
      const abandonPct =
        rep.session_count > 0
          ? Math.round(
              ((rep.abandoned_sessions + (rep.dropped_sessions ?? 0)) / rep.session_count) * 100,
            )
          : null;

      const sortedGaps = [...(rep.skill_gaps ?? [])]
        .filter((g) => g.avg_score != null)
        .sort((a, b) => (a.avg_score ?? 100) - (b.avg_score ?? 100));
      const focusSkill =
        rep.weakest_skill?.trim() ||
        sortedGaps[0]?.label ||
        'Objection handling';

      const matchedScenario = matchScenarioForSkill(focusSkill, scenarios);
      const recommendedStarter = matchStarterForSkill(focusSkill, starters);
      const alreadyAssigned = Boolean(
        matchedScenario?.assignees.some((a) => a.user_id === rep.user_id),
      );

      const status = repStatus(rep.avg_score, rep.weakest_score);

      return {
        userId: rep.user_id,
        name,
        sessionCount: rep.session_count,
        completedSessions: rep.completed_sessions,
        abandonedSessions: rep.abandoned_sessions,
        scoredSessions: rep.scored_sessions,
        avgScore: rep.avg_score,
        weakestSkill: rep.weakest_skill,
        weakestScore: rep.weakest_score,
        completionPct,
        abandonPct,
        ...status,
        severity: severityForRep(rep.avg_score, rep.weakest_score, abandonPct, completionPct),
        focusSkill,
        recommendedAction: actionForRep(focusSkill, rep.weakest_score),
        matchedScenario,
        recommendedStarter,
        alreadyAssigned,
        assignedScenarioTitle: alreadyAssigned ? matchedScenario?.title ?? null : null,
      };
    });

  const filtered = opts?.includeAll
    ? rows
    : rows.filter(
        (r) => r.severity > 0 || r.avgScore == null || (r.avgScore != null && r.avgScore < 80),
      );

  return filtered.sort(
    (a, b) => b.severity - a.severity || (a.avgScore ?? 101) - (b.avgScore ?? 101),
  );
}

export function draftToConfirmed(draft: PlaygroundScenarioDraft): PlaygroundConfirmedScenario {
  const disc = draft.persona_disc_type;
  const persona_disc_type = disc === 'D' || disc === 'I' || disc === 'S' || disc === 'C' ? disc : null;
  return {
    title: draft.title,
    description: draft.description,
    persona_name: draft.persona_name,
    persona_disc_type,
    difficulty: draft.difficulty,
    opening_line: draft.opening_line,
    situation_brief: draft.situation_brief,
    objection_patterns: draft.objection_patterns ?? [],
    user_notes: draft.user_notes,
    document_summary: draft.document_summary,
    practice_prompt: draft.practice_prompt,
    system_prompt: draft.system_prompt,
    background: draft.background,
    tone: draft.tone,
    gender: draft.gender,
    industry: draft.industry,
    source: draft.source,
  };
}

export async function assignScenarioToRep(
  scenarioId: string,
  repId: string,
): Promise<AdminAssignedScenarioRow> {
  const statusRes = await fetchAdminTrainingScenarioPracticeStatus(scenarioId);
  if (statusRes.error || !statusRes.data) {
    throw new Error(statusRes.error ?? 'Could not load scenario assignees');
  }
  const merged = [...new Set([...statusRes.data.assigned_user_ids, repId])];
  const res = await patchAdminTrainingScenarioAssignees(scenarioId, merged);
  if (res.error || !res.data) throw new Error(res.error ?? 'Could not assign scenario');
  return res.data.scenario;
}

export async function createScenarioFromStarterForRep(
  starter: string,
  repId: string,
): Promise<AdminAssignedScenarioRow> {
  const draftList = await createPlaygroundScenarioDraft({ userPrompt: starter });
  const draft = draftList.drafts[0];
  if (!draft) throw new Error('Could not build scenario from starter');
  const confirmed = draftToConfirmed(draft);
  const res = await postAdminTrainingScenario({
    confirmed_scenario: confirmed,
    assignee_ids: [repId],
  });
  if (res.error || !res.data) throw new Error(res.error ?? 'Could not create scenario');
  return res.data.scenario;
}

export { scoreTone };
