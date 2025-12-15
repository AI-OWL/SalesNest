import { pgTable, uuid, numeric, jsonb, timestamp, text, index, unique } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import { trainingSessions } from './training-sessions';

export const sessionScores = pgTable('session_scores', {
  id: uuid('id').primaryKey().defaultRandom(),
  sessionId: uuid('session_id').notNull().unique().references(() => trainingSessions.id),
  tonalityScore: numeric('tonality_score', { precision: 5, scale: 2 }),
  pacingScore: numeric('pacing_score', { precision: 5, scale: 2 }),
  objectionHandlingScore: numeric('objection_handling_score', { precision: 5, scale: 2 }),
  talkListenRatio: numeric('talk_listen_ratio', { precision: 5, scale: 2 }),
  overallScore: numeric('overall_score', { precision: 5, scale: 2 }),
  feedback: jsonb('feedback').default({}),
  strengths: text('strengths').array(),
  improvements: text('improvements').array(),
  audioMetrics: jsonb('audio_metrics').default({}), // Detailed audio analysis (pace, filler words, pauses, etc.)
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_session_scores_session_id').on(table.sessionId),
  index('idx_session_scores_overall_score').on(table.overallScore),
]);

export const sessionScoresRelations = relations(sessionScores, ({ one }) => ({
  session: one(trainingSessions, {
    fields: [sessionScores.sessionId],
    references: [trainingSessions.id],
  }),
}));

export type SessionScore = typeof sessionScores.$inferSelect;
export type NewSessionScore = typeof sessionScores.$inferInsert;
