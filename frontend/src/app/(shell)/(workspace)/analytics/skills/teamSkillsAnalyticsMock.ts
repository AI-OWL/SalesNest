/**
 * Temporary preview data for owner/admin Team Skill Analytics.
 * Set `USE_MOCK_TEAM_SKILL_ANALYTICS` to false (or delete this file) once live cohort data is enough.
 */
import {
  SKILL_RADAR_DIMENSIONS,
  type SkillRadarDimension,
  type SkillRadarRepSeries,
  type TeamFocusArea,
} from '@/features/hatch-admin/types/commandCenterTypes';

/** Flip to `false` to hide mock fallback when the API returns no reps. */
export const USE_MOCK_TEAM_SKILL_ANALYTICS = false;

function dims(scores: Partial<Record<SkillRadarDimension, number>>): Record<SkillRadarDimension, number> {
  const out = {} as Record<SkillRadarDimension, number>;
  for (const d of SKILL_RADAR_DIMENSIONS) {
    out[d] = scores[d] ?? 58;
  }
  return out;
}

export const MOCK_TEAM_SKILL_REPS: SkillRadarRepSeries[] = [
  {
    name: 'Jordan Lee',
    initials: 'JL',
    dimensions: dims({
      Empathy: 82,
      Confidence: 76,
      'Objection Handling': 71,
      Clarity: 79,
      Pacing: 74,
      'Active Listening': 80,
      Closing: 77,
      Rapport: 84,
    }),
  },
  {
    name: 'Sam Rivera',
    initials: 'SR',
    dimensions: dims({
      Empathy: 74,
      Confidence: 81,
      'Objection Handling': 68,
      Clarity: 72,
      Pacing: 70,
      'Active Listening': 69,
      Closing: 79,
      Rapport: 75,
    }),
  },
  {
    name: 'Alex Chen',
    initials: 'AC',
    dimensions: dims({
      Empathy: 69,
      Confidence: 64,
      'Objection Handling': 58,
      Clarity: 71,
      Pacing: 66,
      'Active Listening': 72,
      Closing: 61,
      Rapport: 70,
    }),
  },
  {
    name: 'Morgan Patel',
    initials: 'MP',
    dimensions: dims({
      Empathy: 88,
      Confidence: 73,
      'Objection Handling': 76,
      Clarity: 85,
      Pacing: 78,
      'Active Listening': 83,
      Closing: 74,
      Rapport: 86,
    }),
  },
  {
    name: 'Taylor Brooks',
    initials: 'TB',
    dimensions: dims({
      Empathy: 63,
      Confidence: 59,
      'Objection Handling': 54,
      Clarity: 62,
      Pacing: 57,
      'Active Listening': 60,
      Closing: 55,
      Rapport: 64,
    }),
  },
  {
    name: 'Riley Kim',
    initials: 'RK',
    dimensions: dims({
      Empathy: 77,
      Confidence: 70,
      'Objection Handling': 73,
      Clarity: 76,
      Pacing: 72,
      'Active Listening': 75,
      Closing: 71,
      Rapport: 78,
    }),
  },
];

function mockTeamFocus(reps: SkillRadarRepSeries[]): TeamFocusArea {
  const dimTotals: Partial<Record<SkillRadarDimension, number>> = {};
  for (const d of SKILL_RADAR_DIMENSIONS) dimTotals[d] = 0;
  for (const r of reps) {
    for (const d of SKILL_RADAR_DIMENSIONS) {
      dimTotals[d] = (dimTotals[d] ?? 0) + r.dimensions[d];
    }
  }
  const dimAvg = SKILL_RADAR_DIMENSIONS.map((d) => ({
    name: d,
    pct: Math.round((dimTotals[d] ?? 0) / reps.length),
  })).sort((a, b) => a.pct - b.pct);
  const weakest = dimAvg.slice(0, 2).map((x) => ({ name: x.name, pct: x.pct }));
  const focus = weakest[0]?.name ?? 'Execution';
  return {
    description: `Across the cohort, ${focus} is the lowest average dimension — short scored drills there compound fastest.`,
    weakest,
  };
}

export const MOCK_TEAM_SKILL_FOCUS: TeamFocusArea = mockTeamFocus(MOCK_TEAM_SKILL_REPS);

export const MOCK_TEAM_SKILL_STATS = {
  in_progress: 5,
  total_enrolled: 8,
};
