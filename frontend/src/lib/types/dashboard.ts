/**
 * Enterprise dashboard domain types (v3 spec §10.2) — extend as APIs grow.
 * Runtime data still comes from hatch admin APIs; this file anchors shared shapes.
 */

export type Plan = 'starter' | 'pro' | 'enterprise';

export type DashboardUserRole = 'owner' | 'admin' | 'manager' | 'salesrep';

export type RepStatus = 'active' | 'idle' | 'not_started' | 'graduated';

export type SkillLevel = 'gap' | 'developing' | 'mastery';

export type TrackType = 'new_hire' | 'experienced' | 'custom';

export type SkillCategory =
  | 'pitch_flow'
  | 'objections'
  | 'technical'
  | 'closing'
  | 'discovery'
  | 'competitor';

export interface SetupProgress {
  completedSteps: number;
  totalSteps: number;
  percentage: number;
}
