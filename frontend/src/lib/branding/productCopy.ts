/**
 * User-facing product naming (v1).
 * SalesNest is the product; "Hatch" remains internal (routes, stores, APIs).
 */

import { workspaceCopy } from '@/lib/branding/workspaceCopy';

export const PRODUCT_NAME = 'SalesNest';

/** Footer / disclaimer for AI-generated training content. */
export const AI_CONTENT_DISCLAIMER = {
  label: workspaceCopy.aiDisclaimer.label,
  body: workspaceCopy.aiDisclaimer.body,
} as const;

export const LIBRARY_PROGRAM_LABEL = 'training course';
export const LIBRARY_PROGRAMS_LABEL = 'training courses';
