import { pgTable, uuid, text, timestamp, varchar, index } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import { organizations } from './organizations';
import { profiles } from './profiles';

/**
 * Leads Table
 *
 * Stores sales leads for enrichment and scouting reports.
 */
export const leads = pgTable('leads', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').references(() => organizations.id),
  userId: uuid('user_id').notNull().references(() => profiles.id),

  // Basic info (from CRM or manual entry)
  firstName: varchar('first_name', { length: 100 }),
  lastName: varchar('last_name', { length: 100 }),
  email: varchar('email', { length: 255 }),
  phone: varchar('phone', { length: 50 }),
  companyName: varchar('company_name', { length: 255 }),
  jobTitle: varchar('job_title', { length: 255 }),
  linkedinUrl: text('linkedin_url'),

  // Source tracking
  source: varchar('source', { length: 50 }).notNull().default('manual'), // 'manual', 'hubspot', 'salesforce', etc.
  sourceId: varchar('source_id', { length: 255 }), // ID in source system

  // Enrichment status
  enrichmentStatus: varchar('enrichment_status', { length: 20 }).notNull().default('pending'), // 'pending', 'in_progress', 'completed', 'failed'

  // Timestamps
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  // Indexes for common queries
  userIdIdx: index('leads_user_id_idx').on(table.userId),
  orgIdIdx: index('leads_org_id_idx').on(table.organizationId),
  sourceIdx: index('leads_source_idx').on(table.source),
  sourceIdIdx: index('leads_source_source_id_idx').on(table.source, table.sourceId),
  enrichmentStatusIdx: index('leads_enrichment_status_idx').on(table.enrichmentStatus),
}));

// Relations
export const leadsRelations = relations(leads, ({ one }) => ({
  organization: one(organizations, {
    fields: [leads.organizationId],
    references: [organizations.id],
  }),
  user: one(profiles, {
    fields: [leads.userId],
    references: [profiles.id],
  }),
}));

// Types
export type Lead = typeof leads.$inferSelect;
export type NewLead = typeof leads.$inferInsert;
