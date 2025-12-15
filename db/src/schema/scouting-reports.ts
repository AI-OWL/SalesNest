import { pgTable, uuid, text, timestamp, integer, decimal, jsonb, uniqueIndex } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import { leads } from './leads';

/**
 * Scouting Reports Table
 *
 * Stores AI-generated intelligence reports for leads.
 */
export const scoutingReports = pgTable('scouting_reports', {
  id: uuid('id').primaryKey().defaultRandom(),
  leadId: uuid('lead_id').notNull().references(() => leads.id, { onDelete: 'cascade' }),

  // Structured research data (JSONB for flexibility)
  professionalBackground: jsonb('professional_background').default({}),
  personalityProfile: jsonb('personality_profile').default({}),
  conversationStarters: jsonb('conversation_starters').default({}),
  socialProfiles: jsonb('social_profiles').default({}),

  // AI-generated content
  executiveSummary: text('executive_summary'),
  recommendedApproach: text('recommended_approach'),
  predictedDiscType: text('predicted_disc_type'), // D, I, S, or C
  communicationTips: text('communication_tips').array(),
  topicsToAvoid: text('topics_to_avoid').array(),

  // Metadata
  dataSources: text('data_sources').array(),
  confidenceScore: decimal('confidence_score', { precision: 3, scale: 2 }),
  totalCostCents: integer('total_cost_cents').default(0),
  researchDurationMs: integer('research_duration_ms'),

  // Timestamps
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
}, (table) => ({
  // One report per lead
  leadIdUnique: uniqueIndex('scouting_reports_lead_id_unique').on(table.leadId),
}));

// Relations
export const scoutingReportsRelations = relations(scoutingReports, ({ one }) => ({
  lead: one(leads, {
    fields: [scoutingReports.leadId],
    references: [leads.id],
  }),
}));

// Types
export type ScoutingReport = typeof scoutingReports.$inferSelect;
export type NewScoutingReport = typeof scoutingReports.$inferInsert;
