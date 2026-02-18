/**
 * SALESNEST BRAND KIT v1.0
 * ========================
 * Design Tokens Reference
 *
 * This file serves as a reference for all design tokens in the system.
 * The actual values are defined in globals.css as CSS custom properties
 * and tailwind.config.ts for Tailwind utility classes.
 *
 * Usage in components:
 * - Use Tailwind classes: `bg-primary`, `text-secondary`, etc.
 * - Use CSS variables in custom styles: `hsl(var(--primary))`
 */

// ============================================
// COLOR PALETTE
// ============================================

export const colors = {
  // Core Brand Colors
  primary: {
    DEFAULT: '#10B981', // Emerald Green - Main CTAs, active states, XP bars
    hover: '#059669',   // Darker Emerald - Hover states
    foreground: '#FFFFFF',
  },
  secondary: {
    DEFAULT: '#6EE7B7', // Light Mint - Secondary actions, highlights
    hover: '#34D399',   // Deeper Mint - Hover states
    foreground: '#FFFFFF',
  },
  accent: {
    DEFAULT: '#22D3EE', // Teal - Improvement, XP, info states
    foreground: '#111827',
  },

  // Semantic Colors
  success: {
    DEFAULT: '#10B981', // Same as primary - Completed, correct
    foreground: '#FFFFFF',
  },
  warning: {
    DEFAULT: '#D97706', // True Amber - Alerts, real warnings
    foreground: '#FFFFFF',
  },
  destructive: {
    DEFAULT: '#F43F5E', // Hot Red - Errors, losses, missed
    foreground: '#FFFFFF',
  },

  // Neutral Palette (Light Mode)
  light: {
    background: '#FFFFFF',     // Pure White
    surface: '#F0FDF9',        // Faint Mint - Cards, elevated surfaces
    surfaceAlt: '#ECFDF5',     // Soft Mint - Hover backgrounds
    border: '#A7F3D0',         // Light Emerald - Borders, dividers
    borderStrong: '#6EE7B7',   // Mint - Focused inputs
    text: '#1A2E35',           // Dark Slate - Primary text
    textMuted: '#6B7280',      // Soft Slate - Secondary text
    textSubtle: '#9CA3AF',     // Light Gray - Placeholder text
  },

  // Neutral Palette (Dark Mode)
  dark: {
    background: '#0F1419',     // Neutral Dark Slate
    surface: '#1A2332',        // Elevated cards
    surfaceAlt: '#243447',     // Hover/selected
    border: '#334155',         // Subtle borders
    text: '#F0FDF9',           // Primary text
    textMuted: '#94A3B8',      // Secondary text
  },

  // Gamification Colors
  gamification: {
    xp: '#22D3EE',             // XP points, progress (teal)
    streak: '#2563EB',         // Streak, mastery (electric blue)
    mastery: '#2563EB',        // Mastery/rank (electric blue)
    positive: '#84CC16',       // Success/positive feedback (lime)
  },

  // Level Tier Colors
  levels: {
    bronze: '#CD7F32',
    silver: '#C0C0C0',
    gold: '#FFD700',
    platinum: '#E5E4E2',
    diamond: '#B9F2FF',
  },

  // Chart Colors
  chart: {
    1: '#10B981', // Primary Emerald
    2: '#6EE7B7', // Secondary Mint
    3: '#22D3EE', // Accent Teal
    4: '#3B82F6', // Ocean Blue
    5: '#34D399', // Teal
  },
} as const;

// ============================================
// TYPOGRAPHY
// ============================================

export const typography = {
  fontFamily: {
    sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
  },
  fontWeight: {
    regular: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
  },
  fontSize: {
    xs: ['0.75rem', { lineHeight: '1rem' }],      // 12px
    sm: ['0.875rem', { lineHeight: '1.25rem' }],  // 14px
    base: ['1rem', { lineHeight: '1.5rem' }],     // 16px
    lg: ['1.125rem', { lineHeight: '1.75rem' }],  // 18px
    xl: ['1.25rem', { lineHeight: '1.75rem' }],   // 20px
    '2xl': ['1.5rem', { lineHeight: '2rem' }],    // 24px
    '3xl': ['1.875rem', { lineHeight: '2.25rem' }], // 30px
    '4xl': ['2.25rem', { lineHeight: '2.5rem' }], // 36px
  },
} as const;

// ============================================
// SPACING & SIZING
// ============================================

export const spacing = {
  borderRadius: {
    sm: '4px',   // Small elements
    md: '8px',   // Buttons, inputs
    lg: '12px',  // Cards, modals (default --radius)
    xl: '16px',  // Large cards
    '2xl': '20px', // Hero sections
    full: '9999px', // Pills, avatars
  },
} as const;

// ============================================
// SHADOWS
// ============================================

