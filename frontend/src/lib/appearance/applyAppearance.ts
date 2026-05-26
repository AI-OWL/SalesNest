/**
 * Applies Appearance settings from localStorage (`sn-appearance`) to the document.
 * Theme class is handled by next-themes; this covers accent, font scale, and list density.
 */

export const SN_APPEARANCE_KEY = 'sn-appearance';

export type SnAppearancePrefs = {
  theme?: 'dark' | 'light' | 'system';
  /** 1 = base (16px root), 2 = double. Preferred over legacy `font_size`. */
  font_scale?: number;
  /** 1 = default row padding, 2 = twice. Preferred over legacy `density`. */
  density_scale?: number;
  /** @deprecated use `font_scale` */
  font_size?: 'compact' | 'default' | 'comfortable';
  /** @deprecated use `density_scale` */
  density?: 'compact' | 'default';
};

const SCALE_MIN = 1;
const SCALE_MAX = 2;

export function resolveFontScale(pref: SnAppearancePrefs): number {
  if (typeof pref.font_scale === 'number' && Number.isFinite(pref.font_scale)) {
    return Math.min(SCALE_MAX, Math.max(SCALE_MIN, pref.font_scale));
  }
  if (pref.font_size === 'comfortable') return Math.min(SCALE_MAX, 18 / 16);
  if (pref.font_size === 'compact') return SCALE_MIN;
  return SCALE_MIN;
}

export function resolveDensityScale(pref: SnAppearancePrefs): number {
  if (typeof pref.density_scale === 'number' && Number.isFinite(pref.density_scale)) {
    return Math.min(SCALE_MAX, Math.max(SCALE_MIN, pref.density_scale));
  }
  if (pref.density === 'compact') return SCALE_MIN;
  return SCALE_MIN;
}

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
      /* Default brand teal (#2dd4bf) — key id kept for saved prefs */
      primary: '168 56% 50%',
      primaryHover: '172 58% 42%',
      ring: '168 56% 50%',
      chart1: '168 56% 50%',
      destructive: '0 84% 60%',
      shadowHue: 168,
    },
    dark: {
      primary: '168 56% 50%',
      primaryHover: '166 58% 56%',
      ring: '168 56% 50%',
      chart1: '168 56% 50%',
      destructive: '0 84% 60%',
      shadowHue: 168,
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
  /* Legacy id "purple" — same default teal for saved preferences */
  purple: {
    light: {
      primary: '168 56% 50%',
      primaryHover: '172 58% 42%',
      ring: '168 56% 50%',
      chart1: '168 56% 50%',
      destructive: '0 84% 60%',
      shadowHue: 168,
    },
    dark: {
      primary: '168 56% 50%',
      primaryHover: '166 58% 56%',
      ring: '168 56% 50%',
      chart1: '168 56% 50%',
      destructive: '0 84% 60%',
      shadowHue: 168,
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
  if (themePref === 'light') return 'light';
  if (themePref === 'dark') return 'dark';
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    try {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch {
      /* fall through */
    }
  }
  return 'dark';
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

/** Merge into localStorage and re-apply CSS immediately (for sliders). Returns merged prefs or null on quota error. */
export function patchAppearancePrefs(updates: Partial<SnAppearancePrefs>): SnAppearancePrefs | null {
  if (typeof window === 'undefined') return null;
  const current = readAppearancePrefs();
  const next: SnAppearancePrefs = { ...current, ...updates };
  if ('font_scale' in updates) delete next.font_size;
  if ('density_scale' in updates) delete next.density;
  try {
    localStorage.setItem(SN_APPEARANCE_KEY, JSON.stringify(next));
  } catch {
    return null;
  }
  applyAppearanceDocument(resolveEffectiveColorMode(next.theme));
  return next;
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

function applyFontScale(p: SnAppearancePrefs) {
  const root = document.documentElement;
  root.removeAttribute('data-sn-font');
  root.style.setProperty('--sn-font-scale', String(resolveFontScale(p)));
}

function applyDensityScale(p: SnAppearancePrefs) {
  const root = document.documentElement;
  root.removeAttribute('data-sn-density');
  root.style.setProperty('--sn-density-scale', String(resolveDensityScale(p)));
}

/**
 * Apply accent/font/density. Call when theme (light/dark) changes so accent HSL matches mode.
 */
export function applyAppearanceDocument(colorMode: 'light' | 'dark') {
  if (typeof document === 'undefined') return;
  const p = readAppearancePrefs();
  /** SalesNest workspace brand blue — matches hatch / dashboards (see `globals.css`). */
  applyAccent('blue', colorMode);
  applyFontScale(p);
  applyDensityScale(p);
}
