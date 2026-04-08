/**
 * Applies Appearance settings from localStorage (`sn-appearance`) to the document.
 * Theme class is handled by next-themes; this covers accent, font scale, and list density.
 */

export const SN_APPEARANCE_KEY = 'sn-appearance';

export type SnAppearancePrefs = {
  theme?: 'dark' | 'light' | 'system';
  accent_color?: string;
  font_size?: 'compact' | 'default' | 'comfortable';
  density?: 'compact' | 'default';
};

/** HSL triplets (space-separated) for Tailwind-style hsl(var(--primary)). */
type AccentMode = {
  primary: string;
  primaryHover: string;
  ring: string;
  chart1: string;
  destructive: string;
  /** 3D button shadow base hue (for hsl(h s% l%)) */
  shadowHue: number;
};

const ACCENT_MODES: Record<string, { light: AccentMode; dark: AccentMode }> = {
  red: {
    light: {
      /* #E53A36 brand red */
      primary: '1 76% 55%',
      primaryHover: '1 76% 47%',
      /* Slate focus ring: keeps CTAs red without bathing the UI in red chrome */
      ring: '222 32% 38%',
      chart1: '1 76% 55%',
      destructive: '1 76% 55%',
      shadowHue: 1,
    },
    dark: {
      primary: '1 76% 58%',
      primaryHover: '1 76% 64%',
      ring: '1 76% 58%',
      chart1: '1 76% 58%',
      destructive: '1 76% 58%',
      shadowHue: 1,
    },
  },
  blue: {
    light: {
      primary: '221 83% 53%',
      primaryHover: '221 83% 45%',
      ring: '221 83% 53%',
      chart1: '221 83% 53%',
      destructive: '1 76% 55%',
      shadowHue: 221,
    },
    dark: {
      primary: '217 91% 60%',
      primaryHover: '217 91% 66%',
      ring: '217 91% 60%',
      chart1: '217 91% 60%',
      destructive: '1 76% 58%',
      shadowHue: 217,
    },
  },
  teal: {
    light: {
      primary: '173 80% 36%',
      primaryHover: '173 80% 30%',
      ring: '173 80% 36%',
      chart1: '173 80% 36%',
      destructive: '1 76% 55%',
      shadowHue: 173,
    },
    dark: {
      primary: '173 72% 45%',
      primaryHover: '173 72% 52%',
      ring: '173 72% 45%',
      chart1: '173 72% 45%',
      destructive: '1 76% 58%',
      shadowHue: 173,
    },
  },
  green: {
    light: {
      primary: '142 71% 41%',
      primaryHover: '142 71% 34%',
      ring: '142 71% 41%',
      chart1: '142 71% 41%',
      destructive: '1 76% 55%',
      shadowHue: 142,
    },
    dark: {
      primary: '142 70% 48%',
      primaryHover: '142 70% 55%',
      ring: '142 70% 48%',
      chart1: '142 70% 48%',
      destructive: '1 76% 58%',
      shadowHue: 142,
    },
  },
  /* Legacy id "purple" — same as brand red (#E53A36) for saved preferences */
  purple: {
    light: {
      primary: '1 76% 55%',
      primaryHover: '1 76% 47%',
      ring: '222 32% 38%',
      chart1: '1 76% 55%',
      destructive: '1 76% 55%',
      shadowHue: 1,
    },
    dark: {
      primary: '1 76% 58%',
      primaryHover: '1 76% 64%',
      ring: '1 76% 58%',
      chart1: '1 76% 58%',
      destructive: '1 76% 58%',
      shadowHue: 1,
    },
  },
  orange: {
    light: {
      primary: '24 95% 53%',
      primaryHover: '24 95% 45%',
      ring: '24 95% 53%',
      chart1: '24 95% 53%',
      destructive: '1 76% 55%',
      shadowHue: 24,
    },
    dark: {
      primary: '24 95% 58%',
      primaryHover: '24 95% 64%',
      ring: '24 95% 58%',
      chart1: '24 95% 58%',
      destructive: '1 76% 58%',
      shadowHue: 24,
    },
  },
};

export function resolveEffectiveColorMode(
  themePref: 'dark' | 'light' | 'system' | undefined,
): 'light' | 'dark' {
  if (themePref === 'dark') return 'dark';
  if (themePref === 'light') return 'light';
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

export function readAppearancePrefs(): SnAppearancePrefs {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(SN_APPEARANCE_KEY);
    if (!raw) return {};
    const p = JSON.parse(raw) as unknown;
    if (!p || typeof p !== 'object') return {};
    return p as SnAppearancePrefs;
  } catch {
    return {};
  }
}

function applyAccent(accentId: string | undefined, colorMode: 'light' | 'dark') {
  const root = document.documentElement;
  const pack = ACCENT_MODES[accentId || 'red'] ?? ACCENT_MODES.red;
  const m = pack[colorMode];

  root.style.setProperty('--primary', m.primary);
  root.style.setProperty('--primary-hover', m.primaryHover);
  root.style.setProperty('--ring', m.ring);
  root.style.setProperty('--chart-1', m.chart1);
  root.style.setProperty('--destructive', m.destructive);

  const h = m.shadowHue;
  if (colorMode === 'dark') {
    root.style.setProperty('--shadow-btn-3d', `0 4px 0 0 hsl(${h} 70% 28%)`);
    root.style.setProperty('--shadow-btn-3d-active', `0 1px 0 0 hsl(${h} 70% 28%)`);
  } else {
    root.style.setProperty('--shadow-btn-3d', `0 4px 0 0 hsl(${h} 84% 34%)`);
    root.style.setProperty('--shadow-btn-3d-active', `0 1px 0 0 hsl(${h} 84% 34%)`);
  }
}

function applyFontSize(size: string | undefined) {
  const root = document.documentElement;
  const v = size === 'compact' || size === 'comfortable' ? size : 'default';
  root.setAttribute('data-sn-font', v);
}

function applyDensity(density: string | undefined) {
  const root = document.documentElement;
  const v = density === 'compact' ? 'compact' : 'default';
  root.setAttribute('data-sn-density', v);
}

/**
 * Apply accent/font/density. Call when theme (light/dark) changes so accent HSL matches mode.
 */
export function applyAppearanceDocument(colorMode: 'light' | 'dark') {
  if (typeof document === 'undefined') return;
  const p = readAppearancePrefs();
  applyAccent(p.accent_color, colorMode);
  applyFontSize(p.font_size);
  applyDensity(p.density);
}
