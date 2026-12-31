import { z } from 'zod'

export const audienceSchema = z.enum(['beginner', 'intermediate', 'advanced'])
export const groundingModeSchema = z.enum(['closed_book', 'hybrid', 'open_web'])
export const visualStyleSchema = z.enum([
  'clean_technical',
  'minimal_editorial',
  'corporate_branded',
  'illustrated',
])

export const courseScopeSchema = z.object({
  title: z.string().trim().min(2).max(255),
  goal: z.string().trim().min(8).max(800),
  audience: audienceSchema,
  audience_custom: z.string().max(120).optional().nullable(),
  prerequisites: z.array(z.string()),
  must_include: z.array(z.string()),
  out_of_scope: z.array(z.string()),
  duration_minutes: z.number().int().min(15).max(180),
  module_count: z.number().int().min(1).max(20),
})

export const groundingConfigSchema = z.object({
  grounding_mode: groundingModeSchema,
  allowed_domains: z.array(z.string()),
  blocked_domains: z.array(z.string()),
  recency: z.enum(['evergreen', 'current_year']),
  require_citations: z.boolean(),
})

export const mediaConfigSchema = z.object({
  visual_style: visualStyleSchema,
  diagrams: z.boolean(),
  images: z.boolean(),
  quizzes: z.boolean(),
  labs: z.boolean(),
  pause_for_review: z.boolean(),
  brand_name: z.string().max(120).optional().nullable(),
  brand_notes: z.string().max(400).optional().nullable(),
})

export const publishAssignSchema = z.object({
  team_ids: z.array(z.string().uuid()),
  user_ids: z.array(z.string().uuid()),
  due_at: z.string().optional().nullable(),
  notify_channels: z.array(z.enum(['in_app', 'email', 'slack'])).min(1),
})

export type CourseScope = z.infer<typeof courseScopeSchema>
export type GroundingConfig = z.infer<typeof groundingConfigSchema>
export type MediaConfig = z.infer<typeof mediaConfigSchema>
