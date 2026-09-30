/**
 * User-facing product naming (v1).
 * SalesNest is the product; "Hatch" remains internal (routes, stores, APIs).
 */

import { workspaceCopy } from '@/lib/branding/workspaceCopy';

export const PRODUCT_NAME = 'SalesNest';

/** Footer notice for AI prepared training, plus the copyright line. */
export const AI_CONTENT_DISCLAIMER = {
  body: workspaceCopy.aiDisclaimer.body,
  copyright: workspaceCopy.aiDisclaimer.copyright,
} as const;

export const LIBRARY_PROGRAM_LABEL = 'training course';
export const LIBRARY_PROGRAMS_LABEL = 'training courses';
