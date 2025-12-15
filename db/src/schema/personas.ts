import { pgTable, uuid, text, timestamp, boolean } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import { trainingSessions } from './training-sessions';

export const discTypeEnum = ['D', 'I', 'S', 'C'] as const;
export type DiscType = (typeof discTypeEnum)[number];

export const genderEnum = ['male', 'female', 'non-binary'] as const;
export type Gender = (typeof genderEnum)[number];

export const personas = pgTable('personas', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  industry: text('industry').notNull(),
  discType: text('disc_type').notNull(), // D, I, S, C
  gender: text('gender'), // male, female, non-binary
  ageRange: text('age_range'),
  tone: text('tone'),
  objectionPatterns: text('objection_patterns').array().default([]),
  background: text('background'),
  systemPrompt: text('system_prompt').notNull(),
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const personasRelations = relations(personas, ({ many }) => ({
  trainingSessions: many(trainingSessions),
}));

export type Persona = typeof personas.$inferSelect;
export type NewPersona = typeof personas.$inferInsert;
