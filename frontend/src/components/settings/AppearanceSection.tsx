'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { Check, Monitor, Moon, Sun } from 'lucide-react';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api/authFetch';
import {
  applyAppearanceDocument,
  readAppearancePrefs,
  resolveEffectiveColorMode,
  SN_APPEARANCE_KEY,
} from '@/lib/appearance/applyAppearance';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const ACCENTS = [
  { id: 'red', label: 'SalesNest Red', color: '#E53935' },
  { id: 'blue', label: 'Blue', color: '#3B82F6' },
  { id: 'teal', label: 'Teal', color: '#14B8A6' },
  { id: 'green', label: 'Green', color: '#22C55E' },
  { id: 'purple', label: 'Brand red', color: '#E53A36' },
  { id: 'orange', label: 'Orange', color: '#F97316' },
] as const;

export function SettingsAppearanceSection({
  showToast,
}: {
  showToast: (msg: string, type?: 'success' | 'error') => void;
}) {
  const { theme, setTheme } = useTheme();
  const [accentColor, setAccentColor] = useState('red');
  const [fontSize, setFontSize] = useState<'compact' | 'default' | 'comfortable'>('default');
  const [density, setDensity] = useState<'compact' | 'default'>('default');
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
    const p = readAppearancePrefs();
    if (p.accent_color && ACCENTS.some((a) => a.id === p.accent_color)) {
      setAccentColor(p.accent_color);
    }
    if (p.font_size === 'compact' || p.font_size === 'default' || p.font_size === 'comfortable') {
      setFontSize(p.font_size);
    }
    if (p.density === 'compact' || p.density === 'default') {
      setDensity(p.density);
    }
  }, []);

  const persist = useCallback(
    async (updates: Record<string, string>) => {
      const current = readAppearancePrefs();
      const next = { ...current, ...updates };
      try {
        localStorage.setItem(SN_APPEARANCE_KEY, JSON.stringify(next));
      } catch {
        showToast('Could not save appearance locally.', 'error');
        return;
      }

      const tp = next.theme as 'dark' | 'light' | 'system' | undefined;
      const mode =
        tp === 'dark' || tp === 'light' ? tp : resolveEffectiveColorMode(tp ?? 'system');
      applyAppearanceDocument(mode);

      try {
        await api.patch('/api/settings/appearance', next);
      } catch {
        /* backend optional */
      }
      showToast('Appearance saved!');
    },
    [showToast],
  );

  const themeValue = hydrated ? theme : undefined;
  const activeTheme = (themeValue || 'system') as 'dark' | 'light' | 'system';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground tracking-tight">Appearance</h1>
        <p className="text-muted-foreground mt-1">Customize how SalesNest looks for you.</p>
      </div>
      <div className="h-px bg-border" />

      <Card className="border-border shadow-soft">
        <CardHeader>
          <CardTitle className="text-base font-semibold text-foreground tracking-tight">Theme</CardTitle>
          <CardDescription>Choose your preferred color scheme</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {(
              [
                { id: 'dark' as const, label: 'Dark', icon: Moon, desc: 'SalesNest default' },
                { id: 'light' as const, label: 'Light', icon: Sun, desc: 'Brighter interface' },
                { id: 'system' as const, label: 'System', icon: Monitor, desc: 'Follows OS setting' },
              ] as const
            ).map(({ id, label, icon: Icon, desc }) => (
              <button
                key={id}
                type="button"
                disabled={!hydrated}
                onClick={() => {
                  setTheme(id);
                  void persist({ theme: id });
                }}
                className={cn(
                  'flex flex-col items-center gap-3 p-6 rounded-2xl border-2 text-center transition-all shadow-sm',
                  'hover:border-border-strong',
                  activeTheme === id
                    ? 'border-primary ring-2 ring-primary/25 bg-primary/5'
                    : 'border-border bg-card',
                )}
              >
                <Icon
                  className={cn(
                    'w-8 h-8',
                    activeTheme === id ? 'text-primary' : 'text-muted-foreground',
                  )}
                />
                <p className="text-sm font-semibold text-foreground">{label}</p>
                <p className="text-xs text-muted-foreground leading-snug">{desc}</p>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="border-border shadow-soft">
        <CardHeader>
          <CardTitle className="text-base font-semibold text-foreground tracking-tight">Accent Color</CardTitle>
          <CardDescription>Highlight color for buttons and active states</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-4">
            {ACCENTS.map(({ id, label, color }) => (
              <button
                key={id}
                type="button"
                title={label}
                onClick={() => {
                  setAccentColor(id);
                  void persist({ accent_color: id });
                }}
                className={cn(
                  'relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 transition-transform',
                  accentColor === id
                    ? 'border-foreground scale-105 shadow-md'
                    : 'border-transparent hover:scale-105 ring-2 ring-transparent hover:ring-border',
                )}
                style={{ backgroundColor: color }}
              >
                {accentColor === id ? (
                  <Check className="w-5 h-5 text-white drop-shadow-sm" strokeWidth={2.5} />
                ) : null}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground mt-4 leading-relaxed">
            Accent updates apply immediately to buttons, focus rings, and highlights.
          </p>
        </CardContent>
      </Card>

      <Card className="border-border shadow-soft">
        <CardHeader>
          <CardTitle className="text-base font-semibold text-foreground tracking-tight">Font Size</CardTitle>
          <CardDescription>Adjust the text size across the app</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(['compact', 'default', 'comfortable'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setFontSize(s);
                  void persist({ font_size: s });
                }}
                className={cn(
                  'flex-1 min-w-[100px] py-2.5 px-3 rounded-full border-2 text-sm font-semibold capitalize transition-colors',
                  fontSize === s
                    ? 'border-primary text-primary bg-primary/5'
                    : 'border-border text-muted-foreground hover:border-border-strong',
                )}
              >
                {s}
              </button>
            ))}
          </div>
          <div className="rounded-xl border border-border bg-muted/40 p-4 text-muted-foreground">
            {fontSize === 'compact' && (
              <p className="text-xs leading-relaxed">
                Preview text in compact size. Ideal for power users.
              </p>
            )}
            {fontSize === 'default' && (
              <p className="text-sm leading-relaxed">
                Preview text in default size. Recommended for most people.
              </p>
            )}
            {fontSize === 'comfortable' && (
              <p className="text-base leading-relaxed">
                Preview text in comfortable size. Easier on the eyes.
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="border-border shadow-soft">
        <CardHeader>
          <CardTitle className="text-base font-semibold text-foreground tracking-tight">Table Density</CardTitle>
          <CardDescription>Row height in lists and tables</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-3">
            {(['compact', 'default'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setDensity(s);
                  void persist({ density: s });
                }}
                className={cn(
                  'flex-1 py-3 rounded-full border-2 text-sm font-semibold capitalize transition-colors',
                  density === s
                    ? 'border-primary text-primary bg-primary/5'
                    : 'border-border text-muted-foreground hover:border-border-strong',
                )}
              >
                {s === 'compact' ? 'Compact' : 'Default'}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
