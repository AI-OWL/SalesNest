import { pgTable, uuid, text, timestamp, integer, jsonb, index } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import { profiles } from './profiles';
import { personas } from './personas';
import { leads } from './leads';
import { sessionTranscripts } from './session-transcripts';
import { sessionScores } from './session-scores';

export const sessionTypeEnum = ['voice', 'text'] as const;
export type SessionType = (typeof sessionTypeEnum)[number];

export const sessionStatusEnum = ['in_progress', 'completed', 'abandoned'] as const;
export type SessionStatus = (typeof sessionStatusEnum)[number];

export const trainingSessions = pgTable('training_sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => profiles.id),
  personaId: uuid('persona_id').notNull().references(() => personas.id),
  leadId: uuid('lead_id').references(() => leads.id, { onDelete: 'set null' }), // Optional lead for practice sessions
  sessionType: text('session_type').notNull().default('voice'), // voice, text
  status: text('status').notNull().default('in_progress'), // in_progress, completed, abandoned
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  durationSeconds: integer('duration_seconds'),
  audioUrl: text('audio_url'), // Path/URL to recorded user audio for grading
  metadata: jsonb('metadata').default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  leadIdIdx: index('idx_training_sessions_lead_id').on(table.leadId),
}));

export const trainingSessionsRelations = relations(trainingSessions, ({ one, many }) => ({
  user: one(profiles, {
    fields: [trainingSessions.userId],
    references: [profiles.id],
  }),
  persona: one(personas, {
    fields: [trainingSessions.personaId],
    references: [personas.id],
  }),
  lead: one(leads, {
    fields: [trainingSessions.leadId],
    references: [leads.id],
  }),
  transcripts: many(sessionTranscripts),
  score: one(sessionScores),
}));

export type TrainingSession = typeof trainingSessions.$inferSelect;
export type NewTrainingSession = typeof trainingSessions.$inferInsert;
