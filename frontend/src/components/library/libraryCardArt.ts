import type { ModuleCategory } from '@/types/module'

/** Solid category stage for module card hero bands (library only — design tokens). */
export function libraryCategoryHeroBackground(category: ModuleCategory): string {
  switch (category) {
    case 'enterprise':
      return 'var(--s3)'
    case 'objections':
      return 'var(--s2)'
    case 'cold_call':
      return 'var(--s3)'
    case 'new_hire':
      return 'var(--s2)'
    case 'closing':
      return 'var(--s3)'
    case 'coaching':
      return 'var(--s2)'
    case 'custom':
    default:
      return 'var(--s3)'
  }
}
