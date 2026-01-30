export const INDIVIDUAL_TRIAL_LIMITS = {
  maxLeads: 5,
  maxTrainingSessions: 10,
  maxPersonas: 3,
  scoutingReports: false,
  hatchAccess: false,
  teamFeatures: false,
  crmIntegrations: false,
} as const;

export const TEAM_PLAN_FEATURES = {
  maxLeads: 100,
  maxTrainingSessions: -1, // unlimited
  maxPersonas: 20,
  scoutingReports: true,
  hatchAccess: true,
  teamFeatures: true,
  crmIntegrations: true,
} as const;
