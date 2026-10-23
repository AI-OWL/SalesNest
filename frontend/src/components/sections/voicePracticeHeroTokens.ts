/**
 * Voice practice light-mode tokens (CSS-variable friendly).
 * Hardcoded light values only for this pass — no dark-mode branching.
 */
export const VP = {
  bgPage: '#F0F5FF',
  bgPageGlow: 'radial-gradient(ellipse 80% 60% at 70% 20%, rgba(37, 99, 235, 0.14), transparent 55%), radial-gradient(ellipse 55% 45% at 15% 80%, rgba(99, 102, 241, 0.10), transparent 50%), #F8FAFF',
  bgCard: '#FFFFFF',
  bgSubtle: 'linear-gradient(165deg, #EEF4FF 0%, #F5F3FF 48%, #ECFEFF 100%)',
  text: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  /** @deprecated use textMuted */
  textFaint: '#64748B',
  accent: '#2563EB',
  accentSoft: '#DBEAFE',
  accentDeep: '#1D4ED8',
  violet: '#6366F1',
  violetSoft: '#E0E7FF',
  teal: '#0D9488',
  tealSoft: '#CCFBF1',
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  error: '#DC2626',
  shadowCard: '0 20px 48px -24px rgba(37, 99, 235, 0.28)',
  shadowSoft: '0 10px 28px -16px rgba(15, 23, 42, 0.14)',
} as const
