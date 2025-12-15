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
    DEFAULT: '#8B5CF6', // Electric Purple - Main CTAs, active states, XP bars
    hover: '#7C3AED',   // Deep Purple - Hover states
    foreground: '#FFFFFF',
  },
  secondary: {
    DEFAULT: '#F472B6', // Coral Energy - Secondary actions, highlights
    hover: '#EC4899',   // Deep Coral - Hover states
    foreground: '#FFFFFF',
  },
  accent: {
    DEFAULT: '#22D3EE', // Cyan Pop - Links, info states, badges
    foreground: '#1E1B4B',
  },

  // Semantic Colors
  success: {
    DEFAULT: '#10B981', // Win Green - Completed, correct, streaks
    foreground: '#FFFFFF',
  },
  warning: {
    DEFAULT: '#FACC15', // Sunshine - Alerts, streak warnings
    foreground: '#1E1B4B',
  },
  destructive: {
    DEFAULT: '#F43F5E', // Hot Red - Errors, losses, missed
    foreground: '#FFFFFF',
  },

  // Neutral Palette (Light Mode)
  light: {
    background: '#FFFFFF',     // Pure White
    surface: '#FAF5FF',        // Violet Mist - Cards, elevated surfaces
    surfaceAlt: '#F3E8FF',     // Soft Lavender - Hover backgrounds
    border: '#E9D5FF',         // Lilac - Borders, dividers
    borderStrong: '#C4B5FD',   // Violet - Focused inputs
    text: '#1E1B4B',           // Deep Ink - Primary text
    textMuted: '#6B7280',      // Soft Slate - Secondary text
    textSubtle: '#9CA3AF',     // Light Gray - Placeholder text
  },

  // Neutral Palette (Dark Mode)
  dark: {
    background: '#0F0D1A',     // Deep Purple-Black
    surface: '#1A1625',        // Elevated cards
    surfaceAlt: '#2D2640',     // Hover/selected
    border: '#3D3555',         // Subtle borders
    text: '#F5F3FF',           // Primary text
    textMuted: '#A8A3B3',      // Secondary text
  },

  // Gamification Colors
  gamification: {
    xp: '#8B5CF6',             // XP points, progress
    streak: '#F97316',         // Streak flames, fire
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
    1: '#8B5CF6', // Primary Purple
    2: '#F472B6', // Secondary Coral
    3: '#22D3EE', // Accent Cyan
    4: '#10B981', // Success Green
    5: '#F97316', // Streak Orange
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
  sm: '0 1px 2px hsl(262 83% 66% / 0.05)',
  soft: '0 4px 6px -1px hsl(262 83% 66% / 0.08), 0 2px 4px -1px hsl(262 83% 66% / 0.04)',
  elevated: '0 10px 15px -3px hsl(262 83% 66% / 0.1), 0 4px 6px -2px hsl(262 83% 66% / 0.05)',
  glow: '0 0 20px hsl(262 83% 66% / 0.4)',         // Primary glow
  glowSuccess: '0 0 20px hsl(160 84% 39% / 0.4)', // Success glow
  glowWarning: '0 0 15px hsl(48 96% 53% / 0.5)',  // Warning glow
  glowStreak: '0 0 20px hsl(24 95% 53% / 0.5)',   // Streak glow
} as const;

// ============================================
// GRADIENTS
// ============================================

export const gradients = {
  primary: 'linear-gradient(135deg, #8B5CF6 0%, #F472B6 100%)',
  success: 'linear-gradient(135deg, #10B981 0%, #22D3EE 100%)',
  warm: 'linear-gradient(135deg, #F97316 0%, #FACC15 100%)',
  surface: 'linear-gradient(180deg, #FAF5FF 0%, #FFFFFF 100%)',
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
 * - bg-xp, text-xp
 * - bg-streak, text-streak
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
 * - shadow-glow, shadow-glow-success, shadow-glow-warning, shadow-glow-streak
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
