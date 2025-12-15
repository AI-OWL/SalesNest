import { pgTable, uuid, text, timestamp, integer, jsonb, uniqueIndex, index } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import { organizations } from './organizations';

/**
 * CRM Connections Table
 *
 * Stores OAuth tokens and connection state for CRM integrations.
 * One connection per provider per organization.
 */
export const crmConnections = pgTable('crm_connections', {
  id: uuid('id').primaryKey().defaultRandom(),
  organizationId: uuid('organization_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),

  // Provider: 'hubspot', 'salesforce', 'followupboss'
  provider: text('provider').notNull(),

  // Status: 'disconnected', 'connected', 'error', 'syncing'
  status: text('status').notNull().default('disconnected'),

  // Encrypted credentials (Fernet encrypted JSON)
  credentialsEncrypted: text('credentials_encrypted'),

  // Sync metadata
  lastSyncAt: timestamp('last_sync_at', { withTimezone: true }),
  lastSyncStatus: text('last_sync_status'), // 'success', 'partial', 'failed'
  lastSyncLeadsCount: integer('last_sync_leads_count').default(0),
  lastSyncError: text('last_sync_error'),

  // Custom field mapping configuration
  fieldMapping: jsonb('field_mapping').default({}),

  // Timestamps
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  // One connection per provider per organization
  orgProviderUnique: uniqueIndex('crm_connections_org_provider_unique').on(table.organizationId, table.provider),
  // Indexes for common queries
  orgIdIdx: index('crm_connections_org_id_idx').on(table.organizationId),
  providerIdx: index('crm_connections_provider_idx').on(table.provider),
  statusIdx: index('crm_connections_status_idx').on(table.status),
}));

// Relations
export const crmConnectionsRelations = relations(crmConnections, ({ one }) => ({
  organization: one(organizations, {
    fields: [crmConnections.organizationId],
    references: [organizations.id],
  }),
}));

// Types
export type CRMConnection = typeof crmConnections.$inferSelect;
export type NewCRMConnection = typeof crmConnections.$inferInsert;
