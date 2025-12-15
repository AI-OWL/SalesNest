// Schema exports
export * from './organizations';
export * from './profiles';
export * from './personas';
export * from './training-sessions';
export * from './session-transcripts';
export * from './session-scores';
export * from './crm-connections';
export * from './leads';
export * from './scouting-reports';

// Re-export all tables for convenience
import { organizations } from './organizations';
import { profiles, profilesRelations } from './profiles';
import { personas, personasRelations } from './personas';
import { trainingSessions, trainingSessionsRelations } from './training-sessions';
import { sessionTranscripts, sessionTranscriptsRelations } from './session-transcripts';
import { sessionScores, sessionScoresRelations } from './session-scores';
import { crmConnections, crmConnectionsRelations } from './crm-connections';
import { leads, leadsRelations } from './leads';
import { scoutingReports, scoutingReportsRelations } from './scouting-reports';

export const schema = {
  organizations,
  profiles,
  profilesRelations,
  personas,
  personasRelations,
  trainingSessions,
  trainingSessionsRelations,
  sessionTranscripts,
  sessionTranscriptsRelations,
  sessionScores,
  sessionScoresRelations,
  crmConnections,
  crmConnectionsRelations,
  leads,
  leadsRelations,
  scoutingReports,
  scoutingReportsRelations,
};
