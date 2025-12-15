import { pgTable, uuid, text, timestamp } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import { organizations } from './organizations';
import { trainingSessions } from './training-sessions';

export const roleEnum = ['rep', 'manager', 'admin'] as const;
export type Role = (typeof roleEnum)[number];

export const profiles = pgTable('profiles', {
  id: uuid('id').primaryKey(), // References auth.users in Supabase
  fullName: text('full_name'),
  organizationId: uuid('organization_id').references(() => organizations.id),
  role: text('role').notNull().default('rep'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const profilesRelations = relations(profiles, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [profiles.organizationId],
    references: [organizations.id],
  }),
  trainingSessions: many(trainingSessions),
}));

export type Profile = typeof profiles.$inferSelect;
export type NewProfile = typeof profiles.$inferInsert;
