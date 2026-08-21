import type { HatchRepProgressRow } from '@/features/hatch-admin/api';
import {
  SKILL_RADAR_DIMENSIONS,
  type SkillRadarRepSeries,
} from '@/features/hatch-admin/types/commandCenterTypes';
import type { AssignedRep } from '@/types/module';

export function radarRepSkillScore(rep: SkillRadarRepSeries): number {
  if (rep.observed_skill_score != null && Number.isFinite(rep.observed_skill_score)) {
    return Math.round(rep.observed_skill_score);
  }
  return Math.round(
    SKILL_RADAR_DIMENSIONS.reduce((s, d) => s + rep.dimensions[d], 0) /
      SKILL_RADAR_DIMENSIONS.length,
  );
}

export function radarRepExtremes(rep: SkillRadarRepSeries): {
  strongest: { d: (typeof SKILL_RADAR_DIMENSIONS)[number]; v: number } | undefined;
  weakest: { d: (typeof SKILL_RADAR_DIMENSIONS)[number]; v: number } | undefined;
} {
  const dims = [...SKILL_RADAR_DIMENSIONS]
    .map((d) => ({ d, v: rep.dimensions[d] }))
    .sort((a, b) => b.v - a.v);
  return { strongest: dims[0], weakest: dims[dims.length - 1] };
}

export function initialsFromLabel(label: string): string {
  const parts = label.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
  }
  return (parts[0] ?? 'R').slice(0, 2).toUpperCase();
}

export type ResolvedRepContext = {
  userId: string | null;
  teamId: string | null;
  email: string | null;
  displayName: string;
};

export function resolveRepContext(
  rep: SkillRadarRepSeries,
  enrolled: readonly HatchRepProgressRow[],
): ResolvedRepContext {
  const nameKey = rep.name.trim().toLowerCase();

  let row: HatchRepProgressRow | undefined;
  if (rep.user_id) {
    row = enrolled.find((e) => e.user_id === rep.user_id);
  }
  if (!row) {
    row = enrolled.find((e) => {
      const label = (e.full_name || e.email?.split('@')[0] || '').trim().toLowerCase();
      return label === nameKey;
    });
  }

  return {
    userId: rep.user_id ?? row?.user_id ?? null,
    teamId: rep.team_id ?? row?.course_id ?? null,
    email: rep.email ?? row?.email ?? null,
    displayName: rep.name,
  };
}

export function enrichSkillRadarReps(
  reps: SkillRadarRepSeries[],
  enrolled: readonly HatchRepProgressRow[],
): SkillRadarRepSeries[] {
  return reps.map((rep) => {
    const ctx = resolveRepContext(rep, enrolled);
    const row = ctx.userId ? enrolled.find((e) => e.user_id === ctx.userId) : undefined;
    const observed =
      row?.avg_score != null && Number.isFinite(row.avg_score) && row.avg_score > 0
        ? Math.round(row.avg_score)
        : rep.observed_skill_score;
    return {
      ...rep,
      user_id: ctx.userId ?? rep.user_id,
      team_id: ctx.teamId ?? rep.team_id,
      email: rep.email ?? ctx.email ?? undefined,
      observed_skill_score: observed,
    };
  });
}

export function buildAssignableReps(enrolled: readonly HatchRepProgressRow[]): AssignedRep[] {
  const seen = new Set<string>();
  const out: AssignedRep[] = [];
  for (const er of enrolled) {
    if (!er.user_id || seen.has(er.user_id)) continue;
    seen.add(er.user_id);
    const label = er.full_name?.trim() || er.email?.split('@')[0]?.trim() || 'Rep';
    out.push({
      id: er.user_id,
      name: label,
      initials: initialsFromLabel(label),
      completion_pct: Math.round(er.progress_percent ?? 0),
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
