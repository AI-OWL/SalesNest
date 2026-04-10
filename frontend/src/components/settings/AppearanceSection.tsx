'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTheme } from 'next-themes';
import { Monitor, Moon, Sun } from 'lucide-react';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api/authFetch';
import {
  patchAppearancePrefs,
  readAppearancePrefs,
  resolveDensityScale,
  resolveFontScale,
  type SnAppearancePrefs,
} from '@/lib/appearance/applyAppearance';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const SCALE_MIN = 1;
const SCALE_MAX = 2;
const SCALE_STEP = 0.05;

const rangeClass = cn(
  'w-full h-2 rounded-full appearance-none cursor-pointer',
  '[&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4',
  '[&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-background [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-primary [&::-webkit-slider-thumb]:shadow-sm',
  '[&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-background [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-primary',
);

function scaleToPct(value: number) {
  return ((value - SCALE_MIN) / (SCALE_MAX - SCALE_MIN)) * 100;
}

export function SettingsAppearanceSection({
  showToast,
}: {
  showToast: (msg: string, type?: 'success' | 'error') => void;
}) {
  const { theme, setTheme } = useTheme();
  const [fontScale, setFontScale] = useState(SCALE_MIN);
  const [densityScale, setDensityScale] = useState(SCALE_MIN);
  const [hydrated, setHydrated] = useState(false);
  const backendTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>();

  const scheduleBackendSync = useCallback(
    (prefs: SnAppearancePrefs) => {
      if (backendTimerRef.current) clearTimeout(backendTimerRef.current);
      backendTimerRef.current = setTimeout(async () => {
        backendTimerRef.current = undefined;
        try {
          await api.patch('/api/settings/appearance', prefs as Record<string, unknown>);
        } catch {
          /* backend optional */
        }
        showToast('Appearance saved!');
      }, 400);
    },
    [showToast],
  );

  const persistTheme = useCallback(
    async (themeId: 'dark' | 'light' | 'system') => {
      const next = patchAppearancePrefs({ theme: themeId });
      if (!next) {
        showToast('Could not save appearance locally.', 'error');
        return;
      }
      try {
        await api.patch('/api/settings/appearance', next as Record<string, unknown>);
      } catch {
        /* backend optional */
      }
      showToast('Appearance saved!');
    },
    [showToast],
  );

  useEffect(() => {
    setHydrated(true);
    const p = readAppearancePrefs();
    setFontScale(resolveFontScale(p));
    setDensityScale(resolveDensityScale(p));
  }, []);

  useEffect(
    () => () => {
      if (backendTimerRef.current) clearTimeout(backendTimerRef.current);
    },
    [],
  );

  const themeValue = hydrated ? theme : undefined;
  const activeTheme = (themeValue || 'system') as 'dark' | 'light' | 'system';

  const onFontScaleChange = (value: number) => {
    setFontScale(value);
    const next = patchAppearancePrefs({ font_scale: value });
    if (!next) {
      showToast('Could not save appearance locally.', 'error');
      return;
    }
    scheduleBackendSync(next);
  };

  const onDensityScaleChange = (value: number) => {
    setDensityScale(value);
    const next = patchAppearancePrefs({ density_scale: value });
    if (!next) {
      showToast('Could not save appearance locally.', 'error');
      return;
    }
    scheduleBackendSync(next);
  };

  const fontPct = scaleToPct(fontScale);
  const densityPct = scaleToPct(densityScale);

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
                  void persistTheme(id);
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
          <CardTitle className="text-base font-semibold text-foreground tracking-tight">Font Size</CardTitle>
          <CardDescription>Scale all text from 1× (standard) to 2×</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <p className="text-sm font-medium text-foreground">
              Scale:{' '}
              <span className="tabular-nums text-muted-foreground">
                {parseFloat(fontScale.toFixed(2))}×
              </span>
            </p>
            <input
              type="range"
              min={SCALE_MIN}
              max={SCALE_MAX}
              step={SCALE_STEP}
              value={fontScale}
              onChange={(e) => onFontScaleChange(parseFloat(e.target.value))}
              className={rangeClass}
              style={{
                background: `linear-gradient(to right, hsl(var(--primary)) 0%, hsl(var(--primary)) ${fontPct}%, hsl(var(--muted)) ${fontPct}%, hsl(var(--muted)) 100%)`,
              }}
            />
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>1×</span>
              <span>1.5×</span>
              <span>2×</span>
            </div>
          </div>
          <div
            className="rounded-xl border border-border bg-muted/40 p-4 text-muted-foreground"
            style={{ fontSize: '16px' }}
          >
            <p className="leading-relaxed" style={{ fontSize: `calc(16px * ${fontScale})` }}>
              Preview: body text scales with your setting (1× matches a 16px base).
            </p>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border shadow-soft">
        <CardHeader>
          <CardTitle className="text-base font-semibold text-foreground tracking-tight">Table Density</CardTitle>
          <CardDescription>Row padding in lists and tables — 1× default, 2× more spacious</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <p className="text-sm font-medium text-foreground">
              Scale:{' '}
              <span className="tabular-nums text-muted-foreground">
                {parseFloat(densityScale.toFixed(2))}×
              </span>
            </p>
            <input
              type="range"
              min={SCALE_MIN}
              max={SCALE_MAX}
              step={SCALE_STEP}
              value={densityScale}
              onChange={(e) => onDensityScaleChange(parseFloat(e.target.value))}
              className={rangeClass}
              style={{
                background: `linear-gradient(to right, hsl(var(--primary)) 0%, hsl(var(--primary)) ${densityPct}%, hsl(var(--muted)) ${densityPct}%, hsl(var(--muted)) 100%)`,
              }}
            />
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>1×</span>
              <span>1.5×</span>
              <span>2×</span>
            </div>
          </div>
          <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-2">
            <p className="text-xs font-medium text-muted-foreground">Preview row</p>
            <div
              className="rounded-lg border border-border bg-card text-sm text-foreground"
              style={{
                padding: `${0.75 * densityScale}rem ${1 * densityScale}rem`,
              }}
            >
              Sample table row padding
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