export const shadows = {
  sm: '0 1px 2px hsl(160 84% 39% / 0.05)',
  soft: '0 4px 6px -1px hsl(160 84% 39% / 0.08), 0 2px 4px -1px hsl(160 84% 39% / 0.04)',
  elevated: '0 10px 15px -3px hsl(160 84% 39% / 0.1), 0 4px 6px -2px hsl(160 84% 39% / 0.05)',
  glow: '0 0 20px hsl(160 84% 39% / 0.4)',         // Primary glow
  glowSuccess: '0 0 20px hsl(160 84% 39% / 0.4)', // Success glow
  glowWarning: '0 0 15px hsl(38 92% 44% / 0.5)',  // Warning glow
  glowStreak: '0 0 20px hsl(217 91% 53% / 0.5)',   // Streak glow (electric blue)
  glowMastery: '0 0 20px hsl(217 91% 53% / 0.5)', // Mastery glow (electric blue)
  glowPositive: '0 0 15px hsl(82 78% 44% / 0.4)', // Positive glow (lime)
} as const;

// ============================================
// GRADIENTS
// ============================================

export const gradients = {
  primary: 'linear-gradient(135deg, #10B981 0%, #6EE7B7 100%)',
  success: 'linear-gradient(135deg, #10B981 0%, #34D399 100%)',
  warm: 'linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)',
  surface: 'linear-gradient(180deg, #F0FDF9 0%, #FFFFFF 100%)',
  gold: 'linear-gradient(135deg, #FFD700 0%, #FFA500 100%)',
  diamond: 'linear-gradient(135deg, #B9F2FF 0%, #E0F7FF 50%, #B9F2FF 100%)',
} as const;

// ============================================
// ANIMATIONS
// ============================================

export const animations = {
  // Timing functions
  easing: {
    default: 'ease-out',
    bounce: 'cubic-bezier(0.68, -0.55, 0.265, 1.55)',
  },
  // Duration
  duration: {
    fast: '150ms',
    normal: '200ms',
    slow: '300ms',
    xpFill: '1000ms',
  },
  // Animation names (defined in tailwind.config.ts)
  keyframes: [
    'pulse-glow',    // Pulsing glow effect for achievements
    'bounce-in',     // Bouncy entrance animation
    'slide-up',      // Slide up from bottom
    'scale-in',      // Scale up from smaller
    'streak-flame',  // Wobble animation for streak fire
    'xp-fill',       // XP bar fill animation
    'level-up',      // Level up celebration pulse
    'confetti-fall', // Falling confetti animation
  ],
} as const;

// ============================================
// GAMIFICATION LEVELS
// ============================================

export const gamificationLevels = {
  bronze: { min: 1, max: 10, color: colors.levels.bronze },
  silver: { min: 11, max: 25, color: colors.levels.silver },
  gold: { min: 26, max: 50, color: colors.levels.gold },
  platinum: { min: 51, max: 75, color: colors.levels.platinum },
  diamond: { min: 76, max: Infinity, color: colors.levels.diamond },
} as const;

export function getLevelTier(level: number): keyof typeof gamificationLevels {
  if (level <= 10) return 'bronze';
  if (level <= 25) return 'silver';
  if (level <= 50) return 'gold';
  if (level <= 75) return 'platinum';
  return 'diamond';
}

// ============================================
// TAILWIND CLASS QUICK REFERENCE
// ============================================

/**
 * Quick reference for common Tailwind classes using this theme:
 *
 * COLORS:
 * - bg-primary, text-primary, border-primary
 * - bg-secondary, text-secondary
 * - bg-accent, text-accent
 * - bg-success, text-success
 * - bg-warning, text-warning
 * - bg-destructive, text-destructive
 * - bg-surface, bg-surface-alt
 * - text-muted-foreground (for secondary text)
 *
 * GAMIFICATION:
 * - bg-xp, text-xp (teal)
 * - bg-streak, text-streak (purple)
 * - bg-mastery, text-mastery (purple)
 * - bg-positive, text-positive (lime)
 * - bg-level-bronze, bg-level-silver, bg-level-gold, bg-level-platinum, bg-level-diamond
 *
 * GRADIENTS:
 * - bg-gradient-primary
 * - bg-gradient-success
 * - bg-gradient-warm
 * - bg-gradient-gold
 * - bg-gradient-diamond
 *
 * SHADOWS:
 * - shadow-soft, shadow-elevated
 * - shadow-glow, shadow-glow-success, shadow-glow-warning, shadow-glow-streak, shadow-glow-mastery, shadow-glow-positive
 *
 * BORDER RADIUS:
 * - rounded-sm (4px), rounded-md (8px), rounded-lg (12px)
 * - rounded-xl (16px), rounded-2xl (20px), rounded-full
 *
 * ANIMATIONS:
 * - animate-pulse-glow
 * - animate-bounce-in
 * - animate-slide-up
 * - animate-scale-in
 * - animate-streak-flame
 * - animate-xp-fill
 * - animate-level-up
 *
 * COMPONENT CLASSES (from globals.css):
 * - .xp-bar, .xp-bar-fill
 * - .streak-badge, .streak-flame
 * - .level-badge, .level-badge-bronze, .level-badge-gold, etc.
 * - .achievement-card, .achievement-card-unlocked
 * - .btn-gamified
 * - .score-display, .score-value
 * - .leaderboard-row, .leaderboard-row-highlight
 * - .rank-badge, .rank-badge-1, .rank-badge-2, .rank-badge-3
 * - .text-gradient-primary, .text-gradient-success
 * - .glow-primary, .glow-success
 * - .focus-ring
 */
