import { pgTable, uuid, text, timestamp, jsonb, index } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import { trainingSessions } from './training-sessions';

export const speakerEnum = ['user', 'ai'] as const;
export type Speaker = (typeof speakerEnum)[number];

export const sessionTranscripts = pgTable('session_transcripts', {
  id: uuid('id').primaryKey().defaultRandom(),
  sessionId: uuid('session_id').notNull().references(() => trainingSessions.id),
  speaker: text('speaker').notNull(), // user, ai
  message: text('message').notNull(),
  timestamp: timestamp('timestamp', { withTimezone: true }).notNull().defaultNow(),
  audioUrl: text('audio_url'),
  metadata: jsonb('metadata').default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('idx_session_transcripts_session_id').on(table.sessionId),
  index('idx_session_transcripts_timestamp').on(table.sessionId, table.timestamp),
]);

export const sessionTranscriptsRelations = relations(sessionTranscripts, ({ one }) => ({
  session: one(trainingSessions, {
    fields: [sessionTranscripts.sessionId],
    references: [trainingSessions.id],
  }),
}));

export type SessionTranscript = typeof sessionTranscripts.$inferSelect;
export type NewSessionTranscript = typeof sessionTranscripts.$inferInsert;
