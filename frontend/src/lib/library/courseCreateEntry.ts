/**
 * Course creation entry points — single source of truth for `/library/create` navigation.
 *
 * Entry semantics (see `ModuleCreatePageClient` flow resolution):
 * - No params → Hatch course wizard (`course-wizard`) — generic; DNA enriches suggestions only.
 * - `method=dna` → DNA module builder (`DnaCreateFlow`) — generation grounded in Company Information.
 * - `method=upload` | `method=wizard` → alternate single-module paths.
 * - `cohort=new_hire` → DNA flow with new-hire audience preset.
 */

export const LIBRARY_CREATE_BASE = '/library/create' as const

export type CourseCreateMethod = 'dna' | 'wizard' | 'upload'
export type CourseCreateCohort = 'new_hire' | 'experienced' | 'existing'
export type CourseCreateView = 'chat'

export type LibraryCreateSearchParams = {
  method?: CourseCreateMethod
  cohort?: CourseCreateCohort
  from?: string
  view?: CourseCreateView
  resume?: '1'
}

const PARAM_ORDER: (keyof LibraryCreateSearchParams)[] = [
  'method',
  'cohort',
  'from',
  'view',
  'resume',
]

/**
 * Build `/library/create` href with optional query params.
 * O(k) where k = number of defined params (typically ≤ 3); no intermediate allocations beyond URLSearchParams.
 */
export function buildLibraryCreateHref(params?: LibraryCreateSearchParams): string {
  if (!params) return LIBRARY_CREATE_BASE

  const query = new URLSearchParams()
  for (const key of PARAM_ORDER) {
    const value = params[key]
    if (value != null && value !== '') query.set(key, value)
  }

  const serialized = query.toString()
  return serialized ? `${LIBRARY_CREATE_BASE}?${serialized}` : LIBRARY_CREATE_BASE
}

/** Sidebar / library primary CTA — generic Hatch course wizard (not DNA-prepopulated flow). */
export function libraryCreateGenericHref(): string {
  return LIBRARY_CREATE_BASE
}

/**
 * DNA-backed module builder — opens `DnaCreateFlow` with Company Information context.
 * Requires overall DNA health ≥ 40% (`DNA_OVERALL_MIN_FOR_DNA_MODULE_BUILDER`).
 */
export function libraryCreateFromDnaHref(
  opts?: Pick<LibraryCreateSearchParams, 'cohort' | 'from'>,
): string {
  return buildLibraryCreateHref({ method: 'dna', ...opts })
}

export const LIBRARY_CREATE_FROM_DNA_TOOLTIP =
  'Start the DNA module builder with your Company Information profile, objections, and ICP pre-loaded.'
